import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { PNG } from 'pngjs';
import { afterEach, describe, expect, it } from 'vitest';
import { hashDiagramText } from '../src/diagrams/index.js';
import { mapPathToAreas } from '../src/ui/api/events.js';
import type {
  ApiError,
  EvidenceResponse,
  FindingsResponse,
  FindingView,
  ResultsResponse,
} from '../src/ui/contract.js';
import { startUiServer, type UiServerHandle } from '../src/ui/server.js';

const tempDirs: string[] = [];
const openServers: UiServerHandle[] = [];

function makeTempDir(prefix = 'handover-ui-v1b-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function makePngBuffer(width: number, height: number): Buffer {
  const png = new PNG({ width, height });
  png.data.fill(255);
  return PNG.sync.write(png);
}

interface RawHttpResponse {
  status: number;
  headers: http.IncomingHttpHeaders;
  body: Buffer;
}

function rawRequest(
  port: number,
  options: {
    method?: string;
    path?: string;
    headers?: Record<string, string>;
    body?: string;
  } = {},
): Promise<RawHttpResponse> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: '127.0.0.1',
        port,
        method: options.method ?? 'GET',
        path: options.path ?? '/',
        headers: {
          ...(options.body !== undefined
            ? {
                'Content-Type': 'application/json',
                'Content-Length': String(Buffer.byteLength(options.body)),
              }
            : {}),
          ...(options.headers ?? {}),
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
        res.on('end', () => {
          resolve({
            status: res.statusCode ?? 0,
            headers: res.headers,
            body: Buffer.concat(chunks),
          });
        });
      },
    );
    req.on('error', reject);
    if (options.body !== undefined) {
      req.write(options.body);
    }
    req.end();
  });
}

function createFixtureRepo(): {
  repoDir: string;
  packageDir: string;
  docDir: string;
  firstCommit: string;
  deliveredCommit: string;
  laterCommit: string;
} {
  const repoDir = makeTempDir('handover-ui-v1b-repo-');
  git(repoDir, 'init');
  git(repoDir, 'config', 'user.email', 'test@example.com');
  git(repoDir, 'config', 'user.name', 'Test User');

  fs.writeFileSync(path.join(repoDir, 'app.txt'), 'v1\n', 'utf8');
  git(repoDir, 'add', 'app.txt');
  git(repoDir, 'commit', '-m', 'First commit');
  const firstCommit = git(repoDir, 'rev-parse', 'HEAD');

  fs.writeFileSync(path.join(repoDir, 'app.txt'), 'v2\n', 'utf8');
  git(repoDir, 'add', 'app.txt');
  git(repoDir, 'commit', '-m', 'Delivered commit');
  const deliveredCommit = git(repoDir, 'rev-parse', 'HEAD');

  fs.writeFileSync(path.join(repoDir, 'app.txt'), 'v3\n', 'utf8');
  git(repoDir, 'add', 'app.txt');
  git(repoDir, 'commit', '-m', 'Later commit');
  const laterCommit = git(repoDir, 'rev-parse', 'HEAD');

  const packageDir = path.join(repoDir, 'docs', 'handover');
  const docDir = path.join(packageDir, 'documents', 'manual-usuario');
  fs.mkdirSync(docDir, { recursive: true });

  const manifest = `locale: es
brand:
  primaryColor: "#1F4E79"
  font: Calibri
delivery:
  codePrefix: DEMO
  product:
    name: "Sistema Demo"
    version: "1.0"
  source:
    repo: "../.."
    commit: "${deliveredCommit}"
    branch: main
  client:
    organization: "Cliente Demo"
    representative:
      name: "Carlos Ruiz"
      role: "Gerente"
  approver:
    name: "Ana Pérez"
    role: "Directora"
  provider:
    name: "Equipo Dev"
    members: ["Dev Uno"]
  contacts:
    - role: "Soporte"
      name: "Luis Torres"
      phone: "+51 999 000 111"
      email: "soporte@demo.local"
  dates:
    delivery: "2026-12-21"
documents:
  - { type: manual-usuario, version: "1.0", status: draft }
`;
  fs.writeFileSync(path.join(packageDir, 'handover.yaml'), manifest, 'utf8');
  fs.writeFileSync(path.join(docDir, 'manual.md'), '# Manual\n\n## 1. Inicio\n\nContenido.\n', 'utf8');

  return { repoDir, packageDir, docDir, firstCommit, deliveredCommit, laterCommit };
}

async function bootServer(packageDir: string, repoDir: string): Promise<UiServerHandle> {
  const handle = await startUiServer({
    packageDir,
    repoDir,
    port: 0,
    locale: 'es',
  });
  openServers.push(handle);
  return handle;
}

afterEach(async () => {
  while (openServers.length > 0) {
    await openServers.pop()!.close();
  }
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe('handover ui v1b endpoints', () => {
  it('handles GET and PATCH /api/findings with fixIncluded, validation, 409, and comment preservation', async () => {
    const { repoDir, packageDir, firstCommit, laterCommit } = createFixtureRepo();
    const srv = await bootServer(packageDir, repoDir);
    const cookie = `handover_ui=${srv.token}`;
    const origin = `http://127.0.0.1:${srv.port}`;

    // When findings.yaml does not exist yet
    const emptyRes = await rawRequest(srv.port, {
      path: '/api/findings',
      headers: { Cookie: cookie },
    });
    expect(emptyRes.status).toBe(200);
    const emptyData = JSON.parse(emptyRes.body.toString('utf8')) as FindingsResponse;
    expect(emptyData).toEqual({ findings: [], etag: null });

    const findingsPath = path.join(packageDir, 'findings.yaml');
    const initialYaml = `# Registro oficial de hallazgos
- id: H-001
  title: "Falta validación"
  severity: high
  where: "auth/login"
  found:
    date: "2026-12-10"
  status: open # pendiente de corregir

- id: H-002
  title: "Error corregido en entrega"
  severity: medium
  where: "api/orders"
  found:
    date: "2026-12-11"
  status: fixed
  fix:
    commit: "${firstCommit.slice(0, 7)}"
  verified:
    date: "2026-12-12"
    method: "prueba manual"

- id: H-003
  title: "Fix fuera de la entrega"
  severity: low
  where: "ui/table"
  found:
    date: "2026-12-13"
  status: fixed
  fix:
    commit: "${laterCommit.slice(0, 7)}"
`;
    fs.writeFileSync(findingsPath, initialYaml, 'utf8');
    const expectedEtag = createHash('sha256').update(initialYaml, 'utf8').digest('hex');

    const getRes = await rawRequest(srv.port, {
      path: '/api/findings',
      headers: { Cookie: cookie },
    });
    expect(getRes.status).toBe(200);
    expect(getRes.headers.etag).toBe(`"${expectedEtag}"`);
    const data = JSON.parse(getRes.body.toString('utf8')) as FindingsResponse;
    expect(data.etag).toBe(expectedEtag);
    expect(data.findings).toHaveLength(3);

    expect(data.findings[0]).toMatchObject({
      id: 'H-001',
      status: 'open',
      severity: 'high',
      area: 'auth/login',
      fixCommit: null,
      fixIncluded: null,
      note: null,
      line: 2,
    });
    expect(data.findings[1]).toMatchObject({
      id: 'H-002',
      status: 'fixed',
      fixCommit: firstCommit.slice(0, 7),
      fixIncluded: true,
      verified: { date: '2026-12-12', method: 'prueba manual' },
      line: 10,
    });
    expect(data.findings[2]).toMatchObject({
      id: 'H-003',
      status: 'fixed',
      fixCommit: laterCommit.slice(0, 7),
      fixIncluded: false,
      line: 23,
    });

    // 400 when setting status=fixed without fix.commit
    const invalidRes = await rawRequest(srv.port, {
      method: 'PATCH',
      path: '/api/findings/H-001',
      headers: { Cookie: cookie, Origin: origin, 'If-Match': `"${expectedEtag}"` },
      body: JSON.stringify({ status: 'fixed' }),
    });
    expect(invalidRes.status).toBe(400);
    const invalidBody = JSON.parse(invalidRes.body.toString('utf8')) as ApiError;
    expect(invalidBody.error).toContain('fix');
    expect(fs.readFileSync(findingsPath, 'utf8')).toBe(initialYaml);

    // 400 when fixCommit is not a string
    const nonStringCommitRes = await rawRequest(srv.port, {
      method: 'PATCH',
      path: '/api/findings/H-001',
      headers: { Cookie: cookie, Origin: origin, 'If-Match': `"${expectedEtag}"` },
      body: JSON.stringify({ fixCommit: 1234567 }),
    });
    expect(nonStringCommitRes.status).toBe(400);

    // 404 for unknown id
    const missingRes = await rawRequest(srv.port, {
      method: 'PATCH',
      path: '/api/findings/H-999',
      headers: { Cookie: cookie, Origin: origin, 'If-Match': `"${expectedEtag}"` },
      body: JSON.stringify({ note: 'nope' }),
    });
    expect(missingRes.status).toBe(404);

    // 409 on etag mismatch returns current content and etag
    const conflictRes = await rawRequest(srv.port, {
      method: 'PATCH',
      path: '/api/findings/H-001',
      headers: { Cookie: cookie, Origin: origin, 'If-Match': '"stale-etag"' },
      body: JSON.stringify({ note: 'conflict' }),
    });
    expect(conflictRes.status).toBe(409);
    expect(conflictRes.headers.etag).toBe(`"${expectedEtag}"`);
    const conflictBody = JSON.parse(conflictRes.body.toString('utf8')) as ApiError;
    expect(conflictBody.etag).toBe(expectedEtag);
    expect(Array.isArray(conflictBody.current)).toBe(true);
    expect((conflictBody.current as FindingView[])).toHaveLength(3);

    // Valid PATCH: fixed with numeric-looking commit is quoted in YAML and preserves comments
    const patchRes = await rawRequest(srv.port, {
      method: 'PATCH',
      path: '/api/findings/H-001',
      headers: { Cookie: cookie, Origin: origin, 'If-Match': `"${expectedEtag}"` },
      body: JSON.stringify({
        status: 'fixed',
        fixCommit: firstCommit.slice(0, 7),
        note: 'Corregido y validado',
      }),
    });
    expect(patchRes.status).toBe(200);
    const updated = JSON.parse(patchRes.body.toString('utf8')) as FindingView;
    expect(updated.id).toBe('H-001');
    expect(updated.status).toBe('fixed');
    expect(updated.fixCommit).toBe(firstCommit.slice(0, 7));
    expect(updated.fixIncluded).toBe(true);
    expect(updated.note).toBe('Corregido y validado');
    expect(patchRes.headers.etag).not.toBe(`"${expectedEtag}"`);

    const savedYaml = fs.readFileSync(findingsPath, 'utf8');
    expect(savedYaml).toContain('# Registro oficial de hallazgos');
    expect(savedYaml).toContain('# pendiente de corregir');
    expect(savedYaml).toContain(`commit: "${firstCommit.slice(0, 7)}"`);
    expect(savedYaml).toContain('Corregido y validado');
  });

  it('PATCH /api/findings does not rewrap long lines or flow maps elsewhere in findings.yaml', async () => {
    const { repoDir, packageDir } = createFixtureRepo();
    const srv = await bootServer(packageDir, repoDir);
    const cookie = `handover_ui=${srv.token}`;
    const origin = `http://127.0.0.1:${srv.port}`;
    const largo = 'texto muy largo '.repeat(20).trim();
    const yamlInicial = `- id: H-001
  title: "${largo}"
  severity: medium
  where: "${largo}"
  found: { date: 2026-12-10, by: "${largo}" }
  status: open
  note: "${largo}"
`;
    const findingsPath = path.join(packageDir, 'findings.yaml');
    fs.writeFileSync(findingsPath, yamlInicial, 'utf8');
    const etag = createHash('sha256').update(yamlInicial, 'utf8').digest('hex');
    const res = await rawRequest(srv.port, {
      method: 'PATCH',
      path: '/api/findings/H-001',
      headers: { Cookie: cookie, Origin: origin, 'If-Match': `"${etag}"` },
      body: JSON.stringify({ status: 'accepted' }),
    });
    expect(res.status).toBe(200);
    expect(fs.readFileSync(findingsPath, 'utf8')).toBe(yamlInicial.replace('status: open', 'status: accepted'));
  });

  it('serves GET /api/results with matchesDelivery and failures capped at 50', async () => {
    const { repoDir, packageDir, deliveredCommit, laterCommit } = createFixtureRepo();
    const resultsDir = path.join(packageDir, 'results');
    fs.mkdirSync(resultsDir, { recursive: true });

    const manyFailures = Array.from({ length: 65 }, (_, i) => ({
      suite: 'unit',
      name: `test-${i}`,
      message: `failure ${i}`,
    }));

    fs.writeFileSync(
      path.join(resultsDir, 'unit.json'),
      JSON.stringify({
        name: 'unit',
        sourceFile: 'junit.xml',
        format: 'junit',
        total: 100,
        passed: 35,
        failed: 65,
        skipped: 0,
        durationMs: 1200,
        commit: deliveredCommit,
        dirty: false,
        importedAt: '2026-12-20T12:00:00.000Z',
        runner: 'handover test',
        command: 'pnpm test',
        failures: manyFailures,
      }),
      'utf8',
    );

    fs.writeFileSync(
      path.join(resultsDir, 'e2e.json'),
      JSON.stringify({
        name: 'e2e',
        sourceFile: 'pw.json',
        format: 'playwright',
        total: 10,
        passed: 10,
        failed: 0,
        skipped: 0,
        suiteErrors: 1,
        commit: laterCommit,
        dirty: true,
        importedAt: '2026-12-21T08:00:00.000Z',
        runner: 'import',
      }),
      'utf8',
    );

    const srv = await bootServer(packageDir, repoDir);
    const res = await rawRequest(srv.port, {
      path: '/api/results',
      headers: { Cookie: `handover_ui=${srv.token}` },
    });
    expect(res.status).toBe(200);
    const data = JSON.parse(res.body.toString('utf8')) as ResultsResponse;
    expect(data.suites).toHaveLength(2);

    const unit = data.suites.find((s) => s.name === 'unit')!;
    expect(unit).toMatchObject({
      runner: 'handover test',
      commit: deliveredCommit,
      dirty: false,
      matchesDelivery: true,
      command: 'pnpm test',
      total: 100,
      passed: 35,
      failed: 65,
      skipped: 0,
      errors: 0,
      durationMs: 1200,
      recordedAt: '2026-12-20T12:00:00.000Z',
    });
    expect(unit.failures).toHaveLength(50);
    expect(unit.failures[0]).toEqual({ suite: 'unit', name: 'test-0', message: 'failure 0' });
    expect(unit.failures[49]).toEqual({ suite: 'unit', name: 'test-49', message: 'failure 49' });

    const e2e = data.suites.find((s) => s.name === 'e2e')!;
    expect(e2e).toMatchObject({
      runner: 'import',
      commit: laterCommit,
      dirty: true,
      matchesDelivery: false,
      errors: 1,
      failures: [],
    });
  });

  it('enforces asset jail, allowed extensions, inline disposition, and SVG CSP header', async () => {
    const { repoDir, packageDir, docDir } = createFixtureRepo();
    const assetsDir = path.join(docDir, 'assets');
    fs.mkdirSync(assetsDir, { recursive: true });

    const pngBuf = makePngBuffer(24, 12);
    fs.writeFileSync(path.join(assetsDir, 'ok.png'), pngBuf);
    fs.writeFileSync(
      path.join(assetsDir, 'logo.svg'),
      '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10"/></svg>',
      'utf8',
    );
    fs.writeFileSync(path.join(assetsDir, 'notes.txt'), 'not an image', 'utf8');

    const outsideDir = makeTempDir('handover-ui-v1b-outside-');
    const outsidePng = path.join(outsideDir, 'outside.png');
    fs.writeFileSync(outsidePng, pngBuf);

    let symlinkCreated = false;
    try {
      fs.symlinkSync(outsidePng, path.join(assetsDir, 'escape.png'));
      symlinkCreated = true;
    } catch {
      symlinkCreated = false;
    }

    const srv = await bootServer(packageDir, repoDir);
    const cookie = `handover_ui=${srv.token}`;

    // Requires auth
    const unauth = await rawRequest(srv.port, {
      path: '/api/asset?path=documents/manual-usuario/assets/ok.png',
    });
    expect(unauth.status).toBe(401);

    // Valid PNG
    const pngRes = await rawRequest(srv.port, {
      path: `/api/asset?path=${encodeURIComponent('documents/manual-usuario/assets/ok.png')}`,
      headers: { Cookie: cookie },
    });
    expect(pngRes.status).toBe(200);
    expect(pngRes.headers['content-type']).toBe('image/png');
    expect(pngRes.headers['content-disposition']).toBe('inline');
    expect(pngRes.body.equals(pngBuf)).toBe(true);

    // Valid SVG gets restrictive CSP
    const svgRes = await rawRequest(srv.port, {
      path: `/api/asset?path=${encodeURIComponent('documents/manual-usuario/assets/logo.svg')}`,
      headers: { Cookie: cookie },
    });
    expect(svgRes.status).toBe(200);
    expect(svgRes.headers['content-type']).toBe('image/svg+xml');
    expect(svgRes.headers['content-disposition']).toBe('inline');
    expect(svgRes.headers['content-security-policy']).toBe(
      "default-src 'none'; style-src 'unsafe-inline'",
    );

    // Denied paths all return 404
    const denied = [
      '../outside.png',
      '../../app.txt',
      outsidePng,
      'handover.yaml',
      'documents/manual-usuario/manual.md',
      'documents/manual-usuario/assets/notes.txt',
      'documents/manual-usuario/assets/missing.png',
      ...(symlinkCreated ? ['documents/manual-usuario/assets/escape.png'] : []),
    ];
    for (const p of denied) {
      const res = await rawRequest(srv.port, {
        path: `/api/asset?path=${encodeURIComponent(p)}`,
        headers: { Cookie: cookie },
      });
      expect(res.status, `expected ${p} to return 404`).toBe(404);
    }
  });

  it('reports captures, orphan, missingRecipe, and stale/fresh/missing diagrams in GET /api/evidence', async () => {
    const { repoDir, packageDir, docDir } = createFixtureRepo();
    const assetsDir = path.join(docDir, 'assets');
    const capturesDir = path.join(docDir, 'captures');
    const diagramsDir = path.join(docDir, 'diagramas');
    fs.mkdirSync(assetsDir, { recursive: true });
    fs.mkdirSync(capturesDir, { recursive: true });
    fs.mkdirSync(diagramsDir, { recursive: true });

    fs.writeFileSync(path.join(assetsDir, 'con-receta.png'), makePngBuffer(64, 32));
    fs.writeFileSync(path.join(assetsDir, 'sin-receta.png'), makePngBuffer(40, 20));
    fs.writeFileSync(path.join(assetsDir, 'huerfana.png'), makePngBuffer(16, 16));

    fs.writeFileSync(
      path.join(capturesDir, 'app.capture.mjs'),
      `export default {
  shots: [
    { name: 'con-receta', path: '/inicio' },
  ],
};
`,
      'utf8',
    );

    // Fresh diagram
    const freshSrc = path.join(diagramsDir, 'arquitectura.mmd');
    const freshContent = 'graph TD\nA-->B\n';
    fs.writeFileSync(freshSrc, freshContent, 'utf8');
    fs.writeFileSync(`${freshSrc}.png`, makePngBuffer(120, 80));
    fs.writeFileSync(
      `${freshSrc}.png.json`,
      JSON.stringify({ sourceSha256: hashDiagramText(freshContent), renderer: 'mermaid', scale: 2 }),
      'utf8',
    );

    // Stale diagram (source edited after render)
    const staleSrc = path.join(diagramsDir, 'flujo.mmd');
    fs.writeFileSync(staleSrc, 'graph TD\nA-->C\n', 'utf8');
    fs.writeFileSync(`${staleSrc}.png`, makePngBuffer(100, 50));
    fs.writeFileSync(
      `${staleSrc}.png.json`,
      JSON.stringify({ sourceSha256: hashDiagramText('graph TD\nA-->B\n'), renderer: 'mermaid', scale: 2 }),
      'utf8',
    );

    // Missing diagram (no rendered PNG)
    const missingSrc = path.join(diagramsDir, 'pendiente.mmd');
    fs.writeFileSync(missingSrc, 'graph TD\nX-->Y\n', 'utf8');

    fs.writeFileSync(
      path.join(docDir, 'manual.md'),
      `# Manual

## 1. Evidencia

![Con receta](assets/con-receta.png)

![Sin receta](assets/sin-receta.png)

![Arquitectura](diagramas/arquitectura.mmd)

![Flujo](diagramas/flujo.mmd)
`,
      'utf8',
    );

    const srv = await bootServer(packageDir, repoDir);
    const res = await rawRequest(srv.port, {
      path: '/api/evidence',
      headers: { Cookie: `handover_ui=${srv.token}` },
    });
    expect(res.status).toBe(200);
    const data = JSON.parse(res.body.toString('utf8')) as EvidenceResponse;

    const byFile = new Map(data.items.map((item) => [item.file, item]));

    expect(byFile.get('documents/manual-usuario/assets/con-receta.png')).toMatchObject({
      kind: 'capture',
      document: 'manual-usuario',
      state: 'fresh',
      source: 'con-receta',
      orphan: false,
      missingRecipe: false,
      width: 64,
      height: 32,
      url: '/api/asset?path=documents%2Fmanual-usuario%2Fassets%2Fcon-receta.png',
    });

    expect(byFile.get('documents/manual-usuario/assets/sin-receta.png')).toMatchObject({
      kind: 'capture',
      document: 'manual-usuario',
      state: 'fresh',
      source: null,
      orphan: false,
      missingRecipe: true,
      width: 40,
      height: 20,
    });

    expect(byFile.get('documents/manual-usuario/assets/huerfana.png')).toMatchObject({
      kind: 'capture',
      document: 'manual-usuario',
      state: 'fresh',
      source: null,
      orphan: true,
      missingRecipe: false,
      width: 16,
      height: 16,
    });

    expect(byFile.get('documents/manual-usuario/diagramas/arquitectura.mmd.png')).toMatchObject({
      kind: 'diagram',
      document: 'manual-usuario',
      state: 'fresh',
      source: 'documents/manual-usuario/diagramas/arquitectura.mmd',
      orphan: false,
      missingRecipe: false,
      width: 120,
      height: 80,
    });

    expect(byFile.get('documents/manual-usuario/diagramas/flujo.mmd.png')).toMatchObject({
      kind: 'diagram',
      document: 'manual-usuario',
      state: 'stale',
      source: 'documents/manual-usuario/diagramas/flujo.mmd',
      orphan: false,
      missingRecipe: false,
      width: 100,
      height: 50,
    });

    expect(byFile.get('documents/manual-usuario/diagramas/pendiente.mmd.png')).toMatchObject({
      kind: 'diagram',
      document: 'manual-usuario',
      state: 'missing',
      source: 'documents/manual-usuario/diagramas/pendiente.mmd',
      orphan: true,
      missingRecipe: false,
      width: null,
      height: null,
    });
  });

  it('maps asset, diagram, capture, findings, and results paths to the right SSE areas', () => {
    expect(mapPathToAreas('documents/manual-usuario/assets/shot.png')).toContain('evidence');
    expect(mapPathToAreas('documents/manual-usuario/diagramas/arch.mmd')).toContain('evidence');
    expect(mapPathToAreas('documents/manual-usuario/captures/app.capture.mjs')).toContain('evidence');
    expect(mapPathToAreas('findings.yaml')).toContain('findings');
    expect(mapPathToAreas('results/unit.json')).toContain('results');
    expect(mapPathToAreas('documents/manual-usuario/manual.md')).not.toContain('evidence');
  });
});

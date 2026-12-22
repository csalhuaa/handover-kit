import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { checkPackage } from '../src/check.js';
import { runCli, type CliIo } from '../src/commands.js';
import { getDocumentOutputFilename, loadPackage } from '../src/manifest.js';
import type {
  ActionEvent,
  ActionStart,
  ApiError,
  FileSnippet,
  InboxResponse,
  PackageEvent,
  ReviewItem,
  StateResponse,
} from '../src/ui/contract.js';
import { startUiServer, type UiServerHandle } from '../src/ui/server.js';

const tempDirs: string[] = [];
const openServers: UiServerHandle[] = [];

function makeTempDir(prefix = 'handover-ui-test-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function createCaptureIo(): { io: CliIo; logs: string[]; warns: string[]; errors: string[] } {
  const logs: string[] = [];
  const warns: string[] = [];
  const errors: string[] = [];
  return {
    io: {
      log: (m) => logs.push(m),
      warn: (m) => warns.push(m),
      error: (m) => errors.push(m),
    },
    logs,
    warns,
    errors,
  };
}

interface RawHttpResponse {
  status: number;
  headers: http.IncomingHttpHeaders;
  body: string;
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
            body: Buffer.concat(chunks).toString('utf8'),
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

function readSseUntil<T>(
  port: number,
  reqPath: string,
  headers: Record<string, string>,
  predicate: (events: T[]) => boolean,
  timeoutMs = 5000,
  onOpen?: () => void,
): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const events: T[] = [];
    let buffer = '';
    let settled = false;
    const done = (err?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      req.destroy();
      if (err) reject(err);
      else resolve(events);
    };
    const timer = setTimeout(
      () => done(new Error(`SSE timed out after ${timeoutMs}ms (got ${events.length} events)`)),
      timeoutMs,
    );
    const req = http.request(
      { host: '127.0.0.1', port, method: 'GET', path: reqPath, headers },
      (res) => {
        onOpen?.();
        res.on('data', (chunk: Buffer) => {
          buffer += chunk.toString('utf8');
          const parts = buffer.split(/\r?\n\r?\n/);
          buffer = parts.pop() ?? '';
          for (const part of parts) {
            for (const line of part.split(/\r?\n/)) {
              if (!line.startsWith('data:')) continue;
              const json = line.slice(5).trim();
              if (!json) continue;
              try {
                events.push(JSON.parse(json) as T);
              } catch {
                // ignore non-JSON frames
              }
            }
          }
          if (predicate(events)) done();
        });
        res.on('end', () => done());
      },
    );
    req.on('error', (err) => {
      if (!settled) done(err);
    });
    req.end();
  });
}

function createFixtureRepo(): { repoDir: string; packageDir: string; commit: string } {
  const repoDir = makeTempDir('handover-ui-repo-');
  git(repoDir, 'init');
  git(repoDir, 'config', 'user.email', 'test@example.com');
  git(repoDir, 'config', 'user.name', 'Test User');

  // App files & secret files for path jail tests
  fs.writeFileSync(path.join(repoDir, 'README.md'), 'line 1\nline 2\nline 3\nline 4\nline 5\n', 'utf8');
  fs.writeFileSync(path.join(repoDir, '.env'), 'SECRET_KEY=super-secret-value\n', 'utf8');
  fs.writeFileSync(path.join(repoDir, '.env.local'), 'LOCAL_SECRET=nope\n', 'utf8');
  fs.writeFileSync(path.join(repoDir, '.env.example'), 'DATABASE_URL=postgres://user:pass@localhost/db\nPORT=3000\n', 'utf8');
  fs.writeFileSync(path.join(repoDir, 'server.pem'), 'PRIVATE PEM', 'utf8');
  fs.writeFileSync(path.join(repoDir, 'private.key'), 'PRIVATE KEY', 'utf8');
  fs.writeFileSync(path.join(repoDir, 'id_rsa'), 'SSH KEY', 'utf8');
  fs.writeFileSync(path.join(repoDir, 'id_ed25519'), 'SSH KEY', 'utf8');

  // Create handover package inside docs/handover
  const packageDir = path.join(repoDir, 'docs', 'handover');
  const docDir = path.join(packageDir, 'documents', 'pruebas-aceptacion');
  const staleDocDir = path.join(packageDir, 'documents', 'notas-version');
  fs.mkdirSync(docDir, { recursive: true });
  fs.mkdirSync(path.join(staleDocDir, 'dist'), { recursive: true });

  fs.writeFileSync(path.join(repoDir, 'app.txt'), 'v1\n', 'utf8');
  git(repoDir, 'add', 'app.txt', 'README.md', '.env.example');
  git(repoDir, 'commit', '-m', 'Initial commit');
  const commit = git(repoDir, 'rev-parse', 'HEAD');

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
    commit: "${commit}"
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
  - { type: pruebas-aceptacion, version: "1.0", status: draft }
  - { type: notas-version, version: "1.0", status: draft }
`;
  fs.writeFileSync(path.join(packageDir, 'handover.yaml'), manifest, 'utf8');

  // pruebas-aceptacion:
  // - 3 identical [por confirmar] rows (should group into 1 item with occurrences: 3 and clean title)
  // - 1 lint content warning: broken reference ("véase la sección 99.1") -> owner 'agent'
  const paManual = `# Plan de pruebas

## 1. Casos de prueba

Tabla: Casos principales.

| Caso | Responsable | Estado |
| --- | --- | --- |
| Probador público | [por confirmar: ¿Quién prueba sin sesión? Nombre y cargo] | Pendiente |
| Probador público | [por confirmar: ¿Quién prueba sin sesión? Nombre y cargo] | Pendiente |
| Probador público | [por confirmar: ¿Quién prueba sin sesión? Nombre y cargo] | Pendiente |

Para más detalles véase la sección 99.1.
`;
  fs.writeFileSync(path.join(docDir, 'manual.md'), paManual, 'utf8');

  // notas-version: stale built docx (mtime older than manual.md) -> owner 'kit' with action build
  const nvManual = `# Notas de versión

## 1. Cambios

- Versión inicial entregada.
`;
  const nvManualPath = path.join(staleDocDir, 'manual.md');
  fs.writeFileSync(nvManualPath, nvManual, 'utf8');

  const pkg = loadPackage(packageDir);
  const nvDoc = pkg.documents.find((d) => d.type === 'notas-version')!;
  const nvOutName = getDocumentOutputFilename(nvDoc, pkg.mode);
  const nvOutPath = path.join(staleDocDir, 'dist', nvOutName);
  fs.writeFileSync(nvOutPath, 'fake-docx', 'utf8');
  const older = new Date('2020-01-01T00:00:00.000Z');
  fs.utimesSync(nvOutPath, older, older);

  return { repoDir, packageDir, commit };
}

async function bootServer(
  packageDir: string,
  repoDir: string,
  opts: { locale?: 'es' | 'en'; uiDir?: string; cliEntry?: string } = {},
): Promise<UiServerHandle> {
  const handle = await startUiServer({
    packageDir,
    repoDir,
    port: 0,
    locale: opts.locale ?? 'es',
    ...(opts.uiDir ? { uiDir: opts.uiDir } : {}),
    ...(opts.cliEntry ? { cliEntry: opts.cliEntry } : {}),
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

describe('handover ui local server', () => {
  it('returns 401 without valid session cookie and exchanges token for HttpOnly Strict cookie', async () => {
    const { repoDir, packageDir } = createFixtureRepo();
    const srv = await bootServer(packageDir, repoDir);

    for (const apiPath of ['/api/state', '/api/inbox', '/api/review', '/api/file?path=README.md&line=1']) {
      const res = await rawRequest(srv.port, { path: apiPath });
      expect(res.status).toBe(401);
      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['referrer-policy']).toBe('no-referrer');
      expect(String(res.headers['content-security-policy'])).toContain("default-src 'self'");
      expect(String(res.headers['content-security-policy'])).toContain("frame-ancestors 'none'");
      expect(JSON.parse(res.body)).toHaveProperty('error');
    }

    const badExchange = await rawRequest(srv.port, { path: '/?t=invalid-token' });
    expect(badExchange.status).toBe(401);
    expect(badExchange.headers['set-cookie']).toBeUndefined();

    const exchange = await rawRequest(srv.port, { path: `/?t=${srv.token}` });
    expect(exchange.status).toBe(302);
    expect(exchange.headers.location).toBe('/');
    const setCookie = String(exchange.headers['set-cookie']?.[0] ?? '');
    expect(setCookie).toContain(`handover_ui=${srv.token}`);
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('SameSite=Strict');
    expect(setCookie).toContain('Path=/');

    const stateRes = await rawRequest(srv.port, {
      path: '/api/state',
      headers: { Cookie: `handover_ui=${srv.token}` },
    });
    expect(stateRes.status).toBe(200);
    expect(stateRes.headers['cache-control']).toBe('no-store');
  });

  it('rejects bad Host header and missing/wrong Origin on mutating methods', async () => {
    const { repoDir, packageDir } = createFixtureRepo();
    const srv = await bootServer(packageDir, repoDir);
    const cookie = `handover_ui=${srv.token}`;

    const badHost = await rawRequest(srv.port, {
      path: '/api/state',
      headers: { Host: `evil.example:${srv.port}`, Cookie: cookie },
    });
    expect([421, 403]).toContain(badHost.status);

    const noOrigin = await rawRequest(srv.port, {
      method: 'POST',
      path: '/api/review',
      headers: { Cookie: cookie },
    });
    expect(noOrigin.status).toBe(403);

    const wrongOrigin = await rawRequest(srv.port, {
      method: 'POST',
      path: '/api/review',
      headers: { Origin: `http://evil.example:${srv.port}`, Cookie: cookie },
    });
    expect(wrongOrigin.status).toBe(403);

    // Valid Origin reaches the route handler (400 for empty JSON body, not 403)
    const validOrigin = await rawRequest(srv.port, {
      method: 'POST',
      path: '/api/review',
      headers: { Origin: `http://127.0.0.1:${srv.port}`, Cookie: cookie },
    });
    expect(validOrigin.status).toBe(400);
  });

  it('enforces file path jail and secret denylist while allowing .env.example and package files', async () => {
    const { repoDir, packageDir } = createFixtureRepo();
    const outsideDir = makeTempDir('handover-ui-outside-');
    const outsideFile = path.join(outsideDir, 'outside.txt');
    fs.writeFileSync(outsideFile, 'outside secret', 'utf8');

    const linkPath = path.join(repoDir, 'escape-link.txt');
    let symlinkCreated = false;
    try {
      fs.symlinkSync(outsideFile, linkPath);
      symlinkCreated = true;
    } catch {
      symlinkCreated = false;
    }

    const srv = await bootServer(packageDir, repoDir);
    const headers = { Cookie: `handover_ui=${srv.token}` };

    const deniedPaths = [
      '../outside.txt',
      '../../etc/passwd',
      outsideFile,
      '/etc/passwd',
      '.env',
      '.env.local',
      'server.pem',
      'private.key',
      'id_rsa',
      'id_ed25519',
      ...(symlinkCreated ? ['escape-link.txt'] : []),
    ];

    for (const p of deniedPaths) {
      const res = await rawRequest(srv.port, {
        path: `/api/file?path=${encodeURIComponent(p)}&line=1`,
        headers,
      });
      expect(res.status, `expected ${p} to be rejected`).toBe(403);
      expect(res.body).not.toContain('super-secret-value');
      expect(res.body).not.toContain('outside secret');
    }

    const allowed = await rawRequest(srv.port, {
      path: `/api/file?path=${encodeURIComponent('.env.example')}&line=1&context=1`,
      headers,
    });
    expect(allowed.status).toBe(200);
    const snippet = JSON.parse(allowed.body) as FileSnippet;
    expect(snippet.file).toBe('.env.example');
    expect(snippet.startLine).toBe(1);
    expect(snippet.lines[0]).toBe('DATABASE_URL=postgres://user:pass@localhost/db');
    expect(snippet.sha256).toBe(
      createHash('sha256').update('DATABASE_URL=postgres://user:pass@localhost/db', 'utf8').digest('hex'),
    );

    // Package-relative file (as requested by ui/src/pendientes.tsx) works
    const pkgFile = await rawRequest(srv.port, {
      path: `/api/file?path=${encodeURIComponent('documents/pruebas-aceptacion/manual.md')}&line=9&context=1`,
      headers,
    });
    expect(pkgFile.status).toBe(200);
    const pkgSnippet = JSON.parse(pkgFile.body) as FileSnippet;
    expect(pkgSnippet.lines.some((l) => l.includes('[por confirmar: ¿Quién'))).toBe(true);
  });

  it('reports observations (not blocked) for draft warnings and builds human inbox titles', async () => {
    const { repoDir, packageDir, commit } = createFixtureRepo();

    // Add 27 NOASSERTION production dependencies to verify short title formatting
    const dataDir = path.join(packageDir, 'data');
    fs.mkdirSync(dataDir, { recursive: true });
    const deps = Array.from({ length: 27 }, (_, idx) => ({
      name: `pkg-${idx}`,
      version: '1.0.0',
      license: 'NOASSERTION',
      licenseSource: 'none',
      direct: false,
      dev: false,
      optional: false,
      workspaces: ['.'],
    }));
    fs.writeFileSync(
      path.join(dataDir, 'dependencies.json'),
      JSON.stringify({
        extractor: 'dependencies',
        commit,
        dirty: false,
        extractedAt: new Date().toISOString(),
        source: { lockfiles: ['pnpm-lock.yaml'], sbom: [] },
        packages: deps,
      }),
      'utf8',
    );

    const srv = await bootServer(packageDir, repoDir);
    const headers = { Cookie: `handover_ui=${srv.token}` };

    const stateRes = await rawRequest(srv.port, { path: '/api/state', headers });
    expect(stateRes.status).toBe(200);
    const state = JSON.parse(stateRes.body) as StateResponse;

    expect(state.product).toEqual({
      name: 'Sistema Demo',
      version: '1.0',
      client: 'Cliente Demo',
      prefix: 'DEMO',
    });
    const inboxRes1 = await rawRequest(srv.port, { path: '/api/inbox', headers });
    expect(inboxRes1.status).toBe(200);
    const inbox1 = JSON.parse(inboxRes1.body) as InboxResponse;
    const inboxRes2 = await rawRequest(srv.port, { path: '/api/inbox', headers });
    const inbox2 = JSON.parse(inboxRes2.body) as InboxResponse;

    expect(state.seal.deliveredCommit).toBe(commit);
    expect(state.seal.head).toBe(commit);
    expect(state.seal.sameCodeTree).toBe(true);
    // Draft with warnings only: observations, NOT blocked!
    expect(state.seal.errors).toBe(0);
    expect(state.seal.warnings).toBeGreaterThan(0);
    expect(state.seal.state).toBe('observations');
    expect(state.seal.blocking).toBeGreaterThan(0);

    expect(state.folios.map((f) => f.type)).toEqual(['pruebas-aceptacion', 'notas-version']);
    expect(state.folios[0].order).toBe(1);
    expect(state.folios[0].build).toBe('missing');
    expect(state.folios[1].order).toBe(2);
    expect(state.folios[1].build).toBe('stale');
    expect(state.folios[1].lastBuildAt).toBeTruthy();

    // Human: 3 identical cleaned [por confirmar] rows grouped into 1 item with clean comma-separated title
    const markerItems = inbox1.items.filter(
      (i) => i.owner === 'human' && i.rule === 'open-question' && i.document === 'pruebas-aceptacion',
    );
    expect(markerItems).toHaveLength(1);
    expect(markerItems[0].occurrences).toBe(3);
    expect(markerItems[0].title).toBe('¿Quién prueba sin sesión? Nombre y cargo');
    expect(markerItems[0].places).toHaveLength(3);
    expect(markerItems[0].detail).toBe('Plan y casos de pruebas de aceptación, línea 9');
    expect(markerItems[0].file).toBe('documents/pruebas-aceptacion/manual.md');
    expect(markerItems[0].line).toBe(9);
    expect(markerItems[0].excerpt).toContain('| Probador público | [por confirmar: ¿Quién prueba sin sesión? Nombre y cargo] | Pendiente |');

    // Long NOASSERTION message gets short friendly title and bounded detail
    const noAssertion = inbox1.items.find((i) => i.rule === 'deps-noassertion');
    expect(noAssertion).toBeDefined();
    expect(noAssertion?.title).toBe('27 dependencias de 27 proveedores: no se pudo leer su licencia');
    expect((noAssertion?.detail ?? '').length).toBeLessThanOrEqual(200);

    // Kit: stale notas-version doc carries an allowlisted action
    const staleItem = inbox1.items.find(
      (i) => i.owner === 'kit' && i.rule === 'doc-stale' && i.document === 'notas-version',
    );
    expect(staleItem).toBeDefined();
    expect(staleItem?.action?.name).toBe('build');
    expect(staleItem?.action?.args).toEqual(['notas-version']);

    // Agent: broken reference lint warning
    const agentItem = inbox1.items.find(
      (i) => i.owner === 'agent' && i.rule === 'broken-reference' && i.document === 'pruebas-aceptacion',
    );
    expect(agentItem).toBeDefined();

    // IDs are stable across reloads and counts match
    expect(inbox1.items.map((i) => i.id)).toEqual(inbox2.items.map((i) => i.id));
    expect(state.counts.inbox).toBe(inbox1.items.length);
  });

  it('supports review.yaml protocol (create, comment preservation, etag 409, outdated, CLI, check)', async () => {
    const { repoDir, packageDir } = createFixtureRepo();
    const reviewPath = path.join(packageDir, 'review.yaml');
    fs.writeFileSync(reviewPath, '# Comentario que debe preservarse\nitems: []\n', 'utf8');

    const srv = await bootServer(packageDir, repoDir);
    const cookie = `handover_ui=${srv.token}`;
    const origin = `http://127.0.0.1:${srv.port}`;

    // GET current file snippet to get real line sha256
    const snippetRes = await rawRequest(srv.port, {
      path: `/api/file?path=${encodeURIComponent('documents/pruebas-aceptacion/manual.md')}&line=9&context=1`,
      headers: { Cookie: cookie },
    });
    const snippet = JSON.parse(snippetRes.body) as FileSnippet;

    // POST /api/review creates R-0001
    const createRes = await rawRequest(srv.port, {
      method: 'POST',
      path: '/api/review',
      headers: { Cookie: cookie, Origin: origin },
      body: JSON.stringify({
        kind: 'answer',
        target: {
          document: 'pruebas-aceptacion',
          file: 'documents/pruebas-aceptacion/manual.md',
          line: 9,
          sha256: snippet.sha256,
        },
        prompt: '¿Quién prueba sin sesión? Nombre y cargo',
        reply: 'Ana Pérez, QA',
      }),
    });
    expect(createRes.status).toBe(201);
    const created = JSON.parse(createRes.body) as ReviewItem;
    expect(created.id).toBe('R-0001');
    expect(created.status).toBe('open');
    expect(created.outdated).toBe(false);
    const etagAfterCreate = String(createRes.headers.etag ?? '');
    expect(etagAfterCreate.length).toBeGreaterThan(2);

    // Comment preserved in review.yaml
    expect(fs.readFileSync(reviewPath, 'utf8')).toContain('# Comentario que debe preservarse');

    // Inbox item links open reviewId
    const inboxRes = await rawRequest(srv.port, { path: '/api/inbox', headers: { Cookie: cookie } });
    const inbox = JSON.parse(inboxRes.body) as InboxResponse;
    const markerItem = inbox.items.find((i) => i.rule === 'open-question');
    expect(markerItem?.reviewId).toBe('R-0001');

    // checkPackage reports review-open as warning normally, error with --final
    const pkg = loadPackage(packageDir);
    const normalCheck = await checkPackage({ pkg, final: false });
    expect(normalCheck.issues.find((i) => i.code === 'review-open')?.level).toBe('warning');
    const finalCheck = await checkPackage({ pkg, final: true });
    expect(finalCheck.issues.find((i) => i.code === 'review-open')?.level).toBe('error');

    // CLI review list --open --json
    const capList = createCaptureIo();
    const listCode = await runCli(['review', 'list', '--open', '--json', '--dir', packageDir], { io: capList.io });
    expect(listCode).toBe(0);
    const listed = JSON.parse(capList.logs.join('\n')) as { items: ReviewItem[] };
    expect(listed.items).toHaveLength(1);
    expect(listed.items[0].id).toBe('R-0001');

    // PATCH with stale If-Match -> 409 with current content and etag
    const conflictRes = await rawRequest(srv.port, {
      method: 'PATCH',
      path: '/api/review/R-0001',
      headers: { Cookie: cookie, Origin: origin, 'If-Match': '"stale-etag"' },
      body: JSON.stringify({ status: 'dismissed' }),
    });
    expect(conflictRes.status).toBe(409);
    const conflict = JSON.parse(conflictRes.body) as ApiError;
    expect(conflict.etag).toBeTruthy();
    expect(Array.isArray(conflict.current)).toBe(true);

    // PATCH with matching If-Match -> 200
    const patchRes = await rawRequest(srv.port, {
      method: 'PATCH',
      path: '/api/review/R-0001',
      headers: { Cookie: cookie, Origin: origin, 'If-Match': etagAfterCreate },
      body: JSON.stringify({ status: 'resolved', resolution: 'manual actualizado' }),
    });
    expect(patchRes.status).toBe(200);
    const patched = JSON.parse(patchRes.body) as ReviewItem;
    expect(patched.status).toBe('resolved');
    expect(patched.resolvedAt).toBeTruthy();
    expect(patched.resolution).toBe('manual actualizado');

    // Modify targeted line -> outdated becomes true on GET /api/review
    const manualPath = path.join(packageDir, 'documents', 'pruebas-aceptacion', 'manual.md');
    fs.writeFileSync(
      manualPath,
      fs.readFileSync(manualPath, 'utf8').replace('| Probador público | [por confirmar: ¿Quién prueba sin sesión? Nombre y cargo] | Pendiente |', '| Probador público | Ana Pérez | Listo |'),
      'utf8',
    );
    const getReviewRes = await rawRequest(srv.port, { path: '/api/review', headers: { Cookie: cookie } });
    expect(getReviewRes.status).toBe(200);
    const loaded = JSON.parse(getReviewRes.body) as { items: ReviewItem[]; etag: string };
    expect(loaded.items[0].outdated).toBe(true);

    // CLI review resolve works on a newly added open item
    const secondRes = await rawRequest(srv.port, {
      method: 'POST',
      path: '/api/review',
      headers: { Cookie: cookie, Origin: origin },
      body: JSON.stringify({
        kind: 'comment',
        target: { document: null, file: null, line: null, sha256: null },
        prompt: 'Nota general',
      }),
    });
    expect(secondRes.status).toBe(201);
    const capResolve = createCaptureIo();
    const resolveCode = await runCli(
      ['review', 'resolve', 'R-0002', '--note', 'aplicado en commit abc123', '--dir', packageDir],
      { io: capResolve.io },
    );
    expect(resolveCode).toBe(0);
    const afterResolve = JSON.parse(
      (await rawRequest(srv.port, { path: '/api/review', headers: { Cookie: cookie } })).body,
    ) as { items: ReviewItem[] };
    const r2 = afterResolve.items.find((i) => i.id === 'R-0002');
    expect(r2?.status).toBe('resolved');
    expect(r2?.resolution).toBe('aplicado en commit abc123');
    expect(fs.readFileSync(reviewPath, 'utf8')).toContain('# Comentario que debe preservarse');
  });

  it('validates actions allowlist, enforces single concurrent action (409), streams output + exit, and kills on close', async () => {
    const { repoDir, packageDir } = createFixtureRepo();
    const stubPath = path.join(repoDir, 'stub-cli.mjs');
    fs.writeFileSync(
      stubPath,
      `const args = process.argv.slice(2);
if (args[0] === 'sync') {
  console.log('TOKEN=super-secret-value');
  setTimeout(() => { console.log('done ' + args.join(' ')); process.exit(0); }, 250);
} else {
  console.log('long-running');
  setInterval(() => {}, 1000);
}
`,
      'utf8',
    );

    const srv = await bootServer(packageDir, repoDir, { cliEntry: stubPath });
    const cookie = `handover_ui=${srv.token}`;
    const origin = `http://127.0.0.1:${srv.port}`;

    // Disallowed action name and invalid args -> 400
    for (const body of [
      { name: 'shell', args: [] },
      { name: 'build', args: ['non-existent-doc'] },
      { name: 'sync', args: ['--unknown-flag'] },
      { name: 'extract-facts', args: ['extra'] },
    ]) {
      const bad = await rawRequest(srv.port, {
        method: 'POST',
        path: '/api/actions',
        headers: { Cookie: cookie, Origin: origin },
        body: JSON.stringify(body),
      });
      expect(bad.status).toBe(400);
    }

    // Unknown runId -> 404
    const missingStream = await rawRequest(srv.port, {
      path: '/api/actions/does-not-exist/stream',
      headers: { Cookie: cookie },
    });
    expect(missingStream.status).toBe(404);

    // Start valid action -> 202 { runId }
    const startRes = await rawRequest(srv.port, {
      method: 'POST',
      path: '/api/actions',
      headers: { Cookie: cookie, Origin: origin },
      body: JSON.stringify({ name: 'sync', args: [] }),
    });
    expect(startRes.status).toBe(202);
    const { runId } = JSON.parse(startRes.body) as ActionStart;
    expect(runId).toBeTruthy();

    // Concurrent action while busy -> 409
    const busyRes = await rawRequest(srv.port, {
      method: 'POST',
      path: '/api/actions',
      headers: { Cookie: cookie, Origin: origin },
      body: JSON.stringify({ name: 'check', args: [] }),
    });
    expect(busyRes.status).toBe(409);

    // Stream reaches exit event with redacted output
    const events = await readSseUntil<ActionEvent>(
      srv.port,
      `/api/actions/${encodeURIComponent(runId)}/stream`,
      { Cookie: cookie },
      (evs) => evs.some((e) => e.type === 'exit'),
    );
    const outputText = events
      .filter((e): e is Extract<ActionEvent, { type: 'output' }> => e.type === 'output')
      .map((e) => e.text)
      .join('');
    expect(outputText).toContain('TOKEN=***');
    expect(outputText).not.toContain('super-secret-value');
    expect(outputText).toContain('done sync');
    expect(events.at(-1)).toEqual({ type: 'exit', code: 0 });

    // Long-running action is killed cleanly when server closes
    const longRes = await rawRequest(srv.port, {
      method: 'POST',
      path: '/api/actions',
      headers: { Cookie: cookie, Origin: origin },
      body: JSON.stringify({ name: 'check', args: [] }),
    });
    expect(longRes.status).toBe(202);
    await srv.close();
    openServers.pop();
  });

  it('emits changed SSE event on package file write', async () => {
    const { repoDir, packageDir } = createFixtureRepo();
    const srv = await bootServer(packageDir, repoDir);
    const cookie = `handover_ui=${srv.token}`;
    const targetFile = path.join(packageDir, 'documents', 'notas-version', 'manual.md');

    const events = await readSseUntil<PackageEvent>(
      srv.port,
      '/api/events',
      { Cookie: cookie },
      (evs) => evs.some((e) => e.type === 'changed' && e.areas.includes('inbox')),
      5000,
      () => {
        setTimeout(() => {
          fs.appendFileSync(targetFile, '\n- Cambio extra.\n', 'utf8');
        }, 120);
      },
    );

    const changeEvent = events.find(
      (e): e is Extract<PackageEvent, { type: 'changed' }> => e.type === 'changed',
    );
    expect(changeEvent?.areas).toContain('state');
    expect(changeEvent?.areas).toContain('inbox');
  });

  it('supports anchored review comments (quote/lineEnd validation, block YAML, outdated by quote, list output, ?document filter)', async () => {
    const { repoDir, packageDir } = createFixtureRepo();
    const reviewPath = path.join(packageDir, 'review.yaml');
    const manifestPath = path.join(packageDir, 'handover.yaml');
    fs.writeFileSync(
      manifestPath,
      `${fs.readFileSync(manifestPath, 'utf8')}  - { type: manual-usuario, version: "1.0", status: draft }\n`,
      'utf8',
    );
    const muDir = path.join(packageDir, 'documents', 'manual-usuario');
    fs.mkdirSync(muDir, { recursive: true });
    const muFile = path.join(muDir, '01-intro.md');
    fs.writeFileSync(
      muFile,
      [
        '# Manual',
        '',
        '## 1. Introducción {#intro}',
        '',
        'Producto **{{product.name}}** con `npm start` y [guía](https://example.com).',
        '',
        'Texto de ejemplo para citar en revisión con bastante contenido adicional.',
      ].join('\n') + '\n',
      'utf8',
    );

    const srv = await bootServer(packageDir, repoDir);
    const cookie = `handover_ui=${srv.token}`;
    const origin = `http://127.0.0.1:${srv.port}`;

    // Validation: quote > 500 chars -> 400
    const tooLong = await rawRequest(srv.port, {
      method: 'POST',
      path: '/api/review',
      headers: { Cookie: cookie, Origin: origin },
      body: JSON.stringify({
        kind: 'comment',
        target: {
          document: 'manual-usuario',
          file: 'documents/manual-usuario/01-intro.md',
          line: 5,
          sha256: null,
          quote: 'a'.repeat(501),
        },
        prompt: 'Cita demasiado larga',
      }),
    });
    expect(tooLong.status).toBe(400);

    // Validation: lineEnd < line -> 400
    const badRange = await rawRequest(srv.port, {
      method: 'POST',
      path: '/api/review',
      headers: { Cookie: cookie, Origin: origin },
      body: JSON.stringify({
        kind: 'comment',
        target: {
          document: 'manual-usuario',
          file: 'documents/manual-usuario/01-intro.md',
          line: 7,
          lineEnd: 5,
          sha256: null,
        },
        prompt: 'Rango inválido',
      }),
    });
    expect(badRange.status).toBe(400);

    // Validation: lineEnd without line -> 400
    const rangeNoLine = await rawRequest(srv.port, {
      method: 'POST',
      path: '/api/review',
      headers: { Cookie: cookie, Origin: origin },
      body: JSON.stringify({
        kind: 'comment',
        target: {
          document: 'manual-usuario',
          file: 'documents/manual-usuario/01-intro.md',
          line: null,
          lineEnd: 5,
          sha256: null,
        },
        prompt: 'lineEnd sin line',
      }),
    });
    expect(rangeNoLine.status).toBe(400);

    // Valid POST with trimmed quote matching rendered text (resolved variable + stripped markdown)
    const create1 = await rawRequest(srv.port, {
      method: 'POST',
      path: '/api/review',
      headers: { Cookie: cookie, Origin: origin },
      body: JSON.stringify({
        kind: 'comment',
        target: {
          document: 'manual-usuario',
          file: 'documents/manual-usuario/01-intro.md',
          line: 5,
          lineEnd: 5,
          sha256: null,
          quote: '  Producto Sistema Demo con npm start y guía.  ',
        },
        prompt: 'Confirmar comando de inicio',
      }),
    });
    expect(create1.status).toBe(201);
    const item1 = JSON.parse(create1.body) as ReviewItem;
    expect(item1.target.quote).toBe('Producto Sistema Demo con npm start y guía.');
    expect(item1.target.lineEnd).toBe(5);
    expect(item1.outdated).toBe(false);

    // Valid POST on another document with a 500-char quote (padded with whitespace -> trimmed to 500)
    const longQuote = `${'x'.repeat(130)} salto\n${'y'.repeat(100)}`;
    const create2 = await rawRequest(srv.port, {
      method: 'POST',
      path: '/api/review',
      headers: { Cookie: cookie, Origin: origin },
      body: JSON.stringify({
        kind: 'edit-request',
        target: {
          document: 'pruebas-aceptacion',
          file: 'documents/pruebas-aceptacion/manual.md',
          line: 1,
          lineEnd: 3,
          sha256: null,
          quote: `  ${'z'.repeat(500)}  `,
        },
        prompt: 'Cita exactamente en el límite',
      }),
    });
    expect(create2.status).toBe(201);
    const item2 = JSON.parse(create2.body) as ReviewItem;
    expect(item2.target.quote).toHaveLength(500);

    // Another comment with multiline > 120 chars to verify CLI truncation
    const create3 = await rawRequest(srv.port, {
      method: 'POST',
      path: '/api/review',
      headers: { Cookie: cookie, Origin: origin },
      body: JSON.stringify({
        kind: 'comment',
        target: {
          document: 'manual-usuario',
          file: 'documents/manual-usuario/01-intro.md',
          line: 7,
          lineEnd: 7,
          sha256: null,
          quote: longQuote,
        },
        prompt: 'Verificar cita larga',
      }),
    });
    expect(create3.status).toBe(201);

    // review.yaml uses block-style YAML (no flow mapping braces for items)
    const yamlText = fs.readFileSync(reviewPath, 'utf8');
    expect(yamlText).not.toContain('items: [');
    expect(yamlText).toMatch(/target:\n\s+document: manual-usuario/);
    expect(yamlText).toContain('lineEnd: 5');
    expect(yamlText).toContain('quote: Producto Sistema Demo con npm start y guía.');

    // GET /api/review without ?document returns all 3 items
    const allRes = await rawRequest(srv.port, { path: '/api/review', headers: { Cookie: cookie } });
    expect(allRes.status).toBe(200);
    const allData = JSON.parse(allRes.body) as { items: ReviewItem[]; etag: string };
    expect(allData.items).toHaveLength(3);

    // GET /api/review?document=manual-usuario returns only matching items with same etag
    const filteredRes = await rawRequest(srv.port, {
      path: '/api/review?document=manual-usuario',
      headers: { Cookie: cookie },
    });
    expect(filteredRes.status).toBe(200);
    const filteredData = JSON.parse(filteredRes.body) as { items: ReviewItem[]; etag: string };
    expect(filteredData.etag).toBe(allData.etag);
    expect(filteredData.items.map((i) => i.id)).toEqual(['R-0001', 'R-0003']);

    // Shift lines down by inserting blank lines at top -> quote still found in whole file -> NOT outdated
    const origMu = fs.readFileSync(muFile, 'utf8');
    fs.writeFileSync(muFile, `\n\n\n${origMu}`, 'utf8');
    const afterShift = JSON.parse(
      (await rawRequest(srv.port, { path: '/api/review?document=manual-usuario', headers: { Cookie: cookie } })).body,
    ) as { items: ReviewItem[] };
    expect(afterShift.items.find((i) => i.id === 'R-0001')?.outdated).toBe(false);

    // Change the quoted line -> outdated becomes true even if sha256 would have matched
    fs.writeFileSync(
      muFile,
      origMu.replace('`npm start`', '`pnpm dev`'),
      'utf8',
    );
    const afterChange = JSON.parse(
      (await rawRequest(srv.port, { path: '/api/review?document=manual-usuario', headers: { Cookie: cookie } })).body,
    ) as { items: ReviewItem[] };
    expect(afterChange.items.find((i) => i.id === 'R-0001')?.outdated).toBe(true);

    // CLI review list (plain text) prints the quote on one line truncated to 120 chars
    const capList = createCaptureIo();
    const listCode = await runCli(['review', 'list', '--dir', packageDir], { io: capList.io });
    expect(listCode).toBe(0);
    const outLines = capList.logs;
    expect(outLines.some((l) => l.includes('"Producto Sistema Demo con npm start y guía."'))).toBe(true);
    const truncatedLine = outLines.find((l) => l.trim().startsWith(`"${'x'.repeat(50)}`))!;
    expect(truncatedLine).toBeDefined();
    // Strip leading `  "` and trailing `"` -> length 120, single line, ends with ellipsis
    const inner = truncatedLine.trim().slice(1, -1);
    expect(inner).not.toContain('\n');
    expect(inner).toHaveLength(120);
    expect(inner.endsWith('…')).toBe(true);
  });

  it('serves a localized HTML notice when dist/ui is not built', async () => {
    const { repoDir, packageDir } = createFixtureRepo();
    const srv = await bootServer(packageDir, repoDir, { uiDir: path.join(repoDir, 'no-ui-build') });

    const res = await rawRequest(srv.port, { path: '/any/client/route' });
    expect(res.status).toBe(200);
    expect(String(res.headers['content-type'])).toContain('text/html');
    expect(res.body).toContain('Interfaz web no compilada');
    expect(res.body).toContain('dist/ui');
  });
});

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { getDocumentOutputFilename, loadPackage } from '../src/manifest.js';
import { importTestResults, loadAllResults } from '../src/results.js';
import { mapPathToAreas } from '../src/ui/api/events.js';
import type {
  ApiError,
  DataPage,
  DependencyRow,
  DocumentView,
  EndpointRow,
  ResultsResponse,
  TableRow,
} from '../src/ui/contract.js';
import { startUiServer, type UiServerHandle } from '../src/ui/server.js';

const tempDirs: string[] = [];
const openServers: UiServerHandle[] = [];

function makeTempDir(prefix = 'handover-ui-v2-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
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

function createFixtureRepo(): {
  repoDir: string;
  packageDir: string;
  docDir: string;
  commit: string;
} {
  const repoDir = makeTempDir('handover-ui-v2-repo-');
  git(repoDir, 'init');
  git(repoDir, 'config', 'user.email', 'test@example.com');
  git(repoDir, 'config', 'user.name', 'Test User');

  fs.writeFileSync(path.join(repoDir, 'app.txt'), 'v1\n', 'utf8');
  git(repoDir, 'add', 'app.txt');
  git(repoDir, 'commit', '-m', 'Initial commit');
  const commit = git(repoDir, 'rev-parse', 'HEAD');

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
    version: "2.0"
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
  - { type: manual-usuario, version: "1.0", status: draft }
`;
  fs.writeFileSync(path.join(packageDir, 'handover.yaml'), manifest, 'utf8');
  fs.writeFileSync(path.join(docDir, 'manual.md'), '# Manual\n\n## 1. Inicio\n\nHola.\n', 'utf8');

  return { repoDir, packageDir, docDir, commit };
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

describe('handover ui v2 endpoints', () => {
  it('stores redacted capped test failures on import (JUnit, Vitest, Playwright) and serves them in /api/results', async () => {
    const { repoDir, packageDir, commit } = createFixtureRepo();
    const reportsDir = makeTempDir('handover-ui-v2-reports-');

    // JUnit with 60 failures, CDATA body, secret token, and very long message
    const longMsg = `DB_PASSWORD=supersecretpassword Bearer abcdef1234567890 ${'x'.repeat(600)}`;
    const junitCases = Array.from({ length: 60 }, (_, idx) => {
      if (idx === 0) {
        return `<testcase classname="auth" name="login fails"><failure><![CDATA[${longMsg}]]></failure></testcase>`;
      }
      return `<testcase classname="auth" name="case-${idx}"><failure message="boom-${idx}" /></testcase>`;
    }).join('\n');
    const junitPath = path.join(reportsDir, 'junit.xml');
    fs.writeFileSync(
      junitPath,
      `<?xml version="1.0"?><testsuite name="auth" tests="60" failures="60" errors="0" skipped="0">${junitCases}</testsuite>`,
      'utf8',
    );
    importTestResults({ packageDir, name: 'junit-suite', filePath: junitPath, repoDir, commit });

    // Vitest JSON with one assertion failure
    const vitestPath = path.join(reportsDir, 'vitest.json');
    fs.writeFileSync(
      vitestPath,
      JSON.stringify({
        numTotalTests: 2,
        numPassedTests: 1,
        numFailedTests: 1,
        numPendingTests: 0,
        numTodoTests: 0,
        testResults: [
          {
            name: 'src/math.test.ts',
            status: 'failed',
            assertionResults: [
              {
                title: 'adds numbers',
                fullName: 'math adds numbers',
                status: 'failed',
                failureMessages: ['expected 3 to equal 4 TOKEN=mysecret99'],
              },
            ],
          },
        ],
      }),
      'utf8',
    );
    importTestResults({ packageDir, name: 'vitest-suite', filePath: vitestPath, repoDir, commit });

    // Playwright JSON with one unexpected failure
    const pwPath = path.join(reportsDir, 'pw.json');
    fs.writeFileSync(
      pwPath,
      JSON.stringify({
        stats: { expected: 1, unexpected: 1, skipped: 0, flaky: 0, duration: 500 },
        suites: [
          {
            title: 'checkout',
            file: 'e2e/checkout.spec.ts',
            specs: [
              {
                title: 'completes payment',
                file: 'e2e/checkout.spec.ts',
                tests: [
                  {
                    status: 'unexpected',
                    results: [
                      {
                        status: 'failed',
                        error: { message: 'Locator timeout http://user:pwsecret@localhost/api' },
                      },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      }),
      'utf8',
    );
    importTestResults({ packageDir, name: 'pw-suite', filePath: pwPath, repoDir, commit });

    // Old file without `failures` remains backward compatible
    fs.writeFileSync(
      path.join(packageDir, 'results', 'legacy.json'),
      JSON.stringify({
        name: 'legacy',
        sourceFile: 'old.xml',
        format: 'junit',
        total: 5,
        passed: 5,
        failed: 0,
        skipped: 0,
        commit,
        dirty: false,
        importedAt: '2026-12-01T00:00:00.000Z',
      }),
      'utf8',
    );

    const loaded = loadAllResults(packageDir, 'es');
    expect(loaded.find((r) => r.name === 'junit-suite')?.failures).toHaveLength(50);

    const srv = await bootServer(packageDir, repoDir);
    const res = await rawRequest(srv.port, {
      path: '/api/results',
      headers: { Cookie: `handover_ui=${srv.token}` },
    });
    expect(res.status).toBe(200);
    const data = JSON.parse(res.body) as ResultsResponse;

    const junit = data.suites.find((s) => s.name === 'junit-suite')!;
    expect(junit.failures).toHaveLength(50);
    expect(junit.failures[0].suite).toBe('auth');
    expect(junit.failures[0].name).toBe('login fails');
    expect(junit.failures[0].message.length).toBeLessThanOrEqual(500);
    expect(junit.failures[0].message).not.toContain('supersecretpassword');
    expect(junit.failures[0].message).not.toContain('abcdef1234567890');
    expect(junit.failures[0].message).toContain('***');

    const vitest = data.suites.find((s) => s.name === 'vitest-suite')!;
    expect(vitest.failures).toHaveLength(1);
    expect(vitest.failures[0].name).toBe('math adds numbers');
    expect(vitest.failures[0].message).not.toContain('mysecret99');

    const pw = data.suites.find((s) => s.name === 'pw-suite')!;
    expect(pw.failures).toHaveLength(1);
    expect(pw.failures[0].suite).toBe('checkout');
    expect(pw.failures[0].name).toBe('completes payment');
    expect(pw.failures[0].message).not.toContain('pwsecret');

    const legacy = data.suites.find((s) => s.name === 'legacy')!;
    expect(legacy.failures).toEqual([]);
  });

  it('paginates, filters, and supports attention=1 for dependencies, schema, and api data', async () => {
    const { repoDir, packageDir, commit } = createFixtureRepo();
    const dataDir = path.join(packageDir, 'data');
    const notesDir = path.join(packageDir, 'notes');
    fs.mkdirSync(dataDir, { recursive: true });
    fs.mkdirSync(notesDir, { recursive: true });

    fs.writeFileSync(
      path.join(dataDir, 'dependencies.json'),
      JSON.stringify({
        extractor: 'dependencies',
        source: { lockfiles: ['pnpm-lock.yaml'] },
        commit,
        dirty: false,
        extractedAt: '2026-12-20T00:00:00.000Z',
        packages: [
          { name: 'alpha', version: '1.0.0', direct: true, dev: false, workspaces: ['.'], license: 'MIT', licenseSource: 'package.json' },
          { name: 'beta', version: '2.0.0', direct: true, dev: false, workspaces: ['.'], license: 'Apache-2.0', licenseSource: 'package.json' },
          { name: 'gamma', version: '1.2.3', direct: false, dev: false, workspaces: ['.'], license: 'NOASSERTION', licenseSource: 'none' },
          { name: 'vitest', version: '2.1.0', direct: true, dev: true, workspaces: ['.'], license: 'MIT', licenseSource: 'package.json' },
        ],
      }),
      'utf8',
    );
    const depsNotesYaml = '# Comentario deps\npurposes:\n  beta: "Motor HTTP"\n';
    fs.writeFileSync(path.join(notesDir, 'dependencies.yaml'), depsNotesYaml, 'utf8');
    const depsEtag = createHash('sha256').update(depsNotesYaml, 'utf8').digest('hex');

    fs.writeFileSync(
      path.join(dataDir, 'schema.json'),
      JSON.stringify({
        extractor: 'schema',
        source: { engine: 'postgres', method: 'pglite', migrate: null, serverVersion: '16' },
        commit,
        dirty: false,
        extractedAt: '2026-12-20T00:00:00.000Z',
        tables: [
          {
            schema: 'public',
            name: 'users',
            comment: null,
            columns: [{ name: 'id', type: 'int', nullable: false, default: null, comment: null }],
            constraints: [],
            indexes: [],
            triggers: [],
          },
          {
            schema: 'audit',
            name: 'logs',
            comment: 'Eventos',
            columns: [{ name: 'id', type: 'int', nullable: false, default: null, comment: null }],
            constraints: [],
            indexes: [],
            triggers: [],
          },
        ],
        functions: [],
      }),
      'utf8',
    );
    fs.writeFileSync(
      path.join(notesDir, 'schema.yaml'),
      'groups:\n  - title: Seguridad\n    tables: ["public.users"]\n',
      'utf8',
    );

    fs.writeFileSync(
      path.join(dataDir, 'api.json'),
      JSON.stringify({
        extractor: 'api',
        source: {
          format: 'openapi',
          specVersion: '3.1.0',
          location: 'openapi.yaml',
          method: 'file',
          title: 'Demo API',
          apiVersion: '1.0',
          basePath: null,
        },
        commit,
        dirty: false,
        extractedAt: '2026-12-20T00:00:00.000Z',
        tags: [{ name: 'orders', description: null }],
        securitySchemes: [],
        operations: [
          { method: 'GET', path: '/orders', operationId: null, tags: ['orders'], summary: null, description: null, deprecated: false, security: [], roles: [] },
          { method: 'POST', path: '/orders', operationId: null, tags: ['orders'], summary: 'Create order', description: null, deprecated: false, security: [], roles: [] },
        ],
      }),
      'utf8',
    );

    const srv = await bootServer(packageDir, repoDir);
    const cookie = `handover_ui=${srv.token}`;

    // dependencies pagination + etag
    const depPage = await rawRequest(srv.port, {
      path: '/api/data/dependencies?page=1&pageSize=2',
      headers: { Cookie: cookie },
    });
    expect(depPage.status).toBe(200);
    const depData = JSON.parse(depPage.body) as DataPage<DependencyRow>;
    expect(depData.total).toBe(4);
    expect(depData.page).toBe(1);
    expect(depData.pageSize).toBe(2);
    expect(depData.rows).toHaveLength(2);
    expect(depData.notesEtag).toBe(depsEtag);

    // pageSize capped at 500
    const depCap = await rawRequest(srv.port, {
      path: '/api/data/dependencies?pageSize=9999',
      headers: { Cookie: cookie },
    });
    expect((JSON.parse(depCap.body) as DataPage<DependencyRow>).pageSize).toBe(500);

    // dependencies attention=1: alpha (direct prod no purpose); gamma (NOASSERTION) is listed in its vendor group
    const depAtt = await rawRequest(srv.port, {
      path: '/api/data/dependencies?attention=1',
      headers: { Cookie: cookie },
    });
    const depAttBody = JSON.parse(depAtt.body) as DataPage<DependencyRow>;
    expect(depAttBody.rows.map((r) => r.name)).toEqual(['alpha']);
    expect(depAttBody.licenseGroups).toEqual([
      { vendor: 'gamma', pattern: 'gamma', patterns: ['gamma'], count: 1, direct: 0, packages: ['gamma@1.2.3'] },
    ]);

    // dependencies q filter
    const depQ = await rawRequest(srv.port, {
      path: '/api/data/dependencies?q=BET',
      headers: { Cookie: cookie },
    });
    expect((JSON.parse(depQ.body) as DataPage<DependencyRow>).rows.map((r) => r.name)).toEqual(['beta']);

    // schema attention=1 + group + multi-schema keys
    const schRes = await rawRequest(srv.port, {
      path: '/api/data/schema',
      headers: { Cookie: cookie },
    });
    const schData = JSON.parse(schRes.body) as DataPage<TableRow>;
    expect(schData.total).toBe(2);
    const users = schData.rows.find((r) => r.name === 'public.users')!;
    expect(users).toMatchObject({ key: 'public.users', group: 'Seguridad', columns: 1, undocumented: true });
    const schAtt = await rawRequest(srv.port, {
      path: '/api/data/schema?attention=1',
      headers: { Cookie: cookie },
    });
    expect((JSON.parse(schAtt.body) as DataPage<TableRow>).rows.map((r) => r.name)).toEqual(['public.users']);

    // api notesEtag null when missing, q filter, attention=1
    const apiRes = await rawRequest(srv.port, {
      path: '/api/data/api?attention=1&q=orders',
      headers: { Cookie: cookie },
    });
    const apiData = JSON.parse(apiRes.body) as DataPage<EndpointRow>;
    expect(apiData.notesEtag).toBeNull();
    expect(apiData.rows).toHaveLength(1);
    expect(apiData.rows[0]).toMatchObject({ key: 'GET /orders', method: 'GET', path: '/orders', tag: 'orders', summary: null });

    // Unknown kind -> 404, invalid pagination -> 400
    expect((await rawRequest(srv.port, { path: '/api/data/unknown', headers: { Cookie: cookie } })).status).toBe(404);
    expect((await rawRequest(srv.port, { path: '/api/data/api?page=0', headers: { Cookie: cookie } })).status).toBe(400);
  });

  it('supports PATCH /api/notes/:kind (create, update, remove, 409, unknown key 400, comment preservation)', async () => {
    const { repoDir, packageDir, commit } = createFixtureRepo();
    const dataDir = path.join(packageDir, 'data');
    fs.mkdirSync(dataDir, { recursive: true });

    fs.writeFileSync(
      path.join(dataDir, 'dependencies.json'),
      JSON.stringify({
        extractor: 'dependencies',
        source: { lockfiles: ['pnpm-lock.yaml'] },
        commit,
        dirty: false,
        extractedAt: '2026-12-20T00:00:00.000Z',
        packages: [
          { name: 'alpha', version: '1.0.0', direct: true, dev: false, workspaces: ['.'], license: 'MIT', licenseSource: 'package.json' },
        ],
      }),
      'utf8',
    );
    fs.writeFileSync(
      path.join(dataDir, 'schema.json'),
      JSON.stringify({
        extractor: 'schema',
        source: { engine: 'postgres', method: 'pglite', migrate: null, serverVersion: '16' },
        commit,
        dirty: false,
        extractedAt: '2026-12-20T00:00:00.000Z',
        tables: [
          { schema: 'public', name: 'users', comment: null, columns: [{ name: 'id', type: 'int', nullable: false, default: null, comment: null }], constraints: [], indexes: [], triggers: [] },
          { schema: 'audit', name: 'events', comment: null, columns: [{ name: 'id', type: 'int', nullable: false, default: null, comment: null }], constraints: [], indexes: [], triggers: [] },
        ],
        functions: [],
      }),
      'utf8',
    );
    fs.writeFileSync(
      path.join(dataDir, 'api.json'),
      JSON.stringify({
        extractor: 'api',
        source: { format: 'openapi', specVersion: '3.1.0', location: 'openapi.yaml', method: 'file', title: 'Demo API', apiVersion: '1.0', basePath: null },
        commit,
        dirty: false,
        extractedAt: '2026-12-20T00:00:00.000Z',
        tags: [],
        securitySchemes: [],
        operations: [
          { method: 'GET', path: '/orders', operationId: null, tags: ['orders'], summary: null, description: null, deprecated: false, security: [], roles: [] },
        ],
      }),
      'utf8',
    );

    const srv = await bootServer(packageDir, repoDir);
    const cookie = `handover_ui=${srv.token}`;
    const origin = `http://127.0.0.1:${srv.port}`;

    // Unknown key -> 400
    const badKey = await rawRequest(srv.port, {
      method: 'PATCH',
      path: '/api/notes/dependencies',
      headers: { Cookie: cookie, Origin: origin },
      body: JSON.stringify({ key: 'does-not-exist', field: 'purpose', value: 'x' }),
    });
    expect(badKey.status).toBe(400);

    // Mismatched field -> 400
    const badField = await rawRequest(srv.port, {
      method: 'PATCH',
      path: '/api/notes/dependencies',
      headers: { Cookie: cookie, Origin: origin },
      body: JSON.stringify({ key: 'alpha', field: 'summary', value: 'x' }),
    });
    expect(badField.status).toBe(400);

    // Create missing notes/dependencies.yaml
    const createDeps = await rawRequest(srv.port, {
      method: 'PATCH',
      path: '/api/notes/dependencies',
      headers: { Cookie: cookie, Origin: origin },
      body: JSON.stringify({ key: 'alpha', field: 'purpose', value: 'Utilidad central' }),
    });
    expect(createDeps.status).toBe(200);
    const depsEtag1 = String(createDeps.headers.etag ?? '');
    expect(depsEtag1.length).toBeGreaterThan(2);

    // Add comment manually and update with valid etag -> comment preserved
    const depsNotesPath = path.join(packageDir, 'notes', 'dependencies.yaml');
    const withComment = `# Nota del equipo\n${fs.readFileSync(depsNotesPath, 'utf8')}`;
    fs.writeFileSync(depsNotesPath, withComment, 'utf8');
    const commentedEtag = createHash('sha256').update(withComment, 'utf8').digest('hex');

    // Stale etag -> 409
    const conflictRes = await rawRequest(srv.port, {
      method: 'PATCH',
      path: '/api/notes/dependencies',
      headers: { Cookie: cookie, Origin: origin, 'If-Match': depsEtag1 },
      body: JSON.stringify({ key: 'alpha', field: 'purpose', value: 'Otro' }),
    });
    expect(conflictRes.status).toBe(409);
    const conflictBody = JSON.parse(conflictRes.body) as ApiError;
    expect(conflictBody.etag).toBe(commentedEtag);

    // Update with current etag
    const updateDeps = await rawRequest(srv.port, {
      method: 'PATCH',
      path: '/api/notes/dependencies',
      headers: { Cookie: cookie, Origin: origin, 'If-Match': `"${commentedEtag}"` },
      body: JSON.stringify({ key: 'alpha', field: 'purpose', value: 'Actualizado' }),
    });
    expect(updateDeps.status).toBe(200);
    expect(fs.readFileSync(depsNotesPath, 'utf8')).toContain('# Nota del equipo');
    expect(fs.readFileSync(depsNotesPath, 'utf8')).toContain('Actualizado');

    // Remove field with value: null
    const removeDeps = await rawRequest(srv.port, {
      method: 'PATCH',
      path: '/api/notes/dependencies',
      headers: { Cookie: cookie, Origin: origin, 'If-Match': String(updateDeps.headers.etag) },
      body: JSON.stringify({ key: 'alpha', field: 'purpose', value: null }),
    });
    expect(removeDeps.status).toBe(200);
    expect((JSON.parse(removeDeps.body) as DependencyRow).purpose).toBeNull();

    // Schema qualified key with dot
    const schPatch = await rawRequest(srv.port, {
      method: 'PATCH',
      path: '/api/notes/schema',
      headers: { Cookie: cookie, Origin: origin },
      body: JSON.stringify({ key: 'public.users', field: 'description', value: 'Cuentas de usuario' }),
    });
    expect(schPatch.status).toBe(200);
    expect((JSON.parse(schPatch.body) as TableRow)).toMatchObject({
      key: 'public.users',
      description: 'Cuentas de usuario',
      undocumented: false,
    });

    // API operation key
    const apiPatch = await rawRequest(srv.port, {
      method: 'PATCH',
      path: '/api/notes/api',
      headers: { Cookie: cookie, Origin: origin },
      body: JSON.stringify({ key: 'GET /orders', field: 'summary', value: 'Lista pedidos' }),
    });
    expect(apiPatch.status).toBe(200);
    expect((JSON.parse(apiPatch.body) as EndpointRow)).toMatchObject({
      key: 'GET /orders',
      summary: 'Lista pedidos',
    });
  });

  it('renders GET /api/documents/:type with expanded blocks, escaped HTML, asset URLs, outline, lint, and pdfUrl', async () => {
    const { repoDir, packageDir, docDir, commit } = createFixtureRepo();
    fs.mkdirSync(path.join(docDir, 'assets'), { recursive: true });
    fs.mkdirSync(path.join(docDir, 'dist'), { recursive: true });
    fs.writeFileSync(path.join(docDir, 'assets', 'inicio.png'), 'png', 'utf8');
    const pkg = loadPackage(packageDir);
    const muDoc = pkg.documents.find((d) => d.type === 'manual-usuario')!;
    const pdfName = getDocumentOutputFilename(muDoc, pkg.mode).replace(/\.docx$/i, '.pdf');
    fs.writeFileSync(path.join(docDir, 'dist', pdfName), '%PDF-1.4', 'utf8');

    fs.writeFileSync(
      path.join(packageDir, 'findings.yaml'),
      `- id: H-001
  title: "Prueba hallazgo"
  severity: low
  where: "app"
  found:
    date: "2026-12-10"
  status: open
`,
      'utf8',
    );

    fs.writeFileSync(
      path.join(docDir, 'manual.md'),
      `# Manual de usuario

## 1. Introducción {#intro}

Producto: **{{product.name}}** en commit {{source.commit}}.

Texto inseguro: <script>alert(1)</script> y [malo](javascript:alert(2)).

![Pantalla de inicio](assets/inicio.png)

## 2. Hallazgos

[[HALLAZGOS estado=todos]]

Véase la sección 99.9.
`,
      'utf8',
    );

    const srv = await bootServer(packageDir, repoDir);
    const cookie = `handover_ui=${srv.token}`;

    const notFound = await rawRequest(srv.port, {
      path: '/api/documents/no-existe',
      headers: { Cookie: cookie },
    });
    expect(notFound.status).toBe(404);

    const res = await rawRequest(srv.port, {
      path: '/api/documents/manual-usuario',
      headers: { Cookie: cookie },
    });
    expect(res.status).toBe(200);
    const view = JSON.parse(res.body) as DocumentView;

    expect(view.type).toBe('manual-usuario');
    expect(view.build).toBe('missing');
    expect(view.pdfUrl).toContain('/api/asset?path=');
    expect(view.outline).toEqual([
      { level: 2, text: '1. Introducción', anchor: 'intro' },
      { level: 2, text: '2. Hallazgos', anchor: '2-hallazgos' },
    ]);

    // Variables and [[HALLAZGOS]] expanded
    expect(view.html).toContain('Sistema Demo');
    expect(view.html).toContain(commit.slice(0, 7));
    expect(view.html).toContain('<table>');
    expect(view.html).toContain('H-001');
    expect(view.html).toContain('Prueba hallazgo');

    // Escaped HTML and disallowed javascript: link
    expect(view.html).not.toContain('<script>');
    expect(view.html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(view.html).not.toContain('javascript:');

    // Image rewritten to /api/asset
    expect(view.html).toContain(
      'src="/api/asset?path=documents%2Fmanual-usuario%2Fassets%2Finicio.png"',
    );

    // Lint issues include file + line
    const brokenRef = view.lint.find((i) => i.rule === 'broken-reference');
    expect(brokenRef).toBeDefined();
    expect(brokenRef?.file).toBe('documents/manual-usuario/manual.md');
    expect(brokenRef?.line).toBeGreaterThan(0);
  });

  it('maps notes/* to data and documents/* to state in events.ts', () => {
    expect(mapPathToAreas('notes/dependencies.yaml')).toContain('data');
    expect(mapPathToAreas('notes/schema.yaml')).toContain('data');
    expect(mapPathToAreas('notes/api.yaml')).toContain('data');
    expect(mapPathToAreas('documents/manual-usuario/manual.md')).toContain('state');
  });

  it('annotates DocumentView.html blocks with data-src across multi-chapter files and data blocks', async () => {
    const { repoDir, packageDir, docDir } = createFixtureRepo();
    // Replace single manual.md with two numbered chapter files
    fs.rmSync(path.join(docDir, 'manual.md'));
    fs.mkdirSync(path.join(docDir, 'assets'), { recursive: true });
    fs.writeFileSync(path.join(docDir, 'assets', 'pantalla.png'), 'png', 'utf8');

    fs.writeFileSync(
      path.join(packageDir, 'findings.yaml'),
      `- id: H-001
  title: "Hallazgo de prueba"
  severity: medium
  where: "web"
  found:
    date: "2026-12-10"
  status: open
`,
      'utf8',
    );

    // Chapter 1: 01-intro.md
    const ch1 = [
      '# Manual Multi-Capítulo',       // line 1
      '',                              // line 2
      '## 1. Inicio {#inicio}',        // line 3
      '',                              // line 4
      'Párrafo inicial.',              // line 5
      '',                              // line 6
      '- Elemento raíz',               // line 7
      '  - Elemento hijo',             // line 8
      '',                              // line 9
      '| Campo | Valor |',             // line 10
      '| --- | --- |',                 // line 11
      '| Uno | Dos |',                 // line 12
      '| Tres | Cuatro |',             // line 13
      '',                              // line 14
      '> **Nota:** Aviso importante.', // line 15
      '',                              // line 16
      '![Captura](assets/pantalla.png)', // line 17
      '',                              // line 18
      '```bash',                       // line 19
      'echo hola',                     // line 20
      '```',                           // line 21
    ].join('\n');
    fs.writeFileSync(path.join(docDir, '01-intro.md'), `${ch1}\n`, 'utf8');

    // Chapter 2: 02-hallazgos.md
    const ch2 = [
      '## 2. Hallazgos',               // line 1
      '',                              // line 2
      'Listado generado:',             // line 3
      '',                              // line 4
      '[[HALLAZGOS estado=todos]]',    // line 5
    ].join('\n');
    fs.writeFileSync(path.join(docDir, '02-hallazgos.md'), `${ch2}\n`, 'utf8');

    const srv = await bootServer(packageDir, repoDir);
    const cookie = `handover_ui=${srv.token}`;
    const res = await rawRequest(srv.port, {
      path: '/api/documents/manual-usuario',
      headers: { Cookie: cookie },
    });
    expect(res.status).toBe(200);
    const view = JSON.parse(res.body) as DocumentView;

    // Heading keeps id anchor and carries data-src
    expect(view.html).toContain(
      '<h2 id="inicio" data-src="documents/manual-usuario/01-intro.md:3">1. Inicio</h2>',
    );
    // Paragraph
    expect(view.html).toContain(
      '<p data-src="documents/manual-usuario/01-intro.md:5">Párrafo inicial.</p>',
    );
    // Root and nested list items
    expect(view.html).toContain(
      '<li data-src="documents/manual-usuario/01-intro.md:7">Elemento raíz',
    );
    expect(view.html).toContain(
      '<li data-src="documents/manual-usuario/01-intro.md:8">Elemento hijo</li>',
    );
    // Markdown table body rows carry their own row line numbers (12 and 13), not the header line (10)
    expect(view.html).toContain(
      '<tr data-src="documents/manual-usuario/01-intro.md:10"><th>Campo</th><th>Valor</th></tr>',
    );
    expect(view.html).toContain(
      '<tr data-src="documents/manual-usuario/01-intro.md:12"><td>Uno</td><td>Dos</td></tr>',
    );
    expect(view.html).toContain(
      '<tr data-src="documents/manual-usuario/01-intro.md:13"><td>Tres</td><td>Cuatro</td></tr>',
    );
    // Callout aside, figure, and pre
    expect(view.html).toContain(
      '<aside class="callout callout-note" data-src="documents/manual-usuario/01-intro.md:15">Aviso importante.</aside>',
    );
    expect(view.html).toContain(
      '<figure data-src="documents/manual-usuario/01-intro.md:17">',
    );
    expect(view.html).toContain(
      '<pre data-src="documents/manual-usuario/01-intro.md:19"><code class="language-bash">echo hola</code></pre>',
    );
    // Chapter 2 heading and expanded [[HALLAZGOS]] data block row carry chapter 2 paths and marker line 5
    expect(view.html).toContain(
      '<h2 id="2-hallazgos" data-src="documents/manual-usuario/02-hallazgos.md:1">2. Hallazgos</h2>',
    );
    expect(view.html).toContain(
      '<p data-src="documents/manual-usuario/02-hallazgos.md:3">Listado generado:</p>',
    );
    expect(view.html).toContain(
      '<tr data-src="documents/manual-usuario/02-hallazgos.md:5"><td>H-001</td>',
    );
    // No backslashes inside data-src
    const dataSrcValues = [...view.html.matchAll(/data-src="([^"]*)"/g)].map((m) => m[1]);
    expect(dataSrcValues.length).toBeGreaterThanOrEqual(10);
    for (const val of dataSrcValues) {
      expect(val).not.toContain('\\');
    }
  });
});

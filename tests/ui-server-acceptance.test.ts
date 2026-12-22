import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import YAML from 'yaml';
import { afterEach, describe, expect, it } from 'vitest';
import { createEventHub, mapPathToAreas } from '../src/ui/api/events.js';
import type { AcceptanceResponse, ApiError, TraceabilityResponse } from '../src/ui/contract.js';
import { startUiServer, type UiServerHandle } from '../src/ui/server.js';

const tempDirs: string[] = [];
const openServers: UiServerHandle[] = [];

function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

const DOCUMENT = `# Plan de aceptación

## 5. Casos de prueba de aceptación

### 5.1 Acceso y sesión

Tabla: Casos de prueba - acceso
| ID | Objetivo y prioridad | Trazabilidad | Precondiciones | Pasos | Resultado esperado |
|---|---|---|---|---|---|
| PA-001 | Crítico. Verificar el ingreso. | CP-01 | Cuenta activa | 1. Abrir. 2. Ingresar. | Se abre el inicio |
| PA-002 | Normal. Cerrar sesión. | CP-01 | PA-001 | 1. Pulsar salir. | Vuelve al ingreso |

## 6. Registro de ejecución

[[REGISTRO_ACEPTACION]]
`;

function createFixture(options: { document?: boolean } = {}) {
  const repoDir = fs.mkdtempSync(path.join(os.tmpdir(), 'handover-ui-accept-'));
  tempDirs.push(repoDir);
  git(repoDir, 'init');
  git(repoDir, 'config', 'user.email', 'test@example.com');
  git(repoDir, 'config', 'user.name', 'Test User');
  fs.writeFileSync(path.join(repoDir, 'app.txt'), 'v1\n');
  git(repoDir, 'add', 'app.txt');
  git(repoDir, 'commit', '-m', 'First');
  const commit = git(repoDir, 'rev-parse', 'HEAD');
  const packageDir = path.join(repoDir, 'docs', 'handover');
  const type = options.document === false ? 'manual-usuario' : 'pruebas-aceptacion';
  const docDir = path.join(packageDir, 'documents', type);
  fs.mkdirSync(docDir, { recursive: true });
  fs.writeFileSync(
    path.join(packageDir, 'handover.yaml'),
    `locale: es
brand: { primaryColor: "#1F4E79", font: Calibri }
delivery:
  codePrefix: DEMO
  product: { name: "Sistema Demo", version: "1.0" }
  source: { repo: "../..", commit: "${commit}", branch: main }
  client:
    organization: "Cliente Demo"
    representative: { name: "Carlos Ruiz", role: "Gerente" }
  provider: { name: "Equipo Dev", members: ["Dev Uno"] }
  dates: { delivery: "2026-12-21" }
documents:
  - { type: ${type}, version: "1.0", status: draft }
`,
  );
  fs.writeFileSync(path.join(docDir, 'manual.md'), options.document === false ? '# Manual\n\n## 1. Inicio\n\nHola.\n' : DOCUMENT);
  return { repoDir, packageDir };
}

interface Res {
  status: number;
  headers: http.IncomingHttpHeaders;
  json: unknown;
}

function request(srv: UiServerHandle, method: string, pathname: string, options: { body?: unknown; ifMatch?: string | null; cookie?: boolean } = {}): Promise<Res> {
  return new Promise((resolve, reject) => {
    const body = options.body === undefined ? undefined : JSON.stringify(options.body);
    const req = http.request(
      {
        host: '127.0.0.1',
        port: srv.port,
        method,
        path: pathname,
        headers: {
          ...(options.cookie === false ? {} : { Cookie: `handover_ui=${srv.token}` }),
          ...(method === 'GET' ? {} : { Origin: `http://127.0.0.1:${srv.port}` }),
          ...(body !== undefined ? { 'Content-Type': 'application/json', 'Content-Length': String(Buffer.byteLength(body)) } : {}),
          ...(options.ifMatch ? { 'If-Match': `"${options.ifMatch}"` } : {}),
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          resolve({ status: res.statusCode ?? 0, headers: res.headers, json: text ? JSON.parse(text) : null });
        });
      },
    );
    req.on('error', reject);
    if (body !== undefined) req.write(body);
    req.end();
  });
}

async function boot(packageDir: string, repoDir: string): Promise<UiServerHandle> {
  const srv = await startUiServer({ packageDir, repoDir, port: 0, locale: 'es' });
  openServers.push(srv);
  return srv;
}

afterEach(async () => {
  while (openServers.length > 0) await openServers.pop()!.close();
  while (tempDirs.length > 0) fs.rmSync(tempDirs.pop()!, { recursive: true, force: true, maxRetries: 30, retryDelay: 200 }); // Windows releases watched folders late
});

const view = (r: Res): AcceptanceResponse => r.json as AcceptanceResponse;
const etagOf = (r: Res): string => String(r.headers.etag).replace(/"/g, '');

describe('GET /api/acceptance', () => {
  it('requires the session cookie', async () => {
    const { packageDir, repoDir } = createFixture();
    const srv = await boot(packageDir, repoDir);
    expect((await request(srv, 'GET', '/api/acceptance', { cookie: false })).status).toBe(401);
  });

  it('lists the cases of the document with everything pending when acceptance.yaml does not exist', async () => {
    const { packageDir, repoDir } = createFixture();
    const srv = await boot(packageDir, repoDir);
    const res = await request(srv, 'GET', '/api/acceptance');
    expect(res.status).toBe(200);
    const body = view(res);
    expect(body.available).toBe(true);
    expect(body.etag).toBeNull();
    expect(body.cases.map((c) => [c.id, c.group, c.critical, c.result])).toEqual([
      ['PA-001', '5.1 Acceso y sesión', true, 'pending'],
      ['PA-002', '5.1 Acceso y sesión', false, 'pending'],
    ]);
    expect(body.cases[0]).toMatchObject({ objective: 'Verificar el ingreso.', steps: '1. Abrir. 2. Ingresar.', expected: 'Se abre el inicio' });
    expect(body.totals).toMatchObject({ total: 2, critical: 1, pending: 2 });
    expect(body.criterionMet).toBe(false);
    expect(Array.isArray(body.finalCheck)).toBe(true);
  });

  it('is not available without a pruebas-aceptacion document', async () => {
    const { packageDir, repoDir } = createFixture({ document: false });
    const srv = await boot(packageDir, repoDir);
    const body = view(await request(srv, 'GET', '/api/acceptance'));
    expect(body.available).toBe(false);
    expect(body.cases).toEqual([]);
  });

  it('answers 400 for an invalid acceptance.yaml', async () => {
    const { packageDir, repoDir } = createFixture();
    fs.writeFileSync(path.join(packageDir, 'acceptance.yaml'), 'cases:\n  PA-001: { result: maybe }\n');
    const srv = await boot(packageDir, repoDir);
    const res = await request(srv, 'GET', '/api/acceptance');
    expect(res.status).toBe(400);
    expect((res.json as ApiError).error).toContain('acceptance');
  });
});

describe('PATCH /api/acceptance/cases/:id', () => {
  it('creates acceptance.yaml without If-Match, then needs the current etag and keeps comments', async () => {
    const { packageDir, repoDir } = createFixture();
    const srv = await boot(packageDir, repoDir);
    const first = await request(srv, 'PATCH', '/api/acceptance/cases/PA-001', { body: { result: 'pass', tester: 'Ana', date: '2026-12-21' } });
    expect(first.status).toBe(200);
    expect(view(first).cases[0]).toMatchObject({ result: 'pass', tester: 'Ana', date: '2026-12-21' });
    expect(view(first).etag).toBe(etagOf(first));
    const file = path.join(packageDir, 'acceptance.yaml');
    expect(YAML.parse(fs.readFileSync(file, 'utf8'))).toEqual({ cases: { 'PA-001': { result: 'pass', tester: 'Ana', date: '2026-12-21' } }, observations: [] });

    // Stale or missing If-Match: 409 with the current state.
    const stale = await request(srv, 'PATCH', '/api/acceptance/cases/PA-002', { body: { result: 'na' }, ifMatch: 'deadbeef' });
    expect(stale.status).toBe(409);
    expect((stale.json as ApiError).etag).toBe(etagOf(first));
    expect(((stale.json as ApiError).current as AcceptanceResponse).cases[0].result).toBe('pass');
    expect((await request(srv, 'PATCH', '/api/acceptance/cases/PA-002', { body: { result: 'na' } })).status).toBe(409);

    // A comment typed by hand survives the next write.
    fs.writeFileSync(file, `# registro del cliente\n${fs.readFileSync(file, 'utf8')}`);
    const current = await request(srv, 'GET', '/api/acceptance');
    const second = await request(srv, 'PATCH', '/api/acceptance/cases/PA-002', { body: { result: 'na', actual: 'No corresponde' }, ifMatch: etagOf(current) });
    expect(second.status).toBe(200);
    const text = fs.readFileSync(file, 'utf8');
    expect(text.startsWith('# registro del cliente')).toBe(true);
    expect(YAML.parse(text).cases['PA-002']).toEqual({ result: 'na', actual: 'No corresponde' });
    expect(fs.readdirSync(packageDir).filter((f) => f.endsWith('.tmp'))).toEqual([]);
  });

  it('back to pending removes the result and an emptied record', async () => {
    const { packageDir, repoDir } = createFixture();
    const srv = await boot(packageDir, repoDir);
    const set = await request(srv, 'PATCH', '/api/acceptance/cases/PA-001', { body: { result: 'fail' } });
    const reset = await request(srv, 'PATCH', '/api/acceptance/cases/PA-001', { body: { result: 'pending' }, ifMatch: etagOf(set) });
    expect(reset.status).toBe(200);
    expect(view(reset).cases[0].result).toBe('pending');
    expect(YAML.parse(fs.readFileSync(path.join(packageDir, 'acceptance.yaml'), 'utf8')).cases).toEqual({});
  });

  it('validates the id and the body', async () => {
    const { packageDir, repoDir } = createFixture();
    const srv = await boot(packageDir, repoDir);
    expect((await request(srv, 'PATCH', '/api/acceptance/cases/PA-999', { body: { result: 'pass' } })).status).toBe(404);
    expect((await request(srv, 'PATCH', '/api/acceptance/cases/PA-001', { body: { result: 'maybe' } })).status).toBe(400);
    expect((await request(srv, 'PATCH', '/api/acceptance/cases/PA-001', { body: { date: '21/12/2026' } })).status).toBe(400);
    expect((await request(srv, 'PATCH', '/api/acceptance/cases/PA-001', { body: { other: 1 } })).status).toBe(400);
    expect(fs.existsSync(path.join(packageDir, 'acceptance.yaml'))).toBe(false);
  });
});

describe('observations', () => {
  it('creates observations with the next id, resolves them and rejects unknown cases', async () => {
    const { packageDir, repoDir } = createFixture();
    const srv = await boot(packageDir, repoDir);
    const created = await request(srv, 'POST', '/api/acceptance/observations', { body: { caseId: 'PA-001', description: 'No abre el inicio', severity: 'critical', action: 'Corregir' } });
    expect(created.status).toBe(201);
    expect(view(created).observations).toEqual([{ id: 'OBS-001', caseId: 'PA-001', description: 'No abre el inicio', severity: 'critical', action: 'Corregir', status: 'open', finding: null }]);
    expect(view(created).cases[0].observations).toEqual(['OBS-001']);
    expect(view(created).criterionMet).toBe(false);

    const second = await request(srv, 'POST', '/api/acceptance/observations', { body: { caseId: 'PA-002', description: 'Lento', severity: 'low' }, ifMatch: etagOf(created) });
    expect(view(second).observations[1].id).toBe('OBS-002');

    expect((await request(srv, 'POST', '/api/acceptance/observations', { body: { caseId: 'PA-002', description: 'x', severity: 'low' }, ifMatch: etagOf(created) })).status).toBe(409);
    expect((await request(srv, 'POST', '/api/acceptance/observations', { body: { caseId: 'PA-404', description: 'x', severity: 'low' }, ifMatch: etagOf(second) })).status).toBe(404);
    expect((await request(srv, 'POST', '/api/acceptance/observations', { body: { caseId: 'PA-001', description: 'x', severity: 'grave' }, ifMatch: etagOf(second) })).status).toBe(400);

    const resolved = await request(srv, 'PATCH', '/api/acceptance/observations/OBS-001', { body: { status: 'resolved' }, ifMatch: etagOf(second) });
    expect(resolved.status).toBe(200);
    expect(view(resolved).observations[0].status).toBe('resolved');
    expect((await request(srv, 'PATCH', '/api/acceptance/observations/OBS-009', { body: { status: 'resolved' }, ifMatch: etagOf(resolved) })).status).toBe(404);
    expect((await request(srv, 'PATCH', '/api/acceptance/observations/OBS-001', { body: { status: 'closed' }, ifMatch: etagOf(resolved) })).status).toBe(400);
  });

  it('promote copies the observation to findings.yaml with the next free id and links it once', async () => {
    const { packageDir, repoDir } = createFixture();
    fs.writeFileSync(
      path.join(packageDir, 'findings.yaml'),
      `# hallazgos
- id: H-005
  title: Otro
  severity: low
  where: api
  found: { date: 2026-12-01 }
  status: open
`,
    );
    const srv = await boot(packageDir, repoDir);
    await request(srv, 'PATCH', '/api/acceptance/cases/PA-001', { body: { result: 'fail', tester: 'Ana' } });
    const cur = await request(srv, 'GET', '/api/acceptance');
    const obs = await request(srv, 'POST', '/api/acceptance/observations', { body: { caseId: 'PA-001', description: 'No abre el inicio\nSale error 500', severity: 'critical', action: 'Corregir el inicio' }, ifMatch: etagOf(cur) });
    const promoted = await request(srv, 'PATCH', '/api/acceptance/observations/OBS-001', { body: { promote: true }, ifMatch: etagOf(obs) });
    expect(promoted.status).toBe(200);
    expect(view(promoted).observations[0].finding).toBe('H-006');

    const findingsText = fs.readFileSync(path.join(packageDir, 'findings.yaml'), 'utf8');
    expect(findingsText.startsWith('# hallazgos')).toBe(true);
    const findings = YAML.parse(findingsText) as Array<Record<string, unknown>>;
    expect(findings).toHaveLength(2);
    expect(findings[1]).toMatchObject({ id: 'H-006', title: 'No abre el inicio', severity: 'high', status: 'open', found: { by: 'Ana' } });
    expect(String(findings[1].note)).toContain('OBS-001');
    expect(String(findings[1].note)).toContain('PA-001');
    expect(String(findings[1].where)).toContain('PA-001');

    const again = await request(srv, 'PATCH', '/api/acceptance/observations/OBS-001', { body: { promote: true }, ifMatch: etagOf(promoted) });
    expect(again.status).toBe(400);
    expect(YAML.parse(fs.readFileSync(path.join(packageDir, 'findings.yaml'), 'utf8'))).toHaveLength(2);
  });

  it('promote creates findings.yaml when it does not exist (medium maps to medium)', async () => {
    const { packageDir, repoDir } = createFixture();
    const srv = await boot(packageDir, repoDir);
    const obs = await request(srv, 'POST', '/api/acceptance/observations', { body: { caseId: 'PA-002', description: 'Texto cortado', severity: 'medium' } });
    const promoted = await request(srv, 'PATCH', '/api/acceptance/observations/OBS-001', { body: { promote: true }, ifMatch: etagOf(obs) });
    expect(view(promoted).observations[0].finding).toBe('H-001');
    expect(YAML.parse(fs.readFileSync(path.join(packageDir, 'findings.yaml'), 'utf8'))).toMatchObject([{ id: 'H-001', severity: 'medium' }]);
  });
});

describe('GET /api/acceptance/traceability', () => {
  it('requires auth, returns features shape, and reports inconsistencies', async () => {
    const { packageDir, repoDir } = createFixture();
    fs.writeFileSync(
      path.join(packageDir, 'documents', 'pruebas-aceptacion', 'manual.md'),
      `# Plan de aceptación

## 4. Diseño de pruebas

Tabla: Características
| ID | Característica a probar | Rol | Trazabilidad (requisito o manual) | Casos |
|---|---|---|---|---|
| CP-01 | Acceso y sesión | Usuario | {{ref:manual-usuario#faltante}} | PA-001, PA-099 |

## 5. Casos de prueba de aceptación

Tabla: Casos
| ID | Objetivo y prioridad | Trazabilidad | Pasos | Resultado esperado |
|---|---|---|---|---|
| PA-001 | Crítico. Ingresar. | CP-01 | 1. Abrir. | Abre |
| PA-002 | Normal. Salir. | — | 1. Salir. | Sale |
`,
    );
    const srv = await boot(packageDir, repoDir);
    expect((await request(srv, 'GET', '/api/acceptance/traceability', { cookie: false })).status).toBe(401);
    const res = await request(srv, 'GET', '/api/acceptance/traceability');
    expect(res.status).toBe(200);
    const body = res.json as TraceabilityResponse;
    expect(body.available).toBe(true);
    expect(body.features).toEqual([
      {
        id: 'CP-01',
        feature: 'Acceso y sesión',
        role: 'Usuario',
        coverage: 'partial',
        cases: [{ id: 'PA-001', critical: true, result: 'pending' }],
        manual: [{ anchor: 'faltante', heading: null, missing: true }],
        findings: [],
      },
    ]);
    expect(body.inconsistencies.map((i) => i.kind)).toEqual(['case-missing', 'case-orphan']);
    expect(body.inconsistencies[0].message).toContain('PA-099');
    expect(body.inconsistencies[0].fix).toBeTruthy();
  });
});

describe('final check and events', () => {
  it('finalCheck reports a failed critical case once the state is recomputed', async () => {
    const { packageDir, repoDir } = createFixture();
    const srv = await boot(packageDir, repoDir);
    await request(srv, 'GET', '/api/state'); // first computation
    await request(srv, 'PATCH', '/api/acceptance/cases/PA-001', { body: { result: 'fail' } });
    // The watcher invalidates the cached checks; the first request after that starts the recomputation.
    let rules: string[] = [];
    for (let i = 0; i < 40 && !rules.includes('acceptance-critical-failed'); i++) {
      rules = view(await request(srv, 'GET', '/api/acceptance')).finalCheck.map((x) => x.rule);
      if (!rules.includes('acceptance-critical-failed')) await new Promise((r) => setTimeout(r, 250));
    }
    expect(rules).toContain('acceptance-critical-failed');
    const item = view(await request(srv, 'GET', '/api/acceptance')).finalCheck.find((x) => x.rule === 'acceptance-critical-failed');
    expect(item).toMatchObject({ document: 'pruebas-aceptacion' });
    expect(item!.message).not.toContain('[pruebas-aceptacion]');
  });

  it('maps acceptance.yaml changes to the acceptance area and invalidates through the hub callback', async () => {
    expect(mapPathToAreas('acceptance.yaml')).toEqual(['acceptance', 'state', 'inbox']);
    const { packageDir, repoDir } = createFixture();
    const seen: string[][] = [];
    const hub = createEventHub(packageDir, repoDir, { onChanged: (areas) => seen.push(areas) });
    try {
      // On macOS the watcher starts a moment after watch() returns: a single early write could go unseen.
      for (let i = 0; i < 20 && !seen.flat().includes('acceptance'); i++) {
        if (i % 5 === 0) fs.writeFileSync(path.join(packageDir, 'acceptance.yaml'), `cases: {}\n# ${i}\n`);
        await new Promise((r) => setTimeout(r, 200));
      }
      expect(seen.flat()).toContain('acceptance');
    } finally {
      hub.close();
    }
  });
});

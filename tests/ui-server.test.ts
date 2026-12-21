import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { getDocumentOutputFilename, loadPackage } from '../src/manifest.js';
import type { FileSnippet, InboxResponse, StateResponse } from '../src/ui/contract.js';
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
  } = {},
): Promise<RawHttpResponse> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: '127.0.0.1',
        port,
        method: options.method ?? 'GET',
        path: options.path ?? '/',
        headers: options.headers ?? {},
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
  // - 3 identical [por confirmar] markers inside the SAME table (should group into 1 item with occurrences: 3)
  // - 1 lint content warning: broken reference ("véase la sección 99.1") -> owner 'agent'
  const paManual = `# Plan de pruebas

## 1. Casos de prueba

Tabla 1. Casos principales.

| Caso | Responsable | Estado |
| --- | --- | --- |
| CP-01 | [por confirmar] | Pendiente |
| CP-02 | [por confirmar] | Pendiente |
| CP-03 | [por confirmar] | Pendiente |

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
  locale: 'es' | 'en' = 'es',
  uiDir?: string,
): Promise<UiServerHandle> {
  const handle = await startUiServer({ packageDir, repoDir, port: 0, locale, ...(uiDir ? { uiDir } : {}) });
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

    // Unauthenticated API requests -> 401 JSON ApiError + security headers
    for (const apiPath of ['/api/state', '/api/inbox', '/api/file?path=README.md&line=1']) {
      const res = await rawRequest(srv.port, { path: apiPath });
      expect(res.status).toBe(401);
      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['referrer-policy']).toBe('no-referrer');
      expect(String(res.headers['content-security-policy'])).toContain("default-src 'self'");
      expect(String(res.headers['content-security-policy'])).toContain("frame-ancestors 'none'");
      expect(JSON.parse(res.body)).toHaveProperty('error');
    }

    // Wrong token -> 401, no Set-Cookie
    const badExchange = await rawRequest(srv.port, { path: '/?t=invalid-token' });
    expect(badExchange.status).toBe(401);
    expect(badExchange.headers['set-cookie']).toBeUndefined();

    // Valid token -> 302 to / with HttpOnly SameSite=Strict cookie
    const exchange = await rawRequest(srv.port, { path: `/?t=${srv.token}` });
    expect(exchange.status).toBe(302);
    expect(exchange.headers.location).toBe('/');
    const setCookie = String(exchange.headers['set-cookie']?.[0] ?? '');
    expect(setCookie).toContain(`handover_ui=${srv.token}`);
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('SameSite=Strict');
    expect(setCookie).toContain('Path=/');

    // Cookie unlocks /api/state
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

    // Bad Host (DNS rebinding guard)
    const badHost = await rawRequest(srv.port, {
      path: '/api/state',
      headers: { Host: `evil.example:${srv.port}`, Cookie: cookie },
    });
    expect([421, 403]).toContain(badHost.status);

    // POST without Origin
    const noOrigin = await rawRequest(srv.port, {
      method: 'POST',
      path: '/api/review',
      headers: { Cookie: cookie },
    });
    expect(noOrigin.status).toBe(403);

    // POST with wrong Origin
    const wrongOrigin = await rawRequest(srv.port, {
      method: 'POST',
      path: '/api/review',
      headers: { Origin: `http://evil.example:${srv.port}`, Cookie: cookie },
    });
    expect(wrongOrigin.status).toBe(403);

    // POST with valid Origin passes Origin guard (hits 404 because route is not implemented yet)
    const validOrigin = await rawRequest(srv.port, {
      method: 'POST',
      path: '/api/review',
      headers: { Origin: `http://127.0.0.1:${srv.port}`, Cookie: cookie },
    });
    expect(validOrigin.status).toBe(404);
  });

  it('enforces file path jail and secret denylist while allowing .env.example', async () => {
    const { repoDir, packageDir } = createFixtureRepo();
    const outsideDir = makeTempDir('handover-ui-outside-');
    const outsideFile = path.join(outsideDir, 'outside.txt');
    fs.writeFileSync(outsideFile, 'outside secret', 'utf8');

    // Symlink pointing outside repoDir (skip gracefully if OS denies symlink creation)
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

    // .env.example is allowed and returns exact line sha256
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
  });

  it('returns StateResponse and grouped InboxResponse matching ownership rules', async () => {
    const { repoDir, packageDir, commit } = createFixtureRepo();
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
    expect(state.seal.deliveredCommit).toBe(commit);
    expect(state.seal.head).toBe(commit);
    expect(state.seal.sameCodeTree).toBe(true);
    expect(state.seal.state).toBe('blocked');
    expect(state.seal.blocking).toBeGreaterThan(0);
    expect(state.folios.map((f) => f.type)).toEqual(['pruebas-aceptacion', 'notas-version']);
    expect(state.folios[0].order).toBe(1);
    expect(state.folios[0].build).toBe('missing');
    expect(state.folios[1].order).toBe(2);
    expect(state.folios[1].build).toBe('stale');
    expect(state.folios[1].lastBuildAt).toBeTruthy();

    const inboxRes1 = await rawRequest(srv.port, { path: '/api/inbox', headers });
    expect(inboxRes1.status).toBe(200);
    const inbox1 = JSON.parse(inboxRes1.body) as InboxResponse;

    const inboxRes2 = await rawRequest(srv.port, { path: '/api/inbox', headers });
    const inbox2 = JSON.parse(inboxRes2.body) as InboxResponse;

    // Human: 3 repeated [por confirmar] markers in the same table are grouped into ONE item
    const markerItems = inbox1.items.filter(
      (i) => i.owner === 'human' && i.rule === 'unresolved-marker' && i.document === 'pruebas-aceptacion',
    );
    expect(markerItems).toHaveLength(1);
    expect(markerItems[0].occurrences).toBe(3);
    expect(markerItems[0].file).toBe('documents/pruebas-aceptacion/manual.md');
    expect(markerItems[0].line).toBe(9);
    expect(markerItems[0].excerpt).toContain('[por confirmar]');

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

  it('serves a localized HTML notice when dist/ui is not built', async () => {
    const { repoDir, packageDir } = createFixtureRepo();
    // A directory that does not exist, whatever the state of this checkout's dist/ui.
    const srv = await bootServer(packageDir, repoDir, 'es', path.join(repoDir, 'no-ui-build'));

    const res = await rawRequest(srv.port, { path: '/any/client/route' });
    expect(res.status).toBe(200);
    expect(String(res.headers['content-type'])).toContain('text/html');
    expect(res.body).toContain('Interfaz web no compilada');
    expect(res.body).toContain('dist/ui');
  });
});

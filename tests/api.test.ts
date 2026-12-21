import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { extractApi, orderedTags, parseOpenApi, stripUrlCredentials } from '../src/api.js';
import { checkPackage } from '../src/check.js';
import { runCli } from '../src/commands.js';
import { loadDocumentSource, prepareDocument } from '../src/document.js';
import { loadPackage } from '../src/manifest.js';

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'handover-api-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
});

function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

const OPENAPI = {
  openapi: '3.0.0',
  info: { title: 'Demo API', version: '2.1.0' },
  tags: [{ name: 'Clientes', description: 'Gestión de clientes' }, { name: 'Auth' }],
  security: [{ bearer: [] }],
  components: { securitySchemes: { bearer: { type: 'http', scheme: 'bearer' } } },
  paths: {
    '/api/clientes': {
      post: { tags: ['Clientes'], summary: 'Crea un cliente.', 'x-roles': ['ADMIN'] },
      get: { tags: ['Clientes'], summary: 'Lista clientes.' },
    },
    '/api/clientes/{id}': {
      delete: { tags: ['Clientes'], deprecated: true, 'x-roles': ['ADMIN'] },
    },
    '/api/auth/login': {
      post: { tags: ['Auth'], summary: 'Inicia sesión.', security: [] },
    },
    '/api/salud': {
      get: { summary: 'Estado del servicio.', security: [{}] },
    },
  },
};

function initRepo(): { repoDir: string; commit: string } {
  const repoDir = makeTempDir();
  fs.writeFileSync(path.join(repoDir, '.gitignore'), 'docs/\n', 'utf8');
  fs.writeFileSync(path.join(repoDir, 'openapi.json'), JSON.stringify(OPENAPI), 'utf8');
  git(repoDir, 'init');
  git(repoDir, 'config', 'user.email', 'test@example.com');
  git(repoDir, 'config', 'user.name', 'Test User');
  git(repoDir, 'add', '.');
  git(repoDir, 'commit', '-m', 'init');
  return { repoDir, commit: git(repoDir, 'rev-parse', 'HEAD') };
}

function writePackage(pkgDir: string, commit: string, docMarkdown: string): void {
  fs.mkdirSync(path.join(pkgDir, 'documents', 'manual-tecnico'), { recursive: true });
  fs.writeFileSync(
    path.join(pkgDir, 'handover.yaml'),
    `locale: es
delivery:
  codePrefix: TEST
  product: { name: "Demo", version: "1.0" }
  source: { repo: ../.., commit: "${commit}", branch: main }
  client: { organization: "Cliente", representative: { name: "A", role: "B" } }
  approver: { name: "C", role: "D" }
  provider: { name: "Equipo", members: [] }
  dates: { delivery: 2026-12-19, signature: 2026-12-20 }
api:
  openapi: openapi.json
  basePath: /api
documents:
  - { type: manual-tecnico, version: "1.0", status: draft }
`,
    'utf8',
  );
  fs.writeFileSync(path.join(pkgDir, 'documents', 'manual-tecnico', 'manual.md'), docMarkdown, 'utf8');
}

describe('parseOpenApi', () => {
  it('normalizes operations: base path, document method order, effective security, public and x-roles', () => {
    const r = parseOpenApi(OPENAPI, { basePath: '/api' });
    expect(r.specVersion).toBe('3.0.0');
    expect(r.title).toBe('Demo API');
    expect(r.securitySchemes).toEqual([{ name: 'bearer', type: 'http', scheme: 'bearer' }]);
    expect(r.operations.map((o) => `${o.method} ${o.path}`)).toEqual([
      'POST /clientes',
      'GET /clientes',
      'DELETE /clientes/{id}',
      'POST /auth/login',
      'GET /salud',
    ]);
    const byKey = Object.fromEntries(r.operations.map((o) => [`${o.method} ${o.path}`, o]));
    expect(byKey['POST /clientes'].security).toEqual(['bearer']);
    expect(byKey['POST /clientes'].roles).toEqual(['ADMIN']);
    expect(byKey['GET /clientes'].roles).toEqual([]);
    expect(byKey['POST /auth/login'].security).toEqual([]);
    expect(byKey['GET /salud'].security).toEqual([]);
    expect(byKey['DELETE /clientes/{id}'].deprecated).toBe(true);
  });

  it('reads Swagger 2.0 security definitions and a custom roles extension', () => {
    const r = parseOpenApi(
      {
        swagger: '2.0',
        securityDefinitions: { key: { type: 'apiKey' } },
        paths: { '/a': { get: { security: [{ key: [] }], 'x-permisos': ['LECTOR'] } } },
      },
      { rolesExtension: 'x-permisos' },
    );
    expect(r.specVersion).toBe('2.0');
    expect(r.securitySchemes).toEqual([{ name: 'key', type: 'apiKey', scheme: null }]);
    expect(r.operations[0]).toMatchObject({ method: 'GET', path: '/a', security: ['key'], roles: ['LECTOR'] });
  });

  it('rejects documents that are not OpenAPI', () => {
    expect(() => parseOpenApi({ hello: 'world' }, {})).toThrow();
  });

  it('resolves internal #/ pathItem $ref pointers and returns skipped external/broken refs', () => {
    const r = parseOpenApi(
      {
        openapi: '3.1.0',
        components: {
          pathItems: {
            'users/list': { get: { summary: 'Lista usuarios.' } },
          },
        },
        paths: {
          '/users': { $ref: '#/components/pathItems/users~1list' },
          '/ext': { $ref: './other.yaml#/paths/~1ext' },
          '/broken': { $ref: '#/components/pathItems/missing' },
        },
      },
      {},
    );
    expect(r.operations.map((o) => `${o.method} ${o.path}`)).toEqual(['GET /users']);
    expect(r.skippedRefs).toEqual(['/ext', '/broken']);
  });
});

describe('extract api', () => {
  it('extracts from a repository file (JSON or YAML) and from a URL, recording the commit', async () => {
    const { repoDir, commit } = initRepo();
    const pkgDir = path.join(repoDir, 'docs', 'handover');
    writePackage(pkgDir, commit, '# T\n');

    const io = { log: [] as string[], error: [] as string[] };
    const capture = {
      log: (m: string) => io.log.push(m),
      warn: (m: string) => io.log.push(m),
      error: (m: string) => io.error.push(m),
    };
    expect(await runCli(['extract', 'api', '--dir', pkgDir], { io: capture })).toBe(0);
    expect(io.log.join('\n')).toContain('5 operaciones en 3 etiquetas');
    const data = JSON.parse(fs.readFileSync(path.join(pkgDir, 'data', 'api.json'), 'utf8'));
    expect(data).toMatchObject({ extractor: 'api', commit, dirty: false, source: { method: 'file', basePath: '/api' } });

    const yamlFile = path.join(repoDir, 'openapi.yaml');
    fs.writeFileSync(yamlFile, 'openapi: 3.1.0\npaths:\n  /x:\n    get:\n      summary: Equis\n', 'utf8');
    const fromYaml = await extractApi({ packageDir: pkgDir, repoDir, config: { openapi: 'openapi.yaml', rolesExtension: 'x-roles' } });
    expect(fromYaml.data.operations).toHaveLength(1);
    // The YAML file is untracked: the extraction is marked dirty.
    expect(fromYaml.data.dirty).toBe(true);

    const server = http.createServer((_req, res) => {
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify(OPENAPI));
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/docs-json`;
      const fromUrl = await extractApi({ packageDir: pkgDir, repoDir, config: { openapi: url, basePath: '/api', rolesExtension: 'x-roles' } });
      expect(fromUrl.data.source.method).toBe('url');
      expect(fromUrl.data.operations).toHaveLength(5);
    } finally {
      server.close();
    }

    await expect(
      extractApi({ packageDir: pkgDir, repoDir, config: { openapi: 'missing.json', rolesExtension: 'x-roles' } }),
    ).rejects.toThrow('missing.json');
  });
});

describe('[[ENDPOINTS]] blocks and check rules', () => {
  it('renders the summary and one table per tag with access and notes, in notes order', async () => {
    const { repoDir, commit } = initRepo();
    const pkgDir = path.join(repoDir, 'docs', 'handover');
    writePackage(pkgDir, commit, '# T\n\n## 1. API\n\n[[ENDPOINTS resumen]]\n\n[[ENDPOINTS]]\n\n[[ENDPOINTS etiqueta=Autenticación]]\n');
    await extractApi({ packageDir: pkgDir, repoDir, config: { openapi: 'openapi.json', basePath: '/api', rolesExtension: 'x-roles' } });
    fs.mkdirSync(path.join(pkgDir, 'notes'), { recursive: true });
    fs.writeFileSync(
      path.join(pkgDir, 'notes', 'api.yaml'),
      `tags:
  Auth: { title: Autenticación }
operations:
  "GET /clientes": { roles: [ADMIN, OPERADOR] }
  "DELETE /clientes/{id}": { summary: "Elimina un cliente." }
`,
      'utf8',
    );

    const pkg = loadPackage(pkgDir);
    const doc = pkg.documents[0];
    const prepared = prepareDocument(pkg, doc, loadDocumentSource(doc.dir, doc.relDir)!, { findings: [], results: [] });
    expect(prepared.blockIssues).toEqual([]);
    const tables = prepared.parsed.blocks.filter((b) => b.type === 'table');
    expect(tables.map((t) => t.caption)).toEqual([
      'Resumen de la API',
      'Endpoints: Autenticación',
      'Endpoints: Clientes',
      'Endpoints: Sin área',
      'Endpoints: Autenticación',
    ]);
    expect(tables[0].rows.map((r) => r.map((c) => c.raw))).toEqual([
      ['Autenticación', '1'],
      ['Clientes', '3'],
      ['Sin área', '1'],
      ['Total', '5'],
    ]);
    expect(tables[2].rows.map((r) => r.map((c) => c.raw))).toEqual([
      ['POST', '/clientes', 'ADMIN', 'Crea un cliente.'],
      ['GET', '/clientes', 'ADMIN, OPERADOR', 'Lista clientes.'],
      ['DELETE', '/clientes/{id}', 'ADMIN', 'Elimina un cliente. (obsoleta)'],
    ]);
    expect(tables[2].rows[1][2].noBreak).toBe(true);
    expect(tables[1].rows[0][2].raw).toBe('Pública');
    expect(tables[3].rows[0][2].raw).toBe('Pública');

    const res = await checkPackage({ pkg, final: false });
    expect(res.issues.filter((i) => i.area === 'api')).toEqual([]);
  });

  it('reports an unknown tag, a missing extraction, undescribed operations, stale notes and a commit mismatch', async () => {
    const { repoDir, commit } = initRepo();
    const pkgDir = path.join(repoDir, 'docs', 'handover');
    writePackage(pkgDir, commit, '# T\n\n## 1. API\n\n[[ENDPOINTS]]\n\n[[ENDPOINTS etiqueta=Nada]]\n\n[[ENDPOINTS todo]]\n');

    let res = await checkPackage({ pkg: loadPackage(pkgDir), final: true });
    expect(res.issues.find((i) => i.code === 'api-missing')?.level).toBe('error');

    const { data } = await extractApi({ packageDir: pkgDir, repoDir, config: { openapi: 'openapi.json', basePath: '/api', rolesExtension: 'x-roles' } });
    expect(orderedTags(data)).toEqual(['Clientes', 'Auth', '']);
    const pkg = loadPackage(pkgDir);
    const doc = pkg.documents[0];
    const prepared = prepareDocument(pkg, doc, loadDocumentSource(doc.dir, doc.relDir)!, { findings: [], results: [] });
    const messages = prepared.blockIssues.map((i) => i.message).join('\n');
    expect(messages).toContain('"Nada"');
    expect(messages).toContain('[[ENDPOINTS todo]]');

    fs.mkdirSync(path.join(pkgDir, 'notes'), { recursive: true });
    fs.writeFileSync(path.join(pkgDir, 'notes', 'api.yaml'), 'operations:\n  "GET /antigua": { summary: "Ya no existe." }\n', 'utf8');
    fs.writeFileSync(path.join(repoDir, 'b.txt'), 'b\n', 'utf8');
    git(repoDir, 'add', '.');
    git(repoDir, 'commit', '-m', 'second');
    await extractApi({ packageDir: pkgDir, repoDir, config: { openapi: 'openapi.json', basePath: '/api', rolesExtension: 'x-roles' } });

    res = await checkPackage({ pkg: loadPackage(pkgDir), final: false });
    const api = res.issues.filter((i) => i.area === 'api');
    expect(api.map((i) => i.code).sort()).toEqual(['api-note-stale', 'api-undescribed', 'data-commit-mismatch']);
    expect(api.find((i) => i.code === 'api-undescribed')?.message).toContain('DELETE /clientes/{id}');
    expect(api.find((i) => i.code === 'api-note-stale')?.level).toBe('error');
    expect(api.find((i) => i.code === 'data-commit-mismatch')?.message).toContain('handover extract api');
  });

  it('strips URL credentials, passes a fetch timeout signal, and warns on skipped external refs', async () => {
    expect(stripUrlCredentials('https://alice:s3cr3t@api.example.com:8443/openapi.json?a=1')).toBe(
      'https://api.example.com:8443/openapi.json?a=1',
    );
    expect(stripUrlCredentials('http://127.0.0.1:3000/docs-json')).toBe('http://127.0.0.1:3000/docs-json');

    const { repoDir, commit } = initRepo();
    const pkgDir = path.join(repoDir, 'docs', 'handover');
    writePackage(pkgDir, commit, '# T\n');

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify(OPENAPI), { status: 200, headers: { 'content-type': 'application/json' } }),
    );
    try {
      const res = await extractApi({
        packageDir: pkgDir,
        repoDir,
        config: { openapi: 'http://user:supersecret@127.0.0.1:9999/openapi.json', basePath: '/api', rolesExtension: 'x-roles' },
      });
      expect(res.data.source.location).toBe('http://127.0.0.1:9999/openapi.json');
      expect(res.data.source.location).not.toContain('supersecret');
      const init = fetchSpy.mock.calls[0]?.[1];
      expect(init?.signal).toBeInstanceOf(AbortSignal);
    } finally {
      fetchSpy.mockRestore();
    }

    // Fetch error must not leak URL credentials.
    const errSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('failed http://user:supersecret@127.0.0.1:9999/openapi.json'));
    try {
      await expect(
        extractApi({
          packageDir: pkgDir,
          repoDir,
          config: { openapi: 'http://user:supersecret@127.0.0.1:9999/openapi.json', rolesExtension: 'x-roles' },
        }),
      ).rejects.toThrow(/^(?!.*supersecret).*$/);
    } finally {
      errSpy.mockRestore();
    }

    // CLI warns about skipped external $ref paths.
    fs.writeFileSync(
      path.join(repoDir, 'ext.json'),
      JSON.stringify({ openapi: '3.0.0', paths: { '/ext': { $ref: './other.yaml#/x' }, '/ok': { get: { summary: 'Ok' } } } }),
      'utf8',
    );
    const warns: string[] = [];
    const code = await runCli(['extract', 'api', '--from', 'ext.json', '--dir', pkgDir], {
      io: { log: () => undefined, warn: (m) => warns.push(m), error: () => undefined },
    });
    expect(code).toBe(0);
    expect(warns.join('\n')).toContain('/ext');
  });

  it('blames invalid notes/api.yaml on notes/api.yaml and handles malformed api files cleanly', async () => {
    const { repoDir, commit } = initRepo();
    const pkgDir = path.join(repoDir, 'docs', 'handover');
    writePackage(pkgDir, commit, '# T\n\n## 1. API\n\n[[ENDPOINTS resumen]]\n');
    await extractApi({ packageDir: pkgDir, repoDir, config: { openapi: 'openapi.json', basePath: '/api', rolesExtension: 'x-roles' } });
    fs.mkdirSync(path.join(pkgDir, 'notes'), { recursive: true });
    fs.writeFileSync(path.join(pkgDir, 'notes', 'api.yaml'), 'operations: [invalid]\n', 'utf8');

    const res = await checkPackage({ pkg: loadPackage(pkgDir), final: false });
    const invalid = res.issues.filter((i) => i.code === 'data-invalid' && i.area === 'api');
    expect(invalid).toHaveLength(1);
    expect(invalid[0].file).toBe('notes/api.yaml');
    expect(invalid[0].message).toContain('handover extract api');

    // Also malformed data/api.json must not crash check or status.
    fs.writeFileSync(path.join(pkgDir, 'data', 'api.json'), '{ broken', 'utf8');
    const resData = await checkPackage({ pkg: loadPackage(pkgDir), final: false });
    expect(resData.issues.some((i) => i.code === 'data-invalid' && i.file === 'data/api.json')).toBe(true);
    const statusErrors: string[] = [];
    expect(
      await runCli(['status', '--dir', pkgDir], {
        io: { log: () => undefined, warn: () => undefined, error: (m) => statusErrors.push(m) },
      }),
    ).toBe(0);
    expect(statusErrors.join('\n')).toContain('data/api.json');
  });

  it('ignores [[ENDPOINTS]] mentioned inside HTML comments or fenced code blocks', async () => {
    const { repoDir, commit } = initRepo();
    const pkgDir = path.join(repoDir, 'docs', 'handover');
    writePackage(pkgDir, commit, '# T\n\n<!-- [[ENDPOINTS]] -->\n\n```\n[[ENDPOINTS resumen]]\n```\n');
    const res = await checkPackage({ pkg: loadPackage(pkgDir), final: true });
    expect(res.issues.find((i) => i.code === 'api-missing')).toBeUndefined();
  });
});

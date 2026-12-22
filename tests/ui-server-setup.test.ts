import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import YAML from 'yaml';
import { runCli } from '../src/commands.js';
import { getDocumentOutputFilename, loadPackage } from '../src/manifest.js';
import { setupRepoDir, suggestPrefix } from '../src/ui/api/setup.js';
import type {
  ActionEvent,
  ActionStart,
  ApiError,
  DocumentView,
  EvidenceResponse,
  PackageEvent,
  SetupRequest,
  SetupResponse,
  StateResponse,
} from '../src/ui/contract.js';
import { startUiServer, type UiServerHandle } from '../src/ui/server.js';

const tempDirs: string[] = [];
const openServers: UiServerHandle[] = [];

afterEach(async () => {
  while (openServers.length > 0) await openServers.pop()!.close();
  while (tempDirs.length > 0) fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
});

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'handover-ui-setup-'));
  tempDirs.push(dir);
  return dir;
}

function git(cwd: string, ...args: string[]): void {
  execFileSync('git', args, { cwd, stdio: 'ignore' });
}

/** A repository with code but no handover package. */
function createBareRepo(options: { git?: boolean } = {}): { repoDir: string; packageDir: string } {
  const repoDir = makeTempDir();
  fs.writeFileSync(path.join(repoDir, 'package.json'), '{"name":"gestión-de-inventario","version":"2.3.0"}', 'utf8');
  if (options.git !== false) {
    git(repoDir, 'init');
    git(repoDir, 'config', 'user.email', 'test@example.com');
    git(repoDir, 'config', 'user.name', 'Test User');
    git(repoDir, 'remote', 'add', 'origin', 'https://user:s3cr3t-token@example.com/org/app.git');
    git(repoDir, 'add', 'package.json');
    git(repoDir, 'commit', '-m', 'Initial commit');
  }
  return { repoDir, packageDir: path.join(repoDir, 'docs', 'handover') };
}

async function boot(packageDir: string, repoDir: string, cliEntry?: string): Promise<UiServerHandle> {
  const handle = await startUiServer({ packageDir, repoDir, port: 0, ...(cliEntry ? { cliEntry } : {}) });
  openServers.push(handle);
  return handle;
}

interface Res {
  status: number;
  headers: http.IncomingHttpHeaders;
  body: string;
}

function request(
  srv: UiServerHandle,
  reqPath: string,
  options: { method?: string; body?: unknown; cookie?: boolean; origin?: boolean } = {},
): Promise<Res> {
  const body = options.body === undefined ? undefined : JSON.stringify(options.body);
  const method = options.method ?? 'GET';
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: '127.0.0.1',
        port: srv.port,
        method,
        path: reqPath,
        headers: {
          ...(options.cookie === false ? {} : { Cookie: `handover_ui=${srv.token}` }),
          ...(method !== 'GET' && options.origin !== false ? { Origin: `http://127.0.0.1:${srv.port}` } : {}),
          ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () =>
          resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks).toString('utf8') }),
        );
      },
    );
    req.on('error', reject);
    req.end(body);
  });
}

async function getJson<T>(srv: UiServerHandle, reqPath: string): Promise<T> {
  const res = await request(srv, reqPath);
  expect(res.status, `${reqPath}: ${res.body}`).toBe(200);
  return JSON.parse(res.body) as T;
}

/** Subscribes to /api/events; `waitFor` resolves when a `changed` event includes the area. */
function subscribe(srv: UiServerHandle): Promise<{ waitFor: (area: string) => Promise<void>; clear: () => void }> {
  const events: PackageEvent[] = [];
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: '127.0.0.1', port: srv.port, path: '/api/events', headers: { Cookie: `handover_ui=${srv.token}` } },
      (res) => {
        expect(res.statusCode).toBe(200);
        res.on('data', (chunk: Buffer) => {
          for (const line of chunk.toString('utf8').split('\n')) {
            if (line.startsWith('data:')) events.push(JSON.parse(line.slice(5)) as PackageEvent);
          }
        });
        resolve({
          clear: () => {
            events.length = 0;
          },
          waitFor: async (area) => {
            const started = Date.now();
            while (!events.some((e) => e.type === 'changed' && (e.areas as string[]).includes(area))) {
              if (Date.now() - started > 8000) throw new Error(`no changed event for ${area}`);
              await new Promise((r) => setTimeout(r, 50));
            }
            events.length = 0;
          },
        });
      },
    );
    req.on('error', (err) => reject(err));
    req.end();
  });
}

const REQUEST: SetupRequest = {
  name: 'Sistema de Gestión',
  version: '2.3.0',
  client: 'Municipalidad de Ñuñoa',
  prefix: 'SG',
  documents: ['manual-tecnico', 'manual-usuario', 'acta-entrega'],
};

async function create(srv: UiServerHandle, overrides: Partial<SetupRequest> = {}): Promise<Res> {
  return request(srv, '/api/setup', { method: 'POST', body: { ...REQUEST, ...overrides } });
}

describe('handover ui setup screen', () => {
  it('derives a prefix and a repository root for a package that does not exist yet', () => {
    expect(suggestPrefix('Gestión de Inventario')).toBe('GDI');
    expect(suggestPrefix('inventario')).toBe('INV');
    expect(suggestPrefix('x')).toBe('APP');
    expect(suggestPrefix('a b c d e f g h')).toBe('ABCDEF');

    const { repoDir, packageDir } = createBareRepo();
    expect(setupRepoDir(packageDir)).toBe(repoDir);
    const plain = createBareRepo({ git: false });
    expect(setupRepoDir(plain.packageDir)).toBe(plain.repoDir);
    expect(setupRepoDir(path.join(plain.repoDir, 'otra'), plain.repoDir)).toBe(plain.repoDir);
  });

  it('describes the repository without a package and answers 409 everywhere else', async () => {
    const { repoDir, packageDir } = createBareRepo();
    const srv = await boot(packageDir, repoDir);

    const res = await request(srv, '/api/setup');
    expect(res.status).toBe(200);
    expect(res.body).not.toContain('s3cr3t-token');
    const setup = JSON.parse(res.body) as SetupResponse;
    expect(setup.hasPackage).toBe(false);
    expect(setup.packageDir).toBe('docs/handover');
    expect(setup.repo).toMatchObject({ name: path.basename(repoDir), isGit: true, dirty: false });
    expect(setup.repo.branch).toBeTruthy();
    expect(setup.repo.commit).toMatch(/^[0-9a-f]{40}$/);
    expect(setup.suggested).toEqual({ name: 'Gestión De Inventario', version: '2.3.0', prefix: 'GDI' });
    expect(setup.documents.map((d) => d.type).slice(0, 3)).toEqual([
      'manual-usuario',
      'manual-despliegue',
      'informe-verificacion',
    ]);
    expect(setup.documents.some((d) => d.type === 'personalizado')).toBe(false);
    expect(setup.documents.filter((d) => d.recommended).map((d) => d.type).sort()).toEqual(
      ['acta-entrega', 'manual-despliegue', 'manual-tecnico', 'manual-usuario', 'notas-version', 'pruebas-aceptacion'],
    );
    expect(setup.documents.every((d) => !d.exists)).toBe(true);

    for (const apiPath of ['/api/state', '/api/inbox', '/api/review', '/api/evidence', '/api/asset?path=x.png']) {
      const other = await request(srv, apiPath);
      expect(other.status).toBe(409);
      expect((JSON.parse(other.body) as ApiError).error).toContain('pantalla de inicio');
    }
    expect((await request(srv, '/api/actions', { method: 'POST', body: { name: 'check', args: [] } })).status).toBe(409);
    expect(fs.existsSync(packageDir)).toBe(false);
  });

  it('starts outside git and speaks the server language', async () => {
    const { repoDir, packageDir } = createBareRepo({ git: false });
    const srv = await startUiServer({ packageDir, repoDir, port: 0, locale: 'en' });
    openServers.push(srv);
    const setup = await getJson<SetupResponse>(srv, '/api/setup');
    expect(setup.repo).toMatchObject({ isGit: false, branch: null, commit: null, dirty: false });
    expect((JSON.parse((await request(srv, '/api/state')).body) as ApiError).error).toContain('start screen');
  });

  it('rejects bad requests without leaving files behind', async () => {
    const { repoDir, packageDir } = createBareRepo();
    const srv = await boot(packageDir, repoDir);

    expect((await request(srv, '/api/setup', { method: 'POST', body: REQUEST, origin: false })).status).toBe(403);
    expect((await request(srv, '/api/setup', { method: 'POST', body: REQUEST, cookie: false })).status).toBe(401);
    expect((await request(srv, '/api/setup', { cookie: false })).status).toBe(401);

    for (const bad of [
      { documents: ['manual-usuario', 'no-existe'] },
      { documents: ['personalizado'] },
      { documents: [] },
      { prefix: 'a' },
      { prefix: 'abc' },
      { prefix: 'DEMASIADO' },
      { name: '   ' },
      { version: '1\n2' },
    ]) {
      const res = await create(srv, bad as Partial<SetupRequest>);
      expect(res.status, JSON.stringify(bad)).toBe(400);
    }
    expect(fs.existsSync(packageDir)).toBe(false);

    // A file where a document folder goes: nothing else gets created.
    fs.mkdirSync(path.join(packageDir, 'documents'), { recursive: true });
    fs.writeFileSync(path.join(packageDir, 'documents', 'manual-tecnico'), 'x', 'utf8');
    expect((await create(srv)).status).toBe(409);
    expect(fs.readdirSync(packageDir)).toEqual(['documents']);
    expect(fs.readdirSync(path.join(packageDir, 'documents'))).toEqual(['manual-tecnico']);
  });

  it('creates the package and switches to normal mode without restarting', async () => {
    const { repoDir, packageDir } = createBareRepo();
    const srv = await boot(packageDir, repoDir);
    const events = await subscribe(srv);

    const res = await create(srv);
    expect(res.status, res.body).toBe(201);
    const created = JSON.parse(res.body) as SetupResponse;
    expect(created.hasPackage).toBe(true);
    expect(created.documents.filter((d) => d.exists).map((d) => d.type)).toEqual([
      'manual-usuario',
      'acta-entrega',
      'manual-tecnico',
    ]);
    await events.waitFor('state');

    const manifestText = fs.readFileSync(path.join(packageDir, 'handover.yaml'), 'utf8');
    expect(manifestText).toContain('# Manifiesto de entrega de handover-kit');
    expect(manifestText).toContain('# códigos automáticos: <PREFIJO>-MU-001');
    expect(manifestText).toContain('# el orden es el del acta de entrega');
    expect(manifestText).toContain('https://example.com/org/app.git');
    expect(manifestText).not.toContain('s3cr3t-token');
    expect(manifestText).not.toContain('confirme el nombre oficial');
    const pkg = loadPackage(packageDir);
    expect(pkg.manifest?.delivery).toMatchObject({
      codePrefix: 'SG',
      product: { name: 'Sistema de Gestión', version: '2.3.0' },
      client: { organization: 'Municipalidad de Ñuñoa' },
      source: { repo: '../..' },
    });
    expect(pkg.documents.map((d) => d.type)).toEqual(['manual-usuario', 'acta-entrega', 'manual-tecnico']);
    expect(fs.existsSync(path.join(packageDir, 'documents', 'manual-usuario', 'captures', 'static.txt'))).toBe(true);
    expect(fs.readdirSync(path.join(packageDir, 'documents')).sort()).toEqual([
      'acta-entrega',
      'manual-tecnico',
      'manual-usuario',
    ]);

    // Normal mode, template content, and the watcher follows the new folder.
    const state = await getJson<StateResponse>(srv, '/api/state');
    expect(state.folios.map((f) => [f.type, f.content, f.pdfUrl, f.docxUrl])).toEqual([
      ['manual-usuario', 'template', null, null],
      ['acta-entrega', 'template', null, null],
      ['manual-tecnico', 'template', null, null],
    ]);
    expect((await create(srv)).status).toBe(409);
    // Windows also reports the files just created; let that batch pass before editing (Linux sends nothing).
    await new Promise((r) => setTimeout(r, 700));
    events.clear();
    fs.appendFileSync(path.join(packageDir, 'documents', 'manual-usuario', 'manual.md'), '\nTexto propio.\n');
    await events.waitFor('inbox');
  }, 30_000);

  it('leaves the user manual out when it is not chosen, and keeps existing files', async () => {
    const { repoDir, packageDir } = createBareRepo();
    fs.mkdirSync(packageDir, { recursive: true });
    fs.writeFileSync(path.join(packageDir, '.gitignore'), 'propio\n', 'utf8');
    const srv = await boot(packageDir, repoDir);
    expect((await create(srv, { documents: ['notas-version'], client: null })).status).toBe(201);
    expect(loadPackage(packageDir).documents.map((d) => d.type)).toEqual(['notas-version']);
    expect(fs.readdirSync(path.join(packageDir, 'documents'))).toEqual(['notas-version']);
    expect(fs.readFileSync(path.join(packageDir, '.gitignore'), 'utf8')).toBe('propio\n');
    const manifest = YAML.parse(fs.readFileSync(path.join(packageDir, 'handover.yaml'), 'utf8')) as {
      delivery: { client: { organization: string } };
    };
    expect(manifest.delivery.client.organization).toBe('<Nombre de la organización>');
  });

  it('reports content and built files, and serves downloads safely', async () => {
    const { repoDir, packageDir } = createBareRepo();
    const srv = await boot(packageDir, repoDir);
    expect((await create(srv, { documents: ['notas-version', 'manual-tecnico'] })).status).toBe(201);

    const pkg = loadPackage(packageDir);
    const doc = pkg.documents.find((d) => d.type === 'notas-version')!;
    const tech = path.join(packageDir, 'documents', 'manual-tecnico');
    // Neither CRLF line endings nor a changed line make it a written document; its own text does.
    for (const name of fs.readdirSync(tech).filter((n) => n.endsWith('.md'))) {
      const file = path.join(tech, name);
      fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n').replace(/\n## /, '\nUna línea cambiada.\n\n## ').replace(/\n/g, '\r\n'), 'utf8');
    }
    fs.writeFileSync(path.join(doc.dir, 'manual.md'), '# Notas\n\nTexto propio.\n', 'utf8');
    const docxName = getDocumentOutputFilename(doc, pkg.mode).replace(/\.docx$/, ' año (v1).docx');
    const realName = getDocumentOutputFilename(doc, pkg.mode);
    fs.mkdirSync(path.join(doc.dir, 'dist'), { recursive: true });
    fs.writeFileSync(path.join(doc.dir, 'dist', realName), 'docx', 'utf8');
    fs.writeFileSync(path.join(doc.dir, 'dist', docxName), 'docx', 'utf8');
    fs.writeFileSync(path.join(doc.dir, 'dist', realName.replace(/\.docx$/, '.pdf')), 'pdf', 'utf8');
    fs.writeFileSync(path.join(packageDir, 'id_rsa.docx'), 'secret', 'utf8');
    fs.writeFileSync(path.join(repoDir, 'fuera.docx'), 'outside', 'utf8');

    const state = await getJson<StateResponse>(srv, '/api/state');
    const folio = state.folios.find((f) => f.type === 'notas-version')!;
    expect(folio.content).toBe('written');
    expect(state.folios.find((f) => f.type === 'manual-tecnico')!.content).toBe('template');
    expect(folio.docxUrl).toBe(`/api/asset?path=${encodeURIComponent(`documents/notas-version/dist/${realName}`)}`);
    expect(folio.pdfUrl).toContain('.pdf');
    const view = await getJson<DocumentView>(srv, '/api/documents/notas-version');
    expect([view.docxUrl, view.pdfUrl]).toEqual([folio.docxUrl, folio.pdfUrl]);

    const word = await request(srv, `/api/asset?path=${encodeURIComponent(`documents/notas-version/dist/${docxName}`)}`);
    expect(word.status).toBe(200);
    expect(word.headers['content-type']).toBe(
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    );
    const disposition = String(word.headers['content-disposition']);
    expect(disposition).toMatch(/^attachment; filename\*=UTF-8''[A-Za-z0-9%._~!-]+$/);
    expect(decodeURIComponent(disposition.split("''")[1])).toBe(docxName);

    const inline = await request(srv, folio.pdfUrl!);
    expect(inline.headers['content-disposition']).toBe('inline');
    const download = await request(srv, `${folio.pdfUrl!}&download=1`);
    expect(String(download.headers['content-disposition'])).toMatch(/^attachment;/);

    for (const bad of ['../../fuera.docx', 'id_rsa.docx', 'handover.yaml']) {
      const res = await request(srv, `/api/asset?path=${encodeURIComponent(bad)}&download=1`);
      expect(res.status, bad).toBe(404);
    }
  }, 30_000);

  it('tells where each image is used and shows the diagram source', async () => {
    const { repoDir, packageDir } = createBareRepo();
    const srv = await boot(packageDir, repoDir);
    expect((await create(srv, { documents: ['manual-tecnico'] })).status).toBe(201);
    const docDir = path.join(packageDir, 'documents', 'manual-tecnico');
    fs.mkdirSync(path.join(docDir, 'diagramas'), { recursive: true });
    fs.writeFileSync(path.join(docDir, 'assets', 'panel.png'), 'png', 'utf8');
    const source = `graph TD\n${'  A-->B\n'.repeat(4000)}`;
    fs.writeFileSync(path.join(docDir, 'diagramas', 'flujo.mmd'), source, 'utf8');
    fs.writeFileSync(
      path.join(docDir, '90-anexo.md'),
      '## Anexo\n\n![Panel **principal**](assets/panel.png)\n\n![Flujo](diagramas/flujo.mmd)\n',
      'utf8',
    );

    const { items } = await getJson<EvidenceResponse>(srv, '/api/evidence');
    const capture = items.find((i) => i.file.endsWith('assets/panel.png'))!;
    expect(capture.usedIn).toEqual([
      {
        document: 'manual-tecnico',
        file: 'documents/manual-tecnico/90-anexo.md',
        line: 3,
        caption: 'Panel principal',
      },
    ]);
    expect([capture.sourceFile, capture.sourceText]).toEqual([null, null]);
    const diagram = items.find((i) => i.kind === 'diagram' && i.file.endsWith('flujo.mmd.png'))!;
    expect(diagram.usedIn).toMatchObject([{ line: 5, caption: 'Flujo' }]);
    expect(diagram.sourceFile).toBe('documents/manual-tecnico/diagramas/flujo.mmd');
    expect(diagram.sourceText).toBe(source.slice(0, 20_000));
  });

  it('runs the new action only for a built-in type that is not in the package', async () => {
    const { repoDir, packageDir } = createBareRepo();
    const stub = path.join(repoDir, 'stub-cli.mjs');
    fs.writeFileSync(stub, "console.log(process.argv.slice(2).join(' '));\n", 'utf8');
    const srv = await boot(packageDir, repoDir, stub);
    expect((await create(srv, { documents: ['notas-version'] })).status).toBe(201);

    for (const args of [[], ['notas-version'], ['personalizado'], ['nope'], ['manual-tecnico', '--dir'], ['--help']]) {
      const res = await request(srv, '/api/actions', { method: 'POST', body: { name: 'new', args } });
      expect(res.status, args.join(' ')).toBe(400);
    }

    const ok = await request(srv, '/api/actions', { method: 'POST', body: { name: 'new', args: ['manual-tecnico'] } });
    expect(ok.status).toBe(202);
    const stream = await request(srv, `/api/actions/${(JSON.parse(ok.body) as ActionStart).runId}/stream`);
    const output = stream.body
      .split('\n')
      .filter((l) => l.startsWith('data:'))
      .map((l) => JSON.parse(l.slice(5)) as ActionEvent)
      .map((e) => (e.type === 'output' ? e.text : ''))
      .join('');
    expect(output).toContain(`new manual-tecnico --dir ${packageDir}`);
  });

  it('serves .mjs and .woff2 with their types under the unchanged CSP', async () => {
    const { repoDir, packageDir } = createBareRepo();
    const uiDir = path.join(makeTempDir(), 'ui');
    fs.mkdirSync(uiDir);
    fs.writeFileSync(path.join(uiDir, 'index.html'), '<!doctype html>', 'utf8');
    fs.writeFileSync(path.join(uiDir, 'worker.mjs'), 'postMessage(1)', 'utf8');
    fs.writeFileSync(path.join(uiDir, 'font.woff2'), 'font', 'utf8');
    const srv = await startUiServer({ packageDir, repoDir, port: 0, uiDir });
    openServers.push(srv);

    const worker = await request(srv, '/worker.mjs');
    expect(worker.headers['content-type']).toBe('text/javascript; charset=utf-8');
    expect(worker.headers['content-security-policy']).toBe(
      "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'",
    );
    expect((await request(srv, '/font.woff2')).headers['content-type']).toBe('font/woff2');
  });

  it('keeps the error of an invalid manifest and starts `handover ui` without one', async () => {
    const { packageDir } = createBareRepo();
    const logs: string[] = [];
    const errors: string[] = [];
    const io = { log: (m: string) => logs.push(m), warn: () => {}, error: (m: string) => errors.push(m) };

    const running = runCli(['ui', '--no-open', '--dir', packageDir], { io });
    const started = Date.now();
    while (!logs.some((l) => l.includes('http://127.0.0.1:')) && Date.now() - started < 8000) {
      await new Promise((r) => setTimeout(r, 25));
    }
    expect(logs.join('\n')).toContain('http://127.0.0.1:');
    // Call runUi's own handler: emitting the signal would also run the kit's process-exit cleanup.
    (process.listeners('SIGTERM').at(-1) as () => void)();
    expect(await running).toBe(0);

    fs.mkdirSync(packageDir, { recursive: true });
    fs.writeFileSync(path.join(packageDir, 'handover.yaml'), 'delivery: 3\n', 'utf8');
    expect(await runCli(['ui', '--no-open', '--dir', packageDir], { io })).not.toBe(0);
    expect(errors.join('\n')).toContain('handover.yaml');
  }, 20_000);
});

describe('handover ui activity after creating the package', () => {
  it('does not take the files the interface has just written for the agent working', async () => {
    const { repoDir, packageDir } = createBareRepo();
    const srv = await boot(packageDir, repoDir);
    expect((await create(srv)).status).toBe(201);
    expect(JSON.parse((await request(srv, '/api/activity')).body)).toMatchObject({ at: null, changes: [] });
  });
});

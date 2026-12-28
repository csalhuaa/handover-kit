import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { PNG } from 'pngjs';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { runCli, type CliDeps, type CliIo } from '../src/commands.js';
import { loadDocumentSource, prepareDocument } from '../src/document.js';
import { checkPackage } from '../src/check.js';
import { detectApps, detectRepoFacts } from '../src/init-detect.js';
import { loadManifest, loadPackage, setManualFields, type LoadedPackage } from '../src/manifest.js';
import { layoutScreens, type Measure } from '../src/diagrams/flow/layout.js';
import { parseFlow, type ScreensFlow } from '../src/diagrams/flow/schema.js';
import { flowStrings } from '../src/diagrams/flow/strings.js';
import { runRecapture } from '../src/recapture/run.js';
import type { RecaptureOptions } from '../src/recapture/types.js';
import { buildTraceability } from '../src/traceability.js';
import { createPackage, getSetupResponse } from '../src/ui/api/setup.js';
import { getDocumentListResponse, patchDocumentResponse } from '../src/ui/api/inclusion.js';

const tempDirs: string[] = [];
afterEach(() => {
  while (tempDirs.length > 0) fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
});

function tempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'handover-views-'));
  tempDirs.push(dir);
  return dir;
}

function write(root: string, rel: string, text: string): void {
  const file = path.join(root, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text, 'utf8');
}

function capture(): { io: CliIo; out: string[] } {
  const out: string[] = [];
  const add = (m: string): void => void out.push(m);
  return { io: { log: add, warn: add, error: add }, out };
}

async function cli(args: string[], deps: CliDeps = {}): Promise<{ code: number; text: string }> {
  const { io, out } = capture();
  const code = await runCli(args, { io, ...deps });
  return { code, text: out.join('\n') };
}

const manifestText = (documents: string): string => `locale: es
app:
  baseUrl: http://localhost:3000
delivery:
  codePrefix: DEMO
  product: { name: Demo, version: "1.0" }
  client: { organization: Cliente }
  provider: { name: Equipo }
  dates: { delivery: "2026-12-25" }
documents:
${documents}
`;

const read = (dir: string): string => fs.readFileSync(path.join(dir, 'handover.yaml'), 'utf8');

/** A package with the web manual and a second one for the phone application. */
async function twoManuals(): Promise<string> {
  const dir = path.join(tempDir(), 'docs', 'handover');
  expect((await cli(['init', '--docs', 'manual-usuario,pruebas-aceptacion', '--dir', dir])).code).toBe(0);
  expect((await cli(['manual', 'manual-usuario', '--title', 'Manual de usuario: aplicación web', '--app', 'aplicación web', '--dir', dir])).code).toBe(0);
  const added = await cli(['new', 'manual-usuario', '--id', 'manual-movil', '--code', 'MUM', '--title', 'Manual de usuario: aplicación móvil', '--view', 'phone', '--app', 'aplicación móvil', '--dir', dir]);
  expect(added.text).toContain('manual-movil');
  expect(added.code).toBe(0);
  return dir;
}

describe('view and additional manuals in handover.yaml', () => {
  it('leaves a package without view exactly as it was', () => {
    const dir = tempDir();
    write(dir, 'handover.yaml', manifestText('  - { type: manual-usuario, version: "1.0", status: draft }'));
    const [doc] = loadPackage(dir).documents;
    expect(doc).toMatchObject({ type: 'manual-usuario', code: 'DEMO-MU-001', title: 'Manual de usuario' });
    expect(doc).not.toHaveProperty('view');
    expect(doc).not.toHaveProperty('application');
    const before = read(dir);
    // Saying «computer» is saying nothing.
    expect(setManualFields(path.join(dir, 'handover.yaml'), 'manual-usuario', { view: 'computer' })).toBe('unchanged');
    expect(read(dir)).toBe(before);
  });

  it('writes and removes the view touching only its entry, in flow and block style', () => {
    for (const entry of [
      '  - { type: manual-usuario, version: "1.0", status: draft } # el manual',
      '  - type: manual-usuario   # el manual\r\n    version: "1.0"\r\n    status: draft',
    ]) {
      const dir = tempDir();
      const file = path.join(dir, 'handover.yaml');
      write(dir, 'handover.yaml', manifestText(entry).replace(/\r?\n/g, '\r\n'));
      const before = read(dir);
      expect(setManualFields(file, 'manual-usuario', { view: 'computer-phone' })).toBe('changed');
      expect(loadPackage(dir).documents[0].view).toBe('computer-phone');
      expect(read(dir)).toContain('# el manual');
      expect(read(dir).replace(/\r\n/g, '')).not.toContain('\n');
      expect(setManualFields(file, 'manual-usuario', { view: 'phone' })).toBe('changed');
      expect(loadPackage(dir).documents[0].view).toBe('phone');
      expect(setManualFields(file, 'manual-usuario', { view: 'computer' })).toBe('changed');
      expect(read(dir)).toBe(before);
    }
  });

  it('accepts several manuals with unique codes and rejects the rest', () => {
    const second = (extra: string) => `  - { type: manual-usuario }\n  - { type: manual-usuario, ${extra} }`;
    const load = (documents: string) => {
      const dir = tempDir();
      write(dir, 'handover.yaml', manifestText(documents));
      return loadManifest(path.join(dir, 'handover.yaml'));
    };
    expect(() => load(second('id: manual-movil, code: MUM, title: Móvil, view: phone'))).not.toThrow();
    expect(() => load(second('id: manual-movil, code: MU, title: Móvil'))).toThrow(/sigla "MU"/);
    expect(() => load(second('id: manual-movil, title: Móvil'))).toThrow(/code/);
    expect(() => load(second('id: manual-usuario, code: MUM, title: Móvil'))).toThrow();
    expect(() => load(second('view: phone'))).toThrow(/duplicado/);
    expect(() => load('  - { type: acta-entrega, view: phone }')).toThrow(/solo se usan en un manual de usuario/);
    expect(() => load('  - { type: manual-usuario, view: tablet }')).toThrow(/view/);
  });
});

describe('CLI: views and one manual per application', () => {
  it('init --view writes it; an unknown view or a package without manual is refused', async () => {
    const dir = path.join(tempDir(), 'docs', 'handover');
    expect((await cli(['init', '--docs', 'manual-usuario', '--view', 'phone', '--dir', dir])).code).toBe(0);
    expect(loadPackage(dir).documents[0].view).toBe('phone');
    const bad = path.join(tempDir(), 'docs', 'handover');
    expect((await cli(['init', '--docs', 'manual-usuario', '--view', 'tablet', '--dir', bad])).text).toContain('computer-phone');
    expect((await cli(['init', '--docs', 'acta-entrega', '--view', 'phone', '--dir', bad])).code).not.toBe(0);
    expect(fs.existsSync(bad)).toBe(false);
  });

  it('creates, lints, builds, leaves out and recaptures the additional manual by its id', async () => {
    const dir = await twoManuals();
    const docs = loadPackage(dir).documents;
    expect(docs.map((d) => [d.type, d.code.slice(-7), d.view])).toEqual([
      ['manual-usuario', '-MU-001', undefined],
      ['pruebas-aceptacion', '-PA-001', undefined],
      ['manual-movil', 'MUM-001', 'phone'],
    ]);
    for (const [key, title] of [['manual-usuario', 'aplicación web'], ['manual-movil', 'aplicación móvil']]) {
      expect(fs.readFileSync(path.join(dir, 'documents', key, 'manual.md'), 'utf8')).toMatch(new RegExp(`^# Manual de usuario: ${title}\\r?$`, 'm'));
    }
    expect(fs.existsSync(path.join(dir, 'documents', 'manual-movil', 'captures', '_login.capture.mjs'))).toBe(true);
    // Same mandatory chapters as manual-usuario.
    write(dir, 'documents/manual-movil/manual.md', '# Móvil\n# Demo\n\n## 1. Introducción\n\nTexto.\n');
    expect((await cli(['lint', 'manual-movil', '--verbose', '--dir', dir])).text).toContain('missing-mandatory-chapter');
    expect((await cli(['build', 'manual-movil', '--no-pdf', '--dir', dir])).code).toBe(0);
    expect(fs.readdirSync(path.join(dir, 'documents', 'manual-movil', 'dist')).some((f) => f.includes('MUM-001'))).toBe(true);

    const calls: RecaptureOptions[] = [];
    const recapture = async (options: RecaptureOptions) => {
      calls.push(options);
      return { captured: [], failed: [] };
    };
    await cli(['recapture', 'manual-movil', '--dir', dir], { recapture });
    await cli(['recapture', '--dir', dir], { recapture });
    expect(calls[0].phone).toBe(true);
    expect(calls[1]).not.toHaveProperty('phone');

    expect((await cli(['exclude', 'manual-movil', '--dir', dir])).code).toBe(0);
    expect(loadPackage(dir).excluded.map((d) => d.type)).toEqual(['manual-movil']);
    expect((await cli(['include', 'manual-movil', '--dir', dir])).code).toBe(0);
    expect(read(dir)).not.toContain('included');
  });

  it('manual --view names the screenshots to retake', async () => {
    const dir = await twoManuals();
    write(dir, 'documents/manual-usuario/captures/a.capture.mjs', "export default { shots: [{ name: 'inicio', path: '/' }, { name: 'inicio-movil', path: '/', device: 'movil' }] };\n");
    const toPhone = await cli(['manual', 'manual-usuario', '--view', 'phone', '--dir', dir]);
    expect(toPhone.text).toContain('Hay que volver a tomar en celular (handover recapture): inicio.');
    const back = await cli(['manual', 'manual-usuario', '--view', 'computer', '--dir', dir]);
    expect(back.text).toContain('inicio-movil');
    expect(back.text).toContain('Uso desde el celular');
    expect((await cli(['manual', 'acta-entrega', '--view', 'phone', '--dir', dir])).code).toBe(1);
  });
});

/** What a document prints, with a package that has no findings or results. */
const prepare = (pkg: LoadedPackage, doc: LoadedPackage['documents'][number]) =>
  prepareDocument(pkg, doc, loadDocumentSource(doc.dir, doc.relDir)!, { findings: [], results: [], dependencies: null, dependencyNotes: { purposes: {}, exceptions: {}, licenses: {} } });

describe('documents that cite several manuals', () => {
  const manual = (title: string, anchor: string, heading: string) => `# ${title}\n# Demo\n\n## 3. Tareas\n\n### 3.1 ${heading} {#${anchor}}\n\nTexto.\n`;
  const acceptance = `# Pruebas
# Demo

## 4. Características a probar

| ID | Característica | Rol | Trazabilidad | Casos |
|---|---|---|---|---|
| CP-01 | Ingreso | Admin | {{ref:manual-usuario#acceso}} | PA-001 |
| CP-02 | Visita | Técnico | {{ref:manual-movil#acceso}} | PA-002 |

## 5. Casos

[[TRAZABILIDAD]]
`;

  async function cited(): Promise<string> {
    const dir = await twoManuals();
    write(dir, 'documents/manual-usuario/manual.md', manual('Web', 'acceso', 'Ingreso en la web'));
    write(dir, 'documents/manual-movil/manual.md', manual('Móvil', 'acceso', 'Ingreso en el teléfono'));
    write(dir, 'documents/pruebas-aceptacion/manual.md', acceptance);
    return dir;
  }

  it('resolves acceptance references to any of them, even with the same anchor', async () => {
    const dir = await cited();
    const pkg = loadPackage(dir);
    const matrix = buildTraceability(pkg);
    expect(matrix.features.map((f) => f.manualRefs?.map((r) => [r.document, r.heading, r.missing]))).toEqual([
      [[undefined, '3.1 Ingreso en la web', false]],
      [['manual-movil', '3.1 Ingreso en el teléfono', false]],
    ]);
    const doc = pkg.documents.find((d) => d.type === 'pruebas-aceptacion')!;
    const { resolvedMarkdown, varIssues, parsed } = prepare(pkg, doc);
    expect(varIssues).toEqual([]);
    expect(resolvedMarkdown).toContain('apartado 3.1');
    expect(JSON.stringify(parsed.blocks)).toContain('3.1 Ingreso en el teléfono (<PREFIJO>-MUM-001)');
  });

  it('says which excluded manual is cited, and lists every manual in the act and the guide', async () => {
    const dir = await cited();
    await cli(['exclude', 'manual-movil', '--dir', dir]);
    const issues = (await checkPackage({ pkg: loadPackage(dir) })).issues.filter((i) => i.code === 'trace-manual-ref-missing');
    expect(issues).toHaveLength(1);
    expect(issues[0].message).toContain('handover include manual-movil');
    await cli(['include', 'manual-movil', '--dir', dir]);
    write(dir, 'documents/pruebas-aceptacion/manual.md', '# P\n# D\n\n## 1. Manuales\n\n[[MANUALES]]\n\n## 2. Entregables\n\n[[ENTREGABLES]]\n\n## 3. Documentos\n\n[[DOCUMENTOS]]\n');
    const pkg = loadPackage(dir);
    const doc = pkg.documents.find((d) => d.type === 'pruebas-aceptacion')!;
    const tables = prepare(pkg, doc).parsed.blocks.filter((b) => b.type === 'table');
    expect(tables).toHaveLength(3);
    for (const table of tables) {
      expect(JSON.stringify(table)).toContain('-MU-001');
      expect(JSON.stringify(table)).toContain('-MUM-001');
    }
  });
});

describe('detection of web and mobile applications', () => {
  const pkg = (deps: Record<string, string>, extra: object = {}) => JSON.stringify({ scripts: { dev: 'x', start: 'x' }, dependencies: deps, ...extra });
  const tree = (files: Record<string, string>): string => {
    const dir = tempDir();
    for (const [rel, text] of Object.entries(files)) write(dir, rel, text);
    return dir;
  };
  const found = (files: Record<string, string>) => {
    const apps = detectApps(tree(files));
    return { web: apps.web.map((a) => `${a.dir}:${a.tech}`), mobile: apps.mobile.map((a) => `${a.dir}:${a.tech}`) };
  };

  it('finds them in a monorepo', () => {
    expect(found({
      'apps/web/package.json': pkg({ next: '15', 'react-dom': '19' }),
      'apps/mobile/package.json': pkg({ expo: '52', 'react-native': '0.76', react: '19' }),
      'apps/mobile/android/app/build.gradle': 'apply plugin: "com.android.application"',
      'packages/ui/package.json': JSON.stringify({ peerDependencies: { react: '*' }, devDependencies: { 'react-dom': '19' }, scripts: { build: 'x' } }),
    })).toEqual({ web: ['apps/web:next'], mobile: ['apps/mobile:Expo'] });
  });

  it('finds Flutter and native Android', () => {
    expect(found({
      'app/pubspec.yaml': 'dependencies:\n  flutter:\n    sdk: flutter\n',
      'app/lib/main.dart': 'void main() {}',
      'app/android/app/build.gradle': 'id "com.android.application"',
      'campo/app/build.gradle.kts': 'plugins { id("com.android.application") }',
      'panel/package.json': pkg({ vue: '3' }),
    })).toEqual({ web: ['panel:vue'], mobile: ['app:Flutter', 'campo:Android'] });
  });

  it('does not take a web package for a mobile one, nor an API or a library for a web application', () => {
    expect(found({ 'package.json': pkg({ 'react-native-web': '0.19', 'react-dom': '19', vite: '6' }) })).toEqual({ web: ['.:react-dom'], mobile: [] });
    expect(found({ 'package.json': pkg({ 'react-native': '0.76', 'react-native-web': '0.19', 'react-dom': '19' }) })).toEqual({ web: ['.:react-dom'], mobile: [] });
    expect(found({ 'api/package.json': pkg({ express: '5' }), 'api/manage.py': '' })).toEqual({ web: [], mobile: [] });
    expect(found({ 'lib/pubspec.yaml': 'dependencies:\n  flutter:\n    sdk: flutter\n' })).toEqual({ web: [], mobile: [] });
  });

  it('hints and offers the question only with both', () => {
    const both = tree({ 'web/package.json': pkg({ next: '15' }), 'movil/package.json': pkg({ 'react-native': '0.76' }) });
    expect(detectRepoFacts(both, () => null).hints.join('\n')).toContain('manual-devices');
    const kit = { version: '0', checks: [] } as never;
    expect(getSetupResponse(path.join(both, 'docs', 'handover'), both, kit).apps?.mobile).toEqual([{ dir: 'movil', tech: 'React Native' }]);
    const web = tree({ 'package.json': pkg({ next: '15' }) });
    expect(getSetupResponse(path.join(web, 'docs', 'handover'), web, kit)).not.toHaveProperty('apps');
  });
});

describe('interface: creating and editing', () => {
  const setup = (extra: Partial<Parameters<typeof createPackage>[0]>): string => {
    const repoDir = tempDir();
    const packageDir = path.join(repoDir, 'docs', 'handover');
    expect(createPackage({ packageDir, repoDir, types: ['manual-usuario'], gitProbe: () => null, ...extra }).blocked).toBeUndefined();
    return packageDir;
  };

  it('writes nothing about the view unless it was chosen', () => {
    expect(read(setup({}))).toContain('- { type: manual-usuario, version: "1.0", status: draft }');
    expect(read(setup({ view: 'computer' }))).not.toMatch(/\bview:/);
    expect(loadPackage(setup({ view: 'computer-phone' })).documents[0].view).toBe('computer-phone');
  });

  it('creates one manual per application, or only the one chosen', () => {
    const two = setup({ manuals: [{ app: 'mobile', title: 'Manual de campo' }, { app: 'web', title: 'Manual de oficina' }] });
    expect(loadPackage(two).documents.map((d) => [d.type, d.title, d.view, d.application])).toEqual([
      ['manual-usuario', 'Manual de oficina', undefined, 'aplicación web'],
      ['manual-movil', 'Manual de campo', 'phone', 'aplicación móvil'],
    ]);
    expect(fs.readFileSync(path.join(two, 'documents', 'manual-movil', 'manual.md'), 'utf8')).toMatch(/^# Manual de campo\r?$/m);
    const mobile = setup({ manuals: [{ app: 'mobile', title: 'Manual de campo' }] });
    expect(loadPackage(mobile).documents.map((d) => [d.type, d.view])).toEqual([['manual-usuario', 'phone']]);
    expect(fs.existsSync(path.join(mobile, 'documents', 'manual-movil'))).toBe(false);
  });

  it('PATCH view updates handover.yaml and says what to retake', async () => {
    const dir = setup({});
    write(dir, 'documents/manual-usuario/captures/a.capture.mjs', "export default { shots: [{ name: 'lista', path: '/' }] };\n");
    const pkg = loadPackage(dir);
    const { etag, body } = getDocumentListResponse(pkg);
    expect(body).toMatchObject({ documents: [{ view: 'computer' }] });
    const res = await patchDocumentResponse({ pkg, id: 'manual-usuario', payload: { view: 'phone' }, ifMatchHeader: etag });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ documents: [{ view: 'phone' }], change: { retake: ['lista'] } });
    expect((await patchDocumentResponse({ pkg, id: 'manual-usuario', payload: { view: 'phone' }, ifMatchHeader: etag })).status).toBe(409);
  });
});

describe('walkthroughs made of phone screenshots', () => {
  const measure: Measure = async (items) => items.map(() => ({ w: 100, h: 40 }));
  const flow = parseFlow(
    `tipo: recorrido\ntitulo: T\nrol: R\nobjetivo: O\nresultado: Fin\npasos:\n${'  - { captura: assets/a.png, pantalla: P, accion: Pulse }\n'.repeat(4)}`,
    'es',
  ) as ScreensFlow;

  it('puts up to four narrow frames in a row; computer screens keep their layout', async () => {
    for (const variant of ['portrait', 'wide'] as const) {
      const phone = await layoutScreens(flow, flow.pasos.map(() => ({ width: 824, height: 1678, mark: null })), flowStrings('es'), variant, measure);
      expect(new Set(phone.screens.map((s) => s.frame.y)).size).toBe(1);
      expect(phone.screens.every((s) => s.phone)).toBe(true);
      const desk = await layoutScreens(flow, flow.pasos.map(() => ({ width: 1366, height: 800, mark: null })), flowStrings('es'), variant, measure);
      expect(new Set(desk.screens.map((s) => s.frame.y)).size).toBe(2);
      expect(desk.screens.some((s) => 'phone' in s)).toBe(false);
    }
  });
});

describe('phone recapture (Chromium)', () => {
  let server: http.Server;
  let baseUrl: string;

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      const html = (body: string) => {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(`<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0;font:16px sans-serif}#go{position:absolute;left:0;top:0;width:50%;height:100px}#secret{position:absolute;left:0;top:200px;width:100px;height:100px}.phone{display:none}@media (max-width:600px){.phone{display:block}}</style>${body}`);
      };
      if (req.url === '/login') {
        html('<form method="post" action="/session"><input name="u" aria-label="Usuario"><button>Entrar</button></form>');
      } else if (req.url === '/session') {
        res.writeHead(303, { 'Set-Cookie': 'sid=1; Path=/', Location: '/home' });
        res.end();
      } else {
        const signedIn = (req.headers.cookie ?? '').includes('sid=1');
        html(`<button id="go">${signedIn ? 'Dentro' : 'Fuera'}</button><div id="secret">123</div><p class="phone" style="margin-top:400px">menu</p>`);
      }
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  /** A package with a login and the given shots, ready to recapture. */
  function recipes(shots: string) {
    const dir = tempDir();
    write(dir, 'captures/_login.capture.mjs', "export async function login(page, { user }) { await page.goto('/login'); await page.getByLabel('Usuario').fill(user); await page.getByRole('button').click(); await page.waitForURL('**/home'); }\n");
    write(dir, 'captures/a.capture.mjs', `export default { role: 'admin', shots: [${shots}] };\n`);
    process.env.HANDOVER_VIEWS_USER = 'demo';
    process.env.HANDOVER_VIEWS_PASS = 'demo';
    const app = { baseUrl, viewport: { width: 1000, height: 600 }, roles: [{ id: 'admin', name: 'Admin', userEnv: 'HANDOVER_VIEWS_USER', passwordEnv: 'HANDOVER_VIEWS_PASS' }] };
    return { manualDir: dir, app };
  }

  it('takes a shot that says nothing on the phone when the manual view is phone', async () => {
    const options = recipes("{ name: 'pc', path: '/home' }");
    expect((await runRecapture({ ...options, phone: true })).failed).toEqual([]);
    expect(PNG.sync.read(fs.readFileSync(path.join(options.manualDir, 'assets', 'pc.png'))).width).toBe(824);
  });

  it('takes desktop and phone shots in one package, signing in on both, with mark, clip and mask in place', async () => {
    const options = recipes(`
      { name: 'pc', path: '/home', mark: '#go' },
      { name: 'cel', path: '/home', device: 'movil', mark: '#go', mask: ['#secret'] },
      { name: 'cel-recorte', path: '/home', device: 'movil', clip: { locator: '#secret' } },
    `);
    const dir = options.manualDir;
    const result = await runRecapture(options);
    expect(result.failed).toEqual([]);
    const png = (name: string) => PNG.sync.read(fs.readFileSync(path.join(dir, 'assets', `${name}.png`)));
    const mark = (name: string) => JSON.parse(fs.readFileSync(path.join(dir, 'assets', `${name}.png.mark.json`), 'utf8')).mark;
    expect([png('pc').width, png('pc').height]).toEqual([2000, 1200]);
    const phone = png('cel');
    expect([phone.width, phone.height]).toEqual([824, 1678]);
    // Half the width of either screen.
    expect(mark('pc').width).toBeCloseTo(50, 0);
    expect(mark('cel').width).toBeCloseTo(50, 0);
    expect(mark('cel').height).toBeCloseTo((100 / 839) * 100, 0);
    const at = (x: number, y: number) => [...phone.data.subarray((phone.width * y + x) * 4, (phone.width * y + x) * 4 + 3)];
    expect(at(100, 500)).toEqual([0x9c, 0xa3, 0xaf]);
    expect([png('cel-recorte').width, png('cel-recorte').height]).toEqual([200, 200]);
  });
});

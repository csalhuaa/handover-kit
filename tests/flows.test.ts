import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import { chromium } from 'playwright';
import { PNG } from 'pngjs';
import { afterEach, describe, expect, it } from 'vitest';
import { runCli, type CliDeps, type CliIo } from '../src/commands.js';
import { diagramPngPath, diagramState, type DiagramRenderers } from '../src/diagrams/index.js';
import { CANVAS, fitScreenshot, layoutRoles, layoutScreens, markRect, type Drawing, type Measure } from '../src/diagrams/flow/layout.js';
import { drawingHtml, renderFlow } from '../src/diagrams/flow/render.js';
import { FlowError, parseFlow, type RolesFlow, type ScreensFlow } from '../src/diagrams/flow/schema.js';
import { loadFlow, writeMark } from '../src/diagrams/flow/sources.js';
import { flowStrings } from '../src/diagrams/flow/strings.js';
import { loadDocumentSource, prepareDocument } from '../src/document.js';
import { loadPackage } from '../src/manifest.js';
import { builtDocumentFiles } from '../src/ui/api/asset.js';
import { buildEvidenceResponse } from '../src/ui/api/evidence.js';
import { androidMark } from '../src/recapture/android.js';
import { relativeMark } from '../src/recapture/run.js';

const tempDirs: string[] = [];
function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'handover-flows-'));
  tempDirs.push(dir);
  return dir;
}
afterEach(() => {
  while (tempDirs.length > 0) fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
});

function png(width: number, height: number, shade = 200): Buffer {
  const image = new PNG({ width, height });
  image.data.fill(shade);
  // Half black: a plain image is rejected as a blank diagram.
  image.data.fill(0, 0, image.data.length / 2);
  return PNG.sync.write(image);
}

function write(file: string, content: string | Buffer): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

const rolesYaml = (seccion = 'registrar') => `tipo: roles
titulo: Cómo se atiende un pedido
roles: [Vendedor, Almacén]
pasos:
  - { rol: Vendedor, accion: Registra el pedido, pantalla: Nuevo pedido, seccion: ${seccion} }
  - rol: Almacén
    accion: Revisa el stock
    pregunta:
      texto: ¿Hay stock?
      respuestas:
        - { texto: Sí, ir: 3 }
        - { texto: "No, vuelve a corregir", ir: 1 }
  - { rol: Almacén, accion: Despacha el pedido }
`;

const screensYaml = `tipo: recorrido
titulo: Registrar un pedido
rol: Vendedor
objetivo: Enviar un pedido
pasos:
  - { captura: uno.png, pantalla: Inicio, accion: Pulse «Pedidos» }
  - { captura: dos.png, pantalla: Pedidos, accion: Pulse «Nuevo» }
  - { captura: tres.png, pantalla: Nuevo, accion: Pulse «Enviar» }
resultado: El pedido queda enviado.
`;

function writeScreens(docDir: string): string {
  for (const name of ['uno', 'dos', 'tres']) write(path.join(docDir, 'assets', `${name}.png`), png(200, 100));
  const file = path.join(docDir, 'diagramas', 'recorrido.flujo.yaml');
  write(file, screensYaml);
  return file;
}

function quietIo(): { io: CliIo; out: string[] } {
  const out: string[] = [];
  const add = (m: string) => void out.push(m);
  return { io: { log: add, warn: add, error: add }, out };
}

function fakeRenderers(): DiagramRenderers {
  const draw = async (_source: string, out: string) => fs.writeFileSync(out, png(400, 200));
  return { mermaid: draw, drawio: draw, flow: draw };
}

async function cli(args: string[], deps: CliDeps = {}): Promise<{ code: number; out: string }> {
  const { io, out } = quietIo();
  const code = await runCli(args, { io, diagrams: fakeRenderers(), ...deps });
  return { code, out: out.join('\n') };
}

/** A package inside a git repository, with the given documents. */
async function makePackage(...types: string[]): Promise<string> {
  const repo = makeTempDir();
  execFileSync('git', ['init'], { cwd: repo, stdio: 'ignore' });
  const dir = path.join(repo, 'docs', 'handover');
  expect((await cli(['init', '--dir', dir])).code).toBe(0);
  for (const type of types) expect((await cli(['new', type, '--dir', dir])).code).toBe(0);
  return dir;
}

const docDir = (dir: string, type: string) => path.join(dir, 'documents', type);
const append = (file: string, text: string) => fs.appendFileSync(file, `\n${text}\n`);

/** Every text takes 8 px per character and one line per wrap. */
const fakeMeasure: Measure = async (items) =>
  items.map((item) => {
    const chars = item.html.replace(/<[^>]+>/g, '').length;
    const width = item.width ?? Math.min(item.maxWidth ?? Infinity, chars * 8);
    return { w: width, h: 24 * Math.max(1, Math.ceil((chars * 8) / Math.max(width, 1))) };
  });

function expectInside(drawing: Drawing): void {
  for (const piece of [...drawing.back, ...drawing.boxes, ...drawing.labels]) {
    expect(piece.x).toBeGreaterThanOrEqual(0);
    expect(piece.y).toBeGreaterThanOrEqual(0);
    expect(piece.x + piece.w).toBeLessThanOrEqual(drawing.width + 0.5);
    expect(piece.y + piece.h).toBeLessThanOrEqual(drawing.height + 0.5);
  }
  const boxes = drawing.boxes.filter((b) => b.cls.startsWith('box'));
  for (const [i, a] of boxes.entries()) {
    for (const b of boxes.slice(i + 1)) {
      expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true);
    }
  }
}

describe('flow files', () => {
  it('reports every problem with its path, in Spanish and English', () => {
    const bad = rolesYaml().replace('rol: Almacén, accion: Despacha el pedido', 'rol: Caja, accion: Cobra');
    expect(() => parseFlow(bad, 'es')).toThrow(/paso 3, rol/);
    expect(() => parseFlow(bad, 'en')).toThrow(/step 3, rol/);
    for (const locale of ['es', 'en'] as const) {
      expect(() => parseFlow('tipo: otro', locale)).toThrow(FlowError);
      expect(() => parseFlow(rolesYaml().replace('ir: 3', 'ir: 9'), locale)).toThrow(FlowError);
      expect(() => parseFlow(rolesYaml().replace('ir: 3', 'ir: 3, fin: Fin'), locale)).toThrow(FlowError);
      expect(() => parseFlow(screensYaml.replace(/ {2}- \{ captura: tres[^\n]*\n/, ''), locale)).toThrow(FlowError);
      expect(() => parseFlow(screensYaml.replace('accion: Pulse «Enviar»', 'accion: Pulse, marca: { x: 90, y: 0, ancho: 20, alto: 5 }'), locale)).toThrow(FlowError);
    }
  });

  it('lays out the fewest and the most roles and steps without overlaps', async () => {
    const strings = flowStrings('es');
    const most: RolesFlow = {
      tipo: 'roles',
      titulo: 'Proceso',
      roles: ['A', 'B', 'C', 'D', 'E'],
      pasos: Array.from({ length: 8 }, (_, i) => ({ rol: 'ABCDE'[i % 5], accion: `Hace la tarea número ${i}` })),
    };
    most.pasos[5].pregunta = { texto: '¿Bien?', respuestas: [{ texto: 'Sí', ir: 7 }, { texto: 'No', ir: 2 }] };
    for (const flow of [parseFlow(rolesYaml(), 'es') as RolesFlow, most]) {
      for (const variant of ['portrait', 'wide'] as const) {
        const drawing = await layoutRoles(flow, strings, variant, fakeMeasure);
        expect(drawing.width).toBe(CANVAS[variant].width);
        expectInside(drawing);
        // The answer that goes back ends to the left of where it starts.
        expect(drawing.arrows.some((a) => a.points[a.points.length - 1][0] < a.points[0][0])).toBe(true);
      }
    }
  });

  it('frames 3 to 6 screenshots inside the canvas', async () => {
    const flow = parseFlow(screensYaml, 'es') as ScreensFlow;
    for (const count of [3, 6]) {
      const pasos = Array.from({ length: count }, (_, i) => flow.pasos[i % 3]);
      const screens = pasos.map(() => ({ width: 390, height: 844, mark: { x: 40, y: 90, ancho: 20, alto: 5 } }));
      for (const variant of ['portrait', 'wide'] as const) {
        const drawing = await layoutScreens({ ...flow, pasos }, screens, flowStrings('es'), variant, fakeMeasure);
        expect(drawing.screens).toHaveLength(count);
        for (const s of drawing.screens) {
          expect(s.frame.x + s.frame.w).toBeLessThanOrEqual(drawing.width);
          expect(s.frame.y + s.frame.h).toBeLessThanOrEqual(drawing.height);
          expect(s.mark).not.toBeNull();
        }
      }
    }
  });

  it('escapes every text of the file', async () => {
    const flow = parseFlow(rolesYaml().replace('Cómo se atiende un pedido', '"<script>alert(1)</script>"'), 'es') as RolesFlow;
    const drawing = await layoutRoles(flow, flowStrings('es'), 'portrait', fakeMeasure);
    const html = drawingHtml(drawing, [], { primaryColor: '#1f4e79', font: 'Calibri' });
    expect(html).not.toContain('<script>alert');
    expect(html).toContain('&lt;script&gt;');
  });

  it('places the mark relative to the captured image, after clip, crop and device scale', () => {
    expect(relativeMark({ x: 150, y: 100, width: 100, height: 50 }, { x: 100, y: 50, width: 500, height: 250 }, 'm')).toEqual({ x: 10, y: 20, width: 20, height: 20 });
    expect(() => relativeMark({ x: 0, y: 0, width: 10, height: 10 }, { x: 100, y: 100, width: 10, height: 10 }, 'm')).toThrow(/outside/);
    const android = androidMark(png(1000, 2000), { x: 100, y: 300, width: 200, height: 100 }, { x: 0, y: 200, width: 1000, height: 1800 }, []);
    expect(android.x).toBeCloseTo(10);
    expect(android.y).toBeCloseTo((100 / 1800) * 100);
    const fit = fitScreenshot({ w: 2000, h: 1000 }, { x: 50, y: 0, ancho: 50, alto: 100 }, 400, 400);
    const outline = markRect({ x: 0, y: 0, ...fit.frame }, fit.image, { x: 75, y: 50, ancho: 10, alto: 10 });
    expect(outline.x + outline.w / 2).toBeCloseTo(fit.frame.w / 2 + fit.image.w * 0.05, 0);
  });

  it('turns stale when a screenshot or its mark changes, and requires real screenshots inside assets/', async () => {
    const dir = await makePackage('manual-usuario');
    const owner = docDir(dir, 'manual-usuario');
    const source = writeScreens(owner);
    { const r = await cli(['diagrams', 'manual-usuario', '--dir', dir]); expect(r.code, r.out).toBe(0); }
    expect(fs.existsSync(diagramPngPath(source))).toBe(true);
    expect(diagramState(source)).toBe('fresh');
    writeMark(path.join(owner, 'assets', 'uno.png'), { x: 1, y: 2, width: 3, height: 4 });
    expect(diagramState(source)).toBe('stale');
    expect(loadFlow(source, 'es').screens[0].mark).toEqual({ x: 1, y: 2, ancho: 3, alto: 4 });
    { const r = await cli(['diagrams', 'manual-usuario', '--dir', dir]); expect(r.code, r.out).toBe(0); }
    write(path.join(owner, 'assets', 'dos.png'), png(200, 100, 20));
    expect(diagramState(source)).toBe('stale');
    fs.rmSync(path.join(owner, 'assets', 'tres.png'));
    expect(() => loadFlow(source, 'es')).toThrow(/tres\.png/);
    write(source, screensYaml.replace('captura: tres.png', 'captura: ../../../handover.yaml'));
    expect(() => loadFlow(source, 'es')).toThrow(FlowError);
  });
});

describe('flows in documents', () => {
  it('prints the steps with the real section number, also from another document and when it is left out', async () => {
    const dir = await makePackage('manual-usuario', 'guia-visual');
    const owner = docDir(dir, 'manual-usuario');
    write(path.join(owner, 'diagramas', 'proceso.flujo.yaml'), rolesYaml());
    append(path.join(owner, 'manual.md'), '## 11. Pedidos\n\n### 11.1 Registrar un pedido {#registrar}\n\n![Proceso](diagramas/proceso.flujo.yaml)');
    write(
      path.join(docDir(dir, 'guia-visual'), 'manual.md'),
      '# Guía visual\n# Demo\n\n## 1 Cómo funciona\n\n![Proceso](../manual-usuario/diagramas/proceso.flujo.yaml)\n\n## Anexo\n\n[[FLUJO ../manual-usuario/diagramas/proceso.flujo.yaml]]\n',
    );
    const prepare = () => {
      const pkg = loadPackage(dir);
      const doc = pkg.documents.find((d) => d.type === 'guia-visual')!;
      return prepareDocument(pkg, doc, loadDocumentSource(doc.dir, doc.relDir)!, { findings: [], results: [] });
    };
    const tables = (p: ReturnType<typeof prepare>) => JSON.stringify(p.parsed.blocks.filter((b) => b.type === 'table'));
    let prepared = prepare();
    expect(prepared.blockIssues).toEqual([]);
    expect(tables(prepared)).toMatch(/Registra el pedido.*MU-001, apartado 11\.1/);
    expect((await cli(['lint', 'guia-visual', '--dir', dir])).out).not.toContain('flow-without-text');

    const manifest = path.join(dir, 'handover.yaml');
    fs.writeFileSync(manifest, fs.readFileSync(manifest, 'utf8').replace('type: manual-usuario,', 'type: manual-usuario, included: false,'));
    prepared = prepare();
    expect(prepared.blockIssues).toEqual([]);
    expect(tables(prepared)).not.toContain('apartado 11.1');
  });

  it('rejects a missing section and warns when the steps are not written', async () => {
    const dir = await makePackage('manual-usuario');
    const owner = docDir(dir, 'manual-usuario');
    write(path.join(owner, 'diagramas', 'proceso.flujo.yaml'), rolesYaml('no-existe'));
    append(path.join(owner, 'manual.md'), '## 11. Pedidos\n\n![Proceso](diagramas/proceso.flujo.yaml)\n\n## 12. Fin');
    expect((await cli(['lint', 'manual-usuario', '--dir', dir])).out).toContain('flow-without-text');
    expect((await cli(['check', '--dir', dir])).out).toContain('no-existe');
  });

  it('shares a screenshot by path: no orphan, stale everywhere, one warning for an old copy', async () => {
    const dir = await makePackage('manual-usuario', 'guias-rapidas');
    const owner = docDir(dir, 'manual-usuario');
    const guide = docDir(dir, 'guias-rapidas');
    write(path.join(owner, 'assets', 'login.png'), png(100, 50));
    write(path.join(owner, 'captures', 'a.capture.mjs'), "export default { shots: [{ name: 'login', path: '/' }] };\n");
    append(path.join(guide, 'manual.md'), '![Ingreso](../manual-usuario/assets/login.png)');

    const own = await cli(['lint', 'manual-usuario', '--dir', dir]);
    expect(own.out).not.toContain('orphan-image');
    const consumer = await cli(['lint', 'guias-rapidas', '--dir', dir]);
    expect(consumer.out).not.toContain('image-missing-recipe');
    expect(consumer.out).not.toContain('image-outside-package');

    { const r = await cli(['build', 'guias-rapidas', '--no-pdf', '--dir', dir]); expect(r.code, r.out).toBe(0); }
    expect((await cli(['check', '--dir', dir])).out).not.toContain('copy-outdated');
    write(path.join(owner, 'assets', 'login.png'), png(100, 50, 10));
    expect((await cli(['check', '--dir', dir])).out).toMatch(/doc-stale.*guias-rapidas/);

    write(path.join(guide, 'assets', 'login.png'), png(100, 50));
    const checked = await cli(['check', '--dir', dir]);
    expect(checked.out.match(/\[copy-outdated\]/g), checked.out).toHaveLength(1);
    expect(checked.out).toContain('../manual-usuario/assets/login.png');
  });

  it('shows who uses a shared screenshot, also when its owner is left out of the delivery', async () => {
    const dir = await makePackage('manual-usuario', 'guias-rapidas');
    write(path.join(docDir(dir, 'manual-usuario'), 'assets', 'login.png'), png(100, 50));
    append(path.join(docDir(dir, 'guias-rapidas'), 'manual.md'), '![Ingreso](../manual-usuario/assets/login.png)');
    const manifest = path.join(dir, 'handover.yaml');
    fs.writeFileSync(manifest, fs.readFileSync(manifest, 'utf8').replace('type: manual-usuario,', 'type: manual-usuario, included: false,'));
    const item = (await buildEvidenceResponse(loadPackage(dir))).items.find((i) => i.file.endsWith('assets/login.png'))!;
    expect(item.orphan).toBe(false);
    expect(item.usedIn.map((u) => u.document)).toEqual(['guias-rapidas']);
    expect((await cli(['lint', 'guias-rapidas', '--dir', dir])).code).toBe(0);
  });

  it('refuses a figure from outside the package', async () => {
    const dir = await makePackage('manual-usuario');
    write(path.join(dir, '..', 'fuera.png'), png(10, 10));
    append(path.join(docDir(dir, 'manual-usuario'), 'manual.md'), '![Fuera](../../../fuera.png)');
    expect((await cli(['lint', 'manual-usuario', '--dir', dir])).out).toContain('image-outside-package');
  });

  it('new packages lint without errors with the visual guide, alone or with the user manual', async () => {
    for (const types of [['guia-visual'], ['manual-usuario', 'guia-visual']]) {
      const dir = await makePackage(...types);
      const lint = await cli(['lint', '--dir', dir]);
      expect(lint.code).toBe(0);
      { const r = await cli(['build', 'guia-visual', '--no-pdf', '--dir', dir]); expect(r.code, r.out).toBe(0); }
    }
  });

  it('builds the visual guide in landscape with loose images, removed when the drawing goes', async () => {
    const dir = await makePackage('guia-visual');
    const guide = docDir(dir, 'guia-visual');
    write(path.join(guide, 'diagramas', 'proceso.flujo.yaml'), rolesYaml().replace(', seccion: registrar', ''));
    const manual = path.join(guide, 'manual.md');
    const original = fs.readFileSync(manual, 'utf8');
    append(manual, '## 9 Proceso\n\n![Proceso](diagramas/proceso.flujo.yaml)\n\n[[FLUJO diagramas/proceso.flujo.yaml]]');

    { const r = await cli(['build', 'guia-visual', '--no-pdf', '--dir', dir]); expect(r.code, r.out).toBe(0); }
    const dist = path.join(guide, 'dist');
    expect(fs.readdirSync(path.join(dist, 'imagenes'))).toEqual(['01-como-se-atiende-un-pedido.png']);
    const docx = fs.readdirSync(dist).find((f) => f.endsWith('.docx'))!;
    const xml = await (await JSZip.loadAsync(fs.readFileSync(path.join(dist, docx)))).file('word/document.xml')!.async('string');
    expect(xml).toContain('w:orient="landscape"');
    const built = builtDocumentFiles(loadPackage(dir).documents.find((d) => d.type === 'guia-visual')!, 'manifest');
    expect(built.images?.map((i) => i.name)).toEqual(['01-como-se-atiende-un-pedido.png']);

    fs.writeFileSync(manual, original);
    { const r = await cli(['build', 'guia-visual', '--no-pdf', '--dir', dir]); expect(r.code, r.out).toBe(0); }
    expect(fs.readdirSync(path.join(dist, 'imagenes'))).toEqual([]);
  });
});

describe.skipIf(!fs.existsSync(chromium.executablePath()))('flow images (Chromium)', () => {
  it.each(['portrait', 'wide'] as const)('draws long and unbreakable labels, %s', async (variant) => {
    const dir = makeTempDir();
    const long = 'Supercalifragilistico'.repeat(3).slice(0, 49);
    write(path.join(dir, 'diagramas', 'a.flujo.yaml'), rolesYaml().replace('Nuevo pedido', long));
    const screens = writeScreens(dir);
    const browser = await chromium.launch();
    try {
      for (const source of [path.join(dir, 'diagramas', 'a.flujo.yaml'), screens]) {
        const out = path.join(dir, `${variant}.png`);
        await renderFlow(browser, source, out, { locale: 'en', primaryColor: '#1f4e79', font: 'Calibri', variant });
        expect(PNG.sync.read(fs.readFileSync(out)).width).toBe(CANVAS[variant].width * 2);
      }
    } finally {
      await browser.close();
    }
  });
});

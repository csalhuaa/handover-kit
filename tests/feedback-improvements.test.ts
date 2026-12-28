import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PNG } from 'pngjs';
import { afterEach, describe, expect, it } from 'vitest';
import { findSystemChrome } from '../src/browser.js';
import { checkPackage } from '../src/check.js';
import { runCli, setAsideOutputs } from '../src/commands.js';
import { placeBadge } from '../src/diagrams/flow/layout.js';
import { loadFlow } from '../src/diagrams/flow/sources.js';
import { lintManual } from '../src/manual/lint.js';
import { getDocumentOutputFilename, loadPackage } from '../src/manifest.js';
import { parseManual } from '../src/manual/parse.js';
import { pngPixelRatio, withPixelRatio } from '../src/png-density.js';
import { scaffoldDocument } from '../src/scaffold.js';

const temps: string[] = [];
function makeTmp(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  temps.push(dir);
  return dir;
}

afterEach(() => {
  while (temps.length > 0) {
    fs.rmSync(temps.pop()!, { recursive: true, force: true });
  }
});

function tinyPng(width = 100, height = 60): Buffer {
  const png = new PNG({ width, height });
  png.data.fill(255);
  return PNG.sync.write(png);
}

describe('PNG pixel density (2x desktop screenshots)', () => {
  it('round-trips pixel ratio via PNG pHYs chunk', () => {
    const raw = tinyPng(200, 120);
    expect(pngPixelRatio(raw)).toBe(1);
    const tagged = withPixelRatio(raw, 2);
    expect(pngPixelRatio(tagged)).toBeCloseTo(2, 1);
    const retagged = withPixelRatio(tagged, 3);
    expect(pngPixelRatio(retagged)).toBeCloseTo(3, 1);
  });
});

describe('system Chrome/Edge fallback', () => {
  it('finds Chrome or Edge from PROGRAMFILES on win32', () => {
    const root = makeTmp('handover-chrome-');
    const chrome = path.join(root, 'Google', 'Chrome', 'Application', 'chrome.exe');
    fs.mkdirSync(path.dirname(chrome), { recursive: true });
    fs.writeFileSync(chrome, '');
    expect(findSystemChrome({ PROGRAMFILES: root }, 'win32')).toBe(chrome);
    expect(findSystemChrome({ PROGRAMFILES: path.join(root, 'empty') }, 'win32')).toBeNull();
  });
});

describe('setAsideOutputs on failed build', () => {
  it('renames previous docx and pdf to .ANTERIOR.*', () => {
    const dir = makeTmp('handover-aside-');
    const docx = path.join(dir, 'manual.docx');
    const pdf = path.join(dir, 'manual.pdf');
    fs.writeFileSync(docx, 'old docx');
    fs.writeFileSync(pdf, 'old pdf');

    const moved = setAsideOutputs(docx);
    expect(moved).toHaveLength(2);
    expect(fs.existsSync(docx)).toBe(false);
    expect(fs.existsSync(pdf)).toBe(false);
    expect(fs.existsSync(path.join(dir, 'manual.ANTERIOR.docx'))).toBe(true);
    expect(fs.existsSync(path.join(dir, 'manual.ANTERIOR.pdf'))).toBe(true);
  });
});

describe('flow badge placement, --check, and sibling assets', () => {
  it('moves the badge off a busy area and keeps clearance from the mark box', () => {
    const frame = { x: 0, y: 0, w: 300, h: 200 };
    const image = { x: 0, y: 0, w: 300, h: 200 };
    const mark = { x: 100, y: 80, w: 60, h: 30 };
    // Make the default top-left area busy; the badge should pick a quieter spot.
    const busy = (_step: number, x: number, y: number) => (x < 110 && y < 90 ? 1 : 0);
    const spot = placeBadge(mark, frame, image, 300, 0, busy);
    expect(spot.x < 110 && spot.y < 90).toBe(false);
  });

  it('validates a .flujo.yaml with --check without launching a browser', async () => {
    const pkgDir = makeTmp('handover-flow-check-');
    fs.writeFileSync(
      path.join(pkgDir, 'handover.yaml'),
      [
        'locale: es',
        'delivery:',
        '  internal: true',
        '  codePrefix: TST',
        '  product:',
        '    name: Demo',
        '    version: "1.0"',
        '  provider:',
        '    name: Equipo',
        '  dates:',
        '    delivery: "2026-01-01"',
        'documents:',
        '  - type: guia-visual',
      ].join('\n'),
    );
    const diagDir = path.join(pkgDir, 'documents', 'guia-visual', 'diagramas');
    fs.mkdirSync(diagDir, { recursive: true });
    const badFlow = path.join(diagDir, 'largo.flujo.yaml');
    fs.writeFileSync(
      badFlow,
      [
        'tipo: roles',
        'titulo: Prueba',
        'roles: [Uno, Dos]',
        'pasos:',
        `  - { rol: Uno, accion: "${'a'.repeat(85)}" }`,
        '  - { rol: Dos, accion: Revisa }',
        '  - { rol: Uno, accion: Termina }',
      ].join('\n'),
    );
    const errors: string[] = [];
    const logs: string[] = [];
    const code = await runCli(['diagrams', '--check', badFlow, '--dir', pkgDir], {
      io: { log: (m) => logs.push(m), warn: () => {}, error: (m) => errors.push(m) },
    });
    expect(code).toBe(1);
    expect(errors.join('\n')).toContain('80');
  });

  it('allows a flow in guia-visual to reference a sibling document screenshot', () => {
    const pkgDir = makeTmp('handover-sibling-');
    const manualAssets = path.join(pkgDir, 'documents', 'manual-usuario', 'assets');
    const guideDiag = path.join(pkgDir, 'documents', 'guia-visual', 'diagramas');
    fs.mkdirSync(manualAssets, { recursive: true });
    fs.mkdirSync(guideDiag, { recursive: true });
    fs.writeFileSync(path.join(manualAssets, 'pantalla.png'), tinyPng());
    const flowPath = path.join(guideDiag, 'uso.flujo.yaml');
    fs.writeFileSync(
      flowPath,
      [
        'tipo: recorrido',
        'titulo: Ver pantalla',
        'rol: Usuario',
        'objetivo: Abrir la pantalla',
        'pasos:',
        '  - { captura: ../manual-usuario/assets/pantalla.png, pantalla: Inicio, accion: Pulse Ver }',
        '  - { captura: ../manual-usuario/assets/pantalla.png, pantalla: Detalle, accion: Revise datos }',
        '  - { captura: ../manual-usuario/assets/pantalla.png, pantalla: Fin, accion: Cierre }',
        'resultado: Listo.',
      ].join('\n'),
    );
    const loaded = loadFlow(flowPath, 'es');
    expect(loaded.screens).toHaveLength(3);
  });
});

describe('internal mode, stale PDF, and visual guide reading test', () => {
  it('skips client/approver placeholders and warns on pdf-stale and reading-test-missing', async () => {
    const pkgDir = makeTmp('handover-internal-check-');
    fs.writeFileSync(
      path.join(pkgDir, 'handover.yaml'),
      [
        'locale: es',
        'delivery:',
        '  internal: true',
        '  codePrefix: INT',
        '  product:',
        '    name: Gestor Interno',
        '    version: "1.0"',
        '  provider:',
        '    name: Equipo Interno',
        '  dates:',
        '    delivery: "2026-01-01"',
        '    signature: "<pendiente>"',
        'documents:',
        '  - type: guia-visual',
      ].join('\n'),
    );
    const guideDir = path.join(pkgDir, 'documents', 'guia-visual');
    const distDir = path.join(guideDir, 'dist');
    const diagDir = path.join(guideDir, 'diagramas');
    fs.mkdirSync(distDir, { recursive: true });
    fs.mkdirSync(diagDir, { recursive: true });
    const flowFile = path.join(diagDir, 'flujo.flujo.yaml');
    fs.writeFileSync(
      flowFile,
      [
        'tipo: roles',
        'titulo: Flujo',
        'roles: [A, B]',
        'pasos:',
        '  - { rol: A, accion: Inicia }',
        '  - { rol: B, accion: Revisa }',
        '  - { rol: A, accion: Cierra }',
      ].join('\n'),
    );
    fs.writeFileSync(
      path.join(guideDir, 'manual.md'),
      '# Guía visual\n# Gestor Interno\n\n## Cómo funciona\n\n![Flujo](diagramas/flujo.flujo.yaml)\n\n[[FLUJO diagramas/flujo.flujo.yaml]]\n',
    );
    const pkg = loadPackage(pkgDir);
    const outName = getDocumentOutputFilename(pkg.documents[0], pkg.mode);
    const docx = path.join(distDir, outName);
    const pdf = path.join(distDir, outName.replace(/\.docx$/i, '.pdf'));
    fs.writeFileSync(pdf, 'old');
    const oldTime = new Date(Date.now() - 60_000);
    fs.utimesSync(pdf, oldTime, oldTime);
    fs.writeFileSync(docx, 'new');

    const res = await checkPackage({ pkg });
    const codes = res.issues.map((i) => i.code);
    expect(codes).not.toContain('manifest-placeholder');
    expect(codes).toContain('pdf-stale');
    expect(codes).toContain('reading-test-missing');

    // Now add an older reading test record: should warn reading-test-stale.
    const record = path.join(guideDir, 'prueba-lectura.yaml');
    fs.writeFileSync(record, 'lectura: ok\n');
    fs.utimesSync(record, oldTime, oldTime);
    const res2 = await checkPackage({ pkg: loadPackage(pkgDir) });
    expect(res2.issues.map((i) => i.code)).toContain('reading-test-stale');

    // Touch the record newer than the flow: warnings disappear.
    const now = new Date();
    fs.utimesSync(record, now, now);
    const res3 = await checkPackage({ pkg: loadPackage(pkgDir) });
    expect(res3.issues.map((i) => i.code)).not.toContain('reading-test-missing');
    expect(res3.issues.map((i) => i.code)).not.toContain('reading-test-stale');
    expect(res3.issues.map((i) => i.code)).toContain('completeness-missing');

    // Add a stale completitud.yaml with a pending gap: warns both completeness-stale and completeness-gap.
    const compFile = path.join(guideDir, 'completitud.yaml');
    fs.writeFileSync(compFile, 'fecha: "2026-01-01"\nfaltantes:\n  - "Ruta /reportes sin cubrir"\n');
    fs.utimesSync(compFile, oldTime, oldTime);
    const res4 = await checkPackage({ pkg: loadPackage(pkgDir) });
    const c4 = res4.issues.map((i) => i.code);
    expect(c4).not.toContain('completeness-missing');
    expect(c4).toContain('completeness-stale');
    expect(c4).toContain('completeness-gap');

    // Clear faltantes and update mtime: all completeness warnings disappear.
    fs.writeFileSync(compFile, 'fecha: "2026-12-27"\nfaltantes: []\n');
    const newer = new Date(Date.now() + 2000);
    fs.utimesSync(compFile, newer, newer);
    const res5 = await checkPackage({ pkg: loadPackage(pkgDir) });
    const c5 = res5.issues.map((i) => i.code);
    expect(c5).not.toContain('completeness-missing');
    expect(c5).not.toContain('completeness-stale');
    expect(c5).not.toContain('completeness-gap');
  });

  it('warns completeness-missing for manual-usuario without completitud.yaml', async () => {
    const pkgDir = makeTmp('handover-manual-comp-');
    fs.writeFileSync(
      path.join(pkgDir, 'handover.yaml'),
      [
        'locale: es',
        'delivery:',
        '  internal: true',
        '  codePrefix: MAN',
        '  product:',
        '    name: Demo',
        '    version: "1.0"',
        '  provider:',
        '    name: Equipo',
        '  dates:',
        '    delivery: "2026-01-01"',
        'documents:',
        '  - type: manual-usuario',
      ].join('\n'),
    );
    const docDir = path.join(pkgDir, 'documents', 'manual-usuario');
    fs.mkdirSync(docDir, { recursive: true });
    fs.writeFileSync(path.join(docDir, 'manual.md'), '# Manual\n# Demo\n\n## 1. Introducción\n\nTexto propio.\n');
    const res = await checkPackage({ pkg: loadPackage(pkgDir) });
    expect(res.issues.map((i) => i.code)).toContain('completeness-missing');
  });

  it('does not warn for missing Quién block in internal mode or single-role app', async () => {
    const dir = makeTmp('handover-who-');
    const md = '# Manual\n\n## 3. Tareas\n\n### 3.1 Crear tarea\n\n**Antes de empezar:** Nada.\n\n**Pasos:**\n1. Abra.\n\n**Resultado:** Hecho.\n\n**Si algo falla:** Reintente.\n';
    const ast = parseManual(md);
    const internalRes = await lintManual({
      dir,
      config: { locale: 'es', organization: 'Org', internal: true, app: { roles: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }] } },
      ast,
      markdownText: md,
    });
    expect(internalRes.warnings.filter((w) => w.code === 'procedure-missing-block')).toEqual([]);

    const singleRoleRes = await lintManual({
      dir,
      config: { locale: 'es', organization: 'Org', app: { roles: [{ id: 'a', name: 'A' }] } },
      ast,
      markdownText: md,
    });
    expect(singleRoleRes.warnings.filter((w) => w.code === 'procedure-missing-block')).toEqual([]);
  });
});

describe('standalone guia-visual scaffold & recapture', () => {
  it('creates captures/ for guia-visual when manual-usuario has none', () => {
    const pkgDir = makeTmp('handover-guide-alone-');
    scaffoldDocument({
      configDir: pkgDir,
      type: 'guia-visual',
      key: 'guia-visual',
      locale: 'es',
      io: { log: () => {}, warn: () => {} },
    });
    expect(fs.existsSync(path.join(pkgDir, 'documents', 'guia-visual', 'captures'))).toBe(true);
  });

  it('recaptures excluded manual-usuario explicitly and defaults to standalone guia-visual', async () => {
    const pkgDir = makeTmp('handover-recap-');
    fs.writeFileSync(
      path.join(pkgDir, 'handover.yaml'),
      [
        'locale: es',
        'app:',
        '  baseUrl: http://127.0.0.1:9999',
        'delivery:',
        '  internal: true',
        '  codePrefix: TST',
        '  product:',
        '    name: Demo',
        '    version: "1.0"',
        '  provider:',
        '    name: Equipo',
        '  dates:',
        '    delivery: "2026-01-01"',
        'documents:',
        '  - type: manual-usuario',
        '    included: false',
        '  - type: guia-visual',
      ].join('\n'),
    );
    fs.mkdirSync(path.join(pkgDir, 'documents', 'manual-usuario', 'captures'), { recursive: true });
    fs.mkdirSync(path.join(pkgDir, 'documents', 'guia-visual', 'captures'), { recursive: true });

    const seenDirs: string[] = [];
    const fakeRecapture = async (opts: { manualDir: string }) => {
      seenDirs.push(opts.manualDir);
      return { captured: ['ok'], failed: [] };
    };

    const c1 = await runCli(['recapture', 'manual-usuario', '--dir', pkgDir], {
      io: { log: () => {}, warn: () => {}, error: () => {} },
      recapture: fakeRecapture,
    });
    expect(c1).toBe(0);
    expect(seenDirs[0]).toBe(path.join(pkgDir, 'documents', 'manual-usuario'));

    const c2 = await runCli(['recapture', '--dir', pkgDir], {
      io: { log: () => {}, warn: () => {}, error: () => {} },
      recapture: fakeRecapture,
    });
    expect(c2).toBe(0);
    expect(seenDirs[1]).toBe(path.join(pkgDir, 'documents', 'guia-visual'));
  });
});

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { checkPackage } from '../src/check.js';
import { runCli } from '../src/commands.js';
import { loadPackage } from '../src/manifest.js';

const temps: string[] = [];
afterEach(() => {
  while (temps.length > 0) fs.rmSync(temps.pop()!, { recursive: true, force: true });
});

const FLOW = ['tipo: roles', 'titulo: Flujo', 'roles: [A, B]', 'pasos:', '  - { rol: A, accion: Inicia }', '  - { rol: B, accion: Revisa }', '  - { rol: A, accion: Cierra }', ''].join('\n');

function guidePackage() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'handover-records-'));
  temps.push(dir);
  fs.writeFileSync(
    path.join(dir, 'handover.yaml'),
    ['locale: es', 'delivery:', '  internal: true', '  codePrefix: INT', '  product: { name: Demo, version: "1.0" }', '  provider: { name: Equipo }', '  dates: { delivery: "2026-01-01" }', 'documents:', '  - type: guia-visual', ''].join('\n'),
  );
  const doc = path.join(dir, 'documents', 'guia-visual');
  fs.mkdirSync(path.join(doc, 'diagramas'), { recursive: true });
  const flow = path.join(doc, 'diagramas', 'uso.flujo.yaml');
  fs.writeFileSync(flow, FLOW);
  fs.writeFileSync(path.join(doc, 'manual.md'), '# Guía\n# Demo\n\n## Uso\n\n![Flujo](diagramas/uso.flujo.yaml)\n\n[[FLUJO diagramas/uso.flujo.yaml]]\n');
  const reading = path.join(doc, 'prueba-lectura.yaml');
  const comp = path.join(doc, 'completitud.yaml');
  return { dir, doc, flow, reading, comp };
}

const codes = async (dir: string) => (await checkPackage({ pkg: loadPackage(dir) })).issues.map((i) => i.code);

async function stamp(dir: string, type = 'guia-visual') {
  const out: string[] = [];
  const io = { log: (m: string) => out.push(m), warn: () => {}, error: (m: string) => out.push(m) };
  const code = await runCli(['stamp', type, '--dir', dir], { io });
  return { code, out: out.join('\n') };
}

/** File dates as a fresh clone leaves them: meaningless. */
const age = (file: string, ms: number) => fs.utimesSync(file, new Date(Date.now() + ms), new Date(Date.now() + ms));

describe('handover stamp and content hashes', () => {
  it('ignores file dates and line endings, and flags a changed source', async () => {
    const { dir, doc, flow, reading, comp } = guidePackage();
    fs.writeFileSync(reading, '# quien probó\r\nfecha: "2026-01-01"\r\nlector: agente # sin contexto\r\n');
    fs.writeFileSync(comp, 'cubierto:\n  - todo\nfaltantes: []\n');
    const res = await stamp(dir);
    expect(res.code).toBe(0);
    expect(res.out).toContain('diagramas/uso.flujo.yaml');
    expect(res.out).toContain('manual.md');
    const written = fs.readFileSync(reading, 'utf8');
    expect(written).toContain('# quien probó');
    expect(written).toContain('# sin contexto');
    expect(written).toMatch(/huella:\r\n {2}diagramas\/uso\.flujo\.yaml: [0-9a-f]{64}/);

    for (const f of [reading, comp]) age(f, -100_000);
    age(flow, 100_000);
    fs.writeFileSync(flow, FLOW.replace(/\n/g, '\r\n'));
    let found = await codes(dir);
    expect(found).not.toContain('reading-test-stale');
    expect(found).not.toContain('completeness-stale');

    fs.writeFileSync(path.join(doc, 'manual.md'), `${fs.readFileSync(path.join(doc, 'manual.md'), 'utf8')}\nOtro texto.\n`);
    found = await codes(dir);
    expect(found).toContain('completeness-stale');
    expect(found).not.toContain('reading-test-stale');

    fs.writeFileSync(flow, FLOW.replace('Cierra', 'Termina'));
    expect(await codes(dir)).toContain('reading-test-stale');
    await stamp(dir);
    found = await codes(dir);
    expect(found).not.toContain('reading-test-stale');
    expect(found).not.toContain('completeness-stale');

    fs.rmSync(flow);
    expect(await codes(dir)).toContain('reading-test-stale');
  });

  it('refuses without a record or with invalid YAML, writing nothing', async () => {
    const { dir, reading, comp } = guidePackage();
    expect((await stamp(dir)).code).toBe(1);
    fs.writeFileSync(reading, 'lector: agente\n');
    fs.writeFileSync(comp, 'cubierto: [\n');
    const res = await stamp(dir);
    expect(res.code).toBe(1);
    expect(res.out).toContain('completitud.yaml');
    expect(fs.readFileSync(reading, 'utf8')).toBe('lector: agente\n');
  });

  it('reports unusable records and gaps of any shape', async () => {
    const { dir, reading, comp } = guidePackage();
    fs.writeFileSync(reading, '- una lista\n');
    fs.writeFileSync(comp, 'cubierto: [\n');
    let found = await codes(dir);
    expect(found).toContain('reading-test-invalid');
    expect(found).toContain('completeness-invalid');

    fs.writeFileSync(comp, 'fecha: hoy\nfaltantes: []\n');
    expect(await codes(dir)).toContain('completeness-invalid');

    fs.writeFileSync(comp, 'covered: [todo]\nfaltantes:\n  - { ruta: /reportes }\n  - 3\n');
    found = await codes(dir);
    expect(found.filter((c) => c === 'completeness-gap')).toHaveLength(2);
    expect(found).not.toContain('completeness-invalid');

    fs.writeFileSync(comp, 'cubierto: [todo]\nfaltantes: falta la ruta de reportes\n');
    expect((await codes(dir)).filter((c) => c === 'completeness-gap')).toHaveLength(1);
  });
});

describe('captures/ of a visual guide', () => {
  const io = { log: () => {}, warn: () => {}, error: () => {} };
  const has = (dir: string, type: string) => fs.existsSync(path.join(dir, 'documents', type, 'captures'));
  const tmp = () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'handover-captures-'));
    temps.push(dir);
    return dir;
  };

  it('has none when the manual is created with it or listed, even excluded', async () => {
    const both = tmp();
    expect(await runCli(['init', '--docs', 'manual-usuario,guia-visual', '--dir', both], { io })).toBe(0);
    expect(has(both, 'guia-visual')).toBe(false);
    expect(has(both, 'manual-usuario')).toBe(true);

    const excluded = tmp();
    await runCli(['init', '--docs', 'manual-usuario', '--dir', excluded], { io });
    await runCli(['exclude', 'manual-usuario', '--dir', excluded], { io });
    fs.rmSync(path.join(excluded, 'documents', 'manual-usuario', 'captures'), { recursive: true });
    expect(await runCli(['new', 'guia-visual', '--dir', excluded], { io })).toBe(0);
    expect(has(excluded, 'guia-visual')).toBe(false);
  });

  it('owns them alone, and keeps them when the manual arrives later', async () => {
    const dir = tmp();
    await runCli(['init', '--docs', 'guia-visual', '--dir', dir], { io });
    expect(has(dir, 'guia-visual')).toBe(true);
    await runCli(['new', 'manual-usuario', '--dir', dir], { io });
    expect(has(dir, 'guia-visual')).toBe(true);
  });
});

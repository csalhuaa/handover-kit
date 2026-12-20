import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { runCli, type CliIo } from '../src/commands.js';
import {
  diagramMetaPath,
  diagramPngPath,
  diagramState,
  DiagramToolMissingError,
  ensureDiagrams,
  hashDiagramSource,
  type DiagramRenderers,
} from '../src/diagrams/index.js';
import { buildErSource, planErDiagrams } from '../src/diagrams/er.js';
import { findDrawioBinary } from '../src/diagrams/render.js';
import { prepareDocument, loadDocumentSource } from '../src/document.js';
import { loadPackage } from '../src/manifest.js';
import { schemaNotesSchema, type SchemaData } from '../src/schema.js';

const tempDirs: string[] = [];
function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'handover-diagrams-'));
  tempDirs.push(dir);
  return dir;
}
afterEach(() => {
  while (tempDirs.length > 0) fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
});

// 1x1 PNG
const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

function fakeRenderers(calls: string[], fail?: Error): DiagramRenderers {
  const write = async (_src: string, out: string) => {
    if (fail) throw fail;
    fs.writeFileSync(out, PNG_1X1);
  };
  return {
    mermaid: async (src, out) => {
      calls.push('mermaid');
      await write(src, out);
    },
    drawio: async (src, out) => {
      calls.push('drawio');
      await write(src, out);
    },
  };
}

describe('diagram cache', () => {
  it('hashes the source ignoring line endings and tracks fresh/stale/missing', async () => {
    const dir = makeTempDir();
    const src = path.join(dir, 'flow.mmd');
    fs.writeFileSync(src, 'flowchart LR\n  A-->B\n');
    const h = hashDiagramSource(src);
    fs.writeFileSync(src, 'flowchart LR\r\n  A-->B\r\n');
    expect(hashDiagramSource(src)).toBe(h);

    expect(diagramState(src)).toBe('missing');
    const calls: string[] = [];
    await ensureDiagrams([src], { locale: 'es', renderers: fakeRenderers(calls) });
    expect(diagramState(src)).toBe('fresh');
    expect(fs.existsSync(diagramPngPath(src))).toBe(true);
    expect(JSON.parse(fs.readFileSync(diagramMetaPath(src), 'utf8')).sourceSha256).toBe(h);

    fs.writeFileSync(src, 'flowchart LR\n  A-->C\n');
    expect(diagramState(src)).toBe('stale');
  });

  it('cache hit does not call the renderer; force and stale do', async () => {
    const dir = makeTempDir();
    const src = path.join(dir, 'arch.drawio');
    fs.writeFileSync(src, '<mxfile/>');
    const calls: string[] = [];
    const renderers = fakeRenderers(calls);

    const first = await ensureDiagrams([src], { locale: 'es', renderers });
    expect(first[0].status).toBe('rendered');
    expect(calls).toEqual(['drawio']);

    const second = await ensureDiagrams([src], { locale: 'es', renderers });
    expect(second[0].status).toBe('cached');
    expect(calls).toEqual(['drawio']);

    await ensureDiagrams([src], { locale: 'es', renderers, force: true });
    expect(calls).toEqual(['drawio', 'drawio']);

    fs.writeFileSync(src, '<mxfile><diagram/></mxfile>');
    const stale = await ensureDiagrams([src], { locale: 'es', renderers });
    expect(stale[0].status).toBe('rendered');
    expect(calls).toHaveLength(3);
  });

  it('reports a localized message when draw.io desktop is missing', async () => {
    const dir = makeTempDir();
    const src = path.join(dir, 'arch.drawio');
    fs.writeFileSync(src, '<mxfile/>');
    const renderers = fakeRenderers([], new DiagramToolMissingError('drawio', ''));
    const es = await ensureDiagrams([src], { locale: 'es', renderers });
    expect(es[0].status).toBe('failed');
    expect(es[0].message).toContain('draw.io desktop no está instalado');
    expect(es[0].message).toContain('arch.drawio.png');
    const en = await ensureDiagrams([src], { locale: 'en', renderers });
    expect(en[0].message).toContain('draw.io desktop is not installed');
  });

  it('keeps using a stale PNG (stale-used) when it cannot be re-rendered', async () => {
    const dir = makeTempDir();
    const src = path.join(dir, 'arch.drawio');
    fs.writeFileSync(src, '<mxfile/>');
    await ensureDiagrams([src], { locale: 'es', renderers: fakeRenderers([]) });
    fs.writeFileSync(src, '<mxfile><diagram/></mxfile>');
    const out = await ensureDiagrams([src], {
      locale: 'es',
      renderers: fakeRenderers([], new DiagramToolMissingError('drawio', '')),
    });
    expect(out[0].status).toBe('stale-used');
    expect(fs.existsSync(diagramPngPath(src))).toBe(true);
  });

  it('finds the draw.io binary on PATH and in known locations', () => {
    const found = findDrawioBinary(
      { PATH: '/x:/y' },
      'linux',
      (p) => p === path.join('/y', 'drawio'),
    );
    expect(found).toBe(path.join('/y', 'drawio'));
    expect(findDrawioBinary({ PATH: '' }, 'darwin', (p) => p.endsWith('draw.io.app/Contents/MacOS/draw.io'))).toContain(
      'draw.io.app',
    );
    expect(findDrawioBinary({ PATH: '' }, 'linux', () => false)).toBeNull();
  });
});

async function chromiumAvailable(): Promise<boolean> {
  try {
    const { chromium } = await import('playwright');
    return fs.existsSync(chromium.executablePath());
  } catch {
    return false;
  }
}

describe('mermaid rendering (real Chromium)', () => {
  it('renders a PNG with the bundled mermaid', async (ctx) => {
    if (!(await chromiumAvailable())) return ctx.skip();
    const dir = makeTempDir();
    const src = path.join(dir, 'flow.mmd');
    fs.writeFileSync(src, 'flowchart LR\n  A[Inicio] --> B{Listo?}\n  B -- Sí --> C[Fin]\n');
    const out = await ensureDiagrams([src], { locale: 'es', primaryColor: '#1F4E79' });
    expect(out[0].status, out[0].message).toBe('rendered');
    const png = fs.readFileSync(diagramPngPath(src));
    expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(png.length).toBeGreaterThan(2000);
    expect(diagramState(src)).toBe('fresh');
  }, 120_000);

  it('fails with the Mermaid error on invalid syntax', async (ctx) => {
    if (!(await chromiumAvailable())) return ctx.skip();
    const dir = makeTempDir();
    const src = path.join(dir, 'bad.mmd');
    fs.writeFileSync(src, 'flowchart LR\n  A --> \n  ???[[\n');
    const out = await ensureDiagrams([src], { locale: 'es' });
    expect(out[0].status).toBe('failed');
    expect(out[0].message).toContain('Mermaid');
  }, 120_000);
});

function schemaFixture(tables: number, grouped = false): { data: SchemaData; notes: ReturnType<typeof schemaNotesSchema.parse> } {
  const mk = (name: string, fk?: { table: string; nullable: boolean }) => ({
    schema: 'public',
    name,
    comment: null,
    columns: [
      { name: 'id', type: 'uuid', nullable: false, default: null, comment: null },
      { name: 'nombre', type: 'character varying(80)', nullable: false, default: null, comment: null },
      ...(fk ? [{ name: `${fk.table}_id`, type: 'uuid', nullable: fk.nullable, default: null, comment: null }] : []),
    ],
    constraints: [
      { name: `${name}_pk`, kind: 'primary' as const, definition: 'PRIMARY KEY (id)', columns: ['id'], references: null },
      ...(fk
        ? [
            {
              name: `${name}_fk`,
              kind: 'foreign' as const,
              definition: '',
              columns: [`${fk.table}_id`],
              references: { table: fk.table, columns: ['id'] },
            },
          ]
        : []),
    ],
    indexes: [],
    triggers: [],
  });
  const list = [mk('clientes'), mk('pedidos', { table: 'clientes', nullable: false }), mk('notas', { table: 'pedidos', nullable: true })];
  for (let i = list.length; i < tables; i++) list.push(mk(`t${i}`));
  const data: SchemaData = {
    extractor: 'schema',
    source: { engine: 'postgres', method: 'container', migrate: null, serverVersion: '16' },
    commit: 'abc1234',
    dirty: false,
    extractedAt: '2026-12-18T12:00:00.000Z',
    tables: list,
    functions: [],
  };
  const notes = schemaNotesSchema.parse(
    grouped
      ? { groups: [{ title: 'Ventas y más', tables: ['clientes', 'pedidos', 'notas'] }, { title: 'Resto', tables: ['t3', 't4'] }] }
      : {},
  );
  return { data, notes };
}

describe('ER diagram generation', () => {
  it('generates a Mermaid erDiagram with only PK/FK columns and relations', () => {
    const { data, notes } = schemaFixture(3);
    const plan = planErDiagrams(data, notes);
    expect(plan.diagrams).toHaveLength(1);
    expect(plan.diagrams[0].relPath).toBe('diagramas/er-completo.mmd');
    const src = plan.diagrams[0].source;
    expect(src.startsWith('erDiagram\n')).toBe(true);
    expect(src).toContain('uuid id PK');
    expect(src).toContain('uuid clientes_id FK');
    expect(src).not.toContain('nombre');
    expect(src).toContain('clientes ||--o{ pedidos : "clientes_id"');
    expect(src).toContain('pedidos |o--o{ notas : "pedidos_id"');
  });

  it('splits by notes groups when there are more than 25 tables, or reports it', () => {
    const grouped = schemaFixture(30, true);
    const plan = planErDiagrams(grouped.data, grouped.notes);
    expect(plan.diagrams.map((d) => d.relPath)).toEqual(['diagramas/er-ventas-y-mas.mmd', 'diagramas/er-resto.mmd']);
    expect(plan.diagrams[0].source).toContain('clientes ||--o{ pedidos');
    expect(plan.diagrams[1].source).not.toContain('clientes');

    const ungrouped = schemaFixture(30);
    const none = planErDiagrams(ungrouped.data, ungrouped.notes);
    expect(none.diagrams).toHaveLength(0);
    expect(none.tooLarge).toEqual({ tables: 30 });
    expect(buildErSource([], [])).toBe('erDiagram\n');
  });
});

const MANIFEST = `locale: es
brand:
  primaryColor: "#1F4E79"
  font: Calibri
delivery:
  codePrefix: TEST
  product:
    name: "Sistema Demo"
    version: "1.0"
  client:
    organization: "Cliente S.A."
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
      email: "soporte@example.com"
  dates:
    delivery: 2026-12-18
  technicalDeliverables:
    - name: "Código fuente"
      detail: "Rama main"
documents:
  - { type: manual-tecnico, version: "1.0", status: draft }
`;

function captureIo(): { io: CliIo; logs: string[]; warns: string[]; errors: string[] } {
  const logs: string[] = [];
  const warns: string[] = [];
  const errors: string[] = [];
  return { io: { log: (m) => logs.push(m), warn: (m) => warns.push(m), error: (m) => errors.push(m) }, logs, warns, errors };
}

function makePackage(markdown: string): { pkgDir: string; docDir: string } {
  const pkgDir = makeTempDir();
  const docDir = path.join(pkgDir, 'documents', 'manual-tecnico');
  fs.mkdirSync(path.join(docDir, 'diagramas'), { recursive: true });
  fs.writeFileSync(path.join(pkgDir, 'handover.yaml'), MANIFEST, 'utf8');
  fs.writeFileSync(path.join(docDir, 'manual.md'), markdown, 'utf8');
  return { pkgDir, docDir };
}

const DOC = `# Manual técnico

## 1. Arquitectura

Texto.

![Flujo de acceso](diagramas/flujo.mmd)
`;

describe('diagrams in build, check and the diagrams command', () => {
  it('build renders a stale diagram, embeds it, and uses the cache afterwards', async () => {
    const { pkgDir, docDir } = makePackage(DOC);
    fs.writeFileSync(path.join(docDir, 'diagramas', 'flujo.mmd'), 'flowchart LR\n  A-->B\n');
    const calls: string[] = [];
    const io = captureIo();
    const code = await runCli(['build', '--no-pdf', '--dir', pkgDir], { io: io.io, diagrams: fakeRenderers(calls) });
    expect(code, io.errors.join('\n')).toBe(0);
    expect(calls).toEqual(['mermaid']);
    const docx = fs.readdirSync(path.join(docDir, 'dist')).find((f) => f.endsWith('.docx'))!;
    expect(fs.statSync(path.join(docDir, 'dist', docx)).size).toBeGreaterThan(1000);

    const io2 = captureIo();
    expect(await runCli(['build', '--no-pdf', '--dir', pkgDir], { io: io2.io, diagrams: fakeRenderers(calls) })).toBe(0);
    expect(calls).toEqual(['mermaid']);
  });

  it('build fails with the install hint when draw.io is missing and there is no PNG; warns when a stale PNG exists', async () => {
    const md = DOC.replace('flujo.mmd', 'arq.drawio');
    const { pkgDir, docDir } = makePackage(md);
    const src = path.join(docDir, 'diagramas', 'arq.drawio');
    fs.writeFileSync(src, '<mxfile/>');
    const missing = fakeRenderers([], new DiagramToolMissingError('drawio', ''));
    const io = captureIo();
    expect(await runCli(['build', '--no-pdf', '--dir', pkgDir], { io: io.io, diagrams: missing })).toBe(1);
    expect(io.errors.join('\n')).toContain('draw.io desktop no está instalado');

    await ensureDiagrams([src], { locale: 'es', renderers: fakeRenderers([]) });
    fs.writeFileSync(src, '<mxfile><diagram/></mxfile>');
    const io2 = captureIo();
    expect(await runCli(['build', '--no-pdf', '--dir', pkgDir], { io: io2.io, diagrams: missing })).toBe(0);
    expect(io2.warns.join('\n')).toContain('puede estar desactualizada');
  });

  it('check reports diagram-stale (warning, error with --final) with the fix command', async () => {
    const { pkgDir, docDir } = makePackage(DOC);
    const src = path.join(docDir, 'diagramas', 'flujo.mmd');
    fs.writeFileSync(src, 'flowchart LR\n  A-->B\n');
    const issuesOf = async (final: boolean) => {
      const io = captureIo();
      await runCli(['check', ...(final ? ['--final'] : []), '--json', '--dir', pkgDir], { io: io.io });
      return (JSON.parse(io.logs.join('\n')) as Array<{ code: string; level: string; fix?: string }>).filter(
        (i) => i.code === 'diagram-stale',
      );
    };
    const missing = await issuesOf(false);
    expect(missing).toHaveLength(1);
    expect(missing[0].level).toBe('warning');
    expect(missing[0].fix).toBe('handover diagrams');
    expect((await issuesOf(true))[0].level).toBe('error');

    await ensureDiagrams([src], { locale: 'es', renderers: fakeRenderers([]) });
    expect(await issuesOf(true)).toHaveLength(0);

    fs.writeFileSync(src, 'flowchart LR\n  A-->C\n');
    expect(await issuesOf(true)).toHaveLength(1);
  });

  it('a changed diagram makes the built document stale (build inputs hashing)', async () => {
    const { pkgDir, docDir } = makePackage(DOC);
    const src = path.join(docDir, 'diagramas', 'flujo.mmd');
    fs.writeFileSync(src, 'flowchart LR\n  A-->B\n');
    const deps = { diagrams: fakeRenderers([]) };
    await runCli(['build', '--no-pdf', '--dir', pkgDir], { io: captureIo().io, ...deps });
    const inputs = JSON.parse(
      fs.readFileSync(
        path.join(docDir, 'dist', '.build', fs.readdirSync(path.join(docDir, 'dist', '.build'))[0]),
        'utf8',
      ),
    ).inputs as Record<string, string>;
    expect(Object.keys(inputs)).toEqual(
      expect.arrayContaining([
        'documents/manual-tecnico/diagramas/flujo.mmd',
        'documents/manual-tecnico/diagramas/flujo.mmd.png',
        'documents/manual-tecnico/diagramas/flujo.mmd.png.json',
      ]),
    );
  });

  it('handover diagrams renders only stale ones; --force renders all', async () => {
    const { pkgDir, docDir } = makePackage(DOC);
    fs.writeFileSync(path.join(docDir, 'diagramas', 'flujo.mmd'), 'flowchart LR\n  A-->B\n');
    fs.writeFileSync(path.join(docDir, 'diagramas', 'otro.mmd'), 'flowchart LR\n  X-->Y\n');
    const calls: string[] = [];
    const io = captureIo();
    expect(await runCli(['diagrams', '--dir', pkgDir], { io: io.io, diagrams: fakeRenderers(calls) })).toBe(0);
    expect(calls).toHaveLength(2);
    expect(io.logs.join('\n')).toContain('2 generado(s), 0 vigente(s)');
    const io2 = captureIo();
    await runCli(['diagrams', '--dir', pkgDir], { io: io2.io, diagrams: fakeRenderers(calls) });
    expect(calls).toHaveLength(2);
    expect(io2.logs.join('\n')).toContain('0 generado(s), 2 vigente(s)');
    await runCli(['diagrams', '--force', '--dir', pkgDir], { io: captureIo().io, diagrams: fakeRenderers(calls) });
    expect(calls).toHaveLength(4);
  });

  it('[[ESQUEMA diagrama]] expands to a figure and writes the generated .mmd', async () => {
    const { pkgDir, docDir } = makePackage('# Diccionario\n\n## 1. Modelo\n\n[[ESQUEMA diagrama]]\n');
    const { data } = schemaFixture(3);
    fs.mkdirSync(path.join(pkgDir, 'data'), { recursive: true });
    fs.writeFileSync(path.join(pkgDir, 'data', 'schema.json'), JSON.stringify(data), 'utf8');
    const pkg = loadPackage(pkgDir);
    const doc = pkg.documents[0];
    const source = loadDocumentSource(doc.dir, doc.relDir)!;
    const prepared = prepareDocument(pkg, doc, source, { findings: [], results: [] });
    expect(prepared.blockIssues).toHaveLength(0);
    const fig = prepared.parsed.blocks.find((b) => b.type === 'figure');
    expect(fig && fig.type === 'figure' && fig.path).toBe('diagramas/er-completo.mmd');
    expect(fs.readFileSync(path.join(docDir, 'diagramas', 'er-completo.mmd'), 'utf8')).toContain('erDiagram');
  });
});

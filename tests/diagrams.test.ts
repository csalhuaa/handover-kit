import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PNG } from 'pngjs';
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
import { checkXmlWellFormed } from '../src/diagrams/validate.js';
import { attrType, buildErSource, planErDiagrams } from '../src/diagrams/er.js';
import { allowIdentifierBreaks } from '../src/manual/render-docx.js';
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
    flow: async (src, out) => {
      calls.push('flow');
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

  it('splits by notes groups when there are more than 25 tables; groups without relations are not drawn', () => {
    const grouped = schemaFixture(30, true);
    const plan = planErDiagrams(grouped.data, grouped.notes);
    expect(plan.autoGrouped).toBeUndefined();
    // "Resto" (t3, t4) has no relations inside: nothing to draw.
    expect(plan.diagrams.map((d) => d.relPath)).toEqual(['diagramas/er-ventas-y-mas.mmd']);
    expect(plan.diagrams[0].source).toContain('clientes ||--o{ pedidos');
    expect(buildErSource([], [])).toBe('erDiagram\n');
  });

  it('auto-groups by foreign-key components when there are more than 25 tables and no groups', () => {
    const ungrouped = schemaFixture(30);
    const plan = planErDiagrams(ungrouped.data, ungrouped.notes);
    expect(plan.autoGrouped).toEqual({ tables: 30, groups: 1 });
    expect(plan.diagrams).toHaveLength(1);
    expect(plan.diagrams[0].source).toContain('pedidos |o--o{ notas');
    expect(plan.diagrams[0].source).not.toContain('t7');
    // 27 relation-less tables are listed, not drawn.
    expect(plan.unrelated).toHaveLength(27);
    expect(plan.unrelated).toContain('t29');
  });

  it('splits a connected component larger than 12 tables and keeps every figure small', () => {
    const { data, notes } = schemaFixture(3);
    const base = data.tables[0];
    // A chain of 40 tables, each pointing to the previous one.
    const chain = Array.from({ length: 40 }, (_, i) => ({
      ...base,
      name: `c${i}`,
      columns: [
        { name: 'id', type: 'uuid', nullable: false, default: null, comment: null },
        { name: 'prev_id', type: 'uuid', nullable: false, default: null, comment: null },
      ],
      constraints: [
        { name: `c${i}_pk`, kind: 'primary' as const, definition: '', columns: ['id'], references: null },
        ...(i > 0
          ? [{ name: `c${i}_fk`, kind: 'foreign' as const, definition: '', columns: ['prev_id'], references: { table: `c${i - 1}`, columns: ['id'] } }]
          : []),
      ],
    }));
    const plan = planErDiagrams({ ...data, tables: chain }, notes);
    expect(plan.autoGrouped?.tables).toBe(40);
    expect(plan.diagrams).toHaveLength(4);
    for (const d of plan.diagrams) {
      const entities = d.source.split('\n').filter((l) => /^ {2}\w+ \{$/.test(l));
      expect(entities.length).toBeLessThanOrEqual(12);
    }
    expect(new Set(plan.diagrams.map((d) => d.relPath)).size).toBe(4);
  });

  it('maps Postgres types to compact Mermaid names without spaces', () => {
    expect(attrType('character varying(80)')).toBe('varchar(80)');
    expect(attrType('character varying')).toBe('varchar');
    expect(attrType('timestamp with time zone')).toBe('timestamptz');
    expect(attrType('timestamp(3) with time zone')).toBe('timestamptz');
    expect(attrType('timestamp without time zone')).toBe('timestamp');
    expect(attrType('numeric(10,2)')).toBe('numeric(10,2)');
    expect(attrType('double precision')).toBe('float8');
    expect(attrType('integer')).toBe('int');
    expect(attrType('boolean')).toBe('bool');
    expect(attrType('text[]')).toBe('text[]');
    expect(attrType('uuid')).toBe('uuid');
    expect(attrType('jsonb')).toBe('jsonb');
    for (const t of ['bit varying(3)', 'USER-DEFINED', 'time with time zone', 'ARRAY']) expect(attrType(t)).not.toMatch(/\s/);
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

  it('reports orphaned er-*.mmd after regeneration and deletes them only with --prune', async () => {
    const { pkgDir, docDir } = makePackage('# Diccionario\n\n## 1. Modelo\n\n[[ESQUEMA diagrama]]\n');
    const { data } = schemaFixture(3);
    fs.mkdirSync(path.join(pkgDir, 'data'), { recursive: true });
    fs.writeFileSync(path.join(pkgDir, 'data', 'schema.json'), JSON.stringify(data), 'utf8');
    const old = path.join(docDir, 'diagramas', 'er-viejo.mmd');
    fs.writeFileSync(old, 'erDiagram\n', 'utf8');
    fs.writeFileSync(`${old}.png`, 'x', 'utf8');
    fs.writeFileSync(`${old}.png.json`, '{}', 'utf8');

    const io = captureIo();
    expect(await runCli(['diagrams', '--dir', pkgDir], { io: io.io, diagrams: fakeRenderers([]) })).toBe(0);
    expect(io.warns.join('\n')).toContain('er-viejo.mmd');
    expect(io.logs.join('\n')).not.toContain('er-viejo');
    expect(fs.existsSync(old)).toBe(true);

    const io2 = captureIo();
    await runCli(['diagrams', '--prune', '--dir', pkgDir], { io: io2.io, diagrams: fakeRenderers([]) });
    expect(fs.existsSync(old)).toBe(false);
    expect(fs.existsSync(`${old}.png`)).toBe(false);
    expect(fs.existsSync(`${old}.png.json`)).toBe(false);
    expect(fs.existsSync(path.join(docDir, 'diagramas', 'er-completo.mmd'))).toBe(true);
  });

  it('[[ESQUEMA]] adds a one-off notice when the schema came from PGlite', () => {
    const { pkgDir } = makePackage('# Diccionario\n\n## 1. A\n\n[[ESQUEMA resumen]]\n\n## 2. B\n\n[[ESQUEMA tablas]]\n');
    const { data } = schemaFixture(3);
    data.source.method = 'pglite';
    data.source.serverVersion = '17.5';
    fs.mkdirSync(path.join(pkgDir, 'data'), { recursive: true });
    fs.writeFileSync(path.join(pkgDir, 'data', 'schema.json'), JSON.stringify(data), 'utf8');
    const pkg = loadPackage(pkgDir);
    const doc = pkg.documents[0];
    const source = loadDocumentSource(doc.dir, doc.relDir)!;
    const prepared = prepareDocument(pkg, doc, source, { findings: [], results: [] });
    const notices = (prepared.parsed.notices ?? []).filter((n) => n.code === 'schema-pglite');
    expect(notices).toHaveLength(1);
    expect(notices[0].message).toContain('PGlite');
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
    // prepareDocument is pure: the source is returned in memory, not written.
    expect(fs.existsSync(path.join(docDir, 'diagramas', 'er-completo.mmd'))).toBe(false);
    expect(prepared.generatedDiagrams['diagramas/er-completo.mmd']).toContain('erDiagram');
    expect(prepared.parsed.counts.figures).toBe(1);
  });

  it('check and lint never write the generated ER source; build and diagrams do; check compares in memory', async () => {
    const { pkgDir, docDir } = makePackage('# Diccionario\n\n## 1. Modelo\n\n[[ESQUEMA diagrama]]\n');
    const { data } = schemaFixture(3);
    fs.mkdirSync(path.join(pkgDir, 'data'), { recursive: true });
    fs.writeFileSync(path.join(pkgDir, 'data', 'schema.json'), JSON.stringify(data), 'utf8');
    const mmd = path.join(docDir, 'diagramas', 'er-completo.mmd');
    const issues = async () => {
      const io = captureIo();
      await runCli(['check', '--json', '--dir', pkgDir], { io: io.io });
      return (JSON.parse(io.logs.join('\n')) as Array<{ code: string }>).filter((i) => i.code === 'diagram-stale');
    };
    expect(await issues()).toHaveLength(1);
    await runCli(['lint', '--dir', pkgDir], { io: captureIo().io });
    expect(fs.existsSync(mmd)).toBe(false);

    const io = captureIo();
    expect(await runCli(['diagrams', '--dir', pkgDir], { io: io.io, diagrams: fakeRenderers([]) }), io.errors.join('\n')).toBe(0);
    expect(fs.readFileSync(mmd, 'utf8')).toContain('erDiagram');
    expect(await issues()).toHaveLength(0);

    // Schema change: the in-memory source differs from the rendered one -> stale, still nothing written.
    const changed = schemaFixture(3).data;
    changed.tables[0].columns[0].type = 'bigint';
    fs.writeFileSync(path.join(pkgDir, 'data', 'schema.json'), JSON.stringify(changed), 'utf8');
    const before = fs.readFileSync(mmd, 'utf8');
    expect(await issues()).toHaveLength(1);
    expect(fs.readFileSync(mmd, 'utf8')).toBe(before);
  });

  it('build writes the generated ER diagram and counts it as a figure', async () => {
    const { pkgDir, docDir } = makePackage('# Diccionario\n\n## 1. Modelo\n\n[[ESQUEMA diagrama]]\n');
    const { data } = schemaFixture(3);
    fs.mkdirSync(path.join(pkgDir, 'data'), { recursive: true });
    fs.writeFileSync(path.join(pkgDir, 'data', 'schema.json'), JSON.stringify(data), 'utf8');
    const io = captureIo();
    expect(await runCli(['build', '--no-pdf', '--dir', pkgDir], { io: io.io, diagrams: fakeRenderers([]) }), io.errors.join('\n')).toBe(0);
    expect(fs.readFileSync(path.join(docDir, 'diagramas', 'er-completo.mmd'), 'utf8')).toContain('erDiagram');
    expect(io.logs.join('\n')).toMatch(/1 figuras?/);
  });

  it('warns er-auto-grouped (lint and check) when >25 tables have no groups, and lists unrelated tables', async () => {
    const { pkgDir } = makePackage('# Diccionario\n\n## 1. Modelo\n\n[[ESQUEMA diagrama]]\n');
    const { data } = schemaFixture(30);
    fs.mkdirSync(path.join(pkgDir, 'data'), { recursive: true });
    fs.writeFileSync(path.join(pkgDir, 'data', 'schema.json'), JSON.stringify(data), 'utf8');
    const io = captureIo();
    await runCli(['check', '--json', '--dir', pkgDir], { io: io.io });
    const found = (JSON.parse(io.logs.join('\n')) as Array<{ code: string; level: string; message: string }>).filter(
      (i) => i.code === 'er-auto-grouped',
    );
    expect(found).toHaveLength(1);
    expect(found[0].level).toBe('warning');
    expect(found[0].message).toContain('docs/handover/notes/schema.yaml');
    const pkg = loadPackage(pkgDir);
    const prepared = prepareDocument(pkg, pkg.documents[0], loadDocumentSource(pkg.documents[0].dir, pkg.documents[0].relDir)!, { findings: [], results: [] });
    expect(JSON.stringify(prepared.parsed.blocks)).toContain('Tablas sin relaciones');
  });

  it('lint does not report image-missing-recipe for diagram sources when captures/ exists', async () => {
    const { pkgDir, docDir } = makePackage(DOC);
    fs.writeFileSync(path.join(docDir, 'diagramas', 'flujo.mmd'), 'flowchart LR\n  A-->B\n');
    fs.mkdirSync(path.join(docDir, 'captures'), { recursive: true });
    fs.writeFileSync(path.join(docDir, 'captures', 'static.txt'), '', 'utf8');
    const io = captureIo();
    await runCli(['lint', '--dir', pkgDir], { io: io.io });
    expect([...io.logs, ...io.warns, ...io.errors].join('\n')).not.toContain('image-missing-recipe');
  });

  it('allows line breaks inside long identifiers only (zero-width space), leaving emails and short words alone', () => {
    expect(allowIdentifierBreaks('documentos_transiciones')).toBe('documentos_\u200Btransiciones');
    expect(allowIdentifierBreaks('public.audit_log_entries')).toBe('public.\u200Baudit_\u200Blog_\u200Bentries');
    expect(allowIdentifierBreaks('androidx.compose.ui:ui-tooling-preview')).toBe('androidx.\u200Bcompose.\u200Bui:\u200Bui-tooling-preview');
    expect(allowIdentifierBreaks('Apache-2.0 AGPL-3.0-only')).toBe('Apache-2.0 AGPL-3.0-only');
    expect(allowIdentifierBreaks('soporte@example.invalid')).toBe('soporte@example.invalid');
    expect(allowIdentifierBreaks('user_id texto normal')).toBe('user_id texto normal');
    expect(allowIdentifierBreaks('documentos_transiciones').replace(/\u200B/g, '')).toBe('documentos_transiciones');
    // Paths and routes break after / ? &.
    expect(allowIdentifierBreaks('app/src/main/java/')).toBe('app/\u200Bsrc/\u200Bmain/\u200Bjava/');
    expect(allowIdentifierBreaks('mapa?focusId=1&origin=x')).toBe('mapa?\u200BfocusId=1&\u200Borigin=x');
    // URLs and dates are copied from the document: no hidden characters in them.
    expect(allowIdentifierBreaks('https://res.example.com/a')).toBe('https://res.example.com/a');
    expect(allowIdentifierBreaks('18/12/2026')).toBe('18/12/2026');
  });
});

function pngOf(width: number, height: number, paint?: (x: number, y: number) => boolean): Buffer {
  const png = new PNG({ width, height });
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const ink = paint?.(x, y) ?? false;
      png.data[i] = png.data[i + 1] = png.data[i + 2] = ink ? 20 : 255;
      png.data[i + 3] = 255;
    }
  }
  return PNG.sync.write(png);
}

function rendererWriting(buf: Buffer, calls: string[] = []): DiagramRenderers {
  return {
    mermaid: async (_s, out) => {
      calls.push('mermaid');
      fs.writeFileSync(out, buf);
    },
    drawio: async (_s, out) => {
      calls.push('drawio');
      fs.writeFileSync(out, buf);
    },
  };
}

describe('handover diagrams <tipo>', () => {
  it('renders only the diagrams of that document type', async () => {
    const { pkgDir, docDir } = makePackage(DOC);
    fs.writeFileSync(path.join(pkgDir, 'handover.yaml'), `${MANIFEST}  - { type: manual-despliegue, version: "1.0", status: draft }\n`, 'utf8');
    const otherDir = path.join(pkgDir, 'documents', 'manual-despliegue');
    fs.mkdirSync(path.join(otherDir, 'diagramas'), { recursive: true });
    fs.writeFileSync(path.join(otherDir, 'manual.md'), '# Despliegue\n\n## 1. A\n\n![x](diagramas/otro.mmd)\n', 'utf8');
    fs.writeFileSync(path.join(otherDir, 'diagramas', 'otro.mmd'), 'flowchart LR\n  X-->Y\n');
    fs.writeFileSync(path.join(docDir, 'diagramas', 'flujo.mmd'), 'flowchart LR\n  A-->B\n');

    const io = captureIo();
    expect(await runCli(['diagrams', 'manual-despliegue', '--dir', pkgDir], { io: io.io, diagrams: fakeRenderers([]) })).toBe(0);
    expect(io.logs.join('\n')).toContain('1 generado(s)');
    expect(fs.existsSync(path.join(otherDir, 'diagramas', 'otro.mmd.png'))).toBe(true);
    expect(fs.existsSync(path.join(docDir, 'diagramas', 'flujo.mmd.png'))).toBe(false);
  });

  it('rejects a type that is not in the manifest', async () => {
    const { pkgDir } = makePackage(DOC);
    const io = captureIo();
    expect(await runCli(['diagrams', 'inexistente', '--dir', pkgDir], { io: io.io, diagrams: fakeRenderers([]) })).toBe(1);
    expect(io.errors.join('\n')).toContain('inexistente');
  });
});

describe('diagram validation before and after rendering', () => {
  it('rejects a .drawio with an unescaped <br> in value, with line and column, and keeps the existing PNG', async () => {
    const dir = makeTempDir();
    const src = path.join(dir, 'arq.drawio');
    fs.writeFileSync(src, '<mxfile/>');
    const good = rendererWriting(pngOf(80, 60, (x, y) => x % 7 === 0 || y % 5 === 0));
    expect((await ensureDiagrams([src], { locale: 'es', renderers: good }))[0].status).toBe('rendered');
    const before = fs.readFileSync(diagramPngPath(src));

    fs.writeFileSync(src, '<mxfile>\n  <diagram>\n    <mxCell value="Linea 1<br>Linea 2" id="2"/>\n  </diagram>\n</mxfile>\n');
    const calls: string[] = [];
    const out = await ensureDiagrams([src], { locale: 'es', renderers: rendererWriting(pngOf(80, 60), calls) });
    expect(out[0].status).toBe('stale-used');
    expect(out[0].message).toContain('línea 3, columna');
    expect(out[0].message).toContain('value');
    expect(calls).toEqual([]);
    expect(fs.readFileSync(diagramPngPath(src)).equals(before)).toBe(true);

    const en = await ensureDiagrams([src], { locale: 'en', renderers: good });
    expect(en[0].message).toContain('line 3, column');
  });

  it('reports the problem through the CLI (exit code 1)', async () => {
    const { pkgDir, docDir } = makePackage(DOC.replace('flujo.mmd', 'arq.drawio'));
    fs.writeFileSync(path.join(docDir, 'diagramas', 'arq.drawio'), '<mxfile><a value="x<br>y"/></mxfile>');
    const io = captureIo();
    expect(await runCli(['diagrams', '--dir', pkgDir], { io: io.io, diagrams: fakeRenderers([]) })).toBe(1);
    expect(io.errors.join('\n')).toContain('arq.drawio');
    expect(io.logs.join('\n')).toContain('1 con problemas');
    expect(fs.existsSync(path.join(docDir, 'diagramas', 'arq.drawio.png'))).toBe(false);
  });

  it('accepts well-formed XML with entities and CDATA', async () => {
    const dir = makeTempDir();
    const src = path.join(dir, 'ok.drawio');
    fs.writeFileSync(src, '<?xml version="1.0"?><mxfile host="x"><diagram name="a &amp; b">Zm9v<![CDATA[<raw>]]></diagram><!-- c --><x v="1&lt;br&gt;2" /></mxfile>'.replace('</mxfile>', '</mxfile>'));
    expect(checkXmlWellFormed(fs.readFileSync(src, 'utf8'))).toBeNull();
    expect(checkXmlWellFormed('<a><b></a>')?.message).toContain('</b>');
    expect(checkXmlWellFormed('<a x=1/>')?.message).toContain('comillas');
    expect(checkXmlWellFormed('<a>&nbsp;</a>')?.message).toContain('entidad');
    expect(checkXmlWellFormed('<a/><b/>')?.message).toContain('raíz');
  });

  it('flags an essentially blank output PNG as a problem and does not overwrite the previous image', async () => {
    const dir = makeTempDir();
    const src = path.join(dir, 'flow.mmd');
    fs.writeFileSync(src, 'flowchart LR\n  A-->B\n');
    const good = pngOf(120, 80, (x, y) => (x + y) % 3 === 0);
    await ensureDiagrams([src], { locale: 'es', renderers: rendererWriting(good) });
    const before = fs.readFileSync(diagramPngPath(src));

    fs.writeFileSync(src, 'flowchart LR\n  A-->C\n');
    const out = await ensureDiagrams([src], { locale: 'es', renderers: rendererWriting(pngOf(120, 80)) });
    expect(out[0].status).toBe('stale-used');
    expect(out[0].message).toContain('en blanco');
    expect(fs.readFileSync(diagramPngPath(src)).equals(before)).toBe(true);
    expect(diagramState(src)).toBe('stale');

    const fresh = path.join(dir, 'new.mmd');
    fs.writeFileSync(fresh, 'flowchart LR\n  N-->M\n');
    const failed = await ensureDiagrams([fresh], { locale: 'en', renderers: rendererWriting(pngOf(120, 80)) });
    expect(failed[0].status).toBe('failed');
    expect(failed[0].message).toContain('blank');
    expect(fs.existsSync(diagramPngPath(fresh))).toBe(false);
  });
});

import {
  hasMultipleSchemas,
  qualifiedTableName,
  resolveSchemaTable,
  type SchemaData,
  type SchemaNotes,
  type SchemaTable,
} from '../schema.js';
import { DIAGRAM_DIRNAME } from './paths.js';

/** More tables than this in one diagram is unreadable: split by group, or ask the writer to define groups. */
export const ER_MAX_TABLES = 25;

export interface ErDiagram {
  /** Path relative to the document directory, e.g. `diagramas/er-completo.mmd`. */
  relPath: string;
  /** Group title, or null for the single whole-schema diagram. */
  title: string | null;
  source: string;
}

export interface ErResult {
  diagrams: ErDiagram[];
  /** Set when there are too many tables and no groups to split them; no diagram is generated. */
  tooLarge?: { tables: number };
}

function slug(text: string): string {
  const s = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return s || 'grupo';
}

function entityName(table: SchemaTable, multiSchema: boolean): string {
  const raw = multiSchema ? `${table.schema}_${table.name}` : table.name;
  const clean = raw.replace(/[^A-Za-z0-9_]/g, '_');
  return /^[0-9]/.test(clean) ? `t_${clean}` : clean;
}

function attrType(type: string): string {
  const base = type.replace(/\(.*$/, '').trim().split(/\s+/)[0] ?? 'text';
  const clean = base.replace(/[^A-Za-z0-9_]/g, '');
  return clean || 'text';
}

function keyColumns(table: SchemaTable): Map<string, Set<'PK' | 'FK'>> {
  const keys = new Map<string, Set<'PK' | 'FK'>>();
  const add = (col: string, k: 'PK' | 'FK') => {
    const set = keys.get(col) ?? new Set();
    set.add(k);
    keys.set(col, set);
  };
  for (const c of table.constraints) {
    if (c.kind === 'primary') c.columns.forEach((col) => add(col, 'PK'));
    if (c.kind === 'foreign') c.columns.forEach((col) => add(col, 'FK'));
  }
  return keys;
}

/** Builds the Mermaid `erDiagram` for a set of tables: only PK/FK columns, relations among them. */
export function buildErSource(tables: SchemaTable[], all: SchemaTable[]): string {
  const multi = hasMultipleSchemas({ tables: all });
  const inSet = new Set(tables.map(qualifiedTableName));
  const lines: string[] = ['erDiagram'];
  const sorted = [...tables].sort((a, b) => qualifiedTableName(a).localeCompare(qualifiedTableName(b)));
  for (const t of sorted) {
    const keys = keyColumns(t);
    const name = entityName(t, multi);
    const attrs = t.columns.filter((c) => keys.has(c.name));
    if (attrs.length === 0) {
      lines.push(`  ${name} {`, '  }');
      continue;
    }
    lines.push(`  ${name} {`);
    for (const c of attrs) {
      const k = [...(keys.get(c.name) ?? [])].sort().join(', ');
      lines.push(`    ${attrType(c.type)} ${c.name.replace(/[^A-Za-z0-9_]/g, '_')} ${k}`);
    }
    lines.push('  }');
  }
  for (const child of sorted) {
    for (const k of child.constraints) {
      if (k.kind !== 'foreign' || !k.references) continue;
      const parent = resolveSchemaTable(all, k.references.table).table;
      if (!parent || !inSet.has(qualifiedTableName(parent))) continue;
      const nullable = k.columns.some((col) => child.columns.find((c) => c.name === col)?.nullable);
      const left = nullable ? '|o' : '||';
      const label = k.columns.join(', ').replace(/"/g, "'");
      lines.push(
        `  ${entityName(parent, multi)} ${left}--o{ ${entityName(child, multi)} : "${label}"`,
      );
    }
  }
  return `${lines.join('\n')}\n`;
}

/** Plans the ER diagrams for the data dictionary: one, or one per notes group when large. */
export function planErDiagrams(data: SchemaData, notes: SchemaNotes): ErResult {
  if (data.tables.length === 0) return { diagrams: [] };
  const rel = (name: string) => `${DIAGRAM_DIRNAME}/er-${name}.mmd`;
  if (data.tables.length <= ER_MAX_TABLES) {
    return {
      diagrams: [{ relPath: rel('completo'), title: null, source: buildErSource(data.tables, data.tables) }],
    };
  }
  const diagrams: ErDiagram[] = [];
  const used = new Set<string>();
  const taken = new Set<string>();
  for (const g of notes.groups) {
    const tables: SchemaTable[] = [];
    for (const ref of g.tables) {
      const t = resolveSchemaTable(data.tables, ref).table;
      if (t && !tables.includes(t)) tables.push(t);
    }
    if (tables.length === 0) continue;
    tables.forEach((t) => taken.add(qualifiedTableName(t)));
    let name = slug(g.title);
    while (used.has(name)) name += '-2';
    used.add(name);
    diagrams.push({ relPath: rel(name), title: g.title, source: buildErSource(tables, data.tables) });
  }
  if (diagrams.length === 0) return { diagrams: [], tooLarge: { tables: data.tables.length } };
  return { diagrams };
}

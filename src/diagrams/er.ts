import {
  hasMultipleSchemas,
  qualifiedTableName,
  resolveSchemaTable,
  type SchemaData,
  type SchemaNotes,
  type SchemaTable,
} from '../schema.js';
import { DIAGRAM_DIRNAME } from './paths.js';

/** More tables than this in one diagram is unreadable: split by group or by foreign-key component. */
export const ER_MAX_TABLES = 25;

/** Small foreign-key components are packed together into one diagram of at most this many tables. */
const ER_PACK_TABLES = 12;
/** Auto-grouping splits a foreign-key component above this size: bigger diagrams get unreadable at page width. */
const ER_SPLIT_TABLES = 12;

export interface ErDiagram {
  /** Path relative to the document directory, e.g. `diagramas/er-completo.mmd`. */
  relPath: string;
  /** Group title, or null for the single whole-schema diagram. */
  title: string | null;
  source: string;
  /** Tables of the group without a relation inside it: not drawn, listed under the figure. */
  unrelated: string[];
}

export interface ErResult {
  diagrams: ErDiagram[];
  /** Set when the groups were derived from the foreign keys because the notes define none. */
  autoGrouped?: { tables: number; groups: number };
  /** Auto-grouping only: tables without any relation, listed in text instead of drawn. */
  unrelated?: string[];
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

const TYPE_ALIASES: Record<string, string> = {
  'character varying': 'varchar',
  varchar: 'varchar',
  character: 'char',
  char: 'char',
  bpchar: 'char',
  'timestamp with time zone': 'timestamptz',
  timestamptz: 'timestamptz',
  'timestamp without time zone': 'timestamp',
  'time with time zone': 'timetz',
  'time without time zone': 'time',
  'double precision': 'float8',
  real: 'float4',
  integer: 'int',
  int4: 'int',
  smallint: 'smallint',
  int2: 'smallint',
  int8: 'bigint',
  boolean: 'bool',
  decimal: 'numeric',
  array: 'array',
  'user-defined': 'enum',
};

/**
 * Compact attribute type for Mermaid, which does not accept spaces in types:
 * `character varying(80)` -> `varchar(80)`, `timestamp with time zone` -> `timestamptz`.
 */
export function attrType(type: string): string {
  let rest = type.trim().toLowerCase();
  let arrays = '';
  const arr = /((?:\[\d*\])+)$/.exec(rest);
  if (arr) {
    arrays = '[]'.repeat(arr[1].split('[').length - 1);
    rest = rest.slice(0, arr.index).trim();
  }
  // "timestamp(3) with time zone": the modifier can sit before the trailing words.
  const m = /^([^(]*)\(([^)]*)\)(.*)$/.exec(rest);
  const head = (m ? m[1] : rest).trim();
  const args = (m?.[2] ?? '').replace(/\s+/g, '');
  const tail = (m?.[3] ?? '').trim();
  const full = tail ? `${head} ${tail}` : head;
  const alias = TYPE_ALIASES[full] ?? TYPE_ALIASES[head];
  const root = (alias ?? full).replace(/\s+/g, '_').replace(/[^a-z0-9_]/g, '') || 'text';
  const keepArgs = /^(varchar|char|numeric)$/.test(root) && /^\d+(,\d+)?$/.test(args);
  return `${root}${keepArgs ? `(${args})` : ''}${arrays}`;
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

/** Foreign keys between tables of `tables`, as [child, parent] pairs (self references excluded). */
function relationsAmong(tables: SchemaTable[], all: SchemaTable[]): Array<[SchemaTable, SchemaTable]> {
  const inSet = new Set(tables.map(qualifiedTableName));
  const out: Array<[SchemaTable, SchemaTable]> = [];
  for (const child of tables) {
    for (const k of child.constraints) {
      if (k.kind !== 'foreign' || !k.references) continue;
      const parent = resolveSchemaTable(all, k.references.table).table;
      if (!parent || !inSet.has(qualifiedTableName(parent))) continue;
      if (qualifiedTableName(parent) === qualifiedTableName(child)) continue;
      out.push([child, parent]);
    }
  }
  return out;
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

/**
 * One diagram for a set of tables. Tables without a relation inside the set are not drawn (they would
 * only widen the figure); they are returned in `unrelated`. Null when nothing is related.
 */
function diagramFor(
  relPath: string,
  title: string | null,
  tables: SchemaTable[],
  all: SchemaTable[],
): ErDiagram | { unrelated: string[] } {
  const related = new Set<string>();
  for (const [child, parent] of relationsAmong(tables, all)) {
    related.add(qualifiedTableName(child));
    related.add(qualifiedTableName(parent));
  }
  const drawn = tables.filter((t) => related.has(qualifiedTableName(t)));
  const unrelated = tables
    .filter((t) => !related.has(qualifiedTableName(t)))
    .map((t) => displayName(t, all))
    .sort();
  if (drawn.length === 0) return { unrelated };
  return { relPath, title, source: buildErSource(drawn, all), unrelated };
}

function displayName(t: SchemaTable, all: SchemaTable[]): string {
  return hasMultipleSchemas({ tables: all }) ? qualifiedTableName(t) : t.name;
}

interface Component {
  tables: SchemaTable[];
  hub: SchemaTable;
}

/** Foreign-key connected components of size >= 2, plus the tables without any relation. */
function connectedComponents(all: SchemaTable[]): { components: Component[]; isolated: SchemaTable[] } {
  const byName = new Map(all.map((t) => [qualifiedTableName(t), t]));
  const adj = new Map<string, Set<string>>(all.map((t) => [qualifiedTableName(t), new Set<string>()]));
  for (const [child, parent] of relationsAmong(all, all)) {
    adj.get(qualifiedTableName(child))!.add(qualifiedTableName(parent));
    adj.get(qualifiedTableName(parent))!.add(qualifiedTableName(child));
  }
  const seen = new Set<string>();
  const components: Component[] = [];
  const isolated: SchemaTable[] = [];
  const names = [...byName.keys()].sort();
  for (const start of names) {
    if (seen.has(start)) continue;
    // Breadth-first from the best connected table keeps neighbours together when a component is split.
    const members: string[] = [];
    const queue = [start];
    seen.add(start);
    while (queue.length > 0) {
      const cur = queue.shift()!;
      members.push(cur);
      for (const n of [...adj.get(cur)!].sort()) {
        if (!seen.has(n)) {
          seen.add(n);
          queue.push(n);
        }
      }
    }
    if (members.length === 1) {
      isolated.push(byName.get(members[0])!);
      continue;
    }
    const hubName = [...members].sort(
      (a, b) => adj.get(b)!.size - adj.get(a)!.size || a.localeCompare(b),
    )[0];
    // Re-order breadth-first from the hub.
    const ordered: string[] = [];
    const visited = new Set([hubName]);
    const q = [hubName];
    while (q.length > 0) {
      const cur = q.shift()!;
      ordered.push(cur);
      for (const n of [...adj.get(cur)!].sort()) {
        if (!visited.has(n)) {
          visited.add(n);
          q.push(n);
        }
      }
    }
    components.push({ tables: ordered.map((n) => byName.get(n)!), hub: byName.get(hubName)! });
  }
  components.sort((a, b) => b.tables.length - a.tables.length || qualifiedTableName(a.hub).localeCompare(qualifiedTableName(b.hub)));
  return { components, isolated };
}

/** Groups derived from the foreign keys: components, split above 25 tables, small ones packed together. */
function autoGroups(all: SchemaTable[]): { groups: Array<{ title: string; tables: SchemaTable[] }>; isolated: SchemaTable[] } {
  const { components, isolated } = connectedComponents(all);
  const pieces: Array<{ title: string; tables: SchemaTable[] }> = [];
  for (const c of components) {
    const hub = displayName(c.hub, all);
    if (c.tables.length <= ER_SPLIT_TABLES) {
      pieces.push({ title: hub, tables: c.tables });
      continue;
    }
    const parts = Math.ceil(c.tables.length / ER_SPLIT_TABLES);
    const size = Math.ceil(c.tables.length / parts);
    for (let i = 0; i < parts; i++) {
      pieces.push({ title: `${hub} (${i + 1})`, tables: c.tables.slice(i * size, (i + 1) * size) });
    }
  }
  // Pack the small pieces (first fit, largest first) so that dozens of 2-table islands are not dozens of figures.
  const groups: Array<{ title: string; tables: SchemaTable[]; titles: string[] }> = [];
  for (const p of pieces) {
    const bin =
      p.tables.length >= ER_PACK_TABLES
        ? undefined
        : groups.find((g) => g.tables.length < ER_PACK_TABLES && g.tables.length + p.tables.length <= ER_PACK_TABLES);
    if (bin) {
      bin.tables.push(...p.tables);
      bin.titles.push(p.title);
    } else {
      groups.push({ title: p.title, tables: [...p.tables], titles: [p.title] });
    }
  }
  return {
    groups: groups.map((g) => ({
      title: g.titles.length <= 3 ? g.titles.join(', ') : `${g.titles.slice(0, 3).join(', ')}…`,
      tables: g.tables,
    })),
    isolated,
  };
}

/**
 * Plans the ER diagrams for the data dictionary: one when small, else one per notes group; with more
 * than 25 tables and no groups, one per foreign-key component (auto-grouped).
 */
export function planErDiagrams(data: SchemaData, notes: SchemaNotes): ErResult {
  if (data.tables.length === 0) return { diagrams: [] };
  const rel = (name: string) => `${DIAGRAM_DIRNAME}/er-${name}.mmd`;
  if (data.tables.length <= ER_MAX_TABLES) {
    const d = diagramFor(rel('completo'), null, data.tables, data.tables);
    if ('source' in d) return { diagrams: [d] };
    return { diagrams: [], unrelated: d.unrelated };
  }
  const diagrams: ErDiagram[] = [];
  const used = new Set<string>();
  const taken = new Set<string>();
  const add = (title: string, tables: SchemaTable[]): string[] => {
    let name = slug(title);
    while (used.has(name)) name += '-2';
    used.add(name);
    const d = diagramFor(rel(name), title, tables, data.tables);
    if ('source' in d) {
      diagrams.push(d);
      return d.unrelated;
    }
    used.delete(name);
    return d.unrelated;
  };
  for (const g of notes.groups) {
    const tables: SchemaTable[] = [];
    for (const ref of g.tables) {
      const t = resolveSchemaTable(data.tables, ref).table;
      if (t && !tables.includes(t)) tables.push(t);
    }
    if (tables.length === 0) continue;
    tables.forEach((t) => taken.add(qualifiedTableName(t)));
    add(g.title, tables);
  }
  if (taken.size > 0) return { diagrams };

  const auto = autoGroups(data.tables);
  for (const g of auto.groups) add(g.title, g.tables);
  return {
    diagrams,
    autoGrouped: { tables: data.tables.length, groups: diagrams.length },
    unrelated: auto.isolated.map((t) => displayName(t, data.tables)).sort(),
  };
}

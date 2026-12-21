import type { SchemaTable } from './schema.js';

type Constraint = SchemaTable['constraints'][number];

/** Raw rows of the information_schema queries (aliases are fixed by MYSQL_CATALOG_QUERIES). */
export interface MysqlCatalogRows {
  tables: Array<{ schema: string; name: string; comment: string | null }>;
  columns: Array<{
    schema: string;
    table: string;
    name: string;
    type: string;
    nullable: string | boolean;
    default: string | null;
    comment: string | null;
    position: number;
  }>;
  /** Key columns of PRIMARY KEY / UNIQUE / FOREIGN KEY constraints, one row per column. */
  keys: Array<{
    schema: string;
    table: string;
    constraint: string;
    kind: string;
    column: string;
    position: number;
    refTable: string | null;
    refColumn: string | null;
    updateRule: string | null;
    deleteRule: string | null;
  }>;
  checks: Array<{ schema: string; table: string; constraint: string; clause: string }>;
  statistics: Array<{ schema: string; table: string; index: string; nonUnique: number | string; column: string | null; position: number; type: string | null }>;
  triggers: Array<{ schema: string; table: string; name: string; timing: string; event: string; statement: string }>;
}

/** Queries (with `?` placeholders for the list of schemas) returning the aliases of MysqlCatalogRows. */
export const MYSQL_CATALOG_QUERIES: Record<keyof MysqlCatalogRows, string> = {
  tables: `SELECT TABLE_SCHEMA AS \`schema\`, TABLE_NAME AS \`name\`, TABLE_COMMENT AS \`comment\`
    FROM information_schema.TABLES WHERE TABLE_TYPE = 'BASE TABLE' AND TABLE_SCHEMA IN (?) ORDER BY TABLE_SCHEMA, TABLE_NAME`,
  columns: `SELECT TABLE_SCHEMA AS \`schema\`, TABLE_NAME AS \`table\`, COLUMN_NAME AS \`name\`, COLUMN_TYPE AS \`type\`,
    IS_NULLABLE AS \`nullable\`, COLUMN_DEFAULT AS \`default\`, COLUMN_COMMENT AS \`comment\`, ORDINAL_POSITION AS \`position\`
    FROM information_schema.COLUMNS WHERE TABLE_SCHEMA IN (?) ORDER BY TABLE_SCHEMA, TABLE_NAME, ORDINAL_POSITION`,
  keys: `SELECT k.TABLE_SCHEMA AS \`schema\`, k.TABLE_NAME AS \`table\`, k.CONSTRAINT_NAME AS \`constraint\`, c.CONSTRAINT_TYPE AS \`kind\`,
    k.COLUMN_NAME AS \`column\`, k.ORDINAL_POSITION AS \`position\`, k.REFERENCED_TABLE_NAME AS refTable,
    k.REFERENCED_COLUMN_NAME AS refColumn, r.UPDATE_RULE AS updateRule, r.DELETE_RULE AS deleteRule
    FROM information_schema.KEY_COLUMN_USAGE k
    JOIN information_schema.TABLE_CONSTRAINTS c ON c.CONSTRAINT_SCHEMA = k.CONSTRAINT_SCHEMA AND c.TABLE_NAME = k.TABLE_NAME AND c.CONSTRAINT_NAME = k.CONSTRAINT_NAME
    LEFT JOIN information_schema.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA = k.CONSTRAINT_SCHEMA AND r.TABLE_NAME = k.TABLE_NAME AND r.CONSTRAINT_NAME = k.CONSTRAINT_NAME
    WHERE k.TABLE_SCHEMA IN (?) ORDER BY k.TABLE_SCHEMA, k.TABLE_NAME, k.CONSTRAINT_NAME, k.ORDINAL_POSITION`,
  checks: `SELECT c.CONSTRAINT_SCHEMA AS \`schema\`, t.TABLE_NAME AS \`table\`, c.CONSTRAINT_NAME AS \`constraint\`, c.CHECK_CLAUSE AS clause
    FROM information_schema.CHECK_CONSTRAINTS c
    JOIN information_schema.TABLE_CONSTRAINTS t ON t.CONSTRAINT_SCHEMA = c.CONSTRAINT_SCHEMA AND t.CONSTRAINT_NAME = c.CONSTRAINT_NAME AND t.CONSTRAINT_TYPE = 'CHECK'
    WHERE c.CONSTRAINT_SCHEMA IN (?) ORDER BY c.CONSTRAINT_SCHEMA, t.TABLE_NAME, c.CONSTRAINT_NAME`,
  statistics: `SELECT TABLE_SCHEMA AS \`schema\`, TABLE_NAME AS \`table\`, INDEX_NAME AS \`index\`, NON_UNIQUE AS nonUnique,
    COLUMN_NAME AS \`column\`, SEQ_IN_INDEX AS \`position\`, INDEX_TYPE AS \`type\`
    FROM information_schema.STATISTICS WHERE TABLE_SCHEMA IN (?) ORDER BY TABLE_SCHEMA, TABLE_NAME, INDEX_NAME, SEQ_IN_INDEX`,
  triggers: `SELECT TRIGGER_SCHEMA AS \`schema\`, EVENT_OBJECT_TABLE AS \`table\`, TRIGGER_NAME AS \`name\`, ACTION_TIMING AS timing,
    EVENT_MANIPULATION AS event, ACTION_STATEMENT AS statement
    FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA IN (?) ORDER BY TRIGGER_SCHEMA, TRIGGER_NAME`,
};

function rule(value: string | null): string {
  return value && value !== 'NO ACTION' && value !== 'RESTRICT' ? value : '';
}

/** Maps information_schema rows to the schema model (pure: unit-tested with mocked rows). */
export function mysqlTablesFromRows(rows: MysqlCatalogRows): SchemaTable[] {
  const key = (schema: string, table: string): string => `${schema}\u0000${table}`;
  const byTable = new Map<string, SchemaTable>();
  const tables: SchemaTable[] = [];
  for (const t of rows.tables) {
    const table: SchemaTable = {
      schema: t.schema,
      name: t.name,
      comment: t.comment ? t.comment : null,
      columns: [],
      constraints: [],
      indexes: [],
      triggers: [],
    };
    byTable.set(key(t.schema, t.name), table);
    tables.push(table);
  }

  for (const c of [...rows.columns].sort((a, b) => Number(a.position) - Number(b.position))) {
    byTable.get(key(c.schema, c.table))?.columns.push({
      name: c.name,
      type: c.type,
      nullable: c.nullable === true || String(c.nullable).toUpperCase() === 'YES',
      default: c.default === null || c.default === undefined ? null : String(c.default),
      comment: c.comment ? c.comment : null,
    });
  }

  // Group key columns per constraint.
  const groups = new Map<string, MysqlCatalogRows['keys']>();
  for (const k of rows.keys) {
    const g = `${key(k.schema, k.table)}\u0000${k.constraint}`;
    groups.set(g, [...(groups.get(g) ?? []), k]);
  }
  const kindMap: Record<string, Constraint['kind']> = { 'PRIMARY KEY': 'primary', UNIQUE: 'unique', 'FOREIGN KEY': 'foreign' };
  for (const group of groups.values()) {
    group.sort((a, b) => Number(a.position) - Number(b.position));
    const first = group[0];
    const table = byTable.get(key(first.schema, first.table));
    const kind = kindMap[first.kind];
    if (!table || !kind) continue;
    const columns = group.map((g) => g.column);
    if (kind === 'primary') {
      table.constraints.push({ name: first.constraint, kind, definition: `PRIMARY KEY (${columns.join(', ')})`, columns, references: null });
    } else if (kind === 'unique') {
      table.constraints.push({ name: first.constraint, kind, definition: `UNIQUE (${columns.join(', ')})`, columns, references: null });
    } else {
      const refColumns = group.map((g) => g.refColumn ?? '').filter(Boolean);
      const actions = [
        rule(first.updateRule) ? `ON UPDATE ${rule(first.updateRule)}` : '',
        rule(first.deleteRule) ? `ON DELETE ${rule(first.deleteRule)}` : '',
      ].filter(Boolean);
      table.constraints.push({
        name: first.constraint,
        kind,
        definition: `FOREIGN KEY (${columns.join(', ')}) REFERENCES ${first.refTable ?? ''} (${refColumns.join(', ')})${actions.length > 0 ? ` ${actions.join(' ')}` : ''}`,
        columns,
        references: { table: first.refTable ?? '', columns: refColumns },
      });
    }
  }

  for (const c of rows.checks) {
    const table = byTable.get(key(c.schema, c.table));
    if (!table) continue;
    const clause = c.clause.trim();
    const names = table.columns.map((col) => col.name);
    const tokens = new Set((clause.match(/[A-Za-z_][A-Za-z0-9_]*/g) ?? []).map((x) => x.toLowerCase()));
    table.constraints.push({
      name: c.constraint,
      kind: 'check',
      definition: `CHECK ${clause.startsWith('(') ? clause : `(${clause})`}`,
      columns: names.filter((n) => tokens.has(n.toLowerCase())),
      references: null,
    });
  }

  const indexGroups = new Map<string, MysqlCatalogRows['statistics']>();
  for (const s of rows.statistics) {
    const g = `${key(s.schema, s.table)}\u0000${s.index}`;
    indexGroups.set(g, [...(indexGroups.get(g) ?? []), s]);
  }
  for (const group of indexGroups.values()) {
    group.sort((a, b) => Number(a.position) - Number(b.position));
    const first = group[0];
    const table = byTable.get(key(first.schema, first.table));
    if (!table) continue;
    const unique = Number(first.nonUnique) === 0;
    const cols = group.map((g) => g.column).filter((c): c is string => Boolean(c));
    const using = first.type && first.type !== 'BTREE' ? ` USING ${first.type}` : '';
    table.indexes.push({
      name: first.index,
      definition: `CREATE ${unique ? 'UNIQUE ' : ''}INDEX ${first.index} ON ${first.table} (${cols.join(', ')})${using}`,
    });
  }
  for (const t of tables) t.indexes.sort((a, b) => a.name.localeCompare(b.name));

  for (const g of rows.triggers) {
    byTable.get(key(g.schema, g.table))?.triggers.push({
      name: g.name,
      definition: `${g.timing} ${g.event} ON ${g.table} FOR EACH ROW ${g.statement}`,
    });
  }
  return tables;
}

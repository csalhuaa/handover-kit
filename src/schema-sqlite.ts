import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import type { Locale } from './config.js';
import { getStrings } from './i18n.js';
import { SchemaError } from './schema-error.js';
import type { SchemaTable } from './schema.js';

type Constraint = SchemaTable['constraints'][number];

export const SQLITE_SCHEMA_NAME = 'main';

/** Tables that belong to Room or SQLite itself, never to the application model. */
const BOOKKEEPING_TABLES = new Set(['room_master_table', 'android_metadata', 'sqlite_sequence', 'sqlite_stat1']);

type SqliteModule = typeof import('node:sqlite');

/**
 * Loads the built-in `node:sqlite` (unflagged since Node 22.13; before that it needs --experimental-sqlite).
 * The ExperimentalWarning of the module itself is silenced for this import only.
 */
export async function loadSqlite(locale: Locale): Promise<SqliteModule> {
  const original = process.emitWarning;
  process.emitWarning = ((warning: string | Error, ...rest: unknown[]) => {
    const first = rest[0];
    const type = typeof first === 'string' ? first : (first as { type?: string } | undefined)?.type;
    const text = typeof warning === 'string' ? warning : warning.message;
    if (type === 'ExperimentalWarning' && /sqlite/i.test(text)) return;
    return (original as (...a: unknown[]) => void).call(process, warning, ...rest);
  }) as typeof process.emitWarning;
  try {
    // require() instead of import(): bundlers and test runners that strip the `node:` prefix break the sqlite-only builtin.
    return createRequire(import.meta.url)('node:sqlite') as SqliteModule;
  } catch {
    throw new SchemaError(getStrings(locale).schema.sqliteUnavailable(process.versions.node));
  } finally {
    process.emitWarning = original;
  }
}

function quoteIdent(name: string): string {
  return `"${name.replace(/"/g, '""')}"`;
}

function rows(db: DatabaseSync, sql: string): Array<Record<string, unknown>> {
  return db.prepare(sql).all() as Array<Record<string, unknown>>;
}

function str(v: unknown): string {
  return v === null || v === undefined ? '' : String(v);
}

/** Extracts `CHECK (...)` expressions (with their optional CONSTRAINT name) from a CREATE TABLE statement. */
export function extractChecks(createSql: string): Array<{ name: string | null; expression: string }> {
  const out: Array<{ name: string | null; expression: string }> = [];
  const re = /(?:CONSTRAINT\s+(`[^`]+`|"[^"]+"|\[[^\]]+\]|\w+)\s+)?CHECK\s*\(/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(createSql)) !== null) {
    let depth = 1;
    let i = re.lastIndex;
    let quote: string | null = null;
    const start = i;
    for (; i < createSql.length && depth > 0; i++) {
      const ch = createSql[i];
      if (quote) {
        if (ch === quote) quote = null;
      } else if (ch === "'" || ch === '"' || ch === '`') {
        quote = ch;
      } else if (ch === '(') {
        depth++;
      } else if (ch === ')') {
        depth--;
      }
    }
    if (depth !== 0) break;
    const name = m[1] ? m[1].replace(/^[`"[]|[`"\]]$/g, '') : null;
    out.push({ name, expression: createSql.slice(start, i - 1).trim() });
    re.lastIndex = i;
  }
  return out;
}

function referencedColumns(expression: string, columnNames: string[]): string[] {
  const tokens = new Set((expression.match(/[A-Za-z_][A-Za-z0-9_]*/g) ?? []).map((t) => t.toLowerCase()));
  return columnNames.filter((c) => tokens.has(c.toLowerCase()));
}

function actionSuffix(onUpdate: string, onDelete: string): string {
  const parts: string[] = [];
  if (onUpdate && onUpdate !== 'NO ACTION') parts.push(`ON UPDATE ${onUpdate}`);
  if (onDelete && onDelete !== 'NO ACTION') parts.push(`ON DELETE ${onDelete}`);
  return parts.length > 0 ? ` ${parts.join(' ')}` : '';
}

/** Reads the model of every user table of an open SQLite database. */
export function introspectSqlite(db: DatabaseSync, schemaName: string = SQLITE_SCHEMA_NAME): SchemaTable[] {
  const master = rows(
    db,
    "SELECT name, sql FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\' ORDER BY name",
  );
  const triggers = rows(db, "SELECT name, tbl_name, sql FROM sqlite_master WHERE type = 'trigger' ORDER BY name");
  const tables: SchemaTable[] = [];
  const pkByTable = new Map<string, string[]>();

  const infos = new Map<string, Array<Record<string, unknown>>>();
  for (const t of master) {
    const name = str(t.name);
    if (BOOKKEEPING_TABLES.has(name)) continue;
    const info = rows(db, `PRAGMA table_xinfo(${quoteIdent(name)})`).filter((c) => Number(c.hidden) !== 1);
    infos.set(name, info);
    pkByTable.set(
      name,
      info
        .filter((c) => Number(c.pk) > 0)
        .sort((a, b) => Number(a.pk) - Number(b.pk))
        .map((c) => str(c.name)),
    );
  }

  for (const t of master) {
    const name = str(t.name);
    const info = infos.get(name);
    if (!info) continue;
    const createSql = str(t.sql);
    const columnNames = info.map((c) => str(c.name));
    const pk = pkByTable.get(name) ?? [];

    const constraints: Constraint[] = [];
    if (pk.length > 0) {
      constraints.push({
        name: `${name}_pkey`,
        kind: 'primary',
        definition: `PRIMARY KEY (${pk.join(', ')})`,
        columns: pk,
        references: null,
      });
    }

    const fkRows = rows(db, `PRAGMA foreign_key_list(${quoteIdent(name)})`);
    const fkGroups = new Map<number, Array<Record<string, unknown>>>();
    for (const r of fkRows) {
      const id = Number(r.id);
      fkGroups.set(id, [...(fkGroups.get(id) ?? []), r]);
    }
    for (const group of [...fkGroups.entries()].sort((a, b) => a[0] - b[0]).map(([, g]) => g)) {
      group.sort((a, b) => Number(a.seq) - Number(b.seq));
      const refTable = str(group[0].table);
      const from = group.map((g) => str(g.from));
      // A missing target column means "the primary key of the referenced table".
      const to = group.map((g, i) => (g.to === null || g.to === undefined ? (pkByTable.get(refTable) ?? [])[i] ?? '' : str(g.to)));
      constraints.push({
        name: `fk_${name}_${from.join('_')}`,
        kind: 'foreign',
        definition: `FOREIGN KEY (${from.join(', ')}) REFERENCES ${refTable} (${to.join(', ')})${actionSuffix(str(group[0].on_update), str(group[0].on_delete))}`,
        columns: from,
        references: { table: refTable, columns: to.filter(Boolean) },
      });
    }

    const indexRows = rows(db, `PRAGMA index_list(${quoteIdent(name)})`);
    const indexes: SchemaTable['indexes'] = [];
    for (const ix of indexRows.sort((a, b) => str(a.name).localeCompare(str(b.name)))) {
      const ixName = str(ix.name);
      const cols = rows(db, `PRAGMA index_info(${quoteIdent(ixName)})`)
        .sort((a, b) => Number(a.seqno) - Number(b.seqno))
        .map((c) => str(c.name))
        .filter(Boolean);
      const origin = str(ix.origin);
      const unique = Number(ix.unique) === 1;
      const own = rows(db, `SELECT sql FROM sqlite_master WHERE type = 'index' AND name = '${ixName.replace(/'/g, "''")}'`)[0];
      const definition = own?.sql ? str(own.sql) : `CREATE ${unique ? 'UNIQUE ' : ''}INDEX ${ixName} ON ${name} (${cols.join(', ')})`;
      indexes.push({ name: ixName, definition });
      if (origin === 'u' && unique) {
        constraints.push({
          name: ixName,
          kind: 'unique',
          definition: `UNIQUE (${cols.join(', ')})`,
          columns: cols,
          references: null,
        });
      }
    }

    extractChecks(createSql).forEach((c, i) => {
      constraints.push({
        name: c.name ?? `${name}_check${i + 1}`,
        kind: 'check',
        definition: `CHECK (${c.expression})`,
        columns: referencedColumns(c.expression, columnNames),
        references: null,
      });
    });

    tables.push({
      schema: schemaName,
      name,
      comment: null,
      columns: info.map((c) => ({
        name: str(c.name),
        type: str(c.type),
        nullable: Number(c.notnull) === 0 && Number(c.pk) === 0,
        default: c.dflt_value === null || c.dflt_value === undefined ? null : str(c.dflt_value),
        comment: null,
      })),
      constraints,
      indexes,
      triggers: triggers
        .filter((g) => str(g.tbl_name) === name)
        .map((g) => ({ name: str(g.name), definition: str(g.sql) })),
    });
  }
  return tables;
}

export function sqliteVersion(db: DatabaseSync): string {
  return str(rows(db, 'SELECT sqlite_version() AS v')[0]?.v);
}

/** Expands files and simple globs (`*`, `**`, `?`) relative to `baseDir`; each pattern's matches are sorted. */
export function expandSqlFiles(patterns: string[], baseDir: string): string[] {
  const out: string[] = [];
  for (const pattern of patterns) {
    const normalized = pattern.replace(/\\/g, '/');
    if (!/[*?]/.test(normalized)) {
      const p = path.resolve(baseDir, normalized);
      if (fs.existsSync(p) && fs.statSync(p).isFile() && !out.includes(p)) out.push(p);
      continue;
    }
    const staticPrefix = normalized.split('/').slice(0, normalized.split('/').findIndex((seg) => /[*?]/.test(seg))).join('/');
    const root = path.resolve(baseDir, staticPrefix || '.');
    const re = globToRegExp(normalized);
    const matches = walkFiles(root)
      .filter((f) => re.test(path.relative(baseDir, f).replace(/\\/g, '/')))
      .sort((a, b) => a.localeCompare(b));
    for (const m of matches) if (!out.includes(m)) out.push(m);
  }
  return out;
}

function globToRegExp(glob: string): RegExp {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const ch = glob[i];
    if (ch === '*') {
      if (glob[i + 1] === '*') {
        i++;
        if (glob[i + 1] === '/') {
          i++;
          re += '(?:.*/)?';
        } else {
          re += '.*';
        }
      } else {
        re += '[^/]*';
      }
    } else if (ch === '?') {
      re += '[^/]';
    } else {
      re += ch.replace(/[.+^${}()|[\]\\]/g, '\\$&');
    }
  }
  return new RegExp(`^${re}$`);
}

const SKIPPED_DIRS = new Set(['node_modules', '.git']);

/** Recursively lists files below `root` (skipping node_modules and .git). */
export function walkFiles(root: string, maxDepth = 12): string[] {
  const out: string[] = [];
  const visit = (dir: string, depth: number): void => {
    if (depth > maxDepth) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (!SKIPPED_DIRS.has(e.name)) visit(full, depth + 1);
      } else if (e.isFile()) {
        out.push(full);
      }
    }
  };
  visit(root, 0);
  return out;
}

export interface SqliteCatalog {
  tables: SchemaTable[];
  serverVersion: string;
  method: 'file' | 'sql' | 'room-json' | 'room-impl';
  /** Files the model was read from (relative to the repository). */
  inputs: string[];
  notes: string[];
}

function relTo(repoDir: string, p: string): string {
  return path.relative(repoDir, p).replace(/\\/g, '/');
}

export async function readSqliteFile(file: string, repoDir: string, locale: Locale): Promise<SqliteCatalog> {
  const s = getStrings(locale).schema;
  const p = path.resolve(repoDir, file);
  if (!fs.existsSync(p) || !fs.statSync(p).isFile()) throw new SchemaError(s.sqliteFileMissing(file));
  const { DatabaseSync } = await loadSqlite(locale);
  let db: DatabaseSync;
  try {
    db = new DatabaseSync(p, { readOnly: true });
  } catch (err) {
    throw new SchemaError(s.sqliteOpenFailed(file, err instanceof Error ? err.message : String(err)));
  }
  try {
    return { tables: introspectSqlite(db), serverVersion: sqliteVersion(db), method: 'file', inputs: [relTo(repoDir, p)], notes: [] };
  } catch (err) {
    throw new SchemaError(s.sqliteOpenFailed(file, err instanceof Error ? err.message : String(err)));
  } finally {
    db.close();
  }
}

export async function readSqliteSql(patterns: string[], repoDir: string, locale: Locale): Promise<SqliteCatalog> {
  const s = getStrings(locale).schema;
  const files = expandSqlFiles(patterns, repoDir);
  if (files.length === 0) throw new SchemaError(s.sqlNoFiles(patterns));
  const { DatabaseSync } = await loadSqlite(locale);
  const db = new DatabaseSync(':memory:');
  try {
    for (const f of files) {
      try {
        db.exec(fs.readFileSync(f, 'utf8'));
      } catch (err) {
        throw new SchemaError(s.sqlFailed(relTo(repoDir, f), err instanceof Error ? err.message : String(err)));
      }
    }
    return { tables: introspectSqlite(db), serverVersion: sqliteVersion(db), method: 'sql', inputs: files.map((f) => relTo(repoDir, f)), notes: [] };
  } finally {
    db.close();
  }
}

// ---------------------------------------------------------------- Android Room

interface RoomEntity {
  tableName: string;
  createSql?: string;
  fields?: Array<{ columnName: string; affinity?: string; notNull?: boolean; defaultValue?: string }>;
  primaryKey?: { columnNames?: string[] };
  indices?: Array<{ name: string; unique?: boolean; columnNames?: string[]; createSql?: string }>;
  foreignKeys?: Array<{ table: string; onDelete?: string; onUpdate?: string; columns?: string[]; referencedColumns?: string[] }>;
}

/** Maps one entity of a Room exported schema JSON to the schema model. */
export function roomEntityToTable(entity: RoomEntity, schemaName: string): SchemaTable {
  const name = entity.tableName;
  const pk = entity.primaryKey?.columnNames ?? [];
  const constraints: Constraint[] = [];
  if (pk.length > 0) {
    constraints.push({ name: `${name}_pkey`, kind: 'primary', definition: `PRIMARY KEY (${pk.join(', ')})`, columns: pk, references: null });
  }
  for (const fk of entity.foreignKeys ?? []) {
    const from = fk.columns ?? [];
    const to = fk.referencedColumns ?? [];
    constraints.push({
      name: `fk_${name}_${from.join('_')}`,
      kind: 'foreign',
      definition: `FOREIGN KEY (${from.join(', ')}) REFERENCES ${fk.table} (${to.join(', ')})${actionSuffix(str(fk.onUpdate), str(fk.onDelete))}`,
      columns: from,
      references: { table: fk.table, columns: to },
    });
  }
  const indexes: SchemaTable['indexes'] = [];
  for (const ix of entity.indices ?? []) {
    const cols = ix.columnNames ?? [];
    const definition = ix.createSql
      ? ix.createSql.replace(/\$\{TABLE_NAME\}/g, name)
      : `CREATE ${ix.unique ? 'UNIQUE ' : ''}INDEX ${ix.name} ON ${name} (${cols.join(', ')})`;
    indexes.push({ name: ix.name, definition });
    if (ix.unique) {
      constraints.push({ name: ix.name, kind: 'unique', definition: `UNIQUE (${cols.join(', ')})`, columns: cols, references: null });
    }
  }
  return {
    schema: schemaName,
    name,
    comment: null,
    columns: (entity.fields ?? []).map((f) => ({
      name: f.columnName,
      type: f.affinity ?? '',
      nullable: f.notNull !== true && !pk.includes(f.columnName),
      default: f.defaultValue === undefined || f.defaultValue === '' ? null : f.defaultValue,
      comment: null,
    })),
    constraints,
    indexes,
    triggers: [],
  };
}

/** Finds the latest exported schema JSON of each Room database below `<module>/schemas`. */
function findRoomJson(moduleDir: string): Array<{ db: string; file: string; version: number }> {
  const roots = [path.join(moduleDir, 'schemas'), moduleDir];
  const root = roots.find((r) => fs.existsSync(r) && fs.statSync(r).isDirectory() && walkFiles(r, 4).some((f) => /[\\/]\d+\.json$/.test(f)));
  if (!root) return [];
  const best = new Map<string, { db: string; file: string; version: number }>();
  for (const f of walkFiles(root, 4)) {
    const m = /(\d+)\.json$/.exec(path.basename(f));
    if (!m) continue;
    const dbDir = path.dirname(f);
    const version = Number(m[1]);
    const prev = best.get(dbDir);
    if (!prev || version > prev.version) best.set(dbDir, { db: path.basename(dbDir), file: f, version });
  }
  return [...best.values()].sort((a, b) => a.db.localeCompare(b.db));
}

/** Unescapes a Java/Kotlin string literal body. */
function unescapeLiteral(body: string): string {
  return body.replace(/\\(u[0-9a-fA-F]{4}|.)/g, (_m, c: string) => {
    if (c.startsWith('u') && c.length === 5) return String.fromCharCode(Number.parseInt(c.slice(1), 16));
    switch (c) {
      case 'n': return '\n';
      case 't': return '\t';
      case 'r': return '\r';
      default: return c;
    }
  });
}

/** Pulls the `CREATE ...` statements out of the source of a Room-generated `*_Impl`. */
export function extractRoomImplSql(source: string): string[] {
  const out: string[] = [];
  const re = /"((?:[^"\\\n]|\\.)*)"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source)) !== null) {
    const sql = unescapeLiteral(m[1]).trim();
    if (/^CREATE\s+(?:UNIQUE\s+)?(?:VIRTUAL\s+)?(?:TABLE|INDEX|VIEW|TRIGGER)\b/i.test(sql) && !out.includes(sql)) out.push(sql);
  }
  return out;
}

function findRoomImpls(moduleDir: string): string[] {
  const generated = path.join(moduleDir, 'build', 'generated');
  if (!fs.existsSync(generated)) return [];
  const byName = new Map<string, string>();
  const files = walkFiles(generated, 14)
    .filter((f) => /_Impl\.(java|kt)$/.test(f))
    .sort((a, b) => a.localeCompare(b));
  for (const f of files) {
    if (!fs.readFileSync(f, 'utf8').includes('createAllTables')) continue;
    const key = path.basename(f);
    const prev = byName.get(key);
    // Prefer the debug variant when the same database was generated for several.
    if (!prev || (!/debug/i.test(prev) && /debug/i.test(f))) byName.set(key, f);
  }
  return [...byName.values()];
}

export async function readRoom(
  moduleDirRel: string,
  repoDir: string,
  locale: Locale,
  commitDate?: Date,
): Promise<SqliteCatalog> {
  const s = getStrings(locale).schema;
  const moduleDir = path.resolve(repoDir, moduleDirRel);
  if (!fs.existsSync(moduleDir) || !fs.statSync(moduleDir).isDirectory()) throw new SchemaError(s.roomDirMissing(moduleDirRel));

  const jsons = findRoomJson(moduleDir);
  if (jsons.length > 0) {
    const multi = jsons.length > 1;
    const tables: SchemaTable[] = [];
    for (const j of jsons) {
      let parsed: { database?: { entities?: RoomEntity[]; version?: number } };
      try {
        parsed = JSON.parse(fs.readFileSync(j.file, 'utf8'));
      } catch (err) {
        throw new SchemaError(s.roomJsonInvalid(relTo(repoDir, j.file), err instanceof Error ? err.message : String(err)));
      }
      const entities = parsed.database?.entities;
      if (!Array.isArray(entities)) throw new SchemaError(s.roomJsonInvalid(relTo(repoDir, j.file), 'database.entities'));
      const schemaName = multi ? j.db.split('.').pop() || j.db : SQLITE_SCHEMA_NAME;
      for (const e of entities) tables.push(roomEntityToTable(e, schemaName));
    }
    const versions = jsons.map((j) => j.version);
    return {
      tables,
      serverVersion: `Room schema v${versions.join(', v')}`,
      method: 'room-json',
      inputs: jsons.map((j) => relTo(repoDir, j.file)),
      notes: [],
    };
  }

  const impls = findRoomImpls(moduleDir);
  if (impls.length === 0) throw new SchemaError(s.roomNoSchema(moduleDirRel));
  const { DatabaseSync } = await loadSqlite(locale);
  const tables: SchemaTable[] = [];
  let sqliteVer = '';
  const notes: string[] = [s.roomImplNote(impls.map((f) => relTo(repoDir, f)))];
  const stale = commitDate
    ? impls.filter((f) => fs.statSync(f).mtimeMs < commitDate.getTime())
    : [];
  if (stale.length > 0) {
    notes.push(s.roomImplStale(stale.map((f) => relTo(repoDir, f)), commitDate!.toISOString()));
  }
  const multi = impls.length > 1;
  for (const f of impls) {
    const db = new DatabaseSync(':memory:');
    try {
      let applied = 0;
      for (const sql of extractRoomImplSql(fs.readFileSync(f, 'utf8'))) {
        try {
          db.exec(sql);
          applied++;
        } catch (err) {
          notes.push(s.roomStatementSkipped(sql.slice(0, 60), err instanceof Error ? err.message : String(err)));
        }
      }
      if (applied === 0) throw new SchemaError(s.roomNoSchema(moduleDirRel));
      const schemaName = multi ? path.basename(f).replace(/_Impl\.(java|kt)$/, '') : SQLITE_SCHEMA_NAME;
      tables.push(...introspectSqlite(db, schemaName));
      sqliteVer = sqliteVersion(db);
    } finally {
      db.close();
    }
  }
  return { tables, serverVersion: sqliteVer, method: 'room-impl', inputs: impls.map((f) => relTo(repoDir, f)), notes };
}

import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { z } from 'zod';
import type { Locale } from './config.js';
import { dataContractBaseSchema, DATA_DIRNAME, NOTES_DIRNAME } from './dependencies.js';
import { readGitInfo } from './git.js';
import type { SchemaConfig } from './manifest.js';
import { getStrings } from './i18n.js';

export const SCHEMA_FILENAME = 'schema.json';
export const SCHEMA_REL_PATH = `${DATA_DIRNAME}/${SCHEMA_FILENAME}`;
export const SCHEMA_NOTES_FILENAME = 'schema.yaml';
export const SCHEMA_NOTES_REL_PATH = `${NOTES_DIRNAME}/${SCHEMA_NOTES_FILENAME}`;

const columnSchema = z.object({
  name: z.string(),
  type: z.string(),
  nullable: z.boolean(),
  default: z.string().nullable(),
  comment: z.string().nullable(),
});

const constraintSchema = z.object({
  name: z.string(),
  kind: z.enum(['primary', 'foreign', 'unique', 'check', 'exclusion', 'other']),
  definition: z.string(),
  columns: z.array(z.string()),
  references: z.object({ table: z.string(), columns: z.array(z.string()) }).nullable(),
});

const tableSchema = z.object({
  schema: z.string(),
  name: z.string(),
  comment: z.string().nullable(),
  columns: z.array(columnSchema),
  constraints: z.array(constraintSchema),
  indexes: z.array(z.object({ name: z.string(), definition: z.string() })),
  triggers: z.array(z.object({ name: z.string(), definition: z.string() })),
});

const functionSchema = z.object({
  schema: z.string(),
  name: z.string(),
  arguments: z.string(),
  returns: z.string(),
  language: z.string(),
  comment: z.string().nullable(),
});

export const schemaDataSchema = dataContractBaseSchema.extend({
  extractor: z.literal('schema'),
  source: z.object({
    engine: z.literal('postgres'),
    method: z.enum(['container', 'url', 'pglite']),
    migrate: z.string().nullable(),
    serverVersion: z.string(),
  }),
  tables: z.array(tableSchema),
  functions: z.array(functionSchema),
});

export type SchemaData = z.infer<typeof schemaDataSchema>;
export type SchemaTable = z.infer<typeof tableSchema>;

export const schemaNotesSchema = z.object({
  groups: z
    .array(
      z.object({
        title: z.string().min(1),
        description: z.string().optional(),
        tables: z.array(z.string()).default([]),
      }),
    )
    .default([]),
  tables: z
    .record(
      z.string(),
      z.object({
        description: z.string().optional(),
        columns: z.record(z.string(), z.string()).default({}),
      }),
    )
    .default({}),
  functions: z.record(z.string(), z.string()).default({}),
  /** "table.column" entries the writer confirmed have no known meaning. */
  undocumented: z.array(z.string()).default([]),
});

export type SchemaNotes = z.infer<typeof schemaNotesSchema>;


export class SchemaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SchemaError';
  }
}

/** Replaces raw and URL-encoded forms of a non-empty password in diagnostic text. */
export function redact(text: string, password: string): string {
  if (!password) return text;
  let out = text.replaceAll(password, '***');
  const encoded = encodeURIComponent(password);
  if (encoded !== password) out = out.replaceAll(encoded, '***');
  return out;
}

/** Builds psql connection fields and PG* environment variables from a parsed URL (no URL in argv). */
export function buildPsqlConnection(parsed: URL): {
  host: string;
  port: string;
  user: string;
  password: string;
  database: string;
  env: Record<string, string>;
} {
  const host = parsed.hostname;
  const port = parsed.port || '5432';
  const user = decodeURIComponent(parsed.username);
  const password = decodeURIComponent(parsed.password);
  const database = decodeURIComponent(parsed.pathname.replace(/^\//, ''));
  return {
    host,
    port,
    user,
    password,
    database,
    env: {
      PGHOST: host,
      PGPORT: port,
      PGUSER: user,
      PGPASSWORD: password,
      PGDATABASE: database,
    },
  };
}

function errorText(err: unknown): string {
  const e = err as { stderr?: string | Buffer; stdout?: string | Buffer; message?: string };
  const parts = [e?.stderr, e?.stdout, e?.message]
    .filter(Boolean)
    .map((v) => String(v).trim())
    .filter(Boolean);
  return parts.length > 0 ? parts.join('\n') : String(err);
}

/** One query returning the whole catalog as JSON. Comments use COMMENT ON. */
export function introspectionSql(schemas: string[]): string {
  const list = schemas.map((s) => `'${s.replace(/'/g, "''")}'`).join(',');
  return `
WITH t AS (
  SELECT c.oid, n.nspname AS schema, c.relname AS name, obj_description(c.oid, 'pg_class') AS comment
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE c.relkind IN ('r','p') AND n.nspname IN (${list}) AND NOT c.relispartition
    AND NOT EXISTS (SELECT 1 FROM pg_depend dep WHERE dep.objid = c.oid AND dep.deptype = 'e')
)
SELECT json_build_object(
  'serverVersion', current_setting('server_version'),
  'tables', COALESCE((SELECT json_agg(json_build_object(
    'schema', t.schema, 'name', t.name, 'comment', t.comment,
    'columns', COALESCE((SELECT json_agg(json_build_object(
        'name', a.attname,
        'type', format_type(a.atttypid, a.atttypmod),
        'nullable', NOT a.attnotnull,
        'default', pg_get_expr(d.adbin, d.adrelid),
        'comment', col_description(t.oid, a.attnum)) ORDER BY a.attnum)
      FROM pg_attribute a LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
      WHERE a.attrelid = t.oid AND a.attnum > 0 AND NOT a.attisdropped), '[]'::json),
    'constraints', COALESCE((SELECT json_agg(json_build_object(
        'name', k.conname,
        'kind', CASE k.contype WHEN 'p' THEN 'primary' WHEN 'f' THEN 'foreign' WHEN 'u' THEN 'unique'
                WHEN 'c' THEN 'check' WHEN 'x' THEN 'exclusion' ELSE 'other' END,
        'definition', pg_get_constraintdef(k.oid, true),
        'columns', COALESCE((SELECT json_agg(a2.attname ORDER BY x.ord) FROM unnest(k.conkey) WITH ORDINALITY x(num, ord)
                    JOIN pg_attribute a2 ON a2.attrelid = k.conrelid AND a2.attnum = x.num), '[]'::json),
        'references', CASE WHEN k.contype = 'f' THEN json_build_object(
            'table', (SELECT rc.relname FROM pg_class rc WHERE rc.oid = k.confrelid),
            'columns', COALESCE((SELECT json_agg(a3.attname ORDER BY y.ord) FROM unnest(k.confkey) WITH ORDINALITY y(num, ord)
                        JOIN pg_attribute a3 ON a3.attrelid = k.confrelid AND a3.attnum = y.num), '[]'::json))
          ELSE NULL END) ORDER BY k.contype, k.conname)
      FROM pg_constraint k WHERE k.conrelid = t.oid AND k.contype <> 'n'), '[]'::json),
    'indexes', COALESCE((SELECT json_agg(json_build_object('name', i.indexname, 'definition', i.indexdef) ORDER BY i.indexname)
      FROM pg_indexes i WHERE i.schemaname = t.schema AND i.tablename = t.name), '[]'::json),
    'triggers', COALESCE((SELECT json_agg(json_build_object('name', g.tgname, 'definition', pg_get_triggerdef(g.oid, true)) ORDER BY g.tgname)
      FROM pg_trigger g WHERE g.tgrelid = t.oid AND NOT g.tgisinternal), '[]'::json)
  ) ORDER BY t.schema, t.name) FROM t), '[]'::json),
  'functions', COALESCE((SELECT json_agg(json_build_object(
      'schema', n.nspname, 'name', p.proname,
      'arguments', pg_get_function_identity_arguments(p.oid),
      'returns', pg_get_function_result(p.oid),
      'language', l.lanname,
      'comment', obj_description(p.oid, 'pg_proc')) ORDER BY n.nspname, p.proname)
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace JOIN pg_language l ON l.oid = p.prolang
    WHERE n.nspname IN (${list}) AND p.prokind IN ('f','p')
      AND NOT EXISTS (SELECT 1 FROM pg_depend dep WHERE dep.objid = p.oid AND dep.deptype = 'e')), '[]'::json)
)::text;`;
}

interface DbTarget {
  url: string;
  host: string;
  port: string;
  user: string;
  password: string;
  database: string;
  /** Runs the given SQL (through psql or the embedded engine) and returns the single-column text result. */
  psql: (sql: string) => Promise<string>;
  cleanup: () => Promise<void> | void;
}

function run(
  cmd: string,
  args: string[],
  opts: { timeoutMs?: number; input?: string; env?: NodeJS.ProcessEnv } = {},
): string {
  return execFileSync(cmd, args, {
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'pipe'],
    timeout: opts.timeoutMs ?? 120_000,
    input: opts.input,
    env: opts.env,
    maxBuffer: 256 * 1024 * 1024,
  });
}

function startContainer(image: string, locale: Locale): DbTarget {
  const s = getStrings(locale).schema;
  const name = `handover-schema-${randomBytes(4).toString('hex')}`;
  const password = randomBytes(12).toString('hex');
  const user = 'handover';
  const database = 'handover';
  try {
    run('docker', ['version', '--format', '{{.Server.Version}}'], { timeoutMs: 20_000 });
  } catch {
    throw new SchemaError(s.dockerMissing);
  }
  try {
    run(
      'docker',
      [
        'run', '-d', '--rm', '--name', name,
        '-e', `POSTGRES_USER=${user}`, '-e', `POSTGRES_PASSWORD=${password}`, '-e', `POSTGRES_DB=${database}`,
        '-p', '127.0.0.1::5432',
        image,
      ],
      { timeoutMs: 300_000 },
    );
  } catch (err) {
    throw new SchemaError(s.containerFailed(name, redact(errorText(err), password)));
  }
  const cleanup = () => {
    try {
      run('docker', ['rm', '-f', name], { timeoutMs: 60_000 });
    } catch {
      /* already gone */
    }
  };
  try {
    const portLine = run('docker', ['port', name, '5432/tcp']).split(/\r?\n/)[0] ?? '';
    const port = portLine.split(':').pop()?.trim() ?? '';
    if (!/^\d+$/.test(port)) throw new SchemaError(s.containerFailed(name, portLine));
    // Wait until the server accepts connections through TCP (the init process restarts once).
    const deadline = Date.now() + 90_000;
    let ready = false;
    while (Date.now() < deadline) {
      const r = spawnSync('docker', ['exec', name, 'pg_isready', '-h', '127.0.0.1', '-U', user, '-d', database], {
        encoding: 'utf8',
      });
      if (r.status === 0) {
        const q = spawnSync('docker', ['exec', name, 'psql', '-h', '127.0.0.1', '-U', user, '-d', database, '-Atc', 'select 1'], {
          encoding: 'utf8',
          env: { ...process.env },
        });
        if (q.status === 0) {
          ready = true;
          break;
        }
      }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000);
    }
    if (!ready) throw new SchemaError(s.containerFailed(name, 'pg_isready timeout'));
    const host = '127.0.0.1';
    return {
      url: `postgres://${user}:${password}@${host}:${port}/${database}`,
      host,
      port,
      user,
      password,
      database,
      psql: async (sql) => {
        try {
          return run('docker', ['exec', '-i', name, 'psql', '-X', '-q', '-v', 'ON_ERROR_STOP=1', '-At', '-U', user, '-d', database, '-f', '-'], {
            input: sql,
          });
        } catch (err) {
          throw new SchemaError(redact(errorText(err), password));
        }
      },
      cleanup,
    };
  } catch (err) {
    cleanup();
    throw new SchemaError(redact(err instanceof SchemaError ? err.message : errorText(err), password));
  }
}

function connectUrl(urlEnv: string, locale: Locale): DbTarget {
  const s = getStrings(locale).schema;
  const url = process.env[urlEnv];
  if (!url) throw new SchemaError(s.urlEnvMissing(urlEnv));
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new SchemaError(s.urlInvalid(urlEnv));
  }
  try {
    run('psql', ['--version'], { timeoutMs: 20_000 });
  } catch {
    throw new SchemaError(s.psqlMissing);
  }
  const conn = buildPsqlConnection(parsed);
  return {
    url,
    host: conn.host,
    port: conn.port,
    user: conn.user,
    password: conn.password,
    database: conn.database,
    psql: async (sql) => {
      try {
        return run('psql', ['-X', '-q', '-v', 'ON_ERROR_STOP=1', '-At', '-f', '-'], {
          input: sql,
          env: { ...process.env, ...conn.env },
        });
      } catch (err) {
        throw new SchemaError(redact(errorText(err), conn.password));
      }
    },
    cleanup: () => undefined,
  };
}

function expandEnvTemplate(value: string, db: DbTarget): string {
  return value
    .replace(/\{host\}/g, db.host)
    .replace(/\{port\}/g, db.port)
    .replace(/\{user\}/g, db.user)
    .replace(/\{password\}/g, db.password)
    .replace(/\{database\}/g, db.database)
    .replace(/\{url\}/g, db.url);
}

async function runMigration(
  command: string,
  repoDir: string,
  db: DbTarget,
  extraEnv: Record<string, string>,
  locale: Locale,
  hint?: string,
): Promise<void> {
  const s = getStrings(locale).schema;
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    DATABASE_URL: db.url,
    PGHOST: db.host,
    PGPORT: db.port,
    PGUSER: db.user,
    PGPASSWORD: db.password,
    PGDATABASE: db.database,
  };
  for (const [k, v] of Object.entries(extraEnv)) env[k] = expandEnvTemplate(v, db);
  // The migration command comes from the project's own manifest: it is run through the shell on purpose.
  // It is asynchronous so an embedded database in this same process keeps serving connections meanwhile.
  const result = await new Promise<{ status: number | null; out: string }>((resolve) => {
    const child = spawn(command, { cwd: repoDir, env, shell: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    const collect = (chunk: Buffer) => {
      out = (out + chunk.toString('utf8')).slice(-64 * 1024);
    };
    child.stdout.on('data', collect);
    child.stderr.on('data', collect);
    const timer = setTimeout(() => child.kill(), 600_000);
    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({ status: -1, out: `${out}\n${err.message}` });
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ status: code, out });
    });
  });
  if (result.status !== 0) {
    const tail = result.out.trim().split(/\r?\n/).slice(-15).join('\n');
    throw new SchemaError(`${s.migrateFailed(command, result.status ?? -1, redact(tail, db.password))}${hint ? `\n${hint}` : ''}`);
  }
}

export type SchemaEngine = 'pglite' | 'docker' | 'url';

/** Resolves the effective engine: explicit value, or pglite (url when urlEnv is set) for the legacy `postgres`. */
export function resolveSchemaEngine(cfg: Pick<SchemaConfig, 'engine' | 'urlEnv'>): SchemaEngine {
  if (cfg.engine === 'pglite' || cfg.engine === 'docker' || cfg.engine === 'url') return cfg.engine;
  return cfg.urlEnv ? 'url' : 'pglite';
}

/** Contrib extensions bundled with PGlite that projects commonly create in migrations. */
const PGLITE_EXTENSIONS = [
  'uuid_ossp', 'pgcrypto', 'citext', 'pg_trgm', 'hstore', 'btree_gin', 'btree_gist',
  'unaccent', 'ltree', 'fuzzystrmatch', 'tablefunc', 'cube', 'earthdistance', 'intarray',
] as const;

/** Starts an in-memory PGlite exposed over TCP on a random loopback port. */
async function startPglite(locale: Locale): Promise<DbTarget> {
  const s = getStrings(locale).schema;
  const password = randomBytes(12).toString('hex');
  const user = 'postgres';
  const database = 'postgres';
  type PGliteDb = import('@electric-sql/pglite').PGlite;
  let db: PGliteDb | undefined;
  let server: import('@electric-sql/pglite-socket').PGLiteSocketServer | undefined;
  const cleanup = async () => {
    try {
      await server?.stop();
    } catch {
      /* already stopped */
    }
    try {
      await db?.close();
    } catch {
      /* already closed */
    }
  };
  try {
    const { PGlite } = await import('@electric-sql/pglite');
    const { PGLiteSocketServer } = await import('@electric-sql/pglite-socket');
    const extensions: Record<string, unknown> = {};
    for (const name of PGLITE_EXTENSIONS) {
      const mod = (await import(`@electric-sql/pglite/contrib/${name}`)) as Record<string, unknown>;
      extensions[name] = mod[name];
    }
    db = await PGlite.create({ extensions: extensions as never });
    server = new PGLiteSocketServer({ db, host: '127.0.0.1', port: 0, maxConnections: 20 });
    await server.start();
    const port = server.getServerConn().split(':').pop() ?? '';
    if (!/^\d+$/.test(port)) throw new Error(`invalid port ${server.getServerConn()}`);
    const live: PGliteDb = db;
    return {
      url: `postgresql://${user}:${password}@127.0.0.1:${port}/${database}?sslmode=disable`,
      host: '127.0.0.1',
      port,
      user,
      password,
      database,
      psql: async (sql) => {
        try {
          const res = await live.query<unknown[]>(sql, [], { rowMode: 'array' });
          const first = res.rows[0]?.[0];
          return first === undefined || first === null ? '' : String(first);
        } catch (err) {
          throw new SchemaError(errorText(err));
        }
      },
      cleanup,
    };
  } catch (err) {
    await cleanup();
    throw new SchemaError(s.pgliteFailed(errorText(err)));
  }
}

export interface ExtractSchemaOptions {
  packageDir: string;
  repoDir: string;
  config: SchemaConfig;
  locale?: Locale;
  extractedAt?: string;
  log?: (message: string) => void;
}

export async function extractSchema(options: ExtractSchemaOptions): Promise<{ outPath: string; data: SchemaData }> {
  const locale = options.locale ?? 'es';
  const s = getStrings(locale).schema;
  const repoDir = path.resolve(options.repoDir);
  const git = readGitInfo(repoDir, locale, options.packageDir);
  const cfg = options.config;
  if (!cfg.urlEnv && !cfg.migrate) throw new SchemaError(s.migrateRequired);

  const engine = resolveSchemaEngine(cfg);
  if (engine === 'url' && !cfg.urlEnv) throw new SchemaError(s.engineUrlRequired);
  if (engine !== 'url' && !cfg.migrate) throw new SchemaError(s.migrateRequired);
  const db =
    engine === 'url'
      ? connectUrl(cfg.urlEnv as string, locale)
      : engine === 'docker'
        ? startContainer(cfg.image, locale)
        : await startPglite(locale);
  let raw: string;
  try {
    if (cfg.migrate) {
      options.log?.(s.migrating(cfg.migrate));
      await runMigration(cfg.migrate, repoDir, db, cfg.env, locale, engine === 'pglite' ? s.pgliteMigrateHint : undefined);
    }
    raw = (await db.psql(introspectionSql(cfg.schemas))).trim();
  } finally {
    await db.cleanup();
  }

  let catalog: { serverVersion: string; tables: SchemaTable[]; functions: SchemaData['functions'] };
  try {
    catalog = JSON.parse(raw.split(/\r?\n/).filter(Boolean).pop() ?? '{}');
  } catch {
    throw new SchemaError(s.introspectionFailed);
  }
  const excluded = new Set(cfg.excludeTables);
  const data: SchemaData = {
    extractor: 'schema',
    source: {
      engine: 'postgres',
      method: engine === 'url' ? 'url' : engine === 'docker' ? 'container' : 'pglite',
      migrate: cfg.migrate ?? null,
      serverVersion: catalog.serverVersion,
    },
    commit: git.commit,
    dirty: git.dirty,
    ...(git.dirtyFiles && git.dirtyFiles.length > 0 ? { dirtyFiles: git.dirtyFiles } : {}),
    extractedAt: options.extractedAt ?? new Date().toISOString(),
    tables: (catalog.tables ?? []).filter((t) => !excluded.has(t.name)),
    functions: catalog.functions ?? [],
  };
  const parsed = schemaDataSchema.parse(data);
  const outPath = path.join(options.packageDir, SCHEMA_REL_PATH);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, `${JSON.stringify(parsed, null, 2)}\n`, 'utf8');
  return { outPath, data: parsed };
}

export function loadSchemaData(packageDir: string, locale: Locale = 'es'): SchemaData | null {
  const p = path.join(packageDir, SCHEMA_REL_PATH);
  if (!fs.existsSync(p)) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch (err) {
    throw new SchemaError(getStrings(locale).schema.invalidDataFile(SCHEMA_REL_PATH, err instanceof Error ? err.message : String(err)));
  }
  const parsed = schemaDataSchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join('.') || '<root>'}: ${i.message}`).join('; ');
    throw new SchemaError(getStrings(locale).schema.invalidDataFile(SCHEMA_REL_PATH, details));
  }
  return parsed.data;
}

export function loadSchemaNotes(packageDir: string, locale: Locale = 'es'): SchemaNotes {
  const p = path.join(packageDir, SCHEMA_NOTES_REL_PATH);
  if (!fs.existsSync(p)) return schemaNotesSchema.parse({});
  let raw: unknown;
  try {
    const content = fs.readFileSync(p, 'utf8');
    raw = content.trim() ? YAML.parse(content) ?? {} : {};
  } catch (err) {
    throw new SchemaError(getStrings(locale).schema.invalidNotesFile(SCHEMA_NOTES_REL_PATH, err instanceof Error ? err.message : String(err)));
  }
  const parsed = schemaNotesSchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join('.') || '<root>'}: ${i.message}`).join('; ');
    throw new SchemaError(getStrings(locale).schema.invalidNotesFile(SCHEMA_NOTES_REL_PATH, details));
  }
  return parsed.data;
}

/** Qualified name `schema.table`. */
export function qualifiedTableName(table: Pick<SchemaTable, 'schema' | 'name'>): string {
  return `${table.schema}.${table.name}`;
}

/** True when the extraction spans more than one schema. */
export function hasMultipleSchemas(data: Pick<SchemaData, 'tables'>): boolean {
  return new Set(data.tables.map((t) => t.schema)).size > 1;
}

/** Display name of a table: `schema.table` when multiple schemas are extracted, else `table`. */
export function displayTableName(table: Pick<SchemaTable, 'schema' | 'name'>, multiSchema: boolean): string {
  return multiSchema ? qualifiedTableName(table) : table.name;
}

/**
 * Resolves a table reference (`name` or `schema.name`) against the extracted tables.
 * A bare name matches only when unique; duplicate bare names return `{ table: null, ambiguous: true }`.
 */
export function resolveSchemaTable(
  tables: SchemaTable[],
  ref: string,
): { table: SchemaTable; ambiguous?: false } | { table: null; ambiguous: boolean } {
  if (ref.includes('.')) {
    const exact = tables.find((t) => qualifiedTableName(t) === ref);
    return exact ? { table: exact } : { table: null, ambiguous: false };
  }
  const matches = tables.filter((t) => t.name === ref);
  if (matches.length === 1) return { table: matches[0] };
  if (matches.length > 1) return { table: null, ambiguous: true };
  return { table: null, ambiguous: false };
}

function tableNoteEntry(table: SchemaTable, notes: SchemaNotes) {
  return notes.tables[qualifiedTableName(table)] ?? notes.tables[table.name];
}

/** Description of a column: notes win over COMMENT ON. */
export function columnDescription(table: SchemaTable, column: string, notes: SchemaNotes): string | null {
  const fromNotes = tableNoteEntry(table, notes)?.columns[column]?.trim();
  if (fromNotes) return fromNotes;
  const col = table.columns.find((c) => c.name === column);
  return col?.comment?.trim() || null;
}

export function tableDescription(table: SchemaTable, notes: SchemaNotes): string | null {
  return tableNoteEntry(table, notes)?.description?.trim() || table.comment?.trim() || null;
}

export interface SchemaSummary {
  tables: number;
  columns: number;
  foreignKeys: number;
  checks: number;
  indexes: number;
  triggers: number;
  functions: number;
  undescribedColumns: number;
}

export function summarizeSchema(data: SchemaData, notes: SchemaNotes): SchemaSummary {
  const undocumented = new Set(notes.undocumented);
  let columns = 0;
  let undescribed = 0;
  let fks = 0;
  let checks = 0;
  let indexes = 0;
  let triggers = 0;
  for (const t of data.tables) {
    const qName = qualifiedTableName(t);
    const bareAmbiguous = resolveSchemaTable(data.tables, t.name).ambiguous === true;
    columns += t.columns.length;
    for (const c of t.columns) {
      const markedUndocumented =
        undocumented.has(`${qName}.${c.name}`) || (!bareAmbiguous && undocumented.has(`${t.name}.${c.name}`));
      if (!columnDescription(t, c.name, notes) && !markedUndocumented) undescribed++;
    }
    fks += t.constraints.filter((k) => k.kind === 'foreign').length;
    checks += t.constraints.filter((k) => k.kind === 'check').length;
    indexes += t.indexes.length;
    triggers += t.triggers.length;
  }
  return {
    tables: data.tables.length,
    columns,
    foreignKeys: fks,
    checks,
    indexes,
    triggers,
    functions: data.functions.length,
    undescribedColumns: undescribed,
  };
}

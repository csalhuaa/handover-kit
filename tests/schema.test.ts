import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { checkPackage } from '../src/check.js';
import { runCli } from '../src/commands.js';
import { displaySqlDefault, displaySqlType, loadDocumentSource, prepareDocument } from '../src/document.js';
import { loadPackage, schemaConfigSchema } from '../src/manifest.js';
import { buildPsqlConnection, extractSchema, introspectionSql, redact, SchemaError, summarizeSchema, type SchemaData } from '../src/schema.js';

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'handover-schema-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
});

function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function initRepo(): { repoDir: string; commit: string } {
  const repoDir = makeTempDir();
  fs.writeFileSync(path.join(repoDir, 'README.md'), 'demo\n', 'utf8');
  fs.writeFileSync(path.join(repoDir, '.gitignore'), 'docs/\n', 'utf8');
  git(repoDir, 'init');
  git(repoDir, 'config', 'user.email', 'test@example.com');
  git(repoDir, 'config', 'user.name', 'Test User');
  git(repoDir, 'add', '.');
  git(repoDir, 'commit', '-m', 'init');
  return { repoDir, commit: git(repoDir, 'rev-parse', 'HEAD') };
}

function sampleSchema(commit: string): SchemaData {
  return {
    extractor: 'schema',
    source: { engine: 'postgres', method: 'container', migrate: 'pnpm db:migrate', serverVersion: '16.4' },
    commit,
    dirty: false,
    extractedAt: '2026-12-19T12:00:00.000Z',
    tables: [
      {
        schema: 'public',
        name: 'clientes',
        comment: 'Clientes de la empresa.',
        columns: [
          { name: 'id', type: 'uuid', nullable: false, default: 'gen_random_uuid()', comment: 'Identificador.' },
          { name: 'razon_social', type: 'character varying(200)', nullable: false, default: null, comment: null },
          { name: 'estado', type: 'character varying(20)', nullable: false, default: "'ACTIVO'::character varying", comment: null },
        ],
        constraints: [
          { name: 'clientes_pkey', kind: 'primary', definition: 'PRIMARY KEY (id)', columns: ['id'], references: null },
        ],
        indexes: [{ name: 'clientes_pkey', definition: 'CREATE UNIQUE INDEX clientes_pkey ON public.clientes USING btree (id)' }],
        triggers: [],
      },
      {
        schema: 'public',
        name: 'visitas',
        comment: null,
        columns: [
          { name: 'id', type: 'uuid', nullable: false, default: 'gen_random_uuid()', comment: null },
          { name: 'cliente_id', type: 'uuid', nullable: false, default: null, comment: null },
          { name: 'fecha', type: 'timestamp with time zone', nullable: true, default: 'now()', comment: null },
        ],
        constraints: [
          { name: 'visitas_pkey', kind: 'primary', definition: 'PRIMARY KEY (id)', columns: ['id'], references: null },
          {
            name: 'visitas_cliente_fk',
            kind: 'foreign',
            definition: 'FOREIGN KEY (cliente_id) REFERENCES clientes(id)',
            columns: ['cliente_id'],
            references: { table: 'clientes', columns: ['id'] },
          },
        ],
        indexes: [],
        triggers: [{ name: 'visitas_audit', definition: 'CREATE TRIGGER visitas_audit ...' }],
      },
    ],
    functions: [
      { schema: 'public', name: 'auditar', arguments: '', returns: 'trigger', language: 'plpgsql', comment: null },
    ],
  };
}

function writePackage(pkgDir: string, commit: string, docMarkdown: string): void {
  fs.mkdirSync(path.join(pkgDir, 'documents', 'diccionario-datos'), { recursive: true });
  fs.writeFileSync(
    path.join(pkgDir, 'handover.yaml'),
    `locale: es
delivery:
  codePrefix: TEST
  product: { name: "Demo", version: "1.0" }
  source: { repo: ../.., commit: "${commit}", branch: main }
  client: { organization: "Cliente", representative: { name: "A", role: "B" } }
  approver: { name: "C", role: "D" }
  provider: { name: "Equipo", members: [] }
  dates: { delivery: 2026-12-19, signature: 2026-12-20 }
schema:
  migrate: "pnpm db:migrate"
documents:
  - { type: diccionario-datos, version: "1.0", status: draft }
`,
    'utf8',
  );
  fs.writeFileSync(path.join(pkgDir, 'documents', 'diccionario-datos', 'manual.md'), docMarkdown, 'utf8');
}

const DOC = `# Diccionario de datos

## 1. Esquema

[[ESQUEMA resumen]]

[[ESQUEMA tablas]]

[[ESQUEMA tabla=visitas]]

[[ESQUEMA funciones]]

[[ESQUEMA relaciones]]
`;

describe('schema display helpers', () => {
  it('shortens catalog types and strips literal casts in defaults', () => {
    expect(displaySqlType('character varying(8)')).toBe('VARCHAR(8)');
    expect(displaySqlType('timestamp with time zone')).toBe('TIMESTAMPTZ');
    expect(displaySqlType('timestamp without time zone')).toBe('TIMESTAMP');
    expect(displaySqlType('uuid')).toBe('UUID');
    expect(displaySqlType('numeric(10,2)')).toBe('NUMERIC(10,2)');
    expect(displaySqlDefault("'ACTIVO'::character varying")).toBe("'ACTIVO'");
    expect(displaySqlDefault("'{}'::jsonb")).toBe("'{}'");
    expect(displaySqlDefault('now()')).toBe('now()');
    expect(displaySqlDefault("'[]'::text[]")).toBe("'[]'");
    expect(displaySqlDefault("'active'::public.user_status")).toBe("'active'");
    expect(displaySqlDefault(`'x'::"My Type"`)).toBe("'x'");
    expect(displaySqlDefault(`'a'::"My Schema"."My Type"[]`)).toBe("'a'");
    expect(displaySqlDefault("'0'::numeric(10,2)")).toBe("'0'");
    expect(displaySqlDefault("'2026-01-01'::timestamp(6) with time zone")).toBe("'2026-01-01'");
    expect(displaySqlDefault("'a'::text || 'b'")).toBe("'a' || 'b'");
  });

  it('builds one introspection query excluding extension-owned tables and validates non-empty schemas', () => {
    const sql = introspectionSql(['public', "o'hara"]);
    expect(sql).toContain("n.nspname IN ('public','o''hara')");
    expect(sql).toContain('pg_get_constraintdef');
    expect(sql).toContain('pg_get_triggerdef');
    const extFilterCount = sql.match(/dep\.deptype = 'e'/g)?.length ?? 0;
    expect(extFilterCount).toBe(2);
    expect(schemaConfigSchema.safeParse({ schemas: [] }).success).toBe(false);
    expect(schemaConfigSchema.safeParse({ schemas: ['public'] }).success).toBe(true);
  });

  it('redacts raw and URL-encoded passwords without breaking on empty passwords', () => {
    expect(redact('error for p@ss and p%40ss', 'p@ss')).toBe('error for *** and ***');
    expect(redact('keep text unchanged', '')).toBe('keep text unchanged');
    const conn = buildPsqlConnection(new URL('postgres://alice:s%40cret@db.local:5433/my%20db'));
    expect(conn.host).toBe('db.local');
    expect(conn.port).toBe('5433');
    expect(conn.user).toBe('alice');
    expect(conn.password).toBe('s@cret');
    expect(conn.database).toBe('my db');
    expect(conn.env).toEqual({
      PGHOST: 'db.local',
      PGPORT: '5433',
      PGUSER: 'alice',
      PGPASSWORD: 's@cret',
      PGDATABASE: 'my db',
    });
  });
});

describe('[[ESQUEMA]] blocks', () => {
  it('renders summary, grouped tables, one table, functions and relations with notes winning over comments', () => {
    const { repoDir, commit } = initRepo();
    const pkgDir = path.join(repoDir, 'docs', 'handover');
    writePackage(pkgDir, commit, DOC);
    fs.mkdirSync(path.join(pkgDir, 'data'), { recursive: true });
    fs.writeFileSync(path.join(pkgDir, 'data', 'schema.json'), JSON.stringify(sampleSchema(commit)), 'utf8');
    fs.mkdirSync(path.join(pkgDir, 'notes'), { recursive: true });
    fs.writeFileSync(
      path.join(pkgDir, 'notes', 'schema.yaml'),
      `groups:
  - title: Operación
    tables: [visitas]
tables:
  clientes:
    columns:
      razon_social: "Razón social con \`formato\` libre."
functions:
  auditar: "Registra cambios."
`,
      'utf8',
    );

    const pkg = loadPackage(pkgDir);
    const doc = pkg.documents[0];
    const source = loadDocumentSource(doc.dir, doc.relDir)!;
    const prepared = prepareDocument(pkg, doc, source, { findings: [], results: [] });
    expect(prepared.blockIssues).toEqual([]);
    const tables = prepared.parsed.blocks.filter((b) => b.type === 'table');
    // summary + 2 tables + tabla=visitas + functions + relations
    expect(tables.map((t) => t.caption)).toEqual([
      'Resumen del esquema',
      'Columnas de visitas',
      'Columnas de clientes',
      'Columnas de visitas',
      'Funciones de la base de datos',
      'Relaciones entre tablas (claves foráneas)',
    ]);
    const summary = tables[0].rows.map((r) => r.map((c) => c.raw));
    expect(summary).toContainEqual(['Tablas', '2']);
    expect(summary).toContainEqual(['Columnas', '6']);
    expect(summary).toContainEqual(['Claves foráneas', '1']);
    expect(summary).toContainEqual(['Disparadores', '1']);

    const clientes = tables[2].rows.map((r) => r.map((c) => c.raw));
    expect(clientes[0]).toEqual(['id', 'UUID', 'No', 'gen_random_uuid()', 'Identificador.']);
    expect(clientes[1][4]).toBe('Razón social con `formato` libre.');
    expect(tables[2].rows[1][4].inlines.some((i) => i.type === 'code')).toBe(true);
    expect(clientes[2]).toEqual(['estado', 'VARCHAR(20)', 'No', "'ACTIVO'", 'Sin descripción']);

    const relations = tables[5].rows.map((r) => r.map((c) => c.raw));
    expect(relations).toEqual([['visitas', 'cliente_id', 'clientes (id)', 'visitas_cliente_fk']]);
    expect(tables[4].rows[0][4].raw).toBe('Registra cambios.');
  });

  it('reports an unknown table and invalid arguments, and renders empty blocks when nothing was extracted', () => {
    const { repoDir, commit } = initRepo();
    const pkgDir = path.join(repoDir, 'docs', 'handover');
    writePackage(pkgDir, commit, '# D\n\n## 1. A\n\n[[ESQUEMA tabla=nada]]\n\n[[ESQUEMA todo]]\n\n[[ESQUEMA resumen]]\n');
    let pkg = loadPackage(pkgDir);
    let doc = pkg.documents[0];
    let prepared = prepareDocument(pkg, doc, loadDocumentSource(doc.dir, doc.relDir)!, { findings: [], results: [] });
    // Without data: only the invalid argument is an error; the other blocks render "Sin registros".
    expect(prepared.blockIssues).toHaveLength(1);
    expect(prepared.blockIssues[0].message).toContain('[[ESQUEMA todo]]');
    const empty = prepared.parsed.blocks.filter((b) => b.type === 'table');
    expect(empty[0].rows[0][0].raw).toBe('Sin registros');

    fs.mkdirSync(path.join(pkgDir, 'data'), { recursive: true });
    fs.writeFileSync(path.join(pkgDir, 'data', 'schema.json'), JSON.stringify(sampleSchema(commit)), 'utf8');
    pkg = loadPackage(pkgDir);
    doc = pkg.documents[0];
    prepared = prepareDocument(pkg, doc, loadDocumentSource(doc.dir, doc.relDir)!, { findings: [], results: [] });
    expect(prepared.blockIssues.map((i) => i.message).join('\n')).toContain('"nada"');
  });
});

describe('check rules for the extracted schema', () => {
  it('flags missing extraction, commit mismatch, dirty data, undescribed columns and stale notes', async () => {
    const { repoDir, commit } = initRepo();
    const pkgDir = path.join(repoDir, 'docs', 'handover');
    writePackage(pkgDir, commit, DOC);

    // No data/schema.json while a document uses [[ESQUEMA]]: warning, error with --final.
    let res = await checkPackage({ pkg: loadPackage(pkgDir), final: false });
    expect(res.issues.find((i) => i.code === 'schema-missing')?.level).toBe('warning');
    res = await checkPackage({ pkg: loadPackage(pkgDir), final: true });
    expect(res.issues.find((i) => i.code === 'schema-missing')?.level).toBe('error');

    // Data from another commit and with uncommitted changes.
    fs.writeFileSync(path.join(repoDir, 'other.txt'), 'x\n', 'utf8');
    git(repoDir, 'add', '.');
    git(repoDir, 'commit', '-m', 'second');
    const second = git(repoDir, 'rev-parse', 'HEAD');
    fs.mkdirSync(path.join(pkgDir, 'data'), { recursive: true });
    fs.writeFileSync(
      path.join(pkgDir, 'data', 'schema.json'),
      JSON.stringify({ ...sampleSchema(second), dirty: true, dirtyFiles: ['x.sql'] }),
      'utf8',
    );
    fs.mkdirSync(path.join(pkgDir, 'notes'), { recursive: true });
    fs.writeFileSync(
      path.join(pkgDir, 'notes', 'schema.yaml'),
      `tables:
  clientes:
    columns:
      razon_social: "Razón social."
      borrada: "Columna que ya no existe."
  antigua:
    description: "Tabla eliminada."
undocumented: ["clientes.estado"]
`,
      'utf8',
    );
    res = await checkPackage({ pkg: loadPackage(pkgDir), final: false });
    const codes = res.issues.filter((i) => i.area === 'schema').map((i) => i.code);
    expect(codes).toContain('data-commit-mismatch');
    expect(codes).toContain('data-dirty');
    expect(codes).not.toContain('schema-missing');
    const stale = res.issues.filter((i) => i.code === 'schema-note-stale');
    expect(stale.map((i) => i.level)).toEqual(['error', 'error']);
    const undescribed = res.issues.filter((i) => i.code === 'schema-undescribed');
    // clientes is fully covered (id by comment, razon_social by notes, estado marked undocumented); visitas has 3 columns
    expect(undescribed).toHaveLength(1);
    expect(undescribed[0].message).toContain('"visitas"');
    expect(undescribed[0].message).toContain('3 columna(s)');
    // Extractor-specific messages (not hardcoded "dependencies").
    expect(res.issues.find((i) => i.code === 'data-dirty')?.message).toContain('handover extract schema');
    expect(res.issues.find((i) => i.code === 'data-commit-mismatch')?.message).toContain('handover extract schema');
  });

  it('handles duplicate table names across schemas and rejects ambiguous bare references', async () => {
    const { repoDir, commit } = initRepo();
    const pkgDir = path.join(repoDir, 'docs', 'handover');
    writePackage(
      pkgDir,
      commit,
      '# D\n\n## 1. A\n\n[[ESQUEMA tablas]]\n\n[[ESQUEMA tabla=auth.users]]\n\n[[ESQUEMA tabla=users]]\n\n[[ESQUEMA relaciones]]\n',
    );
    const multiSchema: SchemaData = {
      extractor: 'schema',
      source: { engine: 'postgres', method: 'url', migrate: null, serverVersion: '16.4' },
      commit,
      dirty: false,
      extractedAt: '2026-12-19T12:00:00.000Z',
      tables: [
        {
          schema: 'app',
          name: 'users',
          comment: null,
          columns: [{ name: 'id', type: 'uuid', nullable: false, default: null, comment: 'App user id' }],
          constraints: [
            {
              name: 'app_users_auth_fk',
              kind: 'foreign',
              definition: 'FOREIGN KEY (id) REFERENCES auth.users(id)',
              columns: ['id'],
              references: { table: 'auth.users', columns: ['id'] },
            },
          ],
          indexes: [],
          triggers: [],
        },
        {
          schema: 'auth',
          name: 'users',
          comment: null,
          columns: [{ name: 'id', type: 'uuid', nullable: false, default: null, comment: 'Auth user id' }],
          constraints: [],
          indexes: [],
          triggers: [],
        },
      ],
      functions: [],
    };
    fs.mkdirSync(path.join(pkgDir, 'data'), { recursive: true });
    fs.writeFileSync(path.join(pkgDir, 'data', 'schema.json'), JSON.stringify(multiSchema), 'utf8');
    fs.mkdirSync(path.join(pkgDir, 'notes'), { recursive: true });
    fs.writeFileSync(
      path.join(pkgDir, 'notes', 'schema.yaml'),
      `groups:
  - title: Auth
    tables: [auth.users]
tables:
  app.users:
    columns:
      id: "ID de aplicación."
  users:
    description: "Ambiguo"
`,
      'utf8',
    );

    const pkg = loadPackage(pkgDir);
    const doc = pkg.documents[0];
    const prepared = prepareDocument(pkg, doc, loadDocumentSource(doc.dir, doc.relDir)!, { findings: [], results: [] });
    expect(prepared.blockIssues).toHaveLength(1);
    expect(prepared.blockIssues[0].message).toContain('users');
    expect(prepared.blockIssues[0].message).toContain('.users');
    const tables = prepared.parsed.blocks.filter((b) => b.type === 'table');
    expect(tables.map((t) => t.caption)).toEqual([
      'Columnas de auth.users',
      'Columnas de app.users',
      'Columnas de auth.users',
      'Relaciones entre tablas (claves foráneas)',
    ]);
    expect(tables[1].rows[0][4].raw).toBe('ID de aplicación.');
    expect(tables[3].rows[0][0].raw).toBe('app.users');

    const res = await checkPackage({ pkg, final: false });
    const stale = res.issues.filter((i) => i.code === 'schema-note-stale');
    expect(stale).toHaveLength(1);
    expect(stale[0].message).toContain('.users');
  });

  it('does not crash check, status or build on malformed schema.json or schema.yaml and uses schema extractor hint', async () => {
    const { repoDir, commit } = initRepo();
    const pkgDir = path.join(repoDir, 'docs', 'handover');
    writePackage(pkgDir, commit, '# D\n\n## 1. A\n\n[[ESQUEMA resumen]]\n');
    fs.mkdirSync(path.join(pkgDir, 'data'), { recursive: true });
    fs.writeFileSync(path.join(pkgDir, 'data', 'schema.json'), '{ bad json', 'utf8');

    const res = await checkPackage({ pkg: loadPackage(pkgDir), final: false });
    const invalid = res.issues.find((i) => i.code === 'data-invalid' && i.file === 'data/schema.json');
    expect(invalid).toBeDefined();
    expect(invalid!.message).toContain('handover extract schema');

    const statusIo = { log: [] as string[], error: [] as string[] };
    expect(
      await runCli(['status', '--dir', pkgDir], {
        io: { log: (m) => statusIo.log.push(m), warn: (m) => statusIo.log.push(m), error: (m) => statusIo.error.push(m) },
      }),
    ).toBe(0);
    expect(statusIo.error.join('\n')).toContain('data/schema.json');

    const buildIo = { log: [] as string[], error: [] as string[] };
    expect(
      await runCli(['build', 'diccionario-datos', '--dir', pkgDir, '--no-pdf'], {
        io: { log: (m) => buildIo.log.push(m), warn: (m) => buildIo.log.push(m), error: (m) => buildIo.error.push(m) },
      }),
    ).toBe(1);
    expect(buildIo.error.join('\n')).toContain('data/schema.json');

    // Valid schema.json + malformed notes/schema.yaml
    fs.writeFileSync(path.join(pkgDir, 'data', 'schema.json'), JSON.stringify(sampleSchema(commit)), 'utf8');
    fs.mkdirSync(path.join(pkgDir, 'notes'), { recursive: true });
    fs.writeFileSync(path.join(pkgDir, 'notes', 'schema.yaml'), 'tables: [not-a-map]\n', 'utf8');
    const resNotes = await checkPackage({ pkg: loadPackage(pkgDir), final: false });
    const invalidNotes = resNotes.issues.find((i) => i.code === 'data-invalid' && i.file === 'notes/schema.yaml');
    expect(invalidNotes).toBeDefined();
    expect(invalidNotes!.message).toContain('handover extract schema');
  });

  it('ignores [[ESQUEMA]] mentioned inside HTML comments or fenced code blocks', async () => {
    const { repoDir, commit } = initRepo();
    const pkgDir = path.join(repoDir, 'docs', 'handover');
    writePackage(
      pkgDir,
      commit,
      '# D\n\n<!--\nguía: puede usar [[ESQUEMA tabla=<nombre>]]\n-->\n\n```\n[[ESQUEMA resumen]]\n```\n',
    );
    const res = await checkPackage({ pkg: loadPackage(pkgDir), final: true });
    expect(res.issues.find((i) => i.code === 'schema-missing')).toBeUndefined();
  });

  it('summarizes counts consistently', () => {
    const data = sampleSchema('abc');
    const sum = summarizeSchema(data, { groups: [], tables: {}, functions: {}, undocumented: [] });
    expect(sum).toMatchObject({ tables: 2, columns: 6, foreignKeys: 1, triggers: 1, functions: 1, undescribedColumns: 5 });
  });
});

describe('extractSchema configuration errors', () => {
  it('surfaces engineUrlRequired when engine: url has neither urlEnv nor migrate', async () => {
    const { repoDir } = initRepo();
    const config = schemaConfigSchema.parse({ engine: 'url' });
    const err = await extractSchema({ packageDir: path.join(repoDir, 'docs'), repoDir, config, locale: 'en' }).catch((e) => e);
    expect(err).toBeInstanceOf(SchemaError);
    expect(err.message).toContain('schema.urlEnv');
    expect(err.message).toContain('engine: url');
  });
});

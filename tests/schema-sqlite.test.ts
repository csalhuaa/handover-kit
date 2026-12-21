import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { schemaConfigSchema } from '../src/manifest.js';
import { extractSchema, resolveSchemaEngine, schemaDataSchema, schemaNeedsDocker, SchemaError } from '../src/schema.js';
import { extractChecks, extractRoomImplSql, expandSqlFiles, loadSqlite } from '../src/schema-sqlite.js';

const tempDirs: string[] = [];
afterEach(() => {
  while (tempDirs.length > 0) fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
});

function makeRepo(files: Record<string, string> = {}): { repoDir: string; packageDir: string } {
  const repoDir = fs.mkdtempSync(path.join(os.tmpdir(), 'handover-sqlite-'));
  tempDirs.push(repoDir);
  for (const [rel, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(repoDir, rel)), { recursive: true });
    fs.writeFileSync(path.join(repoDir, rel), content, 'utf8');
  }
  fs.writeFileSync(path.join(repoDir, 'README.md'), 'x', 'utf8');
  const git = (...args: string[]) => execFileSync('git', args, { cwd: repoDir, stdio: 'ignore' });
  git('init');
  git('config', 'user.email', 't@example.com');
  git('config', 'user.name', 'T');
  git('add', '.');
  git('commit', '-m', 'init');
  const packageDir = path.join(repoDir, 'docs', 'handover');
  fs.mkdirSync(packageDir, { recursive: true });
  return { repoDir, packageDir };
}

const SCHEMA_SQL = `
CREATE TABLE clientes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL,
  email TEXT UNIQUE,
  edad INTEGER DEFAULT 18 CHECK (edad >= 0)
);
CREATE TABLE pedidos (
  id TEXT NOT NULL,
  cliente_id INTEGER NOT NULL,
  total REAL NOT NULL,
  CONSTRAINT total_positivo CHECK (total > 0),
  PRIMARY KEY (id),
  FOREIGN KEY (cliente_id) REFERENCES clientes (id) ON DELETE CASCADE
);
CREATE INDEX idx_pedidos_cliente ON pedidos (cliente_id);
CREATE TRIGGER pedidos_ai AFTER INSERT ON pedidos BEGIN SELECT 1; END;
`;

function expectModel(data: ReturnType<typeof schemaDataSchema.parse>): void {
  expect(data.tables.map((t) => t.name)).toEqual(['clientes', 'pedidos']);
  const clientes = data.tables[0];
  expect(clientes.schema).toBe('main');
  expect(clientes.columns.find((c) => c.name === 'nombre')).toMatchObject({ type: 'TEXT', nullable: false });
  expect(clientes.columns.find((c) => c.name === 'email')?.nullable).toBe(true);
  expect(clientes.columns.find((c) => c.name === 'edad')?.default).toBe('18');
  expect(clientes.constraints.find((k) => k.kind === 'primary')?.columns).toEqual(['id']);
  expect(clientes.constraints.find((k) => k.kind === 'unique')?.columns).toEqual(['email']);
  expect(clientes.constraints.find((k) => k.kind === 'check')).toMatchObject({ columns: ['edad'] });
  const pedidos = data.tables[1];
  const fk = pedidos.constraints.find((k) => k.kind === 'foreign');
  expect(fk?.references).toEqual({ table: 'clientes', columns: ['id'] });
  expect(fk?.definition).toContain('ON DELETE CASCADE');
  expect(pedidos.constraints.find((k) => k.name === 'total_positivo')?.definition).toBe('CHECK (total > 0)');
  expect(pedidos.indexes.map((i) => i.name)).toContain('idx_pedidos_cliente');
  expect(pedidos.triggers.map((t) => t.name)).toEqual(['pedidos_ai']);
}

describe('schema.engine: sqlite', () => {
  it('resolves engines and docker needs', () => {
    expect(resolveSchemaEngine(schemaConfigSchema.parse({ engine: 'sqlite' }))).toBe('sqlite');
    expect(resolveSchemaEngine(schemaConfigSchema.parse({ engine: 'mysql' }))).toBe('mysql-docker');
    expect(resolveSchemaEngine(schemaConfigSchema.parse({ engine: 'mysql', urlEnv: 'X' }))).toBe('mysql-url');
    expect(schemaNeedsDocker(schemaConfigSchema.parse({ engine: 'mysql', migrate: 'x' }))).toBe(true);
    expect(schemaNeedsDocker(schemaConfigSchema.parse({ engine: 'sqlite' }))).toBe(false);
  });

  it('loads node:sqlite without leaking the ExperimentalWarning', async () => {
    const seen: string[] = [];
    const listener = (w: Error) => seen.push(w.message);
    process.on('warning', listener);
    await loadSqlite('en');
    await new Promise((r) => setTimeout(r, 20));
    process.off('warning', listener);
    expect(seen.filter((m) => /sqlite/i.test(m))).toEqual([]);
  });

  it('reads an existing database file read-only', async () => {
    const { repoDir, packageDir } = makeRepo();
    const { DatabaseSync } = await loadSqlite('en');
    const db = new DatabaseSync(path.join(repoDir, 'app.db'));
    db.exec(SCHEMA_SQL);
    db.close();
    const config = schemaConfigSchema.parse({ engine: 'sqlite', database: 'app.db' });
    const { data } = await extractSchema({ packageDir, repoDir, config, locale: 'en' });
    expect(data.source).toMatchObject({ engine: 'sqlite', dialect: 'sqlite', method: 'file', inputs: ['app.db'] });
    expectModel(data);
    expect(fs.existsSync(path.join(packageDir, 'data', 'schema.json'))).toBe(true);
  });

  it('applies SQL files and globs in order to an in-memory database', async () => {
    const { repoDir, packageDir } = makeRepo({
      'db/001_clientes.sql': SCHEMA_SQL.split('CREATE TABLE pedidos')[0],
      'db/002_pedidos.sql': `CREATE TABLE pedidos${SCHEMA_SQL.split('CREATE TABLE pedidos')[1]}`,
      'db/ignore.txt': 'x',
    });
    const config = schemaConfigSchema.parse({ engine: 'sqlite', sql: ['db/*.sql'] });
    const { data } = await extractSchema({ packageDir, repoDir, config, locale: 'en' });
    expect(data.source).toMatchObject({ method: 'sql', inputs: ['db/001_clientes.sql', 'db/002_pedidos.sql'] });
    expectModel(data);
    expect(expandSqlFiles(['db/**/*.sql', 'db/001_clientes.sql'], repoDir).map((f) => path.basename(f))).toEqual([
      '001_clientes.sql',
      '002_pedidos.sql',
    ]);
  });

  it('reports bad SQL with the failing file and requires exactly one source', async () => {
    const { repoDir, packageDir } = makeRepo({ 'bad.sql': 'CREATE TABLE (' });
    const bad = await extractSchema({ packageDir, repoDir, config: schemaConfigSchema.parse({ engine: 'sqlite', sql: ['bad.sql'] }), locale: 'en' }).catch((e) => e);
    expect(bad).toBeInstanceOf(SchemaError);
    expect(bad.message).toContain('bad.sql');
    const none = await extractSchema({ packageDir, repoDir, config: schemaConfigSchema.parse({ engine: 'sqlite' }), locale: 'en' }).catch((e) => e);
    expect(none.message).toContain('exactly one');
    const missing = await extractSchema({ packageDir, repoDir, config: schemaConfigSchema.parse({ engine: 'sqlite', database: 'nope.db' }), locale: 'en' }).catch((e) => e);
    expect(missing.message).toContain('nope.db');
  });

  it('extracts check constraints with nested parentheses and quotes', () => {
    const checks = extractChecks(
      "CREATE TABLE t (a TEXT CHECK (a IN ('x)', 'y')), b INT, CONSTRAINT bpos CHECK ((b > 0) AND (b < 10)))",
    );
    expect(checks).toEqual([
      { name: null, expression: "a IN ('x)', 'y')" },
      { name: 'bpos', expression: '(b > 0) AND (b < 10)' },
    ]);
  });
});

const ROOM_JSON = {
  formatVersion: 1,
  database: {
    version: 2,
    entities: [
      {
        tableName: 'users',
        createSql: 'CREATE TABLE IF NOT EXISTS `${TABLE_NAME}` (`id` TEXT NOT NULL, `name` TEXT, PRIMARY KEY(`id`))',
        fields: [
          { fieldPath: 'id', columnName: 'id', affinity: 'TEXT', notNull: true },
          { fieldPath: 'name', columnName: 'name', affinity: 'TEXT', notNull: false },
        ],
        primaryKey: { autoGenerate: false, columnNames: ['id'] },
        indices: [{ name: 'index_users_name', unique: true, columnNames: ['name'], createSql: 'CREATE UNIQUE INDEX IF NOT EXISTS `index_users_name` ON `${TABLE_NAME}` (`name`)' }],
        foreignKeys: [],
      },
      {
        tableName: 'posts',
        fields: [
          { fieldPath: 'id', columnName: 'id', affinity: 'INTEGER', notNull: true },
          { fieldPath: 'userId', columnName: 'userId', affinity: 'TEXT', notNull: true, defaultValue: "''" },
        ],
        primaryKey: { autoGenerate: true, columnNames: ['id'] },
        indices: [],
        foreignKeys: [{ table: 'users', onDelete: 'CASCADE', onUpdate: 'NO ACTION', columns: ['userId'], referencedColumns: ['id'] }],
      },
    ],
  },
};

const ROOM_IMPL = `package x;
public final class AppDatabase_Impl extends AppDatabase {
  protected RoomOpenHelper createOpenHelper() {
    return new RoomOpenHelper(new RoomOpenHelper.Delegate(2) {
      public void createAllTables(@NonNull final SupportSQLiteDatabase db) {
        db.execSQL("CREATE TABLE IF NOT EXISTS \`users\` (\`id\` TEXT NOT NULL, \`name\` TEXT, PRIMARY KEY(\`id\`))");
        db.execSQL("CREATE TABLE IF NOT EXISTS \`posts\` (\`id\` INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, \`userId\` TEXT NOT NULL, FOREIGN KEY(\`userId\`) REFERENCES \`users\`(\`id\`) ON UPDATE NO ACTION ON DELETE CASCADE )");
        db.execSQL("CREATE INDEX IF NOT EXISTS \`index_posts_userId\` ON \`posts\` (\`userId\`)");
        db.execSQL("CREATE TABLE IF NOT EXISTS room_master_table (id INTEGER PRIMARY KEY,identity_hash TEXT)");
        db.execSQL("INSERT OR REPLACE INTO room_master_table (id,identity_hash) VALUES(42, 'abc')");
      }
    });
  }
}
`;

describe('schema.room (Android Room)', () => {
  it('prefers the exported schema JSON and uses the latest version', async () => {
    const { repoDir, packageDir } = makeRepo({
      'app/schemas/com.x.AppDatabase/1.json': JSON.stringify({ database: { version: 1, entities: [] } }),
      'app/schemas/com.x.AppDatabase/2.json': JSON.stringify(ROOM_JSON),
      'app/build/generated/ksp/debug/java/x/AppDatabase_Impl.java': ROOM_IMPL,
    });
    const config = schemaConfigSchema.parse({ engine: 'sqlite', room: 'app' });
    const { data } = await extractSchema({ packageDir, repoDir, config, locale: 'en' });
    expect(data.source).toMatchObject({ engine: 'sqlite', method: 'room-json', inputs: ['app/schemas/com.x.AppDatabase/2.json'] });
    expect(data.tables.map((t) => t.name)).toEqual(['users', 'posts']);
    const posts = data.tables[1];
    expect(posts.columns.find((c) => c.name === 'userId')).toMatchObject({ type: 'TEXT', nullable: false, default: "''" });
    expect(posts.constraints.find((k) => k.kind === 'foreign')).toMatchObject({
      columns: ['userId'],
      references: { table: 'users', columns: ['id'] },
    });
    const users = data.tables[0];
    expect(users.indexes[0].definition).toBe('CREATE UNIQUE INDEX IF NOT EXISTS `index_users_name` ON `users` (`name`)');
    expect(users.constraints.some((k) => k.kind === 'unique')).toBe(true);
  });

  it('falls back to the generated *_Impl and ignores Room bookkeeping', async () => {
    const { repoDir, packageDir } = makeRepo({ 'app/build/generated/ksp/debug/java/x/AppDatabase_Impl.java': ROOM_IMPL });
    const logs: string[] = [];
    const config = schemaConfigSchema.parse({ engine: 'sqlite', room: 'app' });
    const { data } = await extractSchema({ packageDir, repoDir, config, locale: 'en', log: (m) => logs.push(m) });
    expect(data.source.method).toBe('room-impl');
    expect(data.tables.map((t) => t.name)).toEqual(['posts', 'users']);
    expect(data.tables[0].constraints.find((k) => k.kind === 'foreign')?.definition).toContain('ON DELETE CASCADE');
    expect(data.tables[0].indexes.map((i) => i.name)).toEqual(['index_posts_userId']);
    expect(logs.join('\n')).toContain('prior build');
    expect(extractRoomImplSql(ROOM_IMPL)).toHaveLength(4);
  });

  it('warns when the generated *_Impl is older than the delivery commit', async () => {
    const implRel = 'app/build/generated/ksp/debug/java/x/AppDatabase_Impl.java';
    const { repoDir, packageDir } = makeRepo({ [implRel]: ROOM_IMPL });
    const old = new Date(Date.now() - 365 * 24 * 3600 * 1000);
    fs.utimesSync(path.join(repoDir, implRel), old, old);
    const logs: string[] = [];
    const config = schemaConfigSchema.parse({ engine: 'sqlite', room: 'app' });
    await extractSchema({ packageDir, repoDir, config, locale: 'en', log: (m) => logs.push(m) });
    const warning = logs.find((m) => m.includes('older than the delivery commit'));
    expect(warning).toContain('AppDatabase_Impl.java');

    const fresh = new Date(Date.now() + 3600 * 1000);
    fs.utimesSync(path.join(repoDir, implRel), fresh, fresh);
    const logs2: string[] = [];
    await extractSchema({ packageDir, repoDir, config, locale: 'en', log: (m) => logs2.push(m) });
    expect(logs2.join('\n')).not.toContain('older than the delivery commit');
  });

  it('explains that a build is needed when nothing was generated', async () => {
    const { repoDir, packageDir } = makeRepo({ 'app/build.gradle.kts': '' });
    const config = schemaConfigSchema.parse({ engine: 'sqlite', room: 'app' });
    const err = await extractSchema({ packageDir, repoDir, config, locale: 'en' }).catch((e) => e);
    expect(err).toBeInstanceOf(SchemaError);
    expect(err.message).toContain('Build the module first');
  });
});

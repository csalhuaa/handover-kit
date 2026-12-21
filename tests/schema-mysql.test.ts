import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { schemaConfigSchema } from '../src/manifest.js';
import { extractSchema, mysqlSchemaList } from '../src/schema.js';
import { mysqlTablesFromRows, type MysqlCatalogRows } from '../src/schema-mysql.js';

const rows: MysqlCatalogRows = {
  tables: [
    { schema: 'shop', name: 'customers', comment: 'Clientes' },
    { schema: 'shop', name: 'orders', comment: '' },
  ],
  columns: [
    { schema: 'shop', table: 'orders', name: 'customer_id', type: 'int unsigned', nullable: 'NO', default: null, comment: '', position: 2 },
    { schema: 'shop', table: 'orders', name: 'id', type: 'bigint', nullable: 'NO', default: null, comment: 'PK', position: 1 },
    { schema: 'shop', table: 'customers', name: 'id', type: 'int unsigned', nullable: 'NO', default: null, comment: '', position: 1 },
    { schema: 'shop', table: 'customers', name: 'email', type: 'varchar(120)', nullable: 'YES', default: "'x'", comment: 'Correo', position: 2 },
  ],
  keys: [
    { schema: 'shop', table: 'orders', constraint: 'PRIMARY', kind: 'PRIMARY KEY', column: 'id', position: 1, refTable: null, refColumn: null, updateRule: null, deleteRule: null },
    { schema: 'shop', table: 'orders', constraint: 'fk_orders_customer', kind: 'FOREIGN KEY', column: 'customer_id', position: 1, refTable: 'customers', refColumn: 'id', updateRule: 'NO ACTION', deleteRule: 'CASCADE' },
    { schema: 'shop', table: 'customers', constraint: 'PRIMARY', kind: 'PRIMARY KEY', column: 'id', position: 1, refTable: null, refColumn: null, updateRule: null, deleteRule: null },
    { schema: 'shop', table: 'customers', constraint: 'uq_email', kind: 'UNIQUE', column: 'email', position: 1, refTable: null, refColumn: null, updateRule: null, deleteRule: null },
  ],
  checks: [{ schema: 'shop', table: 'customers', constraint: 'chk_email', clause: "(`email` like '%@%')" }],
  statistics: [
    { schema: 'shop', table: 'orders', index: 'idx_cust_id', nonUnique: 1, column: 'id', position: 2, type: 'BTREE' },
    { schema: 'shop', table: 'orders', index: 'idx_cust_id', nonUnique: 1, column: 'customer_id', position: 1, type: 'BTREE' },
    { schema: 'shop', table: 'customers', index: 'uq_email', nonUnique: 0, column: 'email', position: 1, type: 'BTREE' },
  ],
  triggers: [{ schema: 'shop', table: 'orders', name: 'orders_bi', timing: 'BEFORE', event: 'INSERT', statement: 'SET NEW.id = NEW.id' }],
};

describe('MySQL information_schema mapping', () => {
  const tables = mysqlTablesFromRows(rows);

  it('maps tables, comments and ordered columns', () => {
    expect(tables.map((t) => `${t.schema}.${t.name}`)).toEqual(['shop.customers', 'shop.orders']);
    expect(tables[0].comment).toBe('Clientes');
    expect(tables[1].comment).toBeNull();
    expect(tables[1].columns.map((c) => c.name)).toEqual(['id', 'customer_id']);
    expect(tables[0].columns[1]).toEqual({ name: 'email', type: 'varchar(120)', nullable: true, default: "'x'", comment: 'Correo' });
  });

  it('maps primary, unique, foreign and check constraints', () => {
    const [customers, orders] = tables;
    expect(customers.constraints.map((k) => [k.kind, k.columns])).toEqual([
      ['primary', ['id']],
      ['unique', ['email']],
      ['check', ['email']],
    ]);
    const fk = orders.constraints.find((k) => k.kind === 'foreign');
    expect(fk?.references).toEqual({ table: 'customers', columns: ['id'] });
    expect(fk?.definition).toBe('FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE CASCADE');
    expect(customers.constraints.find((k) => k.kind === 'check')?.definition).toBe("CHECK (`email` like '%@%')");
  });

  it('maps indexes (by sequence) and triggers', () => {
    const [, orders] = tables;
    expect(orders.indexes).toEqual([{ name: 'idx_cust_id', definition: 'CREATE INDEX idx_cust_id ON orders (customer_id, id)' }]);
    expect(orders.triggers[0].definition).toBe('BEFORE INSERT ON orders FOR EACH ROW SET NEW.id = NEW.id');
  });

  it('defaults the schema list to the connected database', () => {
    expect(mysqlSchemaList(['public'], 'shop')).toEqual(['shop']);
    expect(mysqlSchemaList(['a', 'b'], 'shop')).toEqual(['a', 'b']);
  });
});

function dockerReady(): boolean {
  try {
    if (spawnSync('docker', ['version', '--format', '{{.Server.Version}}'], { timeout: 10_000 }).status !== 0) return false;
    return execFileSync('docker', ['images', '-q', 'mysql:8'], { encoding: 'utf8', timeout: 10_000 }).trim() !== '';
  } catch {
    return false;
  }
}

describe.skipIf(!dockerReady())('extractSchema with a disposable mysql:8 container (real Docker)', () => {
  it('migrates and introspects', async () => {
    const repoDir = fs.mkdtempSync(path.join(os.tmpdir(), 'handover-mysql-'));
    try {
      fs.writeFileSync(
        path.join(repoDir, 'migrate.mjs'),
        `import mysql from '${pathToFileURL(path.join(import.meta.dirname, '..', 'node_modules', 'mysql2', 'promise.js')).href}';
const c = await mysql.createConnection(process.env.DATABASE_URL);
await c.query("CREATE TABLE customers (id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT, email VARCHAR(120) NOT NULL UNIQUE COMMENT 'Correo') COMMENT='Clientes'");
await c.query("CREATE TABLE orders (id BIGINT PRIMARY KEY, customer_id INT UNSIGNED NOT NULL, total DECIMAL(10,2) CHECK (total >= 0), CONSTRAINT fk_c FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE CASCADE, INDEX idx_c (customer_id))");
await c.end();
`,
      );
      fs.writeFileSync(path.join(repoDir, 'README.md'), 'x');
      const git = (...a: string[]) => execFileSync('git', a, { cwd: repoDir, stdio: 'ignore' });
      git('init'); git('config', 'user.email', 't@e.com'); git('config', 'user.name', 'T'); git('add', '.'); git('commit', '-m', 'i');
      const packageDir = path.join(repoDir, 'docs', 'handover');
      fs.mkdirSync(packageDir, { recursive: true });
      const config = schemaConfigSchema.parse({ engine: 'mysql', migrate: 'node migrate.mjs' });
      const { data } = await extractSchema({ packageDir, repoDir, config, locale: 'en' });
      expect(data.source).toMatchObject({ engine: 'mysql', dialect: 'mysql', method: 'container' });
      expect(data.tables.map((t) => t.name)).toEqual(['customers', 'orders']);
      expect(data.tables[0].comment).toBe('Clientes');
      expect(data.tables[1].constraints.find((k) => k.kind === 'foreign')?.references).toEqual({ table: 'customers', columns: ['id'] });
      expect(data.tables[1].constraints.some((k) => k.kind === 'check')).toBe(true);
    } finally {
      fs.rmSync(repoDir, { recursive: true, force: true });
    }
  }, 240_000);
});

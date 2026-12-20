import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { schemaConfigSchema } from '../src/manifest.js';
import { extractSchema, resolveSchemaEngine, SchemaError } from '../src/schema.js';

const fixtureDir = path.resolve(import.meta.dirname, 'fixtures', 'pglite-migrations');
const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
});

function makeRepo(): { repoDir: string; packageDir: string } {
  const repoDir = fs.mkdtempSync(path.join(os.tmpdir(), 'handover-pglite-'));
  tempDirs.push(repoDir);
  fs.cpSync(path.join(fixtureDir, 'migrations'), path.join(repoDir, 'migrations'), { recursive: true });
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

describe('schema.engine', () => {
  it('resolves the engine with backward compatibility', () => {
    expect(resolveSchemaEngine(schemaConfigSchema.parse({ migrate: 'x' }))).toBe('pglite');
    expect(resolveSchemaEngine(schemaConfigSchema.parse({ engine: 'postgres', migrate: 'x' }))).toBe('pglite');
    expect(resolveSchemaEngine(schemaConfigSchema.parse({ urlEnv: 'DB' }))).toBe('url');
    expect(resolveSchemaEngine(schemaConfigSchema.parse({ engine: 'docker', urlEnv: 'DB' }))).toBe('docker');
    expect(resolveSchemaEngine(schemaConfigSchema.parse({ engine: 'pglite' }))).toBe('pglite');
  });
});

describe('extractSchema with the pglite engine', () => {
  it('runs the project migration command against the embedded database and introspects it', async () => {
    const { repoDir, packageDir } = makeRepo();
    const config = schemaConfigSchema.parse({
      engine: 'pglite',
      migrate: `node "${path.join(fixtureDir, 'apply.mjs')}"`,
    });
    const { data } = await extractSchema({ packageDir, repoDir, config, locale: 'en' });
    expect(data.source.method).toBe('pglite');
    expect(data.tables.map((t) => t.name)).toEqual(['clientes', 'pedidos']);
    const clientes = data.tables[0];
    expect(clientes.comment).toBe('Clientes de la empresa.');
    expect(clientes.columns.find((c) => c.name === 'razon_social')).toMatchObject({
      type: 'character varying(200)',
      nullable: false,
      comment: 'Nombre legal.',
    });
    expect(clientes.columns.find((c) => c.name === 'id')?.default).toBe('gen_random_uuid()');
    expect(clientes.triggers.map((t) => t.name)).toEqual(['clientes_touch']);
    const pedidos = data.tables[1];
    expect(pedidos.constraints.find((k) => k.kind === 'foreign')?.references).toEqual({ table: 'clientes', columns: ['id'] });
    expect(pedidos.constraints.some((k) => k.kind === 'check')).toBe(true);
    expect(data.functions.map((f) => f.name)).toEqual(['touch_updated']);
    expect(data.functions[0].comment).toBe('Actualiza la marca de tiempo.');
    expect(fs.existsSync(path.join(packageDir, 'data', 'schema.json'))).toBe(true);
  }, 120_000);

  it('reports a failed migration with a hint to use docker or urlEnv', async () => {
    const { repoDir, packageDir } = makeRepo();
    const config = schemaConfigSchema.parse({ migrate: 'node -e "process.exit(3)"' });
    const err = await extractSchema({ packageDir, repoDir, config, locale: 'en' }).catch((e) => e);
    expect(err).toBeInstanceOf(SchemaError);
    expect(err.message).toContain('exit 3');
    expect(err.message).toContain('schema.engine: docker');
  }, 120_000);
});

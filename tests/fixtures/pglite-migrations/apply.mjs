// Fixture migration runner: applies ./migrations/*.sql in order using DATABASE_URL, like a project's own tool would.
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';

const dir = path.join(process.cwd(), 'migrations');
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 4 });
// Touch several pooled connections at once (migration tools commonly do).
await Promise.all([1, 2, 3, 4].map(() => pool.query('select 1')));
for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
  await pool.query(fs.readFileSync(path.join(dir, file), 'utf8'));
}
await pool.end();

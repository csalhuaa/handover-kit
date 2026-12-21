import path from 'node:path';
import type { MigrationFact } from './facts-types.js';
import { certain, markUncertain } from './facts-util.js';

interface Rule {
  re: RegExp;
  framework: string;
  /** Builds the group directory and the migration name from the regexp match and the file path. */
  pick: (m: RegExpExecArray, file: string) => { dir: string; name: string };
}

const IGNORED_BASENAME = /^(readme(\..*)?|__init__\.py|\.gitkeep|\.keep|migration_lock\.toml|.*\.(md|map|toml|lock|txt))$|\.d\.ts$/i;
const CODE_OR_SQL = '(?:sql|js|ts|cjs|mjs|py|rb|cs|java|kt|php|xml|yml|yaml)';

const RULES: Rule[] = [
  { re: /^((?:.*\/)?prisma\/migrations)\/([^/]+)\/[^/]+\.sql$/, framework: 'prisma', pick: (m) => ({ dir: m[1], name: m[2] }) },
  { re: /^((?:.*\/)?alembic\/versions)\/[^/]+\.py$/, framework: 'alembic', pick: (m, f) => ({ dir: m[1], name: path.posix.basename(f) }) },
  { re: /^((?:.*\/)?db\/migrate)\/[^/]+\.rb$/, framework: 'rails', pick: (m, f) => ({ dir: m[1], name: path.posix.basename(f) }) },
  { re: /^((?:.*\/)?db\/migration)\/[^/]+\.(sql|java|kt)$/, framework: 'flyway', pick: (m, f) => ({ dir: m[1], name: path.posix.basename(f) }) },
  { re: new RegExp(`^(?:.*/)?migrations/(?:.*/)?[^/]+\\.${CODE_OR_SQL}$`), framework: 'generic', pick: (_m, f) => ({ dir: path.posix.dirname(f), name: path.posix.basename(f) }) },
];

/** Number or version taken literally from the beginning of the name; null when it carries none. */
export function migrationNumber(name: string): string | null {
  let m = /^([VU])(\d+(?:[._]\d+)*)__/.exec(name);
  if (m) return `${m[1]}${m[2].replace(/_/g, '.')}`;
  m = /^(\d+)(?=[_.-]|$)/.exec(name);
  if (m) return m[1];
  return null;
}

function compareNumbers(a: string | null, b: string | null): number {
  if (a === null || b === null) return a === b ? 0 : a === null ? 1 : -1;
  const pa = a.replace(/^[VU]/, '').split('.').map((x) => BigInt(x));
  const pb = b.replace(/^[VU]/, '').split('.').map((x) => BigInt(x));
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] ?? 0n;
    const y = pb[i] ?? 0n;
    if (x !== y) return x < y ? -1 : 1;
  }
  return a.localeCompare(b);
}

/** Lists migration files grouped by directory, with the literal number of each and duplicates flagged. */
export function collectMigrations(files: string[], extraDirs: string[] = []): MigrationFact[] {
  const extras = extraDirs.map((d) => d.replace(/\\/g, '/').replace(/\/+$/, ''));
  const found: MigrationFact[] = [];
  for (const file of files) {
    const base = path.posix.basename(file);
    if (IGNORED_BASENAME.test(base)) continue;
    let dir: string | undefined;
    let name = base;
    let framework: string | undefined;
    const extra = extras.find((d) => file.startsWith(`${d}/`));
    if (extra) {
      dir = path.posix.dirname(file);
      framework = 'manifest';
    } else {
      for (const rule of RULES) {
        const m = rule.re.exec(file);
        if (!m) continue;
        const picked = rule.pick(m, file);
        dir = picked.dir;
        name = picked.name;
        framework = rule.framework;
        break;
      }
    }
    if (dir === undefined) continue;
    found.push({ dir, framework, number: migrationNumber(name), name, file, line: 1, ...certain() });
  }
  // Prisma lists the same folder once per file: keep one fact per folder.
  const unique = new Map<string, MigrationFact>();
  for (const f of found) {
    const key = `${f.dir}\0${f.name}`;
    if (!unique.has(key)) unique.set(key, f);
  }
  // golang-migrate style pairs (001_x.up.sql + 001_x.down.sql) are ONE migration: the up file, with its down file.
  const PAIR_RE = /^(.*)\.(up|down)\.([A-Za-z]+)$/i;
  const ups = new Map<string, MigrationFact>();
  for (const f of unique.values()) {
    const m = PAIR_RE.exec(f.name);
    if (m && m[2].toLowerCase() === 'up') ups.set(`${f.dir}\0${m[1]}\0${m[3].toLowerCase()}`, f);
  }
  const list: MigrationFact[] = [];
  for (const f of unique.values()) {
    const m = PAIR_RE.exec(f.name);
    if (m && m[2].toLowerCase() === 'down') {
      const up = ups.get(`${f.dir}\0${m[1]}\0${m[3].toLowerCase()}`);
      if (up) {
        up.down = f.file;
        continue;
      }
      markUncertain(f, 'migracion de reversion (.down) sin su .up en la misma carpeta', ['name']);
    }
    list.push(f);
  }
  const groups = new Map<string, MigrationFact[]>();
  for (const f of list) {
    if (f.number === null) continue;
    const key = `${f.dir}\0${f.number}`;
    groups.set(key, [...(groups.get(key) ?? []), f]);
  }
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    for (const f of group) {
      markUncertain(
        f,
        `el numero ${f.number} se repite en ${group.length} migraciones de ${f.dir}: ${group.map((g) => g.name).join(', ')}`,
        ['number'],
      );
    }
  }
  return list.sort((a, b) => a.dir.localeCompare(b.dir) || compareNumbers(a.number, b.number) || a.name.localeCompare(b.name));
}

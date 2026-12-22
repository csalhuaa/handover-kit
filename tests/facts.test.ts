import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { checkPackage } from '../src/check.js';
import { runCli, type CliIo } from '../src/commands.js';
import { renderFactsBlock } from '../src/facts-blocks.js';
import { classifySubject } from '../src/facts-changes.js';
import { isSecretName, redactCommand, valueLooksSecret } from '../src/facts-util.js';
import { buildFacts, extractFacts, loadFactsData, type FactsData } from '../src/facts.js';
import { loadPackage } from '../src/manifest.js';

const tempDirs: string[] = [];
afterEach(() => {
  while (tempDirs.length > 0) fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
});

function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function capture(): { io: CliIo; out: string[]; err: string[] } {
  const out: string[] = [];
  const err: string[] = [];
  return { io: { log: (m) => out.push(m), warn: (m) => out.push(m), error: (m) => err.push(m) }, out, err };
}

const SECRETS = [
  'supersecret123',
  'hunter2pw',
  'hunter2hunter2',
  'ghp_abcdefghijklmnopqrstuvwxyz0123',
  'abc123def456ghi789xyz',
  'topsecretvalue99',
];

const FIXTURE: Record<string, string> = {
  '.gitignore': 'node_modules/\ndocs/\n',
  '.env.example': [
    '# COMMENTED_VAR=1',
    'APP_PORT=3000',
    'DB_HOST=localhost',
    'DB_HOST=db.internal',
    'DB_PASSWORD=supersecret123',
    'SAFE_NAME=ghp_abcdefghijklmnopqrstuvwxyz0123',
    'URL_WITH_CREDS=postgres://user:hunter2pw@db:5432/app',
    'EMPTY=',
    'INTERP=${APP_PORT}/x',
    'export QUOTED="a value"',
    'PLAIN=hello',
    '',
  ].join('\n'),
  '.env.production.example': 'APP_PORT=8080\n',
  'base.yml': 'services:\n  dbbase:\n    image: postgres:15\n',
  'docker-compose.yml': [
    'x-common: &common',
    '  restart: unless-stopped',
    'services:',
    '  api:',
    '    <<: *common',
    '    image: "reg/api:${TAG:-latest}"',
    '    ports: ["8080:3000", "127.0.0.1:9229:9229/tcp", "${METRICS_PORT:-9100}:9100"]',
    '    volumes: ["./data:/data", "dbdata:/var/lib"]',
    '    depends_on:',
    '      db: { condition: service_healthy }',
    '    healthcheck:',
    '      test: ["CMD", "curl", "-f", "http://localhost:3000/health"]',
    '    environment:',
    '      DATABASE_URL: ${DATABASE_URL:?set DATABASE_URL}',
    '      JWT_SECRET: ${JWT_SECRET}',
    '      POSTGRES_PASSWORD: hunter2hunter2',
    '      PORT: ${APP_PORT:-3000}',
    '      NODE_ENV: production',
    '      WITH_DEFAULT: ${WITH_DEFAULT:-fallback}',
    '    env_file: [.env.example, ./missing.env]',
    '    user: "1000"',
    '  db:',
    '    image: postgres:16',
    '    extends: { file: base.yml, service: dbbase }',
    '  debug:',
    '    image: busybox',
    '    profiles: ["debug"]',
    '  # commented: { image: nope }',
    'volumes:',
    '  dbdata: {}',
    '',
  ].join('\n'),
  'docker-compose.override.yml': 'services:\n  api:\n    ports: ["9000:3000"]\n',
  'package.json': JSON.stringify(
    {
      name: 'root',
      private: true,
      workspaces: ['packages/*'],
      scripts: {
        build: 'tsc -b',
        test: 'vitest run',
        deploy: 'curl -H "Authorization: Bearer abc123def456ghi789xyz" https://x && API_TOKEN=topsecretvalue99 node run.js',
      },
    },
    null,
    2,
  ),
  'packages/web/package.json': JSON.stringify({ name: '@acme/web', scripts: { dev: 'vite', build: 'vite build' } }, null, 2),
  Makefile: '.PHONY: up\nVAR := 1\nup:\n\tdocker compose up -d\n\nclean: up\n\trm -rf dist\n%.o: %.c\n\tcc $<\n',
  'migrations/001_init.sql': 'select 1;',
  'migrations/001_other.sql': 'select 2;',
  'migrations/002_add.sql': 'select 3;',
  'db/migration/V1__a.sql': 'select 1;',
  'db/migration/V1_1__b.sql': 'select 1;',
  'prisma/migrations/20240101000000_init/migration.sql': 'select 1;',
  'prisma/migrations/migration_lock.toml': 'provider = "postgresql"',
  '.github/workflows/ci.yml': [
    'name: CI',
    'on: [push, pull_request]',
    'jobs:',
    '  test:',
    '    runs-on: ubuntu-latest',
    '    steps:',
    '      - uses: actions/checkout@v4',
    '      - name: Install',
    '        run: pnpm install',
    '      - name: Deploy',
    '        run: curl -u admin:topsecretvalue99 https://example.com',
    '',
  ].join('\n'),
  'src/app.ts': "const a = process.env.FOO_URL;\nconst b = process.env['BAR_URL'];\nconst c = process.env.APP_PORT;\n",
  'src/job.py': "import os\nx = os.environ.get('PY_VAR')\ny = os.getenv(\"OTHER_PY\")\n",
  'src/__tests__/skip.test.ts': 'process.env.ONLY_IN_TEST;',
};

const { 'docker-compose.override.yml': _override, ...NO_OVERRIDE } = FIXTURE;

function makeRepo(files: Record<string, string> = FIXTURE, extraManifest = ''): { repoDir: string; pkgDir: string } {
  const repoDir = fs.mkdtempSync(path.join(os.tmpdir(), 'handover-facts-'));
  tempDirs.push(repoDir);
  for (const [rel, content] of Object.entries(files)) {
    const abs = path.join(repoDir, rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, content, 'utf8');
  }
  git(repoDir, 'init');
  git(repoDir, 'config', 'user.email', 't@example.com');
  git(repoDir, 'config', 'user.name', 'T');
  git(repoDir, 'add', '.');
  git(repoDir, 'commit', '-m', 'init');
  const head = git(repoDir, 'rev-parse', 'HEAD');
  const pkgDir = path.join(repoDir, 'docs', 'handover');
  fs.mkdirSync(path.join(pkgDir, 'documents', 'manual-despliegue'), { recursive: true });
  fs.writeFileSync(
    path.join(pkgDir, 'handover.yaml'),
    `locale: es
delivery:
  codePrefix: TEST
  product: { name: "Demo", version: "1.0" }
  source: { repo: ../.., commit: "${head}", branch: main }
  client: { organization: "Client", representative: { name: "A", role: "B" } }
  approver: { name: "C", role: "D" }
  provider: { name: "Team", members: [] }
  dates: { delivery: 2026-12-19, signature: 2026-12-20 }
${extraManifest}documents:
  - { type: manual-despliegue, version: "1.0", status: draft }
`,
    'utf8',
  );
  fs.writeFileSync(
    path.join(pkgDir, 'documents', 'manual-despliegue', 'manual.md'),
    '# Manual\n\n## 1. Variables\n\n[[VARIABLES]]\n\n[[SERVICIOS]]\n\n[[MIGRACIONES]]\n\n[[SCRIPTS]]\n\n[[CAMBIOS]]\n',
    'utf8',
  );
  return { repoDir, pkgDir };
}

function commit(repoDir: string, message: string, file = 'touch.txt'): void {
  fs.mkdirSync(path.dirname(path.join(repoDir, file)), { recursive: true });
  fs.writeFileSync(path.join(repoDir, file), `${message}\n${Math.random()}`, 'utf8');
  git(repoDir, 'add', '.');
  git(repoDir, 'commit', '-m', message);
}

function facts(repoDir: string, pkgDir: string, extra: Partial<Parameters<typeof buildFacts>[0]> = {}): FactsData {
  return buildFacts({ packageDir: pkgDir, repoDir, locale: 'es', ...extra });
}

const env = (d: FactsData, name: string) => d.env.find((e) => e.name === name)!;

describe('facts: environment variables', () => {
  it('ignores commented variables and records provenance file:line', () => {
    const { repoDir, pkgDir } = makeRepo();
    const d = facts(repoDir, pkgDir);
    expect(d.env.find((e) => e.name === 'COMMENTED_VAR')).toBeUndefined();
    expect(env(d, 'PLAIN').origin).toEqual({ file: '.env.example', line: 11 });
    expect(env(d, 'QUOTED').example).toBe('a value');
    expect(env(d, 'EMPTY').hasExample).toBe(false);
  });

  it('flags duplicates with different values as uncertain and stores neither value', () => {
    const { repoDir, pkgDir } = makeRepo();
    const host = env(facts(repoDir, pkgDir), 'DB_HOST');
    expect(host.uncertain).toBe(true);
    expect(host.uncertainFields).toEqual(expect.arrayContaining(['default', 'example']));
    expect(host.example).toBeUndefined();
    expect(host.reasons.join(' ')).toMatch(/valores distintos/);
    expect(host.reasons.join(' ')).toContain('.env.example:3');
    expect(host.reasons.join(' ')).toContain('.env.example:4');
  });

  it('a value that differs between .env.example and .env.production.example is uncertain, not guessed', () => {
    const { repoDir, pkgDir } = makeRepo();
    const port = env(facts(repoDir, pkgDir), 'APP_PORT');
    expect(port.uncertain).toBe(true);
    expect(port.example).toBeUndefined();
  });

  it('${X:-default} keeps the literal fallback; ${X:?err} is required; derived values are uncertain', () => {
    const { repoDir, pkgDir } = makeRepo();
    const d = facts(repoDir, pkgDir);
    const wd = env(d, 'WITH_DEFAULT');
    expect(wd.hasDefault).toBe('yes');
    expect(wd.default).toBe('fallback');
    expect(wd.required).toBe('no');
    expect(wd.services).toContain('api');
    const db = env(d, 'DATABASE_URL');
    expect(db.required).toBe('yes');
    expect(db.sources.some((s) => s.requiredMarker)).toBe(true);
    // PORT: ${APP_PORT:-3000} takes its value from another variable: not a confident value.
    const port = env(d, 'PORT');
    expect(port.uncertain).toBe(true);
    expect(port.uncertainFields).toContain('default');
    expect(port.default).toBeUndefined();
    expect(env(d, 'NODE_ENV').default).toBe('production');
    // interpolated value in an env file
    const interp = env(d, 'INTERP');
    expect(interp.uncertain).toBe(true);
    expect(interp.uncertainFields).toContain('example');
    expect(interp.example).toBeUndefined();
  });

  it('nested fallbacks are not stored as defaults; required in one file but defaulted in another is uncertain', () => {
    const { repoDir, pkgDir } = makeRepo({
      ...FIXTURE,
      'infra/docker-compose.yml': 'services:\n  s:\n    image: x\n    environment:\n      CORS: ${CORS:-https://${DOMAIN}}\n      DB_NAME: gruta\n',
      'infra/prod/docker-compose.yml': 'services:\n  s:\n    image: x\n    environment:\n      DB_NAME: ${DB_NAME:?set it}\n',
    });
    const d = facts(repoDir, pkgDir);
    const cors = env(d, 'CORS');
    expect(cors.default).toBeUndefined();
    expect(cors.uncertainFields).toContain('default');
    expect(cors.reasons.join(' ')).toContain('${CORS:-https://${DOMAIN}');
    // the inner reference is still seen
    expect(env(d, 'DOMAIN').sources.some((s) => s.file === 'infra/docker-compose.yml')).toBe(true);
    const db = env(d, 'DB_NAME');
    expect(db.required).toBe('yes');
    expect(db.uncertainFields).toContain('required');
    const res = renderFactsBlock('VARIABLES', undefined, d, 'es', '[[VARIABLES]]')!;
    if (!res.ok) throw new Error(res.error);
    expect(res.table.rows.find((r) => r[0] === 'DB_NAME')![2]).toBe('[por confirmar]');
  });

  it('a pass-through without default is "no-default", not claimed as mandatory', () => {
    const { repoDir, pkgDir } = makeRepo();
    const d = facts(repoDir, pkgDir);
    expect(env(d, 'JWT_SECRET').required).toBe('no-default');
    expect(env(d, 'JWT_SECRET').hasDefault).toBe('no');
  });

  it('links env_file variables to the service and tracks an unreadable env_file', () => {
    const { repoDir, pkgDir } = makeRepo();
    const d = facts(repoDir, pkgDir);
    expect(env(d, 'PLAIN').services).toContain('api');
    const api = d.services.find((s) => s.name === 'api' && s.file === 'docker-compose.yml')!;
    expect(api.envFiles.find((e) => e.path === './missing.env')!.resolved).toBeNull();
    expect(api.envFiles.find((e) => e.path === '.env.example')!.resolved).toBe('.env.example');
  });

  it('heuristic code reads are flagged, skip test files, and can be switched off', () => {
    const { repoDir, pkgDir } = makeRepo();
    const d = facts(repoDir, pkgDir);
    const foo = env(d, 'FOO_URL');
    expect(foo.codeOnly).toBe(true);
    expect(foo.heuristic).toBe(true);
    expect(foo.sources[0]).toMatchObject({ type: 'code-read', file: 'src/app.ts', line: 1, heuristic: true });
    expect(env(d, 'BAR_URL').origin.line).toBe(2);
    expect(env(d, 'PY_VAR').codeOnly).toBe(true);
    expect(env(d, 'OTHER_PY').codeOnly).toBe(true);
    expect(d.env.find((e) => e.name === 'ONLY_IN_TEST')).toBeUndefined();
    expect(env(d, 'APP_PORT').codeOnly).toBe(false);
    const off = facts(repoDir, pkgDir, { config: { codeEnv: false } });
    expect(off.env.find((e) => e.name === 'FOO_URL')).toBeUndefined();
  });
});

describe('facts: secrets are never stored', () => {
  it('hides values of secret-looking names and values; no secret string lands in facts.json', () => {
    const { repoDir, pkgDir } = makeRepo();
    const { outPath, data } = extractFacts({ packageDir: pkgDir, repoDir, locale: 'es' });
    const raw = fs.readFileSync(outPath, 'utf8');
    for (const secret of SECRETS) expect(raw, secret).not.toContain(secret);
    const pw = env(data, 'DB_PASSWORD');
    expect(pw.secret).toBe(true);
    expect(pw.secretReason).toBe('name');
    expect(pw.example).toBeUndefined();
    expect(pw.hasExample).toBe(true);
    expect(env(data, 'SAFE_NAME').secret).toBe(true);
    expect(env(data, 'SAFE_NAME').secretReason).toBe('value');
    expect(env(data, 'URL_WITH_CREDS').secret).toBe(true);
    const cp = env(data, 'POSTGRES_PASSWORD');
    expect(cp.secret).toBe(true);
    expect(cp.hasDefault).toBe('yes');
    expect(cp.default).toBeUndefined();
  });

  it('renders secrets as (valor oculto), never the value', () => {
    const { repoDir, pkgDir } = makeRepo();
    const d = facts(repoDir, pkgDir);
    const res = renderFactsBlock('VARIABLES', undefined, d, 'es', '[[VARIABLES]]')!;
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const text = JSON.stringify(res.table);
    for (const secret of SECRETS) expect(text).not.toContain(secret);
    expect(res.table.rows.find((r) => r[0] === 'DB_PASSWORD')![4]).toBe('(valor oculto)');
  });

  it('detects secret names and values and redacts commands', () => {
    expect(isSecretName('MY_API_KEY')).toBe(true);
    expect(isSecretName('PORT')).toBe(false);
    expect(valueLooksSecret('ghp_abcdefghijklmnopqrstuvwxyz0123')).toBe(true);
    expect(valueLooksSecret('postgres://u:pw@h/db')).toBe(true);
    expect(valueLooksSecret('localhost')).toBe(false);
    expect(redactCommand('API_TOKEN=abc123 node x.js')).toBe('API_TOKEN=*** node x.js');
    expect(redactCommand('curl -H "Authorization: Bearer abc123def456ghi789xyz"')).not.toContain('abc123def456ghi789xyz');
    expect(redactCommand('mysql --password hunter2 -u root')).not.toContain('hunter2');
  });
});

describe('facts: compose services', () => {
  it('reads anchors/merge keys, ports, volumes, depends_on condition, healthcheck and user', () => {
    const { repoDir, pkgDir } = makeRepo();
    const api = facts(repoDir, pkgDir).services.find((s) => s.name === 'api' && s.file === 'docker-compose.yml')!;
    expect(api.restart).toBe('unless-stopped');
    expect(api.ports.slice(0, 2)).toEqual([
      { raw: '8080:3000', host: '8080', container: '3000' },
      { raw: '127.0.0.1:9229:9229/tcp', host: '127.0.0.1:9229', container: '9229', protocol: 'tcp' },
    ]);
    expect(api.volumes.map((v) => v.raw)).toEqual(['./data:/data', 'dbdata:/var/lib']);
    expect(api.dependsOn).toEqual([{ service: 'db', condition: 'service_healthy' }]);
    expect(api.healthcheck.present).toBe(true);
    expect(api.healthcheck.test).toContain('curl -f http://localhost:3000/health');
    expect(api.user).toBe('1000');
    expect(api.line).toBe(4);
    expect(api.environmentKeys).toContain('NODE_ENV');
  });

  it('marks interpolated image and ports uncertain only in those fields', () => {
    const { repoDir, pkgDir } = makeRepo(NO_OVERRIDE);
    const api = facts(repoDir, pkgDir).services.find((s) => s.name === 'api' && s.file === 'docker-compose.yml')!;
    expect(api.uncertain).toBe(true);
    expect(api.uncertainFields).toEqual(expect.arrayContaining(['image', 'ports']));
    expect(api.uncertainFields).not.toContain('healthcheck');
  });

  it('extends makes every value field uncertain; profiles flag the service; two files in one directory are uncertain', () => {
    const { repoDir, pkgDir } = makeRepo();
    const d = facts(repoDir, pkgDir);
    const db = d.services.find((s) => s.name === 'db')!;
    expect(db.uncertain).toBe(true);
    expect(db.uncertainFields).toEqual(expect.arrayContaining(['image', 'ports', 'volumes', 'dependsOn', 'healthcheck', 'restart', 'user']));
    expect(db.reasons.join(' ')).toMatch(/extends/);
    const dbg = d.services.find((s) => s.name === 'debug')!;
    expect(dbg.profiles).toEqual(['debug']);
    expect(dbg.uncertain).toBe(true);
    const apis = d.services.filter((s) => s.name === 'api');
    expect(apis).toHaveLength(2);
    expect(apis.every((s) => s.reasons.join(' ').includes('varios archivos compose'))).toBe(true);
    expect(d.source.composeFiles).toEqual(expect.arrayContaining(['docker-compose.yml', 'docker-compose.override.yml']));
  });

  it('reports a compose file that is not valid YAML instead of skipping it silently', () => {
    const { repoDir, pkgDir } = makeRepo({ ...FIXTURE, 'bad/compose.yml': 'services:\n  a: [unclosed\n' });
    expect(facts(repoDir, pkgDir).source.problems.join(' ')).toContain('bad/compose.yml');
  });
});

describe('facts: scripts, migrations, CI', () => {
  it('lists scripts of every workspace and makefile targets, redacting secrets', () => {
    const { repoDir, pkgDir } = makeRepo();
    const d = facts(repoDir, pkgDir);
    const names = d.scripts.map((s) => `${s.kind}:${s.workspace ?? ''}:${s.name}`);
    expect(names).toEqual(expect.arrayContaining(['npm:root:build', 'npm:@acme/web:dev', 'npm:@acme/web:build', 'make::up', 'make::clean']));
    expect(names.some((n) => n.includes('%'))).toBe(false);
    const up = d.scripts.find((s) => s.kind === 'make' && s.name === 'up')!;
    expect(up.command).toBe('docker compose up -d');
    expect(up.line).toBe(3);
    const deploy = d.scripts.find((s) => s.name === 'deploy')!;
    expect(deploy.command).not.toContain('abc123def456ghi789xyz');
    expect(deploy.command).not.toContain('topsecretvalue99');
    expect(d.scripts.find((s) => s.name === 'build' && s.workspace === 'root')!.line).toBe(8);
  });

  it('flags duplicate migration numbers (not up/down pairs) and keeps order and provenance', () => {
    const { repoDir, pkgDir } = makeRepo({
      ...FIXTURE,
      'infra/migrations/001_a.up.sql': '',
      'infra/migrations/001_a.down.sql': '',
      'infra/migrations/002_b.up.sql': '',
    });
    const m = facts(repoDir, pkgDir).migrations;
    const dup = m.filter((x) => x.dir === 'migrations' && x.number === '001');
    expect(dup).toHaveLength(2);
    expect(dup.every((x) => x.uncertain && x.uncertainFields.includes('number'))).toBe(true);
    expect(m.find((x) => x.name === '002_add.sql')!.uncertain).toBe(false);
    expect(m.filter((x) => x.dir === 'infra/migrations').some((x) => x.uncertain)).toBe(false);
    // up/down pairs are ONE migration each (the up file, with its down path)
    const infra = m.filter((x) => x.dir === 'infra/migrations');
    expect(infra.map((x) => x.name)).toEqual(['001_a.up.sql', '002_b.up.sql']);
    expect(infra[0]).toMatchObject({ file: 'infra/migrations/001_a.up.sql', down: 'infra/migrations/001_a.down.sql' });
    expect(infra[1].down).toBeUndefined();
    expect(m.filter((x) => x.dir === 'migrations').map((x) => x.name)).toEqual(['001_init.sql', '001_other.sql', '002_add.sql']);
    expect(m.filter((x) => x.dir === 'db/migration').map((x) => x.number)).toEqual(['V1', 'V1.1']);
    const prisma = m.filter((x) => x.dir === 'prisma/migrations');
    expect(prisma).toHaveLength(1);
    expect(prisma[0].name).toBe('20240101000000_init');
  });

  it('a lone .down is its own uncertain migration; duplicate numbers are reported once per migration', () => {
    const { repoDir, pkgDir } = makeRepo({
      ...FIXTURE,
      'db/migrations/001_a.up.sql': '',
      'db/migrations/001_a.down.sql': '',
      'db/migrations/002_x.up.sql': '',
      'db/migrations/002_x.down.sql': '',
      'db/migrations/002_y.up.sql': '',
      'db/migrations/002_y.down.sql': '',
      'db/migrations/003_lone.down.sql': '',
    });
    const m = facts(repoDir, pkgDir).migrations.filter((x) => x.dir === 'db/migrations');
    expect(m.map((x) => x.name)).toEqual(['001_a.up.sql', '002_x.up.sql', '002_y.up.sql', '003_lone.down.sql']);
    expect(m.filter((x) => x.reasons.some((r) => r.includes('se repite'))).map((x) => x.name)).toEqual(['002_x.up.sql', '002_y.up.sql']);
    const lone = m[3];
    expect(lone.uncertain).toBe(true);
    expect(lone.reasons.join(' ')).toContain('sin su .up');
    const res = renderFactsBlock('MIGRACIONES', undefined, facts(repoDir, pkgDir), 'es', '[[MIGRACIONES]]')!;
    if (!res.ok) throw new Error(res.error);
    expect(res.table.headers.at(-1)).toBe('Reversión');
    expect(res.table.rows.find((r) => r[2] === '001_a.up.sql')!.at(-1)).toBe('Sí');
  });

  it('reads GitHub Actions jobs and step names, redacting run lines', () => {
    const { repoDir, pkgDir } = makeRepo();
    const job = facts(repoDir, pkgDir).ci[0];
    expect(job).toMatchObject({ system: 'github-actions', id: 'test', runsOn: 'ubuntu-latest', file: '.github/workflows/ci.yml', line: 4 });
    expect(job.triggers).toEqual(['push', 'pull_request']);
    expect(job.steps.map((s) => s.name ?? s.uses)).toEqual(['actions/checkout@v4', 'Install', 'Deploy']);
    expect(JSON.stringify(job)).not.toContain('topsecretvalue99');
  });
});

describe('facts: changes', () => {
  it('classifies Conventional Commits, keeps the rest untouched and parses PR numbers', () => {
    expect(classifySubject('feat(api): add x (#12)')).toEqual({ type: 'feat', scope: 'api', breaking: false, prs: [12] });
    expect(classifySubject('perf!: faster')).toMatchObject({ type: 'perf', breaking: true });
    expect(classifySubject('security: patch (#3) and #4')).toMatchObject({ type: 'security', prs: [3, 4] });
    expect(classifySubject('Update readme')).toEqual({ type: 'other', breaking: false, prs: [] });
    expect(classifySubject('ci: tweak')).toMatchObject({ type: 'other' });
    expect(classifySubject('Feature: not a conventional type').type).toBe('other');
  });

  it('previousCommit: root lists the whole history up to the delivered commit without uncertainty', () => {
    const { repoDir, pkgDir } = makeRepo();
    commit(repoDir, 'feat: second', 'a.txt');
    commit(repoDir, 'fix: third', 'b.txt');
    commit(repoDir, 'feat: after the delivered one', 'c.txt');
    const to = git(repoDir, 'rev-parse', 'HEAD~1');
    const d = facts(repoDir, pkgDir, { sourceCommit: to, previousCommit: 'root' });
    expect(d.changes).toMatchObject({ from: null, fromSource: 'root', to, uncertain: false, truncated: false, reasons: [] });
    expect(d.changes.commits.map((c) => c.subject)).toEqual(['fix: third', 'feat: second', 'init']);
    const blocks = renderFactsBlock('CAMBIOS', undefined, d, 'es', '[[CAMBIOS]]')!;
    expect(blocks.ok && blocks.table.notices).toEqual([]);
    // The same facts without `root` and without tags stay uncertain.
    expect(facts(repoDir, pkgDir, { sourceCommit: to }).changes).toMatchObject({ fromSource: 'none', uncertain: true });
  });

  it('cuts a long [[CAMBIOS]] list at max= (default 60) with a closing row', () => {
    const { repoDir, pkgDir } = makeRepo();
    for (let i = 0; i < 64; i++) commit(repoDir, `feat: change ${i}`, `f${i}.txt`);
    const to = git(repoDir, 'rev-parse', 'HEAD');
    const d = facts(repoDir, pkgDir, { sourceCommit: to, previousCommit: 'root' });
    const def = renderFactsBlock('CAMBIOS', undefined, d, 'es', '[[CAMBIOS]]')!;
    if (!def.ok) throw new Error(def.error);
    // 65 commits (64 + init): 60 rows plus the closing row.
    expect(def.table.rows).toHaveLength(61);
    expect(def.table.rows[60][1]).toBe(`y 5 cambios más; lista completa: git log ${to.slice(0, 7)}`);
    const five = renderFactsBlock('CHANGES', 'max=5', d, 'en', '[[CHANGES max=5]]')!;
    if (!five.ok) throw new Error(five.error);
    expect(five.table.rows).toHaveLength(6);
    expect(five.table.rows[5][1]).toBe(`and 60 more changes; full list: git log ${to.slice(0, 7)}`);
    const all = renderFactsBlock('CAMBIOS', 'max=200', d, 'es', '[[CAMBIOS max=200]]')!;
    expect(all.ok && all.table.rows).toHaveLength(65);
    expect(renderFactsBlock('CAMBIOS', 'max=0', d, 'es', 'x')).toMatchObject({ ok: false });
  });

  it('lists commits between delivery.previousCommit and source.commit grouped by type', () => {
    const { repoDir, pkgDir } = makeRepo();
    const prev = git(repoDir, 'rev-parse', 'HEAD');
    commit(repoDir, 'feat(api): add thing (#12)', 'a.txt');
    commit(repoDir, 'fix: repair thing', 'b.txt');
    commit(repoDir, 'Random message without type', 'c.txt');
    commit(repoDir, 'chore(deps): bump', 'd.txt');
    const to = git(repoDir, 'rev-parse', 'HEAD');
    const d = facts(repoDir, pkgDir, { sourceCommit: to, previousCommit: prev });
    expect(d.changes).toMatchObject({ from: prev, fromSource: 'manifest', to, uncertain: false, truncated: false });
    expect(d.changes.commits.map((c) => [c.type, c.subject]).sort()).toEqual(
      [
        ['chore', 'chore(deps): bump'],
        ['other', 'Random message without type'],
        ['fix', 'fix: repair thing'],
        ['feat', 'feat(api): add thing (#12)'],
      ].sort(),
    );
    const res = renderFactsBlock('CAMBIOS', 'tipos=feat,fix', d, 'es', '[[CAMBIOS tipos=feat,fix]]')!;
    if (!res.ok) throw new Error(res.error);
    expect(res.table.rows.map((r) => r[0])).toEqual(['feat', 'fix']);
    expect(res.table.rows[0]).toEqual(['feat', 'feat(api): add thing (#12)', expect.stringMatching(/^[0-9a-f]{7}$/), '#12']);
  });

  it('falls back to the last tag, and is uncertain when there is no base at all', () => {
    const { repoDir, pkgDir } = makeRepo();
    expect(facts(repoDir, pkgDir).changes).toMatchObject({ from: null, fromSource: 'none', uncertain: true, commits: [] });
    git(repoDir, 'tag', 'v1.0');
    commit(repoDir, 'fix: after tag', 'e.txt');
    const d = facts(repoDir, pkgDir);
    expect(d.changes).toMatchObject({ fromSource: 'tag', tag: 'v1.0', uncertain: false });
    expect(d.changes.commits.map((c) => c.subject)).toEqual(['fix: after tag']);
    const bad = facts(repoDir, pkgDir, { previousCommit: 'nonexistent-ref' });
    expect(bad.changes.uncertain).toBe(true);
    expect(bad.changes.reasons.join(' ')).toContain('nonexistent-ref');
  });
});

describe('facts blocks', () => {
  it('renders [por confirmar] for uncertain fields and emits a notice with the reason', () => {
    const { repoDir, pkgDir } = makeRepo();
    const d = facts(repoDir, pkgDir);
    const res = renderFactsBlock('VARIABLES', undefined, d, 'es', '[[VARIABLES]]')!;
    if (!res.ok) throw new Error(res.error);
    const host = res.table.rows.find((r) => r[0] === 'DB_HOST')!;
    expect(host[3]).toBe('[por confirmar]');
    expect(host[4]).toBe('[por confirmar]');
    expect(res.table.notices.join('\n')).toMatch(/DB_HOST.*\[por confirmar\].*valores distintos/);
    const plain = res.table.rows.find((r) => r[0] === 'PLAIN')!;
    expect(plain.includes('[por confirmar]')).toBe(false);
    expect(plain[4]).toBe('hello');
    expect(res.table.rows.some((r) => r[0].startsWith('FOO_URL'))).toBe(false);
    const withCode = renderFactsBlock('VARIABLES', 'codigo=si', d, 'es', '[[VARIABLES codigo=si]]')!;
    expect(withCode.ok && withCode.table.rows.some((r) => r[0] === 'FOO_URL (heurístico)')).toBe(true);
  });

  it('filters by servicio and requeridas, adds Origen, rejects invalid arguments and unknown services', () => {
    const { repoDir, pkgDir } = makeRepo();
    const d = facts(repoDir, pkgDir);
    const svc = renderFactsBlock('VARIABLES', 'servicio=api origen=si', d, 'es', '[[VARIABLES servicio=api origen=si]]')!;
    if (!svc.ok) throw new Error(svc.error);
    expect(svc.table.headers.at(-1)).toBe('Origen');
    expect(svc.table.rows.map((r) => r[0])).toEqual(expect.arrayContaining(['NODE_ENV', 'WITH_DEFAULT', 'PLAIN']));
    expect(svc.table.rows.find((r) => r[0] === 'NODE_ENV')!.at(-1)).toMatch(/^docker-compose\.yml:\d+/);
    expect(svc.table.notices.join(' ')).toContain('missing.env');
    const req = renderFactsBlock('VARIABLES', 'requeridas', d, 'es', '[[VARIABLES requeridas]]')!;
    if (!req.ok) throw new Error(req.error);
    expect(req.table.rows.map((r) => r[0])).toEqual(expect.arrayContaining(['DATABASE_URL', 'JWT_SECRET']));
    expect(req.table.rows.map((r) => r[0])).not.toContain('PLAIN');
    expect(renderFactsBlock('VARIABLES', 'servicio=nope', d, 'es', 'x')).toMatchObject({ ok: false });
    expect(renderFactsBlock('VARIABLES', 'bogus=1', d, 'es', 'x')).toMatchObject({ ok: false });
    expect(renderFactsBlock('CAMBIOS', 'tipos=unknown', d, 'es', 'x')).toMatchObject({ ok: false });
    expect(renderFactsBlock('SERVICIOS', 'extra', d, 'es', 'x')).toMatchObject({ ok: false });
  });

  it('services table marks uncertain cells and disambiguates repeated names by file', () => {
    const { repoDir, pkgDir } = makeRepo();
    const res = renderFactsBlock('SERVICIOS', 'origen=si', facts(repoDir, pkgDir), 'es', '[[SERVICIOS origen=si]]')!;
    if (!res.ok) throw new Error(res.error);
    // api is defined in docker-compose.yml and docker-compose.override.yml: both rows name their file and are uncertain.
    expect(res.table.rows.find((r) => r[0] === 'api (docker-compose.yml)')!.slice(1, 7).every((c) => c === '[por confirmar]')).toBe(true);
    expect(res.table.rows.some((r) => r[0] === 'api (docker-compose.override.yml)')).toBe(true);
    expect(res.table.notices.join('\n')).toMatch(/api \(docker-compose\.yml:4\).*varios archivos compose/);
    // without the override, only the interpolated fields are replaced
    const single = makeRepo(NO_OVERRIDE);
    const one = renderFactsBlock('SERVICIOS', 'origen=si', facts(single.repoDir, single.pkgDir), 'es', '[[SERVICIOS origen=si]]')!;
    if (!one.ok) throw new Error(one.error);
    const apiRow = one.table.rows.find((r) => r[0] === 'api')!;
    expect(apiRow[1]).toBe('[por confirmar]');
    expect(apiRow[2]).toBe('[por confirmar]');
    expect(apiRow[5]).toContain('curl');
    const dbRow = res.table.rows.find((r) => r[0] === 'db')!;
    expect(dbRow.slice(1, 7).every((c) => c === '[por confirmar]')).toBe(true);
    expect(res.table.rows.find((r) => r[0].startsWith('debug'))![0]).toContain('[por confirmar]');
  });

  it('migrations table shows the literal number, or [por confirmar] for duplicates', () => {
    const { repoDir, pkgDir } = makeRepo();
    const res = renderFactsBlock('MIGRACIONES', 'origen=si', facts(repoDir, pkgDir), 'es', '[[MIGRACIONES origen=si]]')!;
    if (!res.ok) throw new Error(res.error);
    expect(res.table.rows.find((r) => r[2] === '001_init.sql')![1]).toBe('[por confirmar]');
    expect(res.table.rows.find((r) => r[2] === '002_add.sql')![1]).toBe('002');
  });

  it('without facts.json the blocks render an empty table (check reports the missing data)', () => {
    expect(renderFactsBlock('SERVICIOS', undefined, undefined, 'es', '[[SERVICIOS]]')).toMatchObject({ ok: true, table: { rows: [] } });
  });
});

describe('facts in the CLI, sync, check and context', () => {
  it('extract facts writes data/facts.json and lists ambiguous facts', async () => {
    const { pkgDir } = makeRepo();
    const a = capture();
    expect(await runCli(['extract', 'facts', '--dir', pkgDir], { io: a.io })).toBe(0);
    const text = a.out.join('\n');
    expect(text).toMatch(/variables.*servicios.*scripts.*migraciones/);
    expect(text).toContain('Hechos ambiguos');
    expect(text).toContain('DB_HOST');
    expect(loadFactsData(pkgDir)!.extractor).toBe('facts');
  });

  it('sync extracts facts, reports them up to date, and re-extracts when the commit changes', async () => {
    const { repoDir, pkgDir } = makeRepo();
    const a = capture();
    await runCli(['sync', '--only', 'facts', '--dir', pkgDir], { io: a.io });
    expect(a.out.join('\n')).toContain('facts: extraído');
    expect(fs.existsSync(path.join(pkgDir, 'data', 'facts.json'))).toBe(true);
    const b = capture();
    await runCli(['sync', '--only', 'facts', '--dir', pkgDir], { io: b.io });
    expect(b.out.join('\n')).toContain('facts: al día');
    commit(repoDir, 'feat: x', 'src/new.ts');
    const c = capture();
    await runCli(['sync', '--only', 'facts', '--dir', pkgDir], { io: c.io });
    expect(c.out.join('\n')).toContain('facts: extraído');
  });

  it('check: missing facts when a document uses the blocks, ambiguity warning, stale commit error', async () => {
    const { repoDir, pkgDir } = makeRepo();
    let result = await checkPackage({ pkg: loadPackage(pkgDir), final: false });
    expect(result.issues.find((i) => i.code === 'facts-missing')).toMatchObject({ level: 'warning', area: 'facts' });
    const final = await checkPackage({ pkg: loadPackage(pkgDir), final: true });
    expect(final.issues.find((i) => i.code === 'facts-missing')).toMatchObject({ level: 'error' });

    extractFacts({ packageDir: pkgDir, repoDir, locale: 'es' });
    result = await checkPackage({ pkg: loadPackage(pkgDir), final: false });
    expect(result.issues.find((i) => i.code === 'facts-missing')).toBeUndefined();
    expect(result.issues.find((i) => i.code === 'facts-uncertain')).toMatchObject({ level: 'warning' });
    expect(result.issues.find((i) => i.area === 'facts' && i.code === 'data-commit-mismatch')).toBeUndefined();

    // The code changes after the extraction and the delivery moves to the new commit.
    commit(repoDir, 'feat: later', 'src/later.ts');
    const head = git(repoDir, 'rev-parse', 'HEAD');
    const manifest = path.join(pkgDir, 'handover.yaml');
    fs.writeFileSync(manifest, fs.readFileSync(manifest, 'utf8').replace(/commit: "[0-9a-f]+"/, `commit: "${head}"`), 'utf8');
    result = await checkPackage({ pkg: loadPackage(pkgDir), final: false });
    expect(result.issues.find((i) => i.area === 'facts' && i.code === 'data-commit-mismatch')).toMatchObject({ level: 'error' });
  });

  it('lint expands the blocks and reports ambiguous facts as warnings with the reason, not as errors', async () => {
    const { repoDir, pkgDir } = makeRepo(NO_OVERRIDE);
    extractFacts({ packageDir: pkgDir, repoDir, locale: 'es' });
    const a = capture();
    await runCli(['lint', 'manual-despliegue', '--dir', pkgDir], { io: a.io });
    const text = [...a.out, ...a.err].join('\n');
    expect(text).toContain('facts-uncertain');
    expect(text).toMatch(/DB_HOST.*valores distintos/);
    expect(text).not.toContain('invalid-block');
    expect(text).not.toMatch(/Bloque desconocido|unknown block/i);
  });

  it('context prints a compact summary with the index disclaimer and uncertain facts, and writes data/context.md', async () => {
    const { pkgDir } = makeRepo();
    const a = capture();
    expect(await runCli(['context', '--dir', pkgDir], { io: a.io })).toBe(0);
    expect(a.out[0]).toContain('No existe data/facts.json');
    const text = a.out.at(-1)!;
    expect(text.split('\n').length).toBeLessThan(150);
    expect(text).toContain('ÍNDICE');
    expect(text).toContain('NO un sustituto de leer el código');
    expect(text).toContain('Por confirmar');
    expect(text).toContain('DB_HOST');
    expect(text).toContain('[[VARIABLES]]');
    expect(text).toContain('Demo v1.0');
    for (const secret of SECRETS) expect(text).not.toContain(secret);
    expect(fs.readFileSync(path.join(pkgDir, 'data', 'context.md'), 'utf8').trim()).toBe(text.trim());
  });
});

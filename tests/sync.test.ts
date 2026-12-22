import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkPackage } from '../src/check.js';
import { runCli, type CliIo } from '../src/commands.js';
import { loadPackage } from '../src/manifest.js';
import { detectMigrateCommand } from '../src/sync.js';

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

function setup(extraYaml = '', extraFiles: Record<string, string> = {}): { repoDir: string; pkgDir: string } {
  const repoDir = fs.mkdtempSync(path.join(os.tmpdir(), 'handover-sync-'));
  tempDirs.push(repoDir);
  fs.cpSync(path.resolve('tests/fixtures/deps/npm'), repoDir, { recursive: true });
  for (const [name, content] of Object.entries(extraFiles)) {
    fs.writeFileSync(path.join(repoDir, name), content, 'utf8');
  }
  fs.writeFileSync(path.join(repoDir, '.gitignore'), 'node_modules/\ndocs/\n', 'utf8');
  git(repoDir, 'init');
  git(repoDir, 'config', 'user.email', 't@example.com');
  git(repoDir, 'config', 'user.name', 'T');
  git(repoDir, 'add', '.');
  git(repoDir, 'commit', '-m', 'init');
  const commit = git(repoDir, 'rev-parse', 'HEAD');
  const pkgDir = path.join(repoDir, 'docs', 'handover');
  fs.mkdirSync(pkgDir, { recursive: true });
  fs.writeFileSync(
    path.join(pkgDir, 'handover.yaml'),
    `locale: en
delivery:
  codePrefix: TEST
  product: { name: "Demo", version: "1.0" }
  source: { repo: ../.., commit: "${commit}", branch: main }
  client: { organization: "Client", representative: { name: "A", role: "B" } }
  approver: { name: "C", role: "D" }
  provider: { name: "Team", members: [] }
  dates: { delivery: 2026-12-19, signature: 2026-12-20 }
${extraYaml}documents:
  - { type: dependencias-licencias, version: "1.0", status: draft }
`,
    'utf8',
  );
  return { repoDir, pkgDir };
}

const depsFile = (pkgDir: string) => path.join(pkgDir, 'data', 'dependencies.json');

describe('handover sync', () => {
  it('extracts dependencies when missing, then reports up to date', async () => {
    const { pkgDir } = setup();
    const a = capture();
    expect(await runCli(['sync', '--dir', pkgDir], { io: a.io })).toBe(0);
    expect(a.out.join('\n')).toContain('dependencies: extracted');
    expect(fs.existsSync(depsFile(pkgDir))).toBe(true);

    const b = capture();
    expect(await runCli(['sync', '--dir', pkgDir], { io: b.io })).toBe(0);
    expect(b.out.join('\n')).toContain('dependencies: up to date');
  });

  it('re-extracts when the repository commit changed, and with --force', async () => {
    const { repoDir, pkgDir } = setup();
    await runCli(['sync', '--dir', pkgDir], { io: capture().io });
    const before = JSON.parse(fs.readFileSync(depsFile(pkgDir), 'utf8')).commit;
    fs.writeFileSync(path.join(repoDir, 'README.md'), 'x', 'utf8');
    git(repoDir, 'add', '.');
    git(repoDir, 'commit', '-m', 'next');

    const a = capture();
    expect(await runCli(['sync', '--dir', pkgDir], { io: a.io })).toBe(0);
    expect(a.out.join('\n')).toContain('the repository changed');
    const after = JSON.parse(fs.readFileSync(depsFile(pkgDir), 'utf8')).commit;
    expect(after).not.toBe(before);
    expect(after).toBe(git(repoDir, 'rev-parse', 'HEAD'));

    const b = capture();
    await runCli(['sync', '--force', '--dir', pkgDir], { io: b.io });
    expect(b.out.join('\n')).toContain('forced with --force');
  });

  it('--dry-run changes nothing and --skip omits an extractor', async () => {
    const { pkgDir } = setup();
    const a = capture();
    expect(await runCli(['sync', '--dry-run', '--dir', pkgDir], { io: a.io })).toBe(0);
    expect(a.out.join('\n')).toContain('would extract');
    expect(fs.existsSync(depsFile(pkgDir))).toBe(false);

    const b = capture();
    await runCli(['sync', '--skip', 'dependencies', '--dir', pkgDir], { io: b.io });
    expect(b.out.join('\n')).toContain('dependencies: skipped (given with --skip)');
    expect(fs.existsSync(depsFile(pkgDir))).toBe(false);
  });

  it('suggests an api snippet for an unconfigured OpenAPI file without extracting it', async () => {
    const { pkgDir } = setup('', { 'openapi.json': '{"openapi":"3.0.0","paths":{}}' });
    const a = capture();
    expect(await runCli(['sync', '--dir', pkgDir], { io: a.io })).toBe(0);
    const text = a.out.join('\n');
    expect(text).toContain('api: suggestion');
    expect(text).toContain('openapi: openapi.json');
    expect(fs.existsSync(path.join(pkgDir, 'data', 'api.json'))).toBe(false);
  });

  it('suggests the detected migration script (per lockfile) instead of a placeholder', async () => {
    const files = {
      'knexfile.js': 'module.exports = {};',
      'package.json': JSON.stringify({ name: 'x', scripts: { 'db:migrate': 'knex migrate:latest', 'db:seed': 'x' } }),
      'pnpm-lock.yaml': 'lockfileVersion: 9\n',
    };
    const { pkgDir } = setup('', files);
    const a = capture();
    await runCli(['sync', '--only', 'schema', '--dir', pkgDir], { io: a.io });
    const text = a.out.join('\n');
    expect(text).toContain('migrate: "pnpm db:migrate"');
    expect(text).not.toContain('<your migration command>');
  });

  it('falls back to a localized placeholder and picks the runner from the lockfile', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'handover-mig-'));
    tempDirs.push(dir);
    expect(detectMigrateCommand(dir)).toBeNull();
    fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ scripts: { 'migrate:create': 'x', migrate: 'y' } }));
    expect(detectMigrateCommand(dir)).toBe('npm run migrate');
    fs.writeFileSync(path.join(dir, 'yarn.lock'), '');
    expect(detectMigrateCommand(dir)).toBe('yarn migrate');
    fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ scripts: { 'migrate:create': 'x' } }));
    expect(detectMigrateCommand(dir)).toBeNull();
  });

  it('skips schema with a reason (exit 0) when Docker is unavailable and runs the other extractors', async () => {
    const { pkgDir } = setup('schema:\n  engine: docker\n  migrate: "echo hi"\n');
    const extractSchema = vi.fn();
    const a = capture();
    const code = await runCli(['sync', '--dir', pkgDir], {
      io: a.io,
      sync: { dockerAvailable: () => false, extractSchema },
    });
    expect(code).toBe(0);
    expect(extractSchema).not.toHaveBeenCalled();
    const text = a.out.join('\n');
    expect(text).toContain('schema: skipped (Docker is not available');
    expect(text).toContain('dependencies: extracted');
  });

  it('runs schema without Docker when the engine is pglite (default)', async () => {
    const { pkgDir } = setup('schema:\n  migrate: "echo hi"\n');
    const extractSchema = vi.fn().mockResolvedValue({ data: { commit: 'abcdef1234567', dirty: false } });
    const a = capture();
    const code = await runCli(['sync', '--only', 'schema', '--dir', pkgDir], {
      io: a.io,
      sync: { dockerAvailable: () => false, extractSchema },
    });
    expect(code).toBe(0);
    expect(extractSchema).toHaveBeenCalledTimes(1);
    expect(a.out.join('\n')).not.toContain('Docker is not available');
  });

  it('exits non-zero when a configured extractor fails', async () => {
    const { pkgDir } = setup('api:\n  openapi: missing.json\n');
    const a = capture();
    expect(await runCli(['sync', '--only', 'api', '--dir', pkgDir], { io: a.io })).toBe(1);
    expect(a.err.join('\n')).toContain('api: failed');
  });

  it('warns when the repository is not at the delivered commit', async () => {
    const { repoDir, pkgDir } = setup();
    fs.writeFileSync(path.join(repoDir, 'README.md'), 'x', 'utf8');
    git(repoDir, 'add', '.');
    git(repoDir, 'commit', '-m', 'later');
    const a = capture();
    await runCli(['sync', '--only', 'dependencies', '--dir', pkgDir], { io: a.io });
    expect(a.out.join('\n')).toContain('"check" requires data from the delivered commit');
  });

  it('warns about test results from another commit with the import command', async () => {
    const { pkgDir } = setup();
    fs.mkdirSync(path.join(pkgDir, 'results'), { recursive: true });
    fs.writeFileSync(
      path.join(pkgDir, 'results', 'unit.json'),
      JSON.stringify({
        name: 'unit', format: 'junit', sourceFile: 'r.xml', importedAt: '2026-01-01T00:00:00.000Z',
        commit: 'a'.repeat(40), dirty: false, total: 1, passed: 1, failed: 0, skipped: 0, durationMs: 1, suites: [],
      }),
      'utf8',
    );
    const a = capture();
    await runCli(['sync', '--only', 'dependencies', '--dir', pkgDir], { io: a.io });
    expect(a.out.join('\n')).toContain('handover results import unit <archivo>');
  });
});

describe('check fix hints', () => {
  it('adds a fix command to stale data and prints it after the message', async () => {
    const { repoDir, pkgDir } = setup();
    await runCli(['sync', '--dir', pkgDir], { io: capture().io });
    fs.writeFileSync(path.join(repoDir, 'README.md'), 'x', 'utf8');
    git(repoDir, 'add', '.');
    git(repoDir, 'commit', '-m', 'next');
    const newHead = git(repoDir, 'rev-parse', 'HEAD');
    const yamlPath = path.join(pkgDir, 'handover.yaml');
    fs.writeFileSync(yamlPath, fs.readFileSync(yamlPath, 'utf8').replace(/commit: "[0-9a-f]+"/, `commit: "${newHead}"`), 'utf8');

    const result = await checkPackage({ pkg: loadPackage(pkgDir), final: false });
    const issue = result.issues.find((i) => i.code === 'data-commit-mismatch');
    expect(issue?.fix).toBe('handover sync');

    const a = capture();
    await runCli(['check', '--dir', pkgDir], { io: a.io });
    expect(a.err.join('\n')).toContain('→ handover sync');
  });
});

describe('sync and check equivalences', () => {
  it('does not warn about a stale result when commits differ only inside the package dir', async () => {
    const { repoDir, pkgDir } = setup();
    const first = git(repoDir, 'rev-parse', 'HEAD');
    fs.mkdirSync(path.join(pkgDir, 'results'), { recursive: true });
    fs.writeFileSync(path.join(pkgDir, 'notes.txt'), 'doc only', 'utf8');
    git(repoDir, 'add', '-f', 'docs/handover');
    git(repoDir, 'commit', '-m', 'docs only');
    const second = git(repoDir, 'rev-parse', 'HEAD');
    const yamlPath = path.join(pkgDir, 'handover.yaml');
    fs.writeFileSync(yamlPath, fs.readFileSync(yamlPath, 'utf8').replace(/commit: "[0-9a-f]+"/, `commit: "${second}"`), 'utf8');
    fs.writeFileSync(
      path.join(pkgDir, 'results', 'unit.json'),
      JSON.stringify({
        name: 'unit', sourceFile: 'r.xml', format: 'junit', total: 1, passed: 1, failed: 0, skipped: 0,
        commit: first, dirty: false, importedAt: '2026-12-20T00:00:00.000Z',
      }),
      'utf8',
    );
    const a = capture();
    await runCli(['sync', '--only', 'dependencies', '--dir', pkgDir], { io: a.io });
    expect(a.out.join('\n')).not.toContain('Stale result');
  });

  it('groups NOASSERTION dependencies into one warning per workspace and honours name@version purposes', async () => {
    const { pkgDir } = setup();
    await runCli(['sync', '--dir', pkgDir], { io: capture().io });
    const file = depsFile(pkgDir);
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    for (let i = 0; i < 8; i++) {
      data.packages.push({
        name: `mystery-${i}`, version: '1.0.0', direct: false, dev: false, workspaces: ['.'],
        license: 'NOASSERTION', licenseSource: 'none',
      });
    }
    fs.writeFileSync(file, JSON.stringify(data), 'utf8');
    const result = await checkPackage({ pkg: loadPackage(pkgDir), final: false });
    const issues = result.issues.filter((i) => i.code === 'deps-noassertion');
    expect(issues).toHaveLength(1);
    expect(issues[0].message).toContain('8 dependencies from 8 vendors');
    expect(issues[0].message).toContain('"mystery-0"');
    expect(issues[0].message).not.toContain('mystery-7');
  });
});

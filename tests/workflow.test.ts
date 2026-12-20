import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { checkPackage } from '../src/check.js';
import { collapseRepeatedIssues, runCli, usageForCommand, type CliIo } from '../src/commands.js';
import { sameCodeTree } from '../src/git.js';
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

function commitAll(repoDir: string, msg: string): string {
  git(repoDir, 'add', '-A');
  git(repoDir, 'commit', '-q', '-m', msg);
  return git(repoDir, 'rev-parse', 'HEAD');
}

/** Repo with the npm fixture; the documentation package is versioned in the same repository. */
function setup(extraYaml = '', docBody?: string, withFixture = true): { repoDir: string; pkgDir: string; commit: string } {
  const repoDir = fs.mkdtempSync(path.join(os.tmpdir(), 'handover-wf-'));
  tempDirs.push(repoDir);
  if (withFixture) fs.cpSync(path.resolve('tests/fixtures/deps/npm'), repoDir, { recursive: true });
  fs.writeFileSync(path.join(repoDir, 'app.txt'), 'v1\n', 'utf8');
  fs.writeFileSync(path.join(repoDir, '.gitignore'), 'node_modules/\n', 'utf8');
  git(repoDir, 'init', '-q');
  git(repoDir, 'config', 'user.email', 't@example.com');
  git(repoDir, 'config', 'user.name', 'T');
  const commit = commitAll(repoDir, 'init');
  const pkgDir = path.join(repoDir, 'docs', 'handover');
  fs.mkdirSync(pkgDir, { recursive: true });
  fs.writeFileSync(
    path.join(pkgDir, 'handover.yaml'),
    `locale: es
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
  if (docBody) {
    const docDir = path.join(pkgDir, 'documents', 'dependencias-licencias');
    fs.mkdirSync(docDir, { recursive: true });
    fs.writeFileSync(path.join(docDir, 'manual.md'), docBody, 'utf8');
  }
  return { repoDir, pkgDir, commit };
}

const codes = (r: { issues: Array<{ code: string }> }): string[] => r.issues.map((i) => i.code);

describe('commit equivalence modulo the package directory', () => {
  it('sameCodeTree ignores the package dir, notices other changes and fails closed on errors', () => {
    const { repoDir, pkgDir, commit } = setup();
    fs.writeFileSync(path.join(pkgDir, 'findings.yaml'), 'findings: []\n', 'utf8');
    const docsOnly = commitAll(repoDir, 'docs');
    expect(sameCodeTree(repoDir, commit, docsOnly, pkgDir)).toBe(true);
    expect(sameCodeTree(repoDir, commit, docsOnly, 'docs/handover')).toBe(true);
    expect(sameCodeTree(repoDir, commit, docsOnly)).toBe(false);
    fs.writeFileSync(path.join(repoDir, 'app.txt'), 'v2\n', 'utf8');
    const code = commitAll(repoDir, 'code');
    expect(sameCodeTree(repoDir, commit, code, pkgDir)).toBe(false);
    expect(sameCodeTree(repoDir, commit, 'no-such-ref', pkgDir)).toBe(false);
    expect(sameCodeTree(os.tmpdir(), commit, docsOnly, pkgDir)).toBe(false);
  });

  it('committing only the documentation keeps data and results valid; sync is up to date without a warning', async () => {
    const { repoDir, pkgDir } = setup();
    // Untracked documentation files must not make the data "dirty".
    fs.writeFileSync(path.join(pkgDir, 'notes.md'), 'x\n', 'utf8');
    const first = capture();
    expect(await runCli(['sync', '--only', 'dependencies', '--dir', pkgDir], { io: first.io })).toBe(0);
    const stored = JSON.parse(fs.readFileSync(path.join(pkgDir, 'data', 'dependencies.json'), 'utf8'));
    expect(stored.dirty).toBe(false);

    const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'handover-wf-junit-'));
    tempDirs.push(outside);
    const junit = path.join(outside, 'junit.xml');
    fs.writeFileSync(junit, '<testsuite tests="2" failures="0" skipped="0"><testcase name="a"/><testcase name="b"/></testsuite>', 'utf8');
    expect(await runCli(['results', 'import', 'unit', junit, '--dir', pkgDir], { io: capture().io })).toBe(0);

    commitAll(repoDir, 'docs: documentación de entrega');
    expect(git(repoDir, 'rev-parse', 'HEAD')).not.toBe(stored.commit);

    const res = await checkPackage({ pkg: loadPackage(pkgDir), final: false });
    expect(codes(res)).not.toContain('data-commit-mismatch');
    expect(codes(res)).not.toContain('result-commit-mismatch');
    expect(codes(res)).not.toContain('data-dirty');
    expect(codes(res)).not.toContain('result-dirty');
    expect(codes(res)).not.toContain('head-differs-from-delivered');

    const sync = capture();
    expect(await runCli(['sync', '--only', 'dependencies', '--dir', pkgDir], { io: sync.io })).toBe(0);
    const text = sync.out.join('\n');
    expect(text).toContain('dependencies: al día');
    expect(text).not.toContain('haga checkout');
  });

  it('stays strict for changes outside the package dir', async () => {
    const { repoDir, pkgDir } = setup();
    fs.writeFileSync(path.join(repoDir, 'app.txt'), 'v2\n', 'utf8');
    commitAll(repoDir, 'code change');
    // Data extracted at the new HEAD while the delivered commit is the old one.
    expect(await runCli(['extract', 'dependencies', '--dir', pkgDir], { io: capture().io })).toBe(0);
    const res = await checkPackage({ pkg: loadPackage(pkgDir), final: false });
    expect(codes(res)).toContain('data-commit-mismatch');
    expect(codes(res)).toContain('head-differs-from-delivered');

    const sync = capture();
    await runCli(['sync', '--only', 'dependencies', '--dir', pkgDir], { io: sync.io });
    expect(sync.out.join('\n')).toContain('haga checkout');
  });
});

describe('localized fix hints', () => {
  it('suggests committing outside docs/handover for dirty data and explains schema-missing', async () => {
    const { repoDir, pkgDir } = setup('', '# D\n\n## 1. A\n\n[[ESQUEMA resumen]]\n');
    fs.writeFileSync(path.join(repoDir, 'app.txt'), 'dirty\n', 'utf8');
    await runCli(['extract', 'dependencies', '--dir', pkgDir], { io: capture().io });
    const res = await checkPackage({ pkg: loadPackage(pkgDir), final: false });
    const dirty = res.issues.find((i) => i.code === 'data-dirty');
    expect(dirty?.fix).toBe('haga commit de los cambios fuera de docs/handover y vuelva a ejecutar handover sync');
    const missing = res.issues.find((i) => i.code === 'schema-missing');
    expect(missing?.fix).toContain('Docker');
    expect(missing?.fix).toContain('[[ESQUEMA]]');

    fs.writeFileSync(path.join(pkgDir, 'handover.yaml'), fs.readFileSync(path.join(pkgDir, 'handover.yaml'), 'utf8').replace('locale: es', 'locale: en'), 'utf8');
    const en = await checkPackage({ pkg: loadPackage(pkgDir), final: false });
    expect(en.issues.find((i) => i.code === 'data-dirty')?.fix).toBe('commit the changes outside docs/handover and run handover sync again');
  });

  it('uses a placeholder-free command for result issues in each language', async () => {
    const { repoDir, pkgDir } = setup();
    fs.mkdirSync(path.join(pkgDir, 'results'), { recursive: true });
    fs.writeFileSync(
      path.join(pkgDir, 'results', 'unit.json'),
      JSON.stringify({
        name: 'unit', format: 'junit', sourceFile: 'r.xml', importedAt: '2026-01-01T00:00:00.000Z',
        commit: 'a'.repeat(40), dirty: true, total: 1, passed: 1, failed: 0, skipped: 0, durationMs: 1, suites: [],
      }),
      'utf8',
    );
    void repoDir;
    const res = await checkPackage({ pkg: loadPackage(pkgDir), final: false });
    expect(res.issues.find((i) => i.code === 'result-dirty')?.fix).toContain('handover results import unit <archivo>');
  });
});

describe('check output', () => {
  it('collapses codes that repeat more than 5 times per file and keeps --json complete', async () => {
    const issues = Array.from({ length: 8 }, (_, n) => ({
      code: 'deps-noassertion', level: 'warning' as const, area: 'dependencies', file: 'data/dependencies.json', message: `m${n}`,
    }));
    const few = issues.slice(0, 5);
    expect(collapseRepeatedIssues(few, (n) => `more ${n}`)).toHaveLength(5);
    const out = collapseRepeatedIssues(issues, (n) => `more ${n}`);
    expect(out.map((i) => i.message)).toEqual(['m0', 'm1', 'm2', 'more 5']);

    const { pkgDir } = setup();
    fs.mkdirSync(path.join(pkgDir, 'documents', 'dependencias-licencias'), { recursive: true });
    const body = ['# D', '', '## 1. A', '', ...Array.from({ length: 9 }, (_, n) => `Texto {{variable.inexistente${n}}}`).flatMap((l) => [l, ''])].join('\n');
    fs.writeFileSync(path.join(pkgDir, 'documents', 'dependencias-licencias', 'manual.md'), body, 'utf8');
    const all = await checkPackage({ pkg: loadPackage(pkgDir), final: true });
    const total = all.errors + all.warnings;

    const human = capture();
    await runCli(['check', '--final', '--dir', pkgDir], { io: human.io });
    const lines = [...human.out, ...human.err];
    expect(human.out[0]).toBe(`${all.errors} errores, ${all.warnings} avisos`);
    expect(human.out[1]).toMatch(/^Por código: /);

    const verbose = capture();
    await runCli(['check', '--final', '--verbose', '--dir', pkgDir], { io: verbose.io });
    expect([...verbose.out, ...verbose.err].join('\n')).not.toContain('--verbose)');
    expect(lines.length).toBeLessThanOrEqual([...verbose.out, ...verbose.err].length);

    const json = capture();
    await runCli(['check', '--final', '--json', '--dir', pkgDir], { io: json.io });
    expect(JSON.parse(json.out.join('\n'))).toHaveLength(total);
  });
});

describe('license hint without node_modules', () => {
  it('warns during sync and in check when most production packages are NOASSERTION', async () => {
    const { repoDir, pkgDir } = setup();
    fs.rmSync(path.join(repoDir, 'node_modules'), { recursive: true, force: true });
    const a = capture();
    expect(await runCli(['sync', '--only', 'dependencies', '--dir', pkgDir], { io: a.io })).toBe(0);
    const text = a.out.join('\n');
    expect(text).toContain('pnpm install / npm ci / yarn install');
    const res = await checkPackage({ pkg: loadPackage(pkgDir), final: false });
    expect(codes(res)).toContain('deps-licenses-unread');
  });
});

describe('sync detection', () => {
  it('finds nested migrations and OpenAPI files with repository-relative paths', async () => {
    const { repoDir, pkgDir } = setup();
    fs.mkdirSync(path.join(repoDir, 'infra', 'migrations'), { recursive: true });
    fs.writeFileSync(path.join(repoDir, 'infra', 'migrations', '001.sql'), 'select 1;\n', 'utf8');
    fs.mkdirSync(path.join(repoDir, 'apps', 'api'), { recursive: true });
    fs.writeFileSync(path.join(repoDir, 'apps', 'api', 'swagger.yaml'), 'openapi: 3.0.0\npaths: {}\n', 'utf8');
    fs.mkdirSync(path.join(repoDir, 'node_modules', 'x', 'migrations'), { recursive: true });
    const a = capture();
    await runCli(['sync', '--only', 'schema,api', '--dir', pkgDir], { io: a.io });
    const text = a.out.join('\n');
    expect(text).toContain('infra/migrations/');
    expect(text).not.toContain('node_modules');
    expect(text).toContain('openapi: apps/api/swagger.yaml');
  });

  it('prints one line per extractor when nothing is detected', async () => {
    const { pkgDir } = setup();
    const a = capture();
    await runCli(['sync', '--only', 'schema,api', '--dir', pkgDir], { io: a.io });
    const text = a.out.join('\n');
    expect(text).toContain('schema: no se detectaron migraciones (configure schema: si aplica)');
    expect(text).toContain('api: no se detectó OpenAPI (configure api: si aplica)');
  });

  it('extract schema and extract api explain the missing section with an example', async () => {
    const { pkgDir } = setup();
    const s = capture();
    expect(await runCli(['extract', 'schema', '--dir', pkgDir], { io: s.io })).toBe(1);
    expect(s.err.join('\n')).toContain('schema:\n    migrate:');
    const a = capture();
    expect(await runCli(['extract', 'api', '--dir', pkgDir], { io: a.io })).toBe(1);
    expect(a.err.join('\n')).toContain('api:\n    openapi:');
  });
});

describe('lint and help', () => {
  it('lint reports an invalid handover.yaml instead of falling back to the legacy path', async () => {
    const { pkgDir } = setup();
    fs.writeFileSync(path.join(pkgDir, 'handover.yaml'), 'delivery: [unclosed\n', 'utf8');
    const a = capture();
    expect(await runCli(['lint', '--dir', pkgDir], { io: a.io })).toBe(1);
    const text = a.err.join('\n');
    expect(text).toContain('handover.yaml');
    expect(text).not.toContain('No se encontraron archivos de documento');
  });

  it('prints only the lines of the requested command with --help, and the full usage for --help alone', async () => {
    const own = capture();
    expect(await runCli(['check', '--help'], { io: own.io })).toBe(0);
    const text = own.out.join('\n');
    expect(text).toContain('check [--final]');
    expect(text).not.toContain('init [--dir');
    expect(usageForCommand('nope', 'x')).toBeUndefined();
    const results = capture();
    await runCli(['results', '--help'], { io: results.io });
    expect(results.out.join('\n')).toContain('--commit <sha>');
    const global = capture();
    await runCli(['--help'], { io: global.io });
    expect(global.out.join('\n')).toContain('init [--dir');
  });
});

describe('results import commit', () => {
  it('prints the commit, supports --commit and rejects unknown commits', async () => {
    const { repoDir, pkgDir, commit } = setup();
    fs.writeFileSync(path.join(repoDir, 'app.txt'), 'v2\n', 'utf8');
    commitAll(repoDir, 'later');
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'handover-wf-junit-'));
    tempDirs.push(outside);
    const junit = path.join(outside, 'junit.xml');
    fs.writeFileSync(junit, '<testsuite tests="1" failures="0" skipped="0"><testcase name="a"/></testsuite>', 'utf8');

    const head = capture();
    await runCli(['results', 'import', 'unit', junit, '--dir', pkgDir], { io: head.io });
    expect(head.out.join('\n')).toContain(`commit ${git(repoDir, 'rev-parse', '--short=7', 'HEAD')}`);

    const explicit = capture();
    expect(await runCli(['results', 'import', 'unit', junit, '--commit', commit.slice(0, 10), '--dir', pkgDir], { io: explicit.io })).toBe(0);
    const stored = JSON.parse(fs.readFileSync(path.join(pkgDir, 'results', 'unit.json'), 'utf8'));
    expect(stored.commit).toBe(commit);
    expect(stored.dirty).toBe(false);
    expect(explicit.out.join('\n')).toContain('--commit');

    const bad = capture();
    expect(await runCli(['results', 'import', 'unit', junit, '--commit', 'zzzz', '--dir', pkgDir], { io: bad.io })).toBe(1);
    expect(bad.err.join('\n')).toContain('--commit');
  });
});

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { checkPackage } from '../src/check.js';
import { runCli, type CliIo } from '../src/commands.js';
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

function mkTemp(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function setup(): { repoDir: string; pkgDir: string; script: string; commit: string } {
  const repoDir = mkTemp('handover-tcmd-');
  fs.writeFileSync(path.join(repoDir, 'app.txt'), 'v1\n', 'utf8');
  git(repoDir, 'init', '-q');
  git(repoDir, 'config', 'user.email', 't@example.com');
  git(repoDir, 'config', 'user.name', 'T');
  git(repoDir, 'add', '-A');
  git(repoDir, 'commit', '-q', '-m', 'init');
  const commit = git(repoDir, 'rev-parse', 'HEAD');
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
documents:
  - { type: dependencias-licencias, version: "1.0", status: draft }
`,
    'utf8',
  );
  // The fake test runner lives outside the repository so it does not dirty the tree.
  const script = path.join(mkTemp('handover-tcmd-bin-'), 'fake-tests.mjs');
  fs.writeFileSync(
    script,
    `import fs from 'node:fs';
import path from 'node:path';
const [report, failures, exit] = process.argv.slice(2);
fs.mkdirSync(path.dirname(report), { recursive: true });
const f = Number(failures);
fs.writeFileSync(report, '<testsuite tests="3" failures="' + f + '" skipped="0" time="1.5">' +
  '<testcase name="a"/><testcase name="b"/>' +
  (f ? '<testcase name="c"><failure message="boom"/></testcase>' : '<testcase name="c"/>') + '</testsuite>');
console.log('fake tests ran');
process.exit(Number(exit));
`,
    'utf8',
  );
  return { repoDir, pkgDir, script, commit };
}

describe('handover test', () => {
  it('runs the command, imports the report at HEAD and records provenance', async () => {
    const { repoDir, pkgDir, script, commit } = setup();
    const cap = capture();
    const code = await runCli(
      ['test', 'unit', '--report', 'reports/junit.xml', '--dir', pkgDir, '--', 'node', script, 'reports/junit.xml', '0', '0'],
      { io: cap.io },
    );
    expect(cap.err).toEqual([]);
    expect(code).toBe(0);
    const stored = JSON.parse(fs.readFileSync(path.join(pkgDir, 'results', 'unit.json'), 'utf8'));
    expect(stored).toMatchObject({
      name: 'unit',
      total: 3,
      passed: 3,
      failed: 0,
      commit,
      dirty: false,
      runner: 'handover test',
      exitCode: 0,
      sourceFile: 'junit.xml',
    });
    expect(stored.command).toContain('fake-tests.mjs');
    expect(typeof stored.startedAt).toBe('string');
    expect(stored.runDurationMs).toBeGreaterThanOrEqual(0);
    expect(fs.existsSync(path.join(repoDir, 'reports', 'junit.xml'))).toBe(true);
  });

  it('records failing tests as a result and propagates the non-zero exit', async () => {
    const { pkgDir, script } = setup();
    const cap = capture();
    const code = await runCli(
      ['test', 'unit', '--report', 'reports/junit.xml', '--dir', pkgDir, '--', 'node', script, 'reports/junit.xml', '1', '1'],
      { io: cap.io },
    );
    expect(code).toBe(1);
    const stored = JSON.parse(fs.readFileSync(path.join(pkgDir, 'results', 'unit.json'), 'utf8'));
    expect(stored).toMatchObject({ total: 3, failed: 1, exitCode: 1, runner: 'handover test' });
    expect(cap.out.join('\n')).toContain('código 1');
  });

  it('refuses a dirty tree outside the package unless --allow-dirty, then marks it dirty', async () => {
    const { repoDir, pkgDir, script } = setup();
    fs.writeFileSync(path.join(repoDir, 'app.txt'), 'v2\n', 'utf8');
    const args = ['test', 'unit', '--report', 'reports/junit.xml', '--dir', pkgDir];
    const tail = ['--', 'node', script, 'reports/junit.xml', '0', '0'];

    const refused = capture();
    expect(await runCli([...args, ...tail], { io: refused.io })).toBe(1);
    expect(refused.err.join('\n')).toContain('app.txt');
    expect(fs.existsSync(path.join(pkgDir, 'results', 'unit.json'))).toBe(false);
    expect(fs.existsSync(path.join(repoDir, 'reports'))).toBe(false);

    const allowed = capture();
    expect(await runCli([...args, '--allow-dirty', ...tail], { io: allowed.io })).toBe(0);
    const stored = JSON.parse(fs.readFileSync(path.join(pkgDir, 'results', 'unit.json'), 'utf8'));
    expect(stored.dirty).toBe(true);
    expect(stored.dirtyFiles).toContain('app.txt');
  });

  it('requires --report and a command, and rejects a stale or missing report', async () => {
    const { repoDir, pkgDir, script } = setup();

    const noReport = capture();
    expect(await runCli(['test', 'unit', '--dir', pkgDir, '--', 'node', script], { io: noReport.io })).toBe(1);
    expect(noReport.err.join('\n')).toContain('--report');

    const noCommand = capture();
    expect(await runCli(['test', 'unit', '--report', 'r.xml', '--dir', pkgDir], { io: noCommand.io })).toBe(1);
    expect(noCommand.err.join('\n')).toContain('--');

    // A report left by an earlier run must not be accepted as evidence.
    const stale = path.join(repoDir, 'stale.xml');
    fs.writeFileSync(stale, '<testsuite tests="1" failures="0"><testcase name="a"/></testsuite>', 'utf8');
    const old = new Date(Date.now() - 60_000);
    fs.utimesSync(stale, old, old);
    git(repoDir, 'add', '-A');
    git(repoDir, 'commit', '-q', '-m', 'add stale');
    const missing = capture();
    const code = await runCli(
      ['test', 'unit', '--report', 'stale.xml', '--dir', pkgDir, '--', 'node', '-e', '"process.exit(0)"'],
      { io: missing.io },
    );
    expect(code).toBe(1);
    expect(missing.err.join('\n')).toContain('stale.xml');
    expect(fs.existsSync(path.join(pkgDir, 'results', 'unit.json'))).toBe(false);
  });

  it('warns about unverified provenance on --final only for results imported by hand', async () => {
    const { pkgDir, script } = setup();
    const junit = path.join(mkTemp('handover-tcmd-junit-'), 'junit.xml');
    fs.writeFileSync(junit, '<testsuite tests="1" failures="0" skipped="0"><testcase name="a"/></testsuite>', 'utf8');
    expect(await runCli(['results', 'import', 'manual', junit, '--dir', pkgDir], { io: capture().io })).toBe(0);
    expect(JSON.parse(fs.readFileSync(path.join(pkgDir, 'results', 'manual.json'), 'utf8')).runner).toBe('import');
    expect(
      await runCli(
        ['test', 'auto', '--report', 'reports/junit.xml', '--dir', pkgDir, '--', 'node', script, 'reports/junit.xml', '0', '0'],
        { io: capture().io },
      ),
    ).toBe(0);

    const pkg = loadPackage(pkgDir);
    const normal = await checkPackage({ pkg, final: false });
    expect(normal.issues.some((i) => i.code === 'result-unverified-provenance')).toBe(false);
    const final = await checkPackage({ pkg, final: true });
    const flagged = final.issues.filter((i) => i.code === 'result-unverified-provenance');
    expect(flagged).toHaveLength(1);
    expect(flagged[0].level).toBe('warning');
    expect(flagged[0].message).toContain('manual');
    expect(flagged[0].message).toContain('handover test');
  });

  const tricky = ['two words', 'say "hi"', '$HOME', 'a;b', 'a&b', 'c|d', '`echo hi`', '$(echo hi)', '100%', 'back\\', '<x>', '^caret'];

  function writeArgvScript(): string {
    const script = path.join(mkTemp('handover-tcmd-argv-'), 'argv.mjs');
    fs.writeFileSync(
      script,
      `import fs from 'node:fs';
import path from 'node:path';
const [report, dump, ...rest] = process.argv.slice(2);
fs.mkdirSync(path.dirname(report), { recursive: true });
fs.writeFileSync(dump, JSON.stringify(rest));
fs.writeFileSync(report, '<testsuite tests="1" failures="0"><testcase name="a"/></testsuite>');
`,
      'utf8',
    );
    return script;
  }

  it('passes arguments to the command literally, without a shell expanding them', async () => {
    const { pkgDir } = setup();
    const script = writeArgvScript();
    const dump = path.join(mkTemp('handover-tcmd-dump-'), 'argv.json');
    const code = await runCli(
      ['test', 'unit', '--report', 'reports/junit.xml', '--dir', pkgDir, '--', 'node', script, 'reports/junit.xml', dump, ...tricky],
      { io: capture().io },
    );
    expect(code).toBe(0);
    expect(JSON.parse(fs.readFileSync(dump, 'utf8'))).toEqual(tricky);
  });

  it.runIf(process.platform === 'win32')('runs .cmd shims on Windows with escaped arguments', async () => {
    const { pkgDir } = setup();
    const script = writeArgvScript();
    const dump = path.join(mkTemp('handover-tcmd-dump-'), 'argv.json');
    const binDir = mkTemp('handover-tcmd-shim-');
    fs.writeFileSync(path.join(binDir, 'myshim.cmd'), '@echo off\r\nnode %*\r\n', 'utf8');
    const savedPath = process.env.PATH;
    process.env.PATH = `${binDir};${savedPath}`;
    try {
      const safe = tricky.filter((a) => !a.includes('%') && !a.includes('^') && !a.includes('"') && !a.endsWith('\\'));
      const code = await runCli(
        ['test', 'unit', '--report', 'reports/junit.xml', '--dir', pkgDir, '--', 'myshim', script, 'reports/junit.xml', dump, ...safe],
        { io: capture().io },
      );
      expect(code).toBe(0);
      expect(JSON.parse(fs.readFileSync(dump, 'utf8'))).toEqual(safe);
    } finally {
      process.env.PATH = savedPath;
    }
  });
  it('creates the report parent directory before running and hints at --cwd when the report is missing', async () => {
    const { repoDir, pkgDir } = setup();
    const probe = path.join(mkTemp('handover-tcmd-probe-'), 'probe.mjs');
    fs.writeFileSync(
      probe,
      `import fs from 'node:fs';
import path from 'node:path';
const report = process.argv[2];
if (!fs.existsSync(path.dirname(report))) { console.error('parent missing'); process.exit(3); }
`,
      'utf8',
    );
    const cap = capture();
    const code = await runCli(
      ['test', 'unit', '--report', 'deep/er/junit.xml', '--dir', pkgDir, '--', 'node', probe, 'deep/er/junit.xml'],
      { io: cap.io },
    );
    expect(code).toBe(1);
    expect(fs.existsSync(path.join(repoDir, 'deep', 'er'))).toBe(true);
    expect(cap.err.join('\n')).toContain('--cwd');
  });

  it('flags suites that could not run as failures with a warning', async () => {
    const { pkgDir } = setup();
    const report = path.join(mkTemp('handover-tcmd-jest-'), 'jest.json');
    const broken = (n: string) => ({
      name: n,
      status: 'failed',
      assertionResults: [],
      message: 'Cannot find module ./x',
    });
    fs.writeFileSync(
      report,
      JSON.stringify({
        numTotalTests: 5,
        numPassedTests: 5,
        numFailedTests: 0,
        numPendingTests: 0,
        numTotalTestSuites: 9,
        numFailedTestSuites: 8,
        numRuntimeErrorTestSuites: 8,
        testResults: [
          { name: 'ok', status: 'passed', assertionResults: [{ status: 'passed' }] },
          ...Array.from({ length: 8 }, (_, i) => broken(`b${i}`)),
        ],
      }),
      'utf8',
    );
    const cap = capture();
    expect(await runCli(['results', 'import', 'jest', report, '--dir', pkgDir], { io: cap.io })).toBe(0);
    const stored = JSON.parse(fs.readFileSync(path.join(pkgDir, 'results', 'jest.json'), 'utf8'));
    expect(stored).toMatchObject({ total: 13, passed: 5, failed: 8, suiteErrors: 8 });
    expect(cap.out.join('\n')).toContain('8 suites de pruebas no pudieron ejecutarse');
  });
});

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { runCli, type CliIo } from '../src/commands.js';
import { importTestResults, resolveReportFiles } from '../src/results.js';

const tempDirs: string[] = [];
afterEach(() => {
  while (tempDirs.length > 0) fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
});

function mkTemp(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}
function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}
function capture(): { io: CliIo; out: string[]; err: string[] } {
  const out: string[] = [];
  const err: string[] = [];
  return { io: { log: (m) => out.push(m), warn: (m) => out.push(m), error: (m) => err.push(m) }, out, err };
}
const suite = (name: string, tests: number, failures: number): string =>
  `<?xml version="1.0"?><testsuite name="${name}" tests="${tests}" skipped="0" failures="${failures}" errors="0" time="0.5">${'<testcase name="t"/>'.repeat(tests)}</testsuite>`;

function setup(): { repoDir: string; pkgDir: string; resultsDir: string } {
  const repoDir = mkTemp('handover-multi-');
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
  const resultsDir = path.join(mkTemp('handover-multi-xml-'), 'test-results', 'testDebugUnitTest');
  fs.mkdirSync(resultsDir, { recursive: true });
  return { repoDir, pkgDir, resultsDir };
}

describe('multiple JUnit files (Gradle build/test-results/<task>/TEST-*.xml)', () => {
  it('resolves a directory and a glob to the XML files', () => {
    const { resultsDir } = setup();
    fs.writeFileSync(path.join(resultsDir, 'TEST-a.xml'), suite('a', 2, 0));
    fs.writeFileSync(path.join(resultsDir, 'TEST-b.xml'), suite('b', 3, 1));
    fs.writeFileSync(path.join(resultsDir, 'notes.txt'), 'x');
    expect(resolveReportFiles(resultsDir).map((f) => path.basename(f))).toEqual(['TEST-a.xml', 'TEST-b.xml']);
    expect(resolveReportFiles(path.join(resultsDir, 'TEST-*.xml')).map((f) => path.basename(f))).toEqual(['TEST-a.xml', 'TEST-b.xml']);
    expect(resolveReportFiles(path.join(resultsDir, 'TEST-a.xml'))).toHaveLength(1);
    expect(resolveReportFiles(path.join(resultsDir, 'nada-*.xml'))).toEqual([]);
  });

  it('results import aggregates a directory: counts summed, files = number of suites', () => {
    const { repoDir, pkgDir, resultsDir } = setup();
    fs.writeFileSync(path.join(resultsDir, 'TEST-a.xml'), suite('a', 2, 0));
    fs.writeFileSync(path.join(resultsDir, 'TEST-b.xml'), suite('b', 3, 1));
    const { result } = importTestResults({ packageDir: pkgDir, name: 'unit', filePath: resultsDir, repoDir });
    expect(result).toMatchObject({ format: 'junit', total: 5, passed: 4, failed: 1, skipped: 0, files: 2 });
    const viaGlob = importTestResults({ packageDir: pkgDir, name: 'unit2', filePath: path.join(resultsDir, 'TEST-*.xml'), repoDir });
    expect(viaGlob.result).toMatchObject({ total: 5, files: 2 });
  });

  it('handover test accepts a directory, ignoring stale files older than the run with a warning', async () => {
    const { pkgDir, resultsDir } = setup();
    const stale = path.join(resultsDir, 'TEST-old.xml');
    fs.writeFileSync(stale, suite('old', 9, 9));
    const old = new Date(Date.now() - 3600_000);
    fs.utimesSync(stale, old, old);
    const script = path.join(mkTemp('handover-multi-bin-'), 'fake.mjs');
    fs.writeFileSync(
      script,
      `import fs from 'node:fs';
const dir = process.argv[2];
fs.writeFileSync(dir + '/TEST-a.xml', ${JSON.stringify(suite('a', 2, 0))});
fs.writeFileSync(dir + '/TEST-b.xml', ${JSON.stringify(suite('b', 3, 1))});
`,
      'utf8',
    );
    const cap = capture();
    const code = await runCli(
      ['test', 'unit', '--report', resultsDir, '--allow-dirty', '--dir', pkgDir, '--', 'node', script, resultsDir],
      { io: cap.io },
    );
    expect(cap.err).toEqual([]);
    expect(code).toBe(0);
    const stored = JSON.parse(fs.readFileSync(path.join(pkgDir, 'results', 'unit.json'), 'utf8'));
    expect(stored).toMatchObject({ total: 5, failed: 1, files: 2, runner: 'handover test' });
    expect(stored.sourceFile).toBe('testDebugUnitTest/ (2 files)');
    expect(cap.out.join('\n')).toContain('anteriores a esta ejecución');
  });

  it('fails when every file of the directory is stale', async () => {
    const { pkgDir, resultsDir } = setup();
    const stale = path.join(resultsDir, 'TEST-old.xml');
    fs.writeFileSync(stale, suite('old', 1, 0));
    const old = new Date(Date.now() - 3600_000);
    fs.utimesSync(stale, old, old);
    const cap = capture();
    const code = await runCli(
      ['test', 'unit', '--report', resultsDir, '--allow-dirty', '--dir', pkgDir, '--', 'node', '-e', '0'],
      { io: cap.io },
    );
    expect(code).toBe(1);
    expect(cap.err.join('\n')).toContain('sin generar el informe');
    expect(fs.existsSync(path.join(pkgDir, 'results', 'unit.json'))).toBe(false);
  });
});

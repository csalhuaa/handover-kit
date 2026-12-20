import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { runCli, type CliIo } from '../src/commands.js';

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

function setup(): { repoDir: string; pkgDir: string; first: string } {
  const repoDir = fs.mkdtempSync(path.join(os.tmpdir(), 'handover-setcommit-'));
  tempDirs.push(repoDir);
  fs.cpSync(path.resolve('tests/fixtures/deps/npm'), repoDir, { recursive: true });
  fs.writeFileSync(path.join(repoDir, '.gitignore'), 'node_modules/\ndocs/\n', 'utf8');
  fs.writeFileSync(path.join(repoDir, 'app.txt'), 'v1\n', 'utf8');
  git(repoDir, 'init', '-q');
  git(repoDir, 'config', 'user.email', 't@example.com');
  git(repoDir, 'config', 'user.name', 'T');
  git(repoDir, 'add', '-A');
  git(repoDir, 'commit', '-q', '-m', 'init');
  const first = git(repoDir, 'rev-parse', 'HEAD');
  const pkgDir = path.join(repoDir, 'docs', 'handover');
  fs.mkdirSync(path.join(pkgDir, 'data'), { recursive: true });
  fs.writeFileSync(
    path.join(pkgDir, 'handover.yaml'),
    `locale: es
# Comentario que debe conservarse
delivery:
  codePrefix: TEST
  product: { name: "Demo", version: "1.0" }
  source:
    repo: ../..
    commit: "${first}"   # commit entregado
    branch: main
  client: { organization: "Client", representative: { name: "A", role: "B" } }
  approver: { name: "C", role: "D" }
  provider: { name: "Team", members: [] }
  dates: { delivery: 2026-12-19, signature: 2026-12-20 }
documents:
  - { type: dependencias-licencias, version: "1.0", status: draft }
`,
    'utf8',
  );
  return { repoDir, pkgDir, first };
}

describe('handover set-commit', () => {
  it('writes the quoted commit preserving comments, and lists stale extracted data', async () => {
    const { repoDir, pkgDir, first } = setup();
    expect(await runCli(['sync', '--only', 'dependencies', '--dir', pkgDir], { io: capture().io })).toBe(0);
    expect(JSON.parse(fs.readFileSync(path.join(pkgDir, 'data', 'dependencies.json'), 'utf8')).commit).toBe(first);
    fs.writeFileSync(path.join(repoDir, 'app.txt'), 'v2\n', 'utf8');
    git(repoDir, 'add', '-A');
    git(repoDir, 'commit', '-q', '-m', 'code change');
    const head = git(repoDir, 'rev-parse', 'HEAD');

    const cap = capture();
    expect(await runCli(['set-commit', '--dir', pkgDir], { io: cap.io })).toBe(0);
    const yaml = fs.readFileSync(path.join(pkgDir, 'handover.yaml'), 'utf8');
    expect(yaml).toContain(`commit: "${head}"`);
    expect(yaml).toContain('# Comentario que debe conservarse');
    expect(yaml).toContain('# commit entregado');
    const text = cap.out.join('\n');
    expect(text).toContain(`${first.slice(0, 7)} -> ${head.slice(0, 7)}`);
    expect(text).toContain('handover sync');

    const again = capture();
    expect(await runCli(['set-commit', '--dir', pkgDir], { io: again.io })).toBe(0);
    expect(again.out.join('\n')).toContain('nada que cambiar');
  });

  it('refuses a dirty tree outside the package and an unknown ref', async () => {
    const { repoDir, pkgDir, first } = setup();
    fs.writeFileSync(path.join(repoDir, 'app.txt'), 'dirty\n', 'utf8');
    const dirty = capture();
    expect(await runCli(['set-commit', '--dir', pkgDir], { io: dirty.io })).toBe(1);
    expect(dirty.err.join('\n')).toContain('app.txt');
    git(repoDir, 'checkout', '--', 'app.txt');

    const bad = capture();
    expect(await runCli(['set-commit', 'no-such-ref', '--dir', pkgDir], { io: bad.io })).toBe(1);
    expect(bad.err.join('\n')).toContain('no-such-ref');
    expect(fs.readFileSync(path.join(pkgDir, 'handover.yaml'), 'utf8')).toContain(first);
  });
});

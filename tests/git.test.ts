import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { readGitInfo } from '../src/git.js';

const tempDirs: string[] = [];
afterEach(() => {
  while (tempDirs.length > 0) fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
});

function git(cwd: string, ...args: string[]): void {
  execFileSync('git', args, { cwd, stdio: 'ignore' });
}

describe('readGitInfo', () => {
  it('excludes the package dir even when the repo is reached through a symlink', () => {
    const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'handover-git-')));
    tempDirs.push(base);
    const repo = path.join(base, 'repo');
    fs.mkdirSync(path.join(repo, 'docs'), { recursive: true });
    fs.writeFileSync(path.join(repo, 'app.txt'), 'v1\n');
    git(repo, 'init', '-q');
    git(repo, 'config', 'user.email', 't@example.com');
    git(repo, 'config', 'user.name', 'T');
    git(repo, 'add', '-A');
    git(repo, 'commit', '-q', '-m', 'init');
    const link = path.join(base, 'link');
    try {
      fs.symlinkSync(repo, link, 'junction');
    } catch {
      return; // symlinks unavailable in this environment
    }
    fs.writeFileSync(path.join(repo, 'docs', 'new.md'), 'x\n');
    expect(readGitInfo(link, 'es', path.join(link, 'docs')).dirty).toBe(false);
    expect(readGitInfo(repo, 'es', path.join(link, 'docs')).dirty).toBe(false);
    fs.writeFileSync(path.join(repo, 'app.txt'), 'v2\n');
    expect(readGitInfo(link, 'es', path.join(repo, 'docs')).dirtyFiles).toEqual(['app.txt']);
  });
});

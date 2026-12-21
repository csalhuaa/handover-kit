import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { Locale } from './config.js';
import { getStrings } from './i18n.js';

/**
 * Resolves symlinks and Windows short (8.3) names so paths compare equal to what git prints
 * (macOS tmpdir /var -> /private/var, Windows RUNNER~1). Falls back to path.resolve.
 */
function realResolve(p: string): string {
  const resolved = path.resolve(p);
  try {
    return fs.realpathSync.native(resolved);
  } catch {
    return resolved;
  }
}

export interface GitInfo {
  commit: string;
  dirty: boolean;
  dirtyFiles?: string[];
}

export class GitRepoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GitRepoError';
  }
}

export function readGitInfo(
  repoDir: string,
  locale: Locale = 'es',
  excludeDir?: string,
): GitInfo {
  const resolvedRepo = realResolve(repoDir);
  try {
    const commit = execFileSync('git', ['rev-parse', 'HEAD'], {
      cwd: resolvedRepo,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
    const statusArgs = ['status', '--porcelain', '--', '.'];
    if (excludeDir) {
      const topLevel = execFileSync('git', ['rev-parse', '--show-toplevel'], {
        cwd: resolvedRepo,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      }).trim();
      const realTop = realResolve(topLevel);
      const rel = path
        .relative(realTop, realResolve(excludeDir))
        .replace(/\\/g, '/')
        .replace(/\/+$/, '');
      if (rel && !rel.startsWith('..') && !path.isAbsolute(rel)) {
        const relFromRepo = path
          .relative(resolvedRepo, path.resolve(topLevel, rel))
          .replace(/\\/g, '/')
          .replace(/\/+$/, '');
        if (relFromRepo && !relFromRepo.startsWith('..') && !path.isAbsolute(relFromRepo)) {
          statusArgs.push(`:(exclude)${relFromRepo}`);
        }
      }
    }
    const porcelain = execFileSync('git', statusArgs, {
      cwd: resolvedRepo,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const rawLines = porcelain.split(/\r?\n/).filter((line) => line.length > 0);
    const dirty = rawLines.length > 0;
    const dirtyFiles = dirty ? rawLines.slice(0, 20).map((line) => line.slice(3).trim()) : undefined;
    return {
      commit,
      dirty,
      ...(dirtyFiles ? { dirtyFiles } : {}),
    };
  } catch (err) {
    const details = err instanceof Error ? err.message : String(err);
    throw new GitRepoError(getStrings(locale).results.gitRepoError(resolvedRepo, details));
  }
}

/**
 * True when commits `a` and `b` have the same tree outside the documentation
 * package (`packageDir`, absolute or relative to the git top level). Commits that
 * only touch the package folder are therefore equivalent. Any error (unknown ref,
 * not a repo) counts as not equivalent.
 */
export function sameCodeTree(
  repoDir: string,
  a: string,
  b: string,
  packageDir?: string,
): boolean {
  const run = (cwd: string, args: string[]): string =>
    execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  if (a.startsWith('-') || b.startsWith('-')) return false;
  try {
    const top = run(repoDir, ['rev-parse', '--show-toplevel']);
    const ra = run(top, ['rev-parse', '--verify', `${a}^{commit}`]);
    const rb = run(top, ['rev-parse', '--verify', `${b}^{commit}`]);
    if (ra === rb) return true;
    let rel = '';
    if (packageDir) {
      rel = path.isAbsolute(packageDir)
        ? path.relative(realResolve(top), realResolve(packageDir))
        : packageDir;
      rel = rel.replace(/\\/g, '/').replace(/^\.\/+/, '').replace(/\/+$/, '');
      if (rel === '.' || rel.startsWith('..')) rel = '';
    }
    const args = ['diff', '--quiet', ra, rb, '--', '.'];
    if (rel) args.push(`:(exclude)${rel}`);
    execFileSync('git', args, { cwd: top, stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

/** Committer date of HEAD, or undefined when it cannot be read. */
export function readHeadCommitDate(repoDir: string): Date | undefined {
  try {
    const out = execFileSync('git', ['log', '-1', '--format=%cI', 'HEAD'], {
      cwd: realResolve(repoDir),
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
    const date = new Date(out);
    return Number.isNaN(date.getTime()) ? undefined : date;
  } catch {
    return undefined;
  }
}

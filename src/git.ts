import { execFileSync } from 'node:child_process';
import path from 'node:path';
import type { Locale } from './config.js';
import { getStrings } from './i18n.js';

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
  const resolvedRepo = path.resolve(repoDir);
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
      const rel = path
        .relative(topLevel, path.resolve(excludeDir))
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

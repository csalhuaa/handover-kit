import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Locale } from '../../config.js';
import { getStrings } from '../../i18n.js';
import type { FileSnippet } from '../contract.js';

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_CONTEXT_LINES = 50;

const ALLOWED_ENV_SUFFIX_RE = /\.(?:example|sample|template)$/i;

export class FileApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'FileApiError';
  }
}

function normalizeForCompare(p: string): string {
  const resolved = path.resolve(p);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

function isInsideDir(rootDir: string, candidatePath: string): boolean {
  const normRoot = normalizeForCompare(rootDir);
  const normCandidate = normalizeForCompare(candidatePath);
  if (normCandidate === normRoot) return true;
  const prefix = normRoot.endsWith(path.sep) ? normRoot : `${normRoot}${path.sep}`;
  return normCandidate.startsWith(prefix);
}

function isAbsoluteLike(rawPath: string): boolean {
  return (
    path.isAbsolute(rawPath) ||
    rawPath.startsWith('/') ||
    rawPath.startsWith('\\') ||
    /^[A-Za-z]:/.test(rawPath)
  );
}

/** True when a path's basename matches a secret/credential file that must never be served. */
export function isDeniedSecretPath(filePath: string): boolean {
  const base = path.basename(filePath.replace(/\\/g, '/')).toLowerCase();
  if (!base) return false;
  if (base === '.env') return true;
  if (base.startsWith('.env.')) return !ALLOWED_ENV_SUFFIX_RE.test(base);
  if (base.endsWith('.pem') || base.endsWith('.key')) return true;
  if (
    base.startsWith('id_rsa') ||
    base.startsWith('id_ed25519') ||
    base.startsWith('id_ecdsa') ||
    base.startsWith('id_dsa')
  ) {
    return true;
  }
  return false;
}

/** Resolves a repo-relative path strictly inside `repoDir` (rejects escapes, symlinks out, secret basenames). */
export function resolveRepoFile(
  repoDir: string,
  reqPath: string,
  locale: Locale,
): { realPath: string; relPath: string } {
  const s = getStrings(locale).ui;
  if (!reqPath || reqPath.includes('\0') || isAbsoluteLike(reqPath)) {
    throw new FileApiError(403, s.pathDenied);
  }

  let realRepo: string;
  try {
    realRepo = fs.realpathSync.native(path.resolve(repoDir));
  } catch {
    throw new FileApiError(404, s.fileNotFound);
  }

  const candidate = path.resolve(realRepo, reqPath);
  if (!isInsideDir(realRepo, candidate) || isDeniedSecretPath(reqPath)) {
    throw new FileApiError(403, s.pathDenied);
  }

  let realTarget: string;
  try {
    realTarget = fs.realpathSync.native(candidate);
  } catch (err) {
    const code = (err as { code?: string }).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      throw new FileApiError(404, s.fileNotFound);
    }
    throw new FileApiError(403, s.pathDenied);
  }

  if (!isInsideDir(realRepo, realTarget) || isDeniedSecretPath(realTarget)) {
    throw new FileApiError(403, s.pathDenied);
  }

  let stat: fs.Stats;
  try {
    stat = fs.statSync(realTarget);
  } catch {
    throw new FileApiError(404, s.fileNotFound);
  }
  if (!stat.isFile()) {
    throw new FileApiError(403, s.pathDenied);
  }
  if (stat.size > MAX_FILE_BYTES) {
    throw new FileApiError(413, s.fileTooLarge);
  }

  const relPath = path.relative(realRepo, realTarget).replace(/\\/g, '/');
  return { realPath: realTarget, relPath };
}

export function readRepoFileSnippet(options: {
  repoDir: string;
  packageDir?: string;
  reqPath: string;
  line: number;
  context: number;
  locale: Locale;
}): FileSnippet {
  const { repoDir, packageDir, reqPath, locale } = options;
  let resolved: { realPath: string; relPath: string };
  try {
    resolved = resolveRepoFile(repoDir, reqPath, locale);
  } catch (err) {
    // Only fall back to packageDir on 404 (never on 403 path/secret denials).
    if (
      err instanceof FileApiError &&
      err.status === 404 &&
      packageDir &&
      path.resolve(packageDir) !== path.resolve(repoDir)
    ) {
      resolved = resolveRepoFile(packageDir, reqPath, locale);
    } else {
      throw err;
    }
  }
  const { realPath, relPath } = resolved;

  const context = Math.max(0, Math.min(MAX_CONTEXT_LINES, options.context));
  const raw = fs.readFileSync(realPath, 'utf8');
  const allLines = raw.split(/\r?\n/);
  const totalLines = allLines.length;
  const targetLine = Math.max(1, Math.min(Math.max(1, totalLines), options.line));

  const startLine = Math.max(1, targetLine - context);
  const endLine = Math.min(totalLines, targetLine + context);
  const lines = totalLines === 0 ? [] : allLines.slice(startLine - 1, endLine);
  const targetText = totalLines === 0 ? '' : (allLines[targetLine - 1] ?? '');
  const sha256 = createHash('sha256').update(targetText, 'utf8').digest('hex');

  return {
    file: relPath,
    startLine,
    lines,
    sha256,
  };
}

export function parseFileQuery(
  searchParams: URLSearchParams,
  locale: Locale,
): { reqPath: string; line: number; context: number } {
  const s = getStrings(locale).ui;
  const reqPath = searchParams.get('path');
  if (!reqPath) {
    throw new FileApiError(400, s.invalidQuery('path'));
  }

  const lineRaw = searchParams.get('line');
  let line = 1;
  if (lineRaw !== null && lineRaw !== '') {
    if (!/^\d+$/.test(lineRaw) || Number(lineRaw) < 1) {
      throw new FileApiError(400, s.invalidQuery('line'));
    }
    line = Number(lineRaw);
  }

  const contextRaw = searchParams.get('context');
  let context = 3;
  if (contextRaw !== null && contextRaw !== '') {
    if (!/^\d+$/.test(contextRaw)) {
      throw new FileApiError(400, s.invalidQuery('context'));
    }
    context = Number(contextRaw);
  }

  return { reqPath, line, context };
}

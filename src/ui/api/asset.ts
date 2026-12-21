import fs from 'node:fs';
import path from 'node:path';
import { isDeniedSecretPath } from './file.js';

export const ASSET_MIME_TYPES: Readonly<Record<string, string>> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.pdf': 'application/pdf',
};

export const SVG_CSP_VALUE = "default-src 'none'; style-src 'unsafe-inline'";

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

export interface ResolvedAsset {
  realPath: string;
  contentType: string;
  isSvg: boolean;
  size: number;
}

/**
 * Resolves a package-relative asset path strictly inside `packageDir`.
 * Returns null if missing, outside the package jail, symlink escape, secret, or disallowed extension.
 */
export function resolvePackageAsset(packageDir: string, reqPath: string | null): ResolvedAsset | null {
  if (!reqPath || reqPath.includes('\0') || isAbsoluteLike(reqPath)) {
    return null;
  }

  const reqExt = path.extname(reqPath).toLowerCase();
  if (!Object.prototype.hasOwnProperty.call(ASSET_MIME_TYPES, reqExt)) {
    return null;
  }

  let realPkg: string;
  try {
    realPkg = fs.realpathSync.native(path.resolve(packageDir));
  } catch {
    return null;
  }

  const candidate = path.resolve(realPkg, reqPath);
  if (!isInsideDir(realPkg, candidate) || isDeniedSecretPath(reqPath)) {
    return null;
  }

  let realTarget: string;
  try {
    realTarget = fs.realpathSync.native(candidate);
  } catch {
    return null;
  }

  if (!isInsideDir(realPkg, realTarget) || isDeniedSecretPath(realTarget)) {
    return null;
  }

  const targetExt = path.extname(realTarget).toLowerCase();
  const contentType = ASSET_MIME_TYPES[targetExt];
  if (!contentType) {
    return null;
  }

  let stat: fs.Stats;
  try {
    stat = fs.statSync(realTarget);
  } catch {
    return null;
  }
  if (!stat.isFile()) {
    return null;
  }

  return {
    realPath: realTarget,
    contentType,
    isSvg: targetExt === '.svg',
    size: stat.size,
  };
}

import fs from 'node:fs';
import path from 'node:path';
import { FLOW_IMAGES_DIR, listFlowImages } from '../../diagrams/flow/export.js';
import { getDocumentOutputFilename, type LoadedPackage, type ResolvedDocument } from '../../manifest.js';
import { isDeniedSecretPath } from './file.js';

export const ASSET_MIME_TYPES: Readonly<Record<string, string>> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

export const SVG_CSP_VALUE = "default-src 'none'; style-src 'unsafe-inline'";

/** GET /api/asset URL of a package-relative path. */
export function assetUrl(relPath: string): string {
  return `/api/asset?path=${encodeURIComponent(relPath)}`;
}

/** The built Word and PDF files of a document; the URLs are null when the file does not exist. */
export function builtDocumentFiles(
  doc: ResolvedDocument,
  mode: LoadedPackage['mode'],
): { docxPath: string; docxUrl: string | null; pdfUrl: string | null; images?: Array<{ name: string; url: string }> } {
  const docxName = getDocumentOutputFilename(doc, mode);
  const pdfName = docxName.replace(/\.docx$/i, '.pdf');
  const urlOf = (name: string): string | null =>
    fs.existsSync(path.join(doc.dir, 'dist', name)) ? assetUrl(`${doc.relDir}/dist/${name}`) : null;
  const images = listFlowImages(path.join(doc.dir, 'dist')).map((name) => ({
    name,
    url: assetUrl(`${doc.relDir}/dist/${FLOW_IMAGES_DIR}/${name}`),
  }));
  return {
    docxPath: path.join(doc.dir, 'dist', docxName),
    docxUrl: urlOf(docxName),
    pdfUrl: urlOf(pdfName),
    ...(images.length > 0 ? { images } : {}),
  };
}

/** `Content-Disposition` for a download; the name is percent-encoded (RFC 5987), so it cannot inject headers. */
export function attachmentDisposition(filePath: string): string {
  // Round trip through UTF-8 replaces lone surrogates, which encodeURIComponent rejects.
  const name = Buffer.from(path.basename(filePath), 'utf8').toString('utf8');
  const encoded = encodeURIComponent(name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return `attachment; filename*=UTF-8''${encoded}`;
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

export interface ResolvedAsset {
  realPath: string;
  contentType: string;
  isSvg: boolean;
  /** Only offered as a download, never shown inline. */
  downloadOnly: boolean;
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
    downloadOnly: targetExt === '.docx',
    size: stat.size,
  };
}

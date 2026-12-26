import fs from 'node:fs';
import path from 'node:path';
import { imageSize } from 'image-size';
import {
  diagramPngPath,
  diagramState,
  variantOf,
  isDiagramSource,
  listDiagramSourcesInDir,
} from '../../diagrams/index.js';
import { flowCaptures } from '../../diagrams/flow/sources.js';
import { buildVariableContext, loadDocumentSource, resolveVariables, type DocumentSource } from '../../document.js';
import { FINDINGS_FILENAME, loadFindings, type Finding } from '../../findings.js';
import type { LoadedPackage, ResolvedDocument } from '../../manifest.js';
import {
  parseManual,
  resolveFigureImagePath,
  resolveFigureSourcePath,
} from '../../manual/parse.js';
import { listRecipeShots } from '../../recapture/run.js';
import { loadAllResults, type StoredTestResult } from '../../results.js';
import type { EvidenceItem, EvidenceResponse } from '../contract.js';
import { assetUrl } from './asset.js';
import { isDeniedSecretPath } from './file.js';

const MAX_SOURCE_CHARS = 20_000;

type Usage = EvidenceItem['usedIn'][number];

const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg']);

function normalizeFsPath(p: string): string {
  const resolved = path.resolve(p);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

function listImageFilesRecursive(rootDir: string, relPrefix = ''): string[] {
  if (!fs.existsSync(rootDir)) {
    return [];
  }
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(rootDir, { withFileTypes: true });
  } catch {
    return [];
  }
  const files: string[] = [];
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
    const full = path.join(rootDir, entry.name);
    if (entry.isDirectory()) {
      files.push(...listImageFilesRecursive(full, rel));
    } else if (entry.isFile() && IMAGE_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
      files.push(rel);
    }
  }
  return files;
}

function readStaticAllowlist(capturesDir: string): Set<string> {
  const staticPath = path.join(capturesDir, 'static.txt');
  const allowed = new Set<string>();
  if (!fs.existsSync(staticPath)) {
    return allowed;
  }
  const raw = fs.readFileSync(staticPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const withoutComment = line.replace(/#.*$/, '').trim();
    if (!withoutComment) continue;
    const normalized = withoutComment.replace(/\\/g, '/');
    allowed.add(normalized.toLowerCase());
    allowed.add(path.posix.basename(normalized).toLowerCase());
  }
  return allowed;
}

export function readImageDimensions(absPath: string): { width: number | null; height: number | null } {
  try {
    const buf = fs.readFileSync(absPath);
    const dims = imageSize(buf);
    return {
      width: typeof dims.width === 'number' && Number.isFinite(dims.width) ? dims.width : null,
      height: typeof dims.height === 'number' && Number.isFinite(dims.height) ? dims.height : null,
    };
  } catch {
    return { width: null, height: null };
  }
}

/** The diagram source text, only when its real path stays inside the package and is not a secret. */
function readDiagramText(pkgDir: string, absSource: string): string | null {
  try {
    const realPkg = fs.realpathSync.native(pkgDir);
    const real = fs.realpathSync.native(absSource);
    const rel = path.relative(realPkg, real);
    if (!rel || rel.startsWith('..') || path.isAbsolute(rel) || isDeniedSecretPath(real)) return null;
    return fs.readFileSync(real, 'utf8').slice(0, MAX_SOURCE_CHARS);
  } catch {
    return null;
  }
}

/** The document text with its variables resolved, line by line; the raw text when the package data cannot be read. */
function readMarkdown(pkg: LoadedPackage, doc: ResolvedDocument, source: DocumentSource): string {
  if (!source.markdown.includes('{{')) return source.markdown;
  try {
    const findings: Finding[] = loadFindings(path.join(pkg.dir, FINDINGS_FILENAME), pkg.config.locale);
    const results: StoredTestResult[] = loadAllResults(pkg.dir, pkg.config.locale);
    return resolveVariables(source, buildVariableContext(pkg, doc, findings, results), pkg.config.locale).markdown;
  } catch {
    return source.markdown;
  }
}

export async function buildEvidenceResponse(pkg: LoadedPackage): Promise<EvidenceResponse> {
  const locale = pkg.config.locale;
  const referencedPaths = new Set<string>();
  const usages = new Map<string, Usage[]>();
  const addUsage = (absPath: string, usage: Usage): void => {
    const key = normalizeFsPath(absPath);
    usages.set(key, [...(usages.get(key) ?? []), usage]);
  };
  /** Figures using any of these files (a diagram can be referenced by its source or its PNG), once per line. */
  const usedIn = (...absPaths: string[]): Usage[] => {
    const found = new Map<string, Usage>();
    for (const abs of absPaths) {
      for (const u of usages.get(normalizeFsPath(abs)) ?? []) found.set(`${u.document}\0${u.file}\0${u.line}`, u);
    }
    return [...found.values()];
  };

  if (pkg.config.brand.logo) {
    referencedPaths.add(normalizeFsPath(path.resolve(pkg.dir, pkg.config.brand.logo)));
  }

  for (const doc of pkg.documents) {
    const source = loadDocumentSource(doc.dir, doc.relDir);
    if (!source) continue;
    const parsed = parseManual(readMarkdown(pkg, doc, source));
    for (const block of parsed.blocks) {
      if (block.type !== 'figure') continue;
      for (const img of block.images) {
        const resolvedImg = resolveFigureImagePath(doc.dir, img.path);
        referencedPaths.add(normalizeFsPath(resolvedImg));
        const resolvedSrc = resolveFigureSourcePath(doc.dir, img.path);
        referencedPaths.add(normalizeFsPath(resolvedSrc));

        const loc = source.mapLine(block.line);
        const caption = block.inlines.map((n) => n.text).join('').trim() || block.caption.trim() || null;
        const usage: Usage = { document: doc.type, file: loc.file, line: loc.line ?? block.line ?? 1, caption };
        addUsage(resolvedImg, usage);
        if (normalizeFsPath(resolvedSrc) !== normalizeFsPath(resolvedImg)) addUsage(resolvedSrc, usage);
        for (const capture of flowCaptures(resolvedSrc)) {
          referencedPaths.add(normalizeFsPath(capture));
          addUsage(capture, usage);
        }
      }
    }
  }

  const items: EvidenceItem[] = [];

  // A document left out of the delivery still owns the screenshots that the others show.
  for (const doc of [...pkg.documents, ...pkg.excluded]) {
    const assetsDir = path.join(doc.dir, 'assets');
    const capturesDir = path.join(doc.dir, 'captures');
    const hasCapturesDir = fs.existsSync(capturesDir) && fs.statSync(capturesDir).isDirectory();

    let recipeShotByLower: Map<string, string> | null = null;
    const staticAllowlist = hasCapturesDir ? readStaticAllowlist(capturesDir) : new Set<string>();
    if (hasCapturesDir) {
      try {
        const shots = await listRecipeShots(doc.dir, locale);
        recipeShotByLower = new Map<string, string>();
        for (const shotName of shots) {
          recipeShotByLower.set(shotName.toLowerCase(), shotName);
        }
      } catch {
        recipeShotByLower = null;
      }
    }

    const matchedShots = new Set<string>();
    const docItems: EvidenceItem[] = [];

    // Captures under documents/<doc>/assets/
    for (const relAsset of listImageFilesRecursive(assetsDir).sort()) {
      const absAsset = path.resolve(assetsDir, relAsset);
      const pkgRel = path.relative(pkg.dir, absAsset).replace(/\\/g, '/');
      const normalizedRel = relAsset.replace(/\\/g, '/').toLowerCase();
      const base = path.posix.basename(normalizedRel);
      const stem = path.posix.basename(normalizedRel, path.posix.extname(normalizedRel));
      const assetRelForStatic = `assets/${normalizedRel}`;

      const recipeMatch = recipeShotByLower
        ? (recipeShotByLower.get(stem) ?? recipeShotByLower.get(base) ?? null)
        : null;
      if (recipeMatch) {
        matchedShots.add(recipeMatch.toLowerCase());
      }

      const isStatic =
        staticAllowlist.has(base) ||
        staticAllowlist.has(normalizedRel) ||
        staticAllowlist.has(assetRelForStatic);
      const orphan = !referencedPaths.has(normalizeFsPath(absAsset));
      const missingRecipe =
        hasCapturesDir &&
        recipeShotByLower !== null &&
        !orphan &&
        !isDiagramSource(normalizedRel) &&
        recipeMatch === null &&
        !isStatic;
      const dims = readImageDimensions(absAsset);

      docItems.push({
        kind: 'capture',
        document: doc.type,
        file: pkgRel,
        url: assetUrl(pkgRel),
        state: 'fresh',
        source: recipeMatch,
        orphan,
        missingRecipe,
        width: dims.width,
        height: dims.height,
        usedIn: usedIn(absAsset),
        sourceFile: null,
        sourceText: null,
      });
    }

    // Any image files placed directly inside documents/<doc>/captures/
    if (hasCapturesDir) {
      for (const relCap of listImageFilesRecursive(capturesDir).sort()) {
        const absCap = path.resolve(capturesDir, relCap);
        const pkgRel = path.relative(pkg.dir, absCap).replace(/\\/g, '/');
        const normalizedRel = relCap.replace(/\\/g, '/').toLowerCase();
        const base = path.posix.basename(normalizedRel);
        const stem = path.posix.basename(normalizedRel, path.posix.extname(normalizedRel));
        const recipeMatch = recipeShotByLower
          ? (recipeShotByLower.get(stem) ?? recipeShotByLower.get(base) ?? null)
          : null;
        if (recipeMatch) {
          matchedShots.add(recipeMatch.toLowerCase());
        }
        const isStatic = staticAllowlist.has(base) || staticAllowlist.has(normalizedRel);
        const orphan = !referencedPaths.has(normalizeFsPath(absCap));
        const missingRecipe =
          recipeShotByLower !== null &&
          !orphan &&
          !isDiagramSource(normalizedRel) &&
          recipeMatch === null &&
          !isStatic;
        const dims = readImageDimensions(absCap);

        docItems.push({
          kind: 'capture',
          document: doc.type,
          file: pkgRel,
          url: assetUrl(pkgRel),
          state: 'fresh',
          source: recipeMatch,
          orphan,
          missingRecipe,
          width: dims.width,
          height: dims.height,
          usedIn: usedIn(absCap),
          sourceFile: null,
          sourceText: null,
        });
      }
    }

    // Declared recipe shots whose PNG has not been captured yet
    if (recipeShotByLower) {
      for (const [lower, shotName] of recipeShotByLower) {
        if (matchedShots.has(lower)) continue;
        const expectedAbs = path.resolve(assetsDir, `${shotName}.png`);
        const pkgRel = path.relative(pkg.dir, expectedAbs).replace(/\\/g, '/');
        const orphan = !referencedPaths.has(normalizeFsPath(expectedAbs));
        docItems.push({
          kind: 'capture',
          document: doc.type,
          file: pkgRel,
          url: assetUrl(pkgRel),
          state: 'missing',
          source: shotName,
          orphan,
          missingRecipe: false,
          width: null,
          height: null,
          usedIn: usedIn(expectedAbs),
          sourceFile: null,
          sourceText: null,
        });
      }
    }

    // Diagrams under documents/<doc>/diagramas/*.{mmd,drawio}
    for (const absSource of listDiagramSourcesInDir(doc.dir)) {
      const pngAbs = diagramPngPath(absSource, variantOf(doc));
      const state = diagramState(absSource, variantOf(doc));
      const pkgRel = path.relative(pkg.dir, pngAbs).replace(/\\/g, '/');
      const sourceRel = path.relative(pkg.dir, absSource).replace(/\\/g, '/');
      const orphan =
        !referencedPaths.has(normalizeFsPath(absSource)) &&
        !referencedPaths.has(normalizeFsPath(pngAbs));
      const dims = state === 'missing' ? { width: null, height: null } : readImageDimensions(pngAbs);
      const sourceText = readDiagramText(pkg.dir, absSource);

      docItems.push({
        kind: 'diagram',
        document: doc.type,
        file: pkgRel,
        url: assetUrl(pkgRel),
        state,
        source: sourceRel,
        orphan,
        missingRecipe: false,
        width: dims.width,
        height: dims.height,
        usedIn: usedIn(absSource, pngAbs),
        sourceFile: sourceText === null ? null : sourceRel,
        sourceText,
      });
    }

    docItems.sort((a, b) => {
      if (a.kind !== b.kind) return a.kind < b.kind ? -1 : 1;
      return a.file < b.file ? -1 : a.file > b.file ? 1 : 0;
    });
    items.push(...(pkg.documents.includes(doc) ? docItems : docItems.filter((item) => item.usedIn.length > 0)));
  }

  return { items };
}

/**
 * Screenshots shared between documents: a figure may point at another document's `assets/`
 * (`../manual-usuario/assets/x.png`), so nothing is copied and one recapture reaches every document.
 */
import fs from 'node:fs';
import path from 'node:path';
import { loadDocumentSource } from './document.js';
import { resolveFigureImagePath, parseManual } from './manual/parse.js';

export function normalizeImagePath(p: string): string {
  const resolved = path.resolve(p);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

/** The folder of the document whose `assets/` holds the image, or null when it is not in one. */
export function assetOwnerDir(imagePath: string): string | null {
  let dir = path.dirname(path.resolve(imagePath));
  while (path.dirname(dir) !== dir) {
    if (path.basename(dir).toLowerCase() === 'assets') return path.dirname(dir);
    dir = path.dirname(dir);
  }
  return null;
}

/** Images of this document that the text of a sibling document shows. */
export function imagesUsedBySiblings(docDir: string): Set<string> {
  const used = new Set<string>();
  const own = normalizeImagePath(docDir);
  const prefix = normalizeImagePath(path.join(docDir, 'assets')) + path.sep;
  const parent = path.dirname(path.resolve(docDir));
  for (const entry of fs.readdirSync(parent, { withFileTypes: true })) {
    const dir = path.join(parent, entry.name);
    if (!entry.isDirectory() || normalizeImagePath(dir) === own) continue;
    let markdown: string | undefined;
    try {
      markdown = loadDocumentSource(dir, entry.name)?.markdown;
    } catch {
      continue; // a broken sibling is reported by its own lint
    }
    if (!markdown) continue;
    for (const block of parseManual(markdown).blocks) {
      if (block.type !== 'figure') continue;
      for (const img of block.images) {
        const abs = normalizeImagePath(resolveFigureImagePath(dir, img.path));
        if (abs.startsWith(prefix)) used.add(abs);
      }
    }
  }
  return used;
}

import { createHash } from 'node:crypto';
import fs from 'node:fs';

/** File extensions of diagram sources that are rendered to a PNG next to the source. */
export const DIAGRAM_EXTENSIONS = ['.mmd', '.drawio'] as const;
export type DiagramKind = 'mermaid' | 'drawio';

export const DIAGRAM_SCALE = 2;
export const DIAGRAM_DIRNAME = 'diagramas';

export function diagramKind(filePath: string): DiagramKind | null {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.mmd')) return 'mermaid';
  if (lower.endsWith('.drawio')) return 'drawio';
  return null;
}

export function isDiagramSource(filePath: string): boolean {
  return diagramKind(filePath) !== null;
}

/** Rendered image committed next to the source: `diagramas/x.drawio` -> `diagramas/x.drawio.png`. */
export function diagramPngPath(sourcePath: string): string {
  return `${sourcePath}.png`;
}

/** Sidecar holding the hash of the source the PNG was rendered from. */
export function diagramMetaPath(sourcePath: string): string {
  return `${sourcePath}.png.json`;
}

export interface DiagramMeta {
  sourceSha256: string;
  renderer: string;
  scale: number;
}

/** SHA-256 of the source with line endings normalised, so Windows and Linux checkouts agree. */
export function hashDiagramText(content: string): string {
  return createHash('sha256').update(content.replace(/\r\n?/g, '\n'), 'utf8').digest('hex');
}

export function hashDiagramSource(sourcePath: string): string {
  return hashDiagramText(fs.readFileSync(sourcePath, 'utf8'));
}

export function readDiagramMeta(sourcePath: string): DiagramMeta | null {
  try {
    const raw = JSON.parse(fs.readFileSync(diagramMetaPath(sourcePath), 'utf8')) as Partial<DiagramMeta>;
    if (typeof raw.sourceSha256 !== 'string') return null;
    return {
      sourceSha256: raw.sourceSha256,
      renderer: typeof raw.renderer === 'string' ? raw.renderer : '',
      scale: typeof raw.scale === 'number' ? raw.scale : DIAGRAM_SCALE,
    };
  } catch {
    return null;
  }
}

export type DiagramState = 'fresh' | 'stale' | 'missing';

/**
 * `fresh`: PNG exists and was rendered from the current source.
 * `stale`: PNG exists but the source changed (or the sidecar is missing).
 * `missing`: no PNG at all.
 */
export function diagramState(sourcePath: string): DiagramState {
  if (!fs.existsSync(diagramPngPath(sourcePath))) return 'missing';
  const meta = readDiagramMeta(sourcePath);
  if (!meta) return 'stale';
  return meta.sourceSha256 === hashDiagramSource(sourcePath) ? 'fresh' : 'stale';
}

import { createHash } from 'node:crypto';
import fs from 'node:fs';
import type { FlowVariant } from './flow/layout.js';
import { hashFlowSource } from './flow/sources.js';

/** File extensions of diagram sources that are rendered to a PNG next to the source. */
export const DIAGRAM_EXTENSIONS = ['.mmd', '.drawio', '.flujo.yaml'] as const;
export type DiagramKind = 'mermaid' | 'drawio' | 'flow';
export type { FlowVariant } from './flow/layout.js';

export const DIAGRAM_SCALE = 2;
export const DIAGRAM_DIRNAME = 'diagramas';

export function diagramKind(filePath: string): DiagramKind | null {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.mmd')) return 'mermaid';
  if (lower.endsWith('.drawio')) return 'drawio';
  if (lower.endsWith('.flujo.yaml')) return 'flow';
  return null;
}

export function isDiagramSource(filePath: string): boolean {
  return diagramKind(filePath) !== null;
}

/** Rendered image committed next to the source: `diagramas/x.drawio` -> `diagramas/x.drawio.png`. */
export function diagramPngPath(sourcePath: string, variant: FlowVariant = 'portrait'): string {
  // Only flows have a second drawing, for landscape pages.
  return variant === 'wide' && diagramKind(sourcePath) === 'flow' ? `${sourcePath}.wide.png` : `${sourcePath}.png`;
}

/** Sidecar holding the hash of the source the PNG was rendered from. */
export function diagramMetaPath(sourcePath: string, variant: FlowVariant = 'portrait'): string {
  return `${diagramPngPath(sourcePath, variant)}.json`;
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
  if (diagramKind(sourcePath) === 'flow') return hashFlowSource(sourcePath);
  return hashDiagramText(fs.readFileSync(sourcePath, 'utf8'));
}

export function readDiagramMeta(sourcePath: string, variant: FlowVariant = 'portrait'): DiagramMeta | null {
  try {
    const raw = JSON.parse(fs.readFileSync(diagramMetaPath(sourcePath, variant), 'utf8')) as Partial<DiagramMeta>;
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
export function diagramState(sourcePath: string, variant: FlowVariant = 'portrait'): DiagramState {
  if (!fs.existsSync(diagramPngPath(sourcePath, variant))) return 'missing';
  const meta = readDiagramMeta(sourcePath, variant);
  if (!meta) return 'stale';
  return meta.sourceSha256 === hashDiagramSource(sourcePath) ? 'fresh' : 'stale';
}

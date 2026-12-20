import fs from 'node:fs';
import path from 'node:path';
import type { Locale } from '../config.js';
import { getStrings } from '../i18n.js';
import { resolveFigureSourcePath, type ParsedManual } from '../manual/parse.js';
import {
  DIAGRAM_DIRNAME,
  DIAGRAM_SCALE,
  diagramKind,
  diagramMetaPath,
  diagramPngPath,
  diagramState,
  hashDiagramSource,
  isDiagramSource,
  type DiagramState,
} from './paths.js';
import {
  createDefaultRenderers,
  DiagramToolMissingError,
  tempPngPath,
  type DiagramRenderers,
} from './render.js';

export * from './paths.js';
export { DiagramToolMissingError, findDrawioBinary, createDefaultRenderers } from './render.js';
export type { DiagramRenderers } from './render.js';

/** Diagram sources (absolute paths) referenced by the figures of a parsed document. */
export function collectReferencedDiagrams(manualDir: string, parsed: ParsedManual): string[] {
  const out = new Set<string>();
  for (const block of parsed.blocks) {
    if (block.type !== 'figure') continue;
    for (const img of block.images) {
      const source = resolveFigureSourcePath(manualDir, img.path);
      if (isDiagramSource(source) && fs.existsSync(source)) out.add(source);
    }
  }
  return [...out];
}

/** Every diagram source in `<doc>/diagramas/`, referenced or not. */
export function listDiagramSourcesInDir(manualDir: string): string[] {
  const dir = path.join(manualDir, DIAGRAM_DIRNAME);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isFile() && isDiagramSource(e.name))
    .map((e) => path.join(dir, e.name))
    .sort();
}

export type DiagramOutcomeStatus = 'cached' | 'rendered' | 'stale-used' | 'failed';

export interface DiagramOutcome {
  source: string;
  status: DiagramOutcomeStatus;
  /** Localized detail for `stale-used` and `failed`. */
  message?: string;
}

export interface EnsureDiagramsOptions {
  locale: Locale;
  /** Brand colour and font for Mermaid. */
  primaryColor?: string;
  font?: string;
  /** Re-render even when the cached PNG matches the source. */
  force?: boolean;
  /** Display name of a source in messages (default: its file name). */
  display?: (absSource: string) => string;
  renderers?: DiagramRenderers;
}

/**
 * Makes the cached PNG of each diagram current. Fresh ones are not touched (the renderer is never
 * called). A stale one that cannot be re-rendered keeps its old PNG (`stale-used`); a missing one that
 * cannot be rendered is `failed`.
 */
export async function ensureDiagrams(
  sources: string[],
  options: EnsureDiagramsOptions,
): Promise<DiagramOutcome[]> {
  const d = getStrings(options.locale).diagrams;
  const own = options.renderers ? null : createDefaultRenderers();
  const renderers = options.renderers ?? (own as DiagramRenderers);
  const outcomes: DiagramOutcome[] = [];
  try {
    for (const source of sources) {
      const name = options.display ? options.display(source) : path.basename(source);
      const state = diagramState(source);
      if (state === 'fresh' && !options.force) {
        outcomes.push({ source, status: 'cached' });
        continue;
      }
      const png = diagramPngPath(source);
      const tmp = tempPngPath(png);
      try {
        const kind = diagramKind(source);
        const hash = hashDiagramSource(source);
        fs.mkdirSync(path.dirname(png), { recursive: true });
        if (kind === 'mermaid') {
          await renderers.mermaid(fs.readFileSync(source, 'utf8').replace(/\r\n?/g, '\n'), tmp, {
            primaryColor: options.primaryColor ?? '#1F3A5F',
            font: options.font ?? 'Calibri',
          });
        } else {
          await renderers.drawio(source, tmp);
        }
        fs.renameSync(tmp, png);
        fs.writeFileSync(
          diagramMetaPath(source),
          `${JSON.stringify(
            { sourceSha256: hash, renderer: kind === 'mermaid' ? 'mermaid' : 'drawio-desktop', scale: DIAGRAM_SCALE },
            null,
            2,
          )}\n`,
          'utf8',
        );
        outcomes.push({ source, status: 'rendered' });
      } catch (err) {
        fs.rmSync(tmp, { force: true });
        const detail = describeRenderError(err, name, source, d);
        outcomes.push({
          source,
          status: state === 'stale' ? 'stale-used' : 'failed',
          message: state === 'stale' ? d.staleUsed(name, detail) : detail,
        });
      }
    }
  } finally {
    if (own) await own.close?.();
  }
  return outcomes;
}

function describeRenderError(
  err: unknown,
  name: string,
  source: string,
  d: ReturnType<typeof getStrings>['diagrams'],
): string {
  if (err instanceof DiagramToolMissingError) {
    return err.tool === 'drawio' ? d.drawioMissing(name) : d.chromiumMissing(name);
  }
  const text = err instanceof Error ? err.message : String(err);
  return d.renderFailed(name, diagramKind(source) === 'mermaid' ? 'Mermaid' : 'draw.io', text.trim().split('\n').slice(0, 6).join('\n'));
}

export function diagramStateOf(source: string): DiagramState {
  return diagramState(source);
}

/** Writes generated diagram sources (e.g. ER diagrams) under the document dir when their content changed. */
export function writeGeneratedDiagrams(manualDir: string, generated: Record<string, string>): void {
  for (const [rel, content] of Object.entries(generated)) {
    const abs = path.join(manualDir, rel);
    const normalized = content.replace(/\r\n?/g, '\n');
    if (fs.existsSync(abs) && fs.readFileSync(abs, 'utf8').replace(/\r\n?/g, '\n') === normalized) continue;
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, normalized, 'utf8');
  }
}

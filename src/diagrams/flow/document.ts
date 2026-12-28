import fs from 'node:fs';
import path from 'node:path';
import type { Locale } from '../../config.js';
import { resolveFigureSourcePath, type BlockNode, type ParsedManual } from '../../manual/parse.js';
import { diagramKind } from '../paths.js';
import { nextSteps, parseFlow, type FlowSpec } from './schema.js';
import { flowCaptures, flowOwnerDir } from './sources.js';
import { flowStrings } from './strings.js';

export interface FlowFigure {
  /** Absolute path of the `.flujo.yaml`. */
  source: string;
  path: string;
  caption: string;
  line: number;
}

export function isFlowSource(filePath: string): boolean {
  return diagramKind(filePath) === 'flow';
}

/** Figures of a parsed document that draw a flow (whether or not the file exists). */
export function flowFigures(docDir: string, parsed: ParsedManual): FlowFigure[] {
  return parsed.blocks.flatMap((block) =>
    block.type !== 'figure'
      ? []
      : block.images
          .filter((img) => isFlowSource(img.path))
          .map((img) => ({ source: resolveFigureSourcePath(docDir, img.path), path: img.path, caption: block.caption, line: block.line })),
  );
}

/** What a completeness audit of a document looked at: its markdown files (named from the package) and its flows. */
export function completenessSources(pkgDir: string, docDir: string, markdownFiles: string[], parsed: ParsedManual): string[] {
  return [...markdownFiles.map((f) => path.resolve(pkgDir, f)), ...flowFigures(docDir, parsed).map((f) => f.source)];
}

/** Screenshots (and their marks) that the flows of a document are drawn from. */
export function flowInputs(docDir: string, parsed: ParsedManual): string[] {
  const out = new Set<string>();
  for (const figure of flowFigures(docDir, parsed)) {
    for (const capture of flowCaptures(figure.source)) {
      out.add(capture);
      out.add(`${capture}.mark.json`);
    }
  }
  return [...out];
}

/** Path of the file a `[[FLUJO ...]]` block names, relative to the document (a bare name is in `diagramas/`). */
export function resolveFlowArg(docDir: string, arg: string): string {
  return path.resolve(docDir, /[\\/]/.test(arg) ? arg : path.join('diagramas', arg));
}

export interface SectionTarget {
  docKey: string;
  anchor: string;
}

/** `anchor` belongs to the document that owns the flow; `doc#anchor` names another one. */
export function sectionTarget(flowSource: string, seccion: string): SectionTarget {
  const hash = seccion.indexOf('#');
  if (hash > 0) return { docKey: seccion.slice(0, hash), anchor: seccion.slice(hash + 1) };
  return { docKey: path.basename(flowOwnerDir(flowSource)), anchor: seccion.replace(/^#/, '') };
}

/** Text printed for a `seccion`, or why it cannot be printed. */
export type SectionResult = { ok: true; text: string } | { ok: false; docKey: string; anchor: string };

export type SectionResolver = (target: SectionTarget) => SectionResult;

/** The steps of a flow as table rows: the same content as the drawing, from the same file. */
export function flowTable(
  spec: FlowSpec,
  flowSource: string,
  locale: Locale,
  section: SectionResolver,
): { caption: string; headers: string[]; rows: string[][]; result: string | null; missing: SectionTarget[] } {
  const s = flowStrings(locale).table;
  const missing: SectionTarget[] = [];
  const sectionText = (seccion: string | undefined): string => {
    if (!seccion) return '';
    const target = sectionTarget(flowSource, seccion);
    const found = section(target);
    if (found.ok) return found.text;
    missing.push(target);
    return '';
  };
  const rows =
    spec.tipo === 'roles'
      ? spec.pasos.map((step, i) => {
          let what = step.accion;
          if (step.pregunta) {
            const answers = step.pregunta.respuestas.map(
              (a) => `${a.texto}: ${a.ir === undefined ? s.ends(a.fin!) : s.goTo(a.ir, a.ir <= i)}.`,
            );
            what += `\n${step.pregunta.texto} ${answers.join(' ')}`;
          } else if (nextSteps(spec, i).length === 0 && spec.fin) what += `\n${s.ends(spec.fin)}`;
          return [String(i + 1), step.rol, what, step.pantalla ?? '', sectionText(step.seccion)];
        })
      : spec.pasos.map((step, i) => [String(i + 1), spec.rol, step.accion, step.pantalla, sectionText(step.seccion)]);
  const headers = [s.headers.n, s.headers.who, s.headers.what, s.headers.screen, s.headers.section];
  // A column nobody fills is not printed.
  const keep = headers.map((_, c) => c < 3 || rows.some((row) => row[c] !== ''));
  return {
    caption: s.caption(spec.titulo),
    headers: headers.filter((_, c) => keep[c]),
    rows: rows.map((row) => row.filter((_, c) => keep[c])),
    result: spec.tipo === 'recorrido' ? s.result(spec.resultado) : null,
    missing,
  };
}

/** Every `seccion` of a flow file that points to a heading that does not exist. */
export function missingSections(flowSource: string, locale: Locale, section: SectionResolver): SectionTarget[] {
  let spec: FlowSpec;
  try {
    spec = parseFlow(fs.readFileSync(flowSource, 'utf8'), locale);
  } catch {
    return []; // lint reports the file itself
  }
  return spec.pasos.flatMap((step) => {
    if (!step.seccion) return [];
    const target = sectionTarget(flowSource, step.seccion);
    return section(target).ok ? [] : [target];
  });
}

export function countFlowSteps(flowSource: string, locale: Locale): number | null {
  try {
    return parseFlow(fs.readFileSync(flowSource, 'utf8'), locale).pasos.length;
  } catch {
    return null;
  }
}

/** Blocks of the section that holds `index`: its heading up to the next one of the same or higher level. */
export function sectionBlocks(blocks: BlockNode[], index: number): BlockNode[] {
  let start = index;
  while (start >= 0 && blocks[start].type !== 'heading') start--;
  const level = start >= 0 ? (blocks[start] as Extract<BlockNode, { type: 'heading' }>).level : 1;
  let end = index + 1;
  while (end < blocks.length) {
    const block = blocks[end];
    if (block.type === 'heading' && block.level <= level) break;
    end++;
  }
  return blocks.slice(Math.max(0, start), end);
}

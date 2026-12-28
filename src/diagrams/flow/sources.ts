import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { imageSize } from 'image-size';
import YAML from 'yaml';
import type { Locale } from '../../config.js';
import { assetOwnerDir } from '../../shared-images.js';
import { flowStrings } from './strings.js';
import { FlowError, parseFlow, type FlowSpec, type PercentBox, type ScreenStep } from './schema.js';

/** Box of the place to press, in percent of the final screenshot, written by recapture next to it. */
export interface MarkBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const markPath = (imagePath: string): string => `${imagePath}.mark.json`;

const sha = (data: Buffer | string): string => createHash('sha256').update(data).digest('hex');

export function writeMark(imagePath: string, box: MarkBox | null): void {
  if (!box) {
    fs.rmSync(markPath(imagePath), { force: true });
    return;
  }
  const round = (n: number) => Math.round(n * 1000) / 1000;
  const mark = { x: round(box.x), y: round(box.y), width: round(box.width), height: round(box.height) };
  fs.writeFileSync(markPath(imagePath), `${JSON.stringify({ imageSha256: sha(fs.readFileSync(imagePath)), mark }, null, 2)}\n`, 'utf8');
}

/** The recorded mark, or `null`; `outdated` when the screenshot is not the one it was measured on. */
export function readMark(imagePath: string): { box: PercentBox | null; outdated: boolean } {
  try {
    const raw = JSON.parse(fs.readFileSync(markPath(imagePath), 'utf8')) as { imageSha256?: string; mark?: MarkBox };
    const m = raw.mark;
    if (!m || ![m.x, m.y, m.width, m.height].every((n) => Number.isFinite(n))) return { box: null, outdated: false };
    if (raw.imageSha256 !== sha(fs.readFileSync(imagePath))) return { box: null, outdated: true };
    return { box: { x: m.x, y: m.y, ancho: m.width, alto: m.height }, outdated: false };
  } catch {
    return { box: null, outdated: false };
  }
}

/** Folder of the document that owns a flow: screenshots resolve against it, so other documents can reuse it. */
export function flowOwnerDir(sourcePath: string): string {
  const dir = path.dirname(path.resolve(sourcePath));
  return path.basename(dir).toLowerCase() === 'diagramas' ? path.dirname(dir) : dir;
}

/** True when `target` (following links) is `root` or lives under it. */
export function isInside(root: string, target: string): boolean {
  const real = (p: string): string => {
    try {
      return fs.realpathSync.native(p);
    } catch {
      return path.resolve(p);
    }
  };
  const rel = path.relative(real(root), real(target));
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

/** Absolute path of a step's screenshot: `assets/x.png` or just `x.png`. */
export function resolveCapture(sourcePath: string, capture: string): string {
  const owner = flowOwnerDir(sourcePath);
  const bare = !/[\\/]/.test(capture);
  return path.resolve(owner, bare ? path.join('assets', capture) : capture);
}

export interface LoadedScreen extends ScreenStep {
  file: string;
  /** Pixel size of the screenshot. */
  width: number;
  height: number;
  /** Place to press: the recipe's mark, else the `marca` of the flow. */
  mark: PercentBox | null;
  markOutdated: boolean;
}

export interface LoadedFlow {
  spec: FlowSpec;
  /** Screenshots of a `recorrido`, in step order. */
  screens: LoadedScreen[];
}

/** Screenshot files a flow source mentions, even when the flow is otherwise invalid. */
export function flowCaptures(sourcePath: string): string[] {
  try {
    const raw = YAML.parse(fs.readFileSync(sourcePath, 'utf8')) as { pasos?: unknown };
    if (!Array.isArray(raw?.pasos)) return [];
    return raw.pasos.flatMap((p: unknown) => {
      const c = p && typeof p === 'object' ? (p as { captura?: unknown }).captura : undefined;
      return typeof c === 'string' && c.trim() ? [resolveCapture(sourcePath, c.trim())] : [];
    });
  } catch {
    return [];
  }
}

/** Reads, validates and resolves a flow file; throws `FlowError`. */
export function loadFlow(sourcePath: string, locale: Locale): LoadedFlow {
  const spec = parseFlow(fs.readFileSync(sourcePath, 'utf8'), locale);
  if (spec.tipo !== 'recorrido') return { spec, screens: [] };
  const s = flowStrings(locale);
  const ownerDir = flowOwnerDir(sourcePath);
  const assets = path.join(ownerDir, 'assets');
  const docsParent = path.dirname(ownerDir);
  const problems: string[] = [];
  const screens: LoadedScreen[] = [];
  spec.pasos.forEach((step, i) => {
    const file = resolveCapture(sourcePath, step.captura);
    const fail = (message: string) => problems.push(`  - ${s.errors.step(i + 1)}: ${message}`);
    const siblingOwner = assetOwnerDir(file);
    const allowedSibling =
      siblingOwner !== null &&
      isInside(docsParent, siblingOwner) &&
      isInside(path.join(siblingOwner, 'assets'), file);
    if (!isInside(assets, file) && !allowedSibling) return fail(s.errors.captureOutside(step.captura));
    if (!fs.existsSync(file)) return fail(s.errors.captureMissing(step.captura));
    let size: { width?: number; height?: number; type?: string };
    try {
      size = imageSize(fs.readFileSync(file));
    } catch {
      return fail(s.errors.captureNotImage(step.captura));
    }
    if (!size.width || !size.height || (size.type !== 'png' && size.type !== 'jpg')) return fail(s.errors.captureNotImage(step.captura));
    const recorded = readMark(file);
    const mark = recorded.box ?? step.marca ?? null;
    const crop = step.recorte;
    if (mark && crop) {
      const cx = mark.x + mark.ancho / 2;
      const cy = mark.y + mark.alto / 2;
      if (cx < crop.x || cx > crop.x + crop.ancho || cy < crop.y || cy > crop.y + crop.alto) return fail(s.errors.markOutsideCrop());
    }
    screens.push({ ...step, file, width: size.width, height: size.height, mark, markOutdated: recorded.outdated });
  });
  if (problems.length > 0) throw new FlowError(problems);
  return { spec, screens };
}

/** Hash of everything the image is drawn from: the YAML, its screenshots and their marks. */
export function hashFlowSource(sourcePath: string): string {
  const parts = [fs.readFileSync(sourcePath, 'utf8').replace(/\r\n?/g, '\n')];
  for (const file of flowCaptures(sourcePath)) {
    parts.push(path.basename(file), fs.existsSync(file) ? sha(fs.readFileSync(file)) : 'missing');
    if (fs.existsSync(markPath(file))) parts.push(fs.readFileSync(markPath(file), 'utf8').replace(/\r\n?/g, '\n'));
  }
  return sha(parts.join('\0'));
}

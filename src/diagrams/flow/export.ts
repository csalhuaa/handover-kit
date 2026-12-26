import fs from 'node:fs';
import path from 'node:path';
import type { Locale } from '../../config.js';
import type { DiagramRenderers } from '../render.js';
import { parseFlow } from './schema.js';

/** Folder, inside a document's `dist/`, of the drawings as loose images. */
export const FLOW_IMAGES_DIR = 'imagenes';
const IMAGE_NAME = /^\d{2}-[a-z0-9-]+\.png$/;
/** 3 device pixels per CSS pixel: 3900 px wide, enough to print or project. */
const PRINT_SCALE = 3;

export function listFlowImages(distDir: string): string[] {
  const dir = path.join(distDir, FLOW_IMAGES_DIR);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((name) => IMAGE_NAME.test(name))
    .sort();
}

/** Removes the images written by an earlier build (only files named as the kit names them). */
export function removeFlowImages(distDir: string): void {
  for (const name of listFlowImages(distDir)) fs.rmSync(path.join(distDir, FLOW_IMAGES_DIR, name), { force: true });
}

function slug(text: string): string {
  const out = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 60)
    .replace(/^-+|-+$/g, '');
  return out || 'flujo';
}

export interface ExportFlowOptions {
  locale: Locale;
  primaryColor: string;
  font: string;
  /** Product name and version, printed small under each drawing. */
  footer: string;
  renderers: DiagramRenderers;
}

/** Writes `dist/imagenes/NN-<slug>.png`, one per drawing, in the order given. Returns the file names. */
export async function exportFlowImages(distDir: string, sources: string[], options: ExportFlowOptions): Promise<string[]> {
  removeFlowImages(distDir);
  const dir = path.join(distDir, FLOW_IMAGES_DIR);
  const names: string[] = [];
  for (const [i, source] of sources.entries()) {
    const title = parseFlow(fs.readFileSync(source, 'utf8'), options.locale).titulo;
    const name = `${String(i + 1).padStart(2, '0')}-${slug(title)}.png`;
    fs.mkdirSync(dir, { recursive: true });
    await options.renderers.flow(source, path.join(dir, name), {
      locale: options.locale,
      primaryColor: options.primaryColor,
      font: options.font,
      footer: options.footer,
      variant: 'wide',
      scale: PRINT_SCALE,
    });
    names.push(name);
  }
  return names;
}

import { execFile } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { promisify } from 'node:util';
import type { Browser } from 'playwright';
import { homeDir, resolveToolOverride, type ToolLocation } from '../tools.js';
import { DIAGRAM_SCALE } from './paths.js';

const execFileAsync = promisify(execFile);
const require = createRequire(import.meta.url);

const DRAWIO_TIMEOUT_MS = 120_000;
const DRAWIO_BORDER_PX = 10;

/** Thrown when a renderer cannot run on this machine (tool not installed). */
export class DiagramToolMissingError extends Error {
  constructor(
    public readonly tool: 'drawio' | 'chromium',
    message: string,
  ) {
    super(message);
    this.name = 'DiagramToolMissingError';
  }
}

export interface MermaidOptions {
  /** Brand colour (#RRGGBB) used as the accent of the theme. */
  primaryColor: string;
  font: string;
}

export interface DiagramRenderers {
  mermaid(source: string, outPng: string, options: MermaidOptions): Promise<void>;
  drawio(sourcePath: string, outPng: string): Promise<void>;
  /** Releases shared resources (browser). */
  close?(): Promise<void>;
}

function hexToRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  const v = m ? m[1] : '1F3A5F';
  return [0, 2, 4].map((i) => Number.parseInt(v.slice(i, i + 2), 16)) as [number, number, number];
}

/** Mixes `hex` with white; `amount` 0 = white, 1 = the colour itself. */
export function tint(hex: string, amount: number): string {
  const rgb = hexToRgb(hex).map((c) => Math.round(255 - (255 - c) * amount));
  return `#${rgb.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

export function mermaidThemeVariables(opts: MermaidOptions): Record<string, string> {
  const accent = /^#[0-9a-f]{6}$/i.test(opts.primaryColor) ? opts.primaryColor : '#1F3A5F';
  const font = `${opts.font}, Calibri, Carlito, "Segoe UI", Arial, Helvetica, sans-serif`;
  return {
    fontFamily: font,
    fontSize: '15px',
    background: '#ffffff',
    primaryColor: tint(accent, 0.14),
    primaryBorderColor: accent,
    primaryTextColor: '#1f2933',
    secondaryColor: '#f3f5f8',
    secondaryBorderColor: '#8794a3',
    secondaryTextColor: '#1f2933',
    tertiaryColor: '#f8fafc',
    tertiaryBorderColor: '#c4ccd6',
    tertiaryTextColor: '#1f2933',
    lineColor: '#52606d',
    textColor: '#1f2933',
    noteBkgColor: '#fff8e1',
    noteBorderColor: '#e0b84c',
    noteTextColor: '#1f2933',
    actorBkg: tint(accent, 0.1),
    actorBorder: accent,
    actorTextColor: '#1f2933',
    signalColor: '#52606d',
    signalTextColor: '#1f2933',
    labelBoxBkgColor: tint(accent, 0.1),
    labelBoxBorderColor: accent,
    activationBkgColor: tint(accent, 0.25),
    activationBorderColor: accent,
    attributeBackgroundColorOdd: '#ffffff',
    attributeBackgroundColorEven: '#f3f5f8',
    edgeLabelBackground: '#ffffff',
    clusterBkg: '#f8fafc',
    clusterBorder: '#c4ccd6',
  };
}

function resolveMermaidBundle(): string {
  try {
    return require.resolve('mermaid/dist/mermaid.min.js');
  } catch {
    const pkgJson = require.resolve('mermaid/package.json');
    return path.join(path.dirname(pkgJson), 'dist', 'mermaid.min.js');
  }
}

/** Renders a Mermaid source to a PNG with the Playwright Chromium and the local `mermaid` bundle (no network). */
export function createDefaultRenderers(): DiagramRenderers {
  let browser: Browser | null = null;

  const getBrowser = async (): Promise<Browser> => {
    if (browser) return browser;
    const { chromium } = await import('playwright');
    if (!fs.existsSync(chromium.executablePath())) {
      throw new DiagramToolMissingError('chromium', '');
    }
    browser = await chromium.launch({ headless: true });
    return browser;
  };

  return {
    async mermaid(source, outPng, options) {
      const b = await getBrowser();
      const context = await b.newContext({
        deviceScaleFactor: DIAGRAM_SCALE,
        viewport: { width: 1600, height: 1000 },
      });
      try {
        const page = await context.newPage();
        await page.setContent(
          '<!doctype html><html><head><meta charset="utf-8"></head><body style="margin:0;background:#fff">' +
            '<div id="stage" style="display:inline-block;padding:16px;background:#fff"></div></body></html>',
        );
        await page.addScriptTag({ path: resolveMermaidBundle() });
        const error = await page.evaluate(
          async ({ text, themeVariables }) => {
            const w = globalThis as unknown as {
              mermaid: {
                initialize(config: unknown): void;
                render(id: string, text: string): Promise<{ svg: string }>;
              };
              document: { getElementById(id: string): { innerHTML: string; querySelector(s: string): { style: Record<string, string> } | null } | null };
            };
            try {
              w.mermaid.initialize({
                startOnLoad: false,
                securityLevel: 'strict',
                theme: 'base',
                themeVariables,
                fontFamily: themeVariables.fontFamily,
                flowchart: { useMaxWidth: false, htmlLabels: true, curve: 'basis', padding: 12 },
                sequence: { useMaxWidth: false, mirrorActors: false },
                er: { useMaxWidth: false },
                state: { useMaxWidth: false },
                class: { useMaxWidth: false },
                gantt: { useMaxWidth: false },
              });
              const { svg } = await w.mermaid.render('handover-diagram', text);
              const stage = w.document.getElementById('stage');
              if (!stage) return 'stage missing';
              stage.innerHTML = svg;
              const el = stage.querySelector('svg');
              if (el) el.style.maxWidth = 'none';
              return null;
            } catch (err) {
              return err instanceof Error ? err.message : String(err);
            }
          },
          { text: source, themeVariables: mermaidThemeVariables(options) },
        );
        if (error) throw new Error(error);
        await page.locator('#stage').screenshot({ path: outPng, type: 'png' });
      } finally {
        await context.close();
      }
    },

    async drawio(sourcePath, outPng) {
      const bin = findDrawioBinary();
      if (!bin) throw new DiagramToolMissingError('drawio', '');
      const args = [
        '-x',
        '-f',
        'png',
        '--scale',
        String(DIAGRAM_SCALE),
        '--border',
        String(DRAWIO_BORDER_PX),
        '-o',
        outPng,
        sourcePath,
      ];
      if (process.platform === 'linux') args.unshift('--no-sandbox');
      await execFileAsync(bin, args, { timeout: DRAWIO_TIMEOUT_MS, windowsHide: true });
      if (!fs.existsSync(outPng)) {
        throw new Error('draw.io did not produce the output image');
      }
    },

    async close() {
      if (browser) {
        await browser.close().catch(() => undefined);
        browser = null;
      }
    },
  };
}

/** Locates draw.io desktop: env override, handover.yaml `tools.drawio`, PATH, then known install locations. */
export function locateDrawio(
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform,
  exists: (p: string) => boolean = fs.existsSync,
): ToolLocation {
  const override = resolveToolOverride('drawio', env, exists);
  if (override) return override;
  const names = platform === 'win32' ? ['draw.io.exe', 'drawio.exe'] : ['draw.io', 'drawio'];
  const dirs = (env.PATH ?? env.Path ?? '').split(platform === 'win32' ? ';' : ':').filter(Boolean);
  for (const dir of dirs) {
    for (const name of names) {
      const candidate = path.join(dir, name);
      if (exists(candidate)) return { bin: candidate, source: 'path' };
    }
  }
  const home = homeDir(env);
  const known: string[] = [];
  if (platform === 'win32') {
    for (const base of [env.ProgramFiles, env['ProgramFiles(x86)'], env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, 'Programs')]) {
      if (base) known.push(path.join(base, 'draw.io', 'draw.io.exe'));
    }
    known.push('C:\\Program Files\\draw.io\\draw.io.exe');
  } else if (platform === 'darwin') {
    known.push('/Applications/draw.io.app/Contents/MacOS/draw.io', path.join(home, 'Applications', 'draw.io.app', 'Contents', 'MacOS', 'draw.io'));
  } else {
    known.push(
      '/opt/drawio/drawio',
      '/opt/draw.io/drawio',
      '/usr/bin/drawio',
      '/snap/bin/drawio',
      path.join(home, '.local', 'bin', 'drawio'),
      // Flatpak export wrappers (they run `flatpak run com.jgraph.drawio.desktop`).
      '/var/lib/flatpak/exports/bin/com.jgraph.drawio.desktop',
      path.join(home, '.local', 'share', 'flatpak', 'exports', 'bin', 'com.jgraph.drawio.desktop'),
    );
  }
  const hit = known.find((p) => exists(p));
  return hit ? { bin: hit, source: 'known' } : { bin: null, source: null };
}

/** Locates the draw.io desktop executable, or null. */
export function findDrawioBinary(
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform,
  exists: (p: string) => boolean = fs.existsSync,
): string | null {
  return locateDrawio(env, platform, exists).bin;
}

export function tempPngPath(finalPng: string): string {
  return path.join(path.dirname(finalPng), `.${path.basename(finalPng, '.png')}.${process.pid}.${Date.now()}.tmp.png`);
}


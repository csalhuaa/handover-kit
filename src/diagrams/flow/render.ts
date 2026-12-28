import fs from 'node:fs';
import type { Browser } from 'playwright';
import { PNG } from 'pngjs';
import type { Locale } from '../../config.js';
import { tint } from '../color.js';
import { escapeHtml, layoutRoles, layoutScreens, type Busyness, type Drawing, type FlowVariant, type Measure, type Piece } from './layout.js';
import { loadFlow, type LoadedScreen } from './sources.js';
import { flowStrings } from './strings.js';

export interface FlowRenderOptions {
  locale: Locale;
  primaryColor: string;
  font: string;
  variant?: FlowVariant;
  /** Small line at the bottom, for images that travel without their document. */
  footer?: string;
  /** Device pixels per CSS pixel (default 2). */
  scale?: number;
}

export function flowCss(primaryColor: string, font: string): string {
  const accent = /^#[0-9a-f]{6}$/i.test(primaryColor) ? primaryColor : '#1F3A5F';
  const family = `${font.replace(/["'<>{};\\]/g, '')}, Calibri, Carlito, "Segoe UI", Arial, Helvetica, sans-serif`;
  return `
*{box-sizing:border-box;margin:0;padding:0}
body{background:#fff;color:#1f2933;font-family:${family};font-size:17px;line-height:1.22;overflow-wrap:anywhere}
#canvas{position:relative;background:#fff;overflow:hidden}
#canvas>div,#canvas>svg{position:absolute}
.title{font-size:23px;font-weight:700}
.subtitle{font-size:17px;margin-top:3px}
.inline .title,.inline .subtitle{display:inline;margin-right:18px}
.lane{border:1px solid #b8c2ce;background:#fff}
.lane.alt{background:#f4f6f9}
.lane-label{background:${tint(accent, 0.13)};border:1px solid #b8c2ce;border-right:3px solid ${accent};display:flex;align-items:center;justify-content:center}
.lane-name{font-weight:700;text-align:center;padding:2px 4px}
.box{border:2px solid ${accent};border-radius:8px;background:#fff;padding:18px 10px 8px;text-align:center}
.box .num{position:absolute;left:-11px;top:-11px}
.num{display:inline-flex;align-items:center;justify-content:center;width:27px;height:27px;border-radius:50%;background:${accent};color:#fff;font-weight:700;border:2px solid #fff;flex:none}
.action{font-weight:700}
.screen{margin-top:3px;font-size:17px;color:#2f3b47}
.question{margin-top:6px;border-top:2px dashed #6b7785;padding-top:5px;font-style:italic;font-weight:700}
.answer{background:#fff;border:1.5px solid #52606d;border-radius:5px;padding:1px 6px;text-align:center;font-weight:700}
.pill{background:#1f2933;color:#fff;border-radius:14px;padding:4px 11px;text-align:center;font-weight:700}
.caption{display:flex;gap:8px;align-items:flex-start}
.caption-text{min-width:0;flex:1}
.result{border:2px solid ${accent};border-left-width:10px;border-radius:6px;padding:9px 14px;background:${tint(accent, 0.07)}}
.footer{font-size:14px;color:#52606d;text-align:right}
.shot{border:2px solid #7b8794;overflow:hidden;background:#fff}
.shot img{position:absolute;display:block}
.shot.phone{border-width:3px;border-radius:16px}
`;
}

const px = (n: number) => `${Math.round(n * 100) / 100}px`;
const place = (r: { x: number; y: number; w: number; h?: number }) =>
  `left:${px(r.x)};top:${px(r.y)};width:${px(r.w)}${r.h === undefined ? '' : `;height:${px(r.h)}`}`;

/** The page of a drawing; every text of `Piece.html` was escaped by the layout. */
export function drawingHtml(drawing: Drawing, images: string[], options: Pick<FlowRenderOptions, 'primaryColor' | 'font' | 'footer'>): string {
  const accent = /^#[0-9a-f]{6}$/i.test(options.primaryColor) ? options.primaryColor : '#1F3A5F';
  const footerH = options.footer ? 26 : 0;
  const height = drawing.height + footerH;
  const piece = (p: Piece) => `<div class="${p.cls}" style="${place(p)}">${p.html}</div>`;
  const svg = (body: string, defs = '') =>
    `<svg width="${drawing.width}" height="${height}" viewBox="0 0 ${drawing.width} ${height}" style="left:0;top:0">${defs}${body}</svg>`;
  const marker =
    '<defs><marker id="head" viewBox="0 0 10 10" refX="9.5" refY="5" markerWidth="11" markerHeight="11" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0L10 5L0 10z" fill="#1f2933"/></marker></defs>';
  const paths = drawing.arrows
    .map((a) => `<path d="M${a.points.map((p) => `${p[0]} ${p[1]}`).join(' L')}" fill="none" stroke="#1f2933" stroke-width="2.2" marker-end="url(#head)"/>`)
    .join('');
  const shots = drawing.screens
    .map(
      (s) =>
        `<div class="shot${s.phone ? ' phone' : ''}" style="${place({ x: s.frame.x - (s.phone ? 3 : 2), y: s.frame.y - (s.phone ? 3 : 2), w: s.frame.w + (s.phone ? 6 : 4), h: s.frame.h + (s.phone ? 6 : 4) })}"><img src="${images[s.step]}" alt="" style="${place(s.image)}"></div>`,
    )
    .join('');
  // White halos around the brand stroke keep the outline visible on any screen and in grayscale.
  const marks = drawing.screens
    .map((s) => {
      if (!s.mark) return '';
      const r = `x="${s.mark.x}" y="${s.mark.y}" width="${s.mark.w}" height="${s.mark.h}" rx="5" fill="none"`;
      const badge = s.badge
        ? `<circle cx="${s.badge.x}" cy="${s.badge.y}" r="12" fill="${accent}" stroke="#fff" stroke-width="2"/><text x="${s.badge.x}" y="${s.badge.y}" text-anchor="middle" dominant-baseline="central" fill="#fff" font-size="16" font-weight="700">${s.badge.n}</text>`
        : '';
      return `<rect ${r} stroke="#fff" stroke-width="7"/><rect ${r} stroke="${accent}" stroke-width="4"/>${badge}`;
    })
    .join('');
  const footer = options.footer
    ? `<div class="footer" style="${place({ x: 16, y: drawing.height, w: drawing.width - 32 })}">${escapeHtml(options.footer)}</div>`
    : '';
  return (
    `<!doctype html><html><head><meta charset="utf-8"><style>${flowCss(options.primaryColor, options.font)}</style></head><body>` +
    `<div id="canvas" style="width:${drawing.width}px;height:${height}px">` +
    drawing.back.map(piece).join('') +
    svg(paths, marker) +
    drawing.boxes.map(piece).join('') +
    shots +
    svg(marks) +
    drawing.labels.map(piece).join('') +
    footer +
    '</div></body></html>'
  );
}

function dataUri(screen: LoadedScreen): string {
  const mime = /\.jpe?g$/i.test(screen.file) ? 'image/jpeg' : 'image/png';
  return `data:${mime};base64,${fs.readFileSync(screen.file).toString('base64')}`;
}

/** Spread of the grey levels under a circle: 0 on a flat background, higher over text and controls. */
export function busyness(screens: LoadedScreen[]): Busyness {
  const images = screens.map((s) => {
    try {
      return PNG.sync.read(fs.readFileSync(s.file));
    } catch {
      return null; // JPEG: the preferred corner is used
    }
  });
  return (step, cx, cy, r) => {
    const png = images[step];
    if (!png) return 0;
    let n = 0;
    let sum = 0;
    let squares = 0;
    const stride = Math.max(1, Math.floor(r / 10));
    for (let y = Math.max(0, Math.round(cy - r)); y < Math.min(png.height, cy + r); y += stride) {
      for (let x = Math.max(0, Math.round(cx - r)); x < Math.min(png.width, cx + r); x += stride) {
        const i = (png.width * y + x) << 2;
        const grey = (png.data[i] * 299 + png.data[i + 1] * 587 + png.data[i + 2] * 114) / 1000;
        n++;
        sum += grey;
        squares += grey * grey;
      }
    }
    if (n === 0) return 0;
    return Math.sqrt(Math.max(0, squares / n - (sum / n) ** 2)) / 128;
  };
}

/** Renders a `.flujo.yaml` to PNG: measures the texts in the browser, lays them out and takes the picture. */
export async function renderFlow(browser: Browser, sourcePath: string, outPng: string, options: FlowRenderOptions): Promise<void> {
  const loaded = loadFlow(sourcePath, options.locale);
  const strings = flowStrings(options.locale);
  const variant = options.variant ?? 'portrait';
  const context = await browser.newContext({
    deviceScaleFactor: options.scale ?? 2,
    viewport: { width: 1400, height: 900 },
    javaScriptEnabled: true,
  });
  try {
    await context.route('**/*', (route) => route.abort());
    const page = await context.newPage();
    const css = flowCss(options.primaryColor, options.font);
    const measure: Measure = async (items) => {
      if (items.length === 0) return [];
      const probes = items
        .map((item) => {
          const style = item.width !== undefined ? `width:${item.width}px` : `display:inline-block;max-width:${item.maxWidth}px`;
          return `<div><div class="${item.cls}" style="${style}">${item.html}</div></div>`;
        })
        .join('');
      await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body>${probes}</body></html>`);
      return page.evaluate(() => {
        const doc = (globalThis as unknown as { document: { body: { children: ArrayLike<{ firstElementChild: { getBoundingClientRect(): { width: number; height: number } } }> } } }).document;
        return Array.from(doc.body.children, (wrap) => {
          const r = wrap.firstElementChild.getBoundingClientRect();
          return { w: Math.ceil(r.width), h: Math.ceil(r.height) };
        });
      });
    };
    const drawing =
      loaded.spec.tipo === 'roles'
        ? await layoutRoles(loaded.spec, strings, variant, measure)
        : await layoutScreens(loaded.spec, loaded.screens, strings, variant, measure, busyness(loaded.screens));
    await page.setContent(drawingHtml(drawing, loaded.screens.map(dataUri), options));
    await page.locator('#canvas').screenshot({ path: outPng, type: 'png' });
  } finally {
    await context.close();
  }
}

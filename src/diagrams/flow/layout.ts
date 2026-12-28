import type { PercentBox, RolesFlow, ScreensFlow } from './schema.js';
import type { FlowStrings } from './strings.js';

/** `portrait` fits the width of a portrait A4 page; `wide` a landscape one. */
export type FlowVariant = 'portrait' | 'wide';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Size {
  w: number;
  h: number;
}

/** A text to measure in the browser: with `width` it wraps in it; with `maxWidth` it shrinks to its text. */
export interface MeasureItem {
  cls: string;
  html: string;
  width?: number;
  maxWidth?: number;
}

export type Measure = (items: MeasureItem[]) => Promise<Size[]>;

export interface Piece extends Rect {
  cls: string;
  html: string;
}

export interface Arrow {
  /** Orthogonal polyline; the head is at the last point. */
  points: Array<[number, number]>;
}

export interface Screenshot {
  /** Frame on the canvas that clips the image. */
  frame: Rect;
  /** Position and size of the whole image relative to the frame. */
  image: Rect;
  /** Outline of the place to press, on the canvas. */
  mark: Rect | null;
  badge: { x: number; y: number; n: number } | null;
  step: number;
  /** A portrait phone screen: drawn with a plain rounded frame. */
  phone?: boolean;
}

export interface Drawing {
  width: number;
  height: number;
  /** Drawn below the arrows (lanes). */
  back: Piece[];
  arrows: Arrow[];
  /** Drawn above the arrows (boxes). */
  boxes: Piece[];
  /** Answer texts, above everything that is a line. */
  labels: Piece[];
  screens: Screenshot[];
}

/** CSS widths of the two variants and how tall each can be before its text drops under 8 pt on paper. */
export const CANVAS: Record<FlowVariant, { width: number; maxHeight: number; stepsPerRow: number }> = {
  portrait: { width: 880, maxHeight: 1190, stepsPerRow: 5 },
  wide: { width: 1300, maxHeight: 810, stepsPerRow: 8 },
};

export class FlowTooTallError extends Error {
  constructor(
    public readonly height: number,
    public readonly maxHeight: number,
  ) {
    super(`${Math.round(height)} > ${maxHeight} px`);
    this.name = 'FlowTooTallError';
  }
}

export function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

const PAD = 16;
const LANE_PAD = 18;
const MIN_LANE = 64;

interface Edge {
  from: number;
  /** Step index, or null for an end mark. */
  to: number | null;
  label: string | null;
  endText: string | null;
}

export function rolesEdges(flow: RolesFlow, strings: FlowStrings): Edge[] {
  const edges: Edge[] = [];
  const n = flow.pasos.length;
  flow.pasos.forEach((step, i) => {
    if (step.pregunta) {
      for (const a of step.pregunta.respuestas) {
        edges.push({ from: i, to: a.ir === undefined ? null : a.ir - 1, label: a.texto, endText: a.fin ?? null });
      }
    } else if (i + 1 < n) edges.push({ from: i, to: i + 1, label: null, endText: null });
    else edges.push({ from: i, to: null, label: null, endText: flow.fin ?? strings.image.end });
  });
  return edges;
}

/** Splits `n` steps into the fewest rows of at most `perRow`, as even as possible. */
export function splitRows(n: number, perRow: number): number[][] {
  const rows = Math.ceil(n / perRow);
  const out: number[][] = [];
  let next = 0;
  for (let r = 0; r < rows; r++) {
    const size = Math.ceil((n - next) / (rows - r));
    out.push(Array.from({ length: size }, () => next++));
  }
  return out;
}

export async function layoutRoles(flow: RolesFlow, strings: FlowStrings, variant: FlowVariant, measure: Measure): Promise<Drawing> {
  const canvas = CANVAS[variant];
  const width = canvas.width;
  const labelW = variant === 'wide' ? 150 : 118;
  const edges = rolesEdges(flow, strings);
  const bands = splitRows(flow.pasos.length, canvas.stepsPerRow);
  const bandOf = (i: number) => bands.findIndex((b) => b.includes(i));
  const colOf = (i: number) => bands[bandOf(i)].indexOf(i);
  const cols = Math.max(...bands.map((b) => b.length));

  const answerSizes = await measure(edges.map((e) => ({ cls: 'answer', html: escapeHtml(e.label ?? ''), maxWidth: 200 })));
  const labelSize = (e: Edge): Size | null => (e.label === null ? null : answerSizes[edges.indexOf(e)]);
  const adjacent = (e: Edge) => e.to === e.from + 1 && bandOf(e.to) === bandOf(e.from);
  const sameLane = (e: Edge) => adjacent(e) && flow.pasos[e.from].rol === flow.pasos[e.to!].rol;

  // Gap after each column: wider where a labelled arrow joins two boxes of the same lane.
  const gaps = Array.from({ length: cols }, () => 24);
  for (const e of edges) {
    const size = labelSize(e);
    if (size && sameLane(e)) gaps[colOf(e.from)] = Math.max(gaps[colOf(e.from)], size.w + 22);
  }
  const available = width - PAD * 2 - labelW - gaps.slice(0, cols - 1).reduce((a, b) => a + b, 0) - 24;
  const boxW = Math.min(230, Math.floor(available / cols));
  const colX: number[] = [];
  for (let c = 0, x = PAD + labelW + 14; c < cols; c++) {
    colX.push(x);
    x += boxW + gaps[c];
  }

  const boxHtml = flow.pasos.map((step, i) => {
    const screen = step.pantalla ? `<div class="screen">${escapeHtml(strings.image.screen)}: <b>${escapeHtml(step.pantalla)}</b></div>` : '';
    const question = step.pregunta ? `<div class="question">${escapeHtml(step.pregunta.texto)}</div>` : '';
    return `<span class="num">${i + 1}</span><div class="action">${escapeHtml(step.accion)}</div>${screen}${question}`;
  });
  const boxSizes = await measure(boxHtml.map((html) => ({ cls: 'box', html, width: boxW })));

  const ends = edges.filter((e) => e.to === null);
  const pillW = Math.floor(boxW * 0.74);
  const pillSizes = await measure(ends.map((e) => ({ cls: 'pill', html: escapeHtml(e.endText!), maxWidth: pillW })));
  /** First end mark of a step goes under its box, the second one over it. */
  const endSide = (e: Edge): 'bottom' | 'top' => (ends.filter((o) => o.from === e.from).indexOf(e) === 0 ? 'bottom' : 'top');
  const endExtent = (e: Edge): number => pillSizes[ends.indexOf(e)].h + (labelSize(e) ? labelSize(e)!.h + 14 : 18);

  const roleSizes = await measure(flow.roles.map((r) => ({ cls: 'lane-name', html: escapeHtml(r), width: labelW - 12 })));
  const [titleSize] = await measure([{ cls: 'title', html: escapeHtml(flow.titulo), width: width - PAD * 2 }]);

  // Lanes of every band: only the roles that act in it.
  const lanes = bands.map((band) =>
    flow.roles
      .filter((role) => band.some((i) => flow.pasos[i].rol === role))
      .map((role) => {
        const steps = band.filter((i) => flow.pasos[i].rol === role);
        const half = Math.max(...steps.map((i) => boxSizes[i].h / 2));
        const extent = (side: 'top' | 'bottom') =>
          Math.max(0, ...ends.filter((e) => steps.includes(e.from) && endSide(e) === side).map(endExtent));
        let above = half + extent('top') + LANE_PAD;
        let below = half + extent('bottom') + LANE_PAD;
        const min = Math.max(MIN_LANE, roleSizes[flow.roles.indexOf(role)].h + 16);
        if (above + below < min) {
          const extra = (min - above - below) / 2;
          above += extra;
          below += extra;
        }
        return { role, above, below };
      }),
  );

  // Arrows that cannot go straight to the next box run through a horizontal track between bands.
  const isRouted = (e: Edge) => e.to !== null && !adjacent(e);
  const routed = edges.filter(isRouted).map((e) => {
    const a = bandOf(e.from);
    const b = bandOf(e.to!);
    const channel = a === b ? a + 1 : Math.max(a, b);
    const size = labelSize(e);
    return {
      edge: e,
      channel,
      fromSide: (channel > a ? 'bottom' : 'top') as 'top' | 'bottom',
      toSide: (channel > b ? 'bottom' : 'top') as 'top' | 'bottom',
      trackH: size ? size.h + 14 : 18,
      y: 0,
      span: Math.abs(colX[colOf(e.to!)] - colX[colOf(e.from)]),
    };
  });
  const channelH = (c: number): number => {
    const tracks = routed.filter((r) => r.channel === c);
    if (tracks.length === 0) return c > 0 && c < bands.length ? 16 : 0;
    return 14 + tracks.reduce((sum, r) => sum + r.trackH, 0);
  };

  let y = PAD + titleSize.h + 12;
  const laneTop: number[][] = [];
  const laneCenter = new Map<number, number>();
  const back: Piece[] = [];
  bands.forEach((band, b) => {
    laneTop[b] = [];
    lanes[b].forEach((lane, l) => {
      const h = lane.above + lane.below;
      laneTop[b].push(y);
      back.push({ x: PAD, y, w: width - PAD * 2, h, cls: l % 2 ? 'lane alt' : 'lane', html: '' });
      back.push({ x: PAD, y, w: labelW, h, cls: 'lane-label', html: `<div class="lane-name">${escapeHtml(lane.role)}</div>` });
      for (const i of band) if (flow.pasos[i].rol === lane.role) laneCenter.set(i, y + lane.above);
      y += h;
    });
    // Shortest arrows take the tracks next to the boxes they leave, so longer ones pass around them.
    let ty = y + 8;
    for (const r of routed.filter((t) => t.channel === b + 1).sort((p, q) => p.span - q.span)) {
      r.y = ty + r.trackH / 2;
      ty += r.trackH;
    }
    y += channelH(b + 1);
  });
  const height = Math.ceil(y + PAD);
  if (height > canvas.maxHeight) throw new FlowTooTallError(height, canvas.maxHeight);

  const rects: Rect[] = flow.pasos.map((_, i) => ({
    x: colX[colOf(i)],
    y: laneCenter.get(i)! - boxSizes[i].h / 2,
    w: boxW,
    h: boxSizes[i].h,
  }));

  // Ports: where each arrow enters or leaves the top or bottom of a box, spread so none overlap.
  const ports = new Map<string, Array<{ key: string; toward: number }>>();
  const port = (i: number, side: string, key: string, toward: number) => {
    const id = `${i}:${side}`;
    ports.set(id, [...(ports.get(id) ?? []), { key, toward }]);
  };
  const elbowSide = (e: Edge): 'top' | 'bottom' => (laneCenter.get(e.to!)! > laneCenter.get(e.from)! ? 'top' : 'bottom');
  edges.forEach((e, k) => {
    if (e.to === null) return;
    const r = routed.find((t) => t.edge === e);
    if (r) {
      port(e.from, r.fromSide, `${k}:from`, colX[colOf(e.to)] - colX[colOf(e.from)] || 1);
      port(e.to, r.toSide, `${k}:to`, colX[colOf(e.from)] - colX[colOf(e.to)] || -1);
    } else if (!sameLane(e)) port(e.to, elbowSide(e), `${k}:to`, -1e6);
  });
  const portX = (i: number, side: string, key: string): number => {
    const list = [...ports.get(`${i}:${side}`)!].sort((a, b) => a.toward - b.toward);
    const r = rects[i];
    const hasEnd = ends.some((e) => e.from === i && endSide(e) === side);
    const x0 = hasEnd ? r.x + pillW : r.x;
    const span = r.x + r.w - x0;
    return Math.round(x0 + (span * (list.findIndex((p) => p.key === key) + 1)) / (list.length + 1));
  };

  const boxes: Piece[] = rects.map((r, i) => ({ ...r, cls: 'box', html: boxHtml[i] }));
  const arrows: Arrow[] = [];
  const labels: Piece[] = [];
  const label = (e: Edge, cx: number, cy: number) => {
    const size = labelSize(e);
    if (!size) return;
    const x = Math.min(Math.max(cx - size.w / 2, PAD), width - PAD - size.w);
    labels.push({ x, y: cy - size.h / 2, w: size.w, h: size.h, cls: 'answer', html: escapeHtml(e.label!) });
  };

  const deferred: Array<() => void> = [];
  edges.forEach((e, k) => {
    const a = rects[e.from];
    const ay = laneCenter.get(e.from)!;
    if (e.to === null) {
      const side = endSide(e);
      const size = pillSizes[ends.indexOf(e)];
      const pillX = a.x + 2;
      const x = pillX + size.w / 2;
      const stem = endExtent(e) - size.h;
      const start = side === 'bottom' ? a.y + a.h : a.y;
      const tip = side === 'bottom' ? start + stem : start - stem;
      arrows.push({ points: [[x, start], [x, tip]] });
      boxes.push({ x: pillX, y: side === 'bottom' ? tip : tip - size.h, w: size.w, h: size.h, cls: 'pill', html: escapeHtml(e.endText!) });
      label(e, x, (start + tip) / 2);
      return;
    }
    const b = rects[e.to];
    const by = laneCenter.get(e.to)!;
    const r = routed.find((t) => t.edge === e);
    if (r) {
      const x1 = portX(e.from, r.fromSide, `${k}:from`);
      const x2 = portX(e.to, r.toSide, `${k}:to`);
      const y1 = r.fromSide === 'bottom' ? a.y + a.h : a.y;
      const y2 = r.toSide === 'bottom' ? b.y + b.h : b.y;
      arrows.push({ points: [[x1, y1], [x1, r.y], [x2, r.y], [x2, y2]] });
      deferred.push(() => {
        const size = labelSize(e);
        if (!size) return;
        // Slide the text along its track so that no other vertical line runs through it.
        const lo = Math.min(x1, x2);
        const hi = Math.max(x1, x2);
        const crossing = arrows.flatMap((arrow) =>
          arrow.points.slice(1).flatMap((p, n) => {
            const q = arrow.points[n];
            const vertical = p[0] === q[0] && p[0] !== x1 && p[0] !== x2;
            return vertical && Math.min(p[1], q[1]) < r.y && Math.max(p[1], q[1]) > r.y ? [p[0]] : [];
          }),
        );
        const mid = (lo + hi) / 2;
        const half = size.w / 2 + 3;
        const candidates = [mid, ...crossing.flatMap((c) => [c - half, c + half]), lo + half + 6, hi - half - 6];
        const free = candidates.find((c) => c - half >= lo && c + half <= hi && crossing.every((v) => Math.abs(v - c) >= half - 0.5));
        label(e, free ?? mid, r.y);
      });
    } else if (sameLane(e)) {
      arrows.push({ points: [[a.x + a.w, ay], [b.x, by]] });
      label(e, (a.x + a.w + b.x) / 2, ay);
    } else {
      const side = elbowSide(e);
      const x = portX(e.to, side, `${k}:to`);
      const edgeY = side === 'top' ? b.y : b.y + b.h;
      arrows.push({ points: [[a.x + a.w, ay], [x, ay], [x, edgeY]] });
      // On the vertical stretch, below (or above) the box it leaves.
      const clear = side === 'top' ? a.y + a.h : a.y;
      const from = side === 'top' ? Math.max(ay, Math.min(clear, edgeY - 24)) : Math.min(ay, Math.max(clear, edgeY + 24));
      label(e, x, (from + edgeY) / 2);
    }
  });
  deferred.forEach((place) => place());

  boxes.push({ x: PAD, y: PAD, w: width - PAD * 2, h: titleSize.h, cls: 'title', html: escapeHtml(flow.titulo) });
  return { width, height, back, arrows, boxes, labels, screens: [] };
}

/** Where the whole image sits inside a frame showing `crop` (all percentages of the original). */
export function fitScreenshot(
  image: Size,
  crop: PercentBox | undefined,
  maxW: number,
  maxH: number,
): { frame: Size; image: Rect } {
  const c = crop ?? { x: 0, y: 0, ancho: 100, alto: 100 };
  const cw = (image.w * c.ancho) / 100;
  const ch = (image.h * c.alto) / 100;
  const scale = Math.min(maxW / cw, maxH / ch);
  return {
    frame: { w: cw * scale, h: ch * scale },
    image: { x: -((image.w * c.x) / 100) * scale, y: -((image.h * c.y) / 100) * scale, w: image.w * scale, h: image.h * scale },
  };
}

/** The mark box on the canvas, given where the frame and the image ended up. */
export function markRect(frame: Rect, image: Rect, mark: PercentBox): Rect {
  const pad = 3;
  const x = frame.x + image.x + (image.w * mark.x) / 100 - pad;
  const y = frame.y + image.y + (image.h * mark.y) / 100 - pad;
  const w = (image.w * mark.ancho) / 100 + pad * 2;
  const h = (image.h * mark.alto) / 100 + pad * 2;
  const x1 = Math.max(x, frame.x + 2);
  const y1 = Math.max(y, frame.y + 2);
  return { x: x1, y: y1, w: Math.min(x + w, frame.x + frame.w - 2) - x1, h: Math.min(y + h, frame.y + frame.h - 2) - y1 };
}

export interface ScreenInput {
  width: number;
  height: number;
  mark: PercentBox | null;
  recorte?: PercentBox;
}

const BADGE_R = 12;

/** How much is drawn under a circle of the screenshot (image pixels); used to keep the number off the texts. */
export type Busyness = (step: number, x: number, y: number, r: number) => number;

/** The spot around the outline that hides the least of the screen. */
export function placeBadge(mark: Rect, frame: Rect, image: Rect, naturalWidth: number, step: number, busy?: Busyness): { x: number; y: number } {
  const inner = BADGE_R + 3;
  const outer = BADGE_R + 10;
  const midX = mark.x + mark.w / 2;
  const midY = mark.y + mark.h / 2;
  // In order of preference: inner ring outside the mark box first, then outer ring if all close spots sit on text.
  const spots: Array<[number, number, number]> = [
    [mark.x - inner, mark.y - inner, 0],
    [mark.x + mark.w + inner, mark.y - inner, 0],
    [mark.x - inner, mark.y + mark.h + inner, 0],
    [mark.x + mark.w + inner, mark.y + mark.h + inner, 0],
    [mark.x - inner, midY, 0],
    [mark.x + mark.w + inner, midY, 0],
    [midX, mark.y + mark.h + inner, 0],
    [midX, mark.y - inner, 0],
    [mark.x - outer, mark.y - outer, 0.15],
    [mark.x + mark.w + outer, mark.y - outer, 0.15],
    [mark.x - outer, mark.y + mark.h + outer, 0.15],
    [mark.x + mark.w + outer, mark.y + mark.h + outer, 0.15],
    [mark.x - outer, midY, 0.15],
    [mark.x + mark.w + outer, midY, 0.15],
    [midX, mark.y + mark.h + outer, 0.15],
    [midX, mark.y - outer, 0.15],
  ];
  const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);
  const scale = image.w / naturalWidth;
  let best: { x: number; y: number; cost: number } | null = null;
  for (const [sx, sy, outerPenalty] of spots) {
    const x = clamp(sx, frame.x + BADGE_R, frame.x + frame.w - BADGE_R);
    const y = clamp(sy, frame.y + BADGE_R, frame.y + frame.h - BADGE_R);
    // A spot pushed by the frame onto the marked place would hide what must be pressed.
    const covered =
      Math.max(0, Math.min(x + BADGE_R, mark.x + mark.w) - Math.max(x - BADGE_R, mark.x)) *
      Math.max(0, Math.min(y + BADGE_R, mark.y + mark.h) - Math.max(y - BADGE_R, mark.y));
    const content = busy ? busy(step, (x - frame.x - image.x) / scale, (y - frame.y - image.y) / scale, BADGE_R / scale) : 0;
    const cost = content * 2.5 + covered / (BADGE_R * BADGE_R) + outerPenalty;
    if (!best || cost < best.cost - 0.005) best = { x, y, cost };
  }
  return { x: best!.x, y: best!.y };
}

export async function layoutScreens(
  flow: ScreensFlow,
  screens: ScreenInput[],
  strings: FlowStrings,
  variant: FlowVariant,
  measure: Measure,
  busy?: Busyness,
): Promise<Drawing> {
  const canvas = CANVAS[variant];
  const width = canvas.width;
  const tall = (s: ScreenInput) => (s.height * (s.recorte?.alto ?? 100)) / (s.width * (s.recorte?.ancho ?? 100)) > 1.2;
  const phones = screens.every(tall);
  const n = flow.pasos.length;
  // Four frames read better as two pairs than as three and one.
  // Phone screens are narrow: up to four a row, still large enough to read.
  const perRow = phones ? Math.min(n, 4) : variant === 'wide' ? (n === 4 ? 2 : 3) : 2;
  const rows = splitRows(n, perRow);
  const gap = 38;
  const cellW = Math.floor((width - PAD * 2 - gap * (perRow - 1)) / perRow);
  const maxImageH = variant === 'wide' ? (rows.length > 1 ? 232 : 420) : phones ? 380 : 300;

  const heading = `<div class="title">${escapeHtml(flow.titulo)}</div><div class="subtitle">${escapeHtml(strings.image.role)}: <b>${escapeHtml(flow.rol)}</b> · ${escapeHtml(strings.image.goal)}: <b>${escapeHtml(flow.objetivo)}</b></div>`;
  const headCls = variant === 'wide' ? 'heading inline' : 'heading';
  const captions = flow.pasos.map(
    (p, i) =>
      `<span class="num">${i + 1}</span><div class="caption-text"><div class="action">${escapeHtml(p.accion)}</div><div class="screen">${escapeHtml(strings.image.screen)}: <b>${escapeHtml(p.pantalla)}</b></div></div>`,
  );
  const result = `<b>${escapeHtml(strings.image.result)}:</b> ${escapeHtml(flow.resultado)}`;
  const [headSize, resultSize] = await measure([
    { cls: headCls, html: heading, width: width - PAD * 2 },
    { cls: 'result', html: result, width: width - PAD * 2 },
  ]);
  const captionSizes = await measure(captions.map((html) => ({ cls: 'caption', html, width: cellW })));

  const out: Screenshot[] = [];
  const boxes: Piece[] = [{ x: PAD, y: PAD, w: width - PAD * 2, h: headSize.h, cls: headCls, html: heading }];
  const arrows: Arrow[] = [];
  let y = PAD + headSize.h + 14;
  let previous: { x: number; bottom: number } | null = null;
  for (const row of rows) {
    const fitted = row.map((i) => fitScreenshot({ w: screens[i].width, h: screens[i].height }, screens[i].recorte, cellW - 4, maxImageH));
    const rowImageH = Math.max(...fitted.map((f) => f.frame.h));
    const rowW = row.length * cellW + (row.length - 1) * gap;
    const left = PAD + Math.floor((width - PAD * 2 - (rows.length > 1 ? perRow * cellW + (perRow - 1) * gap : rowW)) / 2);
    row.forEach((i, c) => {
      const cellX = left + c * (cellW + gap);
      const f = fitted[c];
      const frame: Rect = { x: cellX + (cellW - f.frame.w) / 2, y, w: f.frame.w, h: f.frame.h };
      const mark = screens[i].mark ? markRect(frame, f.image, screens[i].mark!) : null;
      const badge = mark ? { ...placeBadge(mark, frame, f.image, screens[i].width, i, busy), n: i + 1 } : null;
      out.push({ frame, image: f.image, mark, badge, step: i, ...(phones ? { phone: true } : {}) });
      boxes.push({ x: cellX, y: y + rowImageH + 8, w: cellW, h: captionSizes[i].h, cls: 'caption', html: captions[i] });
      if (c > 0) {
        arrows.push({ points: [[cellX - gap + 4, y + rowImageH / 2], [cellX - 4, y + rowImageH / 2]] });
      } else if (previous) {
        const lane = y - gap / 2 - 2;
        const x = cellX + cellW / 2;
        arrows.push({ points: [[previous.x, previous.bottom + 4], [previous.x, lane], [x, lane], [x, y - 4]] });
      }
      if (c === row.length - 1) {
        previous = { x: cellX + cellW / 2, bottom: y + rowImageH + 8 + captionSizes[i].h };
      }
    });
    y += rowImageH + 8 + Math.max(...row.map((i) => captionSizes[i].h)) + gap;
  }
  y += 14 - gap;
  boxes.push({ x: PAD, y, w: width - PAD * 2, h: resultSize.h, cls: 'result', html: result });
  const height = Math.ceil(y + resultSize.h + PAD);
  if (height > canvas.maxHeight) throw new FlowTooTallError(height, canvas.maxHeight);
  return { width, height, back: [], arrows, boxes, labels: [], screens: out };
}

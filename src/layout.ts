import fs from 'node:fs';
import JSZip from 'jszip';
import type { Locale } from './config.js';
import { getStrings } from './i18n.js';
import { runTracked } from './proc.js';


const TWIPS_PER_CM = 566.929133858;
const EMU_PER_CM = 360_000;
const DEFAULT_PAGE_WIDTH_CM = 21.0;
const DEFAULT_PAGE_HEIGHT_CM = 29.7;
const DEFAULT_MARGIN_LR_CM = 2.5;
const DEFAULT_MARGIN_TOP_CM = 2.2;
const DEFAULT_MARGIN_BOTTOM_CM = 2.0;

const WIDTH_TOLERANCE_CM = 0.05;
const MIN_IMAGE_WIDTH_CM = 3.95; // 4.0 cm minus ~0.05 cm rounding slack (e.g. 4 cm cover logo = 151px = 3.995 cm)
const DEFAULT_CELL_MARGIN_LR_CM = 200 / TWIPS_PER_CM; // 100 twips left + 100 twips right (render-docx.ts)
const CHAR_WIDTH_CM = 0.18;
const MONO_CHAR_WIDTH_CM = 0.19;
const MIN_UNBREAKABLE_TOKEN_LEN = 16;
const CELL_OVERFLOW_TOLERANCE_CM = 0.2;
const SPARSE_PAGE_RATIO = 0.15;
const LONG_TABLE_MIN_PAGES = 3;

export type LayoutIssueSeverity = 'warning' | 'info';

export type LayoutRule =
  | 'layout-table-wide'
  | 'layout-cell-overflow'
  | 'layout-image-overflow'
  | 'layout-image-small'
  | 'layout-orphan-heading'
  | 'layout-sparse-page'
  | 'layout-long-table';

export interface LayoutIssue {
  rule: LayoutRule;
  severity: LayoutIssueSeverity;
  document: string;
  file: string;
  /** 1-based PDF page number when resolved against a PDF. */
  page?: number;
  /** Section label (e.g. "2.1" or heading text) when available. */
  section?: string;
  message: string;
  detail: string;
}

export interface DocumentLayoutReport {
  document: string;
  docx: string | null;
  pdf: string | null;
  issues: LayoutIssue[];
  skipped: string[];
}

export type PdfTextExtractor = (pdfPath: string) => Promise<string | null>;

export interface LayoutCheckOptions {
  document: string;
  docxPath: string;
  docxRelPath: string;
  pdfPath?: string;
  pdfRelPath?: string;
  /** Headings from the parsed document (level 2..4). */
  headings?: Array<{ level: 2 | 3 | 4; text: string }>;
  locale: Locale;
  /** Injectable pdftotext runner; return null when extraction failed or is unavailable. */
  extractPdfText?: PdfTextExtractor;
  /** Injectable PATH check for pdftotext. */
  isPdftotextAvailable?: () => boolean | Promise<boolean>;
  /** Injectable `pdfimages -list` runner: pages that contain an image, or null when unavailable. */
  listPdfImagePages?: (pdfPath: string) => Promise<ReadonlySet<number> | null>;
}

interface SectionMetrics {
  pageWidthCm: number;
  pageHeightCm: number;
  textWidthCm: number;
  textHeightCm: number;
}

interface ExtractedTable {
  index: number; // 1-based among data tables
  headerCells: string[];
  rowCount: number;
  section?: string;
  widthCm: number;
  textWidthCm: number;
  overflowTokens: Array<{ token: string; colIndex: number; colWidthCm: number }>;
  caption?: string;
  isLayoutOnly: boolean;
}

interface ExtractedImage {
  widthCm: number;
  heightCm: number;
  name?: string;
  descr?: string;
  section?: string;
  sectionIndex: number;
  textWidthCm: number;
  textHeightCm: number;
}

interface ExtractedHeading {
  level: number;
  text: string;
}

interface ParsedDocx {
  sections: SectionMetrics[];
  tables: ExtractedTable[];
  images: ExtractedImage[];
  headings: ExtractedHeading[];
}

function defaultSectionMetrics(): SectionMetrics {
  return {
    pageWidthCm: DEFAULT_PAGE_WIDTH_CM,
    pageHeightCm: DEFAULT_PAGE_HEIGHT_CM,
    textWidthCm: DEFAULT_PAGE_WIDTH_CM - 2 * DEFAULT_MARGIN_LR_CM,
    textHeightCm: DEFAULT_PAGE_HEIGHT_CM - DEFAULT_MARGIN_TOP_CM - DEFAULT_MARGIN_BOTTOM_CM,
  };
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const cp = Number.parseInt(hex, 16);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : '';
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const cp = Number.parseInt(dec, 10);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : '';
    })
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function parseAttr(tag: string, name: string): string | undefined {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = tag.match(new RegExp(`(?:\\s|^)${escaped}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`));
  return match ? (match[1] ?? match[2]) : undefined;
}

function parseIntAttr(tag: string, name: string): number | undefined {
  const raw = parseAttr(tag, name);
  if (raw === undefined) return undefined;
  const n = Number(raw);
  return Number.isFinite(n) ? Math.trunc(n) : undefined;
}

function parseSectPrMetrics(sectPrXml: string): SectionMetrics {
  const base = defaultSectionMetrics();
  let widthTwips = base.pageWidthCm * TWIPS_PER_CM;
  let heightTwips = base.pageHeightCm * TWIPS_PER_CM;
  let leftTwips = DEFAULT_MARGIN_LR_CM * TWIPS_PER_CM;
  let rightTwips = DEFAULT_MARGIN_LR_CM * TWIPS_PER_CM;
  let topTwips = DEFAULT_MARGIN_TOP_CM * TWIPS_PER_CM;
  let bottomTwips = DEFAULT_MARGIN_BOTTOM_CM * TWIPS_PER_CM;

  const pgSzMatch = sectPrXml.match(/<w:pgSz\b[^>]*\/?>/);
  if (pgSzMatch) {
    const tag = pgSzMatch[0];
    const w = parseIntAttr(tag, 'w:w');
    const h = parseIntAttr(tag, 'w:h');
    const orient = parseAttr(tag, 'w:orient');
    if (w && w > 0 && h && h > 0) {
      if (orient === 'landscape' && w < h) {
        widthTwips = h;
        heightTwips = w;
      } else {
        widthTwips = w;
        heightTwips = h;
      }
    }
  }

  const pgMarMatch = sectPrXml.match(/<w:pgMar\b[^>]*\/?>/);
  if (pgMarMatch) {
    const tag = pgMarMatch[0];
    const left = parseIntAttr(tag, 'w:left');
    const right = parseIntAttr(tag, 'w:right');
    const top = parseIntAttr(tag, 'w:top');
    const bottom = parseIntAttr(tag, 'w:bottom');
    if (left !== undefined && left >= 0) leftTwips = left;
    if (right !== undefined && right >= 0) rightTwips = right;
    if (top !== undefined && top >= 0) topTwips = top;
    if (bottom !== undefined && bottom >= 0) bottomTwips = bottom;
  }

  const pageWidthCm = widthTwips / TWIPS_PER_CM;
  const pageHeightCm = heightTwips / TWIPS_PER_CM;
  const textWidthCm = Math.max(0.5, (widthTwips - leftTwips - rightTwips) / TWIPS_PER_CM);
  const textHeightCm = Math.max(0.5, (heightTwips - topTwips - bottomTwips) / TWIPS_PER_CM);

  return { pageWidthCm, pageHeightCm, textWidthCm, textHeightCm };
}

interface XmlElementSlice {
  name: string;
  raw: string;
}

/**
 * Extracts direct child elements matching `allowedNames` from an XML fragment,
 * properly balancing nested elements with the same tag name.
 */
function extractDirectChildren(xml: string, allowedNames: ReadonlySet<string>): XmlElementSlice[] {
  const out: XmlElementSlice[] = [];
  let pos = 0;

  while (pos < xml.length) {
    const openIdx = xml.indexOf('<', pos);
    if (openIdx === -1) break;

    // Skip comments
    if (xml.startsWith('<!--', openIdx)) {
      const end = xml.indexOf('-->', openIdx + 4);
      pos = end === -1 ? xml.length : end + 3;
      continue;
    }
    // Skip closing tags or processing instructions / doctype
    const nextChar = xml[openIdx + 1];
    if (nextChar === '/' || nextChar === '?' || nextChar === '!') {
      const closeBracket = xml.indexOf('>', openIdx + 1);
      pos = closeBracket === -1 ? xml.length : closeBracket + 1;
      continue;
    }

    const nameMatch = xml.slice(openIdx + 1).match(/^([A-Za-z_][\w.:-]*)/);
    if (!nameMatch) {
      pos = openIdx + 1;
      continue;
    }
    const tagName = nameMatch[1];
    const gtIdx = xml.indexOf('>', openIdx + 1 + tagName.length);
    if (gtIdx === -1) break;

    const selfClosing = xml[gtIdx - 1] === '/';
    if (!allowedNames.has(tagName)) {
      pos = selfClosing ? gtIdx + 1 : findElementEnd(xml, tagName, gtIdx + 1);
      continue;
    }

    if (selfClosing) {
      out.push({ name: tagName, raw: xml.slice(openIdx, gtIdx + 1) });
      pos = gtIdx + 1;
    } else {
      const endIdx = findElementEnd(xml, tagName, gtIdx + 1);
      out.push({ name: tagName, raw: xml.slice(openIdx, endIdx) });
      pos = endIdx;
    }
  }

  return out;
}

function findElementEnd(xml: string, tagName: string, startPos: number): number {
  let depth = 1;
  let pos = startPos;
  const openToken = `<${tagName}`;
  const closeToken = `</${tagName}`;

  while (pos < xml.length && depth > 0) {
    const nextOpen = xml.indexOf(openToken, pos);
    const nextClose = xml.indexOf(closeToken, pos);

    if (nextClose === -1) return xml.length;

    if (nextOpen !== -1 && nextOpen < nextClose) {
      const after = xml[nextOpen + openToken.length];
      if (after === '>' || after === '/' || /\s/.test(after ?? '')) {
        const gt = xml.indexOf('>', nextOpen + openToken.length);
        if (gt === -1) return xml.length;
        if (xml[gt - 1] !== '/') {
          depth++;
        }
        pos = gt + 1;
      } else {
        pos = nextOpen + openToken.length;
      }
    } else {
      const after = xml[nextClose + closeToken.length];
      if (after === '>' || /\s/.test(after ?? '')) {
        const gt = xml.indexOf('>', nextClose + closeToken.length);
        if (gt === -1) return xml.length;
        depth--;
        pos = gt + 1;
        if (depth === 0) return pos;
      } else {
        pos = nextClose + closeToken.length;
      }
    }
  }

  return pos;
}

function extractInnerXml(elementXml: string): string {
  const firstGt = elementXml.indexOf('>');
  if (firstGt === -1 || elementXml[firstGt - 1] === '/') return '';
  const lastLt = elementXml.lastIndexOf('</');
  if (lastLt === -1 || lastLt <= firstGt) return '';
  return elementXml.slice(firstGt + 1, lastLt);
}

function extractParagraphText(pXml: string): string {
  const parts: string[] = [];
  const tokenRe = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:br\b[^>]*\/?>|<w:cr\b[^>]*\/?>|<w:tab\b[^>]*\/?>/g;
  for (const m of pXml.matchAll(tokenRe)) {
    if (m[1] !== undefined) {
      parts.push(decodeXmlEntities(m[1]));
    } else if (m[0].startsWith('<w:tab')) {
      parts.push(' ');
    } else {
      parts.push('\n');
    }
  }
  return parts.join('');
}

function extractCellText(tcXml: string): { text: string; isMono: boolean } {
  const inner = extractInnerXml(tcXml);
  const paragraphs = extractDirectChildren(inner, new Set(['w:p']));
  const text = paragraphs.map((p) => extractParagraphText(p.raw)).join('\n');
  const isMono = /<w:rFonts\b[^>]*Consolas/i.test(tcXml);
  return { text, isMono };
}

function extractHeadingInfo(pXml: string): ExtractedHeading | null {
  const pPrMatch = pXml.match(/<w:pPr\b[\s\S]*?<\/w:pPr>/);
  if (!pPrMatch) return null;
  const pPr = pPrMatch[0];

  let level: number | undefined;
  const styleMatch = pPr.match(/<w:pStyle\b[^>]*\/?>/);
  if (styleMatch) {
    const val = parseAttr(styleMatch[0], 'w:val') ?? '';
    const hMatch = val.match(/^(?:Heading|T[íi]tulo|Overskrift)(\d)$/i);
    if (hMatch) {
      level = Number(hMatch[1]);
    }
  }
  if (level === undefined) {
    const outlineMatch = pPr.match(/<w:outlineLvl\b[^>]*\/?>/);
    if (outlineMatch) {
      const val = parseIntAttr(outlineMatch[0], 'w:val');
      if (val !== undefined && val >= 0 && val <= 5) {
        level = val + 1;
      }
    }
  }
  if (level === undefined) return null;

  const text = extractParagraphText(pXml).replace(/\u200B/g, '').replace(/\s+/g, ' ').trim();
  if (!text) return null;
  return { level, text };
}

function shortSectionLabel(headingText: string): string {
  const numMatch = headingText.match(/^(\d+(?:\.\d+)*)\b/);
  if (numMatch) return numMatch[1];
  return headingText.length > 48 ? `${headingText.slice(0, 45)}…` : headingText;
}

function extractImagesFromXml(
  xml: string,
  sectionIndex: number,
  metrics: SectionMetrics,
  section?: string,
): ExtractedImage[] {
  const images: ExtractedImage[] = [];
  const drawingRe = /<wp:(?:inline|anchor)\b[^>]*>([\s\S]*?)<\/wp:(?:inline|anchor)>/g;
  for (const m of xml.matchAll(drawingRe)) {
    const body = m[1];
    const extentMatch = body.match(/<wp:extent\b[^>]*\/?>/);
    if (!extentMatch) continue;
    const cx = parseIntAttr(extentMatch[0], 'cx');
    const cy = parseIntAttr(extentMatch[0], 'cy');
    if (!cx || !cy || cx <= 0 || cy <= 0) continue;

    const docPrMatch = body.match(/<wp:docPr\b[^>]*\/?>/);
    const name = docPrMatch ? parseAttr(docPrMatch[0], 'name') : undefined;
    const descr = docPrMatch ? parseAttr(docPrMatch[0], 'descr') : undefined;

    images.push({
      widthCm: cx / EMU_PER_CM,
      heightCm: cy / EMU_PER_CM,
      ...(name ? { name: decodeXmlEntities(name) } : {}),
      ...(descr ? { descr: decodeXmlEntities(descr) } : {}),
      ...(section ? { section } : {}),
      sectionIndex,
      textWidthCm: metrics.textWidthCm,
      textHeightCm: metrics.textHeightCm,
    });
  }
  return images;
}

function hasAllNoneBorders(tblPrXml: string): boolean {
  const bordersMatch = tblPrXml.match(/<w:tblBorders\b[\s\S]*?<\/w:tblBorders>/);
  if (!bordersMatch) return false;
  const bordersXml = bordersMatch[0];
  const sides = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'];
  return sides.every((side) => {
    const m = bordersXml.match(new RegExp(`<w:${side}\\b[^>]*\\/?>`));
    if (!m) return true;
    const val = parseAttr(m[0], 'w:val');
    return val === 'none' || val === 'nil';
  });
}

function extractTableCellMarginLrCm(tblPrXml: string): number {
  const marMatch = tblPrXml.match(/<w:tblCellMar\b[\s\S]*?<\/w:tblCellMar>/);
  if (!marMatch) return DEFAULT_CELL_MARGIN_LR_CM;
  const left = marMatch[0].match(/<w:(?:left|start)\b[^>]*\/?>/);
  const right = marMatch[0].match(/<w:(?:right|end)\b[^>]*\/?>/);
  const leftW = left ? (parseIntAttr(left[0], 'w:w') ?? 100) : 100;
  const rightW = right ? (parseIntAttr(right[0], 'w:w') ?? 100) : 100;
  return (leftW + rightW) / TWIPS_PER_CM;
}

const FULL_COMMIT_RE = /^\(?[0-9a-f]{40}[.,;:)]*$/i;

function findLongUnbreakableTokens(
  cellText: string,
  cellWidthCm: number,
  cellMarginLrCm: number,
  isMono: boolean,
): string[] {
  const usableCm = Math.max(0.1, cellWidthCm - cellMarginLrCm);
  const charCm = isMono ? MONO_CHAR_WIDTH_CM : CHAR_WIDTH_CM;
  // Split on whitespace AND zero-width spaces (\u200B), since allowIdentifierBreaks inserts \u200B at safe break points.
  // Word also breaks after a hyphen, so each hyphen-separated piece is measured on its own.
  const tokens = cellText.split(/[\s\u200B]+|(?<=-)/).filter(Boolean);
  const overflowing: string[] = [];
  for (const token of tokens) {
    if (token.length < MIN_UNBREAKABLE_TOKEN_LEN) continue;
    // A full commit hash (the kit's own {{source.commit}}) wraps by characters inside the cell. No break is
    // inserted on purpose: a hidden character would corrupt it when copied into git.
    if (FULL_COMMIT_RE.test(token)) continue;
    const estWidthCm = token.length * charCm;
    if (estWidthCm > usableCm + CELL_OVERFLOW_TOLERANCE_CM) {
      overflowing.push(token);
    }
  }
  return overflowing;
}

function parseTableElement(
  tblXml: string,
  dataTableIndex: number,
  metrics: SectionMetrics,
  section: string | undefined,
  caption: string | undefined,
): ExtractedTable {
  const inner = extractInnerXml(tblXml);
  const parts = extractDirectChildren(inner, new Set(['w:tblPr', 'w:tblGrid', 'w:tr']));
  const tblPrXml = parts.find((p) => p.name === 'w:tblPr')?.raw ?? '';
  const tblGridXml = parts.find((p) => p.name === 'w:tblGrid')?.raw ?? '';
  const trSlices = parts.filter((p) => p.name === 'w:tr');

  const gridColsCm: number[] = [];
  for (const m of tblGridXml.matchAll(/<w:gridCol\b[^>]*\/?>/g)) {
    const w = parseIntAttr(m[0], 'w:w');
    if (w !== undefined && w > 0) {
      gridColsCm.push(w / TWIPS_PER_CM);
    }
  }
  const gridSumCm = gridColsCm.reduce((sum, v) => sum + v, 0);

  let tblWCm = 0;
  const tblWMatch = tblPrXml.match(/<w:tblW\b[^>]*\/?>/);
  if (tblWMatch) {
    const type = parseAttr(tblWMatch[0], 'w:type')?.toLowerCase();
    const w = parseIntAttr(tblWMatch[0], 'w:w');
    if ((!type || type === 'dxa') && w !== undefined && w > 0) {
      tblWCm = w / TWIPS_PER_CM;
    }
  }

  const widthCm = Math.max(gridSumCm, tblWCm);
  const hasImages = /<wp:(?:inline|anchor)\b/.test(tblXml);
  const borderless = hasAllNoneBorders(tblPrXml);
  const isLayoutOnly = borderless && (hasImages || trSlices.length <= 1);
  const defaultCellMarginLrCm = extractTableCellMarginLrCm(tblPrXml);

  const headerCells: string[] = [];
  const overflowTokens: Array<{ token: string; colIndex: number; colWidthCm: number }> = [];

  trSlices.forEach((tr, rowIdx) => {
    const trInner = extractInnerXml(tr.raw);
    const tcSlices = extractDirectChildren(trInner, new Set(['w:tc']));
    let colCursor = 0;

    tcSlices.forEach((tc) => {
      const tcInner = extractInnerXml(tc.raw);
      const tcPrMatch = tcInner.match(/<w:tcPr\b[\s\S]*?<\/w:tcPr>/);
      const tcPrXml = tcPrMatch ? tcPrMatch[0] : '';

      const spanMatch = tcPrXml.match(/<w:gridSpan\b[^>]*\/?>/);
      const span = Math.max(1, spanMatch ? (parseIntAttr(spanMatch[0], 'w:val') ?? 1) : 1);

      let tcWCm = 0;
      const tcWMatch = tcPrXml.match(/<w:tcW\b[^>]*\/?>/);
      if (tcWMatch) {
        const type = parseAttr(tcWMatch[0], 'w:type')?.toLowerCase();
        const w = parseIntAttr(tcWMatch[0], 'w:w');
        if ((!type || type === 'dxa') && w !== undefined && w > 0) {
          tcWCm = w / TWIPS_PER_CM;
        }
      }
      const gridCellWidthCm =
        gridColsCm.length > colCursor
          ? gridColsCm.slice(colCursor, colCursor + span).reduce((a, b) => a + b, 0)
          : 0;
      const cellWidthCm =
        tcWCm > 0 && gridCellWidthCm > 0
          ? Math.min(tcWCm, gridCellWidthCm)
          : tcWCm || gridCellWidthCm;

      const cellMarMatch = tcPrXml.match(/<w:tcMar\b[\s\S]*?<\/w:tcMar>/);
      let marginLrCm = defaultCellMarginLrCm;
      if (cellMarMatch) {
        const left = cellMarMatch[0].match(/<w:(?:left|start)\b[^>]*\/?>/);
        const right = cellMarMatch[0].match(/<w:(?:right|end)\b[^>]*\/?>/);
        const leftW = left ? (parseIntAttr(left[0], 'w:w') ?? 100) : 100;
        const rightW = right ? (parseIntAttr(right[0], 'w:w') ?? 100) : 100;
        marginLrCm = (leftW + rightW) / TWIPS_PER_CM;
      }

      const { text, isMono } = extractCellText(tc.raw);
      if (rowIdx === 0) {
        headerCells.push(text.replace(/\u200B/g, '').replace(/\s+/g, ' ').trim());
      }

      if (!isLayoutOnly && !hasImages && cellWidthCm > 0) {
        const badTokens = findLongUnbreakableTokens(text, cellWidthCm, marginLrCm, isMono);
        for (const token of badTokens) {
          overflowTokens.push({ token, colIndex: colCursor, colWidthCm: cellWidthCm });
        }
      }

      colCursor += span;
    });
  });

  return {
    index: dataTableIndex,
    headerCells,
    rowCount: trSlices.length,
    ...(section ? { section } : {}),
    widthCm,
    textWidthCm: metrics.textWidthCm,
    overflowTokens,
    ...(caption ? { caption } : {}),
    isLayoutOnly,
  };
}

const FIGURE_CAPTION_RE = /^\s*(?:Figura|Figure)\s+\d+\s*[.:]/i;

/** "Tabla . Dependencias" (number field without a cached value) reads as "Tabla «Dependencias»". */
function displayTableCaption(caption: string): string {
  const m = /^(Tabla|Table)\s*[.:]\s*(.+)$/i.exec(caption.trim());
  return m ? `${m[1]} «${m[2]}»` : caption;
}

function isTableCaption(text: string): boolean {
  const trimmed = text.trim();
  return /^(?:Tabla|Table)\s+\d*\s*[.:]/i.test(trimmed);
}

export async function parseDocxLayout(docxPath: string): Promise<ParsedDocx> {
  const buf = fs.readFileSync(docxPath);
  const zip = await JSZip.loadAsync(buf);
  const docFile = zip.file('word/document.xml');
  if (!docFile) {
    throw new Error(`Invalid .docx: missing word/document.xml (${docxPath})`);
  }
  const xml = await docFile.async('string');
  const bodyMatch = xml.match(/<w:body\b[^>]*>([\s\S]*)<\/w:body>/);
  const bodyXml = bodyMatch ? bodyMatch[1] : xml;

  const topChildren = extractDirectChildren(bodyXml, new Set(['w:p', 'w:tbl', 'w:sectPr']));

  // First pass: collect section definitions in order so each element knows its section metrics.
  const sectionBounds: Array<{ startIdx: number; endIdx: number; metrics: SectionMetrics }> = [];
  let sectionStart = 0;
  topChildren.forEach((child, idx) => {
    if (child.name === 'w:p') {
      const pPrMatch = child.raw.match(/<w:pPr\b[\s\S]*?<\/w:pPr>/);
      const sectMatch = pPrMatch?.[0].match(/<w:sectPr\b[\s\S]*?<\/w:sectPr>/);
      if (sectMatch) {
        sectionBounds.push({ startIdx: sectionStart, endIdx: idx, metrics: parseSectPrMetrics(sectMatch[0]) });
        sectionStart = idx + 1;
      }
    } else if (child.name === 'w:sectPr') {
      sectionBounds.push({ startIdx: sectionStart, endIdx: idx, metrics: parseSectPrMetrics(child.raw) });
      sectionStart = idx + 1;
    }
  });
  if (sectionBounds.length === 0) {
    sectionBounds.push({ startIdx: 0, endIdx: topChildren.length, metrics: defaultSectionMetrics() });
  }

  const getSectionInfo = (childIdx: number): { index: number; metrics: SectionMetrics } => {
    for (let i = 0; i < sectionBounds.length; i++) {
      if (childIdx >= sectionBounds[i].startIdx && childIdx <= sectionBounds[i].endIdx) {
        return { index: i, metrics: sectionBounds[i].metrics };
      }
    }
    const last = sectionBounds[sectionBounds.length - 1];
    return { index: sectionBounds.length - 1, metrics: last.metrics };
  };

  const tables: ExtractedTable[] = [];
  const images: ExtractedImage[] = [];
  const headings: ExtractedHeading[] = [];
  let currentSection: string | undefined;
  let lastCaption: string | undefined;
  let dataTableCounter = 0;

  topChildren.forEach((child, idx) => {
    const sec = getSectionInfo(idx);
    if (child.name === 'w:p') {
      const heading = extractHeadingInfo(child.raw);
      if (heading) {
        headings.push(heading);
        currentSection = shortSectionLabel(heading.text);
        lastCaption = undefined;
      } else {
        const text = extractParagraphText(child.raw).replace(/\u200B/g, '').trim();
        if (isTableCaption(text)) {
          lastCaption = text;
        } else if (text.length > 0) {
          lastCaption = undefined;
        }
      }

      if (/<wp:(?:inline|anchor)\b/.test(child.raw)) {
        images.push(...extractImagesFromXml(child.raw, sec.index, sec.metrics, currentSection));
      }
    } else if (child.name === 'w:tbl') {
      const caption = lastCaption;
      lastCaption = undefined;

      // Also extract any images placed inside table cells (e.g. side-by-side figure rows)
      if (/<wp:(?:inline|anchor)\b/.test(child.raw)) {
        images.push(...extractImagesFromXml(child.raw, sec.index, sec.metrics, currentSection));
      }

      const tbl = parseTableElement(child.raw, dataTableCounter + 1, sec.metrics, currentSection, caption);
      if (!tbl.isLayoutOnly) {
        dataTableCounter++;
      }
      tables.push(tbl);
    }
  });

  return {
    sections: sectionBounds.map((s) => s.metrics),
    tables,
    images,
    headings,
  };
}

export async function defaultIsPdftotextAvailable(): Promise<boolean> {
  try {
    await runTracked('pdftotext', ['-v'], { timeoutMs: 5_000 });
    return true;
  } catch (err) {
    const code = (err as { code?: string | number })?.code;
    return code !== 'ENOENT';
  }
}

export const defaultExtractPdfText: PdfTextExtractor = async (pdfPath: string): Promise<string | null> => {
  try {
    const { stdout } = await runTracked('pdftotext', ['-layout', '-enc', 'UTF-8', pdfPath, '-'], {
      timeoutMs: 30_000,
      maxStdoutBytes: 50 * 1024 * 1024,
    });
    return stdout;
  } catch {
    return null;
  }
};

/** Pages that contain at least one image, from `pdfimages -list` (same poppler package as pdftotext); null if unavailable. */
export async function defaultListPdfImagePages(pdfPath: string): Promise<Set<number> | null> {
  try {
    const { stdout } = await runTracked('pdfimages', ['-list', pdfPath], { timeoutMs: 30_000 });
    const pages = new Set<number>();
    for (const line of stdout.split(/\r?\n/)) {
      const m = /^\s*(\d+)\s+\d+\s+(?:image|smask|mask|stencil)\b/.exec(line);
      if (m) pages.add(Number(m[1]));
    }
    return pages;
  } catch {
    return null;
  }
}

function normalizeText(s: string): string {
  return s.replace(/[\u200B\u00A0]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
}

function normalizeForRepeatCheck(s: string): string {
  return normalizeText(s).replace(/\d+/g, '#');
}

function isStandaloneFooterLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  if (/^\d+$/.test(trimmed)) return true;
  if (/^(?:p[áa]gina|page)\s+\d+(?:\s+(?:de|of|\/)\s+\d+)?$/i.test(trimmed)) return true;
  // Footer of the kit: "GAF-MT-001, versión 1.0      Página 3 de 31".
  if (/\s(?:p[áa]gina|page)\s+\d+\s+(?:de|of)\s+\d+$/i.test(trimmed) && trimmed.length < 160) return true;
  if (/^\d+\s*(?:\/|de|of)\s*\d+$/i.test(trimmed)) return true;
  return false;
}

interface PdfPage {
  number: number; // 1-based
  rawLines: string[];
  bodyLines: string[];
  isTocLike: boolean;
}

function splitPdfPages(rawText: string): string[][] {
  const chunks = rawText.split('\f');
  while (chunks.length > 0 && chunks[chunks.length - 1].trim() === '') {
    chunks.pop();
  }
  return chunks.map((chunk) => chunk.split(/\r?\n/));
}

function classifyPdfPages(rawText: string): PdfPage[] {
  const rawPages = splitPdfPages(rawText);
  if (rawPages.length === 0) return [];

  const firstLineCounts = new Map<string, number>();
  const lastLineCounts = new Map<string, number>();

  for (const lines of rawPages) {
    const nonEmpty = lines.map((l) => l.trim()).filter(Boolean);
    if (nonEmpty.length === 0) continue;
    const firstKey = normalizeForRepeatCheck(nonEmpty[0]);
    const lastKey = normalizeForRepeatCheck(nonEmpty[nonEmpty.length - 1]);
    firstLineCounts.set(firstKey, (firstLineCounts.get(firstKey) ?? 0) + 1);
    lastLineCounts.set(lastKey, (lastLineCounts.get(lastKey) ?? 0) + 1);
  }

  const repeatThreshold = Math.max(3, Math.ceil(rawPages.length * 0.4));
  const runningHeaders = new Set(
    [...firstLineCounts.entries()].filter(([, n]) => n >= repeatThreshold).map(([k]) => k),
  );
  const runningFooters = new Set(
    [...lastLineCounts.entries()].filter(([, n]) => n >= repeatThreshold).map(([k]) => k),
  );

  return rawPages.map((rawLines, idx) => {
    const nonEmpty = rawLines.map((l) => l.trim()).filter(Boolean);
    const bodyLines = [...nonEmpty];

    // Strip leading running header
    while (bodyLines.length > 0 && runningHeaders.has(normalizeForRepeatCheck(bodyLines[0]))) {
      bodyLines.shift();
    }
    // Strip trailing running footer or standalone page number
    while (
      bodyLines.length > 0 &&
      (runningFooters.has(normalizeForRepeatCheck(bodyLines[bodyLines.length - 1])) ||
        isStandaloneFooterLine(bodyLines[bodyLines.length - 1]))
    ) {
      bodyLines.pop();
    }

    const joinedNorm = bodyLines.map(normalizeText).join('\n');
    const dottedEntries = bodyLines.filter((l) => /\.{3,}\s*\d+\s*$/.test(l)).length;
    const hasTocHeading =
      idx <= 4 &&
      bodyLines.some((l) =>
        /^(?:contenido|contents|[íi]ndice de figuras|list of figures|[íi]ndice de tablas|list of tables)$/i.test(
          l.trim(),
        ),
      );
    const isTocLike =
      dottedEntries >= 2 ||
      hasTocHeading ||
      (idx <= 4 && /\b(?:contenido|contents)\b/.test(joinedNorm) && bodyLines.some((l) => /\s{3,}\d+\s*$/.test(l)));

    return {
      number: idx + 1,
      rawLines,
      bodyLines,
      isTocLike,
    };
  });
}

function findPdfPageForNeedle(pages: PdfPage[], needle: string | undefined): number | undefined {
  if (!needle) return undefined;
  const norm = normalizeText(needle);
  if (norm.length < 4) return undefined;
  for (const page of pages) {
    if (page.isTocLike) continue;
    for (const line of page.bodyLines) {
      if (normalizeText(line).includes(norm)) {
        return page.number;
      }
    }
  }
  return undefined;
}

function headerMatchesLine(headerCells: string[], line: string): boolean {
  const tokens = headerCells.map(normalizeText).filter((t) => t.length >= 2);
  if (tokens.length === 0) return false;
  const normLine = normalizeText(line);
  if (!normLine) return false;
  if (tokens.length === 1) {
    return normLine === tokens[0];
  }
  const probe = tokens.slice(0, Math.min(3, tokens.length));
  return probe.every((t) => normLine.includes(t));
}

function findTablePageRange(pages: PdfPage[], table: ExtractedTable): { start: number; end: number } | null {
  if (table.isLayoutOnly || table.headerCells.length === 0) return null;

  // Prefer starting near caption if present
  const captionPage = table.caption ? findPdfPageForNeedle(pages, table.caption) : undefined;
  const startSearchIdx = captionPage ? Math.max(0, captionPage - 1) : 0;

  let firstMatchIdx = -1;
  for (let i = startSearchIdx; i < pages.length; i++) {
    const p = pages[i];
    if (p.isTocLike) continue;
    if (p.bodyLines.some((l) => headerMatchesLine(table.headerCells, l))) {
      firstMatchIdx = i;
      break;
    }
  }
  if (firstMatchIdx === -1) return null;

  let lastMatchIdx = firstMatchIdx;
  for (let i = firstMatchIdx + 1; i < pages.length; i++) {
    const p = pages[i];
    if (p.isTocLike) break;
    if (p.bodyLines.some((l) => headerMatchesLine(table.headerCells, l))) {
      lastMatchIdx = i;
    } else {
      break;
    }
  }

  return { start: pages[firstMatchIdx].number, end: pages[lastMatchIdx].number };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function truncateToken(token: string, maxLen = 40): string {
  return token.length <= maxLen ? token : `${token.slice(0, maxLen - 1)}…`;
}

export function analyzePdfText(
  rawPdfText: string,
  headings: ExtractedHeading[],
  docxTables: ExtractedTable[],
  docName: string,
  pdfRelPath: string,
  locale: Locale,
  /** Pages that contain an image (from pdfimages); a page full of screenshots has little text but is not empty. */
  imagePages?: ReadonlySet<number> | null,
): { issues: LayoutIssue[]; pages: PdfPage[] } {
  const s = getStrings(locale).layout;
  const pages = classifyPdfPages(rawPdfText);
  const issues: LayoutIssue[] = [];
  if (pages.length === 0) return { issues, pages };

  const allHeadingsNorm = new Set(headings.map((h) => normalizeText(h.text)).filter(Boolean));
  const chapterHeadingsNorm = new Set(
    headings.filter((h) => h.level === 1).map((h) => normalizeText(h.text)).filter(Boolean),
  );

  // 1. Orphan headings (last non-footer line of a non-cover, non-TOC page matches a heading)
  for (const page of pages) {
    if (page.number === 1 || page.isTocLike) continue;
    if (page.bodyLines.length === 0) continue;
    const lastLine = page.bodyLines[page.bodyLines.length - 1];
    const lastNorm = normalizeText(lastLine);
    let matchedHeading: string | undefined;
    if (allHeadingsNorm.has(lastNorm)) {
      matchedHeading = lastLine.trim();
    } else if (page.bodyLines.length >= 2) {
      const pair = `${page.bodyLines[page.bodyLines.length - 2]} ${lastLine}`;
      if (allHeadingsNorm.has(normalizeText(pair))) {
        matchedHeading = pair.replace(/\s+/g, ' ').trim();
      }
    }
    if (matchedHeading) {
      issues.push({
        rule: 'layout-orphan-heading',
        severity: 'warning',
        document: docName,
        file: pdfRelPath,
        page: page.number,
        section: shortSectionLabel(matchedHeading),
        message: s.orphanHeading,
        detail: truncateToken(matchedHeading, 60),
      });
    }
  }

  // 2. Almost empty pages (< 15% text lines), excluding intentional breaks (cover, TOC, before chapters)
  const counts = pages.filter((p) => p.number > 1 && !p.isTocLike).map((p) => p.bodyLines.length);
  if (counts.length > 0) {
    const sortedCounts = [...counts].sort((a, b) => a - b);
    const p90Idx = Math.min(sortedCounts.length - 1, Math.floor(sortedCounts.length * 0.9));
    const referenceLines = Math.max(10, sortedCounts[p90Idx]);

    for (let i = 0; i < pages.length; i++) {
      const page = pages[i];
      if (page.number === 1 || page.isTocLike) continue;
      // The last page of a document is short by nature (end of the last section, signatures).
      if (!pages.slice(i + 1).some((p) => p.bodyLines.length > 0)) continue;

      const lineCount = page.bodyLines.length;
      const ratio = lineCount / referenceLines;
      if (ratio >= SPARSE_PAGE_RATIO) continue;
      // Images are invisible to pdftotext: a page with an image, or a figure caption when pdfimages
      // is unavailable, is not an empty page.
      if (imagePages?.has(page.number)) continue;
      if (page.bodyLines.some((line) => FIGURE_CAPTION_RE.test(line))) continue;

      // Intentional break before a chapter (unless the page is completely blank, 0 lines)
      const nextPage = pages[i + 1];
      const nextFirstNorm = nextPage?.bodyLines[0] ? normalizeText(nextPage.bodyLines[0]) : '';
      const beforeChapter =
        lineCount > 0 &&
        nextPage !== undefined &&
        chapterHeadingsNorm.has(nextFirstNorm);
      if (beforeChapter) continue;

      const pct = Math.round(ratio * 100);
      issues.push({
        rule: 'layout-sparse-page',
        severity: 'warning',
        document: docName,
        file: pdfRelPath,
        page: page.number,
        message: s.sparsePage,
        detail: s.sparsePageDetail(lineCount, referenceLines, pct),
      });
    }
  }

  // 3. Very long tables split across many pages (info)
  for (const table of docxTables) {
    if (table.isLayoutOnly || table.rowCount < 4) continue;
    const range = findTablePageRange(pages, table);
    if (!range) continue;
    const span = range.end - range.start + 1;
    if (span >= LONG_TABLE_MIN_PAGES) {
      issues.push({
        rule: 'layout-long-table',
        severity: 'info',
        document: docName,
        file: pdfRelPath,
        page: range.start,
        ...(table.section ? { section: table.section } : {}),
        message: s.longTable,
        detail: s.longTableDetail(
          table.caption ? displayTableCaption(table.caption) : `${s.tableWord} ${table.index}`,
          range.start,
          range.end,
          span,
        ),
      });
    }
  }

  return { issues, pages };
}

export async function analyzeDocumentLayout(options: LayoutCheckOptions): Promise<DocumentLayoutReport> {
  const { document: docName, docxPath, docxRelPath, pdfPath, pdfRelPath, locale } = options;
  const s = getStrings(locale).layout;
  const issues: LayoutIssue[] = [];
  const skipped: string[] = [];

  if (!fs.existsSync(docxPath)) {
    skipped.push(s.skippedNoDocx);
    return { document: docName, docx: null, pdf: null, issues, skipped };
  }

  const parsedDocx = await parseDocxLayout(docxPath);
  const hasMultiSectionCover = parsedDocx.sections.length >= 2;

  // Build unified heading list for PDF checks (docx headings + optional source headings)
  const headingMap = new Map<string, ExtractedHeading>();
  for (const h of parsedDocx.headings) {
    headingMap.set(normalizeText(h.text), h);
  }
  if (options.headings) {
    for (const h of options.headings) {
      const key = normalizeText(h.text);
      if (!headingMap.has(key)) {
        headingMap.set(key, { level: h.level - 1, text: h.text });
      }
    }
  }
  const headings = [...headingMap.values()];

  // Run PDF checks if PDF exists and pdftotext is available
  let pdfPages: PdfPage[] = [];
  let effectivePdfRel: string | null = null;
  if (!pdfPath || !fs.existsSync(pdfPath)) {
    skipped.push(s.skippedNoPdf);
  } else {
    effectivePdfRel = pdfRelPath ?? pdfPath;
    const isAvailable = options.isPdftotextAvailable ?? defaultIsPdftotextAvailable;
    const available = await isAvailable();
    if (!available) {
      skipped.push(s.skippedNoPdftotext);
    } else {
      const extract = options.extractPdfText ?? defaultExtractPdfText;
      const pdfText = await extract(pdfPath);
      if (pdfText === null || pdfText.trim().length === 0) {
        skipped.push(s.skippedPdfExtractFailed);
      } else {
        const listImages = options.listPdfImagePages ?? defaultListPdfImagePages;
        const imagePages = await listImages(pdfPath);
        const pdfRes = analyzePdfText(pdfText, headings, parsedDocx.tables, docName, effectivePdfRel, locale, imagePages);
        pdfPages = pdfRes.pages;
        issues.push(...pdfRes.issues);
      }
    }
  }

  // DOCX table checks
  for (const tbl of parsedDocx.tables) {
    const matchedPage = pdfPages.length > 0
      ? (findPdfPageForNeedle(pdfPages, tbl.caption) ??
          findPdfPageForNeedle(pdfPages, tbl.headerCells.slice(0, 2).join(' ')))
      : undefined;
    const tableLabel = tbl.caption ? displayTableCaption(tbl.caption) : `${s.tableWord} ${tbl.index}`;

    if (tbl.widthCm > tbl.textWidthCm + WIDTH_TOLERANCE_CM) {
      issues.push({
        rule: 'layout-table-wide',
        severity: 'warning',
        document: docName,
        file: docxRelPath,
        ...(matchedPage !== undefined ? { page: matchedPage } : {}),
        ...(tbl.section ? { section: tbl.section } : {}),
        message: s.wideTable,
        detail: s.wideTableDetail(tableLabel, round1(tbl.widthCm), round1(tbl.textWidthCm)),
      });
    }

    if (tbl.overflowTokens.length > 0) {
      const worst = tbl.overflowTokens.reduce((a, b) => (b.token.length > a.token.length ? b : a));
      issues.push({
        rule: 'layout-cell-overflow',
        severity: 'warning',
        document: docName,
        file: docxRelPath,
        ...(matchedPage !== undefined ? { page: matchedPage } : {}),
        ...(tbl.section ? { section: tbl.section } : {}),
        message: s.cellOverflow,
        detail: s.cellOverflowDetail(
          tableLabel,
          truncateToken(worst.token),
          round1(worst.colWidthCm),
          tbl.overflowTokens.length,
        ),
      });
    }
  }

  // DOCX image checks
  for (const img of parsedDocx.images) {
    // Skip cover logo in section 0 of a multi-section document
    if (hasMultiSectionCover && img.sectionIndex === 0) continue;

    const matchedPage = pdfPages.length > 0 ? findPdfPageForNeedle(pdfPages, img.descr) : undefined;
    const imgLabel = img.name || img.descr || s.imageWord;

    if (
      img.widthCm > img.textWidthCm + WIDTH_TOLERANCE_CM ||
      img.heightCm > img.textHeightCm + WIDTH_TOLERANCE_CM
    ) {
      issues.push({
        rule: 'layout-image-overflow',
        severity: 'warning',
        document: docName,
        file: docxRelPath,
        ...(matchedPage !== undefined ? { page: matchedPage } : {}),
        ...(img.section ? { section: img.section } : {}),
        message: s.imageOverflow,
        detail: s.imageOverflowDetail(
          imgLabel,
          round1(img.widthCm),
          round1(img.heightCm),
          round1(img.textWidthCm),
          round1(img.textHeightCm),
        ),
      });
    } else if (img.widthCm < MIN_IMAGE_WIDTH_CM) {
      issues.push({
        rule: 'layout-image-small',
        severity: 'warning',
        document: docName,
        file: docxRelPath,
        ...(matchedPage !== undefined ? { page: matchedPage } : {}),
        ...(img.section ? { section: img.section } : {}),
        message: s.imageSmall,
        detail: s.imageSmallDetail(imgLabel, round1(img.widthCm)),
      });
    }
  }

  // Sort issues by page (when known), then severity (warning before info)
  issues.sort((a, b) => {
    const pa = a.page ?? Number.MAX_SAFE_INTEGER;
    const pb = b.page ?? Number.MAX_SAFE_INTEGER;
    if (pa !== pb) return pa - pb;
    if (a.severity === b.severity) return 0;
    return a.severity === 'warning' ? -1 : 1;
  });

  return {
    document: docName,
    docx: docxRelPath,
    pdf: effectivePdfRel,
    issues,
    skipped,
  };
}

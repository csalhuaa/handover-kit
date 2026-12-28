import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import {
  AlignmentType,
  Bookmark,
  BorderStyle,
  Document,
  ExternalHyperlink,
  Footer,
  Header,
  HeadingLevel,
  HeightRule,
  ImageRun,
  InternalHyperlink,
  LineRuleType,
  Packer,
  PageBreak,
  PageNumber,
  PageOrientation,
  Paragraph,
  readTheme,
  SectionType,
  SequentialIdentifier,
  ShadingType,
  Tab,
  Table,
  TableBorders,
  TableCell,
  TableLayoutType,
  TableOfContents,
  TableRow,
  TabStopType,
  TextRun,
  UnderlineType,
  WidthType,
  type FileChild,
  type IPageMarginAttributes,
  type IPageSizeAttributes,
  type IParagraphOptions,
  type IParagraphStyleOptions,
  type IRunOptions,
  type IThemeOptions,
  type ParagraphChild,
} from 'docx';
import { imageSize } from 'image-size';
import { pngPixelRatio } from '../png-density.js';
import { ConfigError, type HandoverConfig, type Locale } from '../config.js';
import { applyReferenceHeaders, extractReferenceHeaders } from './reference-headers.js';
import { getStrings, type CalloutKind } from '../i18n.js';
import {
  resolveFigureImagePath,
  type BlockNode,
  type FigureCrop,
  type InlineNode,
  type ParsedManual,
  type TableCellNode,
} from './parse.js';

const PAGE_WIDTH_CM = 21.0;
const PAGE_HEIGHT_CM = 29.7;
const MARGIN_LR_CM = 2.5;
const MARGIN_TOP_CM = 2.2;
const MARGIN_BOTTOM_CM = 2.0;
const USABLE_WIDTH_CM = 16.0;
const MAX_FIGURE_WIDTH_CM = 15.5;
const MAX_FIGURE_HEIGHT_CM = 17.0;
const MAX_COMPOSITE_HEIGHT_CM = 12.0;
const MAX_PORTRAIT_HEIGHT_CM = 11.0;
const COMPOSITE_GAP_CM = 0.4;
const COVER_LOGO_WIDTH_CM = 4.0;
const COVER_LOGO_MAX_HEIGHT_CM = 3.0;
const MAX_KEEP_TOGETHER_BODY_ROWS = 6;
// A small table is only kept on one page when its estimated height is well below a page; otherwise the
// rows flow (a table taller than a page would leave its heading and caption alone on a near-empty page).
const MAX_KEEP_TOGETHER_HEIGHT_CM = (PAGE_HEIGHT_CM - MARGIN_TOP_CM - MARGIN_BOTTOM_CM) * 0.6;
const TABLE_LINE_HEIGHT_CM = 0.42;
const TABLE_ROW_PADDING_CM = 0.25;
const TABLE_CELL_SIDE_PADDING_CM = 0.35;
const MIN_COL_CHAR_WIDTH_CM = 0.19;
const MIN_COL_PADDING_CM = 0.5;
const MIN_COL_MAX_CM = 4.5;

const GRAY_HEX = '555555';
const DARK_HEX = '333333';
const WHITE_HEX = 'FFFFFF';
const TABLE_BORDER_HEX = 'BFBFBF';
const CODE_BLOCK_FILL_HEX = 'F1F1F1';
const CAPTION_STYLE_ID = 'HandoverCaption';

const CALLOUT_COLORS: Record<CalloutKind, { fill: string; border: string }> = {
  note: { fill: 'EEF4FB', border: '7FA7D9' },
  important: { fill: 'FFF5E0', border: 'E0A030' },
  caution: { fill: 'FDECEC', border: 'D9534F' },
  tip: { fill: 'EAF7EE', border: '5CB85C' },
};

const TWIPS_PER_CM = 566.929133858;
const MAX_ZIP_ENTRY_BYTES = 50 * 1024 * 1024;

function cmToTwips(cm: number): number {
  return Math.round(cm * TWIPS_PER_CM);
}

function cmToPx(cm: number): number {
  return Math.round((cm * 96) / 2.54);
}

function ptToTwips(pt: number): number {
  return Math.round(pt * 20);
}

function ptToHalfPt(pt: number): number {
  return Math.round(pt * 2);
}

function normalizeHex(hex: string): string {
  return hex.replace(/^#/, '').toUpperCase();
}

type SupportedRasterType = 'png' | 'jpg' | 'gif' | 'bmp';

function toRasterType(detected: string | undefined, filePath: string): SupportedRasterType {
  const norm = (detected ?? path.extname(filePath).slice(1)).toLowerCase();
  if (norm === 'png') return 'png';
  if (norm === 'jpg' || norm === 'jpeg') return 'jpg';
  if (norm === 'gif') return 'gif';
  if (norm === 'bmp') return 'bmp';
  return 'png';
}

export interface MissingImage {
  path: string;
  resolvedPath: string;
  line: number;
  kind: 'figure' | 'logo';
}

export class MissingImagesError extends Error {
  constructor(public readonly missing: MissingImage[]) {
    const lines = missing.map((m) =>
      m.kind === 'logo'
        ? `  - logo "${m.path}" (expected at ${m.resolvedPath})`
        : `  - line ${m.line}: "${m.path}" (expected at ${m.resolvedPath})`,
    );
    super(`Missing image file(s):\n${lines.join('\n')}`);
    this.name = 'MissingImagesError';
  }
}

export interface RenderDocxOptions {
  manual: ParsedManual;
  config: HandoverConfig;
  manualDir: string;
  configDir: string;
  /** Insert a page break before each `##` chapter (except the first). Defaults to true. */
  chapterPageBreak?: boolean;
  /** Landscape A4 pages, whatever the reference document says (flows use their wide image). */
  landscape?: boolean;
}

const MAX_BOOKMARK_LEN = 40;
const BOOKMARK_HASH_LEN = 8;

export function toBookmarkName(anchor: string): string {
  const sanitized = anchor.replace(/[^A-Za-z0-9_]/g, '_');
  const needsHash = sanitized !== anchor || `s_${sanitized}`.length > MAX_BOOKMARK_LEN;
  if (!needsHash) {
    return `s_${sanitized}`;
  }
  const hash = crypto.createHash('sha1').update(anchor).digest('hex').slice(0, BOOKMARK_HASH_LEN);
  const maxBaseLen = MAX_BOOKMARK_LEN - 2 - 1 - BOOKMARK_HASH_LEN;
  const base = sanitized.slice(0, maxBaseLen);
  return `s_${base}_${hash}`;
}

export function findMissingImages(options: RenderDocxOptions): MissingImage[] {
  const { manual, config, manualDir, configDir } = options;
  const missing: MissingImage[] = [];

  if (config.brand.logo) {
    const logoResolved = path.resolve(configDir, config.brand.logo);
    if (!fs.existsSync(logoResolved)) {
      missing.push({
        path: config.brand.logo,
        resolvedPath: logoResolved,
        line: 0,
        kind: 'logo',
      });
    }
  }

  for (const block of manual.blocks) {
    if (block.type === 'figure') {
      for (const img of block.images) {
        const resolved = resolveFigureImagePath(manualDir, img.path, options.landscape ? 'wide' : 'portrait');
        if (!fs.existsSync(resolved)) {
          missing.push({
            path: img.path,
            resolvedPath: resolved,
            line: block.line,
            kind: 'figure',
          });
        }
      }
    }
  }

  return missing;
}

const SYMBOL_FONT = 'Segoe UI Symbol';
const SYMBOL_CHARS_RE = /([\u2610-\u2612\u26A0\u2713\u2714\u2717\u2718]+)/g;

function createTextRunsWithSymbolFont(base: IRunOptions & { text: string }): TextRun[] {
  const { text: raw, ...rest } = base;
  // A checkbox never stays alone at the end of a line, away from its option.
  // Short options ("☐ No aplica") also stay in one piece.
  const text = raw.replace(/([\u2610-\u2612]) (?=\S)(No (?=[a-z]))?/g, (_, box: string, no?: string) =>
    `${box}\u00A0${no ? 'No\u00A0' : ''}`,
  );
  const parts = text.split(SYMBOL_CHARS_RE);
  if (parts.length <= 1) {
    return [new TextRun({ ...rest, text })];
  }
  const runs: TextRun[] = [];
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (!part) continue;
    if (i % 2 === 1) {
      runs.push(
        new TextRun({
          ...rest,
          text: part,
          font: {
            ascii: SYMBOL_FONT,
            hAnsi: SYMBOL_FONT,
            cs: SYMBOL_FONT,
            eastAsia: SYMBOL_FONT,
          },
        }),
      );
    } else {
      runs.push(new TextRun({ ...rest, text: part }));
    }
  }
  return runs;
}

/**
 * Long identifiers (`documentos_transiciones`, `public.audit_log`) have no break opportunity, so Word
 * splits them mid-word in narrow table cells. A zero-width space after `_`, `.` and `:` (Maven group:artifact) lets the line wrap
 * there. Only the docx runs carry it: the document text, lint and check never see it.
 */
const IDENT_MIN_LENGTH = 10;
// Plain identifiers only (letters, digits, `_`, `.`), also inside a list or parentheses (`MINIO_USER,`): emails,
// URLs and paths keep their text untouched.
const IDENT_RE = /^\(?[A-Za-z][A-Za-z0-9_.]*[A-Za-z0-9][,;:)]*$/;
// Maven coordinates (group:artifact): break only after `.` and `:`, never inside the hyphenated artifact name.
const MAVEN_RE = /^[A-Za-z][A-Za-z0-9_.-]*:[A-Za-z0-9_.-]*[A-Za-z0-9]$/;

export function allowIdentifierBreaks(text: string): string {
  return text.replace(/\S+/g, (word) => {
    if (word.length < IDENT_MIN_LENGTH) return word;
    if (IDENT_RE.test(word)) return word.replace(/([_.])(?=[A-Za-z0-9])/g, '$1\u200B');
    if (MAVEN_RE.test(word)) return word.replace(/([.:])(?=[A-Za-z0-9])/g, '$1\u200B');
    // Repository paths and route patterns (app/src/main/java/..., mapa?focusId=...&origin=...): break after / ? &.
    // Never URLs (people copy them from the document, and a hidden break would corrupt the copy) nor dates.
    if (!word.includes('://') && /[A-Za-z]/.test(word) && /[/?&]/.test(word.slice(1, -1))) {
      return word.replace(/([/?&])(?=[^/?&\s])/g, '$1\u200B');
    }
    return word;
  });
}

function breakableInlines(inlines: InlineNode[]): InlineNode[] {
  return inlines.map((n) => (n.type === 'link' ? n : { ...n, text: allowIdentifierBreaks(n.text) }));
}

function renderInlines(
  inlines: InlineNode[],
  opts?: { sizePt?: number; color?: string; bold?: boolean; linkColor?: string },
): ParagraphChild[] {
  return inlines.flatMap<ParagraphChild>((node) => {
    if (node.type === 'code') {
      return [
        new TextRun({
          text: node.text,
          color: opts?.color,
          bold: node.bold || opts?.bold,
          italics: node.italic || undefined,
          font: 'Consolas',
          size: ptToHalfPt(9.5),
        }),
      ];
    }

    if (node.type === 'link') {
      const linkRuns = createTextRunsWithSymbolFont({
        text: node.text,
        color: opts?.linkColor ?? opts?.color,
        bold: opts?.bold,
        underline: { type: UnderlineType.SINGLE },
        size: opts?.sizePt !== undefined ? ptToHalfPt(opts.sizePt) : undefined,
      });
      if (node.url.startsWith('#')) {
        return [
          new InternalHyperlink({
            anchor: toBookmarkName(node.url.slice(1)),
            children: linkRuns,
          }),
        ];
      }
      return [
        new ExternalHyperlink({
          link: node.url,
          children: linkRuns,
        }),
      ];
    }

    const base: IRunOptions & { text: string } = {
      text: node.text,
      color: opts?.color,
      bold: opts?.bold,
      size: opts?.sizePt !== undefined ? ptToHalfPt(opts.sizePt) : undefined,
    };

    if (node.type === 'bold') {
      return createTextRunsWithSymbolFont({ ...base, bold: true });
    }
    if (node.type === 'italic') {
      return createTextRunsWithSymbolFont({ ...base, italics: true });
    }
    return createTextRunsWithSymbolFont(base);
  });
}

function createImageRun(
  imagePath: string,
  computeSizeCm: (widthPx: number, heightPx: number) => { widthCm: number; heightCm: number },
  opts?: { crop?: FigureCrop; altDescription?: string },
): ImageRun {
  const buffer = fs.readFileSync(imagePath);
  const dims = imageSize(buffer);
  // A 2x screenshot prints at the size of the screen it shows: sharper, not bigger.
  const ratio = pngPixelRatio(buffer);
  const rawW = (dims.width ?? 1280) / ratio;
  const rawH = (dims.height ?? 720) / ratio;
  const crop = opts?.crop;
  const w = crop ? Math.max(1, rawW * ((crop.x2 - crop.x1) / 100)) : rawW;
  const h = crop ? Math.max(1, rawH * ((crop.y2 - crop.y1) / 100)) : rawH;
  const { widthCm, heightCm } = computeSizeCm(w, h);
  const rasterType = toRasterType(dims.type, imagePath);

  return new ImageRun({
    type: rasterType,
    data: buffer,
    transformation: {
      width: Math.max(1, cmToPx(widthCm)),
      height: Math.max(1, cmToPx(heightCm)),
    },
    crop: crop
      ? {
          left: crop.x1,
          top: crop.y1,
          right: 100 - crop.x2,
          bottom: 100 - crop.y2,
        }
      : undefined,
    altText: opts?.altDescription
      ? {
          name: path.basename(imagePath),
          description: opts.altDescription,
        }
      : undefined,
  });
}

function decodeXml(bytes: Buffer): string {
  const encoding =
    bytes[0] === 0xff && bytes[1] === 0xfe
      ? 'utf-16le'
      : bytes[0] === 0xfe && bytes[1] === 0xff
        ? 'utf-16be'
        : 'utf-8';
  return new TextDecoder(encoding).decode(bytes).replace(/^\uFEFF/, '');
}

function normalizeZipPath(entryName: string): string {
  return entryName.replace(/\\/g, '/').replace(/^\/+/, '').toLowerCase();
}

function readZipEntry(zipBuffer: Buffer, targetPath: string): Buffer | undefined {
  const minEocdSize = 22;
  const maxCommentSize = 0xffff;
  if (zipBuffer.length < minEocdSize) {
    throw new Error('not a valid ZIP archive');
  }

  let eocdOffset = -1;
  const searchStart = Math.max(0, zipBuffer.length - minEocdSize - maxCommentSize);
  for (let i = zipBuffer.length - minEocdSize; i >= searchStart; i--) {
    if (zipBuffer.readUInt32LE(i) === 0x06054b50) {
      const commentLen = zipBuffer.readUInt16LE(i + 20);
      if (i + minEocdSize + commentLen === zipBuffer.length) {
        eocdOffset = i;
        break;
      }
    }
  }
  if (eocdOffset === -1) {
    throw new Error('not a valid ZIP archive');
  }

  const totalEntries = zipBuffer.readUInt16LE(eocdOffset + 10);
  const cdSize = zipBuffer.readUInt32LE(eocdOffset + 12);
  const cdOffset = zipBuffer.readUInt32LE(eocdOffset + 16);
  if (
    totalEntries === 0xffff ||
    cdOffset === 0xffffffff ||
    cdOffset + cdSize > eocdOffset
  ) {
    throw new Error('unsupported or corrupted ZIP archive');
  }

  const wanted = normalizeZipPath(targetPath);
  let pos = cdOffset;
  for (let i = 0; i < totalEntries; i++) {
    if (pos + 46 > eocdOffset || zipBuffer.readUInt32LE(pos) !== 0x02014b50) {
      throw new Error('corrupted ZIP central directory');
    }
    const method = zipBuffer.readUInt16LE(pos + 10);
    const compressedSize = zipBuffer.readUInt32LE(pos + 20);
    const fileNameLen = zipBuffer.readUInt16LE(pos + 28);
    const extraLen = zipBuffer.readUInt16LE(pos + 30);
    const commentLen = zipBuffer.readUInt16LE(pos + 32);
    const localHeaderOffset = zipBuffer.readUInt32LE(pos + 42);
    const nameEnd = pos + 46 + fileNameLen;
    if (nameEnd > eocdOffset) {
      throw new Error('corrupted ZIP entry name');
    }
    const entryName = zipBuffer.subarray(pos + 46, nameEnd).toString('utf8');
    pos = nameEnd + extraLen + commentLen;

    if (normalizeZipPath(entryName) !== wanted) {
      continue;
    }

    if (
      localHeaderOffset + 30 > zipBuffer.length ||
      zipBuffer.readUInt32LE(localHeaderOffset) !== 0x04034b50
    ) {
      throw new Error('corrupted ZIP local file header');
    }
    const localNameLen = zipBuffer.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = zipBuffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > zipBuffer.length) {
      throw new Error('corrupted ZIP entry data');
    }

    const compressed = zipBuffer.subarray(dataStart, dataEnd);
    if (method === 0) {
      return compressed;
    }
    if (method === 8) {
      return zlib.inflateRawSync(compressed, { maxOutputLength: MAX_ZIP_ENTRY_BYTES });
    }
    throw new Error(`unsupported ZIP compression method (${method})`);
  }

  return undefined;
}

function parseXmlAttr(tag: string, name: string): string | undefined {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = tag.match(new RegExp(`(?:\\s|^)${escaped}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`));
  return match ? (match[1] ?? match[2]) : undefined;
}

function parseTwipsAttr(tag: string, name: string): number | undefined {
  const raw = parseXmlAttr(tag, name);
  if (raw === undefined) return undefined;
  const num = Number(raw);
  return Number.isFinite(num) && Number.isInteger(num) ? num : undefined;
}

interface ParsedPageProps {
  size: IPageSizeAttributes;
  margin: IPageMarginAttributes;
  usableWidthCm: number;
}

function defaultPageProps(): ParsedPageProps {
  return {
    size: {
      width: cmToTwips(PAGE_WIDTH_CM),
      height: cmToTwips(PAGE_HEIGHT_CM),
    },
    margin: {
      top: cmToTwips(MARGIN_TOP_CM),
      bottom: cmToTwips(MARGIN_BOTTOM_CM),
      left: cmToTwips(MARGIN_LR_CM),
      right: cmToTwips(MARGIN_LR_CM),
    },
    usableWidthCm: USABLE_WIDTH_CM,
  };
}

/** Same paper and margins, turned. `docx` itself swaps width and height for landscape. */
function toLandscape(page: ParsedPageProps): ParsedPageProps {
  if (page.size.orientation === PageOrientation.LANDSCAPE) return page;
  const width = Number(page.size.width);
  const height = Number(page.size.height);
  const [short, long] = width < height ? [width, height] : [height, width];
  const margins = Number(page.margin.left) + Number(page.margin.right);
  return {
    size: { width: short, height: long, orientation: PageOrientation.LANDSCAPE },
    margin: page.margin,
    usableWidthCm: (long - margins) / cmToTwips(1),
  };
}

function parseReferencePageProps(documentXml: string): ParsedPageProps {
  const base = defaultPageProps();
  const sectMatches = [...documentXml.matchAll(/<w:sectPr\b[\s\S]*?<\/w:sectPr>/g)];
  if (sectMatches.length === 0) {
    return base;
  }
  const sectPr = sectMatches[sectMatches.length - 1][0];

  let actualWidthTwips = Number(base.size.width);
  let size: IPageSizeAttributes = base.size;
  const pgSzMatch = sectPr.match(/<w:pgSz\b[^>]*\/?>/);
  if (pgSzMatch) {
    const tag = pgSzMatch[0];
    const w = parseTwipsAttr(tag, 'w:w');
    const h = parseTwipsAttr(tag, 'w:h');
    const orient = parseXmlAttr(tag, 'w:orient');
    if (w !== undefined && w > 0 && h !== undefined && h > 0) {
      actualWidthTwips = w;
      if (orient === 'landscape') {
        // docx's createPageSize swaps width/height when orientation is landscape
        size = { width: h, height: w, orientation: PageOrientation.LANDSCAPE };
      } else if (orient === 'portrait') {
        size = { width: w, height: h, orientation: PageOrientation.PORTRAIT };
      } else {
        size = { width: w, height: h };
      }
    }
  }

  let margin: IPageMarginAttributes = base.margin;
  let leftTwips = Number(base.margin.left);
  let rightTwips = Number(base.margin.right);
  const pgMarMatch = sectPr.match(/<w:pgMar\b[^>]*\/?>/);
  if (pgMarMatch) {
    const tag = pgMarMatch[0];
    const top = parseTwipsAttr(tag, 'w:top');
    const bottom = parseTwipsAttr(tag, 'w:bottom');
    const left = parseTwipsAttr(tag, 'w:left');
    const right = parseTwipsAttr(tag, 'w:right');
    const header = parseTwipsAttr(tag, 'w:header');
    const footer = parseTwipsAttr(tag, 'w:footer');
    const gutter = parseTwipsAttr(tag, 'w:gutter');
    margin = {
      top: top ?? base.margin.top,
      bottom: bottom ?? base.margin.bottom,
      left: left ?? base.margin.left,
      right: right ?? base.margin.right,
      ...(header !== undefined ? { header } : {}),
      ...(footer !== undefined ? { footer } : {}),
      ...(gutter !== undefined ? { gutter } : {}),
    };
    leftTwips = Number(margin.left);
    rightTwips = Number(margin.right);
  }

  const computedUsableCm = (actualWidthTwips - leftTwips - rightTwips) / TWIPS_PER_CM;
  const usableWidthCm = computedUsableCm > 2 ? computedUsableCm : USABLE_WIDTH_CM;

  return { size, margin, usableWidthCm };
}

function collectExistingStyleKeys(stylesXml: string): {
  ids: Set<string>;
  names: Set<string>;
  idByName: Map<string, string>;
} {
  const ids = new Set<string>();
  const names = new Set<string>();
  const idByName = new Map<string, string>();
  const styleRe = /<w:style\b([^>]*)(?:\/>|>([\s\S]*?)<\/w:style>)/g;
  for (const match of stylesXml.matchAll(styleRe)) {
    const attrs = match[1] ?? '';
    const body = match[2] ?? '';
    const styleId = parseXmlAttr(attrs, 'w:styleId');
    const styleType = parseXmlAttr(attrs, 'w:type')?.toLowerCase();
    if (styleId) {
      ids.add(styleId);
    }
    const nameMatch = body.match(/<w:name\b[^>]*\/?>/);
    if (nameMatch) {
      const styleName = parseXmlAttr(nameMatch[0], 'w:val');
      if (styleName && (!styleType || styleType === 'paragraph')) {
        const key = styleName.trim().toLowerCase();
        names.add(key);
        if (styleId && !idByName.has(key)) {
          idByName.set(key, styleId);
        }
      }
    }
  }
  return { ids, names, idByName };
}

interface LoadedReferenceDoc {
  resolvedPath: string;
  buffer: Buffer;
  stylesXml: string;
  theme?: IThemeOptions;
  pageProps: ParsedPageProps;
  existingStyleIds: Set<string>;
  existingStyleNames: Set<string>;
  styleIdByName: Map<string, string>;
}

function resolveReferenceStyleId(
  reference: LoadedReferenceDoc,
  preferredId: string,
  styleName?: string,
): string | undefined {
  if (reference.existingStyleIds.has(preferredId)) {
    return preferredId;
  }
  if (styleName) {
    return reference.styleIdByName.get(styleName.trim().toLowerCase());
  }
  return undefined;
}

function loadReferenceDoc(
  refPath: string,
  configDir: string,
  locale: Locale,
): LoadedReferenceDoc {
  const m = getStrings(locale).manifest;
  const resolvedPath = path.resolve(configDir, refPath);
  if (!fs.existsSync(resolvedPath) || !fs.statSync(resolvedPath).isFile()) {
    throw new ConfigError(resolvedPath, m.referenceDocNotFound(refPath, resolvedPath));
  }

  let buffer: Buffer;
  try {
    buffer = fs.readFileSync(resolvedPath);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new ConfigError(resolvedPath, m.referenceDocInvalid(refPath, msg));
  }

  let stylesBytes: Buffer | undefined;
  let documentBytes: Buffer | undefined;
  try {
    stylesBytes = readZipEntry(buffer, 'word/styles.xml');
    documentBytes = readZipEntry(buffer, 'word/document.xml');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new ConfigError(resolvedPath, m.referenceDocInvalid(refPath, msg));
  }

  if (!stylesBytes) {
    throw new ConfigError(resolvedPath, m.referenceDocInvalid(refPath, 'missing word/styles.xml'));
  }

  const stylesXml = decodeXml(stylesBytes);
  if (!/<w:styles\b/.test(stylesXml)) {
    throw new ConfigError(resolvedPath, m.referenceDocInvalid(refPath, 'word/styles.xml has no <w:styles> element'));
  }

  let theme: IThemeOptions | undefined;
  try {
    theme = readTheme(buffer);
  } catch {
    theme = undefined;
  }

  const pageProps = documentBytes
    ? parseReferencePageProps(decodeXml(documentBytes))
    : defaultPageProps();
  const { ids, names, idByName } = collectExistingStyleKeys(stylesXml);

  return {
    resolvedPath,
    buffer,
    stylesXml,
    theme,
    pageProps,
    existingStyleIds: ids,
    existingStyleNames: names,
    styleIdByName: idByName,
  };
}

/** Color (hex without #) of the reference's Heading1 style, when it defines a literal one. */
export function readReferenceHeading1Color(
  stylesXml: string,
  styleId: string | undefined,
): string | undefined {
  if (!styleId) return undefined;
  for (const match of stylesXml.matchAll(/<w:style\b([^>]*)>([\s\S]*?)<\/w:style>/g)) {
    if (parseXmlAttr(match[1] ?? '', 'w:styleId') !== styleId) continue;
    const colorTag = (match[2] ?? '').match(/<w:color\b[^>]*\/?>/);
    const val = colorTag ? parseXmlAttr(colorTag[0], 'w:val') : undefined;
    return val && /^[0-9a-fA-F]{6}$/.test(val) ? val.toUpperCase() : undefined;
  }
  return undefined;
}

/** Resolves the table header fill: explicit setting, else reference Heading1 color, else primary color. */
export function resolveTableHeaderHex(
  config: HandoverConfig,
  reference: { stylesXml: string; heading1Color?: string } | undefined,
): string {
  if (config.brand.tableHeaderColor) return normalizeHex(config.brand.tableHeaderColor);
  if (reference?.heading1Color) return reference.heading1Color;
  return normalizeHex(config.brand.primaryColor);
}

/** White text on dark fills, dark text on light ones. */
function contrastTextHex(fillHex: string): string {
  const r = parseInt(fillHex.slice(0, 2), 16);
  const g = parseInt(fillHex.slice(2, 4), 16);
  const b = parseInt(fillHex.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.6 ? DARK_HEX : WHITE_HEX;
}

function computeFigureSizeCm(
  w: number,
  h: number,
  usableWidthCm: number = USABLE_WIDTH_CM,
): { widthCm: number; heightCm: number } {
  const maxFigureWidthCm =
    usableWidthCm === USABLE_WIDTH_CM
      ? MAX_FIGURE_WIDTH_CM
      : Math.max(1, Math.min(usableWidthCm - 0.5, usableWidthCm));
  let widthCm = Math.min(usableWidthCm, w < 1280 ? (maxFigureWidthCm * w) / 1280 : maxFigureWidthCm);
  let heightCm = (widthCm * h) / w;
  // Portrait captures (phones) would otherwise fill a whole page.
  const maxHeightCm = h > w ? MAX_PORTRAIT_HEIGHT_CM : MAX_FIGURE_HEIGHT_CM;
  if (heightCm > maxHeightCm) {
    widthCm = (widthCm * maxHeightCm) / heightCm;
    heightCm = maxHeightCm;
  }
  return { widthCm, heightCm };
}

/** A flow image fills the text width; its height is limited so that heading and caption share its page. */
function computeFlowSizeCm(w: number, h: number, usableWidthCm: number): { widthCm: number; heightCm: number } {
  let widthCm = usableWidthCm - 0.5;
  let heightCm = (widthCm * h) / w;
  const maxHeightCm = usableWidthCm > 20 ? 13.4 : 21;
  if (heightCm > maxHeightCm) {
    widthCm = (widthCm * maxHeightCm) / heightCm;
    heightCm = maxHeightCm;
  }
  return { widthCm, heightCm };
}

function computeRowSlotSizeCm(
  w: number,
  h: number,
  count: number,
  usableWidthCm: number = USABLE_WIDTH_CM,
): { widthCm: number; heightCm: number } {
  const slotMaxWidth = (usableWidthCm - COMPOSITE_GAP_CM * (count - 1)) / count;
  let widthCm = slotMaxWidth;
  let heightCm = (widthCm * h) / w;
  const maxHeightCm = h > w ? MAX_PORTRAIT_HEIGHT_CM : MAX_COMPOSITE_HEIGHT_CM;
  if (heightCm > maxHeightCm) {
    widthCm = (widthCm * maxHeightCm) / heightCm;
    heightCm = maxHeightCm;
  }
  return { widthCm, heightCm };
}

function computeCompositeSlotSizeCm(
  w: number,
  h: number,
  count: number,
  usableWidthCm: number = USABLE_WIDTH_CM,
): { widthCm: number; heightCm: number } {
  const slotMaxWidth = (usableWidthCm - COMPOSITE_GAP_CM * (count - 1)) / count;
  let widthCm = slotMaxWidth;
  let heightCm = (widthCm * h) / w;
  if (heightCm > MAX_COMPOSITE_HEIGHT_CM) {
    widthCm = (widthCm * MAX_COMPOSITE_HEIGHT_CM) / heightCm;
    heightCm = MAX_COMPOSITE_HEIGHT_CM;
  }
  if (widthCm > slotMaxWidth) {
    heightCm = (heightCm * slotMaxWidth) / widthCm;
    widthCm = slotMaxWidth;
  }
  return { widthCm, heightCm };
}

const COVER_LONG_TITLE = 34;

/** Cover of the kit when there is no corporate template: left aligned, title over a rule, control data at the foot. */
function buildOwnCover(manual: ParsedManual, config: HandoverConfig, configDir: string, primaryHex: string, landscape = false): FileChild[] {
  // A landscape page is shorter: less air, so that the cover stays on one page.
  const [titleGapCm, metaGapCm] = landscape ? [2.5, 1.5] : [6, 5];
  const children: FileChild[] = [];
  const logoPath = config.brand.logo ? path.resolve(configDir, config.brand.logo) : undefined;
  let logoHeightCm = 0;
  if (logoPath && fs.existsSync(logoPath)) {
    const logoRun = createImageRun(logoPath, (w, h) => {
      const scale = Math.min(COVER_LOGO_WIDTH_CM / w, COVER_LOGO_MAX_HEIGHT_CM / h);
      logoHeightCm = h * scale;
      return { widthCm: w * scale, heightCm: logoHeightCm };
    });
    children.push(new Paragraph({ spacing: { after: ptToTwips(8) }, children: [logoRun] }));
  }
  children.push(
    new Paragraph({
      spacing: { after: 0 },
      children: [new TextRun({ text: config.organization, bold: true, size: ptToHalfPt(12), color: DARK_HEX })],
    }),
    new Paragraph({
      spacing: { before: cmToTwips(Math.max(titleGapCm / 2, titleGapCm - logoHeightCm)), after: ptToTwips(6), line: 240, lineRule: LineRuleType.AUTO },
      children: [
        new TextRun({
          text: manual.cover.title,
          bold: true,
          size: ptToHalfPt(manual.cover.title.length > COVER_LONG_TITLE ? 28 : 36),
          color: primaryHex,
        }),
      ],
    }),
    new Paragraph({
      spacing: { after: cmToTwips(metaGapCm) },
      border: { bottom: { style: BorderStyle.SINGLE, size: 24, color: primaryHex, space: 14 } },
      children: [new TextRun({ text: manual.cover.subtitle ?? '', size: ptToHalfPt(18), color: DARK_HEX })],
    }),
  );

  if (manual.cover.metadata.length > 0) {
    const colWidths = [cmToTwips(5), cmToTwips(USABLE_WIDTH_CM - 5)];
    const none = { style: BorderStyle.NONE, size: 0, color: 'auto' };
    const line = { style: BorderStyle.SINGLE, size: 4, color: TABLE_BORDER_HEX };
    children.push(
      new Table({
        layout: TableLayoutType.FIXED,
        columnWidths: colWidths,
        width: { size: colWidths[0] + colWidths[1], type: WidthType.DXA },
        borders: { top: line, bottom: line, left: none, right: none, insideHorizontal: line, insideVertical: none },
        rows: manual.cover.metadata.map(
          (entry) =>
            new TableRow({
              cantSplit: true,
              children: [
                [new TextRun({ text: entry.key, size: ptToHalfPt(10), color: GRAY_HEX })],
                renderInlines(entry.inlines, { sizePt: 10, linkColor: primaryHex }),
              ].map(
                (runs, i) =>
                  new TableCell({
                    width: { size: colWidths[i], type: WidthType.DXA },
                    margins: { top: 70, bottom: 70, left: i === 0 ? 0 : 100, right: 100 },
                    children: [new Paragraph({ spacing: { after: 0 }, children: runs })],
                  }),
              ),
            }),
        ),
      }),
    );
  }
  return children;
}

function buildCoverChildren(
  manual: ParsedManual,
  config: HandoverConfig,
  configDir: string,
  primaryHex: string,
  reference?: LoadedReferenceDoc,
  landscape = false,
): FileChild[] {
  if (!reference) return buildOwnCover(manual, config, configDir, primaryHex, landscape);
  const children: FileChild[] = [];

  for (let k = 0; k < 3; k++) {
    children.push(new Paragraph({}));
  }

  if (config.brand.logo) {
    const logoPath = path.resolve(configDir, config.brand.logo);
    if (fs.existsSync(logoPath)) {
      const logoRun = createImageRun(logoPath, (w, h) => ({
        widthCm: COVER_LOGO_WIDTH_CM,
        heightCm: (COVER_LOGO_WIDTH_CM * h) / w,
      }));
      children.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [logoRun],
        }),
      );
    }
  }

  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [
        new TextRun({
          text: config.organization,
          bold: true,
          size: ptToHalfPt(12),
        }),
      ],
    }),
  );

  for (let k = 0; k < 2; k++) {
    children.push(new Paragraph({}));
  }

  const coverTitleStyleId = reference
    ? resolveReferenceStyleId(reference, 'Title', 'Title')
    : undefined;
  children.push(
    reference
      ? new Paragraph({
          ...(coverTitleStyleId
            ? { style: coverTitleStyleId }
            : { alignment: AlignmentType.CENTER }),
          children: [
            new TextRun({
              text: manual.cover.title,
              ...(coverTitleStyleId ? {} : { bold: true, size: ptToHalfPt(26) }),
            }),
          ],
        })
      : new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [
            new TextRun({
              text: manual.cover.title,
              bold: true,
              size: ptToHalfPt(26),
              color: primaryHex,
            }),
          ],
        }),
  );

  if (manual.cover.subtitle) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [
          new TextRun({
            text: manual.cover.subtitle,
            size: ptToHalfPt(14),
          }),
        ],
      }),
    );
  }

  for (let k = 0; k < 4; k++) {
    children.push(new Paragraph({}));
  }

  if (manual.cover.metadata.length > 0) {
    const colWidths = [cmToTwips(4.5), cmToTwips(9.0)];
    const rows = manual.cover.metadata.map(
      (entry) =>
        new TableRow({
          cantSplit: true,
          children: [
            new TableCell({
              width: { size: colWidths[0], type: WidthType.DXA },
              children: [
                new Paragraph({
                  children: [
                    new TextRun({
                      text: entry.key,
                      bold: true,
                      size: ptToHalfPt(10),
                    }),
                  ],
                }),
              ],
            }),
            new TableCell({
              width: { size: colWidths[1], type: WidthType.DXA },
              children: [
                new Paragraph({
                  children: renderInlines(entry.inlines, { sizePt: 10, linkColor: primaryHex }),
                }),
              ],
            }),
          ],
        }),
    );

    children.push(
      new Table({
        alignment: AlignmentType.CENTER,
        layout: TableLayoutType.FIXED,
        columnWidths: colWidths,
        width: { size: colWidths[0] + colWidths[1], type: WidthType.DXA },
        borders: TableBorders.NONE,
        rows,
      }),
    );
  }

  return children;
}

function cellPlainText(cell: TableCellNode | undefined): string {
  if (!cell) return '';
  return cell.inlines.map((n) => n.text).join('');
}

/** Rough rendered height of a table (header + body), from cell text length and column widths. */
export function estimateTableHeightCm(
  headers: TableCellNode[],
  rows: TableCellNode[][],
  colWidthsTwips: number[],
): number {
  const rowHeight = (cells: (TableCellNode | undefined)[]): number => {
    let maxLines = 1;
    colWidthsTwips.forEach((twips, colIdx) => {
      const charsPerLine = Math.max(
        1,
        Math.floor(((twips / 567) - TABLE_CELL_SIDE_PADDING_CM) / MIN_COL_CHAR_WIDTH_CM),
      );
      const lines = cellPlainText(cells[colIdx])
        .split('\n')
        .reduce((acc, line) => acc + Math.max(1, Math.ceil(line.length / charsPerLine)), 0);
      if (lines > maxLines) maxLines = lines;
    });
    return maxLines * TABLE_LINE_HEIGHT_CM + TABLE_ROW_PADDING_CM;
  };
  return rowHeight(headers) + rows.reduce((acc, row) => acc + rowHeight(row), 0);
}

/** Pieces Word cannot split across lines: it breaks at spaces, after hyphens between letters and where we allow it. */
function unbreakableWords(text: string): string[] {
  return allowIdentifierBreaks(text).replace(/([a-záéíóúñ]{3}-)(?=[a-záéíóúñ])/g, '$1 ').split(/[\s\u200B]+/);
}

const BALANCE_STEP_CM = 0.25;
const BALANCE_MAX_MOVES = 60;
const BALANCE_SAMPLE_ROWS = 80;

/**
 * Moves width between columns while that makes the table shorter: a prose column squeezed by long identifiers
 * would otherwise stretch every row. No column goes below its longest word that can fit on one line.
 */
function balanceWidths(headers: TableCellNode[], rows: TableCellNode[][], initial: number[]): number[] {
  if (initial.length < 2 || rows.length === 0) return initial;
  const sample = [headers, ...rows.slice(0, BALANCE_SAMPLE_ROWS)];
  const lengths = sample.map((row) => initial.map((_, i) => cellPlainText(row[i]).split('\n').map((l) => l.length)));
  const floors = initial.map((width, i) => {
    let longest = 1;
    for (const row of sample) {
      for (const word of unbreakableWords(cellPlainText(row[i]))) {
        if (word.length > longest && word.length * MIN_COL_CHAR_WIDTH_CM + MIN_COL_PADDING_CM <= MIN_COL_MAX_CM) longest = word.length;
      }
    }
    return Math.min(width, longest * MIN_COL_CHAR_WIDTH_CM + MIN_COL_PADDING_CM);
  });
  const linesOf = (i: number, width: number): number[] => {
    const perLine = Math.max(1, Math.floor((width - TABLE_CELL_SIDE_PADDING_CM) / MIN_COL_CHAR_WIDTH_CM));
    return lengths.map((row) => row[i].reduce((acc, l) => acc + Math.max(1, Math.ceil(l / perLine)), 0));
  };
  const widths = [...initial];
  const lines = widths.map((w, i) => linesOf(i, w));
  const total = (cols: number[][]): number => lengths.reduce((acc, _, r) => acc + Math.max(...cols.map((c) => c[r])), 0);
  let current = total(lines);
  for (let move = 0; move < BALANCE_MAX_MOVES; move++) {
    let best: { from: number; to: number; amount: number; height: number } | null = null;
    for (let from = 0; from < widths.length; from++) {
      // A single step may not save a line yet, so larger moves are tried too.
      for (const amount of [BALANCE_STEP_CM, BALANCE_STEP_CM * 3]) {
        if (widths[from] - amount < floors[from]) continue;
        const thinner = linesOf(from, widths[from] - amount);
        for (let to = 0; to < widths.length; to++) {
          if (to === from) continue;
          const wider = linesOf(to, widths[to] + amount);
          const height = total(lines.map((c, i) => (i === from ? thinner : i === to ? wider : c)));
          if (height < current && (!best || height < best.height)) best = { from, to, amount, height };
        }
      }
    }
    if (!best) break;
    widths[best.from] -= best.amount;
    widths[best.to] += best.amount;
    lines[best.from] = linesOf(best.from, widths[best.from]);
    lines[best.to] = linesOf(best.to, widths[best.to]);
    current = best.height;
  }
  return widths;
}

export function computeTableColumnWidthsTwips(
  headers: TableCellNode[],
  rows: TableCellNode[][],
  usableWidthCm: number = USABLE_WIDTH_CM,
): number[] {
  const largo = headers.map((header, colIdx) => {
    const maxLen = Math.max(
      ...cellPlainText(header).split('\n').map((l) => l.length),
      ...rows.flatMap((r) => cellPlainText(r[colIdx]).split('\n').map((l) => l.length)),
    );
    return Math.min(60, Math.max(8, maxLen));
  });

  // Minimum column width prevents breaking header words and short tokens (dates, codes, versions) mid-word
  const mini = headers.map((header, colIdx) => {
    const texts = [cellPlainText(header), ...rows.map((r) => cellPlainText(r[colIdx]))];
    const maxWordLen = texts.reduce((acc, text) => {
      for (const word of unbreakableWords(text)) {
        if (word.length > acc) acc = word.length;
      }
      return acc;
    }, 1);
    // Cap: a token longer than ~21 characters (a long identifier) wraps anyway; it must not starve the other columns.
    return Math.min(MIN_COL_MAX_CM, maxWordLen * MIN_COL_CHAR_WIDTH_CM + MIN_COL_PADDING_CM);
  });

  const totalLen = largo.reduce((acc, v) => acc + v, 0) || 1;
  let widthsCm = largo.map((l, idx) => Math.max(mini[idx], (usableWidthCm * l) / totalLen));

  const sumCm = widthsCm.reduce((acc, v) => acc + v, 0);
  const excess = sumCm - usableWidthCm;
  if (excess > 0) {
    const slack = widthsCm.map((w, idx) => Math.max(0, w - mini[idx]));
    const totalSlack = slack.reduce((acc, v) => acc + v, 0);
    if (totalSlack >= excess && totalSlack > 0) {
      widthsCm = widthsCm.map((w, idx) => w - (excess * slack[idx]) / totalSlack);
    } else {
      // The minimum widths do not fit: lower only the widest ones to a common ceiling. The short columns
      // (roles, dates, "Sí") keep theirs, so no ordinary word is split.
      let ceiling = usableWidthCm;
      let left = usableWidthCm;
      const ascending = [...mini].sort((a, b) => a - b);
      for (const [i, m] of ascending.entries()) {
        const share = left / (ascending.length - i);
        if (m > share) {
          ceiling = share;
          break;
        }
        left -= m;
      }
      widthsCm = mini.map((m) => Math.min(m, ceiling));
    }
  }

  return balanceWidths(headers, rows, widthsCm).map(cmToTwips);
}

const TABLE_SPACERS = new WeakSet<object>();

/** Small gap after a table. It is dropped before a page break: alone on the next page it would leave a blank one. */
function tableSpacer(): Paragraph {
  const spacer = new Paragraph({ spacing: { before: 0, after: 0, line: ptToTwips(10), lineRule: LineRuleType.EXACT } });
  TABLE_SPACERS.add(spacer);
  return spacer;
}

function buildTableBlock(
  node: Extract<BlockNode, { type: 'table' }>,
  primaryHex: string,
  tableLabel: string,
  usableWidthCm: number = USABLE_WIDTH_CM,
  captionStyleId: string = CAPTION_STYLE_ID,
  headerFillHex: string = primaryHex,
): FileChild[] {
  const out: FileChild[] = [];
  const headerTextHex = contrastTextHex(headerFillHex);

  if (node.caption && node.captionInlines) {
    out.push(
      new Paragraph({
        style: captionStyleId,
        keepNext: true,
        children: [
          new TextRun({ text: `${tableLabel} ` }),
          new SequentialIdentifier(tableLabel),
          new TextRun({ text: '. ' }),
          ...renderInlines(node.captionInlines, { linkColor: primaryHex }),
        ],
      }),
    );
  }

  const colCount = node.headers.length;
  const colWidthsTwips = computeTableColumnWidthsTwips(node.headers, node.rows, usableWidthCm);
  const totalWidthTwips = colWidthsTwips.reduce((acc, v) => acc + v, 0);

  // Keep the whole table together only when it has <= 6 body rows and its estimated height fits comfortably
  // on a page; longer or taller tables may break between rows (header row repeats, caption stays with it).
  const keepWholeTable =
    node.rows.length <= MAX_KEEP_TOGETHER_BODY_ROWS &&
    estimateTableHeightCm(node.headers, node.rows, colWidthsTwips) <= MAX_KEEP_TOGETHER_HEIGHT_CM;

  const headerRow = new TableRow({
    tableHeader: true,
    cantSplit: true,
    children: node.headers.map(
      (cell, colIdx) =>
        new TableCell({
          width: { size: colWidthsTwips[colIdx], type: WidthType.DXA },
          shading: {
            type: ShadingType.CLEAR,
            color: 'auto',
            fill: headerFillHex,
          },
          margins: {
            top: 60,
            bottom: 60,
            left: 100,
            right: 100,
          },
          children: [
            new Paragraph({
              keepNext: true,
              spacing: { after: ptToTwips(1) },
              children: renderInlines(breakableInlines(cell.inlines), {
                sizePt: 9.5,
                color: headerTextHex,
                bold: true,
                linkColor: headerTextHex,
              }),
            }),
          ],
        }),
    ),
  });

  const bodyRows = node.rows.map((row, rowIdx) => {
    const keepNext = keepWholeTable && rowIdx < node.rows.length - 1;
    return new TableRow({
      cantSplit: true,
      height:
        node.rowHeightCm !== undefined
          ? { value: cmToTwips(node.rowHeightCm), rule: HeightRule.ATLEAST }
          : undefined,
      children: Array.from({ length: colCount }, (_, colIdx) => {
        const cell = row[colIdx];
        return new TableCell({
          width: { size: colWidthsTwips[colIdx], type: WidthType.DXA },
          margins: {
            top: 60,
            bottom: 60,
            left: 100,
            right: 100,
          },
          children:
            cell &&
            cell.inlines.length === 1 &&
            cell.inlines[0].type === 'text' &&
            cell.inlines[0].text.includes('\n')
              ? cell.inlines[0].text.split('\n').map(
                  (line, lineIdx, arr) =>
                    new Paragraph({
                      keepNext: keepNext || undefined,
                      spacing: { after: lineIdx === arr.length - 1 ? ptToTwips(1) : 0 },
                      children: line
                        ? createTextRunsWithSymbolFont({
                            text: allowIdentifierBreaks(line),
                            size: ptToHalfPt(lineIdx === 0 ? 9.5 : 8),
                            color: lineIdx === 0 ? undefined : '666666',
                          })
                        : [],
                    }),
                )
              : [
                  new Paragraph({
                    keepNext: keepNext || undefined,
                    spacing: { after: ptToTwips(1) },
                    children: cell
                      ? renderInlines(cell.noBreak ? cell.inlines : breakableInlines(cell.inlines), { sizePt: 9.5, linkColor: primaryHex })
                      : [],
                  }),
                ],
        });
      }),
    });
  });

  const gridBorder = {
    style: BorderStyle.SINGLE,
    size: 4,
    color: TABLE_BORDER_HEX,
  };

  out.push(
    new Table({
      alignment: AlignmentType.CENTER,
      layout: TableLayoutType.FIXED,
      columnWidths: colWidthsTwips,
      width: { size: totalWidthTwips, type: WidthType.DXA },
      borders: {
        top: gridBorder,
        bottom: gridBorder,
        left: gridBorder,
        right: gridBorder,
        insideHorizontal: gridBorder,
        insideVertical: gridBorder,
      },
      rows: [headerRow, ...bodyRows],
    }),
  );

  out.push(tableSpacer());
  return out;
}

function buildCalloutBlock(
  node: Extract<BlockNode, { type: 'callout' }>,
  label: string,
  primaryHex: string,
  usableWidthCm: number = USABLE_WIDTH_CM,
): FileChild[] {
  const { fill, border } = CALLOUT_COLORS[node.kind];
  const widthTwips = cmToTwips(usableWidthCm);
  const borderSpec = {
    style: BorderStyle.SINGLE,
    size: 6,
    color: border,
  };

  const calloutTable = new Table({
    alignment: AlignmentType.CENTER,
    layout: TableLayoutType.FIXED,
    columnWidths: [widthTwips],
    width: { size: widthTwips, type: WidthType.DXA },
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          new TableCell({
            width: { size: widthTwips, type: WidthType.DXA },
            shading: {
              type: ShadingType.CLEAR,
              color: 'auto',
              fill,
            },
            borders: {
              top: borderSpec,
              bottom: borderSpec,
              left: borderSpec,
              right: borderSpec,
            },
            margins: {
              top: 100,
              bottom: 100,
              left: 140,
              right: 140,
            },
            children: [
              new Paragraph({
                spacing: { after: ptToTwips(2) },
                children: [
                  new TextRun({ text: `${label}: `, bold: true }),
                  ...renderInlines(node.inlines, { linkColor: primaryHex }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  return [calloutTable, tableSpacer()];
}

function buildCodeBlock(node: Extract<BlockNode, { type: 'code_block' }>): FileChild[] {
  const lines = node.lines.length > 0 ? node.lines : [''];
  const out: FileChild[] = lines.map(
    (line, idx) =>
      new Paragraph({
        indent: {
          left: cmToTwips(0.2),
          right: cmToTwips(0.2),
        },
        spacing: {
          before: 0,
          after: 0,
          line: 240,
          lineRule: LineRuleType.AUTO,
        },
        keepLines: true,
        keepNext: idx < lines.length - 1 ? true : undefined,
        shading: {
          type: ShadingType.CLEAR,
          color: 'auto',
          fill: CODE_BLOCK_FILL_HEX,
        },
        children: [
          new TextRun({
            text: line || ' ',
            font: {
              ascii: 'Consolas',
              hAnsi: 'Consolas',
              cs: 'Consolas',
              eastAsia: 'Consolas',
            },
            size: ptToHalfPt(8.5),
          }),
        ],
      }),
  );

  out.push(
    new Paragraph({
      spacing: { after: ptToTwips(2), line: ptToTwips(8), lineRule: LineRuleType.EXACT },
    }),
  );
  return out;
}

function extractDocumentVersion(manual: ParsedManual): string | undefined {
  for (const entry of manual.cover.metadata) {
    if (/versi[oó]n/i.test(entry.key)) {
      return entry.value;
    }
  }
  return undefined;
}

export async function renderDocx(options: RenderDocxOptions): Promise<Buffer> {
  const missing = findMissingImages(options);
  if (missing.length > 0) {
    throw new MissingImagesError(missing);
  }

  const { manual, config, manualDir, configDir, chapterPageBreak = true } = options;
  const strings = getStrings(config.locale);
  const primaryHex = normalizeHex(config.brand.primaryColor);
  const font = config.brand.font;
  const reference = config.brand.referenceDoc
    ? loadReferenceDoc(config.brand.referenceDoc, configDir, config.locale)
    : undefined;

  const basePage = reference ? reference.pageProps : defaultPageProps();
  const resolvedPage = options.landscape ? toLandscape(basePage) : basePage;
  const variant = options.landscape ? ('wide' as const) : ('portrait' as const);
  const pageProps = {
    size: resolvedPage.size,
    margin: resolvedPage.margin,
  };
  const usableWidthCm = resolvedPage.usableWidthCm;
  const captionStyleId = reference
    ? (resolveReferenceStyleId(reference, CAPTION_STYLE_ID, strings.captionStyleName) ?? CAPTION_STYLE_ID)
    : CAPTION_STYLE_ID;
  const tocHeadingStyleId = reference
    ? resolveReferenceStyleId(reference, 'TOCHeading', 'TOC Heading')
    : undefined;

  const heading1Id = reference ? resolveReferenceStyleId(reference, 'Heading1', 'heading 1') : undefined;
  const tableHeaderHex = resolveTableHeaderHex(
    config,
    reference
      ? { stylesXml: reference.stylesXml, heading1Color: readReferenceHeading1Color(reference.stylesXml, heading1Id) }
      : undefined,
  );

  const coverChildren = buildCoverChildren(manual, config, configDir, primaryHex, reference, options.landscape);
  const bodyChildren: FileChild[] = [];

  // A long front matter is set tighter, so that its last line or two do not take a page of their own.
  const frontMatterEntries = manual.blocks.filter(
    (b) => (b.type === 'heading' && b.level <= 3) || b.type === 'figure' || b.type === 'table',
  ).length;
  const tocGap = frontMatterEntries > 40 ? 0 : ptToTwips(2);
  const tocLine = frontMatterEntries > 40 ? 226 : 240;

  // The body always starts on a new page after the front matter (TOC and lists of figures/tables),
  // even for documents whose chapters do not break pages.
  let afterFrontMatter = false;
  const frontMatterTitle = (text: string, gapBefore: boolean): Paragraph =>
    new Paragraph({
      ...(tocHeadingStyleId
        ? { style: tocHeadingStyleId }
        : { spacing: { before: gapBefore ? ptToTwips(16) : 0, after: ptToTwips(5) } }),
      keepNext: true,
      children: [
        new TextRun({
          text,
          ...(tocHeadingStyleId ? {} : { bold: true, size: ptToHalfPt(16) }),
          ...(reference ? {} : { color: primaryHex }),
        }),
      ],
    });
  for (const [blockIdx, block] of manual.blocks.entries()) {
    switch (block.type) {
      case 'toc': {
        afterFrontMatter = true;
        bodyChildren.push(frontMatterTitle(strings.tocTitle, false));
        bodyChildren.push(
          new TableOfContents(strings.tocTitle, {
            hyperlink: true,
            headingStyleRange: '1-2',
            useAppliedParagraphOutlineLevel: true,
            hideTabAndPageNumbersInWebView: true,
          }),
        );
        break;
      }

      case 'list_of_figures': {
        afterFrontMatter = true;
        bodyChildren.push(
          new TableOfContents(strings.figuresTitle, {
            hyperlink: true,
            captionLabelIncludingNumbers: strings.figureLabel,
            hideTabAndPageNumbersInWebView: true,
          }),
        );
        break;
      }

      case 'list_of_tables': {
        afterFrontMatter = true;
        bodyChildren.push(
          new TableOfContents(strings.tablesTitle, {
            hyperlink: true,
            captionLabelIncludingNumbers: strings.tableLabel,
            hideTabAndPageNumbersInWebView: true,
          }),
        );
        break;
      }

      case 'heading': {
        const headingLevel =
          block.level === 2
            ? HeadingLevel.HEADING_1
            : block.level === 3
              ? HeadingLevel.HEADING_2
              : HeadingLevel.HEADING_3;
        const headingRuns = createTextRunsWithSymbolFont({ text: block.text });
        const children = block.anchor
          ? [new Bookmark({ id: toBookmarkName(block.anchor), children: headingRuns })]
          : headingRuns;
        // The title of a list of figures or tables belongs to the front matter: it follows the contents
        // on the same page and is not one more chapter of them.
        const following = manual.blocks[blockIdx + 1]?.type;
        if (block.level === 2 && (following === 'list_of_figures' || following === 'list_of_tables')) {
          bodyChildren.push(frontMatterTitle(block.text, bodyChildren.length > 0));
          break;
        }
        const needsChapterBreak =
          block.level === 2 && bodyChildren.length > 0 && (chapterPageBreak || afterFrontMatter);
        if (block.level === 2) afterFrontMatter = false;
        if (needsChapterBreak && TABLE_SPACERS.has(bodyChildren[bodyChildren.length - 1])) bodyChildren.pop();
        const paraOpts: IParagraphOptions = {
          heading: headingLevel,
          // Explicit outline level: Word infers it from its built-in heading styles, LibreOffice
          // does not, and without it LibreOffice rebuilds the table of contents empty.
          outlineLevel: block.level - 2,
          keepNext: true,
          // pageBreakBefore on the heading itself (not an empty break paragraph): a break paragraph after a
          // page that ends exactly full would produce a blank page.
          pageBreakBefore: needsChapterBreak,
          children,
        };
        bodyChildren.push(new Paragraph(paraOpts));
        break;
      }

      case 'paragraph': {
        bodyChildren.push(
          new Paragraph({
            alignment: AlignmentType.JUSTIFIED,
            children: renderInlines(block.inlines, { linkColor: primaryHex }),
          }),
        );
        break;
      }

      case 'list_item': {
        const leftCm = 0.9 + 0.8 * block.level;
        const first = block.inlines[0];
        const box = !block.ordered && first?.type === 'text' ? /^([\u2610-\u2612])\s+/.exec(first.text) : null;
        const inlines = box ? [{ ...first, text: first.text.slice(box[0].length) } as InlineNode, ...block.inlines.slice(1)] : block.inlines;
        const leadText = box
          ? box[1]
          : block.ordered
          ? `${block.number ?? 1}.`
          : block.level === 0
            ? '•'
            : '–';
        bodyChildren.push(
          new Paragraph({
            indent: {
              left: cmToTwips(leftCm),
              hanging: cmToTwips(0.6),
            },
            tabStops: [
              {
                type: TabStopType.LEFT,
                position: cmToTwips(leftCm),
              },
            ],
            spacing: { after: ptToTwips(3) },
            children: [
              ...createTextRunsWithSymbolFont({ text: leadText }),
              new TextRun({ children: [new Tab()] }),
              ...renderInlines(inlines, { linkColor: primaryHex }),
            ],
          }),
        );
        break;
      }

      case 'code_block': {
        bodyChildren.push(...buildCodeBlock(block));
        break;
      }

      case 'figure': {
        if (block.rowId !== undefined) {
          const prev = manual.blocks[blockIdx - 1];
          if (prev?.type === 'figure' && prev.rowId === block.rowId) break; // already in the row table
          const row: Array<Extract<typeof block, { type: 'figure' }>> = [];
          for (let k = blockIdx; k < manual.blocks.length; k++) {
            const candidate = manual.blocks[k];
            if (candidate.type !== 'figure' || candidate.rowId !== block.rowId) break;
            row.push(candidate);
          }
          const colTwips = Math.floor(cmToTwips(usableWidthCm) / row.length);
          const noBorder = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
          const cells = row.map((fig) => {
            const imgRun = createImageRun(
              resolveFigureImagePath(manualDir, fig.images[0].path, variant),
              (w, h) => computeRowSlotSizeCm(w, h, row.length, usableWidthCm),
              { crop: fig.images[0].crop, altDescription: fig.caption },
            );
            return new TableCell({
              width: { size: colTwips, type: WidthType.DXA },
              borders: { top: noBorder, bottom: noBorder, left: noBorder, right: noBorder },
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  keepNext: true,
                  spacing: { after: ptToTwips(2) },
                  children: [imgRun],
                }),
                new Paragraph({
                  style: captionStyleId,
                  children: [
                    new TextRun({ text: `${strings.figureLabel} ` }),
                    new SequentialIdentifier(strings.figureLabel),
                    new TextRun({ text: '. ' }),
                    ...renderInlines(fig.inlines, { linkColor: primaryHex }),
                  ],
                }),
              ],
            });
          });
          bodyChildren.push(
            new Table({
              alignment: AlignmentType.CENTER,
              layout: TableLayoutType.FIXED,
              columnWidths: row.map(() => colTwips),
              width: { size: colTwips * row.length, type: WidthType.DXA },
              borders: TableBorders.NONE,
              rows: [new TableRow({ cantSplit: true, children: cells })],
            }),
          );
          bodyChildren.push(tableSpacer());
          break;
        }
        const count = block.images.length;
        const imageChildren: ParagraphChild[] = [];
        block.images.forEach((img, idx) => {
          if (idx > 0) {
            imageChildren.push(new TextRun({ text: '  ' }));
          }
          const imgPath = resolveFigureImagePath(manualDir, img.path, variant);
          const imgRun = createImageRun(
            imgPath,
            count > 1
              ? (w, h) => computeCompositeSlotSizeCm(w, h, count, usableWidthCm)
              : img.path.toLowerCase().endsWith('.flujo.yaml')
              ? (w, h) => computeFlowSizeCm(w, h, usableWidthCm)
              : (w, h) => computeFigureSizeCm(w, h, usableWidthCm),
            {
              crop: img.crop,
              altDescription: block.caption,
            },
          );
          imageChildren.push(imgRun);
        });
        bodyChildren.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            keepNext: true,
            spacing: { after: ptToTwips(2) },
            children: imageChildren,
          }),
        );
        bodyChildren.push(
          new Paragraph({
            style: captionStyleId,
            children: [
              new TextRun({ text: `${strings.figureLabel} ` }),
              new SequentialIdentifier(strings.figureLabel),
              new TextRun({ text: '. ' }),
              ...renderInlines(block.inlines, { linkColor: primaryHex }),
            ],
          }),
        );
        break;
      }

      case 'table': {
        bodyChildren.push(
          ...buildTableBlock(
            block,
            primaryHex,
            strings.tableLabel,
            usableWidthCm,
            captionStyleId,
            tableHeaderHex,
          ),
        );
        break;
      }

      case 'callout': {
        bodyChildren.push(...buildCalloutBlock(block, strings.callouts[block.kind], primaryHex, usableWidthCm));
        break;
      }

      case 'page_break': {
        bodyChildren.push(new Paragraph({ children: [new PageBreak()] }));
        break;
      }
    }
  }

  const version = extractDocumentVersion(manual);
  const code = manual.cover.metadata.find((e) => /^(c[oó]digo|(document )?code)\b/i.test(e.key))?.value;
  // Document control on every page: what it is above, which issue of it below.
  const controlText = [code, version ? `${strings.versionLabel} ${version}` : ''].filter(Boolean).join(', ');
  const rightTab = [{ type: TabStopType.RIGHT, position: cmToTwips(usableWidthCm) }];
  const hairline = { style: BorderStyle.SINGLE, size: 4, color: TABLE_BORDER_HEX, space: 4 };
  const small = (text: string): TextRun => new TextRun({ text, size: ptToHalfPt(8), color: GRAY_HEX });

  const builtInParagraphStyles: IParagraphStyleOptions[] = [
    {
      id: CAPTION_STYLE_ID,
      name: strings.captionStyleName,
      basedOn: 'Normal',
      next: 'Normal',
      run: {
        size: ptToHalfPt(9),
        italics: true,
        color: GRAY_HEX,
      },
      paragraph: {
        alignment: AlignmentType.CENTER,
        spacing: { after: ptToTwips(10) },
      },
    },
    {
      id: 'TOC1',
      name: 'toc 1',
      basedOn: 'Normal',
      next: 'Normal',
      uiPriority: 39,
      semiHidden: true,
      unhideWhenUsed: true,
      paragraph: {
        spacing: {
          before: 0,
          after: tocGap,
          line: tocLine,
          lineRule: LineRuleType.AUTO,
        },
      },
    },
    {
      id: 'TOC2',
      name: 'toc 2',
      basedOn: 'Normal',
      next: 'Normal',
      uiPriority: 39,
      semiHidden: true,
      unhideWhenUsed: true,
      paragraph: {
        indent: { left: ptToTwips(10.5) },
        spacing: {
          before: 0,
          after: tocGap,
          line: tocLine,
          lineRule: LineRuleType.AUTO,
        },
      },
    },
    {
      id: 'TableofFigures',
      name: 'table of figures',
      basedOn: 'Normal',
      next: 'Normal',
      uiPriority: 99,
      semiHidden: true,
      unhideWhenUsed: true,
      paragraph: {
        spacing: { before: 0, after: tocGap, line: tocLine, lineRule: LineRuleType.AUTO },
      },
    },
  ];

  const fallbackParagraphStyles = reference
    ? builtInParagraphStyles.filter(
        (style) =>
          !reference.existingStyleIds.has(style.id) &&
          !(style.name && reference.existingStyleNames.has(style.name.trim().toLowerCase())),
      )
    : builtInParagraphStyles;

  let doc: Document;
  try {
    doc = new Document({
      title: manual.cover.title,
      creator: config.author || undefined,
      features: {
        updateFields: true,
      },
      ...(reference
        ? {
            externalStyles: reference.stylesXml,
            ...(reference.theme ? { theme: reference.theme } : {}),
            ...(fallbackParagraphStyles.length > 0
              ? { styles: { paragraphStyles: fallbackParagraphStyles } }
              : {}),
          }
        : {
            styles: {
              default: {
                document: {
                  run: {
                    font: {
                      ascii: font,
                      hAnsi: font,
                      cs: font,
                      eastAsia: font,
                    },
                    size: ptToHalfPt(10.5),
                    language: { value: config.locale === 'en' ? 'en-US' : 'es-ES' },
                  },
                  paragraph: {
                    spacing: {
                      after: ptToTwips(5),
                      line: Math.round(240 * 1.1),
                      lineRule: LineRuleType.AUTO,
                    },
                  },
                },
                heading1: {
                  run: {
                    font: { ascii: font, hAnsi: font, cs: font, eastAsia: font },
                    size: ptToHalfPt(16),
                    bold: true,
                    color: primaryHex,
                  },
                  paragraph: {
                    spacing: { before: ptToTwips(14), after: ptToTwips(5) },
                    keepNext: true,
                  },
                },
                heading2: {
                  run: {
                    font: { ascii: font, hAnsi: font, cs: font, eastAsia: font },
                    size: ptToHalfPt(13),
                    bold: true,
                    color: primaryHex,
                  },
                  paragraph: {
                    spacing: { before: ptToTwips(10), after: ptToTwips(5) },
                    keepNext: true,
                  },
                },
                heading3: {
                  run: {
                    font: { ascii: font, hAnsi: font, cs: font, eastAsia: font },
                    size: ptToHalfPt(11.5),
                    bold: true,
                    color: DARK_HEX,
                  },
                  paragraph: {
                    spacing: { before: ptToTwips(10), after: ptToTwips(5) },
                    keepNext: true,
                  },
                },
              },
              paragraphStyles: fallbackParagraphStyles,
            },
          }),
      sections: [
        {
          properties: {
            page: pageProps,
          },
          children: coverChildren,
        },
        {
          properties: {
            type: SectionType.NEXT_PAGE,
            page: pageProps,
          },
          headers: {
            default: new Header({
              children: [
                new Paragraph({
                  tabStops: rightTab,
                  border: { bottom: hairline },
                  children: [small(manual.cover.subtitle ?? ''), new TextRun({ children: [new Tab()] }), small(manual.cover.title)],
                }),
              ],
            }),
          },
          footers: {
            default: new Footer({
              children: [
                new Paragraph({
                  tabStops: rightTab,
                  children: [
                    small(controlText),
                    new TextRun({ children: [new Tab()] }),
                    new TextRun({
                      children: [`${strings.pageLabel} `, PageNumber.CURRENT, ` ${strings.pageOf} `, PageNumber.TOTAL_PAGES],
                      size: ptToHalfPt(8),
                      color: GRAY_HEX,
                    }),
                  ],
                }),
              ],
            }),
          },
          children: bodyChildren,
        },
      ],
    });
  } catch (err) {
    if (reference && config.brand.referenceDoc) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new ConfigError(
        reference.resolvedPath,
        strings.manifest.referenceDocInvalid(config.brand.referenceDoc, msg),
      );
    }
    throw err;
  }

  const buffer = await Packer.toBuffer(doc);
  if (reference && config.brand.referenceHeaders !== false) {
    let parts;
    try {
      parts = await extractReferenceHeaders(reference.buffer);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new ConfigError(
        reference.resolvedPath,
        strings.manifest.referenceDocInvalid(config.brand.referenceDoc ?? '', msg),
      );
    }
    if (parts) return applyReferenceHeaders(buffer, parts);
  }
  return buffer;
}

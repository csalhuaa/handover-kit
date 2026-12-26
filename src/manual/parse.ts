import fs from 'node:fs';
import path from 'node:path';
import { diagramPngPath, isDiagramSource, type FlowVariant } from '../diagrams/paths.js';
import { parseCalloutKeyword, type CalloutKind } from '../i18n.js';

export type InlineNode =
  | { type: 'text'; text: string }
  | { type: 'bold'; text: string }
  | { type: 'italic'; text: string }
  | { type: 'code'; text: string; bold?: boolean; italic?: boolean }
  | { type: 'link'; text: string; url: string };

export interface FigureCrop {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface FigureImageRef {
  path: string;
  crop?: FigureCrop;
}

export interface CoverMetaEntry {
  key: string;
  value: string;
  inlines: InlineNode[];
  line: number;
}

export interface CoverData {
  title: string;
  subtitle: string;
  metadata: CoverMetaEntry[];
}

export interface TableCellNode {
  raw: string;
  inlines: InlineNode[];
  /** Never insert break opportunities inside identifiers of this cell (role names). */
  noBreak?: boolean;
}

export type BlockNode =
  | { type: 'toc'; line: number }
  | { type: 'list_of_figures'; line: number }
  | { type: 'list_of_tables'; line: number }
  | { type: 'heading'; level: 2 | 3 | 4; text: string; anchor?: string; /** Read-only procedure (marker `Tipo: consulta` / `Type: lookup` right after the heading). */ lookup?: boolean; line: number }
  | { type: 'paragraph'; inlines: InlineNode[]; line: number }
  | {
      type: 'list_item';
      ordered: boolean;
      number?: number;
      level: 0 | 1;
      inlines: InlineNode[];
      line: number;
    }
  | { type: 'code_block'; lines: string[]; language?: string; line: number }
  | {
      type: 'figure';
      caption: string;
      inlines: InlineNode[];
      path: string;
      images: FigureImageRef[];
      /** Figures from the same line share a row id and render side by side. */
      rowId?: number;
      /** Diagram generated in memory by a data block; its source file is written only by build/diagrams. */
      generated?: boolean;
      line: number;
    }
  | {
      type: 'table';
      caption?: string;
      captionInlines?: InlineNode[];
      captionLine?: number;
      headers: TableCellNode[];
      rows: TableCellNode[][];
      /** Flow file whose steps this table lists (`[[FLUJO]]`). */
      flow?: string;
      /** 1-based source line number for each body row (undefined for generated data-block tables). */
      rowLines?: number[];
      rowHeightCm?: number;
      line: number;
    }
  | { type: 'data_block'; name: string; args?: string; raw: string; line: number }
  | { type: 'callout'; kind: CalloutKind; inlines: InlineNode[]; line: number }
  | { type: 'page_break'; line: number };

export interface ParseProblem {
  line: number;
  /** Optional dedicated lint code (default: parse-warning). */
  code?: string;
  message: string;
}

export interface ManualCounts {
  chapters: number;
  figures: number;
  tables: number;
  callouts: number;
}

export interface ParsedManual {
  cover: CoverData;
  blocks: BlockNode[];
  problems: ParseProblem[];
  counts: ManualCounts;
  /** Advisory notices produced while expanding data blocks (reported by lint as warnings). */
  notices?: Array<{ code: string; message: string; line: number }>;
}

const META_RE = /^\*\*(.+?):\*\*\s*(.+)$/;
const LOOKUP_MARKER_RE = /^(?:Tipo:\s*consulta|Type:\s*lookup)$/i;
const HEADING_RE = /^(#{1,6})\s+(.*?)(?:\s*\{#([\w-]+)\})?$/;
const NUM_LIST_RE = /^(\s*)(\d+)\.\s+(.*)$/;
const BUL_LIST_RE = /^(\s*)[-*]\s+(.*)$/;
const IMG_RE = /^!\[(.*?)\]\((.+?)\)\s*$/;
/** Two or more images on one line (`![a](x.png) ![b](y.png)`): rendered side by side. */
const IMG_ROW_RE = /^(?:!\[[^\]]*\]\([^()]+\)\s*){2,}$/;
const IMG_ROW_ITEM_RE = /!\[([^\]]*)\]\(([^()]+)\)/g;
const CALLOUT_RE = /^>\s*\*\*([^:*]+):\*\*\s*(.*)$/;
const TABLE_CAPTION_RE = /^(?:Tabla|Table):\s*(.+)$/;
const TABLE_SEP_RE = /^\|?[\s:|-]+\|?$/;
const DATA_BLOCK_RE = /^\[\[([A-Za-zÀ-ÿ0-9_-]+)(?:\s+(.+?))?\]\]$/;
const UNICODE_WS_RE = /\s/;
const UNICODE_PUNCT_RE = /[\p{P}\p{S}]/u;

function isLeftFlanking(text: string, start: number, end: number): boolean {
  const before = start === 0 ? ' ' : text[start - 1];
  const after = end >= text.length ? ' ' : text[end];
  if (UNICODE_WS_RE.test(after)) return false;
  if (!UNICODE_PUNCT_RE.test(after)) return true;
  return UNICODE_WS_RE.test(before) || UNICODE_PUNCT_RE.test(before);
}

function isRightFlanking(text: string, start: number, end: number): boolean {
  const before = start === 0 ? ' ' : text[start - 1];
  const after = end >= text.length ? ' ' : text[end];
  if (UNICODE_WS_RE.test(before)) return false;
  if (!UNICODE_PUNCT_RE.test(before)) return true;
  return UNICODE_WS_RE.test(after) || UNICODE_PUNCT_RE.test(after);
}

function unescapeAsterisks(text: string): string {
  return text.replace(/\\\*/g, '*');
}

function findClosingAsterisks(text: string, from: number, count: 1 | 2): number {
  let j = from;
  while (j < text.length) {
    const ch = text[j];
    if (ch === '\\' && text[j + 1] === '*') {
      j += 2;
      continue;
    }
    if (ch === '`') {
      const closeTick = text.indexOf('`', j + 1);
      if (closeTick !== -1) {
        j = closeTick + 1;
        continue;
      }
    }
    if (ch === '*') {
      let runEnd = j;
      while (runEnd < text.length && text[runEnd] === '*') runEnd++;
      const runLen = runEnd - j;
      if (count === 2 && runLen >= 2 && isRightFlanking(text, j, j + 2)) {
        return j;
      }
      if (count === 1 && runLen === 1 && isRightFlanking(text, j, j + 1)) {
        return j;
      }
      j = runEnd;
      continue;
    }
    j++;
  }
  return -1;
}

function matchLink(text: string, start: number): { label: string; url: string; end: number } | null {
  if (text[start] !== '[') return null;
  let closeBracket = -1;
  for (let j = start + 1; j < text.length; j++) {
    if (text[j] === '\\' && j + 1 < text.length) {
      j++;
      continue;
    }
    if (text[j] === ']') {
      closeBracket = j;
      break;
    }
  }
  if (closeBracket === -1 || text[closeBracket + 1] !== '(') return null;

  let depth = 1;
  let closeParen = -1;
  for (let j = closeBracket + 2; j < text.length; j++) {
    const ch = text[j];
    if (ch === '(') depth++;
    else if (ch === ')') {
      depth--;
      if (depth === 0) {
        closeParen = j;
        break;
      }
    }
  }
  if (closeParen === -1) return null;

  const label = unescapeAsterisks(text.slice(start + 1, closeBracket));
  const url = text.slice(closeBracket + 2, closeParen).trim();
  if (!url) return null;

  return { label, url, end: closeParen + 1 };
}

/** `\{{` inside code renders as a literal `{{` (for example Docker's `{{.Names}}`). */
function unescapeBraces(text: string): string {
  return text.replace(/\\\{\{/g, '{{');
}

/** Splits emphasized text so `code` spans inside it stay code (bold/italic code) instead of showing literal backticks. */
function emphasisNodes(inner: string, kind: 'bold' | 'italic'): InlineNode[] {
  const out: InlineNode[] = [];
  const re = /`([^`]+)`/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(inner)) !== null) {
    if (m.index > last) out.push({ type: kind, text: unescapeAsterisks(inner.slice(last, m.index)) });
    out.push({ type: 'code', text: unescapeBraces(m[1]), ...(kind === 'bold' ? { bold: true } : { italic: true }) });
    last = m.index + m[0].length;
  }
  if (last < inner.length) out.push({ type: kind, text: unescapeAsterisks(inner.slice(last)) });
  return out.length > 0 ? out : [{ type: kind, text: unescapeAsterisks(inner) }];
}

export function parseInline(text: string): InlineNode[] {
  const nodes: InlineNode[] = [];
  let textBuf = '';

  const flushText = () => {
    if (textBuf) {
      nodes.push({ type: 'text', text: textBuf });
      textBuf = '';
    }
  };

  let i = 0;
  while (i < text.length) {
    const ch = text[i];

    // Escaped literal asterisk: \*
    if (ch === '\\' && text[i + 1] === '*') {
      textBuf += '*';
      i += 2;
      continue;
    }

    // Inline code span
    if (ch === '`') {
      const closeTick = text.indexOf('`', i + 1);
      if (closeTick !== -1) {
        flushText();
        nodes.push({ type: 'code', text: unescapeBraces(text.slice(i + 1, closeTick)) });
        i = closeTick + 1;
        continue;
      }
      textBuf += ch;
      i++;
      continue;
    }

    // Markdown link: [text](url)
    if (ch === '[') {
      const link = matchLink(text, i);
      if (link) {
        flushText();
        nodes.push({ type: 'link', text: link.label, url: link.url });
        i = link.end;
        continue;
      }
      textBuf += ch;
      i++;
      continue;
    }

    // Emphasis: **bold** or *italic* with CommonMark flanking rules
    if (ch === '*') {
      let runEnd = i;
      while (runEnd < text.length && text[runEnd] === '*') runEnd++;
      const runLen = runEnd - i;

      if (runLen >= 2 && isLeftFlanking(text, i, i + 2)) {
        const closeIdx = findClosingAsterisks(text, i + 2, 2);
        if (closeIdx !== -1 && closeIdx > i + 2) {
          flushText();
          nodes.push(...emphasisNodes(text.slice(i + 2, closeIdx), 'bold'));
          i = closeIdx + 2;
          continue;
        }
      }

      if (runLen === 1 && isLeftFlanking(text, i, i + 1)) {
        const closeIdx = findClosingAsterisks(text, i + 1, 1);
        if (closeIdx !== -1 && closeIdx > i + 1) {
          flushText();
          nodes.push(...emphasisNodes(text.slice(i + 1, closeIdx), 'italic'));
          i = closeIdx + 1;
          continue;
        }
      }

      textBuf += text.slice(i, runEnd);
      i = runEnd;
      continue;
    }

    textBuf += ch;
    i++;
  }

  flushText();
  return nodes;
}

function parseFigureImages(
  rawSpec: string,
  lineNum: number,
  problems: ParseProblem[],
): FigureImageRef[] {
  const parts = rawSpec
    .split('|')
    .map((p) => p.trim())
    .filter(Boolean);

  return parts.map((part) => {
    const atIdx = part.indexOf('@');
    if (atIdx === -1) {
      return { path: part };
    }

    const imgPath = part.slice(0, atIdx).trim();
    const cropSpec = part.slice(atIdx + 1).trim();
    const coords = cropSpec.split(',').map((s) => Number(s.trim()));

    if (
      coords.length !== 4 ||
      coords.some((n) => !Number.isFinite(n)) ||
      coords[0] < 0 ||
      coords[1] < 0 ||
      coords[2] > 100 ||
      coords[3] > 100 ||
      coords[0] >= coords[2] ||
      coords[1] >= coords[3]
    ) {
      problems.push({
        line: lineNum,
        message: `Invalid crop specification "${cropSpec}" for image "${imgPath}". Expected "@x1,y1,x2,y2" percentages with 0 <= x1 < x2 <= 100 and 0 <= y1 < y2 <= 100.`,
      });
      return { path: imgPath };
    }

    return {
      path: imgPath,
      crop: {
        x1: coords[0],
        y1: coords[1],
        x2: coords[2],
        y2: coords[3],
      },
    };
  });
}

/** Resolves the file embedded for a figure; diagram sources (.mmd/.drawio) resolve to their rendered PNG. */
export function resolveFigureImagePath(manualDir: string, imagePath: string, variant: FlowVariant = 'portrait'): string {
  const source = resolveFigureSourcePath(manualDir, imagePath);
  return isDiagramSource(source) ? diagramPngPath(source, variant) : source;
}

/** Resolves the file written in the Markdown (the diagram source itself, not its PNG). */
export function resolveFigureSourcePath(manualDir: string, imagePath: string): string {
  const direct = path.resolve(manualDir, imagePath);
  if (fs.existsSync(direct)) {
    return direct;
  }
  const hasDirPart = imagePath.includes('/') || imagePath.includes('\\');
  if (!hasDirPart && !path.isAbsolute(imagePath)) {
    const inAssets = path.resolve(manualDir, 'assets', imagePath);
    if (fs.existsSync(inAssets)) {
      return inAssets;
    }
  }
  return direct;
}

function collectInternalLinks(
  inlines: InlineNode[],
  line: number,
  target: Array<{ id: string; line: number }>,
): void {
  for (const node of inlines) {
    if (node.type === 'link' && node.url.startsWith('#')) {
      target.push({ id: node.url.slice(1), line });
    }
  }
}

function splitTableRow(row: string): string[] {
  let trimmed = row.trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);
  return trimmed.split('|').map((cell) => cell.trim().replace(/¦/g, '|'));
}

function isBodyStart(trimmed: string): boolean {
  return (
    trimmed.startsWith('## ') ||
    /^(`{3,}|~{3,})/.test(trimmed) ||
    trimmed === '[[TOC]]' ||
    trimmed === '[[FIGURAS]]' ||
    trimmed === '[[FIGURES]]' ||
    trimmed === '[[TABLAS]]' ||
    trimmed === '[[TABLES]]' ||
    DATA_BLOCK_RE.test(trimmed)
  );
}

export function parseManual(markdown: string): ParsedManual {
  const lines = markdown.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const problems: ParseProblem[] = [];
  const blocks: BlockNode[] = [];

  // ---------- Cover ----------
  const cover: CoverData = {
    title: '',
    subtitle: '',
    metadata: [],
  };
  const anchorLines = new Map<string, number>();
  const internalLinks: Array<{ id: string; line: number }> = [];

  let i = 0;
  while (i < lines.length && !isBodyStart(lines[i].trim())) {
    const lineNum = i + 1;
    const trimmed = lines[i].trim();
    if (trimmed.startsWith('# ')) {
      const value = trimmed.slice(2).trim();
      if (!cover.title) {
        cover.title = value;
      } else if (!cover.subtitle) {
        cover.subtitle = value;
      } else {
        problems.push({
          line: lineNum,
          message: 'Unexpected extra "# " heading in cover (only title and subtitle are supported).',
        });
      }
    } else {
      const metaMatch = META_RE.exec(trimmed);
      if (metaMatch) {
        const key = metaMatch[1].trim();
        const value = metaMatch[2].trim();
        const inlines = parseInline(value);
        collectInternalLinks(inlines, lineNum, internalLinks);
        cover.metadata.push({
          key,
          value,
          inlines,
          line: lineNum,
        });
      }
    }
    i++;
  }

  // ---------- Body ----------
  let paraBuf: string[] = [];
  let paraStartLine = 0;
  let pendingTableCaption: { text: string; line: number } | null = null;

  const flushPara = () => {
    if (paraBuf.length > 0) {
      const joined = paraBuf.map((s) => s.trim()).join(' ');
      const inlines = parseInline(joined);
      collectInternalLinks(inlines, paraStartLine, internalLinks);
      blocks.push({
        type: 'paragraph',
        inlines,
        line: paraStartLine,
      });
      paraBuf = [];
      paraStartLine = 0;
    }
  };

  const warnDanglingTableCaption = () => {
    if (pendingTableCaption) {
      problems.push({
        line: pendingTableCaption.line,
        message: `Table caption "${pendingTableCaption.text}" is not followed by a Markdown table.`,
      });
      pendingTableCaption = null;
    }
  };

  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim();
    const lineNum = i + 1;

    if (!trimmed || trimmed === '---') {
      flushPara();
      i++;
      continue;
    }

    if (trimmed === '<!-- salto -->' || trimmed === '<!-- pagebreak -->') {
      flushPara();
      warnDanglingTableCaption();
      blocks.push({ type: 'page_break', line: lineNum });
      i++;
      continue;
    }

    if (trimmed.startsWith('<!--')) {
      flushPara();
      const startLine = lineNum;
      while (i < lines.length && !lines[i].includes('-->')) {
        i++;
      }
      if (i >= lines.length) {
        problems.push({ line: startLine, message: 'Unclosed HTML comment.' });
        break;
      }
      i++;
      continue;
    }

    if (trimmed === '[[TOC]]') {
      flushPara();
      warnDanglingTableCaption();
      blocks.push({ type: 'toc', line: lineNum });
      i++;
      continue;
    }

    if (trimmed === '[[FIGURAS]]' || trimmed === '[[FIGURES]]') {
      flushPara();
      warnDanglingTableCaption();
      blocks.push({ type: 'list_of_figures', line: lineNum });
      i++;
      continue;
    }

    if (trimmed === '[[TABLAS]]' || trimmed === '[[TABLES]]') {
      flushPara();
      warnDanglingTableCaption();
      blocks.push({ type: 'list_of_tables', line: lineNum });
      i++;
      continue;
    }

    const dataBlockMatch = DATA_BLOCK_RE.exec(trimmed);
    if (dataBlockMatch) {
      flushPara();
      warnDanglingTableCaption();
      blocks.push({
        type: 'data_block',
        name: dataBlockMatch[1],
        args: dataBlockMatch[2]?.trim() || undefined,
        raw: trimmed,
        line: lineNum,
      });
      i++;
      continue;
    }

    const fenceMatch = /^(`{3,}|~{3,})/.exec(trimmed);
    if (fenceMatch) {
      flushPara();
      warnDanglingTableCaption();
      const fenceMarker = fenceMatch[1];
      const fenceChar = fenceMarker[0];
      const fenceLen = fenceMarker.length;
      const closeFenceRe = new RegExp(`^${fenceChar}{${fenceLen},}\\s*$`);
      const language = trimmed.slice(fenceLen).trim().split(/\s+/)[0] || undefined;
      const codeLines: string[] = [];
      const startLine = lineNum;
      i++;
      let closed = false;
      while (i < lines.length) {
        if (closeFenceRe.test(lines[i].trim())) {
          closed = true;
          i++;
          break;
        }
        codeLines.push(lines[i].trimEnd());
        i++;
      }
      if (!closed) {
        problems.push({ line: startLine, message: 'Unclosed fenced code block.' });
      }
      blocks.push({
        type: 'code_block',
        lines: codeLines,
        language,
        line: startLine,
      });
      continue;
    }

    const tableCapMatch = TABLE_CAPTION_RE.exec(trimmed);
    if (tableCapMatch) {
      flushPara();
      warnDanglingTableCaption();
      pendingTableCaption = { text: tableCapMatch[1].trim(), line: lineNum };
      i++;
      continue;
    }

    if (paraBuf.length === 0 && LOOKUP_MARKER_RE.test(trimmed)) {
      const prev = blocks[blocks.length - 1];
      if (prev && prev.type === 'heading' && !prev.lookup) {
        prev.lookup = true;
        i++;
        continue;
      }
    }

    const headingMatch = HEADING_RE.exec(trimmed);
    if (headingMatch) {
      flushPara();
      warnDanglingTableCaption();
      const hashes = headingMatch[1].length;
      const text = headingMatch[2].trim();
      const anchor = headingMatch[3] || undefined;
      if (hashes >= 2 && hashes <= 4) {
        if (anchor) {
          const prevLine = anchorLines.get(anchor);
          if (prevLine !== undefined) {
            problems.push({
              line: lineNum,
              message: `Duplicate heading anchor "#${anchor}" (already defined on line ${prevLine}).`,
            });
          } else {
            anchorLines.set(anchor, lineNum);
          }
        }
        blocks.push({
          type: 'heading',
          level: hashes as 2 | 3 | 4,
          text,
          anchor,
          line: lineNum,
        });
      } else {
        problems.push({
          line: lineNum,
          ...(hashes >= 5 ? { code: 'heading-level-unsupported' } : {}),
          message: `Unsupported heading level ${hashes} ("${trimmed}"). Use ##, ###, or #### in body.`,
        });
      }
      i++;
      continue;
    }

    if (IMG_ROW_RE.test(trimmed)) {
      flushPara();
      warnDanglingTableCaption();
      const rowId = lineNum;
      for (const item of trimmed.matchAll(IMG_ROW_ITEM_RE)) {
        const caption = item[1].trim();
        const imgPath = item[2].trim();
        if (!caption) {
          problems.push({ line: lineNum, message: `Figure "${imgPath}" is missing a caption.` });
        }
        const images = parseFigureImages(imgPath, lineNum, problems);
        const inlines = parseInline(caption);
        collectInternalLinks(inlines, lineNum, internalLinks);
        blocks.push({ type: 'figure', caption, inlines, path: imgPath, images, rowId, line: lineNum });
      }
      i++;
      continue;
    }

    const imgMatch = IMG_RE.exec(trimmed);
    if (imgMatch) {
      flushPara();
      warnDanglingTableCaption();
      const caption = imgMatch[1].trim();
      const imgPath = imgMatch[2].trim();
      if (!caption) {
        problems.push({
          line: lineNum,
          message: `Figure "${imgPath}" is missing a caption.`,
        });
      }
      const images = parseFigureImages(imgPath, lineNum, problems);
      const inlines = parseInline(caption);
      collectInternalLinks(inlines, lineNum, internalLinks);
      blocks.push({
        type: 'figure',
        caption,
        inlines,
        path: imgPath,
        images,
        line: lineNum,
      });
      i++;
      continue;
    }

    if (trimmed.startsWith('>')) {
      flushPara();
      warnDanglingTableCaption();
      const callMatch = CALLOUT_RE.exec(trimmed);
      if (!callMatch) {
        problems.push({
          line: lineNum,
          message:
            'Unsupported blockquote syntax. Expected "> **Nota|Importante|Atención|Consejo:** text" (or Note|Important|Caution|Tip).',
        });
        i++;
        continue;
      }
      const keyword = callMatch[1].trim();
      const kind = parseCalloutKeyword(keyword);
      if (!kind) {
        problems.push({
          line: lineNum,
          message: `Unknown callout keyword "${keyword}". Allowed: Nota, Importante, Atención, Consejo (or Note, Important, Caution, Tip).`,
        });
        i++;
        continue;
      }
      const parts = [callMatch[2].trim()];
      i++;
      while (
        i < lines.length &&
        lines[i].trim().startsWith('>') &&
        !CALLOUT_RE.test(lines[i].trim())
      ) {
        const cont = lines[i].trim().replace(/^>\s?/, '').trim();
        if (cont) parts.push(cont);
        i++;
      }
      const inlines = parseInline(parts.filter(Boolean).join(' '));
      collectInternalLinks(inlines, lineNum, internalLinks);
      blocks.push({
        type: 'callout',
        kind,
        inlines,
        line: lineNum,
      });
      continue;
    }

    if (trimmed.startsWith('|')) {
      flushPara();
      const tableStartLine = lineNum;
      const rawRows: string[] = [];
      const rowLineNums: number[] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rawRows.push(lines[i].trim());
        rowLineNums.push(i + 1);
        i++;
      }
      if (rawRows.length < 2 || !TABLE_SEP_RE.test(rawRows[1])) {
        problems.push({
          line: tableStartLine,
          message: 'Malformed Markdown table: expected a header row followed by a separator row (|---|).',
        });
        pendingTableCaption = null;
        continue;
      }
      const headerCells = splitTableRow(rawRows[0]).map((cell) => {
        const inlines = parseInline(cell);
        collectInternalLinks(inlines, rowLineNums[0], internalLinks);
        return { raw: cell, inlines };
      });
      const bodyRows = rawRows.slice(2).map((r, rIdx) => {
        const split = splitTableRow(r);
        const rLine = rowLineNums[rIdx + 2];
        return headerCells.map((_, colIdx) => {
          const cell = split[colIdx] ?? '';
          const inlines = parseInline(cell);
          collectInternalLinks(inlines, rLine, internalLinks);
          return { raw: cell, inlines };
        });
      });
      const caption = pendingTableCaption?.text;
      const captionLine = pendingTableCaption?.line;
      const captionInlines = caption ? parseInline(caption) : undefined;
      if (captionInlines) {
        collectInternalLinks(captionInlines, captionLine ?? tableStartLine, internalLinks);
      }
      pendingTableCaption = null;
      blocks.push({
        type: 'table',
        caption,
        captionInlines,
        captionLine,
        headers: headerCells,
        rows: bodyRows,
        rowLines: rowLineNums.slice(2),
        line: tableStartLine,
      });
      continue;
    }

    const numMatch = NUM_LIST_RE.exec(raw);
    const bulMatch = !numMatch ? BUL_LIST_RE.exec(raw) : null;
    if (numMatch || bulMatch) {
      flushPara();
      warnDanglingTableCaption();
      const ordered = Boolean(numMatch);
      const leadingSpaces = (numMatch ? numMatch[1] : bulMatch![1]).length;
      const rawLevel = Math.floor(leadingSpaces / 2);
      if (rawLevel > 1) {
        problems.push({
          line: lineNum,
          message: `List nesting level ${rawLevel + 1} exceeds maximum supported depth of 2 levels.`,
        });
      }
      const level: 0 | 1 = rawLevel >= 1 ? 1 : 0;
      const text = (numMatch ? numMatch[3] : bulMatch![2]).trim();
      const inlines = parseInline(text);
      collectInternalLinks(inlines, lineNum, internalLinks);
      blocks.push({
        type: 'list_item',
        ordered,
        number: numMatch ? Number.parseInt(numMatch[2], 10) : undefined,
        level,
        inlines,
        line: lineNum,
      });
      i++;
      continue;
    }

    warnDanglingTableCaption();
    if (paraBuf.length === 0) {
      paraStartLine = lineNum;
    }
    paraBuf.push(trimmed);
    i++;
  }

  flushPara();
  warnDanglingTableCaption();

  for (const link of internalLinks) {
    if (!link.id || !anchorLines.has(link.id)) {
      problems.push({
        line: link.line,
        message: `Internal link "#${link.id}" points to a non-existent heading anchor.`,
      });
    }
  }

  const counts: ManualCounts = {
    // Only numbered top-level chapters ("1. Intro"); indexes, annexes and front matter are not counted.
    chapters: blocks.filter((b) => b.type === 'heading' && b.level === 2 && /^\d+(?:\.\d+)*\.?\s/.test(b.text.trim())).length,
    figures: blocks.filter((b) => b.type === 'figure').length,
    tables: blocks.filter((b) => b.type === 'table').length,
    callouts: blocks.filter((b) => b.type === 'callout').length,
  };

  return { cover, blocks, problems, counts };
}

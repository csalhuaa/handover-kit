import { parseCalloutKeyword, type CalloutKind } from '../i18n.js';

export type InlineNode =
  | { type: 'text'; text: string }
  | { type: 'bold'; text: string }
  | { type: 'italic'; text: string }
  | { type: 'code'; text: string };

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
}

export type BlockNode =
  | { type: 'toc'; line: number }
  | { type: 'list_of_figures'; line: number }
  | { type: 'list_of_tables'; line: number }
  | { type: 'heading'; level: 2 | 3 | 4; text: string; line: number }
  | { type: 'paragraph'; inlines: InlineNode[]; line: number }
  | {
      type: 'list_item';
      ordered: boolean;
      number?: number;
      level: 0 | 1;
      inlines: InlineNode[];
      line: number;
    }
  | { type: 'figure'; caption: string; inlines: InlineNode[]; path: string; line: number }
  | {
      type: 'table';
      caption?: string;
      captionInlines?: InlineNode[];
      captionLine?: number;
      headers: TableCellNode[];
      rows: TableCellNode[][];
      line: number;
    }
  | { type: 'callout'; kind: CalloutKind; inlines: InlineNode[]; line: number }
  | { type: 'page_break'; line: number };

export interface ParseProblem {
  line: number;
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
}

const INLINE_RE = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
const META_RE = /^\*\*(.+?):\*\*\s*(.+)$/;
const HEADING_RE = /^(#{1,6})\s+(.*)$/;
const NUM_LIST_RE = /^(\s*)(\d+)\.\s+(.*)$/;
const BUL_LIST_RE = /^(\s*)[-*]\s+(.*)$/;
const IMG_RE = /^!\[(.*?)\]\((.+?)\)\s*$/;
const CALLOUT_RE = /^>\s*\*\*([^:*]+):\*\*\s*(.*)$/;
const TABLE_CAPTION_RE = /^(?:Tabla|Table):\s*(.+)$/;
const TABLE_SEP_RE = /^\|?[\s:|-]+\|?$/;

export function parseInline(text: string): InlineNode[] {
  const nodes: InlineNode[] = [];
  let lastIndex = 0;

  for (const match of text.matchAll(INLINE_RE)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      nodes.push({ type: 'text', text: text.slice(lastIndex, idx) });
    }
    const token = match[0];
    if (token.startsWith('**')) {
      nodes.push({ type: 'bold', text: token.slice(2, -2) });
    } else if (token.startsWith('`')) {
      nodes.push({ type: 'code', text: token.slice(1, -1) });
    } else if (token.startsWith('*')) {
      nodes.push({ type: 'italic', text: token.slice(1, -1) });
    }
    lastIndex = idx + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push({ type: 'text', text: text.slice(lastIndex) });
  }

  return nodes;
}

function splitTableRow(row: string): string[] {
  let trimmed = row.trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);
  return trimmed.split('|').map((cell) => cell.trim());
}

function isBodyStart(trimmed: string): boolean {
  return (
    trimmed.startsWith('## ') ||
    trimmed === '[[TOC]]' ||
    trimmed === '[[FIGURAS]]' ||
    trimmed === '[[FIGURES]]' ||
    trimmed === '[[TABLAS]]' ||
    trimmed === '[[TABLES]]'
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
        cover.metadata.push({
          key,
          value,
          inlines: parseInline(value),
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
      blocks.push({
        type: 'paragraph',
        inlines: parseInline(joined),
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

    const tableCapMatch = TABLE_CAPTION_RE.exec(trimmed);
    if (tableCapMatch) {
      flushPara();
      warnDanglingTableCaption();
      pendingTableCaption = { text: tableCapMatch[1].trim(), line: lineNum };
      i++;
      continue;
    }

    const headingMatch = HEADING_RE.exec(trimmed);
    if (headingMatch) {
      flushPara();
      warnDanglingTableCaption();
      const hashes = headingMatch[1].length;
      const text = headingMatch[2].trim();
      if (hashes >= 2 && hashes <= 4) {
        blocks.push({
          type: 'heading',
          level: hashes as 2 | 3 | 4,
          text,
          line: lineNum,
        });
      } else {
        problems.push({
          line: lineNum,
          message: `Unsupported heading level ${hashes} ("${trimmed}"). Use ##, ###, or #### in body.`,
        });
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
      blocks.push({
        type: 'figure',
        caption,
        inlines: parseInline(caption),
        path: imgPath,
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
      blocks.push({
        type: 'callout',
        kind,
        inlines: parseInline(parts.filter(Boolean).join(' ')),
        line: lineNum,
      });
      continue;
    }

    if (trimmed.startsWith('|')) {
      flushPara();
      const tableStartLine = lineNum;
      const rawRows: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rawRows.push(lines[i].trim());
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
      const headerCells = splitTableRow(rawRows[0]).map((cell) => ({
        raw: cell,
        inlines: parseInline(cell),
      }));
      const bodyRows = rawRows.slice(2).map((r) => {
        const split = splitTableRow(r);
        return headerCells.map((_, colIdx) => {
          const cell = split[colIdx] ?? '';
          return { raw: cell, inlines: parseInline(cell) };
        });
      });
      const caption = pendingTableCaption?.text;
      const captionLine = pendingTableCaption?.line;
      pendingTableCaption = null;
      blocks.push({
        type: 'table',
        caption,
        captionInlines: caption ? parseInline(caption) : undefined,
        captionLine,
        headers: headerCells,
        rows: bodyRows,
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
      blocks.push({
        type: 'list_item',
        ordered,
        number: numMatch ? Number.parseInt(numMatch[2], 10) : undefined,
        level,
        inlines: parseInline(text),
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

  const counts: ManualCounts = {
    chapters: blocks.filter((b) => b.type === 'heading' && b.level === 2).length,
    figures: blocks.filter((b) => b.type === 'figure').length,
    tables: blocks.filter((b) => b.type === 'table').length,
    callouts: blocks.filter((b) => b.type === 'callout').length,
  };

  return { cover, blocks, problems, counts };
}

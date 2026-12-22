import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import YAML, { isMap, isSeq, YAMLMap, YAMLSeq } from 'yaml';
import { z } from 'zod';
import { loadApiData, loadApiNotes } from './api.js';
import type { Locale } from './config.js';
import { loadDependenciesData, loadDependenciesNotes } from './dependencies.js';
import { loadDocumentSource, prepareDocument } from './document.js';
import { FINDINGS_FILENAME, loadFindings } from './findings.js';
import { getStrings } from './i18n.js';
import { loadPackage } from './manifest.js';
import { parseManual, type InlineNode, type ParsedManual } from './manual/parse.js';
import { loadAllResults } from './results.js';
import { loadSchemaData, loadSchemaNotes } from './schema.js';
import type { NewReviewRequest, ReviewItem, ReviewStatus } from './ui/contract.js';
import { isDeniedSecretPath, resolveRepoFile } from './ui/api/file.js';

export const REVIEW_FILENAME = 'review.yaml';

export const reviewKindSchema = z.enum(['answer', 'comment', 'edit-request']);
export const reviewStatusSchema = z.enum(['open', 'resolved', 'dismissed']);

export const reviewTargetSchema = z
  .object({
    document: z.string().nullable(),
    file: z.string().nullable(),
    line: z.number().int().min(1).nullable(),
    sha256: z.string().nullable(),
    lineEnd: z.number().int().min(1).nullable().optional(),
    quote: z.string().trim().max(500).nullable().optional(),
    finding: z.string().regex(/^H-\d{3,}$/).nullable().optional(),
  })
  .superRefine((val, ctx) => {
    if (val.lineEnd !== undefined && val.lineEnd !== null) {
      if (val.line === null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['lineEnd'],
          message: 'lineEnd requires line',
        });
      } else if (val.lineEnd < val.line) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['lineEnd'],
          message: 'lineEnd must be greater than or equal to line',
        });
      }
    }
  });

/** Target date of a decision to fix a finding: a date, or 'open' when the person left it to be agreed on purpose. */
const dueSchema = z.string().regex(/^(\d{4}-\d{2}-\d{2}|open)$/);

export const reviewItemSchema = z.object({
  id: z.string().regex(/^R-\d{4,}$/),
  kind: reviewKindSchema,
  status: reviewStatusSchema,
  target: reviewTargetSchema,
  prompt: z.string().min(1),
  reply: z.string().nullable(),
  createdAt: z.string().min(1),
  resolvedAt: z.string().nullable(),
  resolution: z.string().nullable(),
  decision: z.enum(['agent', 'person']).optional(),
  due: dueSchema.optional(),
});

export const reviewFileSchema = z.object({
  items: z.array(reviewItemSchema).default([]),
});

export const newReviewRequestSchema = z.object({
  kind: reviewKindSchema,
  target: reviewTargetSchema,
  prompt: z.string().trim().min(1),
  reply: z.string().optional(),
  inboxId: z.string().optional(),
  decision: z.enum(['agent', 'person']).optional(),
  due: dueSchema.optional(),
});

export const patchReviewRequestSchema = z.object({
  status: reviewStatusSchema,
  resolution: z.string().nullable().optional(),
});

export class ReviewValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ReviewValidationError';
  }
}

export class ReviewNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ReviewNotFoundError';
  }
}

export class ReviewConflictError extends Error {
  constructor(
    message: string,
    public readonly current: ReviewItem[],
    public readonly etag: string,
  ) {
    super(message);
    this.name = 'ReviewConflictError';
  }
}

export function sha256Text(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

export function normalizeEtag(header: string | undefined): string | null {
  if (!header) return null;
  let value = header.trim();
  if (!value) return null;
  if (value.startsWith('W/') || value.startsWith('w/')) {
    value = value.slice(2).trim();
  }
  if (value.startsWith('"') && value.endsWith('"') && value.length >= 2) {
    value = value.slice(1, -1);
  }
  return value || null;
}

function reviewFilePath(pkgDir: string): string {
  return path.join(path.resolve(pkgDir), REVIEW_FILENAME);
}

function readRawReview(pkgDir: string): { exists: boolean; raw: string; etag: string } {
  const filePath = reviewFilePath(pkgDir);
  if (!fs.existsSync(filePath)) {
    return { exists: false, raw: '', etag: sha256Text('') };
  }
  const buf = fs.readFileSync(filePath);
  return {
    exists: true,
    raw: buf.toString('utf8'),
    etag: createHash('sha256').update(buf).digest('hex'),
  };
}

function parseReviewDoc(raw: string, locale: Locale): { doc: YAML.Document; items: ReviewItem[] } {
  const ui = getStrings(locale).ui;
  if (!raw.trim()) {
    // Block style: review.yaml is read in diffs and by people, never as `items: [ { … } ]`.
    const doc = YAML.parseDocument('items:\n');
    return { doc, items: [] };
  }
  const doc = YAML.parseDocument(raw);
  if (doc.errors.length > 0) {
    throw new ReviewValidationError(ui.reviewInvalidBody(doc.errors.map((e) => e.message).join('; ')));
  }
  const js = doc.toJS() ?? {};
  const parsed = reviewFileSchema.safeParse(js);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((i) => `${i.path.join('.') || '<root>'}: ${i.message}`)
      .join('; ');
    throw new ReviewValidationError(ui.reviewInvalidBody(details));
  }
  return { doc, items: parsed.data.items };
}

function writeDocAtomic(filePath: string, doc: YAML.Document): string {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const content = doc.toString({ lineWidth: 0 });
  const tmpPath = path.join(dir, `.review.${process.pid}.${randomBytes(6).toString('hex')}.tmp`);
  try {
    fs.writeFileSync(tmpPath, content, 'utf8');
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // ignore cleanup failure
    }
    throw err;
  }
  return sha256Text(content);
}

function normalizeForQuoteMatch(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

function inlinesToText(inlines: InlineNode[]): string {
  return inlines.map((n) => n.text).join('');
}

interface RenderedTextIndex {
  byLine: Map<number, string[]>;
  wholeText: string;
}

function buildRenderedTextIndex(
  parsed: ParsedManual,
  mapLine?: (line: number) => { file: string; line?: number } | null,
): RenderedTextIndex {
  const byLine = new Map<number, string[]>();
  const allParts: string[] = [];

  const pushAt = (rawLine: number | undefined, text: string) => {
    const norm = normalizeForQuoteMatch(text);
    if (!norm) return;
    if (rawLine === undefined || rawLine < 1) {
      if (!mapLine) allParts.push(norm);
      return;
    }
    if (mapLine) {
      const mapped = mapLine(rawLine);
      if (!mapped || !mapped.line || mapped.line < 1) return;
      allParts.push(norm);
      const list = byLine.get(mapped.line);
      if (list) list.push(norm);
      else byLine.set(mapped.line, [norm]);
      return;
    }
    allParts.push(norm);
    const list = byLine.get(rawLine);
    if (list) list.push(norm);
    else byLine.set(rawLine, [norm]);
  };

  if (parsed.cover.title) pushAt(undefined, parsed.cover.title);
  if (parsed.cover.subtitle) pushAt(undefined, parsed.cover.subtitle);
  for (const entry of parsed.cover.metadata) {
    pushAt(entry.line, inlinesToText(entry.inlines));
  }

  for (const block of parsed.blocks) {
    if (block.type === 'heading') {
      pushAt(block.line, block.text);
    } else if (block.type === 'paragraph' || block.type === 'list_item' || block.type === 'callout' || block.type === 'figure') {
      pushAt(block.line, inlinesToText(block.inlines));
    } else if (block.type === 'code_block') {
      pushAt(block.line, block.lines.join(' '));
    } else if (block.type === 'table') {
      const cap =
        block.captionInlines && block.captionInlines.length > 0
          ? inlinesToText(block.captionInlines)
          : (block.caption ?? '');
      if (cap) {
        if (block.captionLine && block.captionLine !== block.line) {
          pushAt(block.captionLine, cap);
        }
        pushAt(block.line, cap);
      }
      pushAt(block.line, block.headers.map((c) => inlinesToText(c.inlines)).join(' '));
      for (let rIdx = 0; rIdx < block.rows.length; rIdx++) {
        const rowText = block.rows[rIdx].map((c) => inlinesToText(c.inlines)).join(' ');
        pushAt(block.rowLines?.[rIdx] ?? block.line, rowText);
      }
    }
  }

  return {
    byLine,
    wholeText: normalizeForQuoteMatch(allParts.join(' ')),
  };
}

function quoteMatchesIndex(
  index: RenderedTextIndex,
  needle: string,
  startLine: number | null,
  endLine: number | null,
): boolean {
  if (startLine !== null && endLine !== null && endLine >= startLine) {
    const rangeParts: string[] = [];
    for (let l = startLine; l <= endLine; l++) {
      const entries = index.byLine.get(l);
      if (entries) rangeParts.push(...entries);
    }
    const rangeText = normalizeForQuoteMatch(rangeParts.join(' '));
    if (rangeText.includes(needle)) return true;
  }
  return index.wholeText.includes(needle);
}

function safeLoad<T>(fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch {
    return fallback;
  }
}

interface PreparedDocCacheEntry {
  parsed: ParsedManual;
  mapLine: (line: number | undefined) => { file: string; line?: number };
}

function loadPreparedDoc(pkgDir: string, docType: string, locale: Locale): PreparedDocCacheEntry | null {
  try {
    const pkg = loadPackage(pkgDir);
    const doc = pkg.documents.find((d) => d.type === docType);
    if (!doc) return null;
    const source = loadDocumentSource(doc.dir, doc.relDir);
    if (!source) return null;
    const findings =
      pkg.mode === 'manifest'
        ? safeLoad(() => loadFindings(path.join(pkg.dir, FINDINGS_FILENAME), locale), [])
        : [];
    const results =
      pkg.mode === 'manifest' ? safeLoad(() => loadAllResults(pkg.dir, locale), []) : [];
    const dependencies =
      pkg.mode === 'manifest' ? safeLoad(() => loadDependenciesData(pkg.dir, locale), null) : null;
    const dependencyNotes =
      pkg.mode === 'manifest'
        ? safeLoad(() => loadDependenciesNotes(pkg.dir, locale), undefined)
        : undefined;
    const schema =
      pkg.mode === 'manifest' ? safeLoad(() => loadSchemaData(pkg.dir, locale), null) : null;
    const schemaNotes =
      pkg.mode === 'manifest' ? safeLoad(() => loadSchemaNotes(pkg.dir, locale), undefined) : undefined;
    const api = pkg.mode === 'manifest' ? safeLoad(() => loadApiData(pkg.dir, locale), null) : null;
    const apiNotes =
      pkg.mode === 'manifest' ? safeLoad(() => loadApiNotes(pkg.dir, locale), undefined) : undefined;
    const prepared = prepareDocument(pkg, doc, source, {
      findings,
      results,
      dependencies,
      dependencyNotes,
      schema,
      schemaNotes,
      api,
      apiNotes,
    });
    return { parsed: prepared.parsed, mapLine: source.mapLine };
  } catch {
    return null;
  }
}

/** True when the targeted quote (if present) or line sha256 no longer matches the file on disk. */
export function isReviewItemOutdated(
  item: ReviewItem,
  pkgDir: string,
  locale: Locale,
  repoDir?: string,
  docCache?: Map<string, PreparedDocCacheEntry | null>,
): boolean {
  const { file, line, lineEnd, sha256, quote, document } = item.target;
  const trimmedQuote = quote?.trim() ?? '';
  const hasQuote = trimmedQuote.length > 0;
  if (!file) return false;
  if (!hasQuote && (line === null || !sha256)) return false;
  if (isDeniedSecretPath(file)) return false;

  const roots = [pkgDir];
  if (repoDir && path.resolve(repoDir) !== path.resolve(pkgDir)) {
    roots.push(repoDir);
  }

  let resolvedPath: string | null = null;
  for (const root of roots) {
    try {
      resolvedPath = resolveRepoFile(root, file, locale).realPath;
      break;
    } catch {
      continue;
    }
  }
  if (!resolvedPath) return true;

  try {
    const raw = fs.readFileSync(resolvedPath, 'utf8');
    if (hasQuote) {
      const needle = normalizeForQuoteMatch(trimmedQuote);
      const startLine = line;
      const endLine = line !== null ? (lineEnd ?? line) : null;

      if (!/\.md$/i.test(file)) {
        const lines = raw.split(/\r?\n/);
        if (startLine !== null && endLine !== null) {
          const rangeText = normalizeForQuoteMatch(lines.slice(startLine - 1, endLine).join(' '));
          if (rangeText.includes(needle)) return false;
        }
        return !normalizeForQuoteMatch(raw).includes(needle);
      }

      const rawIndex = buildRenderedTextIndex(parseManual(raw));
      if (quoteMatchesIndex(rawIndex, needle, startLine, endLine)) return false;

      if (document && (raw.includes('{{') || raw.includes('[['))) {
        let preparedEntry: PreparedDocCacheEntry | null;
        if (docCache && docCache.has(document)) {
          preparedEntry = docCache.get(document) ?? null;
        } else {
          preparedEntry = loadPreparedDoc(pkgDir, document, locale);
          docCache?.set(document, preparedEntry);
        }
        if (preparedEntry) {
          const pkgRelFile = path.relative(pkgDir, resolvedPath).replace(/\\/g, '/');
          const normFile = file.replace(/\\/g, '/').replace(/^\.\//, '');
          const resolvedIndex = buildRenderedTextIndex(preparedEntry.parsed, (l) => {
            const loc = preparedEntry!.mapLine(l);
            const locFile = loc.file.replace(/\\/g, '/');
            return locFile === pkgRelFile || locFile === normFile ? loc : null;
          });
          if (quoteMatchesIndex(resolvedIndex, needle, startLine, endLine)) return false;
        }
      }

      return true;
    }

    const lines = raw.split(/\r?\n/);
    if (line === null || !sha256) return false;
    if (line < 1 || line > lines.length) return true;
    const currentHash = sha256Text(lines[line - 1] ?? '');
    return currentHash !== sha256;
  } catch {
    return true;
  }
}

export function withOutdatedFlag(
  items: ReviewItem[],
  pkgDir: string,
  locale: Locale,
  repoDir?: string,
): ReviewItem[] {
  const docCache = new Map<string, PreparedDocCacheEntry | null>();
  return items.map((item) => ({
    ...item,
    outdated: isReviewItemOutdated(item, pkgDir, locale, repoDir, docCache),
  }));
}

export interface LoadedReview {
  items: ReviewItem[];
  etag: string;
  exists: boolean;
}

/** Open decisions about findings, by finding id. Without the outdated check, which renders documents. */
export function readDecisions(pkgDir: string, locale: Locale): Record<string, { by: 'agent' | 'person'; due?: string }> {
  const { items } = parseReviewDoc(readRawReview(pkgDir).raw, locale);
  return Object.fromEntries(
    items.flatMap((i) => (i.status === 'open' && i.decision && i.target.finding ? [[i.target.finding, { by: i.decision, due: i.due }]] : [])),
  );
}

export function loadReviewFile(
  pkgDir: string,
  locale: Locale,
  repoDir?: string,
): LoadedReview {
  const { exists, raw, etag } = readRawReview(pkgDir);
  const { items } = parseReviewDoc(raw, locale);
  return {
    items: withOutdatedFlag(items, pkgDir, locale, repoDir),
    etag,
    exists,
  };
}

function nextReviewId(items: ReviewItem[]): string {
  let max = 0;
  for (const item of items) {
    const match = /^R-(\d+)$/.exec(item.id);
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > max) max = n;
    }
  }
  return `R-${String(max + 1).padStart(4, '0')}`;
}

export function addReviewItem(options: {
  pkgDir: string;
  request: NewReviewRequest;
  locale: Locale;
  repoDir?: string;
}): { item: ReviewItem; etag: string } {
  const { pkgDir, request, locale, repoDir } = options;
  const { raw } = readRawReview(pkgDir);
  const { doc, items } = parseReviewDoc(raw, locale);

  const trimmedQuote = request.target.quote?.trim();
  const newItem: ReviewItem = {
    id: nextReviewId(items),
    kind: request.kind,
    status: 'open',
    target: {
      document: request.target.document,
      file: request.target.file ? request.target.file.replace(/\\/g, '/') : null,
      line: request.target.line,
      sha256: request.target.sha256,
      ...(request.target.lineEnd !== undefined && request.target.lineEnd !== null
        ? { lineEnd: request.target.lineEnd }
        : {}),
      ...(trimmedQuote ? { quote: trimmedQuote } : {}),
      ...(request.target.finding ? { finding: request.target.finding } : {}),
    },
    prompt: request.prompt,
    reply: request.reply !== undefined ? request.reply : null,
    createdAt: new Date().toISOString(),
    resolvedAt: null,
    resolution: null,
    ...(request.decision ? { decision: request.decision } : {}),
    ...(request.decision && request.due ? { due: request.due } : {}),
  };

  // A new decision replaces the earlier one.
  if (request.target.finding) dismissInDoc(doc, items, request.target.finding);

  if (!isMap(doc.contents)) {
    doc.contents = new YAMLMap();
  }
  const existingSeq = doc.get('items', true);
  if (!isSeq(existingSeq)) {
    doc.set('items', new YAMLSeq());
  } else if (existingSeq.items.length === 0) {
    existingSeq.flow = false;
  }
  doc.addIn(['items'], doc.createNode(newItem));

  const etag = writeDocAtomic(reviewFilePath(pkgDir), doc);
  const itemWithFlag: ReviewItem = {
    ...newItem,
    outdated: isReviewItemOutdated(newItem, pkgDir, locale, repoDir),
  };
  return { item: itemWithFlag, etag };
}

function dismissInDoc(doc: YAML.Document, items: ReviewItem[], findingId: string): number {
  let count = 0;
  items.forEach((item, idx) => {
    if (item.status !== 'open' || item.target.finding !== findingId) return;
    doc.setIn(['items', idx, 'status'], 'dismissed');
    count += 1;
  });
  return count;
}

/** Closes the open decisions about a finding that was settled in findings.yaml. */
export function dismissDecisions(pkgDir: string, findingId: string, locale: Locale): void {
  const { raw } = readRawReview(pkgDir);
  const { doc, items } = parseReviewDoc(raw, locale);
  if (dismissInDoc(doc, items, findingId) > 0) writeDocAtomic(reviewFilePath(pkgDir), doc);
}

export function updateReviewItem(options: {
  pkgDir: string;
  id: string;
  status: ReviewStatus;
  resolution?: string | null;
  expectedEtag?: string | null;
  requireEtag?: boolean;
  locale: Locale;
  repoDir?: string;
}): { item: ReviewItem; etag: string } {
  const { pkgDir, id, status, resolution, expectedEtag, requireEtag, locale, repoDir } = options;
  const ui = getStrings(locale).ui;
  const { raw, etag: currentEtag } = readRawReview(pkgDir);
  const { doc, items } = parseReviewDoc(raw, locale);

  if (requireEtag) {
    const normalized = normalizeEtag(expectedEtag ?? undefined);
    if (!normalized || normalized !== currentEtag) {
      throw new ReviewConflictError(
        ui.reviewConflict,
        withOutdatedFlag(items, pkgDir, locale, repoDir),
        currentEtag,
      );
    }
  } else if (expectedEtag !== undefined) {
    const normalized = normalizeEtag(expectedEtag ?? undefined);
    if (normalized !== currentEtag) {
      throw new ReviewConflictError(
        ui.reviewConflict,
        withOutdatedFlag(items, pkgDir, locale, repoDir),
        currentEtag,
      );
    }
  }

  const idx = items.findIndex((item) => item.id === id);
  if (idx === -1) {
    throw new ReviewNotFoundError(ui.reviewNotFound(id));
  }

  const resolvedAt =
    status === 'resolved'
      ? new Date().toISOString()
      : status === 'open'
        ? null
        : items[idx].resolvedAt;
  const nextResolution = resolution !== undefined ? resolution : items[idx].resolution;

  doc.setIn(['items', idx, 'status'], status);
  doc.setIn(['items', idx, 'resolvedAt'], resolvedAt);
  if (resolution !== undefined) {
    doc.setIn(['items', idx, 'resolution'], nextResolution);
  }

  const etag = writeDocAtomic(reviewFilePath(pkgDir), doc);
  const updated: ReviewItem = {
    ...items[idx],
    status,
    resolvedAt,
    resolution: nextResolution,
  };
  return {
    item: {
      ...updated,
      outdated: isReviewItemOutdated(updated, pkgDir, locale, repoDir),
    },
    etag,
  };
}

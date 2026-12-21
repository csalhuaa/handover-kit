import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import YAML, { isMap, isSeq, YAMLMap, YAMLSeq } from 'yaml';
import { z } from 'zod';
import type { Locale } from './config.js';
import { getStrings } from './i18n.js';
import type { NewReviewRequest, ReviewItem, ReviewStatus } from './ui/contract.js';
import { isDeniedSecretPath, resolveRepoFile } from './ui/api/file.js';

export const REVIEW_FILENAME = 'review.yaml';

export const reviewKindSchema = z.enum(['answer', 'comment', 'edit-request']);
export const reviewStatusSchema = z.enum(['open', 'resolved', 'dismissed']);

export const reviewTargetSchema = z.object({
  document: z.string().nullable(),
  file: z.string().nullable(),
  line: z.number().int().min(1).nullable(),
  sha256: z.string().nullable(),
});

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

/** True when the targeted line's sha256 no longer matches the file on disk. */
export function isReviewItemOutdated(
  item: ReviewItem,
  pkgDir: string,
  locale: Locale,
  repoDir?: string,
): boolean {
  const { file, line, sha256 } = item.target;
  if (!file || line === null || !sha256) return false;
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
    const lines = fs.readFileSync(resolvedPath, 'utf8').split(/\r?\n/);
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
  return items.map((item) => ({
    ...item,
    outdated: isReviewItemOutdated(item, pkgDir, locale, repoDir),
  }));
}

export interface LoadedReview {
  items: ReviewItem[];
  etag: string;
  exists: boolean;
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

  const newItem: ReviewItem = {
    id: nextReviewId(items),
    kind: request.kind,
    status: 'open',
    target: {
      document: request.target.document,
      file: request.target.file ? request.target.file.replace(/\\/g, '/') : null,
      line: request.target.line,
      sha256: request.target.sha256,
    },
    prompt: request.prompt,
    reply: request.reply !== undefined ? request.reply : null,
    createdAt: new Date().toISOString(),
    resolvedAt: null,
    resolution: null,
  };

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

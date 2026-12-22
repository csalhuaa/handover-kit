import { FINDINGS_FILENAME, loadFindings } from '../../findings.js';
import { getStrings } from '../../i18n.js';
import type { Locale } from '../../config.js';
import path from 'node:path';
import {
  addReviewItem,
  loadReviewFile,
  newReviewRequestSchema,
  patchReviewRequestSchema,
  ReviewConflictError,
  ReviewNotFoundError,
  ReviewValidationError,
  updateReviewItem,
} from '../../review.js';
import type { ApiError } from '../contract.js';

export interface ReviewHttpResult {
  status: number;
  etag?: string;
  body: unknown;
}

export function getReviewResponse(
  pkgDir: string,
  locale: Locale,
  repoDir: string,
  document?: string | null,
): ReviewHttpResult {
  try {
    const loaded = loadReviewFile(pkgDir, locale, repoDir);
    const filterDoc = document?.trim();
    const items = filterDoc
      ? loaded.items.filter((i) => i.target.document === filterDoc)
      : loaded.items;
    return {
      status: 200,
      etag: loaded.etag,
      body: { items, etag: loaded.etag },
    };
  } catch (err) {
    if (err instanceof ReviewValidationError) {
      return { status: 400, body: { error: err.message } satisfies ApiError };
    }
    throw err;
  }
}

export function postReviewResponse(options: {
  pkgDir: string;
  repoDir: string;
  locale: Locale;
  payload: unknown;
}): ReviewHttpResult {
  const { pkgDir, repoDir, locale, payload } = options;
  const ui = getStrings(locale).ui;
  const parsed = newReviewRequestSchema.safeParse(payload);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((i) => `${i.path.join('.') || '<root>'}: ${i.message}`)
      .join('; ');
    return { status: 400, body: { error: ui.reviewInvalidBody(details) } satisfies ApiError };
  }
  const { decision, target } = parsed.data;
  if (decision || target.finding) {
    // A decision only makes sense about a finding that exists and is still open.
    let open = false;
    try {
      open = loadFindings(path.join(pkgDir, FINDINGS_FILENAME), locale).some((f) => f.id === target.finding && f.status === 'open');
    } catch {
      open = false;
    }
    if (!decision || !open) return { status: 400, body: { error: ui.decisionNeedsOpenFinding } satisfies ApiError };
  }
  try {
    const result = addReviewItem({ pkgDir, request: parsed.data, locale, repoDir });
    return { status: 201, etag: result.etag, body: result.item };
  } catch (err) {
    if (err instanceof ReviewValidationError) {
      return { status: 400, body: { error: err.message } satisfies ApiError };
    }
    throw err;
  }
}

export function patchReviewResponse(options: {
  pkgDir: string;
  repoDir: string;
  locale: Locale;
  id: string;
  payload: unknown;
  ifMatchHeader: string | undefined;
}): ReviewHttpResult {
  const { pkgDir, repoDir, locale, id, payload, ifMatchHeader } = options;
  const ui = getStrings(locale).ui;
  const parsed = patchReviewRequestSchema.safeParse(payload);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((i) => `${i.path.join('.') || '<root>'}: ${i.message}`)
      .join('; ');
    return { status: 400, body: { error: ui.reviewInvalidBody(details) } satisfies ApiError };
  }
  try {
    const result = updateReviewItem({
      pkgDir,
      repoDir,
      locale,
      id,
      status: parsed.data.status,
      ...(parsed.data.resolution !== undefined ? { resolution: parsed.data.resolution } : {}),
      expectedEtag: ifMatchHeader ?? null,
      requireEtag: true,
    });
    return { status: 200, etag: result.etag, body: result.item };
  } catch (err) {
    if (err instanceof ReviewConflictError) {
      const body: ApiError = {
        error: err.message,
        current: err.current,
        etag: err.etag,
      };
      return { status: 409, etag: err.etag, body };
    }
    if (err instanceof ReviewNotFoundError) {
      return { status: 404, body: { error: err.message } satisfies ApiError };
    }
    if (err instanceof ReviewValidationError) {
      return { status: 400, body: { error: err.message } satisfies ApiError };
    }
    throw err;
  }
}

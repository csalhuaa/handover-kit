/**
 * Contract between the `handover ui` server and the web interface (ui/).
 * Both sides import these types; change them here first. See docs/ui/ARQUITECTURA.md.
 */

export type SealState = 'ready' | 'observations' | 'blocked';
export type Freshness = 'fresh' | 'stale' | 'missing';
export type DocumentStatus = 'draft' | 'review' | 'final';
export type Owner = 'human' | 'agent' | 'kit';

export interface SealInfo {
  state: SealState;
  errors: number;
  warnings: number;
  /** Errors that block the delivery (check --final). */
  blocking: number;
  deliveredCommit: string | null;
  head: string | null;
  /** HEAD has the same code tree as the delivered commit (commits that only touch docs/handover are ignored). */
  sameCodeTree: boolean | null;
  /** Working tree has uncommitted changes outside docs/handover. */
  dirty: boolean;
  checkedAt: string;
}

export interface FolioInfo {
  /** Position in the acceptance certificate (1-based). */
  order: number;
  type: string;
  code: string | null;
  title: string;
  version: string;
  status: DocumentStatus;
  lastBuildAt: string | null;
  /** docx/pdf versus their inputs. */
  build: Freshness;
  pending: number;
  lintWarnings: number;
  lintErrors: number;
}

export interface StateResponse {
  product: { name: string; version: string; client: string | null; prefix: string | null };
  seal: SealInfo;
  folios: FolioInfo[];
  counts: { inbox: number; findingsOpen: number; findings: number; results: number; dependencies: number; evidence: number };
}

export interface KitAction {
  name: 'sync' | 'build' | 'check' | 'lint' | 'diagrams' | 'extract-facts';
  args: string[];
  /** Button text, in the interface language ("Recompilar el documento"). */
  label: string;
}

export interface InboxItem {
  /** Stable across reloads: derived from owner, rule, file and the grouped text. */
  id: string;
  owner: Owner;
  rule: string;
  document: string | null;
  title: string;
  detail: string | null;
  /** Location relative to the package dir; line is 1-based. */
  file: string | null;
  line: number | null;
  /** The source line(s) quoted as they are. */
  excerpt: string | null;
  /** Occurrences grouped into this item (same text in the same table/document). */
  occurrences: number;
  /** Only for owner 'kit'. */
  action?: KitAction;
  /** Open review.yaml entry already attached to this item. */
  reviewId?: string;
}

export interface InboxResponse {
  items: InboxItem[];
}

export interface FileSnippet {
  file: string;
  startLine: number;
  lines: string[];
  /** sha256 of the requested line, used as review target. */
  sha256: string;
}

export type ReviewKind = 'answer' | 'comment' | 'edit-request';
export type ReviewStatus = 'open' | 'resolved' | 'dismissed';

export interface ReviewTarget {
  document: string | null;
  file: string | null;
  line: number | null;
  sha256: string | null;
}

export interface ReviewItem {
  id: string;
  kind: ReviewKind;
  status: ReviewStatus;
  target: ReviewTarget;
  prompt: string;
  reply: string | null;
  createdAt: string;
  resolvedAt: string | null;
  resolution: string | null;
  /** Computed by the server: the targeted text changed since the note was written. */
  outdated?: boolean;
}

export interface NewReviewRequest {
  kind: ReviewKind;
  target: ReviewTarget;
  prompt: string;
  reply?: string;
  /** InboxItem this review answers, if any. */
  inboxId?: string;
}

export interface ActionStart {
  runId: string;
}

/** Messages of GET /api/actions/:runId/stream (SSE `data:` JSON). */
export type ActionEvent =
  | { type: 'output'; stream: 'stdout' | 'stderr'; text: string }
  | { type: 'exit'; code: number | null };

/** Messages of GET /api/events (SSE `data:` JSON). */
export type PackageEvent =
  | { type: 'changed'; areas: Array<'state' | 'inbox' | 'review' | 'findings' | 'results' | 'evidence' | 'data'> }
  | { type: 'action'; runId: string; name: string; state: 'started' | 'finished' };

export interface ApiError {
  error: string;
  /** 409 on write conflicts: the current file content and etag. */
  current?: unknown;
  etag?: string;
}

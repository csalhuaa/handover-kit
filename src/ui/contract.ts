/**
 * Contract between the `handover ui` server and the web interface (ui/).
 * Both sides import these types; change them here first. See docs/ui/ARQUITECTURA.md.
 */

import type { LicenseGroup } from '../vendors.js';
import type { MissingDatum, PartState, Plan, PlanPart } from '../plan.js';

export type { LicenseGroup };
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
  /** `check --final` has no errors and the acceptance criterion is met: the seal shows "ready to sign". */
  readyToSign: boolean;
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
  /** Delivery data this document prints and nobody filled in, and where (no file: the cover). */
  dataMissing: Array<{ field: string; places: Array<{ file: string | null; line: number | null }> }>;
  /** Stale only because delivery data changed. */
  staleByData?: boolean;
  lintWarnings: number;
  lintErrors: number;
  /** 'template' while the text is still that of the kit template (nobody wrote it yet). */
  content: 'template' | 'written';
  /** Markdown files of the document in reading order, relative to the package dir, with their length: places an item inside the document. */
  sources: Array<{ file: string; lines: number }>;
  /** GET /api/asset?path= of the built files; null when they do not exist. */
  pdfUrl: string | null;
  docxUrl: string | null;
  /** Loose images of the drawings (visual guide), offered as downloads. */
  images?: Array<{ name: string; url: string }>;
}

export interface StateResponse {
  /** `delivery.internal`: the team receives its own product; the screens drop client and signature wording. */
  internal?: true;
  product: { name: string; version: string; client: string | null; prefix: string | null };
  seal: SealInfo;
  folios: FolioInfo[];
  counts: { inbox: number; findingsOpen: number; findings: number; results: number; dependencies: number; evidence: number };
}

export interface KitAction {
  /** 'new' takes one built-in document type and adds it to the package. */
  name: 'sync' | 'build' | 'check' | 'lint' | 'diagrams' | 'extract-facts' | 'new';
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
  /** Every place of a question asked more than once: one answer serves all of them. */
  places?: Array<{ document: string | null; file: string | null; line: number | null }>;
  /** Only for owner 'kit'. */
  action?: KitAction;
  /** Open review.yaml entry already attached to this item. */
  reviewId?: string;
  /** Id of the finding this item is about (rule 'blocker-finding-open'). */
  finding?: string;
  /** Open question a delivery decision answers; `done` once it is decided and only the text is left. */
  plan?: { part: PlanPart; done: boolean };
  /** Set by the interface from review.yaml: what the person decided about the finding. */
  decision?: FindingDecision;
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
  /** Last source line of the commented passage (anchored comments spanning several blocks). */
  lineEnd?: number | null;
  /** Exact text the person selected in the reader (rendered text, not markdown); max 500 chars. */
  quote?: string | null;
  /** Finding (H-001) a decision is about; document and line are null then. */
  finding?: string | null;
}

/**
 * The person's decision about an open finding, stored as a review item: 'agent' approves fixing it in the product code,
 * 'person' says they fix it themselves. "Deliver as a known limitation" and "not a problem" are not review items:
 * they change the finding's status in findings.yaml.
 */
export type FindingDecision = 'agent' | 'person';

/**
 * Anchored comments: in DocumentView.html every block element that comes from a source line
 * (h2–h4, p, li, tr, figure, aside, pre) carries `data-src="<file relative to the package dir>:<line>"`,
 * e.g. data-src="documents/manual-despliegue/03-despliegue.md:41". Blocks produced by data blocks
 * ([[VARIABLES]] …) carry the line of the block marker.
 */
export const SOURCE_ATTR = 'data-src';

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
  /** Only on decisions about a finding (target.finding). */
  decision?: FindingDecision;
  /** Target date of the fix (YYYY-MM-DD), or 'open' when it was left to be agreed on purpose. */
  due?: string;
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
  /** Requires target.finding, an open finding; it replaces any earlier open decision about it. */
  decision?: FindingDecision;
  due?: string;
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
  | { type: 'changed'; areas: Array<'state' | 'inbox' | 'review' | 'findings' | 'results' | 'evidence' | 'data' | 'acceptance'> }
  | { type: 'action'; runId: string; name: string; state: 'started' | 'finished' };

export interface ApiError {
  error: string;
  /** 409 on write conflicts: the current file content and etag. */
  current?: unknown;
  etag?: string;
}

// ---------------------------------------------------------------------------
// Hallazgos y pruebas

export type FindingSeverity = 'blocker' | 'high' | 'medium' | 'low';
export type FindingStatus = 'open' | 'fixed' | 'accepted' | 'rejected';

export interface FindingView {
  id: string;
  title: string;
  severity: FindingSeverity;
  status: FindingStatus;
  area: string | null;
  description: string | null;
  fixCommit: string | null;
  /** fix.commit is contained in the delivered commit (null when there is no fix commit or no git). */
  fixIncluded: boolean | null;
  verified: { date: string; method: string } | null;
  note: string | null;
  /** Location of the finding in findings.yaml (1-based line), for the margin snippet. */
  line: number | null;
}

export interface FindingsResponse {
  findings: FindingView[];
  /** sha256 of findings.yaml; null when the file does not exist yet. */
  etag: string | null;
}

/** PATCH /api/findings/:id with If-Match: only these fields are editable from the interface. */
export interface FindingUpdate {
  status?: FindingStatus;
  note?: string | null;
  fixCommit?: string | null;
}

export interface TestFailure {
  suite: string;
  name: string;
  message: string;
}

export interface ResultSuiteView {
  name: string;
  /** 'handover test' = run by the kit (verified provenance); 'import' = report imported by hand. */
  runner: 'import' | 'handover test' | null;
  commit: string | null;
  dirty: boolean;
  /** The result belongs to the delivered code tree. */
  matchesDelivery: boolean | null;
  command: string | null;
  total: number;
  passed: number;
  failed: number;
  skipped: number;
  errors: number;
  durationMs: number | null;
  recordedAt: string | null;
  /** First 50 failures. */
  failures: TestFailure[];
}

export interface ResultsResponse {
  suites: ResultSuiteView[];
}

// ---------------------------------------------------------------------------
// Documentos dentro y fuera de la entrega

export interface DocumentEntryInfo {
  type: string;
  title: string;
  code: string | null;
  included: boolean;
  /** Titles of the included documents whose text cites this one. */
  citedBy: string[];
  /** Only user manuals: what they show. */
  view?: ManualView;
}

export type ManualView = 'computer' | 'phone' | 'computer-phone';

/** GET /api/documents, and the answer of PATCH /api/documents/:type `{included}` or `{view}` (If-Match: etag of handover.yaml). */
export interface DocumentListResponse {
  documents: DocumentEntryInfo[];
  etag: string;
  /** After a `{view}` change: the screenshots to take again and what else to do. */
  change?: { retake: string[]; message: string };
}

// ---------------------------------------------------------------------------
// Datos de la entrega

export type DeliveryKey =
  | 'codePrefix'
  | 'product.name'
  | 'product.version'
  | 'client.organization'
  | 'client.taxId'
  | 'client.address'
  | 'client.representative.name'
  | 'client.representative.role'
  | 'approver.name'
  | 'approver.role'
  | 'provider.name'
  | 'dates.delivery'
  | 'dates.signature';

export interface DeliveryField {
  key: DeliveryKey;
  /** null when absent or still the template placeholder. */
  value: string | null;
  /** Still the template placeholder, or optional, absent and not declared as not applying. */
  missing: boolean;
  /** The person declared that it does not apply (delivery.notApplicable). */
  notApplicable?: boolean;
}

/** GET /api/delivery; etag is the sha256 of handover.yaml. */
export interface DeliveryResponse {
  /** `fields` holds only what this delivery asks: an internal one has no client, approver or signature. */
  fields: DeliveryField[];
  etag: string;
}

// ---------------------------------------------------------------------------
// Decisiones de la entrega

export interface PlanPartInfo {
  state: PartState;
  missing: MissingDatum[];
  /** Documents of the delivery that carry the gap while it is undecided. */
  documents: Array<{ type: string; title: string; written: boolean }>;
  /** Not a decision of this delivery (internal): the screen leaves it out. */
  skipped?: true;
}

/** GET /api/plan; etag is the sha256 of handover.yaml. */
export interface PlanResponse {
  etag: string;
  plan: Plan;
  parts: Record<PlanPart, PlanPartInfo>;
  /** Stored in delivery.contacts. */
  supportContact: { name: string; phone: string; email: string } | null;
  /** Stored in delivery.environments, in the entry flagged temporary. */
  temporaryUrl: string | null;
  /** What the repository has, to offer the fitting destinations first. */
  hints: { docker: boolean; mobile: boolean };
  /** External services that the extracted environment variables suggest. */
  suggestedAccounts: string[];
  /** Role names of the application, to list who tests each one. */
  roles: string[];
  /** Only after changing the destination: titles of the written documents that got a note to be revised. */
  revise?: string[];
}

/** PATCH /api/plan with If-Match: one part; 'unknown' means «todavía no lo sé». */
export interface PlanUpdate {
  part: PlanPart;
  value: unknown;
}

/** PATCH /api/delivery with If-Match: only the DeliveryKey fields; null or '' puts the placeholder back. */
export interface DeliveryUpdate {
  /** Optional fields that do not apply: their key is removed from handover.yaml and stops counting as missing. */
  notApplicable?: DeliveryKey[];
  values: Partial<Record<DeliveryKey, string | null>>;
}

// ---------------------------------------------------------------------------
// Actividad

/** GET /api/activity: package files changed in the last minutes by something other than this interface. */
export interface ActivityResponse {
  /** Time of the latest such change; null when there is none. */
  at: string | null;
  /** What changed, in words ("Manual de usuario", "hallazgos"). */
  changes: string[];
  /** How long a change counts as recent. */
  windowMs: number;
}

// ---------------------------------------------------------------------------
// Evidencia visual

export interface EvidenceItem {
  kind: 'capture' | 'diagram';
  document: string;
  /** Path relative to the package dir. */
  file: string;
  /** GET /api/asset?path=<file> serves the image. */
  url: string;
  state: Freshness;
  /** Capture recipe name, or diagram source file. */
  source: string | null;
  /** Image present in the folder but not used by any document. */
  orphan: boolean;
  /** Used in the document but without a recapture recipe (captures only). */
  missingRecipe: boolean;
  width: number | null;
  height: number | null;
  /** Where the documents use the image, with the figure caption. */
  usedIn: Array<{ document: string; file: string; line: number; caption: string | null }>;
  /** Diagrams: path of the source file relative to the package dir, and its text (first 20 000 chars). */
  sourceFile: string | null;
  sourceText: string | null;
}

export interface EvidenceResponse {
  items: EvidenceItem[];
}

// ---------------------------------------------------------------------------
// Datos y licencias

export interface DataPage<T> {
  total: number;
  page: number;
  pageSize: number;
  rows: T[];
  /** sha256 of the notes file the rows' editable fields live in (If-Match for PATCH /api/notes/:kind). */
  notesEtag: string | null;
  /**
   * Dependencies only: production packages whose license could not be read, one group per vendor (filtered by `q`,
   * not paginated). With `attention=1` those packages are not listed again in `rows` for their license.
   */
  licenseGroups?: LicenseGroup[];
}

/**
 * PATCH /api/notes/dependencies with If-Match, license form: records `licenses[key]`. `key` is a package name,
 * `name@version` or the pattern of a LicenseGroup; anything else is rejected.
 */
export interface LicenseUpdate {
  key: string;
  license: string;
  source: string;
}

// ---------------------------------------------------------------------------
// Herramientas

/** 'required' and 'used' are needed by this delivery; 'recommended' improves it; 'unused' plays no part. */
export type ToolNeed = 'required' | 'used' | 'recommended' | 'unused';

export interface ToolStatus {
  id: 'kit' | 'node' | 'git' | 'pdf' | 'chromium' | 'drawio' | 'adb' | 'docker';
  name: string;
  ready: boolean;
  /** What the tool is for. */
  purpose: string;
  need: ToolNeed;
  /** Why this delivery needs it, or why it does not. */
  reason: string;
  location: string | null;
  version: string | null;
  /** How to install it when missing; never run by the server. */
  install: Array<{ where: string; command: string }>;
  /** Extra note shown with a missing tool. */
  hint: string | null;
}

/** GET /api/tools (`?refresh=1` probes again). */
export interface ToolsResponse {
  checkedAt: string;
  tools: ToolStatus[];
}

/** How to run the kit on this machine, for the agent brief. */
export interface KitInfo {
  version: string;
  /** `handover` when the same version is on PATH; otherwise `node "<kit>/dist/cli.js"`. */
  command: string;
  onPath: boolean;
  /** Absolute path of the kit's bundled skills, when present. */
  skillsDir: string | null;
}

export interface DependencyRow {
  /** Key used in notes/dependencies.yaml. */
  key: string;
  name: string;
  version: string;
  ecosystem: string | null;
  scope: 'prod' | 'dev';
  direct: boolean;
  license: string | null;
  noassertion: boolean;
  purpose: string | null;
}

export interface TableRow {
  key: string;
  name: string;
  group: string | null;
  columns: number;
  description: string | null;
  undocumented: boolean;
}

export interface EndpointRow {
  key: string;
  method: string;
  path: string;
  tag: string | null;
  summary: string | null;
}

export type NotesKind = 'dependencies' | 'schema' | 'api';

/** PATCH /api/notes/:kind with If-Match: one editable text field of one row. */
export interface NotesUpdate {
  key: string;
  field: 'purpose' | 'description' | 'summary';
  value: string | null;
}

// ---------------------------------------------------------------------------
// Expediente (lector de documentos)

export interface OutlineEntry {
  level: 2 | 3 | 4;
  text: string;
  anchor: string;
}

export interface DocumentLintIssue {
  line: number | null;
  file: string | null;
  rule: string;
  severity: 'error' | 'warning';
  message: string;
  /** A hole that is not the document's text: a delivery datum or a decision the person still owes. */
  origin?: DocumentGapOrigin;
}

/**
 * Delivery fields are DeliveryKey values; a datum the form does not cover keeps its path in handover.yaml.
 * `cover`: printed on the cover of the Word file, which the text view does not show.
 */
export type DocumentGapOrigin = { kind: 'delivery'; fields: string[]; cover?: boolean } | { kind: 'plan'; part: PlanPart };

export interface DocumentView {
  type: string;
  code: string | null;
  title: string;
  version: string;
  status: DocumentStatus;
  outline: OutlineEntry[];
  /** Resolved document (variables, blocks and refs expanded) rendered to sanitized HTML; images via /api/asset. */
  html: string;
  lint: DocumentLintIssue[];
  build: Freshness;
  /** Stale only because delivery data changed. */
  staleByData?: boolean;
  /** GET /api/asset?path= of the PDF and the Word file, when built. */
  pdfUrl: string | null;
  docxUrl: string | null;
  /** Loose images of the drawings (visual guide), offered as downloads. */
  images?: Array<{ name: string; url: string }>;
}

// ---------------------------------------------------------------------------
// Aceptación y acta

export type CaseResult = 'pending' | 'pass' | 'fail' | 'na';

export interface AcceptanceCase {
  /** PA-001 */
  id: string;
  /** Section heading of the case table in pruebas-aceptacion (e.g. "5.1 Acceso y sesión"). */
  group: string;
  /** Objective text without the priority prefix. */
  objective: string;
  critical: boolean;
  steps: string | null;
  expected: string | null;
  /** From acceptance.yaml; 'pending' when not recorded. */
  result: CaseResult;
  actual: string | null;
  tester: string | null;
  /** ISO date. */
  date: string | null;
  evidence: string | null;
  /** OBS ids linked to this case. */
  observations: string[];
}

export interface AcceptanceObservation {
  /** OBS-001 */
  id: string;
  caseId: string;
  description: string;
  severity: 'critical' | 'medium' | 'low';
  action: string | null;
  status: 'open' | 'resolved';
  /** Finding id when it was promoted to findings.yaml. */
  finding: string | null;
}

export interface AcceptanceTotals {
  total: number;
  critical: number;
  pass: number;
  fail: number;
  na: number;
  pending: number;
  criticalPass: number;
  criticalFail: number;
}

export interface FinalCheckIssue {
  rule: string;
  document: string | null;
  message: string;
  hint: string | null;
}

export interface AcceptanceResponse {
  /** false when the package has no pruebas-aceptacion document or it has no PA-### cases yet. */
  available: boolean;
  cases: AcceptanceCase[];
  observations: AcceptanceObservation[];
  totals: AcceptanceTotals;
  /** All critical cases pass, no critical observation open. */
  criterionMet: boolean;
  /** sha256 of acceptance.yaml; null when it does not exist yet. */
  etag: string | null;
  /** What `handover check --final` would report (errors only), so the acta screen can show readiness. */
  finalCheck: FinalCheckIssue[];
}

/** The three mutations answer with the whole AcceptanceResponse (and its new etag in the ETag header); 409 carries the current one in `current`. A missing acceptance.yaml needs no If-Match. */

/** PATCH /api/acceptance/cases/:id with If-Match. */
export interface CaseUpdate {
  result?: CaseResult;
  actual?: string | null;
  tester?: string | null;
  date?: string | null;
  evidence?: string | null;
}

/** POST /api/acceptance/observations with If-Match; the server assigns the OBS id. */
export interface NewObservation {
  caseId: string;
  description: string;
  severity: 'critical' | 'medium' | 'low';
  action?: string | null;
}

/** PATCH /api/acceptance/observations/:id with If-Match. promote=true copies it to findings.yaml as a new finding (source: acceptance OBS id). */
export interface ObservationUpdate {
  status?: 'open' | 'resolved';
  action?: string | null;
  promote?: boolean;
}

export type TraceabilityCoverage = 'covered' | 'failed' | 'partial' | 'untested';

export interface TraceabilityFeatureView {
  id: string;
  feature: string;
  role: string | null;
  coverage: TraceabilityCoverage;
  cases: Array<{ id: string; critical: boolean; result: CaseResult }>;
  /** `document`: the additional manual the reference points to (absent: manual-usuario). */
  manual: Array<{ anchor: string | null; heading: string | null; missing: boolean; document?: string }>;
  findings: string[];
}

export interface TraceabilityInconsistencyView {
  kind: 'case-missing' | 'case-orphan' | 'inconsistent';
  message: string;
  fix: string | null;
}

export interface TraceabilityResponse {
  available: boolean;
  features: TraceabilityFeatureView[];
  inconsistencies: TraceabilityInconsistencyView[];
}

// ---------------------------------------------------------------------------
// Inicio: crear el paquete desde la interfaz

export interface SetupDocumentOption {
  type: string;
  title: string;
  /** Document code suffix (MU, MT, …). */
  code: string;
  /** Checked by default in the form. */
  recommended: boolean;
  /** Already in the package (always false when there is no package). */
  exists: boolean;
}

/** GET /api/setup: works with and without a package. Without one, every other /api route answers 409. */
export interface SetupResponse {
  hasPackage: boolean;
  /** Package dir relative to the repository, with forward slashes ("docs/handover"). */
  packageDir: string;
  repo: { name: string; isGit: boolean; branch: string | null; commit: string | null; dirty: boolean };
  /** Values detected in the repository to prefill the form. */
  suggested: { name: string; version: string; prefix: string };
  documents: SetupDocumentOption[];
  kit: KitInfo;
  /** Only when the repository has both a web and a mobile application: what was found. */
  apps?: { web: Array<{ dir: string; tech: string }>; mobile: Array<{ dir: string; tech: string }> };
  /** Served for an agent (`handover ui --agent`): the person goes back to the chat instead of copying the brief. */
  agent?: boolean;
}

/** POST /api/setup: creates the package (like `handover init` + `handover new` per document). 201 with SetupResponse, 409 when it already exists. */
export interface SetupRequest {
  name: string;
  version: string;
  client: string | null;
  /** 2 to 6 uppercase letters or digits. */
  prefix: string;
  documents: string[];
  /** View of the user manual (absent: computer). */
  view?: ManualView;
  /** One user manual per application (1 or 2), with their titles; absent: a single manual. */
  manuals?: Array<{ app: 'web' | 'mobile'; title: string }>;
}

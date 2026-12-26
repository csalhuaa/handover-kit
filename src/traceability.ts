import {
  buildAcceptanceView,
  extractCaseTraceability,
  loadAcceptance,
  type AcceptanceData,
  type CaseTraceDef,
} from './acceptance.js';
import { loadDocumentSource } from './document.js';
import { isUserManual, type LoadedPackage } from './manifest.js';
import { parseManual, type BlockNode } from './manual/parse.js';
import type { CaseResult } from './ui/contract.js';

export const FEATURE_ID_RE = /^CP-\d+$/;
const FEATURE_ID_FIND_RE = /\bCP-\d+\b/g;
const SECTION_4_RE = /^4(?:[.)]|\s|$)/;
const FEATURE_HEADER_RE = /^(caracter[ií]stica(?:\s+a\s+probar)?|feature)\b/i;
const ROLE_HEADER_RE = /^(rol|role)\b/i;
const TRACE_HEADER_RE = /^(trazabilidad|traceability)\b/i;
const CASES_HEADER_RE = /^(casos|cases)\b/i;
const PA_RANGE_RE = /\bPA-(\d+)\s+(?:a|to)\s+PA-(\d+)\b/gi;
const PA_SINGLE_RE = /\bPA-\d{3,}\b/g;
const MANUAL_REF_RE = /\{\{\s*ref:([\w-]+)#([\w-]+)\s*\}\}/g;
const APARTADO_REF_RE = /\b(?:apartado|section)\s+[«"“]([^»"”]+)[»"”]/gi;
const HEADING_NUM_PREFIX_RE = /^\d+(?:\.\d+)*\.?\s+/;
const PLACEHOLDER_RE = /<[^>]+>/;
const MAX_RANGE_SPAN = 500;

export type TraceCoverage = 'covered' | 'failed' | 'partial' | 'untested';

export interface FeatureDef {
  id: string;
  name: string;
  role: string | null;
  traceability: string | null;
  rawCases: string;
  /** Expanded PA-### ids listed in the Cases column (placeholders removed). */
  caseIds: string[];
  /** True when the Cases cell contains a template placeholder (e.g. "<PA-001>") and no real PA ids. */
  isTemplate: boolean;
}

export interface ManualRef {
  /** Anchor id for `{{ref:manual-usuario#anchor}}`, or null for title-only `apartado "X"` refs. */
  anchor: string | null;
  /** The additional user manual the reference points to; absent for `manual-usuario` (or a title no manual has). */
  document?: string;
  raw: string;
  heading: string | null;
  missing: boolean;
}

export interface TraceabilityCaseRef {
  id: string;
  critical: boolean;
  result: CaseResult;
}

export interface TraceabilityFeature {
  id: string;
  name: string;
  role: string | null;
  /** All PA-### ids listed in section 4 (after range expansion). */
  caseIds: string[];
  /** Extracted section-5 cases linked to this feature. */
  cases: TraceabilityCaseRef[];
  /** Resolved manual references from the feature and its cases; null when none are present. */
  manualRefs: ManualRef[] | null;
  /** Finding ids linked through observations of this feature's cases. */
  findingIds: string[];
  coverage: TraceCoverage;
}

export type TraceInconsistencyKind = 'case-missing' | 'case-orphan' | 'inconsistent';

export interface TraceInconsistency {
  kind: TraceInconsistencyKind;
  featureId?: string;
  caseId?: string;
}

export interface MissingManualRef {
  featureId?: string;
  caseId?: string;
  ref: ManualRef;
}

export interface TraceabilityMatrix {
  /** True when section 4 has at least one CP row. */
  hasFeatures: boolean;
  /** True when every CP row in section 4 uses template placeholders (e.g. "<PA-001>"). */
  isTemplate: boolean;
  features: TraceabilityFeature[];
  cases: TraceabilityCaseRef[];
  inconsistencies: TraceInconsistency[];
  missingManualRefs: MissingManualRef[];
}

export interface BuildTraceabilityOptions {
  /** Raw markdown of pruebas-aceptacion (pre-variable-expansion). */
  sourceMarkdown?: string;
  /** Pre-loaded acceptance record. */
  acceptance?: AcceptanceData | null;
}

/**
 * Expands PA ids from a section-4 Cases cell: comma-separated ids and ranges
 * ("PA-001 a PA-004" / "PA-001 to PA-004"). Ignores placeholder tokens like "<PA-001>".
 */
export function expandCaseIds(raw: string): string[] {
  const cleaned = raw.replace(/<[^>]*>/g, ' ');
  const ids: string[] = [];
  const seen = new Set<string>();
  const add = (id: string) => {
    if (!seen.has(id)) {
      seen.add(id);
      ids.push(id);
    }
  };

  // Replace ranges first so single-id matching does not duplicate endpoints.
  const withoutRanges = cleaned.replace(PA_RANGE_RE, (_full, a: string, b: string) => {
    const start = Number(a);
    const end = Number(b);
    const width = Math.max(3, a.length, b.length);
    if (Number.isFinite(start) && Number.isFinite(end) && start <= end && end - start <= MAX_RANGE_SPAN) {
      for (let n = start; n <= end; n++) {
        add(`PA-${String(n).padStart(width, '0')}`);
      }
      return ' ';
    }
    return ` PA-${a.padStart(width, '0')} PA-${b.padStart(width, '0')} `;
  });

  PA_SINGLE_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = PA_SINGLE_RE.exec(withoutRanges)) !== null) {
    add(m[0]);
  }
  return ids;
}

/** Extracts CP-## feature rows from section-4 tables of pruebas-aceptacion. */
export function extractFeatures(blocks: BlockNode[]): FeatureDef[] {
  const features: FeatureDef[] = [];
  const seen = new Set<string>();
  let inSection = false;
  for (const block of blocks) {
    if (block.type === 'heading' && block.level === 2) {
      inSection = SECTION_4_RE.test(block.text.trim());
      continue;
    }
    if (!inSection || block.type !== 'table') continue;
    const headers = block.headers.map((h) => h.raw.trim());
    const nameIdx = headers.findIndex((h) => FEATURE_HEADER_RE.test(h));
    const roleIdx = headers.findIndex((h) => ROLE_HEADER_RE.test(h));
    const traceIdx = headers.findIndex((h) => TRACE_HEADER_RE.test(h));
    const casesIdx = headers.findIndex((h) => CASES_HEADER_RE.test(h));
    const cell = (row: typeof block.rows[number], idx: number): string =>
      idx >= 0 ? (row[idx]?.raw ?? '').trim() : '';
    for (const row of block.rows) {
      const id = row[0]?.raw.trim() ?? '';
      if (!FEATURE_ID_RE.test(id) || seen.has(id)) continue;
      seen.add(id);
      const rawCases = cell(row, casesIdx);
      const caseIds = expandCaseIds(rawCases);
      const role = cell(row, roleIdx) || null;
      const traceability = cell(row, traceIdx) || null;
      features.push({
        id,
        name: cell(row, nameIdx),
        role,
        traceability,
        rawCases,
        caseIds,
        isTemplate: caseIds.length === 0 && PLACEHOLDER_RE.test(rawCases),
      });
    }
  }
  return features;
}

function normalizeTitle(text: string): string {
  return text.trim().replace(/\s+/g, ' ').toLowerCase();
}

interface HeadingIndex {
  byAnchor: Map<string, string>;
  byTitle: Map<string, string>;
}

/** Headings of every user manual of the delivery, and the keys that are user manuals (in or out of it). */
interface ManualHeadingIndex {
  manuals: Map<string, HeadingIndex>;
  keys: Set<string>;
}

function loadManualHeadings(pkg: LoadedPackage): ManualHeadingIndex {
  return {
    manuals: new Map(pkg.documents.filter(isUserManual).map((d) => [d.type, loadHeadings(d)])),
    keys: new Set(['manual-usuario', ...[...pkg.documents, ...pkg.excluded].filter(isUserManual).map((d) => d.type)]),
  };
}

function loadHeadings(manualDoc: LoadedPackage['documents'][number]): HeadingIndex {
  const byAnchor = new Map<string, string>();
  const byTitle = new Map<string, string>();
  const src = loadDocumentSource(manualDoc.dir, manualDoc.relDir);
  if (!src) return { byAnchor, byTitle };
  for (const block of parseManual(src.markdown).blocks) {
    if (block.type !== 'heading') continue;
    const text = block.text.trim();
    if (block.anchor && !byAnchor.has(block.anchor)) {
      byAnchor.set(block.anchor, text);
    }
    const fullKey = normalizeTitle(text);
    if (!byTitle.has(fullKey)) byTitle.set(fullKey, text);
    const bare = text.replace(HEADING_NUM_PREFIX_RE, '');
    const bareKey = normalizeTitle(bare);
    if (bareKey && !byTitle.has(bareKey)) byTitle.set(bareKey, text);
  }
  return { byAnchor, byTitle };
}

/** The `document` field of a reference: only for additional manuals; absent means the plain one. */
function other(key: string | undefined): { document?: string } {
  return key && key !== 'manual-usuario' ? { document: key } : {};
}

function extractManualRefs(text: string | null, index: ManualHeadingIndex): ManualRef[] {
  if (!text) return [];
  const refs: ManualRef[] = [];
  const seen = new Set<string>();

  MANUAL_REF_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = MANUAL_REF_RE.exec(text)) !== null) {
    const [, document, anchor] = m;
    if (!index.keys.has(document)) continue;
    const key = `anchor:${document}#${anchor}`; // same anchor in two manuals: two references
    if (seen.has(key)) continue;
    seen.add(key);
    const heading = index.manuals.get(document)?.byAnchor.get(anchor) ?? null;
    refs.push({ anchor, ...other(document), raw: m[0], heading, missing: heading === null });
  }

  APARTADO_REF_RE.lastIndex = 0;
  while ((m = APARTADO_REF_RE.exec(text)) !== null) {
    const title = m[1].trim();
    if (!title || PLACEHOLDER_RE.test(title)) continue;
    const key = `title:${normalizeTitle(title)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const found = [...index.manuals].find(([, h]) => h.byTitle.has(normalizeTitle(title)));
    const heading = found?.[1].byTitle.get(normalizeTitle(title)) ?? null;
    refs.push({ anchor: null, ...other(found?.[0]), raw: m[0], heading, missing: heading === null });
  }

  return refs;
}

function extractFeatureIds(text: string | null): string[] {
  if (!text) return [];
  const ids: string[] = [];
  const seen = new Set<string>();
  FEATURE_ID_FIND_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = FEATURE_ID_FIND_RE.exec(text)) !== null) {
    if (!seen.has(m[0])) {
      seen.add(m[0]);
      ids.push(m[0]);
    }
  }
  return ids;
}

function computeCoverage(
  cases: TraceabilityCaseRef[],
  hasOpenCriticalObs: boolean,
): TraceCoverage {
  if (cases.length === 0) return 'untested';
  if (cases.some((c) => c.result === 'fail') || hasOpenCriticalObs) return 'failed';
  if (cases.some((c) => c.result === 'pending')) return 'partial';
  const criticalDone = cases
    .filter((c) => c.critical)
    .every((c) => c.result === 'pass' || c.result === 'na');
  return criticalDone ? 'covered' : 'failed';
}

function emptyMatrix(): TraceabilityMatrix {
  return {
    hasFeatures: false,
    isTemplate: false,
    features: [],
    cases: [],
    inconsistencies: [],
    missingManualRefs: [],
  };
}

/**
 * Builds the acceptance traceability matrix from the package's pruebas-aceptacion
 * document (sections 4 & 5), manual-usuario headings, acceptance.yaml and findings.yaml.
 */
export function buildTraceability(
  pkg: LoadedPackage,
  options: BuildTraceabilityOptions = {},
): TraceabilityMatrix {
  const acceptanceDoc = pkg.documents.find((d) => d.type === 'pruebas-aceptacion');
  let rawMarkdown = options.sourceMarkdown;
  if (rawMarkdown === undefined) {
    if (!acceptanceDoc) return emptyMatrix();
    const src = loadDocumentSource(acceptanceDoc.dir, acceptanceDoc.relDir);
    if (!src) return emptyMatrix();
    rawMarkdown = src.markdown;
  }

  const blocks = parseManual(rawMarkdown).blocks;
  const featureDefs = extractFeatures(blocks);
  const caseDefs: CaseTraceDef[] = extractCaseTraceability(blocks);

  let acceptanceData: AcceptanceData;
  if (options.acceptance !== undefined) {
    acceptanceData = options.acceptance ?? { cases: {}, observations: [] };
  } else {
    try {
      acceptanceData = loadAcceptance(pkg.dir).data;
    } catch {
      acceptanceData = { cases: {}, observations: [] };
    }
  }

  const view = buildAcceptanceView(caseDefs, acceptanceData);
  const caseRefById = new Map<string, TraceabilityCaseRef>();
  const allCaseRefs: TraceabilityCaseRef[] = view.cases.map((c) => {
    const ref: TraceabilityCaseRef = { id: c.id, critical: c.critical, result: c.result };
    caseRefById.set(c.id, ref);
    return ref;
  });

  const headingIndex = loadManualHeadings(pkg);
  const featureDefById = new Map(featureDefs.map((f) => [f.id, f]));
  const referencedCaseIds = new Set<string>();
  const inconsistencies: TraceInconsistency[] = [];
  const missingManualRefs: MissingManualRef[] = [];
  const seenMissingRef = new Set<string>();

  const recordMissingRef = (ref: ManualRef, featureId?: string, caseId?: string) => {
    const key = `${featureId ?? ''}|${caseId ?? ''}|${ref.anchor ? `${ref.document ?? ''}#${ref.anchor}` : ref.raw}`;
    if (seenMissingRef.has(key)) return;
    seenMissingRef.add(key);
    missingManualRefs.push({
      ...(featureId ? { featureId } : {}),
      ...(caseId ? { caseId } : {}),
      ref,
    });
  };

  const caseDefById = new Map(caseDefs.map((c) => [c.id, c]));

  const features: TraceabilityFeature[] = featureDefs.map((fDef) => {
    const cases: TraceabilityCaseRef[] = [];
    for (const paId of fDef.caseIds) {
      referencedCaseIds.add(paId);
      const ref = caseRefById.get(paId);
      if (ref) {
        cases.push(ref);
      } else {
        inconsistencies.push({ kind: 'case-missing', featureId: fDef.id, caseId: paId });
      }
    }

    const caseIdSet = new Set(cases.map((c) => c.id));
    const featureObs = view.observations.filter((o) => caseIdSet.has(o.caseId));
    const hasOpenCriticalObs = featureObs.some(
      (o) => o.severity === 'critical' && o.status === 'open',
    );
    const findingIds: string[] = [];
    const seenFindings = new Set<string>();
    for (const obs of featureObs) {
      if (obs.finding && !seenFindings.has(obs.finding)) {
        seenFindings.add(obs.finding);
        findingIds.push(obs.finding);
      }
    }

    const collectedRefs: ManualRef[] = [];
    const seenRefs = new Set<string>();
    const pushRefs = (list: ManualRef[]) => {
      for (const r of list) {
        const key = r.anchor ? `anchor:${r.document ?? ''}#${r.anchor}` : `title:${normalizeTitle(r.raw)}`;
        if (!seenRefs.has(key)) {
          seenRefs.add(key);
          collectedRefs.push(r);
        }
      }
    };
    pushRefs(extractManualRefs(fDef.traceability, headingIndex));
    for (const c of cases) {
      const cDef = caseDefById.get(c.id);
      if (cDef) pushRefs(extractManualRefs(cDef.traceability, headingIndex));
    }

    for (const r of collectedRefs) {
      if (r.missing) recordMissingRef(r, fDef.id);
    }

    return {
      id: fDef.id,
      name: fDef.name,
      role: fDef.role,
      caseIds: fDef.caseIds,
      cases,
      manualRefs: collectedRefs.length > 0 ? collectedRefs : null,
      findingIds,
      coverage: computeCoverage(cases, hasOpenCriticalObs),
    };
  });

  // Inconsistencies from section 5 cases: orphans & one-way CP references
  for (const cDef of caseDefs) {
    const isOrphan = !referencedCaseIds.has(cDef.id);
    if (isOrphan) {
      inconsistencies.push({ kind: 'case-orphan', caseId: cDef.id });
      for (const r of extractManualRefs(cDef.traceability, headingIndex)) {
        if (r.missing) recordMissingRef(r, undefined, cDef.id);
      }
    }
    for (const cpId of extractFeatureIds(cDef.traceability)) {
      const fDef = featureDefById.get(cpId);
      if (!fDef || !fDef.caseIds.includes(cDef.id)) {
        inconsistencies.push({ kind: 'inconsistent', featureId: cpId, caseId: cDef.id });
      }
    }
  }

  const hasFeatures = featureDefs.length > 0;
  const isTemplate = hasFeatures && featureDefs.every((f) => f.isTemplate);

  return {
    hasFeatures,
    isTemplate,
    features,
    cases: allCaseRefs,
    inconsistencies,
    missingManualRefs,
  };
}

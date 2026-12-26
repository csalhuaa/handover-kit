import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import YAML, { isMap, isSeq, YAMLMap, YAMLSeq } from 'yaml';
import { z } from 'zod';
import {
  AcceptanceError,
  acceptanceFileSchema,
  acceptancePath,
  buildAcceptanceView,
  loadAcceptance,
  OBSERVATION_SEVERITIES,
  OBSERVATION_STATUSES,
  parseAcceptanceText,
  sha256Buffer,
  type CaseDef,
  type LoadedAcceptance,
} from '../../acceptance.js';
import { prepareDocument, loadDocumentSource } from '../../document.js';
import { FINDINGS_FILENAME, loadFindings } from '../../findings.js';
import { getStrings } from '../../i18n.js';
import type { LoadedPackage } from '../../manifest.js';
import { normalizeEtag } from '../../review.js';
import { loadAllResults } from '../../results.js';
import { buildTraceability } from '../../traceability.js';
import type { AcceptanceResponse, ApiError, FinalCheckIssue, TraceabilityInconsistencyView, TraceabilityResponse } from '../contract.js';
import { appendFinding, FindingAppendError } from './findings.js';

export interface AcceptanceHttpResult {
  status: number;
  etag?: string;
  body: unknown;
  /** Areas that changed on disk (the server announces them to the clients). */
  changed?: Array<'acceptance' | 'findings'>;
}

const ACCEPTANCE_DOC_TYPE = 'pruebas-aceptacion';

/** Cases of section 5 of the acceptance document, read like build does (variables expanded). Empty without the document. */
export function loadAcceptanceCases(pkg: LoadedPackage): CaseDef[] {
  const doc = pkg.documents.find((d) => d.type === ACCEPTANCE_DOC_TYPE);
  if (!doc || pkg.mode !== 'manifest') return [];
  const source = loadDocumentSource(doc.dir, doc.relDir);
  if (!source) return [];
  const locale = pkg.config.locale;
  const safe = <T,>(fn: () => T, fallback: T): T => {
    try {
      return fn();
    } catch {
      return fallback;
    }
  };
  // Only the document text is needed: extracted data (schema, API, dependencies, facts) is skipped on purpose.
  return prepareDocument(pkg, doc, source, {
    findings: safe(() => loadFindings(path.join(pkg.dir, FINDINGS_FILENAME), locale), []),
    results: safe(() => loadAllResults(pkg.dir, locale), []),
    dependencies: null,
    schema: null,
    api: null,
    facts: null,
  }).acceptanceCases;
}

/** Acceptance is recorded, complete for the critical cases, and has no critical observation open. */
export function acceptanceCriterionMet(pkg: LoadedPackage): boolean {
  try {
    const loaded = loadAcceptance(pkg.dir);
    return loaded.exists && buildAcceptanceView(loadAcceptanceCases(pkg), loaded.data).criterionMet;
  } catch {
    return false;
  }
}

function toResponse(defs: CaseDef[], loaded: LoadedAcceptance, finalCheck: FinalCheckIssue[]): AcceptanceResponse {
  const view = buildAcceptanceView(defs, loaded.data);
  return {
    available: defs.length > 0,
    cases: view.cases,
    observations: view.observations,
    totals: view.totals,
    criterionMet: view.criterionMet,
    etag: loaded.etag,
    finalCheck,
  };
}

const errorBody = (error: string): ApiError => ({ error });

export function getAcceptanceResponse(pkg: LoadedPackage, finalCheck: FinalCheckIssue[]): AcceptanceHttpResult {
  let loaded: LoadedAcceptance;
  try {
    loaded = loadAcceptance(pkg.dir);
  } catch (err) {
    if (err instanceof AcceptanceError) return { status: 400, body: errorBody(err.message) };
    throw err;
  }
  const body = toResponse(loadAcceptanceCases(pkg), loaded, finalCheck);
  return { status: 200, ...(loaded.etag ? { etag: loaded.etag } : {}), body };
}

export function getTraceabilityResponse(pkg: LoadedPackage): AcceptanceHttpResult {
  const matrix = buildTraceability(pkg);
  const available = matrix.hasFeatures && !matrix.isTemplate;
  const c = getStrings(pkg.config.locale).check;
  const isEs = pkg.config.locale === 'es';
  const body: TraceabilityResponse = {
    available,
    features: available
      ? matrix.features.map((f) => ({
          id: f.id,
          feature: f.name,
          role: f.role,
          coverage: f.coverage,
          cases: f.cases.map((x) => ({ id: x.id, critical: x.critical, result: x.result })),
          manual: (f.manualRefs ?? []).map((r) => ({ anchor: r.anchor, heading: r.heading, missing: r.missing, ...(r.document ? { document: r.document } : {}) })),
          findings: f.findingIds,
        }))
      : [],
    inconsistencies: available
      ? matrix.inconsistencies.map((inc): TraceabilityInconsistencyView => {
          const fid = inc.featureId ?? '';
          const cid = inc.caseId ?? '';
          if (inc.kind === 'case-missing') {
            return {
              kind: inc.kind,
              message: c.traceCaseMissing(fid, cid),
              fix: isEs
                ? `Agrega ${cid} a la sección 5 de pruebas-aceptacion o quítalo de ${fid}.`
                : `Add ${cid} to section 5 of pruebas-aceptacion or remove it from ${fid}.`,
            };
          }
          if (inc.kind === 'case-orphan') {
            return {
              kind: inc.kind,
              message: c.traceCaseOrphan(cid),
              fix: isEs
                ? `Lista ${cid} en una característica CP-xx de la sección 4.`
                : `List ${cid} under a CP-xx feature in section 4.`,
            };
          }
          return {
            kind: inc.kind,
            message: c.traceInconsistent(cid, fid),
            fix: isEs
              ? `Alinea la columna Casos de ${fid} y la Trazabilidad de ${cid}.`
              : `Align the Cases column of ${fid} and the Traceability cell of ${cid}.`,
          };
        })
      : [],
  };
  return { status: 200, body };
}

// ---------------------------------------------------------------------------
// Writes: one YAML document edited in place (comments are kept) and renamed over the file.

function writeAtomic(file: string, content: string): string {
  const dir = path.dirname(file);
  const tmp = path.join(dir, `.acceptance.${process.pid}.${randomBytes(6).toString('hex')}.tmp`);
  try {
    fs.writeFileSync(tmp, content, 'utf8');
    fs.renameSync(tmp, file);
  } catch (err) {
    try {
      if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
    } catch {
      // ignore cleanup failure
    }
    throw err;
  }
  return sha256Buffer(Buffer.from(content, 'utf8'));
}

function ensureContainers(doc: YAML.Document): void {
  if (!isMap(doc.contents)) doc.contents = new YAMLMap() as never;
  const cases = doc.get('cases', true);
  if (!isMap(cases)) doc.set('cases', new YAMLMap());
  else if (cases.items.length === 0) cases.flow = false;
  const observations = doc.get('observations', true);
  if (!isSeq(observations)) doc.set('observations', new YAMLSeq());
  else if (observations.items.length === 0) observations.flow = false;
}

interface Loaded {
  pkg: LoadedPackage;
  defs: CaseDef[];
  loaded: LoadedAcceptance;
  doc: YAML.Document;
}

type Prepared = { ok: true; value: Loaded } | { ok: false; result: AcceptanceHttpResult };

/** Reads the record and checks If-Match. A file that does not exist yet needs no If-Match. */
function prepareWrite(pkg: LoadedPackage, finalCheck: FinalCheckIssue[], ifMatchHeader: string | undefined): Prepared {
  const ui = getStrings(pkg.config.locale).ui;
  let loaded: LoadedAcceptance;
  try {
    loaded = loadAcceptance(pkg.dir);
  } catch (err) {
    if (err instanceof AcceptanceError) return { ok: false, result: { status: 400, body: errorBody(err.message) } };
    throw err;
  }
  const defs = loadAcceptanceCases(pkg);
  if (loaded.exists) {
    const sent = normalizeEtag(ifMatchHeader);
    if (!sent || sent !== loaded.etag) {
      const body: ApiError = { error: ui.acceptanceConflict, current: toResponse(defs, loaded, finalCheck), etag: loaded.etag ?? undefined };
      return { ok: false, result: { status: 409, ...(loaded.etag ? { etag: loaded.etag } : {}), body } };
    }
  }
  const doc = loaded.exists ? parseAcceptanceText(loaded.raw, acceptancePath(pkg.dir)).doc : YAML.parseDocument('');
  ensureContainers(doc);
  return { ok: true, value: { pkg, defs, loaded, doc } };
}

/** Validates the edited document, writes it and answers with the new state of the record. */
function commit(w: Loaded, finalCheck: FinalCheckIssue[], status: number, changed: Array<'acceptance' | 'findings'> = ['acceptance']): AcceptanceHttpResult {
  const ui = getStrings(w.pkg.config.locale).ui;
  const parsed = acceptanceFileSchema.safeParse(w.doc.toJS());
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join('.') || '<root>'}: ${i.message}`).join('; ');
    return { status: 400, body: errorBody(ui.acceptanceInvalidBody(details)) };
  }
  const content = w.doc.toString({ lineWidth: 0 });
  const etag = writeAtomic(acceptancePath(w.pkg.dir), content);
  const loaded: LoadedAcceptance = { exists: true, etag, raw: content, data: parsed.data };
  return { status, etag, body: toResponse(w.defs, loaded, finalCheck), changed };
}

const invalidBody = (pkg: LoadedPackage, error: z.ZodError): AcceptanceHttpResult => ({
  status: 400,
  body: errorBody(
    getStrings(pkg.config.locale).ui.acceptanceInvalidBody(error.issues.map((i) => `${i.path.join('.') || '<root>'}: ${i.message}`).join('; ')),
  ),
});

const optionalText = z.string().nullable().optional();

const caseUpdateSchema = z
  .object({
    result: z.enum(['pending', 'pass', 'fail', 'na']).optional(),
    actual: optionalText,
    tester: optionalText,
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .nullable()
      .optional(),
    evidence: optionalText,
  })
  .strict();

function setOrDelete(doc: YAML.Document, yamlPath: Array<string | number>, value: string | null | undefined): void {
  if (value === undefined) return;
  if (value === null || value.trim() === '') doc.deleteIn(yamlPath);
  else doc.setIn(yamlPath, value);
}

export function patchCaseResponse(options: {
  pkg: LoadedPackage;
  id: string;
  payload: unknown;
  ifMatchHeader: string | undefined;
  finalCheck: FinalCheckIssue[];
}): AcceptanceHttpResult {
  const { pkg, id, payload, ifMatchHeader, finalCheck } = options;
  const ui = getStrings(pkg.config.locale).ui;
  const prep = prepareWrite(pkg, finalCheck, ifMatchHeader);
  if (!prep.ok) return prep.result;
  const w = prep.value;
  if (!w.defs.some((d) => d.id === id)) return { status: 404, body: errorBody(ui.acceptanceCaseNotFound(id)) };
  const parsed = caseUpdateSchema.safeParse(payload);
  if (!parsed.success) return invalidBody(pkg, parsed.error);
  const update = parsed.data;

  const at = (key: string): Array<string | number> => ['cases', id, key];
  if (!isMap(w.doc.getIn(['cases', id], true))) w.doc.setIn(['cases', id], new YAMLMap());
  if (update.result !== undefined) {
    if (update.result === 'pending') w.doc.deleteIn(at('result'));
    else w.doc.setIn(at('result'), update.result);
  }
  setOrDelete(w.doc, at('actual'), update.actual);
  setOrDelete(w.doc, at('tester'), update.tester);
  setOrDelete(w.doc, at('date'), update.date);
  setOrDelete(w.doc, at('evidence'), update.evidence);
  const record = w.doc.getIn(['cases', id], true);
  if (isMap(record) && record.items.length === 0) w.doc.deleteIn(['cases', id]);
  return commit(w, finalCheck, 200);
}

const newObservationSchema = z
  .object({
    caseId: z.string().regex(/^PA-\d{3,}$/),
    description: z.string().trim().min(1),
    severity: z.enum(OBSERVATION_SEVERITIES),
    action: optionalText,
  })
  .strict();

const observationUpdateSchema = z
  .object({
    status: z.enum(OBSERVATION_STATUSES).optional(),
    action: optionalText,
    promote: z.boolean().optional(),
  })
  .strict();

export function postObservationResponse(options: {
  pkg: LoadedPackage;
  payload: unknown;
  ifMatchHeader: string | undefined;
  finalCheck: FinalCheckIssue[];
}): AcceptanceHttpResult {
  const { pkg, payload, ifMatchHeader, finalCheck } = options;
  const ui = getStrings(pkg.config.locale).ui;
  const prep = prepareWrite(pkg, finalCheck, ifMatchHeader);
  if (!prep.ok) return prep.result;
  const w = prep.value;
  const parsed = newObservationSchema.safeParse(payload);
  if (!parsed.success) return invalidBody(pkg, parsed.error);
  const input = parsed.data;
  if (!w.defs.some((d) => d.id === input.caseId)) return { status: 404, body: errorBody(ui.acceptanceCaseNotFound(input.caseId)) };

  let max = 0;
  for (const o of w.loaded.data.observations) max = Math.max(max, Number(/^OBS-(\d+)$/.exec(o.id)?.[1] ?? 0));
  const id = `OBS-${String(max + 1).padStart(3, '0')}`;
  const action = input.action?.trim();
  w.doc.addIn(
    ['observations'],
    w.doc.createNode({
      id,
      case: input.caseId,
      description: input.description,
      severity: input.severity,
      ...(action ? { action } : {}),
      status: 'open',
    }),
  );
  return commit(w, finalCheck, 201);
}

const localDate = (d = new Date()): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const FINDING_SEVERITY = { critical: 'high', medium: 'medium', low: 'low' } as const;

export function patchObservationResponse(options: {
  pkg: LoadedPackage;
  id: string;
  payload: unknown;
  ifMatchHeader: string | undefined;
  finalCheck: FinalCheckIssue[];
}): AcceptanceHttpResult {
  const { pkg, id, payload, ifMatchHeader, finalCheck } = options;
  const ui = getStrings(pkg.config.locale).ui;
  const prep = prepareWrite(pkg, finalCheck, ifMatchHeader);
  if (!prep.ok) return prep.result;
  const w = prep.value;
  const idx = w.loaded.data.observations.findIndex((o) => o.id === id);
  if (idx === -1) return { status: 404, body: errorBody(ui.acceptanceObservationNotFound(id)) };
  const parsed = observationUpdateSchema.safeParse(payload);
  if (!parsed.success) return invalidBody(pkg, parsed.error);
  const update = parsed.data;
  const obs = w.loaded.data.observations[idx];

  let changed: Array<'acceptance' | 'findings'> = ['acceptance'];
  if (update.promote) {
    if (obs.finding) return { status: 400, body: errorBody(ui.acceptanceAlreadyPromoted(id, obs.finding)) };
    const def = w.defs.find((d) => d.id === obs.case);
    const record = w.loaded.data.cases[obs.case];
    const action = update.action !== undefined ? (update.action?.trim() ?? null) : (obs.action ?? null);
    try {
      const appended = appendFinding(pkg, {
        title: obs.description.split(/\r?\n/)[0].slice(0, 120),
        severity: FINDING_SEVERITY[obs.severity],
        where: `${ACCEPTANCE_DOC_TYPE} ${obs.case}${def ? ` (${def.group})` : ''}`,
        date: localDate(),
        ...(record?.tester ? { by: record.tester } : {}),
        note: ui.acceptancePromotedNote(obs.id, obs.case, action || null),
      });
      w.doc.setIn(['observations', idx, 'finding'], appended.id);
      changed = ['acceptance', 'findings'];
    } catch (err) {
      if (err instanceof FindingAppendError) return { status: 400, body: errorBody(ui.acceptanceInvalidBody(err.message)) };
      throw err;
    }
  }
  if (update.status !== undefined) w.doc.setIn(['observations', idx, 'status'], update.status);
  setOrDelete(w.doc, ['observations', idx, 'action'], update.action);
  return commit(w, finalCheck, 200, changed);
}

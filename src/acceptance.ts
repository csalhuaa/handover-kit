import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { z } from 'zod';
import type { BlockNode, InlineNode } from './manual/parse.js';
import type {
  AcceptanceCase,
  AcceptanceObservation,
  AcceptanceTotals,
  CaseResult,
} from './ui/contract.js';

/** Optional record of the acceptance execution, next to findings.yaml. */
export const ACCEPTANCE_FILENAME = 'acceptance.yaml';

export const CASE_ID_RE = /^PA-\d{3,}$/;
export const OBSERVATION_ID_RE = /^OBS-\d{3,}$/;
export const RECORDED_RESULTS = ['pass', 'fail', 'na'] as const;
export const OBSERVATION_SEVERITIES = ['critical', 'medium', 'low'] as const;
export const OBSERVATION_STATUSES = ['open', 'resolved'] as const;

const text = z.string().nullish().transform((v) => (v === null || v === undefined || v === '' ? undefined : v));
const dateText = z
  .union([z.string(), z.date().transform((d) => d.toISOString().slice(0, 10))])
  .nullish()
  .transform((v) => (v === null || v === undefined || v === '' ? undefined : v));

export const caseRecordSchema = z.object({
  result: z.enum(RECORDED_RESULTS).nullish().transform((v) => v ?? undefined),
  actual: text,
  tester: text,
  date: dateText,
  evidence: text,
});

export const observationRecordSchema = z.object({
  id: z.string().regex(OBSERVATION_ID_RE),
  case: z.string().regex(CASE_ID_RE),
  description: z.string().min(1),
  severity: z.enum(OBSERVATION_SEVERITIES),
  action: text,
  status: z.enum(OBSERVATION_STATUSES).default('open'),
  finding: z
    .string()
    .regex(/^H-\d{3,}$/)
    .nullish()
    .transform((v) => v ?? undefined),
});

export const acceptanceFileSchema = z
  .object({
    cases: z
      .record(z.string().regex(CASE_ID_RE), caseRecordSchema)
      .nullish()
      .transform((v) => v ?? {}),
    observations: z
      .array(observationRecordSchema)
      .nullish()
      .transform((v) => v ?? []),
  })
  .superRefine((file, ctx) => {
    const seen = new Set<string>();
    file.observations.forEach((o, idx) => {
      if (seen.has(o.id)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['observations', idx, 'id'], message: `duplicate id ${o.id}` });
      }
      seen.add(o.id);
    });
  });

export type CaseRecord = z.infer<typeof caseRecordSchema>;
export type ObservationRecord = z.infer<typeof observationRecordSchema>;
export type AcceptanceData = z.infer<typeof acceptanceFileSchema>;

export class AcceptanceError extends Error {
  constructor(
    public readonly acceptancePath: string,
    message: string,
  ) {
    super(`Invalid acceptance record (${acceptancePath}): ${message}`);
    this.name = 'AcceptanceError';
  }
}

export interface LoadedAcceptance {
  exists: boolean;
  /** sha256 of the file; null when it does not exist. */
  etag: string | null;
  raw: string;
  data: AcceptanceData;
}

export function sha256Buffer(buf: Buffer | string): string {
  return createHash('sha256').update(buf).digest('hex');
}

export function acceptancePath(pkgDir: string): string {
  return path.join(path.resolve(pkgDir), ACCEPTANCE_FILENAME);
}

/** Parses the YAML text; throws AcceptanceError when it is not valid. */
export function parseAcceptanceText(raw: string, filePath: string): { doc: YAML.Document; data: AcceptanceData } {
  const doc = YAML.parseDocument(raw);
  if (doc.errors.length > 0) {
    throw new AcceptanceError(filePath, doc.errors.map((e) => e.message).join('; '));
  }
  const parsed = acceptanceFileSchema.safeParse(doc.toJS() ?? {});
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join('.') || '<root>'}: ${i.message}`).join('; ');
    throw new AcceptanceError(filePath, details);
  }
  return { doc, data: parsed.data };
}

/** Reads acceptance.yaml; a missing file is an empty record. */
export function loadAcceptance(pkgDir: string): LoadedAcceptance {
  const file = acceptancePath(pkgDir);
  if (!fs.existsSync(file)) {
    return { exists: false, etag: null, raw: '', data: { cases: {}, observations: [] } };
  }
  const buf = fs.readFileSync(file);
  const raw = buf.toString('utf8');
  const { data } = parseAcceptanceText(raw, file);
  return { exists: true, etag: sha256Buffer(buf), raw, data };
}

// ---------------------------------------------------------------------------
// Cases of the pruebas-aceptacion document

export interface CaseDef {
  id: string;
  group: string;
  objective: string;
  critical: boolean;
  steps: string | null;
  expected: string | null;
}

export interface CaseTraceDef extends CaseDef {
  traceability: string | null;
}

const SECTION_5_RE = /^5(?:[.)]|\s|$)/;
const PRIORITY_RE = /^\*{0,2}(Critical|Cr[ií]tic[oa]|Normal)\b\*{0,2}\s*[.:]?\*{0,2}\s*/i;
const STEPS_HEADER_RE = /^(pasos|steps)$/i;
const EXPECTED_HEADER_RE = /^(resultado esperado|expected result)$/i;
const TRACE_HEADER_RE = /^(trazabilidad|traceability)\b/i;
/** A case written as a heading: "PA-001 — Title" (hyphen, dash or colon). */
const CASE_HEADING_RE = /^\**(PA-\d{3,})\**(?:\s*[-\u2013\u2014:]\s*(.*))?$/;

type CaseField = 'priority' | 'traceability' | 'preconditions' | 'steps' | 'expected' | 'objective';

const FIELD_LABELS: Record<string, CaseField> = {
  prioridad: 'priority',
  priority: 'priority',
  trazabilidad: 'traceability',
  traceability: 'traceability',
  precondiciones: 'preconditions',
  preconditions: 'preconditions',
  pasos: 'steps',
  steps: 'steps',
  'resultado esperado': 'expected',
  'expected result': 'expected',
  objetivo: 'objective',
  objective: 'objective',
};

type Fields = Partial<Record<CaseField, string[]>>;

interface ScannedCase {
  def: CaseDef;
  traceability: string | null;
}

const plainText = (inlines: InlineNode[]): string => inlines.map((n) => n.text).join('').trim();

/** "**Label:** value" at the start of a list item; null when it has no bold label. */
function labelledItem(inlines: InlineNode[]): { label: string; value: string } | null {
  const [first, ...rest] = inlines;
  if (first?.type !== 'bold') return null;
  let label = first.text.trim();
  let value = plainText(rest);
  if (label.endsWith(':')) label = label.slice(0, -1);
  else if (value.startsWith(':')) value = value.slice(1).trim();
  else return null;
  return { label: label.trim().toLowerCase(), value };
}

/** Copies the fields collected under a case heading into the same model a table row produces. */
function fillCase(target: ScannedCase, fields: Fields): void {
  const value = (field: CaseField, separator: string): string | null => fields[field]?.join(separator).trim() || null;
  const priority = PRIORITY_RE.exec(value('priority', ' ') ?? '');
  target.def.critical = priority ? /^\*{0,2}(Cr|Critical)/i.test(priority[0]) : false;
  target.def.objective ||= value('objective', ' ') ?? '';
  // One step per line, numbered like a table cell ("1. ... 2. ...").
  target.def.steps = value('steps', '\n');
  target.def.expected = value('expected', ' ');
  target.traceability = value('traceability', ' ');
}

/** Cases of section 5, written as table rows or as one heading per case with a list of fields. */
function scanSection5(blocks: BlockNode[]): ScannedCase[] {
  const found: ScannedCase[] = [];
  const seen = new Set<string>();
  let inSection = false;
  let group = '';

  // The case opened by the last case heading, while its fields are being read.
  let open: { target: ScannedCase; fields: Fields } | null = null;
  let field: CaseField | null = null;
  let numberedSteps = false;
  /** Source line where a wrapped continuation of the last list item would be. */
  let nextLine = 0;
  const close = () => {
    if (open) fillCase(open.target, open.fields);
    open = null;
    field = null;
  };
  const append = (text: string) => {
    if (open && field && text) (open.fields[field] ??= []).push(text);
  };

  for (const block of blocks) {
    if (block.type === 'heading') {
      close();
      if (block.level === 2) {
        inSection = SECTION_5_RE.test(block.text.trim());
        group = block.text.trim();
        continue;
      }
      if (!inSection) continue;
      const match = CASE_HEADING_RE.exec(block.text.trim());
      if (!match) {
        group = block.text.trim();
        continue;
      }
      const id = match[1];
      if (seen.has(id)) continue;
      seen.add(id);
      const objective = (match[2] ?? '').replace(/\*\*/g, '').trim();
      const target: ScannedCase = {
        def: { id, group, objective, critical: false, steps: null, expected: null },
        traceability: null,
      };
      found.push(target);
      open = { target, fields: {} };
      numberedSteps = false;
      continue;
    }
    if (!inSection) continue;

    if (open && block.type === 'list_item') {
      nextLine = block.line + 1;
      const labelled = block.level === 0 ? labelledItem(block.inlines) : null;
      const text = plainText(block.inlines);
      if (labelled) {
        field = FIELD_LABELS[labelled.label] ?? null;
        append(labelled.value);
      } else if (field !== 'steps') {
        append(text);
      } else if (block.ordered) {
        numberedSteps = true;
        append(`${block.number}. ${text}`);
      } else {
        // Under numbered steps a bullet is a detail of the step above; a bulleted list is numbered like them.
        append(numberedSteps ? `- ${text}` : `${(open.fields.steps?.length ?? 0) + 1}. ${text}`);
      }
      continue;
    }
    if (open && block.type === 'paragraph' && block.line === nextLine) {
      // A wrapped line belongs to the item above it, not to a line of its own.
      const lines = field ? open.fields[field] : undefined;
      if (lines?.length) lines[lines.length - 1] += ` ${plainText(block.inlines)}`;
      else append(plainText(block.inlines));
      continue;
    }
    if (open && block.type === 'code_block') {
      append(block.lines.join(' ').trim());
      continue;
    }
    if (block.type !== 'table') continue;
    const headers = block.headers.map((h) => h.raw.trim());
    const stepsIdx = headers.findIndex((h) => STEPS_HEADER_RE.test(h));
    const expectedIdx = headers.findIndex((h) => EXPECTED_HEADER_RE.test(h));
    const traceIdx = headers.findIndex((h) => TRACE_HEADER_RE.test(h));
    for (const row of block.rows) {
      const id = row[0]?.raw.trim() ?? '';
      if (!CASE_ID_RE.test(id) || seen.has(id)) continue;
      seen.add(id);
      const rawObjective = (row[1]?.raw ?? '').trim();
      const priority = PRIORITY_RE.exec(rawObjective);
      const critical = priority ? /^\*{0,2}(Cr|Critical)/i.test(priority[0]) : false;
      const cell = (idx: number): string | null => {
        const value = idx >= 0 ? (row[idx]?.raw ?? '').trim() : '';
        return value || null;
      };
      found.push({
        def: {
          id,
          group,
          objective: priority ? rawObjective.slice(priority[0].length).trim() : rawObjective,
          critical,
          steps: cell(stepsIdx),
          expected: cell(expectedIdx),
        },
        traceability: cell(traceIdx),
      });
    }
  }
  close();
  return found;
}

/**
 * Cases of the document: rows of the tables under section 5 whose first cell is a PA-### identifier,
 * and level 3/4 headings of that section that start with a PA-### identifier.
 * `blocks` are the blocks of the resolved document (variables expanded).
 */
export function extractAcceptanceCases(blocks: BlockNode[]): CaseDef[] {
  return scanSection5(blocks).map((r) => r.def);
}

/**
 * Cases of section 5 together with their raw Traceability cell (call on raw parsed blocks
 * when preserving `{{ref:manual-usuario#anchor}}` tokens matters).
 */
export function extractCaseTraceability(blocks: BlockNode[]): CaseTraceDef[] {
  return scanSection5(blocks).map((r) => ({ ...r.def, traceability: r.traceability }));
}

// ---------------------------------------------------------------------------
// Merge of the document and the record

export interface AcceptanceView {
  cases: AcceptanceCase[];
  observations: AcceptanceObservation[];
  totals: AcceptanceTotals;
  /** All critical cases are done (pass, or na with the reason recorded) and no critical observation is open. */
  criterionMet: boolean;
}

export function buildAcceptanceView(defs: CaseDef[], data: AcceptanceData): AcceptanceView {
  const observations: AcceptanceObservation[] = data.observations.map((o) => ({
    id: o.id,
    caseId: o.case,
    description: o.description,
    severity: o.severity,
    action: o.action ?? null,
    status: o.status,
    finding: o.finding ?? null,
  }));
  const cases: AcceptanceCase[] = defs.map((def) => {
    const rec = data.cases[def.id];
    const result: CaseResult = rec?.result ?? 'pending';
    return {
      id: def.id,
      group: def.group,
      objective: def.objective,
      critical: def.critical,
      steps: def.steps,
      expected: def.expected,
      result,
      actual: rec?.actual ?? null,
      tester: rec?.tester ?? null,
      date: rec?.date ?? null,
      evidence: rec?.evidence ?? null,
      observations: observations.filter((o) => o.caseId === def.id).map((o) => o.id),
    };
  });
  const totals: AcceptanceTotals = {
    total: cases.length,
    critical: cases.filter((c) => c.critical).length,
    pass: cases.filter((c) => c.result === 'pass').length,
    fail: cases.filter((c) => c.result === 'fail').length,
    na: cases.filter((c) => c.result === 'na').length,
    pending: cases.filter((c) => c.result === 'pending').length,
    criticalPass: cases.filter((c) => c.critical && c.result === 'pass').length,
    criticalFail: cases.filter((c) => c.critical && c.result === 'fail').length,
  };
  const criticalDone = cases.filter((c) => c.critical).every((c) => c.result === 'pass' || c.result === 'na');
  const criticalOpen = observations.some((o) => o.severity === 'critical' && o.status === 'open');
  return { cases, observations, totals, criterionMet: cases.length > 0 && criticalDone && !criticalOpen };
}

import fs from 'node:fs';
import path from 'node:path';
import YAML, { isNode, isSeq, LineCounter } from 'yaml';
import { z } from 'zod';
import type { Locale } from './config.js';
import { getStrings } from './i18n.js';

export const FINDINGS_FILENAME = 'findings.yaml';

export const FINDING_SEVERITIES = ['blocker', 'high', 'medium', 'low'] as const;
export const FINDING_STATUSES = ['open', 'fixed', 'accepted', 'rejected'] as const;

export type FindingSeverity = (typeof FINDING_SEVERITIES)[number];
export type FindingStatus = (typeof FINDING_STATUSES)[number];

const FINDING_ID_RE = /^H-\d{3,}$/;

const stringOrDateSchema = z.union([
  z.string().min(1),
  z.date().transform((d) => d.toISOString().slice(0, 10)),
]);

export function createFindingSchema(locale: Locale) {
  const v = getStrings(locale).findings.validation;
  return z
    .object({
      id: z.string().regex(FINDING_ID_RE, v.invalidId),
      legacyId: z.string().min(1).optional(),
      title: z.string().min(1),
      severity: z.enum(FINDING_SEVERITIES),
      where: z.string().min(1),
      found: z.object({
        date: stringOrDateSchema,
        by: z.string().min(1).optional(),
      }),
      status: z.enum(FINDING_STATUSES),
      fix: z
        .object({
          ref: z.string().min(1).optional(),
          commit: z
            .string({
              error: (issue) => (issue.input === undefined ? undefined : v.commitMustBeQuoted),
            })
            .min(1)
            .optional(),
        })
        .optional(),
      verified: z
        .object({
          date: stringOrDateSchema,
          method: z.string().min(1),
        })
        .optional(),
      note: z.string().optional(),
      /** The one way around it while it is open; documents cite it instead of writing their own. */
      workaround: z.string().min(1).optional(),
      /** Document types (or custom ids) that have to mention it. */
      affects: z.array(z.string().min(1)).optional(),
    })
    .superRefine((finding, ctx) => {
      if (finding.status === 'fixed') {
        if (!finding.fix) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['fix'],
            message: v.fixRequiredWhenFixed,
          });
        } else if (!finding.fix.commit) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['fix', 'commit'],
            message: v.fixCommitRequiredWhenFixed,
          });
        }
      }
    });
}

const defaultFindingSchema = createFindingSchema('es');
export type Finding = z.infer<typeof defaultFindingSchema>;

export interface FindingsSummary {
  total: number;
  open: number;
  fixed: number;
  accepted: number;
  rejected: number;
  openBySeverity: Record<FindingSeverity, number>;
}

export class FindingsError extends Error {
  constructor(
    public readonly findingsPath: string,
    message: string,
  ) {
    super(`Invalid findings (${findingsPath}): ${message}`);
    this.name = 'FindingsError';
  }
}

function getLineForPath(
  doc: YAML.Document,
  lineCounter: LineCounter,
  issuePath: Array<string | number>,
): number | undefined {
  for (let len = issuePath.length; len >= 0; len--) {
    const subPath = issuePath.slice(0, len);
    const node = subPath.length === 0 ? doc.contents : doc.getIn(subPath, true);
    if (isNode(node) && node.range) {
      return lineCounter.linePos(node.range[0]).line;
    }
  }
  return undefined;
}

export function loadFindings(findingsPath: string, locale: Locale = 'es'): Finding[] {
  const resolved = path.resolve(findingsPath);
  if (!fs.existsSync(resolved)) {
    return [];
  }

  const v = getStrings(locale).findings.validation;
  const content = fs.readFileSync(resolved, 'utf8');
  const lineCounter = new LineCounter();
  const doc = YAML.parseDocument(content, { lineCounter });

  if (doc.errors.length > 0) {
    const first = doc.errors[0];
    const line = first.linePos?.[0]?.line;
    throw new FindingsError(resolved, v.yamlParseError(first.message, line));
  }

  if (doc.contents === null) {
    return [];
  }

  if (!isSeq(doc.contents)) {
    throw new FindingsError(resolved, v.mustBeSequence);
  }

  const raw = doc.toJS();
  if (!Array.isArray(raw)) {
    throw new FindingsError(resolved, v.mustBeSequence);
  }

  const listSchema = z.array(createFindingSchema(locale)).superRefine((items, ctx) => {
    const seen = new Map<string, number | undefined>();
    items.forEach((item, idx) => {
      if (seen.has(item.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [idx, 'id'],
          message: v.duplicateId(item.id, seen.get(item.id)),
        });
      } else {
        const firstLine = getLineForPath(doc, lineCounter, [idx, 'id']);
        seen.set(item.id, firstLine);
      }
    });
  });

  const parsed = listSchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => {
        const line = getLineForPath(doc, lineCounter, issue.path as Array<string | number>);
        const field = issue.path.length > 0 ? issue.path.join('.') : '<root>';
        const prefix = line !== undefined ? `L${line} ` : '';
        return `  - ${prefix}${field}: ${issue.message}`;
      })
      .join('\n');
    throw new FindingsError(resolved, v.validationFailed(details));
  }

  return parsed.data;
}

export function summarizeFindings(findings: Finding[]): FindingsSummary {
  const summary: FindingsSummary = {
    total: findings.length,
    open: 0,
    fixed: 0,
    accepted: 0,
    rejected: 0,
    openBySeverity: {
      blocker: 0,
      high: 0,
      medium: 0,
      low: 0,
    },
  };

  for (const f of findings) {
    summary[f.status]++;
    if (f.status === 'open') {
      summary.openBySeverity[f.severity]++;
    }
  }

  return summary;
}

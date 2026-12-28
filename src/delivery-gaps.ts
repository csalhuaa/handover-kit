/**
 * Where a hole printed by a document comes from: a delivery datum nobody filled in (the person's, answered in the
 * delivery form) or text left in the document itself (the agent's). `check` and the document view share this rule.
 */
import fs from 'node:fs';
import path from 'node:path';
import { getStrings, planWords } from './i18n.js';
import { MARKER_CODES } from './manual/lint.js';
import type { LoadedPackage } from './manifest.js';
import type { ParsedManual } from './manual/parse.js';
import { undecidedDeliveryData } from './document.js';
import type { MissingDatum, PlanPart } from './plan.js';

/** An unfilled placeholder of handover.yaml and the field that holds it ("delivery.client.organization"). */
export interface DeliveryHole {
  field: string;
  placeholder: string;
}

export interface LintWarning {
  code: string;
  message: string;
  file?: string;
  line?: number;
}

export type GapOrigin = { kind: 'delivery'; fields: string[] } | { kind: 'plan'; part: PlanPart };

/** Fields the cover prints: they are in every document even when its text never cites them. */
const COVER_FIELDS = ['client.organization', 'provider.name', 'dates.delivery', 'approver.name', 'approver.role', 'product.name'].map((f) => `delivery.${f}`);

function sourceLine(pkgDir: string, at: { file?: string; line?: number }): string | null {
  if (!at.file || at.line === undefined) return null;
  try {
    return fs.readFileSync(path.join(pkgDir, at.file), 'utf8').split(/\r?\n/)[at.line - 1] ?? '';
  } catch {
    return null;
  }
}

const cites = (line: string, field: string): boolean => new RegExp(String.raw`\{\{\s*${field.replace(/^delivery\./, '').replace(/[.[\]]/g, '\\$&')}\s*\}\}`).test(line);

/** The origin of one lint warning; null when it is the document's own text. */
export function originOfWarning(pkg: LoadedPackage, warning: LintWarning, holes: DeliveryHole[]): GapOrigin | null {
  const locale = pkg.config.locale;
  if (warning.code === 'template-placeholder') {
    const same = holes.filter((h) => warning.message.includes(`"${h.placeholder}"`));
    if (same.length === 0) return null;
    const line = sourceLine(pkg.dir, warning) ?? '';
    if (same.some((h) => line.includes(h.placeholder))) return null;
    // Several fields share a placeholder (dates, roles): the variable cited on the line says which one. Text printed by
    // a block cites none, and then every candidate is named.
    const cited = same.filter((h) => cites(line, h.field));
    return { kind: 'delivery', fields: [...new Set((cited.length ? cited : same).map((h) => h.field))] };
  }
  if (warning.code !== MARKER_CODES.question) return null;
  const strings = getStrings(locale);
  const printed = (question: string): boolean =>
    warning.message === strings.lint.messages.openQuestion(question) && !(sourceLine(pkg.dir, warning) ?? '').includes(question);
  const datum = undecidedDeliveryData(pkg.manifest?.delivery).find((key) => printed(strings.plan.deliveryQuestions[key]));
  if (datum) return { kind: 'delivery', fields: [`delivery.${datum}`] };
  const { questions } = planWords(locale, pkg.manifest?.delivery.internal);
  const planned = (Object.keys(questions) as MissingDatum[]).find((key) => printed(questions[key]));
  return planned ? { kind: 'plan', part: planned.split('.')[0] as PlanPart } : null;
}

/** Unfilled delivery fields printed on the cover of a document. */
export function coverGaps(pkg: LoadedPackage, cover: ParsedManual['cover'], holes: DeliveryHole[]): string[] {
  const text = [pkg.config.organization, cover.subtitle, ...cover.metadata.map((m) => m.value)].join('\n');
  const internal = pkg.manifest?.delivery.internal === true;
  const fields = internal ? COVER_FIELDS.filter((f) => !/^delivery\.(client|approver)\./.test(f)) : COVER_FIELDS;
  return [...new Set(holes.filter((h) => fields.includes(h.field) && text.includes(h.placeholder)).map((h) => h.field))];
}

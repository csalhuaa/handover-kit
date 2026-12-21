import { buildEnvFacts, type EnvOccurrence } from './facts-env.js';
import type { EnvFact, EnvSource, FactsData, ServiceFact } from './facts-types.js';
import { matchesAnyGlob } from './facts-util.js';

/** Splits the value of `archivo=` / `file=` (comma separated globs or paths relative to the repository). */
export function parseFileGlobs(value: string | undefined): string[] {
  return (value ?? '').split(',').map((g) => g.trim()).filter(Boolean);
}

/** Compose files and env examples known to the extraction (what a file filter can select). */
export function knownDeclaringFiles(facts: FactsData): string[] {
  return [...new Set([...facts.source.composeFiles, ...facts.source.envFiles, ...facts.services.map((s) => s.file)])].sort();
}

/** Standing in for a value the extractor never stores (secrets): present, but not readable. */
const HIDDEN = '\u0000hidden';

function toOccurrence(fact: EnvFact, s: EnvSource): EnvOccurrence {
  const literal = s.valueId !== undefined ? (s.value ?? `\u0000v${s.valueId}`) : s.value;
  const o: EnvOccurrence = { name: fact.name, type: s.type, file: s.file, line: s.line };
  if (s.service) o.service = s.service;
  if (s.heuristic) o.heuristic = true;
  if (fact.secret) o.secretHint = true;
  if (s.requiredMarker) o.requiredMarker = true;
  if (s.interpolated) o.interpolated = true;
  if (s.fallback) o.fallbackInExpr = true;
  if (s.passthrough) o.passthrough = true;
  if (s.expr !== undefined) o.expr = s.expr;
  if (literal !== undefined) {
    if (s.type === 'env-file') o.example = literal;
    else o.literalDefault = literal;
  }
  if (s.hasValue && o.expr === undefined && literal === undefined && s.type !== 'env-file') o.expr = HIDDEN;
  return o;
}

/**
 * Restricts services and variables to the declaring files that match the globs and recomputes their
 * uncertainty on that subset: a service defined once in the selected files is no longer ambiguous because
 * another compose file also has it, and a variable is judged only by the selected compose and env files.
 */
export function filterFactsByFile(facts: FactsData, globs: string[]): Pick<FactsData, 'services' | 'env'> {
  const services: ServiceFact[] = facts.services
    .filter((s) => matchesAnyGlob(s.file, globs))
    .map((s) => ({ ...s }));
  const selectedFiles = new Set(services.map((s) => s.file));
  for (const s of services) {
    if (!s.mergeReason || !s.mergedWith) continue;
    if (s.mergedWith.some((f) => selectedFiles.has(f))) continue;
    s.reasons = s.reasons.filter((r) => r !== s.mergeReason);
    if (s.reasons.length === 0) {
      s.uncertain = false;
      s.uncertainFields = [];
    }
    delete s.mergedWith;
    delete s.mergeReason;
  }

  const fileServices = new Map<string, string[]>();
  for (const s of services) {
    for (const ef of s.envFiles) if (ef.resolved) fileServices.set(ef.resolved, [...(fileServices.get(ef.resolved) ?? []), s.name]);
  }
  const env: EnvFact[] = [];
  for (const f of facts.env) {
    const kept = f.sources.filter((s) => matchesAnyGlob(s.file, globs));
    if (kept.length === 0) continue;
    if (kept.length === f.sources.length) env.push(f);
    else env.push(...buildEnvFacts(kept.map((s) => toOccurrence(f, s)), fileServices));
  }
  return { services, env };
}

import { getFactsStrings } from './facts-i18n.js';
import { countUncertain, FactsError, loadFactsData, FACTS_REL_PATH } from './facts.js';
import { sameCodeTree } from './git.js';
import type { Locale } from './config.js';

export interface FactsCheckIssue {
  code: string;
  level: 'error' | 'warning';
  area: string;
  file: string;
  message: string;
}

export interface FactsCheckInput {
  packageDir: string;
  locale: Locale;
  /** A document uses [[VARIABLES]], [[SERVICIOS]], [[MIGRACIONES]], [[SCRIPTS]] or [[CAMBIOS]]. */
  usesFactsBlocks: boolean;
  final: boolean;
  repoDir: string;
  isGitRepo: boolean;
  deliveredFullSha: string | null;
  deliveredShortSha: string | null;
  resolveCommit: (sha: string) => Promise<string | null>;
}

/** Checks data/facts.json: missing, invalid, dirty, from another commit than the delivery, ambiguous facts. */
export async function checkFacts(input: FactsCheckInput): Promise<FactsCheckIssue[]> {
  const s = getFactsStrings(input.locale).check;
  const issues: FactsCheckIssue[] = [];
  const base = { area: 'facts', file: FACTS_REL_PATH };
  let data;
  try {
    data = loadFactsData(input.packageDir);
  } catch (err) {
    issues.push({ ...base, code: 'data-invalid', level: 'error', message: s.invalid(err instanceof FactsError ? err.message : String(err)) });
    return issues;
  }
  if (!data) {
    if (input.usesFactsBlocks) issues.push({ ...base, code: 'facts-missing', level: input.final ? 'error' : 'warning', message: s.missing });
    return issues;
  }
  if (data.dirty) issues.push({ ...base, code: 'data-dirty', level: 'error', message: s.dirty(data.dirtyFiles) });
  if (input.deliveredFullSha && input.deliveredShortSha) {
    const resolved = input.isGitRepo ? ((await input.resolveCommit(data.commit)) ?? data.commit.toLowerCase()) : data.commit.toLowerCase();
    if (resolved !== input.deliveredFullSha && !(input.isGitRepo && sameCodeTree(input.repoDir, resolved, input.deliveredFullSha, input.packageDir))) {
      issues.push({ ...base, code: 'data-commit-mismatch', level: 'error', message: s.commitMismatch(data.commit.slice(0, 7), input.deliveredShortSha) });
    }
  }
  const uncertain = countUncertain(data).total + data.source.problems.length;
  if (uncertain > 0 && input.usesFactsBlocks) issues.push({ ...base, code: 'facts-uncertain', level: 'warning', message: s.uncertain(uncertain) });
  return issues;
}

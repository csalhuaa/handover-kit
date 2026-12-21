import { sameCodeTree } from '../../git.js';
import type { LoadedPackage } from '../../manifest.js';
import { loadAllResults, MAX_STORED_FAILURES, ResultsError } from '../../results.js';
import type { ApiError, ResultsResponse, ResultSuiteView } from '../contract.js';

export interface ResultsHttpResult {
  status: number;
  body: unknown;
}

export function getResultsResponse(pkg: LoadedPackage, repoDir: string): ResultsHttpResult {
  const locale = pkg.config.locale;
  let results;
  try {
    results = loadAllResults(pkg.dir, locale);
  } catch (err) {
    if (err instanceof ResultsError) {
      return { status: 400, body: { error: err.message } satisfies ApiError };
    }
    throw err;
  }

  const deliveredCommit = pkg.manifest?.delivery.source?.commit ?? null;
  const suites: ResultSuiteView[] = results.map((r) => {
    const matchesDelivery =
      deliveredCommit && r.commit
        ? sameCodeTree(repoDir, r.commit, deliveredCommit, pkg.dir)
        : null;
    return {
      name: r.name,
      runner: r.runner ?? null,
      commit: r.commit || null,
      dirty: r.dirty,
      matchesDelivery,
      command: r.command ?? null,
      total: r.total,
      passed: r.passed,
      failed: r.failed,
      skipped: r.skipped,
      errors: r.suiteErrors ?? 0,
      durationMs: r.durationMs ?? r.runDurationMs ?? null,
      recordedAt: r.importedAt || r.startedAt || null,
      failures: (r.failures ?? []).slice(0, MAX_STORED_FAILURES),
    };
  });

  const body: ResultsResponse = { suites };
  return { status: 200, body };
}

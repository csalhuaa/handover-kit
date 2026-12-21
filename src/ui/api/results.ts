import fs from 'node:fs';
import path from 'node:path';
import { sameCodeTree } from '../../git.js';
import type { LoadedPackage } from '../../manifest.js';
import { loadAllResults, RESULTS_DIRNAME, ResultsError } from '../../results.js';
import type { ApiError, ResultsResponse, ResultSuiteView, TestFailure } from '../contract.js';

const MAX_FAILURES = 50;

export interface ResultsHttpResult {
  status: number;
  body: unknown;
}

function readCappedFailures(packageDir: string, suiteName: string): TestFailure[] {
  const filePath = path.join(packageDir, RESULTS_DIRNAME, `${suiteName}.json`);
  try {
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8')) as unknown;
    if (!raw || typeof raw !== 'object' || !Array.isArray((raw as { failures?: unknown }).failures)) {
      return [];
    }
    const out: TestFailure[] = [];
    for (const item of (raw as { failures: unknown[] }).failures) {
      if (out.length >= MAX_FAILURES) break;
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      out.push({
        suite: typeof rec.suite === 'string' ? rec.suite : suiteName,
        name: typeof rec.name === 'string' ? rec.name : '',
        message: typeof rec.message === 'string' ? rec.message : '',
      });
    }
    return out;
  } catch {
    return [];
  }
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
      failures: readCappedFailures(pkg.dir, r.name),
    };
  });

  const body: ResultsResponse = { suites };
  return { status: 200, body };
}

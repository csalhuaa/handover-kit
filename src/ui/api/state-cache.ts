import { checkPackage } from '../../check.js';
import type { Locale } from '../../config.js';
import { loadPackage, type LoadedPackage } from '../../manifest.js';
import { loadReviewFile } from '../../review.js';
import type { FinalCheckIssue, InboxResponse, ReviewItem, StateResponse } from '../contract.js';
import { acceptanceCriterionMet } from './acceptance.js';
import { buildInboxFromCheck } from './inbox.js';
import { buildStateResponse } from './state.js';

/** Everything the interface derives from the two full checks, computed once. */
export interface CheckBundle {
  state: StateResponse;
  inbox: InboxResponse;
  /** Errors of `check --final`, for the acta screen. */
  finalIssues: FinalCheckIssue[];
}

function safeLoadOpenReviews(pkgDir: string, locale: Locale, repoDir: string): ReviewItem[] {
  try {
    return loadReviewFile(pkgDir, locale, repoDir).items.filter((i) => i.status === 'open');
  } catch {
    return [];
  }
}

function finalIssuesOf(pkg: LoadedPackage, issues: Array<{ code: string; level: string; area: string; message: string; fix?: string }>): FinalCheckIssue[] {
  const docTypes = new Set(pkg.documents.map((d) => d.type));
  return issues
    .filter((i) => i.level === 'error')
    .map((i) => ({
      rule: i.code,
      document: docTypes.has(i.area) ? i.area : null,
      message: docTypes.has(i.area) ? i.message.replace(`[${i.area}] `, '') : i.message,
      hint: i.fix ?? null,
    }));
}

export async function computeCheckBundle(packageDir: string, repoDir: string): Promise<CheckBundle> {
  const pkg = loadPackage(packageDir);
  const [normalCheck, finalCheck] = await Promise.all([
    checkPackage({ pkg, final: false }),
    checkPackage({ pkg, final: true }),
  ]);
  const openReviews = safeLoadOpenReviews(pkg.dir, pkg.config.locale, repoDir);
  const inbox = buildInboxFromCheck(pkg, normalCheck, openReviews);
  const finalIssues = finalIssuesOf(pkg, finalCheck.issues);
  // An internal delivery without acceptance tests has no acceptance criterion to meet.
  const untested = pkg.manifest?.delivery.internal === true && !pkg.documents.some((d) => d.type === 'pruebas-aceptacion');
  const readyToSign = finalIssues.length === 0 && (untested || acceptanceCriterionMet(pkg));
  const state = await buildStateResponse({ pkg, repoDir, normalCheck, finalCheck, inbox, readyToSign });
  return { state, inbox, finalIssues };
}

export interface BundleCache {
  /** The last computed value right away (recomputing in the background when it is stale); the very first call waits for the computation. */
  get: () => Promise<CheckBundle>;
  /** Files changed: the value is stale from now on and the next request starts the recomputation. */
  invalidate: () => void;
  /** Starts the first computation without waiting for it. */
  warm: () => void;
  /** Stops refreshing and resolves once any computation in flight has ended (it may hold the package directory). */
  close: () => Promise<void>;
}

export interface BundleCacheOptions {
  /** A value older than this is served and recomputed in the background (changes the watcher cannot see, e.g. the working tree). */
  maxAgeMs?: number;
  /** Called when a background recomputation produced a different value, so connected clients can ask again. */
  onRefreshed?: () => void;
  now?: () => number;
}

const signature = (b: CheckBundle): string =>
  JSON.stringify({ ...b, state: { ...b.state, seal: { ...b.state.seal, checkedAt: '' } } });

/** Stale-while-revalidate cache of the last computed bundle. */
export function createBundleCache(compute: () => Promise<CheckBundle>, options: BundleCacheOptions = {}): BundleCache {
  const maxAgeMs = options.maxAgeMs ?? 30_000;
  const now = options.now ?? Date.now;
  let value: CheckBundle | null = null;
  let computedAt = 0;
  let dirty = false;
  let inflight: Promise<CheckBundle> | null = null;
  let closed = false;

  const run = (): Promise<CheckBundle> => {
    if (inflight) return inflight;
    dirty = false;
    const previous = value;
    const promise = compute().then((next) => {
      value = next;
      computedAt = now();
      return next;
    });
    inflight = promise;
    const finish = (): void => {
      if (inflight === promise) inflight = null;
      if (closed) return;
      if (dirty) {
        void run().catch(() => {});
      } else if (previous && value && signature(previous) !== signature(value)) {
        options.onRefreshed?.();
      }
    };
    promise.then(finish, finish);
    return promise;
  };

  return {
    get() {
      if (value) {
        if ((dirty || now() - computedAt > maxAgeMs) && !inflight) void run().catch(() => {});
        return Promise.resolve(value);
      }
      return run();
    },
    invalidate() {
      dirty = true; // recomputed on the next request, not before: nobody may be looking
    },
    warm() {
      if (!value && !inflight) void run().catch(() => {});
    },
    async close() {
      closed = true;
      if (inflight) await inflight.then(() => undefined, () => undefined);
    },
  };
}

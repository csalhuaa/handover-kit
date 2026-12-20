import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { API_REL_PATH, extractApi, loadApiData } from './api.js';
import { extractDependencies, loadDependenciesData, DEPENDENCIES_REL_PATH } from './dependencies.js';
import { readGitInfo, type GitInfo } from './git.js';
import { getStrings } from './i18n.js';
import type { LoadedPackage } from './manifest.js';
import { loadAllResults } from './results.js';
import { extractSchema, loadSchemaData, SCHEMA_REL_PATH } from './schema.js';

export const SYNC_EXTRACTORS = ['dependencies', 'schema', 'api'] as const;
export type SyncExtractor = (typeof SYNC_EXTRACTORS)[number];

export interface SyncDeps {
  /** Overrides the Docker availability probe (tests). */
  dockerAvailable?: () => boolean;
  /** Overrides the schema extractor (tests). */
  extractSchema?: typeof extractSchema;
}

export interface SyncOptions {
  pkg: LoadedPackage;
  only?: string[];
  skip?: string[];
  force?: boolean;
  dryRun?: boolean;
  log: (msg: string) => void;
  warn: (msg: string) => void;
  error: (msg: string) => void;
  deps?: SyncDeps;
}

type Status = 'up-to-date' | 'extracted' | 'skipped' | 'suggestion' | 'failed' | 'would-run';

interface StoredState {
  commit: string;
  dirty: boolean;
  dirtyFiles?: string[];
}

function defaultDockerAvailable(): boolean {
  const r = spawnSync('docker', ['version', '--format', '{{.Server.Version}}'], { timeout: 20_000, stdio: 'ignore' });
  return r.status === 0;
}

function sameState(data: StoredState, git: GitInfo): boolean {
  return (
    data.commit === git.commit &&
    data.dirty === git.dirty &&
    (data.dirtyFiles ?? []).join('\n') === (git.dirtyFiles ?? []).join('\n')
  );
}

function existingFile(repoDir: string, candidates: string[]): string | undefined {
  return candidates.find((c) => {
    try {
      return fs.statSync(path.join(repoDir, c)).isFile();
    } catch {
      return false;
    }
  });
}

function existingDir(repoDir: string, candidates: string[]): string | undefined {
  return candidates.find((c) => {
    try {
      return fs.statSync(path.join(repoDir, c)).isDirectory();
    } catch {
      return false;
    }
  });
}

function schemaHints(repoDir: string): string[] {
  const hints: string[] = [];
  const prisma = existingFile(repoDir, ['prisma/schema.prisma']);
  if (prisma) hints.push(prisma);
  const dir = existingDir(repoDir, ['prisma/migrations', 'migrations', 'db/migrations', 'database/migrations', 'supabase/migrations', 'src/migrations']);
  if (dir) hints.push(`${dir}/`);
  const cfg = existingFile(repoDir, [
    'knexfile.js', 'knexfile.ts', 'knexfile.cjs', 'knexfile.mjs',
    'drizzle.config.ts', 'drizzle.config.js', 'drizzle.config.mjs',
    'ormconfig.json', 'ormconfig.js', 'ormconfig.ts', '.sequelizerc',
    'src/data-source.ts', 'data-source.ts',
  ]);
  if (cfg) hints.push(cfg);
  return hints;
}

function schemaSnippet(hints: string[]): string {
  if (hints.includes('prisma/schema.prisma')) {
    return 'schema:\n  migrate: "npx prisma migrate deploy"\n  env:\n    DATABASE_URL: "{url}"';
  }
  return 'schema:\n  migrate: "<your migration command>"\n  env:\n    DATABASE_URL: "{url}"';
}

function apiCandidate(repoDir: string): string | undefined {
  const names = ['openapi', 'swagger'];
  const exts = ['json', 'yaml', 'yml'];
  const dirs = ['', 'docs/', 'doc/', 'api/', 'spec/', 'specs/'];
  const list = dirs.flatMap((d) => names.flatMap((n) => exts.map((e) => `${d}${n}.${e}`)));
  return existingFile(repoDir, list);
}

function resolveCommit(repoDir: string, ref: string): string | null {
  try {
    return execFileSync('git', ['rev-parse', '--verify', `${ref}^{commit}`], {
      cwd: repoDir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return null;
  }
}

export async function runSync(options: SyncOptions): Promise<number> {
  const { pkg } = options;
  const manifest = pkg.manifest!;
  const locale = pkg.config.locale;
  const t = getStrings(locale).sync;
  const packageDir = pkg.dir;
  const repoDir = path.resolve(packageDir, manifest.delivery.source?.repo ?? '../..');
  const only = options.only && options.only.length > 0 ? new Set(options.only) : null;
  const skip = new Set(options.skip ?? []);
  const dockerOk = options.deps?.dockerAvailable ?? defaultDockerAvailable;
  const schemaExtractor = options.deps?.extractSchema ?? extractSchema;

  const counts: Record<Status, number> = {
    'up-to-date': 0, extracted: 0, skipped: 0, suggestion: 0, failed: 0, 'would-run': 0,
  };
  const report = (status: Status, name: string, detail: string): void => {
    counts[status]++;
    const line = t.line[status](name, detail);
    if (status === 'failed') options.error(line);
    else options.log(line);
  };

  let git: GitInfo | null = null;
  try {
    git = readGitInfo(repoDir, locale, packageDir);
  } catch {
    git = null; // each extractor reports the git problem itself
  }

  const deliveredRef = manifest.delivery.source?.commit;
  const delivered = deliveredRef ? resolveCommit(repoDir, deliveredRef) : null;
  if (git && delivered && git.commit !== delivered) {
    options.warn(t.headNotDelivered(git.commit.slice(0, 7), delivered.slice(0, 7)));
  }

  /** Decides whether the stored data must be regenerated; returns the reason or null when fresh. */
  const staleReason = (load: () => StoredState | null): string | null => {
    if (options.force) return t.reason.forced;
    let data: StoredState | null;
    try {
      data = load();
    } catch (err) {
      return t.reason.invalid(err instanceof Error ? err.message : String(err));
    }
    if (!data) return t.reason.missing;
    if (!git) return t.reason.unknownRepoState;
    if (!sameState(data, git)) {
      const from = `${data.commit.slice(0, 7)}${data.dirty ? '+dirty' : ''}`;
      const to = `${git.commit.slice(0, 7)}${git.dirty ? '+dirty' : ''}`;
      return t.reason.changed(from, to);
    }
    return null;
  };

  const handle = async (
    name: SyncExtractor,
    reason: string | null,
    run: () => Promise<string> | string,
  ): Promise<void> => {
    if (reason === null) return report('up-to-date', name, '');
    if (options.dryRun) return report('would-run', name, reason);
    try {
      report('extracted', name, `${reason}; ${await run()}`);
    } catch (err) {
      report('failed', name, err instanceof Error ? err.message : String(err));
    }
  };

  const selected = (name: SyncExtractor): boolean => {
    if (only && !only.has(name)) return false;
    if (skip.has(name)) {
      report('skipped', name, t.reason.byFlag);
      return false;
    }
    return true;
  };

  // dependencies: safe and cheap, works without configuration.
  if (selected('dependencies')) {
    const hasData = fs.existsSync(path.join(packageDir, DEPENDENCIES_REL_PATH));
    const lock = existingFile(repoDir, ['pnpm-lock.yaml', 'package-lock.json', 'yarn.lock']);
    if (!manifest.dependencies && !hasData && !lock) {
      report('skipped', 'dependencies', t.reason.noLockfile);
    } else {
      await handle(
        'dependencies',
        staleReason(() => loadDependenciesData(packageDir, locale)),
        () => {
          const res = extractDependencies({
            packageDir,
            repoDir,
            locale,
            productName: manifest.delivery.product.name,
            productVersion: manifest.delivery.product.version,
            excludeWorkspaces: manifest.dependencies?.exclude,
          });
          return t.detail(res.data.commit, res.data.dirty);
        },
      );
    }
  }

  // schema: only when configured; never starts Docker without configuration.
  if (selected('schema')) {
    const cfg = manifest.schema;
    if (!cfg) {
      const hints = schemaHints(repoDir);
      if (hints.length > 0 && !fs.existsSync(path.join(packageDir, SCHEMA_REL_PATH))) {
        report('suggestion', 'schema', t.suggestSchema(hints, schemaSnippet(hints)));
      }
    } else {
      const reason = staleReason(() => loadSchemaData(packageDir, locale));
      if (reason !== null && !cfg.urlEnv && !dockerOk()) {
        report('skipped', 'schema', t.reason.dockerUnavailable);
      } else {
        await handle('schema', reason, () => {
          const { data } = schemaExtractor({
            packageDir,
            repoDir,
            config: cfg,
            locale,
            log: (m) => options.log(m),
          });
          return t.detail(data.commit, data.dirty);
        });
      }
    }
  }

  // api: only when configured.
  if (selected('api')) {
    const cfg = manifest.api;
    if (!cfg) {
      const found = apiCandidate(repoDir);
      if (found && !fs.existsSync(path.join(packageDir, API_REL_PATH))) {
        report('suggestion', 'api', t.suggestApi(found, `api:\n  openapi: ${found}`));
      }
    } else {
      await handle('api', staleReason(() => loadApiData(packageDir, locale)), async () => {
        const res = await extractApi({ packageDir, repoDir, config: cfg, locale });
        for (const ref of res.skippedRefs) options.warn(t.skippedRef(ref));
        return t.detail(res.data.commit, res.data.dirty);
      });
    }
  }

  // Stale test results: sync cannot regenerate them.
  if (deliveredRef) {
    let results: ReturnType<typeof loadAllResults> = [];
    try {
      results = loadAllResults(packageDir, locale);
    } catch {
      results = [];
    }
    for (const r of results) {
      const resolved = resolveCommit(repoDir, r.commit) ?? r.commit.toLowerCase();
      if (delivered && resolved !== delivered) {
        options.warn(
          t.staleResult(r.name, r.commit.slice(0, 7), delivered.slice(0, 7), `handover results import ${r.name} <archivo>`),
        );
      }
    }
  }

  options.log(t.summary(counts.extracted, counts['up-to-date'], counts.skipped, counts.suggestion, counts.failed, counts['would-run']));
  return counts.failed > 0 ? 1 : 0;
}

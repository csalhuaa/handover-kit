import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { API_REL_PATH, extractApi, loadApiData } from './api.js';
import { DependenciesError, extractDependencies, loadDependenciesData, mostlyUnlicensed, refreshSbomExports, DEPENDENCIES_REL_PATH } from './dependencies.js';
import { readGitInfo, sameCodeTree, type GitInfo } from './git.js';
import { FACTS_REL_PATH } from './facts-types.js';
import { countUncertain, extractFacts, loadFactsData } from './facts.js';
import { getStrings } from './i18n.js';
import type { LoadedPackage } from './manifest.js';
import { loadAllResults, runCommand } from './results.js';
import { detectSbomRecommendations, formatSbomRecommendations, resolveSbomCommand } from './sbom-hints.js';
import { extractSchema, loadSchemaData, schemaNeedsDocker, SCHEMA_REL_PATH } from './schema.js';

export const SYNC_EXTRACTORS = ['dependencies', 'schema', 'api', 'facts'] as const;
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

function sameState(data: StoredState, git: GitInfo, repoDir: string, packageDir: string): boolean {
  return (
    (data.commit === git.commit || sameCodeTree(repoDir, data.commit, git.commit, packageDir)) &&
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

const SCAN_SKIP = new Set(['node_modules', '.git', 'dist', 'build', 'coverage']);
const SCAN_MAX_DEPTH = 3;

/** Lists directories and files (relative, '/' separated) up to SCAN_MAX_DEPTH segments deep. */
function scanRepo(repoDir: string, packageDir: string): { dirs: string[]; files: string[] } {
  const dirs: string[] = [];
  const files: string[] = [];
  const pkgAbs = path.resolve(packageDir);
  const walk = (rel: string, depth: number): void => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(path.join(repoDir, rel), { withFileTypes: true });
    } catch {
      return;
    }
    entries.sort((x, y) => x.name.localeCompare(y.name));
    for (const e of entries) {
      const childRel = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) {
        if (SCAN_SKIP.has(e.name) || path.resolve(repoDir, childRel) === pkgAbs) continue;
        if (childRel === 'docs/handover') continue;
        dirs.push(childRel);
        if (depth + 1 < SCAN_MAX_DEPTH) walk(childRel, depth + 1);
      } else if (e.isFile()) {
        files.push(childRel);
      }
    }
  };
  walk('', 0);
  return { dirs, files };
}

const byDepth = (a: string, b: string): number =>
  a.split('/').length - b.split('/').length || a.localeCompare(b);

function schemaHints(repoDir: string, packageDir: string): string[] {
  const hints: string[] = [];
  const { dirs, files } = scanRepo(repoDir, packageDir);
  const prismaFiles = files.filter((f) => /(^|\/)prisma\/schema\.prisma$/.test(f)).sort(byDepth);
  const extra = existingFile(repoDir, ['prisma/schema.prisma']);
  if (extra && !prismaFiles.includes(extra)) prismaFiles.unshift(extra);
  hints.push(...prismaFiles);
  const migDirs = dirs
    .filter((d) => /(^|\/)migrations$/.test(d))
    .sort(byDepth);
  hints.push(...migDirs.map((d) => `${d}/`));
  const cfg = files
    .filter((f) =>
      /(^|\/)(knexfile\.(js|ts|cjs|mjs)|drizzle\.config\.(ts|js|mjs)|ormconfig\.(json|js|ts)|\.sequelizerc|data-source\.ts)$/.test(f),
    )
    .sort(byDepth)[0];
  if (cfg) hints.push(cfg);
  return hints;
}

/** Looks for a migration script in package.json and returns the command that runs it with the repo's package manager. */
export function detectMigrateCommand(repoDir: string): string | null {
  let scripts: Record<string, unknown>;
  try {
    const raw: unknown = JSON.parse(fs.readFileSync(path.join(repoDir, 'package.json'), 'utf8'));
    const found = raw && typeof raw === 'object' ? (raw as { scripts?: unknown }).scripts : undefined;
    if (!found || typeof found !== 'object' || Array.isArray(found)) return null;
    scripts = found as Record<string, unknown>;
  } catch {
    return null;
  }
  const names = Object.keys(scripts).filter((n) => typeof scripts[n] === 'string');
  const preferred = ['db:migrate', 'migrate', 'db:migrate:deploy', 'migrate:deploy', 'migrations:run', 'db:deploy'];
  const skip = /create|generate|new|dev|rollback|down|undo|reset|status|revert|seed/i;
  const name =
    preferred.find((n) => names.includes(n)) ??
    names.find((n) => /migrat/i.test(n) && !skip.test(n));
  if (!name) return null;
  if (fs.existsSync(path.join(repoDir, 'pnpm-lock.yaml'))) return `pnpm ${name}`;
  if (fs.existsSync(path.join(repoDir, 'yarn.lock'))) return `yarn ${name}`;
  return `npm run ${name}`;
}

function schemaSnippet(hints: string[], repoDir: string, locale: string): string {
  const env = '  env:\n    DATABASE_URL: "{url}"';
  const detected = detectMigrateCommand(repoDir);
  if (detected) return `schema:\n  migrate: "${detected}"\n${env}`;
  const prisma = hints.find((h) => h.endsWith('prisma/schema.prisma'));
  if (prisma) {
    const flag = prisma === 'prisma/schema.prisma' ? '' : ` --schema ${prisma}`;
    return `schema:\n  migrate: "npx prisma migrate deploy${flag}"\n${env}`;
  }
  const placeholder = locale === 'en' ? '<your migration command>' : '<su comando de migración>';
  return `schema:\n  migrate: "${placeholder}"\n${env}`;
}

function apiCandidate(repoDir: string, packageDir: string): string | undefined {
  const { files } = scanRepo(repoDir, packageDir);
  return files
    .filter((f) => /(^|\/)(openapi|swagger)\.(json|ya?ml)$/i.test(f))
    .sort(byDepth)[0];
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
  if (git && delivered && git.commit !== delivered && !sameCodeTree(repoDir, git.commit, delivered, packageDir)) {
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
    if (!sameState(data, git, repoDir, packageDir)) {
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
  const dependenciesSelected = selected('dependencies');
  if (dependenciesSelected) {
    const hasData = fs.existsSync(path.join(packageDir, DEPENDENCIES_REL_PATH));
    const lock = existingFile(repoDir, ['pnpm-lock.yaml', 'package-lock.json', 'yarn.lock']);
    const sbomCfg = manifest.dependencies?.sbom;
    const sbomFiles = sbomCfg === undefined ? [] : Array.isArray(sbomCfg) ? sbomCfg : [sbomCfg];
    const sbomCmdCfg = manifest.dependencies?.sbomCommand;
    const sbomCmd = sbomCmdCfg === undefined ? undefined : Array.isArray(sbomCmdCfg) ? sbomCmdCfg : [sbomCmdCfg];
    const dStrings = getStrings(locale).dependencies;
    const recs = !lock && sbomFiles.length === 0 && !hasData ? detectSbomRecommendations(repoDir) : [];
    if (!lock && sbomFiles.length === 0 && !hasData && recs.length > 0) {
      report('suggestion', 'dependencies', t.suggestSbom(formatSbomRecommendations(recs, locale)));
    } else if (!manifest.dependencies && !hasData && !lock) {
      report('skipped', 'dependencies', t.reason.noLockfile);
    } else {
      await handle(
        'dependencies',
        staleReason(() => loadDependenciesData(packageDir, locale)),
        async () => {
          if (sbomCmd && sbomFiles.length === 0) {
            throw new DependenciesError('dependencies.sbomCommand requires dependencies.sbom (the path of the file it writes).');
          }
          if (sbomCmd) {
            const shown = sbomCmd.length === 1 ? sbomCmd[0] : sbomCmd.join(' ');
            options.log(`dependencies: ${shown}`);
            const run = await runCommand(resolveSbomCommand(sbomCmd, repoDir), repoDir);
            if (run.error || run.exitCode !== 0) {
              throw new DependenciesError(
                dStrings.sbomCommandFailed(shown, run.error ? run.error.message : `exit ${run.exitCode}`),
              );
            }
          }
          for (const f of sbomFiles) {
            if (!fs.existsSync(path.resolve(repoDir, f))) throw new DependenciesError(dStrings.sbomFileMissing(f));
          }
          const res = extractDependencies({
            packageDir,
            repoDir,
            locale,
            productName: manifest.delivery.product.name,
            productVersion: manifest.delivery.product.version,
            excludeWorkspaces: manifest.dependencies?.exclude,
            sbomFiles,
            spdxPath: path.join(packageDir, 'data', 'sbom.spdx.json'),
            cyclonedxPath: path.join(packageDir, 'data', 'sbom.cdx.json'),
          });
          if (res.sbomWithoutGraph.length > 0) options.warn(dStrings.sbomNoGraphNotice(res.sbomWithoutGraph));
          if (res.summary.nodeModulesMissing && mostlyUnlicensed(res.data)) {
            options.warn(getStrings(locale).check.depsInstallHint);
          }
          return t.detail(res.data.commit, res.data.dirty);
        },
      );
    }
  }

  // Licenses recorded by hand since the last extraction also go into the delivered SBOM files.
  if (dependenciesSelected) {
    try {
      refreshSbomExports(packageDir, manifest.delivery.product, locale);
    } catch {
      // unreadable data is reported by the extraction above and by check
    }
  }

  // schema: only when configured; never starts Docker without configuration.
  if (selected('schema')) {
    const cfg = manifest.schema;
    if (!cfg) {
      const hints = schemaHints(repoDir, packageDir);
      if (hints.length > 0 && !fs.existsSync(path.join(packageDir, SCHEMA_REL_PATH))) {
        report('suggestion', 'schema', t.suggestSchema(hints, schemaSnippet(hints, repoDir, locale)));
      } else if (hints.length === 0) {
        options.log(t.noSchemaDetected);
      }
    } else {
      const reason = staleReason(() => loadSchemaData(packageDir, locale));
      if (reason !== null && schemaNeedsDocker(cfg) && !dockerOk()) {
        report('skipped', 'schema', t.reason.dockerUnavailable);
      } else {
        await handle('schema', reason, async () => {
          const { data } = await schemaExtractor({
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
      const found = apiCandidate(repoDir, packageDir);
      if (found && !fs.existsSync(path.join(packageDir, API_REL_PATH))) {
        report('suggestion', 'api', t.suggestApi(found, `api:\n  openapi: ${found}`));
      } else if (!found) {
        options.log(t.noApiDetected);
      }
    } else {
      await handle('api', staleReason(() => loadApiData(packageDir, locale)), async () => {
        const res = await extractApi({ packageDir, repoDir, config: cfg, locale });
        for (const ref of res.skippedRefs) options.warn(t.skippedRef(ref));
        return t.detail(res.data.commit, res.data.dirty);
      });
    }
  }

  // facts: literal repository facts (env, services, scripts, migrations, CI, changes); cheap, no configuration needed.
  if (selected('facts')) {
    await handle('facts', staleReason(() => loadFactsData(packageDir)), () => {
      const res = extractFacts({
        packageDir,
        repoDir,
        locale,
        config: manifest.facts,
        sourceCommit: deliveredRef,
        previousCommit: manifest.delivery.previousCommit,
      });
      const uncertain = countUncertain(res.data).total;
      if (uncertain > 0) options.warn(`facts: ${uncertain} hecho(s) ambiguo(s) se mostraran como [por confirmar] (vea ${FACTS_REL_PATH}; "handover extract facts" los lista).`);
      return t.detail(res.data.commit, res.data.dirty);
    });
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
      if (delivered && resolved !== delivered && !sameCodeTree(repoDir, resolved, delivered, packageDir)) {
        options.warn(
          t.staleResult(r.name, r.commit.slice(0, 7), delivered.slice(0, 7), `handover results import ${r.name} <archivo>`),
        );
      }
    }
  }

  options.log(t.summary(counts.extracted, counts['up-to-date'], counts.skipped, counts.suggestion, counts.failed, counts['would-run']));
  return counts.failed > 0 ? 1 : 0;
}

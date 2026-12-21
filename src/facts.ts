import fs from 'node:fs';
import path from 'node:path';
import type { Locale } from './config.js';
import { parseCompose, isComposeFile } from './facts-compose.js';
import { buildEnvFacts, isCodeFile, isEnvExampleFile, isSpringConfig, parseEnvFile, scanCodeEnv, scanSpringPlaceholders, type EnvOccurrence } from './facts-env.js';
import { collectChanges } from './facts-changes.js';
import { isGithubWorkflow, isGitlabCi, parseGithubWorkflow, parseGitlabCi } from './facts-ci.js';
import { collectMigrations } from './facts-migrations.js';
import { isJustfile, isMakefile, isPackageJson, isTaskfile, parseJustfile, parseMakefile, parsePackageScripts, parseTaskfile } from './facts-scripts.js';
import {
  factsDataSchema,
  FACTS_REL_PATH,
  type CiJob,
  type FactsData,
  type MigrationFact,
  type ScriptFact,
  type ServiceFact,
} from './facts-types.js';
import { listRepoFiles, markUncertain, matchesAnyGlob, readText } from './facts-util.js';
import { readGitInfo } from './git.js';
import type { FactsConfig } from './manifest.js';

export * from './facts-types.js';

export class FactsError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FactsError';
  }
}

export interface ExtractFactsOptions {
  packageDir: string;
  repoDir: string;
  locale: Locale;
  config?: Partial<FactsConfig>;
  /** `delivery.source.commit`: end of the changes range (HEAD when absent). */
  sourceCommit?: string;
  /** `delivery.previousCommit`: start of the changes range. */
  previousCommit?: string;
  extractedAt?: string;
}

/** Reads the repository once and returns the literal facts, each with file:line and its uncertainty. */
export function buildFacts(options: ExtractFactsOptions): FactsData {
  const { repoDir, packageDir } = options;
  const cfg = { codeEnv: true, migrations: [] as string[], exclude: [] as string[], compose: [] as string[], ...options.config };
  let git;
  try {
    git = readGitInfo(repoDir, options.locale, packageDir);
  } catch (err) {
    throw new FactsError(err instanceof Error ? err.message : String(err));
  }
  const { files } = listRepoFiles(repoDir, packageDir, cfg.exclude);
  const fileSet = new Set(files);
  const problems: string[] = [];
  const occurrences: EnvOccurrence[] = [];
  const services: ServiceFact[] = [];
  const scripts: ScriptFact[] = [];
  const ci: CiJob[] = [];
  const envFiles: string[] = [];
  const composeFiles: string[] = [];

  for (const rel of files) {
    const wanted =
      isEnvExampleFile(rel) || isComposeFile(rel) || isPackageJson(rel) || isMakefile(rel) || isJustfile(rel) || isTaskfile(rel) || isGithubWorkflow(rel) || isGitlabCi(rel) || (cfg.codeEnv && (isCodeFile(rel) || isSpringConfig(rel)));
    if (!wanted) continue;
    if (isComposeFile(rel) && cfg.compose.length > 0 && !matchesAnyGlob(rel, cfg.compose)) continue;
    const text = readText(repoDir, rel);
    if (text === null) {
      if (!isCodeFile(rel)) problems.push(`${rel}: no se pudo leer (binario, demasiado grande o ilegible)`);
      continue;
    }
    if (isEnvExampleFile(rel)) {
      envFiles.push(rel);
      occurrences.push(...parseEnvFile(text, rel));
    }
    if (isComposeFile(rel)) {
      const res = parseCompose(text, rel, fileSet);
      problems.push(...res.problems);
      if (res.problems.length === 0) composeFiles.push(rel);
      services.push(...res.services);
      occurrences.push(...res.occurrences);
    }
    if (isPackageJson(rel)) scripts.push(...parsePackageScripts(text, rel));
    if (isMakefile(rel)) scripts.push(...parseMakefile(text, rel));
    if (isJustfile(rel)) scripts.push(...parseJustfile(text, rel));
    if (isTaskfile(rel)) scripts.push(...parseTaskfile(text, rel));
    if (isGithubWorkflow(rel)) ci.push(...parseGithubWorkflow(text, rel));
    if (isGitlabCi(rel)) ci.push(...parseGitlabCi(text, rel));
    if (cfg.codeEnv && isCodeFile(rel)) occurrences.push(...scanCodeEnv(text, rel));
    if (cfg.codeEnv && isSpringConfig(rel)) occurrences.push(...scanSpringPlaceholders(text, rel));
  }

  // The same service name in several compose files: compose merges them, we do not.
  // (override files live in the same directory as the base file; other directories are separate stacks).
  const byName = new Map<string, ServiceFact[]>();
  for (const s of services) {
    const key = `${path.posix.dirname(s.file)}\0${s.name}`;
    byName.set(key, [...(byName.get(key) ?? []), s]);
  }
  for (const group of byName.values()) {
    if (group.length < 2) continue;
    for (const s of group) {
      const reason = `el servicio esta definido en varios archivos compose del mismo directorio (${group.map((g) => `${g.file}:${g.line}`).join(', ')}): compose los combina y aqui no se resuelve`;
      markUncertain(s, reason, ['image', 'ports', 'volumes', 'dependsOn', 'healthcheck', 'restart', 'user']);
      s.mergedWith = group.filter((g) => g !== s).map((g) => g.file);
      s.mergeReason = reason;
    }
  }
  services.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);

  const fileServices = new Map<string, string[]>();
  for (const s of services) {
    for (const ef of s.envFiles) if (ef.resolved) fileServices.set(ef.resolved, [...(fileServices.get(ef.resolved) ?? []), s.name]);
  }
  const migrations: MigrationFact[] = collectMigrations(files, cfg.migrations);

  const data: FactsData = {
    extractor: 'facts',
    source: { codeEnv: cfg.codeEnv, filesScanned: files.length, composeFiles, envFiles, problems },
    commit: git.commit,
    dirty: git.dirty,
    ...(git.dirtyFiles && git.dirtyFiles.length > 0 ? { dirtyFiles: git.dirtyFiles } : {}),
    extractedAt: options.extractedAt ?? new Date().toISOString(),
    env: buildEnvFacts(occurrences, fileServices),
    services,
    scripts: scripts.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line),
    migrations,
    ci: ci.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line),
    changes: collectChanges(repoDir, { to: options.sourceCommit, previous: options.previousCommit }),
  };
  return factsDataSchema.parse(data);
}

export function extractFacts(options: ExtractFactsOptions): { outPath: string; data: FactsData } {
  const data = buildFacts(options);
  const outPath = path.join(options.packageDir, FACTS_REL_PATH);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  return { outPath, data };
}

export function loadFactsData(packageDir: string): FactsData | null {
  const p = path.join(packageDir, FACTS_REL_PATH);
  if (!fs.existsSync(p)) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch (err) {
    throw new FactsError(`${FACTS_REL_PATH}: JSON invalido (${err instanceof Error ? err.message : String(err)}). Ejecute "handover extract facts".`);
  }
  const parsed = factsDataSchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join('.') || '<root>'}: ${i.message}`).join('; ');
    throw new FactsError(`${FACTS_REL_PATH}: formato invalido (${details}). Ejecute "handover extract facts".`);
  }
  return parsed.data;
}

/** Counts of uncertain facts per section (for reports). */
export function countUncertain(data: FactsData): Record<'env' | 'services' | 'scripts' | 'migrations' | 'ci' | 'changes' | 'total', number> {
  const env = data.env.filter((f) => f.uncertain).length;
  const svc = data.services.filter((f) => f.uncertain).length;
  const scr = data.scripts.filter((f) => f.uncertain).length;
  const mig = data.migrations.filter((f) => f.uncertain).length;
  const ci = data.ci.filter((f) => f.uncertain).length;
  const chg = data.changes.uncertain ? 1 : 0;
  return { env, services: svc, scripts: scr, migrations: mig, ci, changes: chg, total: env + svc + scr + mig + ci + chg };
}

/** One line per ambiguous fact (what, where, why). Includes files that could not be read. */
export function uncertainLines(facts: FactsData): string[] {
  const out: string[] = [];
  for (const f of facts.env) if (f.uncertain) out.push(`- env ${f.name} (${f.origin.file}:${f.origin.line}): ${f.reasons.join('; ')}`);
  for (const f of facts.services) if (f.uncertain) out.push(`- servicio ${f.name} (${f.file}:${f.line}): ${f.reasons.join('; ')}`);
  for (const f of facts.migrations) if (f.uncertain) out.push(`- migracion ${f.dir}/${f.name}: ${f.reasons.join('; ')}`);
  for (const f of facts.scripts) if (f.uncertain) out.push(`- script ${f.name} (${f.file}:${f.line}): ${f.reasons.join('; ')}`);
  for (const f of facts.ci) if (f.uncertain) out.push(`- CI ${f.id} (${f.file}:${f.line}): ${f.reasons.join('; ')}`);
  if (facts.changes.uncertain) out.push(`- cambios: ${facts.changes.reasons.join('; ')}`);
  for (const p of facts.source.problems) out.push(`- ${p}`);
  return out;
}

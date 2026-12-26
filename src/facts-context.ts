import fs from 'node:fs';
import path from 'node:path';
import { loadApiData } from './api.js';
import { loadDependenciesData } from './dependencies.js';
import { getFactsStrings } from './facts-i18n.js';
import { CONTEXT_REL_PATH, type FactsData } from './facts-types.js';
import { countUncertain, uncertainLines } from './facts.js';
import { listRepoFiles, readText } from './facts-util.js';
import { FINDINGS_FILENAME, loadFindings, summarizeFindings } from './findings.js';
import type { LoadedPackage } from './manifest.js';
import { loadAllResults } from './results.js';
import { loadSchemaData } from './schema.js';

const STACK_FILES: Array<[RegExp, string]> = [
  [/^package\.json$/, 'Node.js (package.json)'],
  [/^pnpm-workspace\.yaml$/, 'pnpm workspaces (pnpm-workspace.yaml)'],
  [/^pom\.xml$/, 'Maven (pom.xml)'],
  [/^(build\.gradle|build\.gradle\.kts|settings\.gradle|settings\.gradle\.kts)$/, 'Gradle'],
  [/^(requirements\.txt|pyproject\.toml|Pipfile)$/, 'Python'],
  [/^go\.mod$/, 'Go (go.mod)'],
  [/^Cargo\.toml$/, 'Rust (Cargo.toml)'],
  [/^composer\.json$/, 'PHP (composer.json)'],
  [/^Gemfile$/, 'Ruby (Gemfile)'],
  [/\.(csproj|sln)$/, '.NET'],
  [/^Dockerfile(\..*)?$/, 'Dockerfile'],
  [/^(tsconfig\.json)$/, 'TypeScript (tsconfig.json)'],
  [/^prisma\/schema\.prisma$/, 'Prisma'],
];

const NODE_FRAMEWORKS = ['next', 'react', 'vue', 'nuxt', '@angular/core', 'svelte', 'express', 'fastify', '@nestjs/core', 'koa', 'hono', 'vite', 'electron', 'prisma', 'typeorm', 'sequelize', 'knex', 'drizzle-orm', 'playwright', 'vitest', 'jest'];

function stackHints(repoDir: string, packageDir: string): string[] {
  const { files } = listRepoFiles(repoDir, packageDir);
  const hints = new Set<string>();
  for (const f of files) {
    if (f.split('/').length > 3) continue;
    const base = f.split('/').pop()!;
    for (const [re, label] of STACK_FILES) if (re.test(base) || re.test(f)) hints.add(label);
  }
  const text = readText(repoDir, 'package.json');
  if (text) {
    try {
      const pkg = JSON.parse(text) as { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
      const all = { ...pkg.dependencies, ...pkg.devDependencies };
      const found = NODE_FRAMEWORKS.filter((n) => n in all);
      if (found.length > 0) hints.add(`package.json menciona: ${found.join(', ')}`);
    } catch {
      /* unreadable package.json: no hint */
    }
  }
  return [...hints].sort();
}

function cap<T>(items: T[], max: number): { shown: T[]; more: number } {
  return { shown: items.slice(0, max), more: Math.max(0, items.length - max) };
}

export interface BuildContextOptions {
  pkg: LoadedPackage;
  facts: FactsData | null;
  repoDir: string;
  /** True when facts.json belongs to another commit than the delivery. */
  factsStale?: boolean;
}

/** Compact project summary (about 100 lines) for agents; an index, not a substitute for reading the code. */
export function buildContext(options: BuildContextOptions): string {
  const { pkg, facts, repoDir } = options;
  const locale = pkg.config.locale;
  const s = getFactsStrings(locale);
  const c = s.context;
  const delivery = pkg.manifest!.delivery;
  const out: string[] = [];
  out.push(`# ${c.title}`, '');
  for (const l of c.indexNote) out.push(`> ${l}`);
  if (options.factsStale) out.push('', `> ${c.stale}`);
  out.push('');
  out.push(`## ${c.product}`);
  out.push(`- ${delivery.product.name} v${delivery.product.version}${delivery.provider?.name ? ` (${delivery.provider.name})` : ''}`);
  out.push(`- ${c.delivered}: ${delivery.source?.commit ? `commit ${delivery.source.commit.slice(0, 7)}` : '-'}${facts ? `; facts: commit ${facts.commit.slice(0, 7)}${facts.dirty ? ' (dirty)' : ''}` : ''}`);
  const hints = stackHints(repoDir, pkg.dir);
  if (hints.length > 0) out.push(`- ${c.stack}: ${hints.join('; ')}`);
  out.push('');

  if (!facts) {
    out.push(`## ${c.services}`, `- ${c.notExtracted}`, '');
  } else {
    const svc = cap(facts.services, 12);
    out.push(`## ${c.services} [[SERVICIOS]]`);
    if (facts.services.length === 0) out.push('- (0)');
    for (const x of svc.shown) {
      const ports = x.ports.map((p) => (p.host && p.container ? `${p.host}:${p.container}${p.protocol ? `/${p.protocol}` : ''}` : p.raw)).join(', ');
      const image = x.image ?? (x.build ? `build ${x.build.context ?? '.'}` : '?');
      out.push(`- ${x.name}: ${image}${ports ? `; ${ports}` : ''}${x.profiles.length ? `; ${s.profile} ${x.profiles.join(',')}` : ''}${x.uncertain ? ` ${c.ambiguous(x.uncertainFields.join(', '))}` : ''} (${x.file}:${x.line})`);
    }
    if (svc.more > 0) out.push(`- ... +${svc.more}`);
    out.push('');

    const required = facts.env.filter((f) => !f.codeOnly && (f.required === 'yes' || f.required === 'no-default')).length;
    const codeOnly = facts.env.filter((f) => f.codeOnly).length;
    const secrets = facts.env.filter((f) => f.secret).length;
    out.push(`## ${c.env(facts.env.filter((f) => !f.codeOnly).length, required, codeOnly, secrets)} [[VARIABLES]]`, '');
    const migDirs = new Set(facts.migrations.map((m) => m.dir));
    out.push(`## ${c.migrations(facts.migrations.length, migDirs.size)} [[MIGRACIONES]]`);
    for (const d of cap([...migDirs], 5).shown) out.push(`- ${d} (${facts.migrations.filter((m) => m.dir === d).length})`);
    out.push('');
    const npm = facts.scripts.filter((x) => x.kind === 'npm');
    const others = facts.scripts.filter((x) => x.kind !== 'npm');
    out.push(`## ${c.scripts} [[SCRIPTS]]`);
    out.push(`- npm: ${npm.length} (${[...new Set(npm.map((x) => x.name))].slice(0, 12).join(', ')}${npm.length > 12 ? ', ...' : ''}); make/just/task: ${others.length}`);
    out.push('');
    if (facts.ci.length > 0) {
      out.push(`## ${c.ci}`);
      const files = [...new Set(facts.ci.map((j) => j.file))];
      for (const f of cap(files, 6).shown) out.push(`- ${f}: ${facts.ci.filter((j) => j.file === f).map((j) => j.id).join(', ')}`);
      out.push('');
    }
    const ch = facts.changes;
    out.push(`## ${(ch.from || ch.fromSource === 'root') && ch.to ? c.changes(ch.commits.length, ch.from ? ch.from.slice(0, 7) : 'root', ch.to.slice(0, 7)) : c.changesNone} [[CAMBIOS]]`);
    const byType = new Map<string, number>();
    for (const x of ch.commits) byType.set(x.type, (byType.get(x.type) ?? 0) + 1);
    if (byType.size > 0) out.push(`- ${[...byType.entries()].map(([t, n]) => `${t}: ${n}`).join(', ')}`);
    out.push('');
  }

  // Data other extractors already produced.
  const extra: string[] = [];
  try {
    const api = loadApiData(pkg.dir, locale);
    if (api) extra.push(`- ${c.endpoints(api.operations.length)} [[ENDPOINTS]]`);
  } catch {
    /* reported by check */
  }
  try {
    const schema = loadSchemaData(pkg.dir, locale);
    if (schema) extra.push(`- ${c.tables(schema.tables.length, schema.tables.reduce((n, t) => n + t.columns.length, 0))} [[ESQUEMA]]`);
  } catch {
    /* reported by check */
  }
  try {
    const deps = loadDependenciesData(pkg.dir, locale);
    if (deps) extra.push(`- ${c.deps(deps.packages.length, deps.packages.filter((p) => p.direct).length)} [[DEPENDENCIAS]]`);
  } catch {
    /* reported by check */
  }
  try {
    const results = loadAllResults(pkg.dir, locale);
    if (results.length > 0) extra.push(`- ${c.tests}: ${results.map((r) => `${r.name} ${r.passed}/${r.total}${r.failed ? ` (${r.failed} fail)` : ''}`).join('; ')} [[PRUEBAS]]`);
  } catch {
    /* reported by check */
  }
  try {
    const sum = summarizeFindings(loadFindings(path.join(pkg.dir, FINDINGS_FILENAME), locale));
    extra.push(`- ${c.findings(sum.open, sum.total)} [[HALLAZGOS]]`);
  } catch {
    /* reported by check */
  }
  if (extra.length > 0) out.push(...extra, '');

  out.push(`## ${c.documents}`);
  for (const d of pkg.documents) {
    // The view of a manual is already decided: the agent reads it here and does not ask again.
    const manual = [d.view ? `view: ${d.view}` : '', d.application ? `application: ${d.application}` : ''].filter(Boolean).join(', ');
    out.push(`- ${d.type}: v${d.version} (${d.status})${manual ? ` [${manual}]` : ''}`);
  }
  out.push('');

  if (facts) {
    const uncertain = uncertainLines(facts);
    const total = countUncertain(facts).total + facts.source.problems.length;
    out.push(`## ${c.uncertain(total)}`);
    const shown = cap(uncertain, 25);
    out.push(...shown.shown.map((l) => (l.length > 220 ? `${l.slice(0, 219)}…` : l)));
    if (shown.more > 0) out.push(`- ... +${shown.more} (data/facts.json)`);
    if (uncertain.length === 0) out.push('- (0)');
    out.push('');
  }
  out.push(c.blocks);
  return `${out.join('\n')}\n`;
}

/** Loads (or builds) the context and writes it to data/context.md. Returns the text. */
export function writeContext(options: BuildContextOptions): { text: string; outPath: string } {
  const text = buildContext(options);
  const outPath = path.join(options.pkg.dir, CONTEXT_REL_PATH);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, text, 'utf8');
  return { text, outPath };
}

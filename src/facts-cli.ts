import path from 'node:path';
import { resolveRef } from './set-commit.js';
import type { CliIo } from './commands.js';
import { writeContext } from './facts-context.js';
import { getFactsStrings } from './facts-i18n.js';
import { countUncertain, extractFacts, loadFactsData, uncertainLines, type FactsData } from './facts.js';
import { sameCodeTree } from './git.js';
import { getStrings } from './i18n.js';
import { defaultPackageDir } from './package-dir.js';
import { loadPackage, type LoadedPackage } from './manifest.js';

function detectLocaleFromDirSafe(dir: string): 'es' | 'en' {
  try {
    return loadPackage(dir).config.locale;
  } catch {
    return 'es';
  }
}

export interface FactsRunResult {
  data: FactsData;
  outPath: string;
}

/** Runs the extractor with the manifest settings (source commit, previous delivery, facts config). */
export function runFactsExtraction(pkg: LoadedPackage): FactsRunResult {
  const manifest = pkg.manifest!;
  const repoDir = path.resolve(pkg.dir, manifest.delivery.source?.repo ?? '../..');
  return extractFacts({
    packageDir: pkg.dir,
    repoDir,
    locale: pkg.config.locale,
    config: manifest.facts,
    sourceCommit: manifest.delivery.source?.commit,
    previousCommit: manifest.delivery.previousCommit,
  });
}

export function reportFacts(io: CliIo, pkg: LoadedPackage, res: FactsRunResult): void {
  const fs = getFactsStrings(pkg.config.locale);
  const { data } = res;
  const counts = countUncertain(data);
  io.log(
    fs.cli.extracted(
      path.relative(process.cwd(), res.outPath) || res.outPath,
      {
        env: data.env.filter((f) => !f.codeOnly).length,
        services: data.services.length,
        scripts: data.scripts.length,
        migrations: data.migrations.length,
        ci: data.ci.length,
        commits: data.changes.commits.length,
        uncertain: counts.total,
      },
      data.commit.slice(0, 7),
      data.dirty,
    ),
  );
  const lines = uncertainLines(data);
  if (lines.length > 0) {
    io.warn(fs.cli.uncertainHeading);
    for (const l of lines.slice(0, 30)) io.warn(l.length > 260 ? `${l.slice(0, 259)}…` : l);
    if (lines.length > 30) io.warn(`... +${lines.length - 30}`);
  }
}

function parseArgs(args: string[]): { dir: string; refresh: boolean; help: boolean; error?: string } {
  let dir = defaultPackageDir();
  let refresh = false;
  let help = false;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--dir') dir = args[++i] ?? dir;
    else if (a.startsWith('--dir=')) dir = a.slice(6);
    else if (a === '--refresh') refresh = true;
    else if (a === '--help' || a === '-h') help = true;
    else return { dir, refresh, help, error: a };
  }
  return { dir, refresh, help };
}

/** `handover context`: prints the compact project summary and writes data/context.md. */
export async function runContext(args: string[], io: CliIo): Promise<number> {
  const parsed = parseArgs(args);
  const locale = detectLocaleFromDirSafe(path.resolve(parsed.dir));
  if (parsed.error) {
    io.error(getStrings(locale).cli.unknownOption('context', parsed.error));
    return 1;
  }
  if (parsed.help) {
    io.log('handover context [--refresh] [--dir docs/handover]');
    return 0;
  }
  const pkg = loadPackage(path.resolve(parsed.dir));
  const fs = getFactsStrings(pkg.config.locale);
  if (pkg.mode !== 'manifest' || !pkg.manifest) {
    io.error(fs.cli.contextNeedsManifest);
    return 1;
  }
  const repoDir = path.resolve(pkg.dir, pkg.manifest.delivery.source?.repo ?? '../..');
  let facts: FactsData | null = null;
  try {
    facts = parsed.refresh ? null : loadFactsData(pkg.dir);
  } catch (err) {
    io.warn(err instanceof Error ? err.message : String(err));
  }
  if (!facts) {
    if (!parsed.refresh) io.warn(fs.cli.contextFactsMissing);
    try {
      facts = runFactsExtraction(pkg).data;
    } catch (err) {
      io.error(err instanceof Error ? err.message : String(err));
      return 1;
    }
  }
  let stale = false;
  const delivered = pkg.manifest.delivery.source?.commit;
  if (delivered) {
    const resolved = resolveRef(repoDir, delivered);
    stale = Boolean(resolved) && facts.commit !== resolved && !sameCodeTree(repoDir, facts.commit, resolved!, pkg.dir);
  }
  const { text } = writeContext({ pkg, facts, repoDir, factsStale: stale });
  io.log(text.trimEnd());
  return 0;
}

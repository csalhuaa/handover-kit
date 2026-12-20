import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import YAML, { Scalar } from 'yaml';
import { loadApiData } from './api.js';
import { loadDependenciesData } from './dependencies.js';
import { sameCodeTree } from './git.js';
import type { LoadedPackage } from './manifest.js';
import { loadAllResults } from './results.js';
import { loadSchemaData } from './schema.js';

/** Resolves a ref to a full commit sha, or null when it does not exist. */
export function resolveRef(repoDir: string, ref: string): string | null {
  if (ref.startsWith('-')) return null;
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

/**
 * Writes delivery.source.commit (double-quoted) editing the YAML document in place, so comments and
 * layout of the rest of the manifest are preserved. Returns the previous value.
 */
export function writeDeliveredCommit(manifestPath: string, commit: string): string | undefined {
  const content = fs.readFileSync(manifestPath, 'utf8');
  const doc = YAML.parseDocument(content);
  if (doc.errors.length > 0) throw new Error(doc.errors[0].message);
  const previous = doc.getIn(['delivery', 'source', 'commit']);
  const node = new Scalar(commit);
  node.type = Scalar.QUOTE_DOUBLE;
  const existing = doc.getIn(['delivery', 'source', 'commit'], true) as Scalar | undefined;
  if (existing && typeof existing === 'object' && 'comment' in existing) node.comment = existing.comment;
  doc.setIn(['delivery', 'source', 'commit'], node);
  fs.writeFileSync(manifestPath, doc.toString({ lineWidth: 0 }), 'utf8');
  return typeof previous === 'string' ? previous : undefined;
}

/** Names of the extracted data and test results whose code differs from `commit`. */
export function staleArtifacts(pkg: LoadedPackage, repoDir: string, commit: string): string[] {
  const locale = pkg.config.locale;
  const stale: string[] = [];
  const check = (name: string, dataCommit: string | undefined, dirty?: boolean): void => {
    if (!dataCommit) return;
    const resolved = resolveRef(repoDir, dataCommit) ?? dataCommit;
    if (dirty || (resolved !== commit && !sameCodeTree(repoDir, resolved, commit, pkg.dir))) stale.push(name);
  };
  const safe = <T>(load: () => T | null): T | null => {
    try {
      return load();
    } catch {
      return null;
    }
  };
  const deps = safe(() => loadDependenciesData(pkg.dir, locale));
  check('dependencies', deps?.commit, deps?.dirty);
  const schema = safe(() => loadSchemaData(pkg.dir, locale));
  check('schema', schema?.commit, schema?.dirty);
  const api = safe(() => loadApiData(pkg.dir, locale));
  check('api', api?.commit, api?.dirty);
  for (const r of safe(() => loadAllResults(pkg.dir, locale)) ?? []) check(`results/${r.name}`, r.commit, r.dirty);
  return stale;
}

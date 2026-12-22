import fs from 'node:fs';
import path from 'node:path';
import { getStrings } from '../../i18n.js';
import type { LoadedPackage } from '../../manifest.js';
import type { ActivityResponse } from '../contract.js';

export const ACTIVITY_WINDOW_MS = 10 * 60_000;
/** File times can lag a little behind the clock that stamped the request. */
const SKEW_MS = 100;

interface PackageFile {
  rel: string;
  mtimeMs: number;
  signature: string;
}

function walk(root: string): PackageFile[] {
  const found: PackageFile[] = [];
  const visit = (dir: string): void => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.name.endsWith('.tmp') || entry.name === '.build' || entry.name === 'node_modules') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) visit(full);
      else if (entry.isFile()) {
        try {
          const stat = fs.statSync(full);
          found.push({ rel: path.relative(root, full).replace(/\\/g, '/'), mtimeMs: stat.mtimeMs, signature: `${stat.mtimeMs}:${stat.size}` });
        } catch {
          // the file went away while reading
        }
      }
    }
  };
  visit(root);
  return found;
}

function labelOf(pkg: LoadedPackage, rel: string): string {
  const s = getStrings(pkg.config.locale).ui.activity;
  const doc = /^documents\/([^/]+)\//.exec(rel);
  if (doc) return [...pkg.documents, ...pkg.excluded].find((d) => d.type === doc[1])?.title ?? doc[1];
  if (rel === 'findings.yaml') return s.findings;
  if (rel === pkg.configFile) return s.delivery;
  if (rel === 'review.yaml') return s.notes;
  if (rel === 'acceptance.yaml') return s.acceptance;
  if (rel.startsWith('results/')) return s.results;
  if (rel.startsWith('data/') || rel.startsWith('notes/')) return s.data;
  return s.other;
}

/**
 * Infers that somebody else (normally the agent) is working from the modification times of the package files.
 * What the interface itself writes is claimed, so it does not count.
 */
export function createActivity(packageDir: string, now: () => number = Date.now) {
  const own = new Map<string, string>();
  return {
    /** Marks every file written since `since` as written by the interface. */
    claim(since: number): void {
      for (const file of walk(packageDir)) if (file.mtimeMs >= since - SKEW_MS) own.set(file.rel, file.signature);
    },
    read(pkg: LoadedPackage): ActivityResponse {
      const from = now() - ACTIVITY_WINDOW_MS;
      const recent = walk(packageDir)
        .filter((f) => f.mtimeMs > from && own.get(f.rel) !== f.signature)
        .sort((a, b) => b.mtimeMs - a.mtimeMs);
      return {
        at: recent.length ? new Date(recent[0].mtimeMs).toISOString() : null,
        changes: [...new Set(recent.map((f) => labelOf(pkg, f.rel)))],
        windowMs: ACTIVITY_WINDOW_MS,
      };
    },
  };
}

import { execFileSync } from 'node:child_process';
import { CHANGE_TYPES, type ChangeFact, type ChangesFact, type ChangeType } from './facts-types.js';
import { certain, markUncertain } from './facts-util.js';

const MAX_COMMITS = 1000;

function git(repoDir: string, args: string[]): string | null {
  try {
    return execFileSync('git', args, { cwd: repoDir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024 }).trim();
  } catch {
    return null;
  }
}

function resolve(repoDir: string, ref: string): string | null {
  if (ref.startsWith('-')) return null;
  return git(repoDir, ['rev-parse', '--verify', `${ref}^{commit}`]);
}

const CC_RE = /^([A-Za-z]+)(?:\(([^)]*)\))?(!)?:\s*(.*)$/;

/** Classifies a subject as Conventional Commits does; anything else is "other" and kept untouched. */
export function classifySubject(subject: string): Pick<ChangeFact, 'type' | 'scope' | 'breaking' | 'prs'> {
  const prs = [...new Set([...subject.matchAll(/(?:^|[\s(])#(\d+)\b/g)].map((m) => Number(m[1])))];
  const m = CC_RE.exec(subject);
  const raw = m?.[1].toLowerCase();
  const type: ChangeType = raw && (CHANGE_TYPES as readonly string[]).includes(raw) && raw !== 'other' ? (raw as ChangeType) : 'other';
  return {
    type,
    ...(type !== 'other' && m?.[2] ? { scope: m[2] } : {}),
    breaking: type !== 'other' && Boolean(m?.[3]),
    prs,
  };
}

export interface CollectChangesOptions {
  /** `delivery.source.commit`; HEAD when absent. */
  to?: string;
  /** `delivery.previousCommit`. */
  previous?: string;
}

/** Commits between the previous delivery (manifest or last tag) and the delivered commit, merges excluded. */
export function collectChanges(repoDir: string, options: CollectChangesOptions = {}): ChangesFact {
  const u = certain();
  const empty = (reason: string, from: string | null = null): ChangesFact => {
    markUncertain(u, reason, ['commits']);
    return { from, fromSource: 'none', to: null, truncated: false, commits: [], ...u };
  };
  const to = resolve(repoDir, options.to ?? 'HEAD');
  if (!to) return empty('no se pudo leer el repositorio git o resolver el commit entregado');

  let from: string | null = null;
  let fromSource: ChangesFact['fromSource'] = 'none';
  let tag: string | undefined;
  // `root`: first delivery, the range is the whole history up to the delivered commit (nothing is missing).
  const fromRoot = options.previous?.trim().toLowerCase() === 'root';
  if (options.previous && !fromRoot) {
    from = resolve(repoDir, options.previous);
    if (from) fromSource = 'manifest';
    else markUncertain(u, `delivery.previousCommit (${options.previous}) no resuelve a un commit`, ['commits']);
  }
  if (!from && !fromRoot) {
    const tagged = git(repoDir, ['describe', '--tags', '--abbrev=0', to]);
    let found = tagged;
    if (tagged && resolve(repoDir, tagged) === to) found = git(repoDir, ['describe', '--tags', '--abbrev=0', `${to}^`]);
    if (found) {
      tag = found;
      from = resolve(repoDir, found);
      fromSource = from ? 'tag' : 'none';
    }
  }
  if (fromRoot) {
    const all = git(repoDir, ['log', '--no-merges', '-n', String(MAX_COMMITS + 1), '--format=%H%x1f%s%x1e', to]);
    return finish('root', null, all);
  }
  if (!from) {
    markUncertain(u, 'no hay delivery.previousCommit ni ningun tag anterior: no se puede delimitar el rango de cambios', ['commits']);
    return { from: null, fromSource: 'none', to, truncated: false, commits: [], ...u };
  }
  if (from === to) return { from, fromSource, ...(tag ? { tag } : {}), to, truncated: false, commits: [], ...u };
  if (git(repoDir, ['merge-base', '--is-ancestor', from, to]) === null) {
    markUncertain(u, `el commit previo ${from.slice(0, 7)} no es ancestro de ${to.slice(0, 7)}: el rango puede no representar la entrega`, ['commits']);
  }
  const out = git(repoDir, ['log', '--no-merges', `-n`, String(MAX_COMMITS + 1), '--format=%H%x1f%s%x1e', `${from}..${to}`]);
  return finish(fromSource, from, out);

  function finish(source: ChangesFact['fromSource'], base: string | null, out: string | null): ChangesFact {
    const records = (out ?? '').split('\x1e').map((r) => r.trim()).filter(Boolean);
    const truncated = records.length > MAX_COMMITS;
    if (truncated) markUncertain(u, `hay mas de ${MAX_COMMITS} commits en el rango: la lista esta recortada`, ['commits']);
    const commits: ChangeFact[] = records.slice(0, MAX_COMMITS).map((r) => {
      const [hash, ...rest] = r.split('\x1f');
      const subject = rest.join('\x1f').trim();
      return { hash, subject, ...classifySubject(subject) };
    });
    return { from: base, fromSource: source, ...(tag ? { tag } : {}), to, truncated, commits, ...u };
  }
}

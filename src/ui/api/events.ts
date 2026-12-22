import fs from 'node:fs';
import type http from 'node:http';
import path from 'node:path';
import type { PackageEvent } from '../contract.js';

export type ChangeArea = Extract<PackageEvent, { type: 'changed' }>['areas'][number];

const DEBOUNCE_MS = 300;
const POLL_INTERVAL_MS = 2000;
const HEARTBEAT_MS = 25_000;

/** Maps a package-relative path to the UI areas that should reload. */
export function mapPathToAreas(relPath: string): ChangeArea[] {
  const norm = relPath.replace(/\\/g, '/').replace(/^\.\//, '');
  if (!norm || norm.endsWith('.tmp') || /(?:^|\/)\.build(?:\/|$)/.test(norm)) {
    return [];
  }
  const lower = norm.toLowerCase();
  if (lower === 'review.yaml') return ['review', 'inbox'];
  if (lower === 'findings.yaml') return ['findings', 'state'];
  if (lower === 'acceptance.yaml') return ['acceptance', 'state', 'inbox'];
  if (lower === 'handover.yaml') return ['state', 'inbox'];
  if (lower.startsWith('notes/')) return ['data', 'state', 'inbox'];
  if (lower.startsWith('documents/')) {
    if (/^documents\/[^/]+\/(?:assets|diagramas|captures)(?:\/|$)/.test(lower)) {
      return ['evidence', 'state', 'inbox'];
    }
    return ['state', 'inbox'];
  }
  if (lower.startsWith('results/')) return ['results', 'state'];
  if (lower.startsWith('data/')) return ['data', 'state'];
  return ['state'];
}

function resolveGitDir(repoDir: string): string | null {
  const dotGit = path.join(repoDir, '.git');
  if (!fs.existsSync(dotGit)) return null;
  try {
    const stat = fs.statSync(dotGit);
    if (stat.isDirectory()) return dotGit;
    if (stat.isFile()) {
      const text = fs.readFileSync(dotGit, 'utf8');
      const match = /^gitdir:\s*(.+)$/m.exec(text);
      if (match) {
        const resolved = path.resolve(repoDir, match[1].trim());
        if (fs.existsSync(resolved) && fs.statSync(resolved).isDirectory()) {
          return resolved;
        }
      }
    }
  } catch {
    return null;
  }
  return null;
}

function snapshotDir(rootDir: string): Map<string, string> {
  const map = new Map<string, string>();
  const walk = (dir: string) => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.name.endsWith('.tmp') || entry.name === '.build') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile()) {
        try {
          const stat = fs.statSync(full);
          const rel = path.relative(rootDir, full).replace(/\\/g, '/');
          map.set(rel, `${stat.mtimeMs}:${stat.size}`);
        } catch {
          // ignore transient files
        }
      }
    }
  };
  walk(rootDir);
  return map;
}

export interface EventHub {
  subscribe: (req: http.IncomingMessage, res: http.ServerResponse) => void;
  emitChanged: (areas: ChangeArea[]) => void;
  /** Announces areas right away, without invalidating anything (the data is already fresh). */
  announce: (areas: ChangeArea[]) => void;
  emitAction: (runId: string, name: string, state: 'started' | 'finished') => void;
  /** Watches the package folder again: call it after creating a folder that did not exist. */
  rewatchPackage: () => void;
  close: () => void;
}

export interface EventHubOptions {
  /** Runs before a batch of changes is announced, so derived caches are already stale when clients ask again. */
  onChanged?: (areas: ChangeArea[]) => void;
}

export function createEventHub(packageDir: string, repoDir: string, options: EventHubOptions = {}): EventHub {
  const clients = new Set<http.ServerResponse>();
  const watchers: fs.FSWatcher[] = [];
  let pollTimer: NodeJS.Timeout | null = null;
  let packageWatcher: fs.FSWatcher | null = null;
  let debounceTimer: NodeJS.Timeout | null = null;
  const pendingAreas = new Set<ChangeArea>();
  let closed = false;

  const broadcast = (event: PackageEvent) => {
    if (closed) return;
    const frame = `data: ${JSON.stringify(event)}\n\n`;
    for (const res of [...clients]) {
      if (res.writableEnded || res.destroyed) {
        clients.delete(res);
        continue;
      }
      res.write(frame);
    }
  };

  const scheduleAreas = (areas: ChangeArea[]) => {
    if (closed || areas.length === 0) return;
    for (const area of areas) pendingAreas.add(area);
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      if (pendingAreas.size === 0) return;
      const list = [...pendingAreas];
      pendingAreas.clear();
      options.onChanged?.(list);
      broadcast({ type: 'changed', areas: list });
    }, DEBOUNCE_MS);
    debounceTimer.unref?.();
  };

  const startPollingPackage = () => {
    if (pollTimer || closed) return;
    let prev = snapshotDir(packageDir);
    pollTimer = setInterval(() => {
      if (closed) return;
      const next = snapshotDir(packageDir);
      const areas = new Set<ChangeArea>();
      for (const [rel, sig] of next) {
        if (prev.get(rel) !== sig) {
          for (const a of mapPathToAreas(rel)) areas.add(a);
        }
      }
      for (const rel of prev.keys()) {
        if (!next.has(rel)) {
          for (const a of mapPathToAreas(rel)) areas.add(a);
        }
      }
      prev = next;
      if (areas.size > 0) scheduleAreas([...areas]);
    }, POLL_INTERVAL_MS);
    pollTimer.unref?.();
  };

  // Watch package directory (recursive where supported; poll every 2s fallback).
  const watchPackage = () => {
    if (!fs.existsSync(packageDir)) {
      startPollingPackage();
      return;
    }
    try {
      const watcher = fs.watch(packageDir, { recursive: true }, (_event, filename) => {
        if (!filename) {
          scheduleAreas(['state', 'inbox']);
          return;
        }
        scheduleAreas(mapPathToAreas(String(filename)));
      });
      watcher.on('error', () => {
        watcher.close();
        startPollingPackage();
      });
      packageWatcher = watcher;
    } catch {
      startPollingPackage();
    }
  };

  const unwatchPackage = () => {
    try {
      packageWatcher?.close();
    } catch {
      // ignore
    }
    packageWatcher = null;
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  };

  const rewatchPackage = () => {
    if (closed) return;
    unwatchPackage();
    watchPackage();
  };

  watchPackage();

  // Watch .git/HEAD and .git/refs for commit/branch changes.
  const gitDir = resolveGitDir(repoDir);
  if (gitDir) {
    const headPath = path.join(gitDir, 'HEAD');
    if (fs.existsSync(headPath)) {
      try {
        const w = fs.watch(headPath, () => scheduleAreas(['state']));
        w.on('error', () => w.close());
        watchers.push(w);
      } catch {
        // ignore unsupported watch
      }
    }
    const refsDir = path.join(gitDir, 'refs');
    if (fs.existsSync(refsDir)) {
      try {
        const w = fs.watch(refsDir, { recursive: true }, () => scheduleAreas(['state']));
        w.on('error', () => w.close());
        watchers.push(w);
      } catch {
        try {
          const w = fs.watch(refsDir, () => scheduleAreas(['state']));
          w.on('error', () => w.close());
          watchers.push(w);
        } catch {
          // ignore
        }
      }
    }
  }

  const heartbeatTimer = setInterval(() => {
    if (closed) return;
    for (const res of [...clients]) {
      if (res.writableEnded || res.destroyed) {
        clients.delete(res);
        continue;
      }
      res.write(': heartbeat\n\n');
    }
  }, HEARTBEAT_MS);
  heartbeatTimer.unref?.();

  const subscribe = (req: http.IncomingMessage, res: http.ServerResponse) => {
    if (closed) {
      res.end();
      return;
    }
    clients.add(res);
    res.write(': connected\n\n');
    const cleanup = () => {
      clients.delete(res);
    };
    req.on('close', cleanup);
    res.on('close', cleanup);
  };

  const emitChanged = (areas: ChangeArea[]) => scheduleAreas(areas);
  const announce = (areas: ChangeArea[]) => broadcast({ type: 'changed', areas });
  const emitAction = (runId: string, name: string, state: 'started' | 'finished') => {
    broadcast({ type: 'action', runId, name, state });
  };

  const close = () => {
    if (closed) return;
    closed = true;
    if (debounceTimer) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    unwatchPackage();
    clearInterval(heartbeatTimer);
    for (const w of watchers) {
      try {
        w.close();
      } catch {
        // ignore
      }
    }
    watchers.length = 0;
    for (const res of [...clients]) {
      try {
        if (!res.writableEnded) res.end();
      } catch {
        // ignore
      }
    }
    clients.clear();
  };

  return { subscribe, emitChanged, announce, emitAction, rewatchPackage, close };
}

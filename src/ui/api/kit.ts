/**
 * How the kit can be run on this machine, for the agent brief: `handover` from PATH when it is the
 * same version as the running kit, otherwise the running kit's own dist/cli.js with node.
 */
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { killProcessTree } from '../../proc.js';
import { kitRoot } from '../../sbom-hints.js';
import type { KitInfo } from '../contract.js';

export interface DetectKitOptions {
  env?: NodeJS.ProcessEnv;
  platform?: NodeJS.Platform;
  /** Root of the running kit (holds package.json, dist/ and skills/). */
  root?: string;
  /** Delivered repository: a `handover` inside it is never executed. */
  repoDir?: string;
  timeoutMs?: number;
}

const posix = (p: string): string => p.replace(/\\/g, '/');

function isFile(file: string): boolean {
  try {
    return fs.statSync(file).isFile();
  } catch {
    return false;
  }
}

/** The `handover` a shell would run, skipping relative entries, npm's per-project bins and the repository itself. */
function findOnPath(env: NodeJS.ProcessEnv, platform: NodeJS.Platform, repoDir?: string): string | null {
  const names = platform === 'win32' ? ['handover.exe', 'handover.cmd', 'handover.bat'] : ['handover'];
  const repo = repoDir ? `${posix(path.resolve(repoDir)).toLowerCase()}/` : null;
  for (const raw of (env.PATH ?? env.Path ?? '').split(platform === 'win32' ? ';' : ':')) {
    const dir = raw.trim().replace(/^"(.*)"$/, '$1');
    if (!dir || !path.isAbsolute(dir)) continue;
    const normal = `${posix(path.resolve(dir)).toLowerCase()}/`;
    if (normal.includes('/node_modules/') || (repo && normal.startsWith(repo))) continue;
    const hit = names.map((name) => path.join(dir, name)).find(isFile);
    if (hit) return hit;
  }
  return null;
}

/** Output of `<file> --version`, or null when it fails or takes too long. Windows shims need cmd.exe. */
function versionOf(file: string, env: NodeJS.ProcessEnv, platform: NodeJS.Platform, timeoutMs: number): Promise<string | null> {
  return new Promise((resolve) => {
    const shim = platform === 'win32' && /\.(cmd|bat)$/i.test(file);
    const child = execFile(
      // The full path of cmd.exe: the PATH given to the lookup need not include System32.
      shim ? (env.ComSpec ?? env.COMSPEC ?? path.join(env.SystemRoot ?? 'C:\\Windows', 'System32', 'cmd.exe')) : file,
      shim ? ['/d', '/s', '/c', `""${file}" --version"`] : ['--version'],
      { env, windowsHide: true, windowsVerbatimArguments: shim },
      (err, stdout) => {
        clearTimeout(timer);
        resolve(err ? null : (/\d+\.\d+\.\d+(?:-[\w.]+)?/.exec(String(stdout))?.[0] ?? null));
      },
    );
    const timer = setTimeout(() => {
      if (child.pid) killProcessTree(child.pid);
      resolve(null);
    }, timeoutMs);
  });
}

export async function detectKit(options: DetectKitOptions = {}): Promise<KitInfo> {
  const env = options.env ?? process.env;
  const platform = options.platform ?? process.platform;
  const root = options.root ?? kitRoot();
  let version = '0.0.0';
  try {
    version = (JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')) as { version?: string }).version ?? version;
  } catch {
    // no package.json: nothing on PATH can match
  }
  const found = findOnPath(env, platform, options.repoDir);
  const onPath = found !== null && (await versionOf(found, env, platform, options.timeoutMs ?? 5000)) === version;
  const skills = path.join(root, 'skills');
  return {
    version,
    onPath,
    command: onPath ? 'handover' : `node "${posix(path.join(root, 'dist', 'cli.js'))}"`,
    skillsDir: fs.existsSync(skills) ? posix(skills) : null,
  };
}

export interface Cached<T> {
  get: (refresh?: boolean) => Promise<T>;
}

/** Keeps the last result for `ttlMs`; concurrent requests share the running probe. */
export function cached<T>(load: () => Promise<T>, ttlMs = 60_000): Cached<T> {
  let last: { at: number; value: Promise<T> } | null = null;
  return {
    get: (refresh = false) => {
      if (refresh || !last || Date.now() - last.at > ttlMs) {
        const value = load();
        last = { at: Date.now(), value };
        value.catch(() => {
          last = null;
        });
      }
      return last.value;
    },
  };
}

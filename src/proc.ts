import { spawn, spawnSync } from 'node:child_process';

/**
 * Registry of external processes the CLI starts (Word, LibreOffice, test commands...).
 * Each one is killed with its whole process tree when the CLI exits or is interrupted,
 * so an aborted build never leaves hidden Word or soffice instances behind.
 */
const tracked = new Set<number>();
const exitHooks = new Set<() => void>();
let installed = false;

export function isProcessAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    // EPERM: it exists but belongs to someone else.
    return (err as NodeJS.ErrnoException).code === 'EPERM';
  }
}

/** Kills a process and all its children. On POSIX the process must lead its own group (spawned detached). */
export function killProcessTree(pid: number): void {
  if (!pid || !isProcessAlive(pid)) return;
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
    return;
  }
  try {
    process.kill(-pid, 'SIGKILL');
  } catch {
    try {
      process.kill(pid, 'SIGKILL');
    } catch {
      // already gone
    }
  }
}

function cleanupAll(): void {
  for (const pid of tracked) killProcessTree(pid);
  tracked.clear();
  for (const hook of exitHooks) {
    try {
      hook();
    } catch {
      // best effort
    }
  }
  exitHooks.clear();
}

function install(): void {
  if (installed) return;
  installed = true;
  process.on('exit', cleanupAll);
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK'] as const) {
    process.once(signal, () => {
      cleanupAll();
      process.exit(130);
    });
  }
}

/** Tracks a process until the returned function is called. */
export function trackProcess(pid: number | undefined): () => void {
  if (!pid) return () => undefined;
  install();
  tracked.add(pid);
  return () => {
    tracked.delete(pid);
  };
}

/** Waits for a process to exit by itself, then kills its tree if it is still alive. */
export async function ensureProcessGone(pid: number, graceMs = 5000): Promise<boolean> {
  const deadline = Date.now() + graceMs;
  while (Date.now() < deadline) {
    if (!isProcessAlive(pid)) return false;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  if (!isProcessAlive(pid)) return false;
  killProcessTree(pid);
  return true;
}

/**
 * Registers a synchronous cleanup (e.g. `docker rm -f <own container>`) that runs if the CLI exits
 * or is interrupted before the caller removes it. Returns the function that unregisters it.
 */
export function onProcessExit(hook: () => void): () => void {
  install();
  exitHooks.add(hook);
  return () => {
    exitHooks.delete(hook);
  };
}

export interface RunTrackedOptions {
  timeoutMs: number;
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  /** Maximum stdout kept, from the start (default 16 MiB); the process is stopped beyond it. */
  maxStdoutBytes?: number;
}

export interface RunTrackedResult {
  stdout: string;
  stderr: string;
}

/**
 * Like execFile, but the process is tracked (killed if the CLI is interrupted) and a timeout kills
 * its whole tree: draw.io (Electron) and soffice start child processes that execFile's timeout leaves behind.
 * Rejects on a non-zero exit, a spawn error or the timeout.
 */
export function runTracked(file: string, args: string[], options: RunTrackedOptions): Promise<RunTrackedResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(file, args, {
      cwd: options.cwd,
      env: options.env,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: process.platform !== 'win32',
    });
    const untrack = trackProcess(child.pid);
    const maxStdout = options.maxStdoutBytes ?? 16 * 1024 * 1024;
    const outChunks: Buffer[] = [];
    let outBytes = 0;
    let overflow = false;
    let stderr = '';
    child.stdout?.on('data', (chunk: Buffer) => {
      if (overflow) return;
      outBytes += chunk.length;
      if (outBytes > maxStdout) {
        overflow = true;
        if (child.pid) killProcessTree(child.pid);
        return;
      }
      outChunks.push(chunk);
    });
    child.stderr?.on('data', (chunk: Buffer) => {
      stderr = (stderr + chunk.toString('utf8')).slice(-64 * 1024);
    });
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      if (child.pid) killProcessTree(child.pid);
    }, options.timeoutMs);
    child.on('error', (err) => {
      clearTimeout(timer);
      untrack();
      reject(err);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      untrack();
      const stdout = Buffer.concat(outChunks).toString('utf8');
      if (overflow) {
        reject(new Error(`${file} produced more than ${maxStdout} bytes of output and was stopped.`));
      } else if (timedOut) {
        reject(new Error(`${file} did not finish within ${Math.round(options.timeoutMs / 1000)} s and was stopped.`));
      } else if (code === 0) {
        resolve({ stdout, stderr });
      } else {
        const tail = stderr.trim().split(/\r?\n/).slice(-5).join('\n');
        reject(new Error(`${file} exited with code ${code}${tail ? `: ${tail}` : ''}`));
      }
    });
  });
}

export interface SpawnTrackedStreamOptions {
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  timeoutMs?: number;
  onOutput?: (stream: 'stdout' | 'stderr', text: string) => void;
}

export interface TrackedStreamHandle {
  pid: number | undefined;
  done: Promise<{ code: number | null; error?: Error }>;
  stop: () => void;
}

/**
 * Spawns a child process tracked in the global registry (killed on CLI exit/signal)
 * and streams stdout/stderr chunks to the caller.
 */
export function spawnTrackedStream(
  file: string,
  args: string[],
  options: SpawnTrackedStreamOptions = {},
): TrackedStreamHandle {
  const child = spawn(file, args, {
    cwd: options.cwd,
    env: options.env,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: process.platform !== 'win32',
  });
  const untrack = trackProcess(child.pid);
  let finished = false;
  let timer: NodeJS.Timeout | undefined;
  if (options.timeoutMs && options.timeoutMs > 0) {
    timer = setTimeout(() => {
      if (!finished && child.pid) killProcessTree(child.pid);
    }, options.timeoutMs);
    timer.unref?.();
  }

  child.stdout?.on('data', (chunk: Buffer) => {
    options.onOutput?.('stdout', chunk.toString('utf8'));
  });
  child.stderr?.on('data', (chunk: Buffer) => {
    options.onOutput?.('stderr', chunk.toString('utf8'));
  });

  const done = new Promise<{ code: number | null; error?: Error }>((resolve) => {
    let settled = false;
    const finish = (result: { code: number | null; error?: Error }) => {
      if (settled) return;
      settled = true;
      finished = true;
      if (timer) clearTimeout(timer);
      untrack();
      resolve(result);
    };
    child.on('error', (error) => finish({ code: null, error }));
    child.on('close', (code) => finish({ code }));
  });

  const stop = () => {
    if (!finished && child.pid) {
      killProcessTree(child.pid);
    }
  };

  return { pid: child.pid, done, stop };
}

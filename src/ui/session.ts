/**
 * Which `handover ui` servers are running: one record per package in a per-user folder outside the repository.
 * A record is only believed after its server proves it knows the record's token and serves that package; the token
 * itself never travels for that proof, so a foreign process on the recorded port learns nothing.
 */
import { execFile, spawn } from 'node:child_process';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { isProcessAlive, killProcessTree } from '../proc.js';

export interface SessionRecord {
  pid: number;
  port: number;
  token: string;
  version: string;
  /** Started by `handover ui --agent`, in the background. */
  agent: boolean;
  /** Real path of the package, as `packageKey` gives it. */
  packageDir: string;
  /** Identifies the launch a parent process is waiting for. */
  launch?: string;
}

const PROOF_HEADER = 'x-handover-proof';
/** A busy server can take seconds to answer: the checks behind the seal run git synchronously. */
const PROBE_TIMEOUT_MS = 8000;

/** `HANDOVER_STATE_DIR` overrides it (tests). */
export function stateDir(env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform): string {
  if (env.HANDOVER_STATE_DIR) return path.resolve(env.HANDOVER_STATE_DIR);
  const base =
    platform === 'win32'
      ? (env.LOCALAPPDATA ?? path.join(os.homedir(), 'AppData', 'Local'))
      : platform === 'darwin'
        ? path.join(os.homedir(), 'Library', 'Application Support')
        : (env.XDG_STATE_HOME ?? path.join(os.homedir(), '.local', 'state'));
  return path.join(base, 'handover-kit', 'ui');
}

/** The real path of the package, which may not exist yet. */
export function packageKey(packageDir: string): string {
  const rest: string[] = [];
  let current = path.resolve(packageDir);
  for (;;) {
    try {
      const full = path.join(fs.realpathSync.native(current), ...rest);
      return process.platform === 'win32' ? full.toLowerCase() : full;
    } catch {
      const parent = path.dirname(current);
      if (parent === current) return path.resolve(packageDir);
      rest.unshift(path.basename(current));
      current = parent;
    }
  }
}

function fileFor(key: string, extension: 'json' | 'log'): string {
  return path.join(stateDir(), `${createHash('sha256').update(key).digest('hex').slice(0, 32)}.${extension}`);
}

export function readRecord(key: string): SessionRecord | null {
  try {
    const record = JSON.parse(fs.readFileSync(fileFor(key, 'json'), 'utf8')) as SessionRecord;
    const valid =
      record.packageDir === key &&
      Number.isInteger(record.port) &&
      record.port > 0 &&
      record.port <= 65535 &&
      typeof record.token === 'string';
    return valid ? record : null;
  } catch {
    return null;
  }
}

export function writeRecord(record: SessionRecord): void {
  fs.mkdirSync(stateDir(), { recursive: true, mode: 0o700 });
  const file = fileFor(record.packageDir, 'json');
  const temp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(record), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(temp, file);
}

/** Removes the record only while it is still the one of that server. */
export function removeRecord(key: string, token: string): void {
  if (readRecord(key)?.token === token) fs.rmSync(fileFor(key, 'json'), { force: true });
}

export const sessionUrl = (record: Pick<SessionRecord, 'port' | 'token'>): string =>
  `http://127.0.0.1:${record.port}/?t=${record.token}`;

const prove = (token: string, ...parts: string[]): string => createHmac('sha256', token).update(parts.join('\n')).digest('base64url');

function same(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export interface SessionIdentity {
  /** `packageKey` of the served package. */
  key: string;
  version: string;
  agent: boolean;
  /** Called after an authenticated shutdown request has been answered. */
  onStop: () => void;
}

/** Server side of GET /api/session and POST /api/session/stop. */
export function handleSessionRequest(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  url: URL,
  token: string,
  session: SessionIdentity,
): boolean {
  const stop = url.pathname === '/api/session/stop';
  if (!(stop ? req.method === 'POST' : url.pathname === '/api/session' && req.method === 'GET')) return false;
  const nonce = url.searchParams.get('nonce') ?? '';
  const given = String(req.headers[PROOF_HEADER] ?? '');
  const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
  if (!nonce || !same(given, prove(token, stop ? 'stop' : 'ask', nonce, session.key))) {
    res.writeHead(401, headers);
    res.end('{}');
    return true;
  }
  res.writeHead(200, headers);
  if (stop) {
    res.end('{}', () => session.onStop());
    return true;
  }
  const { version, agent } = session;
  res.end(JSON.stringify({ version, agent, proof: prove(token, 'server', nonce, session.key, version, String(agent)) }));
  return true;
}

function call(record: SessionRecord, stop: boolean, nonce: string): Promise<{ status: number; body: string } | null> {
  return new Promise((resolve) => {
    const req = http.request(
      {
        host: '127.0.0.1',
        port: record.port,
        method: stop ? 'POST' : 'GET',
        path: `/api/session${stop ? '/stop' : ''}?nonce=${nonce}`,
        agent: false,
        headers: {
          [PROOF_HEADER]: prove(record.token, stop ? 'stop' : 'ask', nonce, record.packageDir),
          ...(stop ? { Origin: `http://127.0.0.1:${record.port}`, 'Content-Length': '0' } : {}),
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        let size = 0;
        res.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > 4096) req.destroy();
          else chunks.push(chunk);
        });
        res.on('end', () => resolve({ status: res.statusCode ?? 0, body: Buffer.concat(chunks).toString('utf8') }));
        res.on('error', () => resolve(null));
      },
    );
    const timer = setTimeout(() => req.destroy(), PROBE_TIMEOUT_MS);
    req.on('error', () => resolve(null));
    req.on('close', () => {
      clearTimeout(timer);
      resolve(null);
    });
    req.end();
  });
}

/** The record of this package's running server, with what the server itself says; a stale record is discarded. */
export async function findLive(key: string): Promise<SessionRecord | null> {
  const record = readRecord(key);
  if (!record) return null;
  const nonce = randomBytes(16).toString('base64url');
  const answer = await call(record, false, nonce);
  if (answer?.status === 200) {
    try {
      const { version, agent, proof } = JSON.parse(answer.body) as { version: string; agent: boolean; proof: string };
      if (same(String(proof), prove(record.token, 'server', nonce, key, version, String(agent)))) {
        return { ...record, version, agent };
      }
    } catch {
      // not our server
    }
  }
  removeRecord(key, record.token);
  return null;
}

/** Asks a verified server to close; true once it has removed its record. */
export async function stopSession(record: SessionRecord): Promise<boolean> {
  const answer = await call(record, true, randomBytes(16).toString('base64url'));
  if (answer?.status !== 200) return false;
  for (let i = 0; i < 100; i += 1) {
    if (readRecord(record.packageDir)?.token !== record.token) return true;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  return false;
}

/**
 * Node passes every inheritable handle on to its children, including pipes of the shell that called us, which
 * would then wait for the server to end. On Windows the server is therefore started with `Start-Process`, which
 * inherits none, and gives it a hidden console that the programs it runs (git, docker…) share.
 */
function launchWindows(args: string[]): Promise<number> {
  const root = process.env.SystemRoot ?? 'C:\\Windows';
  const script = [
    '$file = $env:HANDOVER_LAUNCH_FILE; $line = $env:HANDOVER_LAUNCH_ARGS',
    'Remove-Item Env:HANDOVER_LAUNCH_FILE, Env:HANDOVER_LAUNCH_ARGS',
    '(Start-Process -FilePath $file -ArgumentList $line -WindowStyle Hidden -PassThru -ErrorAction Stop).Id',
  ].join('; ');
  return new Promise((resolve, reject) => {
    execFile(
      path.join(root, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
      ['-NoProfile', '-NonInteractive', '-Command', script],
      {
        env: { ...process.env, HANDOVER_LAUNCH_FILE: process.execPath, HANDOVER_LAUNCH_ARGS: args.map(quoteWindowsArg).join(' ') },
        windowsHide: true,
        timeout: 30_000,
      },
      (error, stdout, stderr) => {
        const pid = Number(stdout.trim());
        if (error || !pid) reject(new Error(stderr.trim() || error?.message || 'Start-Process'));
        else resolve(pid);
      },
    );
  });
}

/** One argument of a Windows command line, as the C runtime splits it back. */
export function quoteWindowsArg(arg: string): string {
  return `"${arg.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\+)$/, '$1$1')}"`;
}

function launchPosix(args: string[]): Promise<number> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { detached: true, stdio: 'ignore' });
    child.once('error', reject);
    child.once('spawn', () => {
      child.unref();
      resolve(child.pid!);
    });
  });
}

/** What the background server could not do, for the process that is waiting for it. */
export function logFailure(key: string, message: string): void {
  try {
    fs.appendFileSync(fileFor(key, 'log'), `${message}\n`, { mode: 0o600 });
  } catch {
    // nothing else to tell it to
  }
}

/**
 * Runs this same CLI in the background, with `args`, and waits for it to record its server. Nothing of this
 * process's stdio is passed on, so the shell that called us returns. Throws with what the server logged.
 */
export async function startDetached(key: string, args: (launch: string) => string[], timeoutMs = 15_000): Promise<SessionRecord> {
  fs.mkdirSync(stateDir(), { recursive: true, mode: 0o700 });
  const logFile = fileFor(key, 'log');
  fs.writeFileSync(logFile, '', { mode: 0o600 });
  const launch = randomBytes(12).toString('base64url');
  const command = [...process.execArgv, process.argv[1], ...args(launch)];
  const pid = await (process.platform === 'win32' ? launchWindows(command) : launchPosix(command));

  const deadline = Date.now() + timeoutMs;
  let alive = true;
  for (;;) {
    const record = readRecord(key);
    if (record?.launch === launch) return record;
    if (!alive || Date.now() > deadline) break;
    alive = isProcessAlive(pid);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  if (alive) killProcessTree(pid);
  let output = '';
  try {
    output = fs.readFileSync(logFile, 'utf8').trim().slice(-2000);
  } catch {
    // no log
  }
  throw new Error(output || (alive ? `timeout (${Math.round(timeoutMs / 1000)} s)` : 'exit'));
}

import { execFile, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runCli } from '../src/commands.js';
import { loadPackage } from '../src/manifest.js';
import { isProcessAlive } from '../src/proc.js';
import { startUiServer, type UiServerHandle } from '../src/ui/server.js';
import { findLive, packageKey, readRecord, removeRecord, writeRecord, type SessionRecord } from '../src/ui/session.js';

// `handover ui --agent` with real processes: each test has its own repository and its own session folder.

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tsx = pathToFileURL(createRequire(import.meta.url).resolve('tsx')).href;
const cli = path.join(root, 'src', 'cli.ts');

let base: string;
let repo: string;
let pkg: string;
let previousStateDir: string | undefined;
const pids = new Set<number>();
const handles: UiServerHandle[] = [];
const foreign: http.Server[] = [];

beforeEach(() => {
  base = fs.mkdtempSync(path.join(os.tmpdir(), 'handover-agent-'));
  repo = makeRepo('app');
  pkg = path.join(repo, 'docs', 'handover');
  previousStateDir = process.env.HANDOVER_STATE_DIR;
  process.env.HANDOVER_STATE_DIR = path.join(base, 'state');
});

afterEach(async () => {
  while (handles.length > 0) await handles.pop()!.close().catch(() => {});
  for (const server of foreign.splice(0)) {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
  // Only processes this test started.
  for (const pid of pids) {
    if (pid !== process.pid && isProcessAlive(pid)) process.kill(pid, 'SIGKILL');
  }
  for (const pid of pids) await until(() => pid === process.pid || !isProcessAlive(pid));
  pids.clear();
  if (previousStateDir === undefined) delete process.env.HANDOVER_STATE_DIR;
  else process.env.HANDOVER_STATE_DIR = previousStateDir;
  // On Windows the parent of a background server holds the folder for a moment after the server is gone.
  await until(() => {
    try {
      fs.rmSync(base, { recursive: true, force: true });
      return true;
    } catch {
      return false;
    }
  });
});

function makeRepo(name: string): string {
  const dir = path.join(base, name);
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, 'package.json'), `{"name":"${name}","version":"1.0.0"}`);
  const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, stdio: 'ignore' });
  git('init', '-q');
  git('config', 'user.email', 'test@example.com');
  git('config', 'user.name', 'Test User');
  git('add', 'package.json');
  git('commit', '-qm', 'Initial commit');
  return dir;
}

interface Run {
  code: number;
  out: string;
  err: string;
}

/** Resolves when the process ended AND its output closed: a child holding our pipes would hang here. */
function handover(args: string[], options: { cwd?: string; env?: NodeJS.ProcessEnv } = {}): Promise<Run> {
  return new Promise((resolve) => {
    execFile(
      process.execPath,
      ['--import', tsx, cli, ...args],
      { cwd: options.cwd ?? repo, env: { ...process.env, ...options.env }, timeout: 60_000 },
      (error, out, err) => resolve({ code: error ? (typeof error.code === 'number' ? error.code : -1) : 0, out, err }),
    );
  });
}

const urlIn = (text: string): URL => new URL(/http:\/\/127\.0\.0\.1:\d+\/\?t=[\w-]+/.exec(text)![0]);

function record(packageDir = pkg): SessionRecord {
  const found = readRecord(packageKey(packageDir))!;
  pids.add(found.pid);
  return found;
}

async function agent(args: string[] = [], options: { cwd?: string; env?: NodeJS.ProcessEnv } = {}): Promise<URL> {
  const run = await handover(['ui', '--agent', '--no-open', ...args], options);
  expect(run.code, run.err).toBe(0);
  return urlIn(run.out);
}

function get(url: URL, route = '/api/setup'): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const req = http.get(
      { host: '127.0.0.1', port: url.port, path: route, agent: false, headers: { Cookie: `handover_ui=${url.searchParams.get('t')}` } },
      (res) => {
        let body = '';
        res.on('data', (chunk) => (body += chunk));
        res.on('end', () => resolve({ status: res.statusCode ?? 0, body }));
      },
    );
    req.on('error', reject);
  });
}

async function until(done: () => boolean, ms = 15_000): Promise<void> {
  const deadline = Date.now() + ms;
  while (!done()) {
    if (Date.now() > deadline) throw new Error('condition not reached');
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

/** A process on a port that answers anything and remembers what it was sent. */
async function intruder(): Promise<{ port: number; seen: string[] }> {
  const seen: string[] = [];
  const server = http.createServer((req, res) => {
    seen.push(`${req.method} ${req.url} ${JSON.stringify(req.headers)}`);
    res.end(JSON.stringify({ version: '2.15.0', agent: true, proof: 'me-lo-invento' }));
  });
  foreign.push(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { port: (server.address() as { port: number }).port, seen };
}

/** A server of another kit version, running inside the test. */
async function otherVersion(byAgent: boolean): Promise<{ handle: UiServerHandle; stopped: () => boolean }> {
  const key = packageKey(pkg);
  let stopped = false;
  const handle: UiServerHandle = await startUiServer({
    packageDir: pkg,
    repoDir: repo,
    session: {
      key,
      version: '0.0.1',
      agent: byAgent,
      onStop: () => {
        stopped = true;
        removeRecord(key, handle.token);
        void handle.close();
        handles.splice(handles.indexOf(handle), 1);
      },
    },
  });
  handles.push(handle);
  writeRecord({ pid: process.pid, port: handle.port, token: handle.token, version: '0.0.1', agent: byAgent, packageDir: key });
  return { handle, stopped: () => stopped };
}

function commandLine(pid: number): string {
  return process.platform === 'win32'
    ? execFileSync('powershell', ['-NoProfile', '-Command', `(Get-CimInstance Win32_Process -Filter "ProcessId=${pid}").CommandLine`], { encoding: 'utf8' })
    : execFileSync('ps', ['-ww', '-o', 'args=', '-p', String(pid)], { encoding: 'utf8' });
}

const everyFile = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? everyFile(path.join(dir, e.name)) : [path.join(dir, e.name)]));

describe('handover ui --agent', () => {
  it('returns with the address of a server that stays, and the second call reuses it', async () => {
    const url = await agent();
    const session = record();
    expect(session.agent).toBe(true);
    expect(isProcessAlive(session.pid)).toBe(true);
    const setup = await get(url);
    expect(setup.status).toBe(200);
    expect(JSON.parse(setup.body)).toMatchObject({ hasPackage: false, agent: true });
    expect(fs.existsSync(pkg)).toBe(false);

    const token = url.searchParams.get('t')!;
    expect(commandLine(session.pid)).toContain('--serve=');
    expect(commandLine(session.pid)).not.toContain(token);
    for (const file of everyFile(repo)) expect(fs.readFileSync(file).includes(token), file).toBe(false);
    for (const file of everyFile(path.join(base, 'state'))) {
      if (file.endsWith('.log')) expect(fs.readFileSync(file, 'utf8')).not.toContain(token);
      else if (process.platform !== 'win32') expect(fs.statSync(file).mode & 0o777).toBe(0o600);
    }

    expect((await agent()).href).toBe(url.href);
    const plain = await handover(['ui', '--no-open']);
    expect(plain.code).toBe(0);
    expect(plain.out).toContain('ya estaba abierta');
    expect(urlIn(plain.out).href).toBe(url.href);
  }, 90_000);

  it('returns to a shell that captures its output, also in a folder with spaces and accents', async () => {
    const dir = makeRepo("mi app d'ñ (v2)");
    const quoted = [process.execPath, '--import', tsx, cli, 'ui', '--agent', '--no-open'];
    // `out=$(…)` waits for every holder of the pipe: a server that kept it would hang the shell.
    const [shell, args] =
      process.platform === 'win32'
        ? ['powershell', ['-NoProfile', '-Command', `$out = & ${quoted.map((a) => `'${a.replace(/'/g, "''")}'`).join(' ')}; $out`]]
        : ['sh', ['-c', 'out=$("$@"); echo "$out"', 'sh', ...quoted]];
    const out = execFileSync(shell as string, args as string[], { cwd: dir, encoding: 'utf8', timeout: 45_000 });
    const session = record(path.join(dir, 'docs', 'handover'));
    expect(session.token).toBe(urlIn(out).searchParams.get('t'));
    expect((await get(urlIn(out))).status).toBe(200);
  }, 90_000);

  it('discards a stale record', async () => {
    const key = packageKey(pkg);
    const gone = await intruder();
    const server = foreign.pop()!;
    await new Promise((resolve) => server.close(resolve));
    writeRecord({ pid: process.pid, port: gone.port, token: 'viejo', version: '0.0.1', agent: true, packageDir: key });
    const url = await agent();
    expect(record().token).toBe(url.searchParams.get('t'));
    expect(record().port).toBe(Number(url.port));
  }, 60_000);

  it('does not trust another server on the recorded port, nor hands it the token', async () => {
    const other = await intruder();
    const key = packageKey(pkg);
    const fake: SessionRecord = { pid: process.pid, port: other.port, token: 'secreto-del-registro', version: '2.15.0', agent: true, packageDir: key };

    writeRecord(fake);
    const stop = await handover(['ui', '--stop']);
    expect(stop.out).toContain('No hay ninguna interfaz web abierta');
    expect(readRecord(key)).toBeNull();

    writeRecord(fake);
    const url = await agent();
    record();
    expect(Number(url.port)).not.toBe(other.port);
    expect(other.seen.length).toBe(2);
    expect(other.seen.join('\n')).not.toContain('secreto-del-registro');
    expect(other.seen.join('\n')).not.toContain('POST');
  }, 60_000);

  it('gives each package its own server, and --stop closes only the one of this package', async () => {
    const second = makeRepo('otra');
    const first = await agent();
    const other = await agent([], { cwd: second });
    const one = record();
    const two = record(path.join(second, 'docs', 'handover'));
    expect(other.port).not.toBe(first.port);

    const stop = await handover(['ui', '--stop']);
    expect(stop.code, stop.err).toBe(0);
    expect(stop.out).toContain('Interfaz web detenida');
    await until(() => !isProcessAlive(one.pid));
    expect(readRecord(one.packageDir)).toBeNull();
    expect((await get(other)).status).toBe(200);
    expect(isProcessAlive(two.pid)).toBe(true);

    const again = await handover(['ui', '--stop']);
    expect(again.code).toBe(0);
    expect(again.out).toContain('No hay ninguna interfaz web abierta');
  }, 90_000);

  it('replaces a background server of another version and leaves one started by hand', async () => {
    const old = await otherVersion(true);
    const url = await agent();
    record();
    expect(old.stopped()).toBe(true);
    expect(Number(url.port)).not.toBe(old.handle.port);
    expect((await handover(['ui', '--stop'])).code).toBe(0);

    const byHand = await otherVersion(false);
    const next = await agent();
    record();
    expect(byHand.stopped()).toBe(false);
    expect(Number(next.port)).not.toBe(byHand.handle.port);
  }, 90_000);

  it('says why the background server could not start', async () => {
    const busy = await intruder();
    const run = await handover(['ui', '--agent', '--no-open', '--port', String(busy.port)]);
    expect(run.code).toBe(1);
    expect(run.err).toContain('No se pudo iniciar la interfaz web en segundo plano');
    expect(run.err).toContain('EADDRINUSE');
  }, 60_000);

  it('closes itself after the idle time and removes its record', async () => {
    await agent([], { env: { HANDOVER_UI_IDLE_MS: '3000' } });
    const session = record();
    await until(() => !isProcessAlive(session.pid), 30_000);
    expect(await findLive(packageKey(pkg))).toBeNull();
  }, 60_000);
});

describe('idle close', () => {
  it('waits while a browser is connected and counts the time without requests', async () => {
    let time = 0;
    let closed = 0;
    const handle = await startUiServer({ packageDir: pkg, repoDir: repo, idle: { ms: 1000, everyMs: 10, now: () => time, onIdle: () => (closed += 1) } });
    handles.push(handle);
    const tick = () => new Promise((resolve) => setTimeout(resolve, 60));
    const events = await new Promise<http.ClientRequest>((resolve) => {
      const req = http.get(
        { host: '127.0.0.1', port: handle.port, path: '/api/events', agent: false, headers: { Cookie: `handover_ui=${handle.token}` } },
        () => resolve(req),
      );
      req.on('error', () => {});
    });
    time = 5000;
    await tick();
    expect(closed).toBe(0);
    events.destroy();
    await tick();
    time = 5900;
    await tick();
    expect(closed).toBe(0);
    time = 6100;
    await tick();
    expect(closed).toBe(1);
  });
});

describe('handover init --docs', () => {
  const init = async (...args: string[]) => {
    const lines: string[] = [];
    const io = { log: (m: string) => lines.push(m), warn: (m: string) => lines.push(m), error: (m: string) => lines.push(m) };
    const code = await runCli(['init', '--dir', pkg, ...args], { io });
    return { code, out: lines.join('\n'), io };
  };

  it('creates exactly those documents, without the user manual, and check runs on the package', async () => {
    const run = await init('--docs', 'acta-entrega,manual-despliegue,acta-entrega');
    expect(run.code, run.out).toBe(0);
    expect(loadPackage(pkg).documents.map((d) => d.type)).toEqual(['manual-despliegue', 'acta-entrega']);
    expect(fs.readdirSync(path.join(pkg, 'documents')).sort()).toEqual(['acta-entrega', 'manual-despliegue']);

    const lines: string[] = [];
    await runCli(['check', '--dir', pkg], { io: { log: (m) => lines.push(m), warn: (m) => lines.push(m), error: (m) => lines.push(m) } });
    expect(lines.join('\n')).toMatch(/error|aviso/i);
    expect(lines.join('\n')).not.toMatch(/ENOENT|TypeError|manual-usuario/);
  });

  it('rejects unknown or empty names, listing the valid ones, and writes nothing', async () => {
    for (const value of ['manual-despliegue,acta', ',']) {
      const run = await init(`--docs=${value}`);
      expect(run.code).toBe(1);
      expect(run.out).toContain('Tipos válidos: manual-usuario,');
      expect(run.out).toContain('guias-rapidas');
    }
    expect(fs.existsSync(pkg)).toBe(false);
  });

  it('never overwrites a package', async () => {
    expect((await init('--docs', 'acta-entrega')).code).toBe(0);
    const manifest = path.join(pkg, 'handover.yaml');
    const before = fs.readFileSync(manifest, 'utf8');
    const again = await init('--docs', 'manual-tecnico');
    expect(again.code).toBe(1);
    expect(again.out).toContain('no lo sobrescribe');
    expect(fs.readFileSync(manifest, 'utf8')).toBe(before);
    expect(fs.existsSync(path.join(pkg, 'documents', 'manual-tecnico'))).toBe(false);
  });
});

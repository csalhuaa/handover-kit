import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { isProcessAlive, runTracked } from '../src/proc.js';

const node = process.execPath;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitGone(pid: number, ms = 5000): Promise<boolean> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (!isProcessAlive(pid)) return true;
    await sleep(100);
  }
  return !isProcessAlive(pid);
}


describe('runTracked', () => {
  it('returns stdout on success and rejects with the exit code otherwise', async () => {
    const ok = await runTracked(node, ['-e', 'process.stdout.write("hola")'], { timeoutMs: 20_000 });
    expect(ok.stdout).toBe('hola');
    await expect(
      runTracked(node, ['-e', 'process.stderr.write("mal"); process.exit(3)'], { timeoutMs: 20_000 }),
    ).rejects.toThrow(/code 3: mal/);
  });

  it('kills the whole process tree on timeout, child included', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'handover-proc-'));
    const pidFile = path.join(dir, 'child.pid');
    const parent = `
      const { spawn } = require('node:child_process');
      const c = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
      require('node:fs').writeFileSync(${JSON.stringify(pidFile)}, String(c.pid));
      setInterval(() => {}, 1000);
    `;
    const started = Date.now();
    await expect(runTracked(node, ['-e', parent], { timeoutMs: 2500 })).rejects.toThrow(/did not finish/);
    expect(Date.now() - started).toBeLessThan(15_000);
    const childPid = Number(fs.readFileSync(pidFile, 'utf8'));
    expect(childPid).toBeGreaterThan(0);
    expect(await waitGone(childPid)).toBe(true);
    fs.rmSync(dir, { recursive: true, force: true });
  }, 30_000);
});

describe('exit cleanup', () => {
  it('kills tracked processes and runs exit hooks when the CLI exits', async () => {
    const script = `
      import { spawn } from 'node:child_process';
      import { trackProcess, onProcessExit } from ${JSON.stringify(new URL('../src/proc.ts', import.meta.url).href)};
      const c = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
      trackProcess(c.pid);
      onProcessExit(() => process.stdout.write('HOOK\\n'));
      process.stdout.write('CHILD=' + c.pid + '\\n');
      setTimeout(() => process.exit(0), 300);
    `;
    const out = await new Promise<string>((resolve, reject) => {
      const p = spawn(node, ['--import', 'tsx', '--input-type=module', '-e', script], {
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      let text = '';
      let err = '';
      p.stdout.on('data', (b: Buffer) => (text += b.toString()));
      p.stderr.on('data', (b: Buffer) => (err += b.toString()));
      p.on('close', (code) => (code === 0 ? resolve(text) : reject(new Error(err))));
    });
    const childPid = Number(/CHILD=(\d+)/.exec(out)?.[1]);
    expect(out).toContain('HOOK');
    expect(childPid).toBeGreaterThan(0);
    expect(await waitGone(childPid)).toBe(true);
  }, 30_000);
});

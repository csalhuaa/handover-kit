import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { runCli } from '../src/commands.js';
import { installBundledSkills } from '../src/skills-install.js';

const temps: string[] = [];
function makeTmp(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  temps.push(dir);
  return dir;
}

afterEach(() => {
  while (temps.length > 0) {
    fs.rmSync(temps.pop()!, { recursive: true, force: true });
  }
});

describe('installBundledSkills', () => {
  it('installs into ~/.agents/skills and detected agent folders only', () => {
    const home = makeTmp('handover-skills-home-');
    fs.mkdirSync(path.join(home, '.claude'), { recursive: true });
    fs.mkdirSync(path.join(home, '.codex'), { recursive: true });

    const res = installBundledSkills({ home });
    expect(res.installed).toContain('entrega');
    expect(res.targets).toEqual([
      path.join(home, '.agents', 'skills'),
      path.join(home, '.claude', 'skills'),
      path.join(home, '.codex', 'skills'),
    ]);
    expect(fs.existsSync(path.join(home, '.agents', 'skills', 'entrega', 'SKILL.md'))).toBe(true);
    expect(fs.existsSync(path.join(home, '.claude', 'skills', 'entrega', 'SKILL.md'))).toBe(true);
    expect(fs.existsSync(path.join(home, '.codex', 'skills', 'entrega', 'SKILL.md'))).toBe(true);
    expect(fs.existsSync(path.join(home, '.gemini', 'skills'))).toBe(false);
  });

  it('installs only into the selected --target', () => {
    const home = makeTmp('handover-skills-codex-');
    const res = installBundledSkills({ home, target: 'codex' });
    expect(res.targets).toEqual([path.join(home, '.codex', 'skills')]);
    expect(fs.existsSync(path.join(home, '.codex', 'skills', 'guia-visual', 'SKILL.md'))).toBe(true);
    expect(fs.existsSync(path.join(home, '.agents', 'skills'))).toBe(false);
  });

  it('installs into <cwd>/.agents/skills with local: true', () => {
    const cwd = makeTmp('handover-skills-local-');
    const res = installBundledSkills({ cwd, local: true });
    expect(res.targets).toEqual([path.join(cwd, '.agents', 'skills')]);
    expect(fs.existsSync(path.join(cwd, '.agents', 'skills', 'manual-usuario', 'SKILL.md'))).toBe(true);
  });

  it('runs via CLI: handover skills install --local', async () => {
    const cwd = makeTmp('handover-skills-cli-');
    const prev = process.cwd();
    const logs: string[] = [];
    const errors: string[] = [];
    process.chdir(cwd);
    try {
      const code = await runCli(['skills', 'install', '--local'], {
        io: { log: (m) => logs.push(m), warn: () => {}, error: (m) => errors.push(m) },
      });
      expect(code).toBe(0);
      expect(errors).toEqual([]);
      expect(logs.join('\n')).toContain('skills');
      expect(fs.existsSync(path.join(cwd, '.agents', 'skills', 'entrega', 'SKILL.md'))).toBe(true);
    } finally {
      process.chdir(prev);
    }
  });
});

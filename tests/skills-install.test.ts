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

/** Where --force keeps a replaced skill: next to the skills folder, so agents do not load it twice. */
const kept = (dir: string): string => path.join(`${fs.realpathSync(path.dirname(dir))}.anterior`, path.basename(dir));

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

const quietIo = () => {
  const out: string[] = [];
  return { out, io: { log: (m: string) => out.push(m), warn: (m: string) => out.push(m), error: (m: string) => out.push(m) } };
};
const skillsRoot = (home: string) => path.join(home, '.agents', 'skills');
const writeSkill = (dir: string, text: string) => {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'SKILL.md'), text);
};
const link = (target: string, at: string) => {
  fs.mkdirSync(path.dirname(at), { recursive: true });
  fs.symlinkSync(target, at, process.platform === 'win32' ? 'junction' : 'dir');
};
const readSkill = (dir: string) => fs.readFileSync(path.join(dir, 'SKILL.md'), 'utf8');

describe("installBundledSkills leaves other people's skills alone", () => {
  it('every bundled skill says handover, which identifies installs without marker', () => {
    const dir = path.resolve(__dirname, '..', 'skills');
    const names = fs.readdirSync(dir);
    expect(names.length).toBeGreaterThanOrEqual(12);
    for (const name of names) expect(readSkill(path.join(dir, name))).toContain('handover');
  });

  it('keeps a personal skill, installs the rest and writes the marker', () => {
    const home = makeTmp('handover-skills-own-');
    const mine = path.join(skillsRoot(home), 'entrega');
    writeSkill(mine, 'my own skill');
    const res = installBundledSkills({ home, version: '9.9.9' });
    expect(readSkill(mine)).toBe('my own skill');
    expect(res.skipped).toEqual([{ path: mine, reason: 'foreign' }]);
    expect(res.installed).not.toContain('entrega');
    expect(res.installed).toContain('guia-visual');
    const marker = fs.readFileSync(path.join(skillsRoot(home), 'guia-visual', '.handover-docs.json'), 'utf8');
    expect(JSON.parse(marker)).toEqual({ version: '9.9.9' });
  });

  it('replaces a folder with the marker or from an install before the marker', () => {
    const home = makeTmp('handover-skills-old-');
    const old = path.join(skillsRoot(home), 'entrega');
    const marked = path.join(skillsRoot(home), 'guia-visual');
    writeSkill(old, 'run handover init');
    writeSkill(marked, 'edited');
    fs.writeFileSync(path.join(marked, '.handover-docs.json'), '{}');
    const res = installBundledSkills({ home });
    expect(res.skipped).toEqual([]);
    expect(readSkill(old)).not.toBe('run handover init');
    expect(readSkill(marked)).not.toBe('edited');
  });

  it('--force keeps a personal folder outside the skills folder, then a second one', () => {
    const home = makeTmp('handover-skills-force-');
    const mine = path.join(skillsRoot(home), 'entrega');
    writeSkill(mine, 'first');
    installBundledSkills({ home, force: true });
    expect(readSkill(kept(mine))).toBe('first');
    fs.rmSync(mine, { recursive: true });
    writeSkill(mine, 'second');
    const res = installBundledSkills({ home, force: true });
    expect(res.backups).toEqual([{ from: mine, to: `${kept(mine)}-2` }]);
    expect(readSkill(`${kept(mine)}-2`)).toBe('second');
    expect(readSkill(mine)).toContain('handover');
  });

  it('never replaces or writes through a linked skill folder, even with --force', () => {
    const home = makeTmp('handover-skills-link-');
    const elsewhere = makeTmp('handover-skills-target-');
    writeSkill(elsewhere, 'run handover, linked');
    const linked = path.join(skillsRoot(home), 'entrega');
    link(elsewhere, linked);
    const res = installBundledSkills({ home, force: true });
    expect(res.skipped).toEqual([{ path: linked, reason: 'link' }]);
    expect(readSkill(elsewhere)).toBe('run handover, linked');
    expect(fs.readdirSync(elsewhere)).toEqual(['SKILL.md']);
  });

  it('writes once when two roots are the same folder', () => {
    const home = makeTmp('handover-skills-same-');
    fs.mkdirSync(skillsRoot(home), { recursive: true });
    link(skillsRoot(home), path.join(home, '.claude', 'skills'));
    const res = installBundledSkills({ home });
    expect(res.targets).toEqual([skillsRoot(home)]);
    expect(res.skipped).toEqual([]);
  });

  it('expands ~/ and rejects a mistyped agent name without creating anything', () => {
    const home = makeTmp('handover-skills-tilde-');
    const cwd = makeTmp('handover-skills-typo-');
    expect(installBundledSkills({ home, cwd, target: '~/my-skills' }).targets).toEqual([path.join(home, 'my-skills')]);
    expect(() => installBundledSkills({ home, cwd, target: 'cluade' })).toThrow(/claude/);
    expect(fs.readdirSync(cwd)).toEqual([]);
  });

  it('CLI reports skipped items and exits 1 only when nothing was installed', async () => {
    const home = makeTmp('handover-skills-report-');
    const dest = path.join(home, 'dest');
    const mine = path.join(dest, 'entrega');
    writeSkill(mine, 'mine');
    const some = quietIo();
    expect(await runCli(['skills', 'install', '--target', dest], { io: some.io })).toBe(0);
    expect(some.out.join('\n')).toContain(mine);
    expect(some.out.join('\n')).toContain('--force');

    for (const name of fs.readdirSync(dest)) writeSkill(path.join(dest, name), 'mine');
    for (const name of fs.readdirSync(dest)) fs.rmSync(path.join(dest, name, '.handover-docs.json'), { force: true });
    const none = quietIo();
    expect(await runCli(['skills', 'install', `--target=${dest}`], { io: none.io })).toBe(1);
    expect(none.out.join('\n')).toContain('No se instaló ninguna skill');

    const typo = quietIo();
    expect(await runCli(['skills', 'install', '--target', 'cluade'], { io: typo.io })).toBe(1);
    expect(typo.out.join('\n')).toContain('Destino desconocido');
  });
});

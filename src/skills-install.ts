import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export type SkillTargetKey = 'agents' | 'claude' | 'codex' | 'antigravity';

export const SKILL_TARGETS: Record<SkillTargetKey, { parent: string; subdir: string }> = {
  agents: { parent: '.agents', subdir: 'skills' },
  claude: { parent: '.claude', subdir: 'skills' },
  codex: { parent: '.codex', subdir: 'skills' },
  antigravity: { parent: '.gemini', subdir: 'skills' },
};

export interface InstallSkillsOptions {
  /** Target agent name (`agents`, `claude`, `codex`, `antigravity`, `all`) or a custom directory path. */
  target?: string;
  /** Install into `<cwd>/.agents/skills` for the current repository only. */
  local?: boolean;
  cwd?: string;
  home?: string;
  sourceDir?: string;
}

export interface InstallSkillsResult {
  installed: string[];
  targets: string[];
}

export function bundledSkillsDir(): string {
  const here = path.dirname(fileURLToPath(import.meta.url));
  return path.resolve(here, '..', 'skills');
}

function resolveTargets(options: InstallSkillsOptions): string[] {
  const cwd = path.resolve(options.cwd ?? process.cwd());
  const home = path.resolve(options.home ?? os.homedir());

  if (options.local) {
    return [path.join(cwd, '.agents', 'skills')];
  }

  const target = options.target?.trim();
  if (target) {
    if (target === 'all') {
      return (Object.keys(SKILL_TARGETS) as SkillTargetKey[]).map((key) =>
        path.join(home, SKILL_TARGETS[key].parent, SKILL_TARGETS[key].subdir),
      );
    }
    if (target in SKILL_TARGETS) {
      const cfg = SKILL_TARGETS[target as SkillTargetKey];
      return [path.join(home, cfg.parent, cfg.subdir)];
    }
    return [path.resolve(cwd, target)];
  }

  // Default: always install into ~/.agents/skills, plus any detected agent config dir.
  const out = [path.join(home, SKILL_TARGETS.agents.parent, SKILL_TARGETS.agents.subdir)];
  for (const key of ['claude', 'codex', 'antigravity'] as const) {
    const cfg = SKILL_TARGETS[key];
    if (fs.existsSync(path.join(home, cfg.parent))) {
      out.push(path.join(home, cfg.parent, cfg.subdir));
    }
  }
  return out;
}

/** Copies the bundled skills into the target directories (overwrite in place). */
export function installBundledSkills(options: InstallSkillsOptions = {}): InstallSkillsResult {
  const sourceDir = path.resolve(options.sourceDir ?? bundledSkillsDir());
  if (!fs.existsSync(sourceDir)) {
    throw new Error(`No se encontró la carpeta de skills: ${sourceDir}`);
  }

  const skillNames = fs
    .readdirSync(sourceDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && fs.existsSync(path.join(sourceDir, entry.name, 'SKILL.md')))
    .map((entry) => entry.name)
    .sort();

  const targets = resolveTargets(options);
  for (const destRoot of targets) {
    fs.mkdirSync(destRoot, { recursive: true });
    for (const name of skillNames) {
      fs.cpSync(path.join(sourceDir, name), path.join(destRoot, name), { recursive: true, force: true });
    }
  }

  return { installed: skillNames, targets };
}

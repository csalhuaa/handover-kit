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

/** Written in every skill folder the kit installs, so a later install knows it may replace it. */
export const SKILL_MARKER = '.handover-docs.json';

export interface InstallSkillsOptions {
  /** Target agent name (`agents`, `claude`, `codex`, `antigravity`, `all`) or a custom directory path. */
  target?: string;
  /** Install into `<cwd>/.agents/skills` for the current repository only. */
  local?: boolean;
  /** Replace a folder that is not the kit's, after renaming it. Never applies to links. */
  force?: boolean;
  /** Kit version written in the marker file. */
  version?: string;
  cwd?: string;
  home?: string;
  sourceDir?: string;
}

/** `foreign`: someone else's folder; `link`: a symlink or junction; `not-folder`: a file, or a destination that is no directory. */
export type SkillSkipReason = 'foreign' | 'link' | 'not-folder';

export interface InstallSkillsResult {
  installed: string[];
  targets: string[];
  skipped: Array<{ path: string; reason: SkillSkipReason }>;
  backups: Array<{ from: string; to: string }>;
}

export class UnknownSkillTargetError extends Error {
  constructor(readonly target: string, readonly names: string[]) {
    super(`Unknown skills target "${target}" (${names.join(', ')})`);
  }
}

export class MissingSkillsError extends Error {
  constructor(readonly dir: string) {
    super(`Skills folder not found: ${dir}`);
  }
}

export function bundledSkillsDir(): string {
  const here = path.dirname(fileURLToPath(import.meta.url));
  return path.resolve(here, '..', 'skills');
}

function resolveTargets(options: InstallSkillsOptions): string[] {
  const cwd = path.resolve(options.cwd ?? process.cwd());
  const home = path.resolve(options.home ?? os.homedir());
  const rootOf = (key: SkillTargetKey) => path.join(home, SKILL_TARGETS[key].parent, SKILL_TARGETS[key].subdir);
  const keys = Object.keys(SKILL_TARGETS) as SkillTargetKey[];

  if (options.local) {
    return [path.join(cwd, '.agents', 'skills')];
  }

  const target = options.target?.trim();
  if (target) {
    if (target === 'all') return keys.map(rootOf);
    if (keys.includes(target as SkillTargetKey)) return [rootOf(target as SkillTargetKey)];
    if (target === '~' || /^~[\\/]/.test(target)) return [path.join(home, target.slice(1))];
    // A bare word is a mistyped agent name far more often than a folder; `./name` asks for the folder.
    if (target !== '.' && target !== '..' && !/[\\/]/.test(target)) throw new UnknownSkillTargetError(target, [...keys, 'all']);
    return [path.resolve(cwd, target)];
  }

  // Default: always install into ~/.agents/skills, plus any detected agent config dir.
  const out = [rootOf('agents')];
  for (const key of ['claude', 'codex', 'antigravity'] as const) {
    if (fs.existsSync(path.join(home, SKILL_TARGETS[key].parent))) out.push(rootOf(key));
  }
  return out;
}

const lstat = (file: string): fs.Stats | undefined => fs.lstatSync(file, { throwIfNoEntry: false });

/** Ours when it has the marker or, for installs made before the marker, when its SKILL.md is about handover. */
function isKitSkill(dir: string): boolean {
  if (fs.existsSync(path.join(dir, SKILL_MARKER))) return true;
  const skill = path.join(dir, 'SKILL.md');
  return fs.existsSync(skill) && fs.statSync(skill).isFile() && fs.readFileSync(skill, 'utf8').includes('handover');
}

/** `<name>.anterior`, then `-2`, `-3`… */
function freeBackupPath(dir: string): string {
  // Outside the skills folder: agents would load a copy left inside as a duplicate skill.
  const base = path.join(`${path.dirname(dir)}.anterior`, path.basename(dir));
  let candidate = base;
  for (let n = 2; lstat(candidate); n++) candidate = `${base}-${n}`;
  return candidate;
}

/** The real directory behind a destination root, created when missing; null when it does not lead to a directory. */
function realRoot(destRoot: string): string | null {
  try {
    if (!lstat(destRoot)) fs.mkdirSync(destRoot, { recursive: true });
    return fs.statSync(destRoot).isDirectory() ? fs.realpathSync(destRoot) : null;
  } catch {
    return null;
  }
}

/** Copies the bundled skills into the target directories, without touching skills that are not the kit's. */
export function installBundledSkills(options: InstallSkillsOptions = {}): InstallSkillsResult {
  const sourceDir = path.resolve(options.sourceDir ?? bundledSkillsDir());
  if (!fs.existsSync(sourceDir)) throw new MissingSkillsError(sourceDir);

  const skillNames = fs
    .readdirSync(sourceDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && fs.existsSync(path.join(sourceDir, entry.name, 'SKILL.md')))
    .map((entry) => entry.name)
    .sort();

  const installed = new Set<string>();
  const targets: string[] = [];
  const skipped: InstallSkillsResult['skipped'] = [];
  const backups: InstallSkillsResult['backups'] = [];
  const seen = new Set<string>();
  const marker = `${JSON.stringify({ version: options.version ?? '' })}\n`;

  for (const destRoot of resolveTargets(options)) {
    const real = realRoot(destRoot);
    if (real === null) {
      skipped.push({ path: destRoot, reason: 'not-folder' });
      continue;
    }
    if (seen.has(real)) continue;
    seen.add(real);

    let wrote = false;
    for (const name of skillNames) {
      const dest = path.join(destRoot, name);
      const stat = lstat(dest);
      if (stat?.isSymbolicLink()) {
        skipped.push({ path: dest, reason: 'link' });
        continue;
      }
      if (stat && !(stat.isDirectory() && isKitSkill(dest))) {
        if (!stat.isDirectory() || !options.force) {
          skipped.push({ path: dest, reason: stat.isDirectory() ? 'foreign' : 'not-folder' });
          continue;
        }
        const backup = freeBackupPath(path.join(real, name));
        fs.mkdirSync(path.dirname(backup), { recursive: true });
        fs.renameSync(dest, backup);
        backups.push({ from: dest, to: backup });
      }
      fs.cpSync(path.join(sourceDir, name), dest, { recursive: true, force: true });
      // Removed first so that a link left in its place is not written through.
      fs.rmSync(path.join(dest, SKILL_MARKER), { force: true });
      fs.writeFileSync(path.join(dest, SKILL_MARKER), marker, 'utf8');
      installed.add(name);
      wrote = true;
    }
    if (wrote) targets.push(destRoot);
  }

  return { installed: [...installed].sort(), targets, skipped, backups };
}

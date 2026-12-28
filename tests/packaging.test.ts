import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse as parseYaml } from 'yaml';
import { formatVersion, runCli, type CliIo } from '../src/commands.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function readJson<T>(relPath: string): T {
  return JSON.parse(fs.readFileSync(path.join(ROOT, relPath), 'utf8')) as T;
}

function parseFrontmatter(content: string): Record<string, unknown> | null {
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(content);
  if (!match) return null;
  const parsed = parseYaml(match[1]);
  return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
    ? (parsed as Record<string, unknown>)
    : null;
}

describe('packaging & plugin metadata', () => {
  const pkg = readJson<{
    name: string;
    version: string;
    license?: string;
    bin?: Record<string, string>;
    files?: string[];
  }>('package.json');
  const plugin = readJson<{ name: string; version: string }>('.claude-plugin/plugin.json');
  const agyPlugin = readJson<{ name: string; version: string }>('.antigravity-plugin/plugin.json');
  const marketplace = readJson<{
    name: string;
    plugins: Array<{ name: string; source: string }>;
  }>('.claude-plugin/marketplace.json');

  it('keeps plugin.json version equal to package.json version', () => {
    expect(plugin.version).toBe(pkg.version);
  });

  it('keeps Antigravity plugin.json name and version synced', () => {
    expect(agyPlugin.name).toBe(plugin.name);
    expect(agyPlugin.version).toBe(pkg.version);
  });

  it('keeps marketplace entry name equal to plugin.json name', () => {
    const match = marketplace.plugins.find((entry) => entry.name === plugin.name);
    expect(match).toBeDefined();
    expect(match?.source).toBe('./');
  });

  it('has valid YAML frontmatter in every skills/*/SKILL.md', () => {
    const skillsDir = path.join(ROOT, 'skills');
    const dirs = fs
      .readdirSync(skillsDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name);

    expect(dirs.length).toBeGreaterThan(0);

    for (const dirName of dirs) {
      const skillPath = path.join(skillsDir, dirName, 'SKILL.md');
      expect(fs.existsSync(skillPath), `Missing ${skillPath}`).toBe(true);
      const fm = parseFrontmatter(fs.readFileSync(skillPath, 'utf8'));
      expect(fm, `Missing frontmatter in ${skillPath}`).not.toBeNull();
      expect(fm?.name).toBe(dirName);
      expect(typeof fm?.description).toBe('string');
      expect((fm?.description as string).trim().length).toBeGreaterThan(0);
    }
  });

  it('includes dist, templates, skills and guide in package.json files', () => {
    expect(pkg.files).toEqual(expect.arrayContaining(['dist', 'templates', 'skills', 'guide']));
  });

  it('points bin.handover to an existing built file when dist is present', () => {
    if (!fs.existsSync(path.join(ROOT, 'dist'))) {
      return;
    }
    expect(pkg.bin?.handover).toBeDefined();
    const binPath = path.resolve(ROOT, pkg.bin!.handover);
    expect(fs.existsSync(binPath)).toBe(true);
  });

  it('prints package.json version for --version and -v', async () => {
    for (const flag of ['--version', '-v']) {
      const logs: string[] = [];
      const io: CliIo = {
        log: (m) => logs.push(m),
        warn: () => {},
        error: () => {},
      };
      const code = await runCli([flag], { io });
      expect(code).toBe(0);
      expect(logs).toEqual([pkg.version]);
    }
  });

  it('formats the version with build metadata only when available', () => {
    expect(formatVersion('2.2.0')).toBe('2.2.0');
    expect(formatVersion('2.2.0', {})).toBe('2.2.0');
    expect(formatVersion('2.2.0', { commit: 'abc1234', date: '2026-12-20' })).toBe('2.2.0 (abc1234, 2026-12-20)');
    expect(formatVersion('2.2.0', { date: '2026-12-20' })).toBe('2.2.0 (2026-12-20)');
  });
});

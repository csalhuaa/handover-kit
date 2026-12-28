import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { usageForCommand } from '../src/commands.js';
import { getStrings } from '../src/i18n.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('handover --help', () => {
  const source = fs.readFileSync(path.join(ROOT, 'src', 'commands.ts'), 'utf8');
  const commands = [...source.slice(source.indexOf('export async function runCli(')).matchAll(/case '([\w-]+)':/g)].map((m) => m[1]);

  it.each(['es', 'en'] as const)('lists every command of runCli (%s)', (locale) => {
    const usage = getStrings(locale).cli.usage;
    expect(commands).toContain('skills');
    expect(commands.filter((c) => !usageForCommand(c, usage))).toEqual([]);
    expect(usage).toContain('skills install');
    expect(usage).toContain('--check [--dir');
    expect(usage).toMatch(/diagrams <(archivo|file)\.flujo\.yaml>/);
  });
});

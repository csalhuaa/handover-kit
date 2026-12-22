import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { runCli, type CliIo } from '../src/commands.js';
import { listGuideTopics } from '../src/guide.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function capture(): { io: CliIo; logs: string[]; errors: string[] } {
  const logs: string[] = [];
  const errors: string[] = [];
  return {
    io: { log: (m) => logs.push(m), warn: () => {}, error: (m) => errors.push(m) },
    logs,
    errors,
  };
}

describe('handover guide', () => {
  it('lists every topic with a one-line description', async () => {
    const { io, logs } = capture();
    const code = await runCli(['guide'], { io });
    expect(code).toBe(0);
    const topics = listGuideTopics();
    expect(topics.length).toBeGreaterThan(0);
    for (const t of topics) {
      expect(t.description, `topic ${t.id} needs a description`).not.toBe('');
      expect(logs.some((l) => l.includes(t.id) && l.includes(t.description))).toBe(true);
    }
  });

  it('prints the markdown of a topic without the frontmatter', async () => {
    const { io, logs } = capture();
    const code = await runCli(['guide', 'sbom'], { io });
    expect(code).toBe(0);
    const out = logs.join('\n');
    expect(out).toContain('# Dependencies from an SBOM');
    expect(out).not.toContain('description:');
    expect(out.startsWith('---')).toBe(false);
  });

  it('fails on an unknown topic and lists the available ones', async () => {
    const { io, logs, errors } = capture();
    const code = await runCli(['guide', 'nope'], { io });
    expect(code).toBe(1);
    expect(logs).toEqual([]);
    expect(errors[0]).toContain('"nope"');
    expect(errors.join('\n')).toContain('sbom');
  });

  it('rejects topic names that try to leave the guide folder', async () => {
    const { io, errors } = capture();
    expect(await runCli(['guide', '../package'], { io })).toBe(1);
    expect(errors[0]).toContain('Unknown guide topic');
  });

  it('every `handover guide <topic>` mentioned in a skill or guide exists', () => {
    const ids = new Set(listGuideTopics().map((t) => t.id));
    const files: string[] = [];
    for (const dir of fs.readdirSync(path.join(ROOT, 'skills'))) {
      files.push(path.join(ROOT, 'skills', dir, 'SKILL.md'));
    }
    for (const f of fs.readdirSync(path.join(ROOT, 'guide'))) files.push(path.join(ROOT, 'guide', f));
    for (const file of files) {
      const text = fs.readFileSync(file, 'utf8');
      for (const m of text.matchAll(/handover guide ([a-z0-9-]+)/g)) {
        expect(ids.has(m[1]), `${path.relative(ROOT, file)} points to unknown topic ${m[1]}`).toBe(true);
      }
    }
  });

  it('keeps the skills lean: entrega at most 8 KB, every other skill at most 6 KB', () => {
    for (const dir of fs.readdirSync(path.join(ROOT, 'skills'))) {
      const size = Buffer.byteLength(fs.readFileSync(path.join(ROOT, 'skills', dir, 'SKILL.md'), 'utf8').replace(/\r\n/g, '\n'), 'utf8');
      const limit = dir === 'entrega' ? 8192 : 6144;
      expect(size, `skills/${dir}/SKILL.md is ${size} bytes`).toBeLessThanOrEqual(limit);
    }
  });
});

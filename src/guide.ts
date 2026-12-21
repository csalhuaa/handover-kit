import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** One topic of `handover guide`: a markdown file in `guide/` with a `description:` frontmatter line. */
export interface GuideTopic {
  id: string;
  description: string;
  body: string;
}

/** Folder shipped with the package, resolved like `templates/` (relative to dist/ or src/). */
export function resolveGuideDir(): string {
  const here = path.dirname(fileURLToPath(import.meta.url));
  return path.resolve(here, '..', 'guide');
}

function parseTopic(id: string, raw: string): GuideTopic {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(raw);
  let description = '';
  let body = raw;
  if (match) {
    const line = /^description:\s*(.+)$/m.exec(match[1]);
    description = line ? line[1].trim().replace(/^["']|["']$/g, '') : '';
    body = raw.slice(match[0].length);
  }
  return { id, description, body: body.replace(/^\s+/, '') };
}

export function listGuideTopics(dir: string = resolveGuideDir()): GuideTopic[] {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.md'))
    .sort()
    .map((f) => parseTopic(f.slice(0, -3), fs.readFileSync(path.join(dir, f), 'utf8')));
}

export function findGuideTopic(id: string, dir: string = resolveGuideDir()): GuideTopic | undefined {
  if (!/^[a-z0-9-]+$/.test(id)) return undefined;
  return listGuideTopics(dir).find((t) => t.id === id);
}

export function formatGuideList(topics: GuideTopic[]): string[] {
  const width = Math.max(0, ...topics.map((t) => t.id.length));
  return [
    'Topics (run `handover guide <topic>` to print one):',
    ...topics.map((t) => `  ${t.id.padEnd(width)}  ${t.description}`),
  ];
}

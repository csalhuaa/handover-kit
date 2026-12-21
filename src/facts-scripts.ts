import path from 'node:path';
import YAML, { isMap, isScalar, LineCounter } from 'yaml';
import type { ScriptFact } from './facts-types.js';
import { certain, markUncertain, oneLine, redactCommand } from './facts-util.js';

export function isPackageJson(rel: string): boolean {
  return rel === 'package.json' || rel.endsWith('/package.json');
}
export function isMakefile(rel: string): boolean {
  return /(^|\/)(GNUmakefile|makefile|Makefile)$/.test(rel);
}
export function isJustfile(rel: string): boolean {
  return /(^|\/)(justfile|Justfile|\.justfile)$/.test(rel);
}
export function isTaskfile(rel: string): boolean {
  return /(^|\/)Taskfile\.ya?ml$/i.test(rel);
}

/** package.json `scripts`, one fact per script, with the line of its key. */
export function parsePackageScripts(text: string, file: string): ScriptFact[] {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return [];
  }
  if (!json || typeof json !== 'object') return [];
  const pkg = json as { name?: unknown; scripts?: unknown };
  const scripts = pkg.scripts;
  if (!scripts || typeof scripts !== 'object' || Array.isArray(scripts)) return [];
  const lines = text.split('\n');
  const start = lines.findIndex((l) => /^\s*"scripts"\s*:/.test(l));
  const indent = start >= 0 ? /^\s*/.exec(lines[start])![0] : '';
  const closesBlock = new RegExp(`^${indent}\\}`);
  const workspace = typeof pkg.name === 'string' ? pkg.name : path.posix.dirname(file) === '.' ? undefined : path.posix.dirname(file);
  const out: ScriptFact[] = [];
  for (const [name, command] of Object.entries(scripts as Record<string, unknown>)) {
    if (typeof command !== 'string') continue;
    const u = certain();
    let line = 1;
    let count = 0;
    if (start >= 0) {
      const re = new RegExp(`^\\s*${JSON.stringify(name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*:`);
      for (let i = start + 1; i < lines.length; i++) {
        if (closesBlock.test(lines[i])) break;
        if (re.test(lines[i])) {
          if (count === 0) line = i + 1;
          count++;
        }
      }
    }
    if (count > 1) markUncertain(u, `la clave "${name}" aparece ${count} veces en scripts: solo cuenta la ultima`, ['command']);
    out.push({ kind: 'npm', name, command: redactCommand(oneLine(command, 300)), ...(workspace ? { workspace } : {}), file, line, ...u });
  }
  return out;
}

/** Makefile targets with the first recipe line. Pattern rules, special targets and variables are skipped. */
export function parseMakefile(text: string, file: string): ScriptFact[] {
  const lines = text.split('\n');
  const out: ScriptFact[] = [];
  const dir = path.posix.dirname(file);
  for (let i = 0; i < lines.length; i++) {
    const m = /^([A-Za-z0-9_][A-Za-z0-9_.\-/$()%]*)\s*:(?![=:])\s*(.*)$/.exec(lines[i]);
    if (!m || lines[i].startsWith('\t') || lines[i].startsWith('.')) continue;
    const name = m[1];
    if (name.includes('%')) continue;
    const u = certain();
    if (name.includes('$')) markUncertain(u, `el nombre del objetivo usa variables (${name}) y no se expande`, ['name']);
    let command = '';
    for (let j = i + 1; j < lines.length; j++) {
      if (lines[j].startsWith('\t')) {
        command = lines[j].trim().replace(/^[@+-]+/, '');
        break;
      }
      if (lines[j].trim() !== '' && !lines[j].trim().startsWith('#')) break;
    }
    out.push({ kind: 'make', name, command: redactCommand(oneLine(command, 300)), ...(dir !== '.' ? { workspace: dir } : {}), file, line: i + 1, ...u });
  }
  return out;
}

/** justfile recipes (`name args:`). */
export function parseJustfile(text: string, file: string): ScriptFact[] {
  const lines = text.split('\n');
  const out: ScriptFact[] = [];
  const dir = path.posix.dirname(file);
  for (let i = 0; i < lines.length; i++) {
    const m = /^@?([A-Za-z_][A-Za-z0-9_-]*)(\s+[^:=]*)?:(?!=)/.exec(lines[i]);
    if (!m || /^\s/.test(lines[i])) continue;
    let command = '';
    for (let j = i + 1; j < lines.length; j++) {
      if (/^\s+\S/.test(lines[j])) {
        command = lines[j].trim().replace(/^[@-]+/, '');
        break;
      }
      if (lines[j].trim() !== '') break;
    }
    out.push({ kind: 'just', name: m[1], command: redactCommand(oneLine(command, 300)), ...(dir !== '.' ? { workspace: dir } : {}), file, line: i + 1, ...certain() });
  }
  return out;
}

/** Taskfile.yml tasks (first command). */
export function parseTaskfile(text: string, file: string): ScriptFact[] {
  const lc = new LineCounter();
  let doc;
  try {
    doc = YAML.parseDocument(text, { lineCounter: lc, merge: true, prettyErrors: false });
  } catch {
    return [];
  }
  if (doc.errors.length > 0) return [];
  const tasks = doc.get('tasks', true);
  if (!isMap(tasks)) return [];
  const dir = path.posix.dirname(file);
  const out: ScriptFact[] = [];
  for (const p of tasks.items) {
    if (!isScalar(p.key)) continue;
    const name = String(p.key.value);
    const js = (p.value && typeof (p.value as { toJSON?: () => unknown }).toJSON === 'function' ? (p.value as { toJSON: () => unknown }).toJSON() : p.value) as unknown;
    let command = '';
    if (typeof js === 'string') command = js;
    else if (Array.isArray(js)) command = String(js[0] ?? '');
    else if (js && typeof js === 'object') {
      const cmds = (js as { cmds?: unknown[] }).cmds;
      const first = Array.isArray(cmds) ? cmds[0] : undefined;
      command = typeof first === 'string' ? first : first && typeof first === 'object' && 'cmd' in first ? String((first as { cmd: unknown }).cmd) : first && typeof first === 'object' && 'task' in first ? `task ${String((first as { task: unknown }).task)}` : '';
    }
    const line = isScalar(p.key) && p.key.range ? lc.linePos(p.key.range[0]).line : 1;
    out.push({ kind: 'task', name, command: redactCommand(oneLine(command, 300)), ...(dir !== '.' ? { workspace: dir } : {}), file, line, ...certain() });
  }
  return out;
}

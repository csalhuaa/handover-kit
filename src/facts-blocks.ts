import type { Locale } from './config.js';
import { filterFactsByFile, knownDeclaringFiles, parseFileGlobs } from './facts-filter.js';
import { getFactsStrings } from './facts-i18n.js';
import {
  CHANGE_TYPES,
  type ChangeType,
  type EnvFact,
  type FactsData,
  type MigrationFact,
  type ScriptFact,
  type ServiceFact,
} from './facts-types.js';
import { matchesAnyGlob } from './facts-util.js';

export type FactsBlockKind = 'variables' | 'services' | 'migrations' | 'scripts' | 'changes';

const NAMES: Record<string, FactsBlockKind> = {
  VARIABLES: 'variables',
  SERVICIOS: 'services',
  SERVICES: 'services',
  MIGRACIONES: 'migrations',
  MIGRATIONS: 'migrations',
  SCRIPTS: 'scripts',
  CAMBIOS: 'changes',
  CHANGES: 'changes',
};

export const FACTS_BLOCK_NAMES: ReadonlySet<string> = new Set(Object.keys(NAMES));

export function factsBlockKind(name: string): FactsBlockKind | null {
  return NAMES[name] ?? null;
}

export interface FactsBlockTable {
  caption: string;
  headers: string[];
  rows: string[][];
  /** Advisory messages (lint warnings) for ambiguous facts shown as "[por confirmar]". */
  notices: string[];
}

export type FactsBlockResult = { ok: true; table: FactsBlockTable } | { ok: false; error: string };

/** Rows of [[CAMBIOS]] above which the list is cut unless `max=` is given. */
const DEFAULT_MAX_CHANGES = 60;

const TRUE_VALUES = new Set(['si', 'sí', 'yes', 'true']);

interface ParsedArgs {
  flags: Set<string>;
  values: Map<string, string>;
}

const KEY_ALIASES: Record<string, string> = {
  servicio: 'service',
  service: 'service',
  requeridas: 'required',
  required: 'required',
  origen: 'source',
  source: 'source',
  codigo: 'code',
  código: 'code',
  code: 'code',
  tipo: 'kind',
  kind: 'kind',
  tipos: 'types',
  types: 'types',
  archivo: 'file',
  max: 'max',
  maximo: 'max',
  máximo: 'max',
  file: 'file',
};

function parseArgs(raw: string | undefined, allowed: string[]): ParsedArgs | null {
  const out: ParsedArgs = { flags: new Set(), values: new Map() };
  for (const token of (raw ?? '').trim().split(/\s+/).filter(Boolean)) {
    const eq = token.indexOf('=');
    const key = KEY_ALIASES[(eq < 0 ? token : token.slice(0, eq)).toLowerCase()];
    if (!key || !allowed.includes(key)) return null;
    if (eq < 0) {
      if (key !== 'required') return null;
      out.flags.add(key);
    } else {
      const value = token.slice(eq + 1);
      if (!value) return null;
      out.values.set(key, value);
    }
  }
  return out;
}

const truthy = (args: ParsedArgs, key: string): boolean => args.flags.has(key) || TRUE_VALUES.has((args.values.get(key) ?? '').toLowerCase());

const originOf = (file: string, line: number): string => `${file}:${line}`;

/** Expands one facts block. Returns null when `name` is not a facts block. */
export function renderFactsBlock(
  name: string,
  rawArgs: string | undefined,
  allFacts: FactsData | undefined,
  locale: Locale,
  rawBlock: string,
): FactsBlockResult | null {
  const kind = factsBlockKind(name);
  if (!kind) return null;
  const s = getFactsStrings(locale);
  const b = s.blocks;
  const bad = (): FactsBlockResult => ({ ok: false, error: b.invalidArg(rawBlock, b.usage[kind]) });
  const allowedByKind: Record<FactsBlockKind, string[]> = {
    variables: ['service', 'file', 'required', 'source', 'code'],
    services: ['file', 'source'],
    migrations: ['source'],
    scripts: ['kind', 'source'],
    changes: ['types', 'source', 'max'],
  };
  const args = parseArgs(rawArgs, allowedByKind[kind]);
  if (!args) return bad();
  const withOrigin = truthy(args, 'source');
  const headersOf = (base: string[]): string[] => (withOrigin ? [...base, b.headers.origin] : base);
  const notices: string[] = [];
  const blockLabel = `[[${name}]]`;
  // A cell of an uncertain fact is replaced by the marker, never shown as a confident value.
  const cell = (fact: { uncertain: boolean; uncertainFields: string[] }, field: string, value: string): string =>
    fact.uncertain && fact.uncertainFields.includes(field) ? s.tbc : value;
  const noteUncertain = (id: string, fact: { uncertain: boolean; reasons: string[]; uncertainFields: string[] }): void => {
    if (fact.uncertain) notices.push(b.uncertain(blockLabel, id, fact.reasons));
  };
  // Without extracted data the block renders an explicit empty row; check reports the missing extraction.
  if (!allFacts) return { ok: true, table: { caption: b.captions[kind], headers: headersOf(b.headers[kind]), rows: [], notices: [] } };
  let facts: FactsData = allFacts;
  // `archivo=` / `file=`: only the compose files and env examples that match; uncertainty is recomputed on that subset.
  const fileArg = args.values.get('file');
  if (fileArg) {
    const globs = parseFileGlobs(fileArg);
    const known = knownDeclaringFiles(allFacts);
    if (globs.length === 0 || !known.some((f) => matchesAnyGlob(f, globs))) return { ok: false, error: b.noFileMatch(fileArg, known) };
    facts = { ...allFacts, ...filterFactsByFile(allFacts, globs) };
  }

  if (kind === 'variables') {
    const serviceFilter = args.values.get('service');
    let list: EnvFact[] = facts.env;
    if (serviceFilter) {
      const svc = facts.services.filter((x) => x.name === serviceFilter);
      if (svc.length === 0) return { ok: false, error: b.unknownService(serviceFilter, [...new Set(facts.services.map((x) => x.name))]) };
      list = list.filter((f) => f.services.includes(serviceFilter));
      for (const x of svc) {
        const unread = x.envFiles.filter((e) => e.resolved === null).map((e) => e.path);
        if (unread.length > 0) notices.push(b.incompleteEnvFile(serviceFilter, unread));
      }
    }
    if (!truthy(args, 'code')) list = list.filter((f) => !f.codeOnly);
    if (truthy(args, 'required')) list = list.filter((f) => f.required === 'yes' || f.required === 'no-default');
    const rows = list.map((f) => {
      const requiredText = f.required === 'yes' ? s.yes : f.required === 'no-default' ? s.noDefault : f.required === 'no' ? s.no : '—';
      const defaultText = f.secret ? (f.hasDefault === 'yes' ? s.hidden : '—') : f.default !== undefined ? (f.default === '' ? s.empty : f.default) : f.hasDefault === 'yes' ? s.tbc : '—';
      const exampleText = f.secret ? (f.hasExample ? s.hidden : '—') : f.example !== undefined ? f.example : f.hasExample ? s.tbc : '—';
      const shownName = f.codeOnly ? `${f.name} (${s.heuristic})` : f.name;
      const row = [shownName, f.services.join(', ') || '—', cell(f, 'required', requiredText), cell(f, 'default', defaultText), cell(f, 'example', exampleText)];
      if (withOrigin) row.push([originOf(f.origin.file, f.origin.line), ...(f.sources.length > 1 ? [`(+${f.sources.length - 1})`] : [])].join(' '));
      if (row.slice(2, 5).includes(s.tbc)) noteUncertain(f.name, f);
      return row;
    });
    return { ok: true, table: { caption: b.captions.variables, headers: headersOf(b.headers.variables), rows, notices } };
  }

  if (kind === 'services') {
    const rows = facts.services.map((x: ServiceFact) => {
      const imageText = [x.image, x.build ? `build: ${[x.build.context ?? '.', x.build.dockerfile].filter(Boolean).join(' / ')}` : ''].filter(Boolean).join('\n') || '—';
      const portsText = x.ports.map((p) => (p.host && p.container ? `${p.host}:${p.container}${p.protocol ? `/${p.protocol}` : ''}` : p.raw)).join('\n') || '—';
      const volumesText = x.volumes.map((v) => v.raw).join('\n') || '—';
      const depsText = x.dependsOn.map((d) => (d.condition ? `${d.service} (${d.condition})` : d.service)).join('\n') || '—';
      const hcText = x.healthcheck.disabled ? b.healthcheck.disabled : x.healthcheck.present ? (x.healthcheck.test ? x.healthcheck.test : b.healthcheck.present) : b.healthcheck.none;
      const restartText = [x.restart ? `restart: ${x.restart}` : '', x.user ? `user: ${x.user}` : ''].filter(Boolean).join('\n') || '—';
      const sameName = facts.services.filter((o) => o.name === x.name);
      const nameText = `${x.name}${sameName.length > 1 ? ` (${x.file})` : ''}${x.profiles.length > 0 ? ` (${s.profile}: ${x.profiles.join(', ')})` : ''}${x.uncertain && x.uncertainFields.includes('name') ? ` ${s.tbc}` : ''}`;
      const row = [
        nameText,
        cell(x, 'image', imageText),
        cell(x, 'ports', portsText),
        cell(x, 'volumes', volumesText),
        cell(x, 'dependsOn', depsText),
        cell(x, 'healthcheck', hcText),
        x.uncertain && (x.uncertainFields.includes('restart') || x.uncertainFields.includes('user')) ? s.tbc : restartText,
      ];
      if (withOrigin) row.push(originOf(x.file, x.line));
      noteUncertain(`${x.name} (${x.file}:${x.line})`, x);
      return row;
    });
    return { ok: true, table: { caption: b.captions.services, headers: headersOf(b.headers.services), rows, notices } };
  }

  if (kind === 'migrations') {
    const perDir = new Map<string, number>();
    const rows = facts.migrations.map((m: MigrationFact) => {
      const order = (perDir.get(m.dir) ?? 0) + 1;
      perDir.set(m.dir, order);
      const row = [String(order), cell(m, 'number', m.number ?? '—'), m.name, m.dir, m.down ? s.yes : s.no];
      if (withOrigin) row.push([originOf(m.file, m.line), ...(m.down ? [`down: ${m.down}`] : [])].join('\n'));
      noteUncertain(`${m.dir}/${m.name}`, m);
      return row;
    });
    return { ok: true, table: { caption: b.captions.migrations, headers: headersOf(b.headers.migrations), rows, notices } };
  }

  if (kind === 'scripts') {
    const wanted = args.values.get('kind')?.toLowerCase();
    if (wanted && !['npm', 'make', 'just', 'task'].includes(wanted)) return bad();
    const rows = facts.scripts
      .filter((x: ScriptFact) => !wanted || x.kind === wanted)
      .map((x) => {
        const scope = `${x.kind}${x.workspace ? `: ${x.workspace}` : ''}`;
        const row = [x.name, cell(x, 'command', x.command || '—'), scope];
        if (withOrigin) row.push(originOf(x.file, x.line));
        noteUncertain(`${x.name} (${x.file}:${x.line})`, x);
        return row;
      });
    return { ok: true, table: { caption: b.captions.scripts, headers: headersOf(b.headers.scripts), rows, notices } };
  }

  // changes
  const typesArg = args.values.get('types');
  let types: ChangeType[] = [...CHANGE_TYPES];
  if (typesArg) {
    const requested = typesArg.toLowerCase().split(',').map((t) => t.trim()).filter(Boolean);
    const aliases: Record<string, ChangeType> = { otros: 'other', otro: 'other' };
    const mapped = requested.map((t) => aliases[t] ?? t);
    if (mapped.length === 0 || mapped.some((t) => !(CHANGE_TYPES as readonly string[]).includes(t))) return bad();
    types = mapped as ChangeType[];
  }
  const ch = facts.changes;
  if (ch.uncertain) notices.push(b.changesNoRange(ch.reasons.join('; ')));
  const maxArg = args.values.get('max');
  if (maxArg !== undefined && !/^[1-9]\d*$/.test(maxArg)) return bad();
  const limit = maxArg !== undefined ? Number(maxArg) : DEFAULT_MAX_CHANGES;
  const allRows = CHANGE_TYPES.filter((t) => types.includes(t)).flatMap((t) =>
    ch.commits
      .filter((c) => c.type === t)
      .map((c) => [b.type[t], c.subject, c.hash.slice(0, 7), c.prs.map((n) => `#${n}`).join(', ') || '—']),
  );
  // A long history (typically a first delivery) is cut: the first rows plus one closing row with the rest.
  const rows = allRows.length > limit ? allRows.slice(0, limit) : allRows;
  if (allRows.length > limit && ch.to) {
    const range = ch.from ? `${ch.from.slice(0, 7)}..${ch.to.slice(0, 7)}` : ch.to.slice(0, 7);
    rows.push(['…', b.changesMore(allRows.length - limit, range), '', '']);
  }
  return { ok: true, table: { caption: b.captions.changes, headers: b.headers.changes, rows, notices } };
}

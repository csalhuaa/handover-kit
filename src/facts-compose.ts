import path from 'node:path';
import YAML, { isMap, isScalar, isSeq, LineCounter, type Document, type Node, type Pair } from 'yaml';
import type { EnvOccurrence } from './facts-env.js';
import type { ServiceFact } from './facts-types.js';
import { certain, isInterpolated, lineAt, markUncertain, oneLine, redactCommand } from './facts-util.js';

const COMPOSE_RE = /^(docker-)?compose([.-][^/]*)?\.ya?ml$/i;

export function isComposeFile(rel: string): boolean {
  return COMPOSE_RE.test(rel.split('/').pop() ?? rel);
}

/** Fields of a service that an `extends`, an `include` or an override can change. */
export const SERVICE_VALUE_FIELDS = ['image', 'ports', 'volumes', 'dependsOn', 'healthcheck', 'restart', 'user'] as const;

export interface ComposeResult {
  services: ServiceFact[];
  occurrences: EnvOccurrence[];
  problems: string[];
}

function str(v: unknown): string | undefined {
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  return undefined;
}

function pairKeyName(p: Pair): string | undefined {
  return isScalar(p.key) ? String(p.key.value) : undefined;
}

function nodeLine(lc: LineCounter, node: unknown): number | undefined {
  const range = (node as { range?: [number, number, number] } | null | undefined)?.range;
  return range ? lc.linePos(range[0]).line : undefined;
}

/** Replaces `#` comments with spaces (same length) so offsets and lines stay valid. */
function blankComments(text: string): string {
  return text
    .split('\n')
    .map((l) => {
      const m = /(^|\s)#/.exec(l);
      return m ? l.slice(0, m.index + m[1].length) + ' '.repeat(l.length - m.index - m[1].length) : l;
    })
    .join('\n');
}

function parsePort(raw: string): { host?: string; container?: string; protocol?: string } {
  if (isInterpolated(raw)) return {};
  let body = raw;
  let protocol: string | undefined;
  const slash = body.lastIndexOf('/');
  if (slash > 0 && /^(tcp|udp|sctp)$/i.test(body.slice(slash + 1))) {
    protocol = body.slice(slash + 1).toLowerCase();
    body = body.slice(0, slash);
  }
  if (body.includes('[')) return { protocol };
  const parts = body.split(':');
  if (parts.length === 1) return { container: parts[0], protocol };
  if (parts.length === 2) return { host: parts[0], container: parts[1], protocol };
  if (parts.length === 3) return { host: `${parts[0]}:${parts[1]}`, container: parts[2], protocol };
  return { protocol };
}

function envEntries(env: unknown): Array<{ name: string; value: string | null }> {
  const out: Array<{ name: string; value: string | null }> = [];
  if (Array.isArray(env)) {
    for (const item of env) {
      const s = str(item);
      if (s === undefined) continue;
      const eq = s.indexOf('=');
      if (eq < 0) out.push({ name: s.trim(), value: null });
      else out.push({ name: s.slice(0, eq).trim(), value: s.slice(eq + 1) });
    }
  } else if (env && typeof env === 'object') {
    for (const [k, v] of Object.entries(env as Record<string, unknown>)) out.push({ name: k, value: v === null || v === undefined ? null : (str(v) ?? null) });
  }
  return out.filter((e) => e.name);
}

/**
 * Reads one compose file. `knownFiles` lets `env_file` entries be resolved to repository files.
 * Nothing is expanded: interpolated values are flagged, `extends`/`include`/profiles make the service uncertain.
 */
export function parseCompose(text: string, file: string, knownFiles: ReadonlySet<string>): ComposeResult {
  const result: ComposeResult = { services: [], occurrences: [], problems: [] };
  const lc = new LineCounter();
  let doc: Document.Parsed;
  try {
    doc = YAML.parseDocument(text, { lineCounter: lc, merge: true, prettyErrors: false });
  } catch (err) {
    result.problems.push(`${file}: ${err instanceof Error ? err.message : String(err)}`);
    return result;
  }
  if (doc.errors.length > 0) {
    result.problems.push(`${file}: YAML invalido (${doc.errors[0].message.split('\n')[0]})`);
    return result;
  }
  const js = doc.toJS({ maxAliasCount: -1 }) as Record<string, unknown> | null;
  const services = js && typeof js === 'object' ? (js.services as Record<string, unknown> | undefined) : undefined;
  if (!services || typeof services !== 'object') return result;

  const servicesNode = doc.get('services', true) as Node | undefined;
  const pairs = isMap(servicesNode) ? servicesNode.items : [];
  const ranges: Array<{ name: string; start: number; end: number }> = [];
  const lineOfService = new Map<string, number>();
  for (const p of pairs) {
    const name = pairKeyName(p);
    if (!name) continue;
    lineOfService.set(name, nodeLine(lc, p.key) ?? 1);
    const keyStart = (p.key as { range?: [number, number, number] }).range?.[0] ?? 0;
    const valueEnd = (p.value as { range?: [number, number, number] } | null)?.range?.[1] ?? keyStart;
    ranges.push({ name, start: keyStart, end: valueEnd });
  }
  const serviceAt = (offset: number): string | undefined => ranges.find((r) => offset >= r.start && offset <= r.end)?.name;

  const includeRaw = js?.include;
  const includeText = includeRaw === undefined ? undefined : oneLine(JSON.stringify(includeRaw));
  const composeDir = path.posix.dirname(file);

  for (const [name, rawSvc] of Object.entries(services)) {
    const svc = (rawSvc && typeof rawSvc === 'object' ? rawSvc : {}) as Record<string, unknown>;
    const u = certain();
    const line = lineOfService.get(name) ?? 1;
    const fact: ServiceFact = {
      name,
      file,
      line,
      profiles: Array.isArray(svc.profiles) ? svc.profiles.map((p) => String(p)) : [],
      ports: [],
      volumes: [],
      dependsOn: [],
      healthcheck: { present: false },
      envFiles: [],
      environmentKeys: [],
      ...u,
    };

    const image = str(svc.image);
    if (image !== undefined) {
      fact.image = image;
      if (isInterpolated(image)) markUncertain(u, `imagen interpolada (${image})`, ['image']);
    }
    if (typeof svc.build === 'string') fact.build = { context: svc.build };
    else if (svc.build && typeof svc.build === 'object') {
      const b = svc.build as Record<string, unknown>;
      fact.build = { ...(str(b.context) !== undefined ? { context: str(b.context) } : {}), ...(str(b.dockerfile) !== undefined ? { dockerfile: str(b.dockerfile) } : {}) };
      if ([fact.build.context, fact.build.dockerfile].some((v) => v && isInterpolated(v))) markUncertain(u, 'build interpolado', ['image']);
    }

    if (Array.isArray(svc.ports)) {
      for (const item of svc.ports) {
        if (item && typeof item === 'object') {
          const o = item as Record<string, unknown>;
          const host = str(o.published);
          const container = str(o.target);
          const protocol = str(o.protocol);
          fact.ports.push({ raw: `${host ?? ''}:${container ?? ''}${protocol ? `/${protocol}` : ''}`, ...(host ? { host } : {}), ...(container ? { container } : {}), ...(protocol ? { protocol } : {}) });
        } else {
          const raw = str(item);
          if (raw === undefined) continue;
          const parsed = parsePort(raw);
          fact.ports.push({ raw, ...(parsed.host ? { host: parsed.host } : {}), ...(parsed.container ? { container: parsed.container } : {}), ...(parsed.protocol ? { protocol: parsed.protocol } : {}) });
          if (isInterpolated(raw)) markUncertain(u, `puerto interpolado (${raw})`, ['ports']);
        }
      }
    }

    if (Array.isArray(svc.volumes)) {
      for (const item of svc.volumes) {
        if (item && typeof item === 'object') {
          const o = item as Record<string, unknown>;
          fact.volumes.push({ raw: `${str(o.source) ?? ''}:${str(o.target) ?? ''}`, ...(str(o.source) ? { source: str(o.source) } : {}), ...(str(o.target) ? { target: str(o.target) } : {}), ...(str(o.type) ? { type: str(o.type) } : {}) });
        } else {
          const raw = str(item);
          if (raw === undefined) continue;
          const parts = raw.split(':');
          const hasDrive = /^[A-Za-z]$/.test(parts[0]) && parts.length > 2;
          const src = parts.length > 1 ? (hasDrive ? `${parts[0]}:${parts[1]}` : parts[0]) : undefined;
          const tgt = parts.length > 1 ? parts[hasDrive ? 2 : 1] : parts[0];
          fact.volumes.push({ raw, ...(src ? { source: src } : {}), target: tgt });
          if (isInterpolated(raw)) markUncertain(u, `volumen interpolado (${raw})`, ['volumes']);
        }
      }
    }

    if (Array.isArray(svc.depends_on)) {
      for (const d of svc.depends_on) fact.dependsOn.push({ service: String(d) });
    } else if (svc.depends_on && typeof svc.depends_on === 'object') {
      for (const [dep, cfg] of Object.entries(svc.depends_on as Record<string, unknown>)) {
        const condition = cfg && typeof cfg === 'object' ? str((cfg as Record<string, unknown>).condition) : undefined;
        fact.dependsOn.push({ service: dep, ...(condition ? { condition } : {}) });
      }
    }

    if (svc.healthcheck && typeof svc.healthcheck === 'object') {
      const h = svc.healthcheck as Record<string, unknown>;
      const test = Array.isArray(h.test) ? h.test.map((t) => String(t)).join(' ') : str(h.test);
      const disabled = h.disable === true || (Array.isArray(h.test) && h.test[0] === 'NONE');
      fact.healthcheck = { present: !disabled, ...(test !== undefined && !disabled ? { test: redactCommand(oneLine(test)) } : {}), ...(disabled ? { disabled: true } : {}) };
    }

    const restart = str(svc.restart);
    if (restart !== undefined) {
      fact.restart = restart;
      if (isInterpolated(restart)) markUncertain(u, `restart interpolado (${restart})`, ['restart']);
    }
    const user = str(svc.user);
    if (user !== undefined) {
      fact.user = user;
      if (isInterpolated(user)) markUncertain(u, `user interpolado (${user})`, ['user']);
    }

    const ext = svc.extends;
    if (ext !== undefined) {
      fact.extends = typeof ext === 'string' ? ext : oneLine(JSON.stringify(ext));
      markUncertain(u, `extends (${fact.extends}): los campos pueden venir de otro servicio o archivo, no se resuelven`, [...SERVICE_VALUE_FIELDS]);
    }
    if (fact.profiles.length > 0) {
      markUncertain(u, `perfil(es) ${fact.profiles.join(', ')}: el servicio solo se levanta si se activa el perfil`, ['name']);
    }
    if (includeText !== undefined) {
      markUncertain(u, `el archivo usa include (${includeText}): su contenido no se lee y puede cambiar este servicio`, [...SERVICE_VALUE_FIELDS]);
    }

    const envFileRaw = svc.env_file;
    const envFileList = Array.isArray(envFileRaw) ? envFileRaw : envFileRaw === undefined ? [] : [envFileRaw];
    for (const e of envFileList) {
      const p = typeof e === 'string' ? e : e && typeof e === 'object' ? str((e as Record<string, unknown>).path) : undefined;
      if (!p) continue;
      const required = !(e && typeof e === 'object' && (e as Record<string, unknown>).required === false);
      const norm = path.posix.normalize(path.posix.join(composeDir, p.replace(/\\/g, '/')));
      // A real .env is not versioned: only an *.example sibling may exist, and it is not the same file.
      fact.envFiles.push({ path: p, required, resolved: knownFiles.has(norm) ? norm : null });
    }

    for (const e of envEntries(svc.environment)) {
      fact.environmentKeys.push(e.name);
      const entryLine = environmentEntryLine(doc, lc, name, e.name) ?? line;
      const base = { name: e.name, type: 'compose-environment' as const, file, line: entryLine, service: name };
      // `A: ${A:-d}` / `A: ${A:?m}` only passes A through: the `${A...}` reference below carries the facts.
      const identity = e.value !== null && new RegExp(`^\\$\\{${e.name}(:?[-?])[^}$]*\\}$`).test(e.value);
      if (identity) continue;
      if (e.value === null || e.value === '') result.occurrences.push({ ...base, passthrough: true });
      else if (isInterpolated(e.value)) result.occurrences.push({ ...base, expr: e.value, interpolated: true });
      else result.occurrences.push({ ...base, literalDefault: e.value });
    }

    Object.assign(fact, u);
    result.services.push(fact);
  }

  // `${VAR}` references anywhere in the file (compose interpolates the whole file).
  const clean = blankComments(text).replace(/\$\$/g, '  ');
  const refRe = /\$\{([A-Za-z_][A-Za-z0-9_]*)|\$([A-Za-z_][A-Za-z0-9_]*)/g;
  let m: RegExpExecArray | null;
  while ((m = refRe.exec(clean))) {
    const name = m[1] ?? m[2];
    let op: string | undefined;
    let fallbackText = '';
    let expr = m[0];
    if (m[1] !== undefined) {
      // `${NAME}` or `${NAME<op>word}`: the closing brace is the balanced one, so `${X:-a${Y}}` keeps its full text.
      const afterName = m.index + m[0].length;
      const opMatch = /^(:?[-?+])/.exec(clean.slice(afterName, afterName + 2));
      const bodyStart = afterName + (opMatch ? opMatch[1].length : 0);
      let depth = 1;
      let end = -1;
      for (let i = bodyStart; i < clean.length && end < 0; i++) {
        if (clean[i] === '{' && clean[i - 1] === '$') depth++;
        else if (clean[i] === '}' && --depth === 0) end = i;
      }
      // Not a well-formed reference (or an unsupported operator such as `${X#p}`): ignored, as before.
      if (end < 0 || (!opMatch && end !== afterName)) continue;
      op = opMatch?.[1];
      fallbackText = clean.slice(bodyStart, end);
      expr = clean.slice(m.index, end + 1);
      if (!fallbackText.includes('$')) refRe.lastIndex = end + 1;
    }
    const occ: EnvOccurrence = { name, type: 'compose-reference', file, line: lineAt(clean, m.index), expr };
    const svcName = serviceAt(m.index);
    if (svcName) occ.service = svcName;
    if (op?.endsWith('?')) occ.requiredMarker = true;
    else if (op?.endsWith('-')) {
      // The fallback is literally written: it is the default of the variable unless it is itself interpolated.
      occ.fallbackInExpr = true;
      const fallback = fallbackText;
      // Nested expression (`${X:-a${Y}}`): the fallback is not a literal and the inner reference is scanned next.
      if (fallback.includes('$')) occ.interpolated = true;
      else occ.literalDefault = fallback;
    }
    result.occurrences.push(occ);
  }
  return result;
}

function environmentEntryLine(doc: Document.Parsed, lc: LineCounter, service: string, name: string): number | undefined {
  const env = doc.getIn(['services', service, 'environment'], true) as Node | undefined;
  if (isMap(env)) {
    const pair = env.items.find((p) => pairKeyName(p) === name);
    return pair ? nodeLine(lc, pair.key) : undefined;
  }
  if (isSeq(env)) {
    const item = env.items.find((i) => isScalar(i) && (String(i.value) === name || String(i.value).startsWith(`${name}=`)));
    return item ? nodeLine(lc, item) : undefined;
  }
  return undefined;
}

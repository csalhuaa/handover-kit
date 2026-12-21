import type { EnvFact, EnvSource } from './facts-types.js';
import { certain, isInterpolated, isSecretName, lineAt, markUncertain, valueLooksSecret } from './facts-util.js';

/** A raw sighting of an environment variable, before secrets are removed and sightings are merged. */
export interface EnvOccurrence {
  name: string;
  type: EnvSource['type'];
  file: string;
  line: number;
  service?: string;
  /** Literal example (env files). */
  example?: string;
  /** Literal default (compose literal value, Spring placeholder default). */
  literalDefault?: string;
  /** Any value text as written (may be interpolated). */
  expr?: string;
  interpolated?: boolean;
  /** `${X:-d}`, `${X-d}`: the expression itself declares a fallback. */
  fallbackInExpr?: boolean;
  requiredMarker?: boolean;
  /** Declared without a value (`- KEY` in compose, `KEY=` in env files). */
  passthrough?: boolean;
  heuristic?: boolean;
  /** Set when rebuilding from stored sources: the variable was already known to be secret. */
  secretHint?: boolean;
}

const ENV_FILE_RE = /^\.?env(\.[^/]+)?\.(example|sample|template)$|^(example|sample)\.env$|^env\.(example|sample|template)$/i;

export function isEnvExampleFile(rel: string): boolean {
  const base = rel.split('/').pop() ?? rel;
  return ENV_FILE_RE.test(base);
}

/** Parses `KEY=value` lines. Commented lines are ignored; nothing is expanded. */
export function parseEnvFile(text: string, file: string): EnvOccurrence[] {
  const out: EnvOccurrence[] = [];
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_.-]*)\s*=(.*)$/.exec(lines[i]);
    if (!m || /^\s*#/.test(lines[i])) continue;
    const name = m[1];
    let raw = m[2].trim();
    let quote: '"' | "'" | null = null;
    if (raw.startsWith('"') || raw.startsWith("'")) {
      quote = raw[0] as '"' | "'";
      const end = raw.indexOf(quote, 1);
      if (end > 0) {
        raw = raw.slice(1, end);
      } else {
        // Multi-line quoted value: read up to the closing quote.
        let acc = raw.slice(1);
        let j = i + 1;
        while (j < lines.length && !lines[j].includes(quote)) acc += `\n${lines[j++]}`;
        if (j < lines.length) acc += `\n${lines[j].slice(0, lines[j].indexOf(quote))}`;
        raw = acc;
        i = j;
      }
    } else {
      raw = raw.replace(/\s+#.*$/, '').trim();
    }
    const line = lineOfIndex(lines, name, i);
    const interpolated = quote !== "'" && isInterpolated(raw);
    if (raw === '') out.push({ name, type: 'env-file', file, line, passthrough: true });
    else if (interpolated) out.push({ name, type: 'env-file', file, line, expr: raw, interpolated: true });
    else out.push({ name, type: 'env-file', file, line, example: raw });
  }
  return out;
}

/** Line of the assignment: the nearest line at or before `from` that starts with the variable. */
function lineOfIndex(lines: string[], name: string, from: number): number {
  for (let k = from; k >= 0; k--) if (new RegExp(`^\\s*(?:export\\s+)?${name.replace(/[.$]/g, '\\$&')}\\s*=`).test(lines[k])) return k + 1;
  return from + 1;
}

const CODE_EXT_RE = /\.(js|jsx|ts|tsx|mjs|cjs|py|java|kt|kts|cs)$/i;
const TEST_PATH_RE = /(^|\/)(tests?|__tests__|spec|specs|e2e|__mocks__|fixtures)\/|\.(test|spec)\.[a-z]+$|(^|\/)(test_[^/]+|[^/]+_test)\.py$|(^|\/)src\/test\//i;
const SPRING_FILE_RE = /(^|\/)(application|bootstrap)[^/]*\.(properties|ya?ml)$/i;

export function isCodeFile(rel: string): boolean {
  return CODE_EXT_RE.test(rel) && !TEST_PATH_RE.test(rel);
}

export function isSpringConfig(rel: string): boolean {
  return SPRING_FILE_RE.test(rel);
}

const NAME = '[A-Za-z_][A-Za-z0-9_]*';
const CODE_PATTERNS: RegExp[] = [
  new RegExp(`process\\.env\\.(${NAME})`, 'g'),
  new RegExp(`process\\.env\\[\\s*['"\`](${NAME})['"\`]\\s*\\]`, 'g'),
  new RegExp(`import\\.meta\\.env\\.(${NAME})`, 'g'),
  new RegExp(`os\\.environ\\[\\s*['"](${NAME})['"]\\s*\\]`, 'g'),
  new RegExp(`os\\.environ\\.get\\(\\s*['"](${NAME})['"]`, 'g'),
  new RegExp(`os\\.getenv\\(\\s*['"](${NAME})['"]`, 'g'),
  new RegExp(`System\\.getenv\\(\\s*"(${NAME})"`, 'g'),
  new RegExp(`Environment\\.GetEnvironmentVariable\\(\\s*"(${NAME})"`, 'g'),
];

/** Heuristic: literal reads of environment variables in source code. Dynamic names are not extracted. */
export function scanCodeEnv(text: string, file: string): EnvOccurrence[] {
  const out: EnvOccurrence[] = [];
  const seen = new Set<string>();
  for (const re of CODE_PATTERNS) {
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text))) {
      const line = lineAt(text, m.index);
      const key = `${m[1]}:${line}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ name: m[1], type: 'code-read', file, line, heuristic: true });
    }
  }
  return out;
}

/** Heuristic: Spring placeholders `${NAME}` / `${NAME:default}` in application config files. */
export function scanSpringPlaceholders(text: string, file: string): EnvOccurrence[] {
  const out: EnvOccurrence[] = [];
  const re = /\$\{([A-Z][A-Z0-9_]*)(?::([^}$]*))?\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const occ: EnvOccurrence = { name: m[1], type: 'spring-placeholder', file, line: lineAt(text, m.index), heuristic: true };
    if (m[2] !== undefined && m[2] !== '') occ.literalDefault = m[2];
    out.push(occ);
  }
  return out;
}

const ORIGIN_PRIORITY: Record<EnvSource['type'], number> = {
  'env-file': 0,
  'compose-environment': 1,
  'compose-reference': 2,
  'spring-placeholder': 3,
  'code-read': 4,
};

const here = (o: { file: string; line: number }): string => `${o.file}:${o.line}`;

/** Merges sightings by variable name into facts. Secret values are dropped here. */
export function buildEnvFacts(occurrences: EnvOccurrence[], fileServices: Map<string, string[]> = new Map()): EnvFact[] {
  const byName = new Map<string, EnvOccurrence[]>();
  for (const o of occurrences) {
    const list = byName.get(o.name) ?? [];
    list.push(o);
    byName.set(o.name, list);
  }
  const facts: EnvFact[] = [];
  for (const [name, occs] of [...byName.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    occs.sort((a, b) => ORIGIN_PRIORITY[a.type] - ORIGIN_PRIORITY[b.type] || a.file.localeCompare(b.file) || a.line - b.line);
    const nameSecret = isSecretName(name);
    const valueSecret = occs.some((o) => [o.example, o.literalDefault, o.expr].some((v) => v !== undefined && valueLooksSecret(v))) || occs.some((o) => o.secretHint);
    const secret = nameSecret || valueSecret;
    const u = certain();
    const show = (v: string): string => (secret ? '(valor oculto)' : v);

    const declared = occs.filter((o) => o.type !== 'code-read' && o.type !== 'spring-placeholder');
    const codeOnly = declared.length === 0;
    const composeOccs = occs.filter((o) => o.type === 'compose-environment' || o.type === 'compose-reference');

    // Interpolated or runtime-expanded values cannot be known statically.
    for (const o of occs.filter((x) => x.interpolated)) {
      const field = o.type === 'env-file' ? 'example' : 'default';
      markUncertain(
        u,
        secret
          ? `valor interpolado o calculado en tiempo de ejecucion en ${here(o)}`
          : `valor interpolado o calculado en tiempo de ejecucion (${o.expr}) en ${here(o)}`,
        [field],
      );
    }

    // Distinct literal values in different places.
    const literals = occs.flatMap((o) => [o.example, o.literalDefault].filter((v): v is string => v !== undefined && v !== ''));
    const hasEmptyDefault = occs.some((o) => o.literalDefault === '');
    const distinct = [...new Set(literals)];
    if (distinct.length > 1) {
      const where = occs
        .filter((o) => (o.example ?? o.literalDefault) !== undefined && (o.example ?? o.literalDefault) !== '')
        .map((o) => `${here(o)}=${show((o.example ?? o.literalDefault)!)}`)
        .join(', ');
      markUncertain(u, `definida en varios sitios con valores distintos: ${where}`, ['default', 'example']);
    }

    const requiredMarker = occs.some((o) => o.requiredMarker);
    if (requiredMarker && occs.some((o) => o.literalDefault !== undefined || o.fallbackInExpr)) {
      const req = occs.find((o) => o.requiredMarker)!;
      const def = occs.find((o) => o.literalDefault !== undefined || o.fallbackInExpr)!;
      markUncertain(u, `requerida con \${X:?} en ${here(req)} pero con valor por defecto en ${here(def)}: depende de que archivo compose se use`, ['required']);
    }
    const hasDefault: EnvFact['hasDefault'] =
      occs.some((o) => o.literalDefault !== undefined || o.fallbackInExpr)
        ? 'yes'
        : composeOccs.length > 0
          ? 'no'
          : 'unknown';
    const required: EnvFact['required'] = requiredMarker
      ? 'yes'
      : composeOccs.length > 0
        ? hasDefault === 'yes'
          ? 'no'
          : 'no-default'
        : 'unknown';

    const defaults = [...new Set(occs.map((o) => o.literalDefault).filter((v): v is string => v !== undefined && v !== ''))];
    if (defaults.length === 0 && hasEmptyDefault) defaults.push('');
    const examples = [...new Set(occs.map((o) => o.example).filter((v): v is string => v !== undefined && v !== ''))];
    const uncertainDefault = u.uncertainFields.includes('default');
    const uncertainExample = u.uncertainFields.includes('example');
    const defaultValue = !secret && !uncertainDefault && defaults.length === 1 ? defaults[0] : undefined;
    const exampleValue = !secret && !uncertainExample && examples.length === 1 ? examples[0] : undefined;

    const services = new Set<string>();
    for (const o of occs) {
      if (o.service) services.add(o.service);
      for (const s of fileServices.get(o.file) ?? []) if (o.type === 'env-file') services.add(s);
    }

    // Literal values get an ordinal so secrets (never stored) can still be compared when facts are rebuilt for a file filter.
    const literalIds = [...new Set(occs.flatMap((o) => [o.example, o.literalDefault].filter((v): v is string => v !== undefined && v !== '')))];
    const sources: EnvSource[] = occs.map((o) => ({
      type: o.type,
      file: o.file,
      line: o.line,
      ...(o.service ? { service: o.service } : {}),
      ...(!secret && o.example !== undefined ? { value: o.example } : !secret && o.literalDefault !== undefined ? { value: o.literalDefault } : {}),
      ...(!secret && o.expr !== undefined ? { expr: o.expr } : {}),
      hasValue: o.example !== undefined || o.literalDefault !== undefined || o.expr !== undefined,
      ...(o.requiredMarker ? { requiredMarker: true } : {}),
      ...(o.heuristic ? { heuristic: true } : {}),
      ...(o.interpolated ? { interpolated: true } : {}),
      ...(o.fallbackInExpr ? { fallback: true } : {}),
      ...(o.passthrough ? { passthrough: true } : {}),
      ...((o.example ?? o.literalDefault) ? { valueId: literalIds.indexOf((o.example ?? o.literalDefault)!) } : {}),
    }));

    const first = occs[0];
    facts.push({
      name,
      secret,
      ...(secret ? { secretReason: nameSecret ? ('name' as const) : ('value' as const) } : {}),
      hasDefault,
      ...(defaultValue !== undefined ? { default: defaultValue } : {}),
      hasExample: examples.length > 0 || occs.some((o) => o.example !== undefined && o.example !== ''),
      ...(exampleValue !== undefined ? { example: exampleValue } : {}),
      required,
      services: [...services].sort(),
      codeOnly,
      heuristic: codeOnly || occs.every((o) => o.heuristic),
      sources,
      origin: { file: first.file, line: first.line },
      ...u,
    });
  }
  return facts;
}

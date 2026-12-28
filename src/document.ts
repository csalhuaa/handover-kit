import fs from 'node:fs';
import path from 'node:path';
import {
  buildAcceptanceView,
  extractAcceptanceCases,
  loadAcceptance,
  type AcceptanceData,
  type CaseDef,
} from './acceptance.js';
import { buildTraceability, type TraceabilityMatrix } from './traceability.js';
import type { Locale } from './config.js';
import {
  isSkippedOptional,
  licenseMatchesAny,
  lookupPackagePurpose,
  applyLicenseOverrides,
  type DependenciesData,
  type DependenciesNotes,
} from './dependencies.js';
import {
  columnDescription,
  displayTableName,
  hasMultipleSchemas,
  loadSchemaData,
  loadSchemaNotes,
  qualifiedTableName,
  resolveSchemaTable,
  schemaNotesSchema,
  summarizeSchema,
  type SchemaData,
  type SchemaNotes,
  type SchemaTable,
} from './schema.js';
import {
  apiNotesSchema,
  loadApiData,
  loadApiNotes,
  operationRoles,
  operationsOfTag,
  operationSummary,
  orderedTags,
  type ApiData,
  type ApiNotes,
  type ApiOperation,
} from './api.js';
import { renderFactsBlock } from './facts-blocks.js';
import { loadFactsData, type FactsData } from './facts.js';
import { summarizeFindings, type Finding } from './findings.js';
import { getStrings } from './i18n.js';
import { readDecisions } from './review.js';
import { planTables, questionMarker } from './plan-blocks.js';
import { isDocumentType, type DeliveryConfig, type LoadedPackage, type ResolvedDocument } from './manifest.js';
import { isUserManual } from './manifest.js';
import type { Issue } from './manual/lint.js';
import { planErDiagrams } from './diagrams/er.js';
import { flowFigures, flowTable, missingSections, resolveFlowArg, type SectionResolver, type SectionResult } from './diagrams/flow/document.js';
import { FlowError } from './diagrams/flow/schema.js';
import { isInside, loadFlow } from './diagrams/flow/sources.js';
import { flowStrings } from './diagrams/flow/strings.js';
import { parseInline, parseManual, type BlockNode, type ParsedManual, type TableCellNode } from './manual/parse.js';
import { formatResultDate, type StoredTestResult } from './results.js';

/** Pattern for multi-file document parts (e.g. 00-portada.md, 01_inicio.md). */
const NUMBERED_MD_RE = /^\d+[-_].*\.md$/i;
const SINGLE_DOC_FALLBACKS = ['index.md', 'manual.md'] as const;

export interface SourceLocation {
  /** Path relative to the package root (e.g. "documents/manual-usuario/01-inicio.md"). */
  file: string;
  /** 1-based line number inside that original file. */
  line: number;
}

export interface DocumentSource {
  markdown: string;
  files: string[];
  /** 0-indexed: sourceMap[concatenatedLineNumber - 1] maps to original { file, line }. */
  sourceMap: SourceLocation[];
  mapLine: (line: number | undefined) => { file: string; line?: number };
}

export function listDocumentMarkdownFiles(docDir: string): string[] {
  if (!fs.existsSync(docDir) || !fs.statSync(docDir).isDirectory()) {
    return [];
  }
  const fileNames = fs
    .readdirSync(docDir, { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name);

  const numbered = fileNames
    .filter((name) => NUMBERED_MD_RE.test(name))
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  if (numbered.length > 0) {
    return numbered;
  }

  for (const fallback of SINGLE_DOC_FALLBACKS) {
    if (fileNames.includes(fallback)) {
      return [fallback];
    }
  }

  return [];
}

export function loadDocumentSource(docDir: string, relDir: string): DocumentSource | null {
  const names = listDocumentMarkdownFiles(docDir);
  if (names.length === 0) {
    return null;
  }

  const normRelDir = relDir.replace(/\\/g, '/').replace(/\/+$/, '');
  const files: string[] = [];
  const allLines: string[] = [];
  const sourceMap: SourceLocation[] = [];

  for (let fIdx = 0; fIdx < names.length; fIdx++) {
    const name = names[fIdx];
    const relFile = `${normRelDir}/${name}`;
    files.push(relFile);

    const raw = fs.readFileSync(path.join(docDir, name), 'utf8');
    const normalized = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    const fileLines = normalized.split('\n');

    if (fIdx > 0) {
      allLines.push('');
      sourceMap.push({ file: relFile, line: 1 });
    }

    for (let lIdx = 0; lIdx < fileLines.length; lIdx++) {
      allLines.push(fileLines[lIdx]);
      sourceMap.push({ file: relFile, line: lIdx + 1 });
    }
  }

  return {
    markdown: allLines.join('\n'),
    files,
    sourceMap,
    mapLine: (line: number | undefined) => {
      if (line === undefined) {
        return { file: files[0] };
      }
      const mapped = sourceMap[line - 1];
      if (mapped) {
        return mapped;
      }
      return { file: files[0], line };
    },
  };
}

export interface VariableIssue {
  file: string;
  line?: number;
  path: string;
  message: string;
}

export interface BlockIssue {
  file: string;
  line: number;
  block: string;
  message: string;
}

export interface VariableContext {
  locale?: Locale;
  configFile?: string;
  delivery?: DeliveryConfig;
  doc?: {
    type?: string;
    code?: string;
    version: string;
    title: string;
    index?: number;
  };
  docs?: Record<string, { code: string; version: string; title: string }>;
  documents?: ResolvedDocument[];
  findings?: {
    total: number;
    open: number;
    fixed: number;
    /** By finding id, for {{findings.H-001.workaround}}. */
    [id: string]: number | { title: string; workaround?: string };
  };
  results?: Record<
    string,
    {
      total: number;
      passed: number;
      failed: number;
      skipped: number;
      commit: string;
      date: string;
    }
  >;
  rawFindings?: Finding[];
  /** What the person decided about each open finding (review.yaml). */
  decisions?: Record<string, { by: 'agent' | 'person'; due?: string }>;
  /** Documents left out of the delivery: citing one has its own message. */
  excludedDocs?: string[];
  rawResults?: StoredTestResult[];
  dependencies?: DependenciesData;
  dependencyNotes?: DependenciesNotes;
  schema?: SchemaData;
  schemaNotes?: SchemaNotes;
  api?: ApiData;
  apiNotes?: ApiNotes;
  facts?: FactsData;
  /** Cases of the acceptance document and the recorded results (for the acceptance blocks). */
  acceptance?: { cases: CaseDef[]; data: AcceptanceData };
  /** Traceability matrix for [[TRAZABILIDAD]] / [[TRACEABILITY]]. */
  traceability?: TraceabilityMatrix;
  /** What `[[FLUJO]]` needs: where the document is and how to print a `seccion`. */
  flow?: { docDir: string; pkgDir: string; section: SectionResolver };
  /** Diagram sources generated by blocks (path relative to the document dir -> content). */
  generatedDiagrams?: Record<string, string>;
  /** Resolves `{{ref:<doc>#<anchor>}}` against another document's numbered headings. */
  resolveRef?: (
    docKey: string,
    anchor: string,
  ) => { ok: true; number: string; title: string } | { ok: false; reason: 'doc' | 'excluded' | 'anchor' | 'number' };
}

const REF_HEADING_NUM_RE = /^(\d+(?:\.\d+)*)\.?\s/;

/** Number (or title) of the heading a flow step points to; other documents are cited with their code. */
function buildSectionResolver(pkg: LoadedPackage, doc: ResolvedDocument, ast: () => ParsedManual): SectionResolver {
  const own = path.basename(doc.dir);
  const headings = (parsed: ParsedManual, anchor: string): { number: string; title: string } | null => {
    const found = parsed.blocks.find((b) => b.type === 'heading' && b.anchor === anchor);
    if (!found || found.type !== 'heading') return null;
    const m = REF_HEADING_NUM_RE.exec(found.text.trim());
    return { number: m ? m[1] : '', title: found.text.trim() };
  };
  return ({ docKey, anchor }): SectionResult => {
    const missing: SectionResult = { ok: false, docKey, anchor };
    if (docKey === own || docKey === doc.type) {
      const found = headings(ast(), anchor);
      return found ? { ok: true, text: found.number || found.title } : missing;
    }
    const other = pkg.documents.find((d) => d.type === docKey);
    // A document that is not part of the delivery is simply not cited.
    if (!other) return { ok: true, text: '' };
    const source = loadDocumentSource(other.dir, other.relDir);
    const found = source ? headings(parseManual(source.markdown), anchor) : null;
    if (!found) return missing;
    const name = other.code || other.title;
    return { ok: true, text: found.number ? flowStrings(pkg.config.locale).table.otherDocument(name, found.number) : `${name}, ${found.title}` };
  };
}

function buildRefResolver(pkg: LoadedPackage): NonNullable<VariableContext['resolveRef']> {
  const cache = new Map<string, Map<string, string> | null>();
  const anchorsOf = (doc: ResolvedDocument): Map<string, string> | null => {
    if (cache.has(doc.type)) return cache.get(doc.type)!;
    const src = loadDocumentSource(doc.dir, doc.relDir);
    let result: Map<string, string> | null = null;
    if (src) {
      result = new Map();
      for (const block of parseManual(src.markdown).blocks) {
        if (block.type === 'heading' && block.anchor && !result.has(block.anchor)) {
          const m = REF_HEADING_NUM_RE.exec(block.text.trim());
          result.set(block.anchor, m ? m[1] : '');
        }
      }
    }
    cache.set(doc.type, result);
    return result;
  };
  return (docKey, anchor) => {
    const doc = pkg.documents.find((d) => d.type === docKey);
    if (!doc) return { ok: false, reason: pkg.excluded.some((d) => d.type === docKey) ? 'excluded' : 'doc' };
    const anchors = anchorsOf(doc);
    if (!anchors || !anchors.has(anchor)) return { ok: false, reason: 'anchor' };
    const number = anchors.get(anchor)!;
    if (!number) return { ok: false, reason: 'number' };
    return { ok: true, number, title: doc.title };
  };
}

export function buildVariableContext(
  pkg: LoadedPackage,
  doc: ResolvedDocument,
  findings: Finding[] = [],
  results: StoredTestResult[] = [],
  dependencies?: DependenciesData,
  dependencyNotes?: DependenciesNotes,
): VariableContext {
  const locale = pkg.config.locale;
  const docsMap: Record<string, { code: string; version: string; title: string }> = {};
  if (pkg.mode === 'manifest') {
    for (const d of pkg.documents) {
      docsMap[d.type] = {
        code: d.code,
        version: d.version,
        title: d.title,
      };
    }
  }

  const summary = summarizeFindings(findings);
  const resultsMap: NonNullable<VariableContext['results']> = {};
  for (const r of results) {
    resultsMap[r.name] = {
      total: r.total,
      passed: r.passed,
      failed: r.failed,
      skipped: r.skipped,
      commit: r.commit.slice(0, 7),
      date: formatResultDate(r.importedAt, locale),
    };
  }

  const docIdx = pkg.documents.findIndex((d) => d.type === doc.type);

  return {
    locale,
    configFile: pkg.configFile,
    delivery: pkg.manifest?.delivery,
    doc: {
      type: doc.type,
      code: doc.code || undefined,
      version: doc.version,
      title: doc.title,
      ...(docIdx >= 0 ? { index: docIdx } : {}),
    },
    docs: docsMap,
    documents: pkg.mode === 'manifest' ? pkg.documents : [],
    excludedDocs: pkg.excluded.map((d) => d.type),
    findings: {
      ...Object.fromEntries(findings.map((f) => [f.id, { title: f.title, ...(f.workaround ? { workaround: f.workaround } : {}) }])),
      total: summary.total,
      open: summary.open,
      fixed: summary.fixed,
    },
    results: resultsMap,
    rawFindings: findings,
    rawResults: results,
    dependencies,
    dependencyNotes,
    resolveRef: buildRefResolver(pkg),
  };
}

const FORBIDDEN_PATH_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/** Drops the columns nobody filled in: an empty "Teléfono" column reads as a forgotten one. */
function withoutEmptyColumns(headers: string[], rows: string[][]): { headers: string[]; rows: string[][] } {
  const keep = headers.map((_, i) => rows.length === 0 || rows.some((r) => r[i]?.trim()));
  return { headers: headers.filter((_, i) => keep[i]), rows: rows.map((r) => r.filter((_, i) => keep[i])) };
}

function lookupDottedPath(root: unknown, parts: string[]): string | undefined {
  let cur: unknown = root;
  for (const part of parts) {
    if (FORBIDDEN_PATH_KEYS.has(part)) {
      return undefined;
    }
    if (cur === null || cur === undefined || typeof cur !== 'object' || Array.isArray(cur)) {
      return undefined;
    }
    if (!Object.prototype.hasOwnProperty.call(cur, part)) {
      return undefined;
    }
    cur = (cur as Record<string, unknown>)[part];
  }

  if (typeof cur === 'string' || typeof cur === 'number' || typeof cur === 'boolean') {
    return String(cur);
  }
  return undefined;
}

function resolveVariablePath(varPath: string, context: VariableContext): string | undefined {
  const parts = varPath.split('.').map((p) => p.trim());
  if (parts.length === 0 || parts.some((p) => p.length === 0)) {
    return undefined;
  }

  const [head, ...rest] = parts;

  if (head === 'doc') {
    if (!context.doc || rest.length === 0) return undefined;
    return lookupDottedPath(context.doc, rest);
  }

  if (head === 'docs') {
    if (!context.docs || rest.length < 2) return undefined;
    const [docType, ...fieldParts] = rest;
    if (fieldParts.length !== 1) return undefined;
    const field = fieldParts[0];
    if (field !== 'code' && field !== 'version' && field !== 'title') return undefined;
    return lookupDottedPath(context.docs, [docType, field]);
  }

  if (head === 'findings') {
    if (!context.findings || rest.length === 0) return undefined;
    return lookupDottedPath(context.findings, rest);
  }

  if (head === 'results') {
    if (!context.results || rest.length === 0) return undefined;
    return lookupDottedPath(context.results, rest);
  }

  if (!context.delivery) {
    return undefined;
  }

  // Short form for running text; the full commit goes on the cover and where it has to be exact.
  if (varPath === 'source.commitShort') return context.delivery.source?.commit?.slice(0, 7);

  return lookupDottedPath(context.delivery, parts);
}

function missingDocTypeForVariable(varPath: string, context: VariableContext): string | undefined {
  if (!context.docs || !context.delivery) return undefined;
  const parts = varPath.split('.').map((p) => p.trim());
  if (parts.length !== 3 || parts[0] !== 'docs') return undefined;
  const [, docType, field] = parts;
  if (field !== 'code' && field !== 'version' && field !== 'title') return undefined;
  if (!isDocumentType(docType) && !context.excludedDocs?.includes(docType)) return undefined;
  if (Object.prototype.hasOwnProperty.call(context.docs, docType)) return undefined;
  return docType;
}

/** A fence info string such as `text vars` opts the block in to variable resolution. */
export function fenceInfoHasVars(info: string): boolean {
  return info.trim().split(/\s+/).slice(1).includes('vars');
}

function replaceVariablesOnLine(
  line: string,
  getLoc: () => { file: string; line?: number },
  context: VariableContext,
  locale: Locale,
  errors: VariableIssue[],
  commentState?: { inComment: boolean },
  rejectMultiline = false,
  /** Inside a fenced block marked `vars`: backticks and `<!--` are plain characters. */
  inVarsFence = false,
): string {
  const lintStrings = getStrings(locale).lint;
  let out = '';
  let i = 0;

  while (i < line.length) {
    if (commentState?.inComment) {
      const end = line.indexOf('-->', i);
      if (end === -1) {
        out += line.slice(i);
        return out;
      }
      out += line.slice(i, end + 3);
      commentState.inComment = false;
      i = end + 3;
      continue;
    }

    const ch = line[i];

    // Inline code span: preserve verbatim (the markdown parser later turns \{{ into {{)
    if (ch === '`' && !inVarsFence) {
      let tickEnd = i;
      while (tickEnd < line.length && line[tickEnd] === '`') tickEnd++;
      const tickCount = tickEnd - i;
      const tickStr = line.slice(i, tickEnd);

      let searchFrom = tickEnd;
      let closeIdx = -1;
      while (searchFrom < line.length) {
        const nextTick = line.indexOf('`', searchFrom);
        if (nextTick === -1) break;
        let runEnd = nextTick;
        while (runEnd < line.length && line[runEnd] === '`') runEnd++;
        if (runEnd - nextTick === tickCount) {
          closeIdx = nextTick;
          break;
        }
        searchFrom = runEnd;
      }

      if (closeIdx !== -1) {
        out += line.slice(i, closeIdx + tickCount);
        i = closeIdx + tickCount;
        continue;
      }

      out += tickStr;
      i = tickEnd;
      continue;
    }

    // HTML comment: preserve verbatim and skip variables inside
    if (commentState && !inVarsFence && ch === '<' && line.startsWith('<!--', i)) {
      out += '<!--';
      commentState.inComment = true;
      i += 4;
      continue;
    }

    // Escaped literal: \{{ -> {{
    if (ch === '\\' && line[i + 1] === '{' && line[i + 2] === '{') {
      out += '{{';
      i += 3;
      continue;
    }

    // Variable expression: {{path}}
    if (ch === '{' && line[i + 1] === '{') {
      const closeIdx = line.indexOf('}}', i + 2);
      if (closeIdx !== -1) {
        const rawPath = line.slice(i + 2, closeIdx).trim();
        if (rawPath.startsWith('ref:')) {
          const hash = rawPath.indexOf('#');
          const docKey = (hash === -1 ? rawPath.slice(4) : rawPath.slice(4, hash)).trim();
          const anchor = hash === -1 ? '' : rawPath.slice(hash + 1).trim();
          const res =
            docKey && anchor && context.resolveRef
              ? context.resolveRef(docKey, anchor)
              : ({ ok: false, reason: docKey ? 'anchor' : 'doc' } as const);
          if (res.ok) {
            out += lintStrings.messages.refText(res.number, res.title);
          } else {
            const loc = getLoc();
            errors.push({
              file: loc.file,
              line: loc.line,
              path: rawPath,
              message: lintStrings.messages.unresolvedRef(rawPath, res.reason, docKey, anchor),
            });
            out += line.slice(i, closeIdx + 2);
          }
          i = closeIdx + 2;
          continue;
        }
        if (rawPath.length > 0) {
          const resolved = resolveVariablePath(rawPath, context);
          if (resolved !== undefined) {
            if (rejectMultiline && /[\r\n]/.test(resolved)) {
              const loc = getLoc();
              errors.push({
                file: loc.file,
                line: loc.line,
                path: rawPath,
                message: lintStrings.messages.multilineVariableValue(rawPath),
              });
              out += line.slice(i, closeIdx + 2);
            } else {
              out += resolved;
            }
          } else {
            const loc = getLoc();
            const missingDocType = missingDocTypeForVariable(rawPath, context);
            errors.push({
              file: loc.file,
              line: loc.line,
              path: rawPath,
              message: missingDocType
                ? context.excludedDocs?.includes(missingDocType)
                  ? lintStrings.messages.citesExcludedDoc(rawPath, missingDocType)
                  : lintStrings.messages.unresolvedVariableMissingDoc(rawPath, missingDocType)
                : lintStrings.messages.unresolvedVariable(rawPath),
            });
            out += line.slice(i, closeIdx + 2);
          }
          i = closeIdx + 2;
          continue;
        }
      }
    }

    out += ch;
    i++;
  }

  return out;
}

function resolveFieldText(
  text: string,
  fieldLabel: string,
  context: VariableContext,
  locale: Locale,
  errors?: VariableIssue[],
): string {
  if (!text.includes('{{')) {
    return text;
  }
  const target = errors ?? [];
  return replaceVariablesOnLine(text, () => ({ file: fieldLabel }), context, locale, target);
}

/** Delivery variables a manifest can leave out ("No aplica" in the interface). */
function absentOptionalVariables(delivery: VariableContext['delivery']): string[] {
  if (!delivery) return [];
  const values: Record<string, unknown> = {
    'client.taxId': delivery.client.taxId,
    'client.address': delivery.client.address,
    'client.representative.name': delivery.client.representative?.name,
    'client.representative.role': delivery.client.representative?.role,
    'approver.name': delivery.approver?.name,
    'approver.role': delivery.approver?.role,
    'dates.signature': delivery.dates.signature,
  };
  return Object.keys(values).filter((key) => values[key] === undefined);
}

/**
 * Rewrites a line that cites an absent optional datum so no label or punctuation is left hanging: its parenthesis,
 * its "— x" or ", x" and its "Label: x." sentence go away; a cell or a mention that stays says it does not apply.
 * An absent signature date is a blank line for the client to write on.
 */
function tidyAbsent(line: string, absent: string[], notApplicable: string): string {
  let out = line;
  for (const key of absent) {
    const token = String.raw`\{\{\s*${key.replace(/\./g, String.raw`\.`)}\s*\}\}`;
    if (!new RegExp(token).test(out)) continue;
    if (key === 'dates.signature') {
      out = out.replace(new RegExp(token, 'g'), '…'.repeat(10));
      continue;
    }
    out = out
      .replace(new RegExp(String.raw`[ \t]*\(${token}\)`, 'g'), '')
      .replace(new RegExp(String.raw`(?<=\.)[ \t]+[^.|:*{}]{1,40}:[ \t]*${token}\.?`, 'g'), '')
      .replace(new RegExp(String.raw`(?:[ \t]+—|,)[ \t]*${token}`, 'g'), '')
      .replace(new RegExp(String.raw`(?<=\|)[ \t]*${token}[ \t]*(?=\|)`, 'g'), ` ${notApplicable} `)
      .replace(new RegExp(token, 'g'), notApplicable);
  }
  // A cell emptied by the removals above.
  return out === line || !/^\s*\|/.test(out) ? out : out.replace(/\|[ \t]*(?=\|)/g, `| ${notApplicable} `);
}

/** Data an internal delivery never has: the client and whoever signs for it. */
const INTERNAL_NOT_APPLICABLE = ['client.taxId', 'client.address', 'client.representative.name', 'client.representative.role', 'approver.name', 'approver.role'];

function declaredNotApplicable(delivery: VariableContext['delivery']): Set<string> {
  return new Set([...(delivery?.notApplicable ?? []), 'dates.signature', ...(delivery?.internal ? INTERNAL_NOT_APPLICABLE : [])]);
}

/** Optional data absent from the manifest that nobody declared as not applying. */
export function undecidedDeliveryData(delivery: VariableContext['delivery']): string[] {
  const declared = declaredNotApplicable(delivery);
  return absentOptionalVariables(delivery).filter((key) => !declared.has(key));
}

export function resolveVariables(
  source: DocumentSource,
  context: VariableContext,
  locale: Locale = 'es',
): { markdown: string; errors: VariableIssue[] } {
  const lines = source.markdown.split('\n');
  const errors: VariableIssue[] = [];
  const outLines: string[] = [];

  let codeFenceChar: string | null = null;
  let codeFenceLen = 0;
  let fenceVars = false;
  const commentState = { inComment: false };
  const strings = getStrings(locale);
  // Only what was declared as not applying says so; the rest of the absent data is still a question. The signature
  // date is the exception: its blank line is for the client to write on.
  const declared = declaredNotApplicable(context.delivery);
  const missing = absentOptionalVariables(context.delivery);
  const absent = missing.filter((key) => declared.has(key));
  const undecided = undecidedDeliveryData(context.delivery);
  const notApplicable = strings.lint.messages.notApplicable;
  const asked = (line: string): string =>
    undecided.reduce(
      (out, key) => out.replace(new RegExp(String.raw`\{\{\s*${key.replace(/\./g, String.raw`\.`)}\s*\}\}`, 'g'), questionMarker(strings.plan.deliveryQuestions[key], locale)),
      line,
    );

  // `<!-- si-existe: tipo -->` … `<!-- si-no -->` … `<!-- fin-si -->`: text that cites another document only when the
  // package has it. The lines left out stay empty, so line numbers keep pointing at the source.
  const present = new Set((context.documents ?? []).map((d) => d.type as string));
  let keep: boolean | null = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!commentState.inComment) {
      const trimmed = line.trim();
      if (!codeFenceChar) {
        const opens = /^<!--\s*si-existe:\s*([\w-]+)\s*-->$/.exec(trimmed);
        const marker = opens ? 'si' : /^<!--\s*(si-no|fin-si)\s*-->$/.exec(trimmed)?.[1];
        if (marker) {
          keep = opens ? present.has(opens[1]) : marker === 'si-no' && keep !== null ? !keep : null;
          outLines.push('');
          continue;
        }
      }
      if (keep === false) {
        outLines.push('');
        continue;
      }
      const fenceMatch = /^(`{3,}|~{3,})/.exec(trimmed);

      if (fenceMatch) {
        const marker = fenceMatch[1];
        if (!codeFenceChar) {
          codeFenceChar = marker[0];
          codeFenceLen = marker.length;
          fenceVars = fenceInfoHasVars(trimmed.slice(marker.length));
        } else if (
          marker[0] === codeFenceChar &&
          marker.length >= codeFenceLen &&
          new RegExp(`^${codeFenceChar}{${codeFenceLen},}\\s*$`).test(trimmed)
        ) {
          codeFenceChar = null;
          codeFenceLen = 0;
          fenceVars = false;
        }
        outLines.push(line);
        continue;
      }
    }

    if (codeFenceChar && !fenceVars) {
      outLines.push(line);
      continue;
    }

    const lineNum = i + 1;
    outLines.push(
      replaceVariablesOnLine(
        codeFenceChar ? line : tidyAbsent(asked(line), absent, notApplicable),
        () => {
          const loc = source.mapLine(lineNum);
          return { file: loc.file, line: loc.line ?? lineNum };
        },
        context,
        locale,
        errors,
        codeFenceChar ? { inComment: false } : commentState,
        true,
        Boolean(codeFenceChar),
      ),
    );
  }

  return {
    markdown: outLines.join('\n'),
    errors,
  };
}

/** Short SQL type names for display (the extracted data keeps the catalog form). */
export function displaySqlType(type: string): string {
  return type
    .replace(/^character varying/, 'varchar')
    .replace(/^character\b/, 'char')
    .replace(/^timestamp\((\d+)\) with time zone$/, 'timestamptz($1)')
    .replace(/^timestamp with time zone$/, 'timestamptz')
    .replace(/^timestamp without time zone$/, 'timestamp')
    .replace(/^time with time zone$/, 'timetz')
    .replace(/^time without time zone$/, 'time')
    .toUpperCase();
}

const SQL_IDENT = '(?:"(?:[^"]|"")*"|[a-z_][a-z0-9_]*)';
const SQL_TYPMOD = '(?:\\(\\s*\\d+(?:\\s*,\\s*\\d+)*\\s*\\))?';
const SQL_MULTI_WORD = '(?:\\s+(?:varying|precision|with(?:out)?\\s+time\\s+zone))?';
const SQL_CAST_RE = new RegExp(
  `('(?:[^']|'')*')::(?:${SQL_IDENT}\\.)?${SQL_IDENT}${SQL_TYPMOD}${SQL_MULTI_WORD}${SQL_TYPMOD}(?:\\[\\])*`,
  'gi',
);

/** Default expression without redundant casts of literals ('X'::character varying -> 'X'). */
export function displaySqlDefault(expr: string): string {
  return expr.replace(SQL_CAST_RE, '$1');
}

/** Re-parse one column of a generated table as inline Markdown (for prose written in notes). */
function parseColumnInlines(node: Extract<BlockNode, { type: 'table' }>, col: number): void {
  for (const row of node.rows) {
    const cell = row[col];
    if (cell && cell.raw) cell.inlines = parseInline(cell.raw);
  }
}

/** Splits `text` on `` `code` `` spans only (no other Markdown): free text from findings.yaml may contain `*` or `_` literally. */
function codeSpanInlines(text: string): TableCellNode['inlines'] {
  const out: TableCellNode['inlines'] = [];
  const re = /`([^`\n]+)`/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push({ type: 'text', text: text.slice(last, m.index) });
    out.push({ type: 'code', text: m[1] });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ type: 'text', text: text.slice(last) });
  return out;
}

function makeCell(text: string, inlineCode = false): TableCellNode {
  return {
    raw: text,
    inlines: !text ? [] : inlineCode ? codeSpanInlines(text) : [{ type: 'text', text }],
  };
}

function makeTableNode(
  line: number,
  caption: string,
  headers: string[],
  rows: string[][],
  rowHeightCm?: number,
  inlineCode = false,
): Extract<BlockNode, { type: 'table' }> {
  return {
    type: 'table',
    caption,
    captionInlines: [{ type: 'text', text: caption }],
    captionLine: line,
    headers: headers.map((h) => makeCell(h)),
    rows: rows.map((row) => row.map((cell) => makeCell(cell, inlineCode))),
    ...(rowHeightCm !== undefined ? { rowHeightCm } : {}),
    line,
  };
}

const ACCEPTANCE_DOCUMENT_TYPE = 'pruebas-aceptacion';

const ACCEPTANCE_BLOCKS: Record<string, 'log' | 'observations' | 'summary' | undefined> = {
  REGISTRO_ACEPTACION: 'log',
  ACCEPTANCE_LOG: 'log',
  OBSERVACIONES_ACEPTACION: 'observations',
  ACCEPTANCE_OBSERVATIONS: 'observations',
  RESUMEN_ACEPTACION: 'summary',
  ACCEPTANCE_SUMMARY: 'summary',
};

const TRACEABILITY_BLOCKS = new Set(['TRAZABILIDAD', 'TRACEABILITY']);

function parseFindingsFilter(args: string | undefined): 'all' | 'open' | 'fixed' | null {
  if (!args) {
    return 'all';
  }
  const match = /^(estado|status)=([a-z]+)$/.exec(args.trim());
  if (!match) {
    return null;
  }
  const [, key, value] = match;
  if (key === 'estado') {
    if (value === 'abierto') return 'open';
    if (value === 'corregido') return 'fixed';
    if (value === 'todos') return 'all';
    return null;
  }
  if (value === 'open' || value === 'fixed' || value === 'all') {
    return value;
  }
  return null;
}

function parseDepsBlockArgs(
  rawArgs: string | undefined,
):
  | { kind: 'summary'; includeDev: boolean }
  | { kind: 'direct'; includeDev: boolean }
  | { kind: 'licenses'; licenses: string[]; includeDev: boolean }
  | null {
  if (!rawArgs || !rawArgs.trim()) {
    return null;
  }
  const parts = rawArgs.trim().split(/\s+/);
  let mode: 'summary' | 'direct' | 'licenses' | undefined;
  let licenses: string[] = [];
  let includeDev = false;

  for (const part of parts) {
    if (part === 'resumen' || part === 'summary') {
      if (mode) return null;
      mode = 'summary';
      continue;
    }
    if (part === 'directas' || part === 'direct') {
      if (mode) return null;
      mode = 'direct';
      continue;
    }
    const licMatch = /^(?:licencias|licenses)=(.+)$/.exec(part);
    if (licMatch) {
      if (mode) return null;
      const list = licMatch[1]
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (list.length === 0) return null;
      mode = 'licenses';
      licenses = list;
      continue;
    }
    const devMatch = /^dev=(.+)$/i.exec(part);
    if (devMatch) {
      const val = devMatch[1].toLowerCase();
      if (val === 'si' || val === 'sí' || val === 'yes' || val === 'true') {
        includeDev = true;
      } else if (val === 'no' || val === 'false') {
        includeDev = false;
      } else {
        return null;
      }
      continue;
    }
    return null;
  }

  if (!mode) return null;
  if (mode === 'licenses') return { kind: 'licenses', licenses, includeDev };
  return { kind: mode, includeDev };
}

function formatFindingFix(
  finding: Finding,
  resolveFindingText: (text: string, fieldPath: string) => string,
  origIdx: number,
): string {
  const ref = finding.fix?.ref
    ? resolveFindingText(finding.fix.ref, `findings[${origIdx}].fix.ref`)
    : undefined;
  const commit = finding.fix?.commit ? finding.fix.commit.slice(0, 7) : undefined;
  if (ref && commit) {
    return `${ref} (${commit})`;
  }
  if (ref) {
    return ref;
  }
  if (commit) {
    return commit;
  }
  return '—';
}

/**
 * Expands `[[...]]` data blocks into real captioned `table` AST nodes and updates `ast.counts.tables`.
 * Reports unknown block names or invalid arguments mapped to their original source file:line.
 * When `varErrors` is passed, unresolved variables inside manifest/findings strings rendered by
 * the blocks are appended there with their field path.
 */
export function resolveDataBlocks(
  ast: ParsedManual,
  source: DocumentSource,
  context: VariableContext,
  varErrors?: VariableIssue[],
): BlockIssue[] {
  const locale = context.locale ?? 'es';
  const manifestFile = context.configFile ?? 'handover.yaml';
  const strings = getStrings(locale);
  const bStrings = strings.blocks;
  const fStrings = strings.findings;
  // A block with no data renders one explicit row instead of a header-only table.
  const table = (
    line: number,
    caption: string,
    headers: string[],
    rows: string[][],
    rowHeightCm?: number,
    inlineCode = false,
  ) =>
    makeTableNode(
      line,
      caption,
      headers,
      rows.length > 0 ? rows : [[bStrings.emptyBlock, ...headers.slice(1).map(() => '—')]],
      rowHeightCm,
      inlineCode,
    );
  const errors: BlockIssue[] = [];

  const rManifest = (text: string, fieldPath: string) =>
    resolveFieldText(text, `${manifestFile} (${fieldPath})`, context, locale, varErrors);
  const rFinding = (text: string, fieldPath: string) =>
    resolveFieldText(text, `findings.yaml (${fieldPath})`, context, locale, varErrors);

  const pushError = (block: Extract<BlockNode, { type: 'data_block' }>, message: string) => {
    const loc = source.mapLine(block.line);
    errors.push({
      file: loc.file,
      line: loc.line ?? block.line,
      block: block.raw,
      message,
    });
  };

  const expanded: BlockNode[] = [];

  for (const block of ast.blocks) {
    if (block.type !== 'data_block') {
      expanded.push(block);
      continue;
    }

    const { name, args } = block;

    if (name === 'FLUJO' || name === 'FLOW') {
      const flow = context.flow;
      const errorsOf = flowStrings(locale).errors;
      if (!args || !flow) {
        pushError(block, bStrings.errors.unexpectedArgs(name, args ?? ''));
        continue;
      }
      const file = resolveFlowArg(flow.docDir, args);
      if (!isInside(flow.pkgDir, file)) {
        pushError(block, errorsOf.outsidePackage(args));
        continue;
      }
      if (!fs.existsSync(file)) {
        pushError(block, strings.diagrams.sourceMissing(args));
        continue;
      }
      let listed: ReturnType<typeof flowTable>;
      try {
        listed = flowTable(loadFlow(file, locale).spec, file, locale, flow.section);
      } catch (err) {
        if (!(err instanceof FlowError)) throw err;
        pushError(block, `${errorsOf.heading(args)}\n${err.message}`);
        continue;
      }
      for (const target of listed.missing) pushError(block, `${args}: ${errorsOf.sectionMissing(target.anchor, target.docKey)}`);
      expanded.push({ ...table(block.line, listed.caption, listed.headers, listed.rows), flow: file });
      if (listed.result) expanded.push({ type: 'paragraph', inlines: [{ type: 'text', text: listed.result }], line: block.line });
      continue;
    }

    if (name === 'ENTREGABLES' || name === 'DELIVERABLES') {
      if (args) {
        pushError(block, bStrings.errors.unexpectedArgs(name, args));
        continue;
      }
      const rows: string[][] = [];
      let idx = 1;
      const technicalDeliverables = context.delivery?.technicalDeliverables ?? [];
      for (let i = 0; i < technicalDeliverables.length; i++) {
        const td = technicalDeliverables[i];
        rows.push([
          String(idx++),
          '—',
          rManifest(td.name, `delivery.technicalDeliverables[${i}].name`),
          td.detail ? rManifest(td.detail, `delivery.technicalDeliverables[${i}].detail`) : '',
        ]);
      }
      const docs = context.documents ?? [];
      for (let i = 0; i < docs.length; i++) {
        const doc = docs[i];
        rows.push([
          String(idx++),
          doc.code,
          rManifest(doc.title, `documents[${i}].title`),
          `v${doc.version}`,
        ]);
      }
      expanded.push(
        table(block.line, bStrings.captions.deliverables, bStrings.headers.deliverables, rows),
      );
      continue;
    }

    if (name === 'HALLAZGOS' || name === 'FINDINGS') {
      const filter = parseFindingsFilter(args);
      if (filter === null) {
        pushError(block, bStrings.errors.invalidFilterArg(block.raw));
        continue;
      }
      const allFindings = (context.rawFindings ?? []).map((finding, origIdx) => ({
        finding,
        origIdx,
      }));
      const filtered =
        filter === 'all'
          ? allFindings
          : allFindings.filter(({ finding }) => finding.status === filter);
      const caption =
        filter === 'open'
          ? bStrings.captions.findingsOpen
          : filter === 'fixed'
            ? bStrings.captions.findingsFixed
            : bStrings.captions.findingsAll;
      const rows = filtered.map(({ finding, origIdx }) => [
        finding.legacyId
          ? `${finding.id}\n${rFinding(finding.legacyId, `findings[${origIdx}].legacyId`)}`
          : finding.id,
        finding.workaround && (finding.status === 'open' || finding.status === 'accepted')
          ? `${rFinding(finding.title, `findings[${origIdx}].title`)}\n${bStrings.plan.workaround(rFinding(finding.workaround, `findings[${origIdx}].workaround`))}`
          : rFinding(finding.title, `findings[${origIdx}].title`),
        fStrings.severities[finding.severity],
        finding.verified
          ? `${fStrings.statuses[finding.status]}\n${fStrings.verifiedLabel}: ${finding.verified.date}`
          : fStrings.statuses[finding.status],
        formatFindingFix(finding, rFinding, origIdx),
      ]);
      expanded.push(table(block.line, caption, bStrings.headers.findings, rows, undefined, true));
      continue;
    }

    // How each pending finding will be handled, from the decisions already taken: nobody is asked twice.
    if (name === 'ACUERDOS_HALLAZGOS' || name === 'FINDING_AGREEMENTS') {
      if (args) {
        pushError(block, bStrings.errors.unexpectedArgs(name, args));
        continue;
      }
      const a = bStrings.agreements;
      // Each question is asked in one row; the others say it is pending.
      const asked = new Set<string>();
      const once = (question: string): string => (asked.has(question) ? a.pending : (asked.add(question), questionMarker(question, locale)));
      const rows = (context.rawFindings ?? []).flatMap((finding, origIdx) => {
        if (finding.status !== 'open' && finding.status !== 'accepted') return [];
        const toFix = finding.status === 'open' ? context.decisions?.[finding.id] : undefined;
        const handling = finding.status === 'accepted' ? a.accepted : toFix ? a.fix : once(a.undecidedQuestion);
        return [[
          finding.id,
          rFinding(finding.title, `findings[${origIdx}].title`),
          handling,
          toFix ? (context.delivery?.provider?.name ?? a.provider) : '—',
          !toFix ? '—' : toFix.due === 'open' ? a.toAgree : (toFix.due ?? once(a.deadlineQuestion)),
        ]];
      });
      if (rows.length === 0) expanded.push({ type: 'paragraph', inlines: [{ type: 'text', text: a.none }], line: block.line });
      else expanded.push(table(block.line, a.caption, a.headers, rows, undefined, true));
      continue;
    }

    if (name === 'DOCUMENTOS' || name === 'DOCUMENTS') {
      if (args) {
        pushError(block, bStrings.errors.unexpectedArgs(name, args));
        continue;
      }
      const currentType = context.doc?.type;
      const docs = context.documents ?? [];
      const rows: string[][] = [];
      for (let i = 0; i < docs.length; i++) {
        const d = docs[i];
        if (currentType && d.type === currentType) {
          continue;
        }
        rows.push([
          d.code,
          rManifest(d.title, `documents[${i}].title`),
          `v${d.version}`,
          strings.documentStatuses[d.status],
        ]);
      }
      expanded.push(
        table(block.line, bStrings.captions.documents, bStrings.headers.documents, rows),
      );
      continue;
    }

    // Where the step by step is: one sentence with a single user manual, a table with one per application.
    if (name === 'MANUALES' || name === 'MANUALS') {
      if (args) {
        pushError(block, bStrings.errors.unexpectedArgs(name, args));
        continue;
      }
      const manuals = (context.documents ?? []).filter(isUserManual);
      const m = bStrings.manuals;
      const sentence = (text: string): void => {
        expanded.push({ type: 'paragraph', inlines: [{ type: 'text', text }], line: block.line });
      };
      if (manuals.length === 0) sentence(m.none);
      else if (manuals.length === 1) sentence(m.one(manuals[0].title, manuals[0].code, manuals[0].version));
      else {
        sentence(m.several);
        const rows = manuals.map((d) => [d.code, d.title, `v${d.version}`]);
        expanded.push(table(block.line, m.caption, m.headers, rows));
      }
      continue;
    }

    if (name === 'PRUEBAS' || name === 'TESTS') {
      if (args) {
        pushError(block, bStrings.errors.unexpectedArgs(name, args));
        continue;
      }
      const rawResults = context.rawResults ?? [];
      const includeFiles = rawResults.some((r) => r.files !== undefined);
      const headers = includeFiles ? bStrings.headers.testsWithFiles : bStrings.headers.tests;
      const rows = rawResults.map((r) => {
        const base = [
          r.name,
          String(r.total),
          String(r.passed),
          String(r.failed),
          String(r.skipped),
          r.commit.slice(0, 7),
          formatResultDate(r.importedAt, locale),
        ];
        if (includeFiles) {
          base.splice(1, 0, r.files !== undefined ? String(r.files) : '—');
        }
        return base;
      });
      expanded.push(
        table(block.line, bStrings.captions.tests, headers, rows),
      );
      continue;
    }

    if (name === 'CONTACTOS' || name === 'CONTACTS') {
      if (args) {
        pushError(block, bStrings.errors.unexpectedArgs(name, args));
        continue;
      }
      const contacts = context.delivery?.contacts ?? [];
      const rows = contacts.map((c, i) => [
        rManifest(c.role, `delivery.contacts[${i}].role`),
        rManifest(c.name, `delivery.contacts[${i}].name`),
        c.phone ? rManifest(c.phone, `delivery.contacts[${i}].phone`) : '',
        c.email ? rManifest(c.email, `delivery.contacts[${i}].email`) : '',
      ]);
      const shown = withoutEmptyColumns(bStrings.headers.contacts, rows);
      expanded.push(table(block.line, bStrings.captions.contacts, shown.headers, shown.rows));
      continue;
    }

    if (name === 'ENTORNOS' || name === 'ENVIRONMENTS') {
      if (args) {
        pushError(block, bStrings.errors.unexpectedArgs(name, args));
        continue;
      }
      const environments = context.delivery?.environments ?? [];
      const rows = environments.map((env, i) => [
        rManifest(env.name, `delivery.environments[${i}].name`),
        rManifest(env.url, `delivery.environments[${i}].url`),
        [env.temporary ? bStrings.plan.temporaryNote : '', env.note ? rManifest(env.note, `delivery.environments[${i}].note`) : ''].filter(Boolean).join('. '),
      ]);
      const shown = withoutEmptyColumns(bStrings.headers.environments, rows);
      expanded.push(table(block.line, bStrings.captions.environments, shown.headers, shown.rows));
      continue;
    }

    if (name === 'PARTES' || name === 'PARTIES') {
      if (args) {
        pushError(block, bStrings.errors.unexpectedArgs(name, args));
        continue;
      }
      const rows: string[][] = [];
      const delivery = context.delivery;
      // Tax data goes under the party name (extra lines render smaller and grey in the table).
      const partyCell = (name: string, taxId?: string, address?: string) =>
        [name, taxId ? `${bStrings.taxIdLabel}: ${taxId}` : '', address ?? ''].filter(Boolean).join('\n');
      if (delivery) {
        // The client signs even without a named representative: the name is then written by hand.
        const rep = delivery.client.representative;
        rows.push([
          partyCell(
            rManifest(delivery.client.organization, 'delivery.client.organization'),
            delivery.client.taxId ? rManifest(delivery.client.taxId, 'delivery.client.taxId') : undefined,
            delivery.client.address ? rManifest(delivery.client.address, 'delivery.client.address') : undefined,
          ),
          rep?.role
            ? rManifest(rep.role, 'delivery.client.representative.role')
            : bStrings.defaultClientRole,
          rep ? rManifest(rep.name, 'delivery.client.representative.name') : '',
          '',
          '',
        ]);
      }
      if (delivery?.provider) {
        const providerName = rManifest(delivery.provider.name, 'delivery.provider.name');
        const providerParty = partyCell(
          providerName,
          delivery.provider.taxId ? rManifest(delivery.provider.taxId, 'delivery.provider.taxId') : undefined,
          delivery.provider.address ? rManifest(delivery.provider.address, 'delivery.provider.address') : undefined,
        );
        if (delivery.provider.members.length > 0) {
          for (let i = 0; i < delivery.provider.members.length; i++) {
            const member = delivery.provider.members[i];
            rows.push([
              i === 0 ? providerParty : providerName,
              bStrings.defaultProviderRole,
              rManifest(member, `delivery.provider.members[${i}]`),
              '',
              '',
            ]);
          }
        } else {
          rows.push([providerParty, bStrings.defaultProviderRole, providerName, '', '']);
        }
      }
      expanded.push(
        table(
          block.line,
          bStrings.captions.parties,
          bStrings.headers.parties,
          rows,
          1.5,
        ),
      );
      continue;
    }

    const planned = context.delivery ? planTables(name, args, context.delivery, locale, (value) => rManifest(value, 'delivery.plan')) : null;
    if (planned === 'bad-args') {
      pushError(block, bStrings.errors.unexpectedArgs(name, args ?? ''));
      continue;
    }
    if (planned) {
      for (const t of planned) expanded.push(table(block.line, t.caption, t.headers, t.rows));
      continue;
    }

    if (name === 'ENDPOINTS') {
      const ab = bStrings.api;
      const arg = (args ?? '').trim();
      const m = /^(?:|resumen|summary|(?:etiqueta|tag)=(.+))$/.exec(arg);
      if (!m) {
        pushError(block, bStrings.errors.invalidApiArg(block.raw));
        continue;
      }
      const notes = context.apiNotes ?? apiNotesSchema.parse({});
      const tagTitle = (tag: string) => notes.tags[tag]?.title?.trim() || tag || ab.untagged;
      const tagTable = (tag: string, ops: ApiOperation[]) => {
        const node = table(
          block.line,
          ab.tagCaption(tagTitle(tag)),
          ab.headers,
          ops.map((op) => {
            const roles = operationRoles(op, notes);
            const access =
              op.security.length === 0 ? ab.public : roles.length > 0 ? roles.join(', ') : notes.authenticated?.trim() || ab.authenticated;
            const summary = operationSummary(op, notes) ?? ab.noSummary;
            return [op.method, op.path, access, op.deprecated ? `${summary} ${ab.deprecated}` : summary];
          }),
        );
        parseColumnInlines(node, 3);
        for (const row of node.rows) if (row[2]) row[2].noBreak = true;
        return node;
      };
      const data = context.api;
      if (arg === 'resumen' || arg === 'summary') {
        const rows = data ? orderedTags(data, notes).map((t) => [tagTitle(t), String(operationsOfTag(data, t).length)]) : [];
        if (data) rows.push([ab.total, String(data.operations.length)]);
        expanded.push(table(block.line, ab.summaryCaption, ab.summaryHeaders, rows));
      } else if (m[1] !== undefined) {
        const wanted = m[1].trim();
        // The argument may be the OpenAPI tag or its title from notes/api.yaml.
        const tag = data ? orderedTags(data, notes).find((t) => t === wanted || tagTitle(t) === wanted) : undefined;
        if (data && tag === undefined) {
          pushError(block, bStrings.errors.unknownApiTag(wanted));
          continue;
        }
        expanded.push(tagTable(tag ?? wanted, data && tag !== undefined ? operationsOfTag(data, tag) : []));
      } else if (!data) {
        expanded.push(tagTable('', []));
      } else {
        for (const t of orderedTags(data, notes)) expanded.push(tagTable(t, operationsOfTag(data, t)));
      }
      continue;
    }

    if (name === 'ESQUEMA' || name === 'SCHEMA') {
      const sb = bStrings.schema;
      const arg = (args ?? '').trim();
      const m = /^(resumen|summary|tablas|tables|funciones|functions|relaciones|relations|diagrama|diagram|(?:tabla|table)=([A-Za-z0-9_.]+))$/.exec(arg);
      if (!m) {
        pushError(block, bStrings.errors.invalidSchemaArg(block.raw));
        continue;
      }
      // Without extracted data the block renders an explicit empty row; check reports the missing extraction.
      const data = context.schema ?? {
        extractor: 'schema' as const,
        source: { engine: 'postgres' as const, method: 'container' as const, migrate: null, serverVersion: '' },
        commit: '',
        dirty: false,
        extractedAt: '',
        tables: [],
        functions: [],
      };
      if (
        context.schema?.source.method === 'pglite' &&
        !(ast.notices ?? []).some((n) => n.code === 'schema-pglite')
      ) {
        ast.notices = [
          ...(ast.notices ?? []),
          { code: 'schema-pglite', line: block.line, message: sb.pgliteNote(data.source.serverVersion) },
        ];
      }
      const notes = context.schemaNotes ?? schemaNotesSchema.parse({});
      const multiSchema = hasMultipleSchemas(data);
      const kind = m[1].split('=')[0];
      const columnsTable = (t: SchemaTable) => {
        const node = table(
          block.line,
          sb.columnsCaption(displayTableName(t, multiSchema)),
          sb.columnsHeaders,
          t.columns.map((c) => [
            c.name,
            displaySqlType(c.type),
            c.nullable ? sb.yes : sb.no,
            c.default ? displaySqlDefault(c.default) : '—',
            columnDescription(t, c.name, notes) ?? sb.noDescription,
          ]),
        );
        parseColumnInlines(node, 4);
        return node;
      };
      if (kind === 'diagrama' || kind === 'diagram') {
        const dg = strings.diagrams;
        const plan = planErDiagrams(data, notes);
        const note = (text: string) =>
          expanded.push({ type: 'paragraph', inlines: [{ type: 'italic', text }], line: block.line });
        if (plan.autoGrouped) {
          ast.notices = [
            ...(ast.notices ?? []),
            {
              code: 'er-auto-grouped',
              line: block.line,
              message: dg.erAutoGrouped(plan.autoGrouped.tables, plan.autoGrouped.groups),
            },
          ];
        }
        if (plan.diagrams.length === 0 && !plan.unrelated?.length) {
          note(dg.erEmpty);
        }
        for (const d of plan.diagrams) {
          context.generatedDiagrams = { ...(context.generatedDiagrams ?? {}), [d.relPath]: d.source };
          const caption = dg.erCaption(d.title);
          expanded.push({
            type: 'figure',
            caption,
            inlines: parseInline(caption),
            path: d.relPath,
            images: [{ path: d.relPath }],
            generated: true,
            line: block.line,
          });
          if (d.unrelated.length > 0) note(dg.erUnrelated(d.unrelated));
        }
        if (plan.unrelated && plan.unrelated.length > 0) note(dg.erUnrelated(plan.unrelated));
      } else if (kind === 'resumen' || kind === 'summary') {
        const sum = summarizeSchema(data, notes);
        const r = sb.summaryRows;
        expanded.push(
          table(block.line, sb.summaryCaption, sb.summaryHeaders, [
            [r.tables, String(sum.tables)],
            [r.columns, String(sum.columns)],
            [r.foreignKeys, String(sum.foreignKeys)],
            [r.checks, String(sum.checks)],
            [r.indexes, String(sum.indexes)],
            [r.triggers, String(sum.triggers)],
            [r.functions, String(sum.functions)],
          ]),
        );
      } else if (kind === 'tabla' || kind === 'table') {
        const resolved = resolveSchemaTable(data.tables, m[2]);
        if (!resolved.table) {
          if (resolved.ambiguous) pushError(block, bStrings.errors.ambiguousSchemaTable(m[2]));
          else if (context.schema) pushError(block, bStrings.errors.unknownSchemaTable(m[2]));
          else expanded.push(table(block.line, sb.columnsCaption(m[2]), sb.columnsHeaders, []));
          continue;
        }
        expanded.push(columnsTable(resolved.table));
      } else if (kind === 'tablas' || kind === 'tables') {
        // Order: tables listed in notes groups first (in that order), then the rest alphabetically.
        const ordered: SchemaTable[] = [];
        const seen = new Set<string>();
        const pushTable = (t: SchemaTable) => {
          const key = qualifiedTableName(t);
          if (!seen.has(key)) {
            seen.add(key);
            ordered.push(t);
          }
        };
        for (const g of notes.groups) {
          for (const ref of g.tables) {
            const resolved = resolveSchemaTable(data.tables, ref);
            if (resolved.table) pushTable(resolved.table);
            else if (resolved.ambiguous) pushError(block, bStrings.errors.ambiguousSchemaTable(ref));
          }
        }
        const rest = data.tables
          .filter((t) => !seen.has(qualifiedTableName(t)))
          .sort((a, b) => qualifiedTableName(a).localeCompare(qualifiedTableName(b)));
        for (const t of [...ordered, ...rest]) expanded.push(columnsTable(t));
      } else if (kind === 'funciones' || kind === 'functions') {
        const fnNode = table(
          block.line,
          sb.functionsCaption,
          sb.functionsHeaders,
          data.functions.map((f) => [
            f.name,
            f.arguments || '—',
            f.returns,
            f.language,
            notes.functions[f.name]?.trim() || f.comment?.trim() || sb.noDescription,
          ]),
        );
        parseColumnInlines(fnNode, 4);
        expanded.push(fnNode);
      } else {
        const rows: string[][] = [];
        for (const t of data.tables) {
          for (const k of t.constraints) {
            if (k.kind !== 'foreign' || !k.references) continue;
            rows.push([
              displayTableName(t, multiSchema),
              k.columns.join(', '),
              `${k.references.table} (${k.references.columns.join(', ')})`,
              k.name,
            ]);
          }
        }
        expanded.push(table(block.line, sb.relationsCaption, sb.relationsHeaders, rows));
      }
      continue;
    }

    if (name === 'DEPENDENCIAS' || name === 'DEPENDENCIES') {
      const parsedArgs = parseDepsBlockArgs(args);
      if (parsedArgs === null) {
        pushError(block, bStrings.errors.invalidDepsArg(block.raw));
        continue;
      }
      const allPackages = applyLicenseOverrides(context.dependencies?.packages ?? [], context.dependencyNotes?.licenses);
      const skippedOptionalCount = allPackages.filter(isSkippedOptional).length;
      const excludedWorkspaces = context.dependencies?.excludedWorkspaces ?? [];
      const installedPackages = allPackages.filter((p) => !isSkippedOptional(p));
      const packages = parsedArgs.includeDev
        ? installedPackages
        : installedPackages.filter((p) => !p.dev);
      const purposes = context.dependencyNotes?.purposes ?? {};
      const exceptions = context.dependencyNotes?.exceptions ?? {};
      // Direct = declared in `dependencies` of an included workspace; with dev=si, also declared in devDependencies.
      const isDirect = (p: (typeof packages)[number]): boolean =>
        p.direct ||
        (parsedArgs.includeDev && Object.values(p.declaredAs ?? {}).includes('dev'));

      if (parsedArgs.kind === 'summary') {
        const counts = new Map<string, { direct: number; total: number }>();
        for (const p of packages) {
          const cur = counts.get(p.license) ?? { direct: 0, total: 0 };
          cur.total++;
          if (isDirect(p)) cur.direct++;
          counts.set(p.license, cur);
        }
        const sorted = [...counts.entries()].sort((a, b) => {
          if (b[1].total !== a[1].total) return b[1].total - a[1].total;
          return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0;
        });
        let totalDirect = 0;
        let totalAll = 0;
        const rows = sorted.map(([license, c]) => {
          totalDirect += c.direct;
          totalAll += c.total;
          return [license, String(c.direct), String(c.total)];
        });
        if (rows.length > 0) {
          rows.push([
            bStrings.depsTotalLabel,
            String(totalDirect),
            String(totalAll),
          ]);
        }
        const caption =
          excludedWorkspaces.length > 0
            ? bStrings.captions.depsSummaryExcluded(excludedWorkspaces)
            : bStrings.captions.depsSummary;
        expanded.push(
          table(
            block.line,
            caption,
            bStrings.headers.depsSummary,
            rows,
          ),
        );
        if (skippedOptionalCount > 0) {
          expanded.push({
            type: 'paragraph',
            inlines: [{ type: 'italic', text: bStrings.depsSkippedOptionalFootnote(skippedOptionalCount) }],
            line: block.line,
          });
        }
        continue;
      }

      if (parsedArgs.kind === 'direct') {
        const directPkgs = packages.filter(isDirect);
        // Workspaces only make sense for monorepos: omit the column when no row has one (e.g. a Gradle SBOM).
        const withWorkspaces = directPkgs.some((p) => p.workspaces.length > 0);
        const rows = directPkgs.map((p) => {
          const purpose = lookupPackagePurpose(purposes, p.name, p.version) || '—';
          return withWorkspaces
            ? [p.name, p.version, p.license, p.workspaces.length > 0 ? p.workspaces.join(', ') : '—', purpose]
            : [p.name, p.version, p.license, purpose];
        });
        const headers = withWorkspaces
          ? [...bStrings.headers.depsDirect]
          : bStrings.headers.depsDirect.filter((_, i) => i !== 3);
        expanded.push(table(block.line, bStrings.captions.depsDirect, headers, rows));
        continue;
      }

      const matched = packages.filter((p) => licenseMatchesAny(p.license, parsedArgs.licenses));
      const rows = matched.map((p) => {
        const kind = p.dev
          ? p.direct
            ? bStrings.depsKindDirectDev
            : bStrings.depsKindTransitiveDev
          : p.direct
            ? bStrings.depsKindDirectProd
            : bStrings.depsKindTransitiveProd;
        return [
          p.name,
          p.version,
          p.license,
          kind,
          p.workspaces.length > 0 ? p.workspaces.join(', ') : '—',
          exceptions[p.name]?.trim() || '—',
        ];
      });
      expanded.push(
        table(
          block.line,
          bStrings.captions.depsByLicense(parsedArgs.licenses.join(', ')),
          bStrings.headers.depsByLicense,
          rows,
        ),
      );
      continue;
    }

    const acceptanceKind = ACCEPTANCE_BLOCKS[name];
    if (acceptanceKind) {
      if (args) {
        pushError(block, bStrings.errors.unexpectedArgs(name, args));
        continue;
      }
      const ab = bStrings.acceptance;
      const view = buildAcceptanceView(context.acceptance?.cases ?? [], context.acceptance?.data ?? { cases: {}, observations: [] });
      if (acceptanceKind === 'log') {
        const rows = view.cases.map((c) => {
          const mark = (r: 'pass' | 'fail' | 'na') => (c.result === r ? '☒' : '☐');
          const status = `${mark('pass')} ${ab.checks.pass} ${mark('fail')} ${ab.checks.fail} ${mark('na')} ${ab.checks.na}`;
          return [
            c.id,
            c.actual ?? '',
            status,
            [c.tester, c.date].filter(Boolean).join('\n'),
            [c.evidence, ...c.observations].filter(Boolean).join('\n'),
          ];
        });
        // The empty rows are the paper form the client fills in by hand.
        expanded.push(makeTableNode(block.line, ab.logCaption, ab.logHeaders, rows.length > 0 ? rows : [[bStrings.emptyBlock, '', '', '', '']], 1.2));
      } else if (acceptanceKind === 'observations') {
        const rows = view.observations.map((o) => [
          o.id,
          o.caseId,
          o.finding ? `${o.description}\n${ab.findingRef(o.finding)}` : o.description,
          ab.severities[o.severity],
          o.action ?? '',
          ab.statuses[o.status],
        ]);
        expanded.push(makeTableNode(block.line, ab.obsCaption, ab.obsHeaders, rows.length > 0 ? rows : [['OBS-001', '', '', '', '', '']], 1.2));
      } else {
        const t = view.totals;
        const r = ab.summaryRows;
        expanded.push(
          table(block.line, ab.summaryCaption, ab.summaryHeaders, [
            [r.total, String(t.total)],
            [r.critical, String(t.critical)],
            [r.pass, String(t.pass)],
            [r.fail, String(t.fail)],
            [r.na, String(t.na)],
            [r.pending, String(t.pending)],
          ]),
        );
      }
      continue;
    }

    if (TRACEABILITY_BLOCKS.has(name)) {
      if (args) {
        pushError(block, bStrings.errors.unexpectedArgs(name, args));
        continue;
      }
      const ab = bStrings.acceptance;
      const matrix = context.traceability;
      const rows = (matrix?.features ?? []).map((f) => {
        const casesText = f.caseIds.length > 0 ? f.caseIds.join(', ') : '—';
        let manualText = '—';
        if (f.manualRefs !== null) {
          const labels: string[] = [];
          const seenLabels = new Set<string>();
          for (const r of f.manualRefs) {
            // With one manual per application the heading alone does not say which one.
            const manuals = (context.documents ?? []).filter(isUserManual);
            const code = manuals.length > 1 ? manuals.find((d) => d.type === (r.document ?? 'manual-usuario'))?.code : undefined;
            const label = r.missing || !r.heading ? ab.traceManualMissing : code ? `${r.heading} (${code})` : r.heading;
            if (!seenLabels.has(label)) {
              seenLabels.add(label);
              labels.push(label);
            }
          }
          manualText = labels.join('\n');
        }
        const counts = {
          total: f.cases.length,
          pass: f.cases.filter((c) => c.result === 'pass').length,
          fail: f.cases.filter((c) => c.result === 'fail').length,
          na: f.cases.filter((c) => c.result === 'na').length,
          pending: f.cases.filter((c) => c.result === 'pending').length,
        };
        const findingsText = f.findingIds.length > 0 ? f.findingIds.join(', ') : '—';
        return [
          f.name ? `${f.id}: ${f.name}` : f.id,
          casesText,
          manualText,
          ab.traceResult(counts),
          findingsText,
        ];
      });
      expanded.push(
        table(
          block.line,
          ab.traceCaption,
          ab.traceHeaders,
          rows.length > 0 ? rows : [[bStrings.emptyBlock, '', '', '', '']],
        ),
      );
      continue;
    }

    const factsBlock = renderFactsBlock(name, args, context.facts, locale, block.raw);
    if (factsBlock) {
      if (!factsBlock.ok) {
        pushError(block, factsBlock.error);
        continue;
      }
      const ft = factsBlock.table;
      for (const message of ft.notices) {
        ast.notices = [...(ast.notices ?? []), { code: 'facts-uncertain', line: block.line, message }];
      }
      expanded.push(table(block.line, ft.caption, ft.headers, ft.rows));
      continue;
    }

    pushError(block, bStrings.errors.unknownBlock(block.raw));
  }

  ast.blocks = expanded;
  ast.counts.tables = expanded.filter((b) => b.type === 'table').length;
  ast.counts.figures = expanded.filter((b) => b.type === 'figure').length;
  return errors;
}

/**
 * Populates cover metadata from the manifest and document entry when the document
 * itself does not specify any `**Key:** value` cover lines.
 * When `context` and `varErrors` are provided, resolves `{{...}}` variables inside
 * rendered manifest fields and appends any unresolved-variable errors to `varErrors`.
 */
export function applyGeneratedCover(
  parsed: ParsedManual,
  pkg: LoadedPackage,
  doc: ResolvedDocument,
  context?: VariableContext,
  varErrors?: VariableIssue[],
): void {
  if (pkg.mode !== 'manifest' || !pkg.manifest) {
    return;
  }

  const locale = pkg.manifest.locale;
  const manifestFile = pkg.configFile;
  const docIdx = pkg.documents.findIndex((d) => d.type === doc.type);
  const docPathPrefix = docIdx >= 0 ? `documents[${docIdx}]` : `documents[${doc.type}]`;
  const rManifest = (text: string, fieldPath: string) =>
    context
      ? resolveFieldText(text, `${manifestFile} (${fieldPath})`, context, locale, varErrors)
      : text;

  if (!parsed.cover.title) {
    parsed.cover.title = rManifest(doc.title, `${docPathPrefix}.title`);
  }
  // The cover and every page header name the product, also when the document does not write it.
  if (!parsed.cover.subtitle && pkg.manifest.delivery) {
    parsed.cover.subtitle = rManifest(pkg.manifest.delivery.product.name, 'delivery.product.name');
  }

  if (parsed.cover.metadata.length > 0) {
    return;
  }

  const strings = getStrings(locale);
  const labels = strings.coverLabels;
  const delivery = pkg.manifest.delivery;

  const push = (key: string, value: string) => {
    parsed.cover.metadata.push({
      key,
      value,
      inlines: [{ type: 'text', text: value }],
      line: 0,
    });
  };

  push(labels.code, doc.code);
  push(labels.version, doc.version);
  push(labels.date, rManifest(delivery.dates.delivery, 'delivery.dates.delivery'));
  if (doc.audience) {
    push(labels.audience, rManifest(doc.audience, `${docPathPrefix}.audience`));
  } else if (delivery.client.organization && !delivery.internal) {
    push(labels.audience, rManifest(delivery.client.organization, 'delivery.client.organization'));
  }
  push(labels.preparedBy, rManifest(delivery.provider.name, 'delivery.provider.name'));
  if (delivery.approver && !delivery.internal) {
    const approverName = rManifest(delivery.approver.name, 'delivery.approver.name');
    const approverText = delivery.approver.role
      ? `${approverName} (${rManifest(delivery.approver.role, 'delivery.approver.role')})`
      : approverName;
    push(labels.approvedBy, approverText);
  }
  push(labels.status, strings.documentStatuses[doc.status]);
  if (delivery.source?.commit) {
    push(labels.commit, rManifest(delivery.source.commit, 'delivery.source.commit'));
  }
}

export interface PreparedDocument {
  resolvedMarkdown: string;
  parsed: ParsedManual;
  varIssues: Issue[];
  blockIssues: Issue[];
  /** Diagram sources generated in memory (path relative to the document dir -> content); not written to disk. */
  generatedDiagrams: Record<string, string>;
  /** Cases found in section 5 (only for the pruebas-aceptacion document). */
  acceptanceCases: CaseDef[];
}

export function prepareDocument(
  pkg: LoadedPackage,
  doc: ResolvedDocument,
  source: DocumentSource,
  data: {
    findings: Finding[];
    results: StoredTestResult[];
    dependencies?: DependenciesData | null;
    dependencyNotes?: DependenciesNotes;
    schema?: SchemaData | null;
    schemaNotes?: SchemaNotes;
    api?: ApiData | null;
    apiNotes?: ApiNotes;
    facts?: FactsData | null;
    acceptance?: AcceptanceData | null;
  },
): PreparedDocument {
  const locale = pkg.config.locale;
  const context = buildVariableContext(
    pkg,
    doc,
    data.findings,
    data.results,
    data.dependencies ?? undefined,
    data.dependencyNotes,
  );
  // Schema data is optional and only read when present in the package.
  const schemaData = data.schema !== undefined ? data.schema : loadSchemaData(pkg.dir, locale);
  if (schemaData) {
    context.schema = schemaData;
    context.schemaNotes = data.schemaNotes ?? loadSchemaNotes(pkg.dir, locale);
  }
  const apiData = data.api !== undefined ? data.api : loadApiData(pkg.dir, locale);
  if (apiData) {
    context.api = apiData;
    context.apiNotes = data.apiNotes ?? loadApiNotes(pkg.dir, locale);
  }
  // Facts are optional and only read when present; a corrupt file is reported by check.
  let factsData: FactsData | null = null;
  try {
    factsData = data.facts !== undefined ? data.facts : loadFactsData(pkg.dir);
  } catch {
    factsData = null;
  }
  if (factsData) context.facts = factsData;
  try {
    context.decisions = readDecisions(pkg.dir, locale);
  } catch {
    // A broken review.yaml is reported by check.
  }
  const { markdown: resolvedMarkdown, errors: varErrors } = resolveVariables(source, context, locale);
  const parsed = parseManual(resolvedMarkdown);
  // Cases are read before the blocks expand: the execution log block repeats them in section 6.
  const acceptanceCases = doc.type === ACCEPTANCE_DOCUMENT_TYPE ? extractAcceptanceCases(parsed.blocks) : [];
  if (doc.type === ACCEPTANCE_DOCUMENT_TYPE) {
    let acceptanceData: AcceptanceData | null = null;
    try {
      acceptanceData = data.acceptance !== undefined ? data.acceptance : loadAcceptance(pkg.dir).data;
    } catch {
      acceptanceData = null; // a corrupt file is reported by check
    }
    context.acceptance = { cases: acceptanceCases, data: acceptanceData ?? { cases: {}, observations: [] } };
  }
  const usesTrace = parsed.blocks.some((b) => b.type === 'data_block' && TRACEABILITY_BLOCKS.has(b.name));
  if (usesTrace) {
    context.traceability = buildTraceability(pkg, {
      ...(doc.type === ACCEPTANCE_DOCUMENT_TYPE ? { sourceMarkdown: source.markdown } : {}),
      acceptance: doc.type === ACCEPTANCE_DOCUMENT_TYPE ? (context.acceptance?.data ?? null) : data.acceptance,
    });
  }
  const section = buildSectionResolver(pkg, doc, () => parsed);
  context.flow = { docDir: doc.dir, pkgDir: pkg.dir, section };
  const blockErrors = resolveDataBlocks(parsed, source, context, varErrors);
  // A flow that is only drawn (no [[FLUJO]] table) still has to point to real headings.
  const listed = new Set(parsed.blocks.flatMap((b) => (b.type === 'table' && b.flow ? [b.flow] : [])));
  for (const figure of flowFigures(doc.dir, parsed)) {
    if (listed.has(figure.source) || !fs.existsSync(figure.source)) continue;
    for (const target of missingSections(figure.source, locale, section)) {
      const at = source.mapLine(figure.line);
      blockErrors.push({
        file: at.file,
        line: at.line ?? figure.line,
        block: figure.path,
        message: `${figure.path}: ${flowStrings(locale).errors.sectionMissing(target.anchor, target.docKey)}`,
      });
    }
  }
  applyGeneratedCover(parsed, pkg, doc, context, varErrors);
  const varIssues: Issue[] = varErrors.map((err) => ({
    code: 'unresolved-variable',
    file: err.file,
    line: err.line,
    message: err.message,
  }));
  const blockIssues: Issue[] = blockErrors.map((err) => ({
    code: 'invalid-block',
    file: err.file,
    line: err.line,
    message: err.message,
  }));
  return { resolvedMarkdown, parsed, varIssues, blockIssues, generatedDiagrams: context.generatedDiagrams ?? {}, acceptanceCases };
}

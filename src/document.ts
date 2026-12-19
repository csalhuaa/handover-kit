import fs from 'node:fs';
import path from 'node:path';
import type { Locale } from './config.js';
import { getStrings } from './i18n.js';
import type { DeliveryConfig, LoadedPackage, ResolvedDocument } from './manifest.js';
import type { ParsedManual } from './manual/parse.js';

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
  line: number;
  path: string;
  message: string;
}

export interface VariableContext {
  delivery?: DeliveryConfig;
  doc?: {
    code?: string;
    version: string;
    title: string;
  };
  docs?: Record<string, { code: string; version: string; title: string }>;
  /** Reserved for Phase 2 (findings.yaml) */
  findings?: Record<string, unknown>;
  /** Reserved for Phase 2 (results/*.json) */
  results?: Record<string, unknown>;
}

export function buildVariableContext(pkg: LoadedPackage, doc: ResolvedDocument): VariableContext {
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

  return {
    delivery: pkg.manifest?.delivery,
    doc: {
      code: doc.code || undefined,
      version: doc.version,
      title: doc.title,
    },
    docs: docsMap,
  };
}

const FORBIDDEN_PATH_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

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

  return lookupDottedPath(context.delivery, parts);
}

function replaceVariablesOnLine(
  line: string,
  lineNum: number,
  source: DocumentSource,
  context: VariableContext,
  locale: Locale,
  errors: VariableIssue[],
): string {
  const lintStrings = getStrings(locale).lint;
  let out = '';
  let i = 0;

  while (i < line.length) {
    const ch = line[i];

    // Inline code span: preserve verbatim
    if (ch === '`') {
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
        if (rawPath.length > 0) {
          const resolved = resolveVariablePath(rawPath, context);
          if (resolved !== undefined) {
            out += resolved;
          } else {
            const loc = source.mapLine(lineNum);
            errors.push({
              file: loc.file,
              line: loc.line ?? lineNum,
              path: rawPath,
              message: lintStrings.messages.unresolvedVariable(rawPath),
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

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    const fenceMatch = /^(`{3,}|~{3,})/.exec(trimmed);

    if (fenceMatch) {
      const marker = fenceMatch[1];
      if (!codeFenceChar) {
        codeFenceChar = marker[0];
        codeFenceLen = marker.length;
      } else if (
        marker[0] === codeFenceChar &&
        marker.length >= codeFenceLen &&
        new RegExp(`^${codeFenceChar}{${codeFenceLen},}\\s*$`).test(trimmed)
      ) {
        codeFenceChar = null;
        codeFenceLen = 0;
      }
      outLines.push(line);
      continue;
    }

    if (codeFenceChar) {
      outLines.push(line);
      continue;
    }

    outLines.push(replaceVariablesOnLine(line, i + 1, source, context, locale, errors));
  }

  return {
    markdown: outLines.join('\n'),
    errors,
  };
}

/**
 * Populates cover metadata from the manifest and document entry when the document
 * itself does not specify any `**Key:** value` cover lines.
 */
export function applyGeneratedCover(
  parsed: ParsedManual,
  pkg: LoadedPackage,
  doc: ResolvedDocument,
): void {
  if (pkg.mode !== 'manifest' || !pkg.manifest) {
    return;
  }

  if (!parsed.cover.title) {
    parsed.cover.title = doc.title;
  }

  if (parsed.cover.metadata.length > 0) {
    return;
  }

  const strings = getStrings(pkg.manifest.locale);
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
  push(labels.date, delivery.dates.delivery);
  if (doc.audience) {
    push(labels.audience, doc.audience);
  }
  push(labels.preparedBy, delivery.provider.name);
  if (delivery.approver) {
    const approverText = delivery.approver.role
      ? `${delivery.approver.name} (${delivery.approver.role})`
      : delivery.approver.name;
    push(labels.approvedBy, approverText);
  }
  push(labels.status, strings.documentStatuses[doc.status]);
  if (delivery.source?.commit) {
    push(labels.commit, delivery.source.commit);
  }
}

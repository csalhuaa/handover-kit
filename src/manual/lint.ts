import { findMarkers } from '../markers.js';
import fs from 'node:fs';
import path from 'node:path';
import { ConfigError, handoverConfigSchema, loadConfig, type HandoverConfig, type Locale } from '../config.js';
import type { SourceLocation } from '../document.js';
import { getStrings, type MandatoryChapterDef, type ProcedureBlockKey } from '../i18n.js';
import { listRecipeShots } from '../recapture/run.js';
import { countFlowSteps, flowFigures, isFlowSource, sectionBlocks } from '../diagrams/flow/document.js';
import { FlowError } from '../diagrams/flow/schema.js';
import { flowCaptures, isInside, loadFlow } from '../diagrams/flow/sources.js';
import { flowStrings } from '../diagrams/flow/strings.js';
import { listDiagramSourcesInDir } from '../diagrams/index.js';
import { isDiagramSource } from '../diagrams/paths.js';
import { assetOwnerDir, imagesUsedBySiblings, normalizeImagePath } from '../shared-images.js';
import { resolveFigureImagePath, resolveFigureSourcePath, type BlockNode, type ParsedManual } from './parse.js';

export interface Issue {
  code: string;
  message: string;
  file: string;
  line?: number;
}

export interface ResolvedReference {
  file: string;
  line: number;
  raw: string;
  kind: 'section' | 'chapter' | 'table' | 'figure';
  number: string;
  target?: string;
}

export interface LintResult {
  errors: Issue[];
  warnings: Issue[];
  references: ResolvedReference[];
}

export interface LintManualOptions {
  dir: string;
  config?: unknown;
  ast: ParsedManual;
  markdownText: string;
  /** Document directory relative to dir (default: "manual-usuario"). */
  docRelDir?: string;
  /** Optional map from concatenated markdown line numbers to original file + line. */
  sourceMap?: SourceLocation[];
  /** Config filename reported in config/logo errors (default: "handover.config.yaml"). */
  configRelFile?: string;
  /** Document type; mandatory user-manual chapters are only checked for "manual-usuario". */
  docType?: string;
}

export interface MandatoryChapterAnalysis {
  required: MandatoryChapterDef[];
  present: MandatoryChapterDef[];
  missing: MandatoryChapterDef[];
}

const REQUIRED_PROCEDURE_KEYS: ProcedureBlockKey[] = ['who', 'before', 'steps', 'result', 'onError'];

const MANUAL_REL_FILE = 'manual-usuario/manual.md';
const CONFIG_REL_FILE = 'handover.config.yaml';

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function headingMatchesAnyRole(heading: string, normalizedRoleNames: string[]): boolean {
  if (normalizedRoleNames.length === 0) {
    return false;
  }
  const normHeading = normalizeText(heading);
  return normalizedRoleNames.some((roleNorm) => {
    const re = new RegExp(`(?:^|[^\\p{L}\\p{N}])${escapeRegExp(roleNorm)}(?:$|[^\\p{L}\\p{N}])`, 'u');
    return re.test(normHeading);
  });
}

function normalizeFsPath(p: string): string {
  const resolved = path.resolve(p);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

function detectProcedureBlockKey(block: BlockNode, locale: Locale): ProcedureBlockKey | undefined {
  if (block.type !== 'paragraph' || block.inlines.length === 0) {
    return undefined;
  }
  const first = block.inlines[0];
  if (first.type !== 'bold') {
    return undefined;
  }
  const normalized = normalizeText(first.text).replace(/:$/, '').trim();
  const defs = getStrings(locale).lint.procedureBlocks;
  for (const key of REQUIRED_PROCEDURE_KEYS) {
    if (defs[key].keywords.includes(normalized)) {
      return key;
    }
  }
  return undefined;
}

interface ProcedureSection {
  heading: string;
  line: number;
  foundBlocks: Set<ProcedureBlockKey>;
  insideRoleHeading: boolean;
  lookup: boolean;
  stepCount: number;
}

/** Up to this many steps, "before you start" and "if something fails" would only repeat the obvious. */
const SHORT_PROCEDURE_STEPS = 3;

function extractProcedureSections(
  ast: ParsedManual,
  locale: Locale,
  normalizedRoleNames: string[] = [],
): ProcedureSection[] {
  const procedures: ProcedureSection[] = [];
  const blocks = ast.blocks;
  let currentH2: string | undefined;
  let currentH3: string | undefined;

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    if (block.type !== 'heading') {
      continue;
    }

    if (block.level === 2) {
      currentH2 = block.text;
      currentH3 = undefined;
      continue;
    }

    const ancestorHeadings: string[] = [];
    if (currentH2) {
      ancestorHeadings.push(currentH2);
    }
    if (block.level === 4 && currentH3) {
      ancestorHeadings.push(currentH3);
    }

    const found = new Set<ProcedureBlockKey>();
    let stepCount = 0;
    for (let j = i + 1; j < blocks.length; j++) {
      const inner = blocks[j];
      if (inner.type === 'heading') {
        break;
      }
      const key = detectProcedureBlockKey(inner, locale);
      if (key) {
        found.add(key);
      }
      if (inner.type === 'list_item' && inner.ordered) {
        stepCount += 1;
      }
    }

    if (found.has('steps')) {
      procedures.push({
        heading: block.text,
        line: block.line,
        foundBlocks: found,
        lookup: block.lookup === true,
        stepCount,
        insideRoleHeading: ancestorHeadings.some((h) => headingMatchesAnyRole(h, normalizedRoleNames)),
      });
    }

    if (block.level === 3) {
      currentH3 = block.text;
    }
  }

  return procedures;
}

export function countProcedures(ast: ParsedManual, locale: Locale): number {
  return extractProcedureSections(ast, locale).length;
}

export function analyzeMandatoryChapters(
  ast: ParsedManual,
  config?: HandoverConfig,
): MandatoryChapterAnalysis {
  const locale: Locale = config?.locale ?? 'es';
  const roleCount = config?.app.roles.length ?? 0;
  const defs = getStrings(locale).lint.mandatoryChapters;
  const required = defs.filter((def) => !def.requiresMultipleRoles || roleCount > 1);

  const chapterHeadings = ast.blocks
    .filter((b): b is Extract<BlockNode, { type: 'heading' }> => b.type === 'heading' && b.level === 2)
    .map((h) => normalizeText(h.text));

  const present: MandatoryChapterDef[] = [];
  const missing: MandatoryChapterDef[] = [];

  for (const def of required) {
    const matched = chapterHeadings.some((heading) =>
      def.keywords.some((kw) => heading.includes(kw)),
    );
    if (matched) {
      present.push(def);
    } else {
      missing.push(def);
    }
  }

  return { required, present, missing };
}

function listFilesRecursive(rootDir: string, relPrefix = ''): string[] {
  if (!fs.existsSync(rootDir)) {
    return [];
  }
  const entries = fs.readdirSync(rootDir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    if (entry.name.startsWith('.')) {
      continue;
    }
    const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
    const full = path.join(rootDir, entry.name);
    if (entry.isDirectory()) {
      files.push(...listFilesRecursive(full, rel));
    } else if (entry.isFile()) {
      files.push(rel);
    }
  }
  return files;
}

export function readStaticAllowlist(capturesDir: string): Set<string> {
  const staticPath = path.join(capturesDir, 'static.txt');
  const allowed = new Set<string>();
  if (!fs.existsSync(staticPath)) {
    return allowed;
  }
  const raw = fs.readFileSync(staticPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const withoutComment = line.replace(/#.*$/, '').trim();
    if (!withoutComment) {
      continue;
    }
    const normalized = withoutComment.replace(/\\/g, '/');
    allowed.add(normalized.toLowerCase());
    allowed.add(path.posix.basename(normalized).toLowerCase());
  }
  return allowed;
}

export function findUnresolvedMarkersOnLine(line: string): string[] {
  return findMarkers(line).map((m) => m.raw);
}

/** Codes of the pending markers, by what has to be done with each one. */
export const MARKER_CODES = { question: 'open-question', verify: 'pending-verification', unclear: 'unresolved-marker' } as const;
const MARKER_CODE_SET = new Set<string>(Object.values(MARKER_CODES));
export const isMarkerCode = (code: string): boolean => MARKER_CODE_SET.has(code);

const TEMPLATE_PLACEHOLDER_RE = /<([^\s<>](?:[^<>\r\n]*[^\s<>])?)>/g;
const AUTOLINK_RE = /^(?:https?:\/\/|mailto:|[^\s@]+@[^\s@]+\.[^\s@]+$)/i;

function collectInlineCodeRanges(line: string): Array<[number, number]> {
  const ranges: Array<[number, number]> = [];
  let i = 0;

  while (i < line.length) {
    if (line[i] !== '`') {
      i++;
      continue;
    }

    let tickEnd = i;
    while (tickEnd < line.length && line[tickEnd] === '`') {
      tickEnd++;
    }
    const tickCount = tickEnd - i;

    let searchFrom = tickEnd;
    let closeIdx = -1;
    while (searchFrom < line.length) {
      const nextTick = line.indexOf('`', searchFrom);
      if (nextTick === -1) break;
      let runEnd = nextTick;
      while (runEnd < line.length && line[runEnd] === '`') {
        runEnd++;
      }
      if (runEnd - nextTick === tickCount) {
        closeIdx = nextTick;
        break;
      }
      searchFrom = runEnd;
    }

    if (closeIdx === -1) {
      i = tickEnd;
      continue;
    }

    ranges.push([i, closeIdx + tickCount]);
    i = closeIdx + tickCount;
  }

  return ranges;
}

function maskInlineCode(line: string): string {
  const ranges = collectInlineCodeRanges(line);
  if (ranges.length === 0) return line;
  let out = '';
  let pos = 0;
  for (const [start, end] of ranges) {
    out += line.slice(pos, start) + 'x'.repeat(end - start);
    pos = end;
  }
  return out + line.slice(pos);
}

function stripHtmlComments(line: string, state: { inComment: boolean }): string {
  let out = '';
  let idx = 0;
  while (idx < line.length) {
    if (state.inComment) {
      const end = line.indexOf('-->', idx);
      if (end === -1) {
        return out;
      }
      state.inComment = false;
      idx = end + 3;
    } else {
      const start = line.indexOf('<!--', idx);
      if (start === -1) {
        out += line.slice(idx);
        break;
      }
      out += line.slice(idx, start);
      state.inComment = true;
      idx = start + 4;
    }
  }
  return out;
}

export function findVariablesInInlineCodeOnLine(lineWithoutComments: string): string[] {
  const found: string[] = [];
  let i = 0;

  while (i < lineWithoutComments.length) {
    if (lineWithoutComments[i] !== '`') {
      i++;
      continue;
    }

    let tickEnd = i;
    while (tickEnd < lineWithoutComments.length && lineWithoutComments[tickEnd] === '`') {
      tickEnd++;
    }
    const tickCount = tickEnd - i;

    let searchFrom = tickEnd;
    let closeIdx = -1;
    while (searchFrom < lineWithoutComments.length) {
      const nextTick = lineWithoutComments.indexOf('`', searchFrom);
      if (nextTick === -1) break;
      let runEnd = nextTick;
      while (runEnd < lineWithoutComments.length && lineWithoutComments[runEnd] === '`') {
        runEnd++;
      }
      if (runEnd - nextTick === tickCount) {
        closeIdx = nextTick;
        break;
      }
      searchFrom = runEnd;
    }

    if (closeIdx === -1) {
      i = tickEnd;
      continue;
    }

    const span = lineWithoutComments.slice(tickEnd, closeIdx);
    let j = 0;
    while (j < span.length) {
      if (span[j] === '\\' && span[j + 1] === '{' && span[j + 2] === '{') {
        j += 3;
        continue;
      }
      if (span[j] === '{' && span[j + 1] === '{') {
        const varEnd = span.indexOf('}}', j + 2);
        if (varEnd !== -1) {
          const rawPath = span.slice(j + 2, varEnd).trim();
          if (rawPath.length > 0) {
            found.push(rawPath);
          }
          j = varEnd + 2;
          continue;
        }
      }
      j++;
    }

    i = closeIdx + tickCount;
  }

  return found;
}

export function findTemplatePlaceholdersOnLine(lineWithoutComments: string): string[] {
  const masked = maskInlineCode(lineWithoutComments);
  const matches: string[] = [];
  TEMPLATE_PLACEHOLDER_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = TEMPLATE_PLACEHOLDER_RE.exec(masked)) !== null) {
    const inner = m[1];
    if (AUTOLINK_RE.test(inner)) {
      continue;
    }
    matches.push(lineWithoutComments.slice(m.index, m.index + m[0].length));
  }
  return matches;
}

const OTHER_DOC_NOUN =
  '(?:informe|acta|documento|reporte|gu[ií]a|notas|plan|manual\\s+(?:de|del|t[eé]cnico)|report|document|guide|notes|manual\\s+(?:of|for))';
const OTHER_DOC_AFTER = new RegExp(`^\\s*,?\\s*(?:del|de la|de el|of the|in the)\\s+${OTHER_DOC_NOUN}`, 'i');
const OTHER_DOC_BEFORE = new RegExp(`\\b(?:del|de la|en el|en la|of the|in the|from the)\\s+${OTHER_DOC_NOUN}`, 'i');
const DOC_CODE = /\b[A-Z]{2,8}(?:-[A-Z0-9]{2,8})*-\d{2,}\b|\{\{\s*docs\./;

/**
 * True when the sentence around a "section 6.1" style reference names another document (a document code,
 * "del informe", "del manual de ..."): the number then belongs to that document, not to this one.
 */
function refNamesOtherDocument(line: string, index: number, length: number): boolean {
  let start = index;
  while (start > 0 && !/[.!?]\s/.test(line.slice(start - 1, start + 1))) start--;
  const tail = line.slice(index + length);
  const endRel = tail.search(/[.!?](?:\s|$)/);
  const end = endRel < 0 ? line.length : index + length + endRel;
  const sentence = line.slice(start, end);
  if (DOC_CODE.test(sentence)) return true;
  if (OTHER_DOC_AFTER.test(line.slice(index + length, end))) return true;
  return OTHER_DOC_BEFORE.test(line.slice(start, index));
}

const MAX_FLOWCHART_NODES = 8;
const MAX_ER_ENTITIES = 6;

/** Counts the nodes of a Mermaid flowchart (or the entities of an ER diagram); null when not too dense. */
export function mermaidDensity(
  sourcePath: string,
): { kind: 'flowchart' | 'er'; count: number; max: number } | null {
  let text: string;
  try {
    text = fs.readFileSync(sourcePath, 'utf8');
  } catch {
    return null;
  }
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.replace(/%%.*$/, '').trim())
    .filter(Boolean);
  const header = lines.findIndex((l) => /^(flowchart|graph|erDiagram)\b/.test(l));
  if (header < 0) return null;
  const body = lines.slice(header + 1);
  if (/^erDiagram/.test(lines[header])) {
    const names = new Set<string>();
    for (const l of body) {
      const rel = /^(\S+)\s+[|}o][|o]?(?:--|\.\.)[|o]?[|o{]\s+(\S+)\s*:/.exec(l);
      if (rel) {
        names.add(rel[1]);
        names.add(rel[2]);
        continue;
      }
      const ent = /^(\w+)(?:\s*\[[^\]]*\])?\s*\{/.exec(l);
      if (ent) names.add(ent[1]);
    }
    return names.size > MAX_ER_ENTITIES ? { kind: 'er', count: names.size, max: MAX_ER_ENTITIES } : null;
  }
  const ids = new Set<string>();
  for (const raw of body) {
    if (/^(subgraph|end|direction|classDef|class|style|linkStyle|click|accTitle|accDescr)\b/.test(raw)) continue;
    let l = raw.replace(/"[^"]*"/g, '""').replace(/\|[^|]*\|/g, ' ');
    let prev: string;
    do {
      prev = l;
      l = l.replace(/\([^()]*\)|\[[^\[\]]*\]|\{[^{}]*\}/g, '');
    } while (l !== prev);
    l = l.replace(/:::[\w-]+/g, '').replace(/<?[-=.]+>?[ox]?/g, ' ');
    for (const m of l.matchAll(/[A-Za-z_][\w]*/g)) ids.add(m[0]);
  }
  return ids.size > MAX_FLOWCHART_NODES ? { kind: 'flowchart', count: ids.size, max: MAX_FLOWCHART_NODES } : null;
}

export async function lintManual(options: LintManualOptions): Promise<LintResult> {
  const { dir, ast, markdownText } = options;
  const configDir = path.resolve(dir);
  const docRelDir = (options.docRelDir ?? 'manual-usuario').replace(/\\/g, '/').replace(/\/+$/, '');
  const manualDir = path.join(configDir, docRelDir);
  const configRelFile = options.configRelFile ?? CONFIG_REL_FILE;
  const docType: string = options.docType ?? 'manual-usuario';
  const defaultFile = options.sourceMap?.[0]?.file ?? (docRelDir === 'manual-usuario' ? MANUAL_REL_FILE : `${docRelDir}/manual.md`);
  const loc = (line?: number): { file: string; line?: number } => {
    if (options.sourceMap && line !== undefined) {
      const mapped = options.sourceMap[line - 1];
      if (mapped) return mapped;
    }
    return { file: defaultFile, line };
  };
  const errors: Issue[] = [];
  const warnings: Issue[] = [];

  // 1. Validate config
  let validConfig: HandoverConfig | undefined;
  let locale: Locale = 'es';

  if (options.config !== undefined) {
    const parsed = handoverConfigSchema.safeParse(options.config);
    if (parsed.success) {
      validConfig = parsed.data;
      locale = validConfig.locale;
    } else {
      const maybeLocale =
        typeof options.config === 'object' &&
        options.config !== null &&
        'locale' in options.config &&
        (options.config as { locale?: unknown }).locale === 'en'
          ? 'en'
          : 'es';
      locale = maybeLocale;
      const details = parsed.error.issues
        .map((issue) => `${issue.path.join('.') || '<root>'}: ${issue.message}`)
        .join('; ');
      errors.push({
        code: 'invalid-config',
        file: configRelFile,
        message: getStrings(locale).lint.messages.invalidConfig(details),
      });
    }
  } else {
    try {
      validConfig = loadConfig(path.join(configDir, CONFIG_REL_FILE));
      locale = validConfig.locale;
    } catch (err) {
      const msg = err instanceof ConfigError ? err.message : String(err);
      errors.push({
        code: 'invalid-config',
        file: configRelFile,
        message: getStrings(locale).lint.messages.invalidConfig(msg),
      });
    }
  }

  const lintStrings = getStrings(locale).lint;

  // Include parser warnings
  for (const problem of ast.problems) {
    warnings.push({
      code: problem.code ?? 'parse-warning',
      ...loc(problem.line),
      message: problem.message,
    });
  }

  // 2. Referenced images missing (figures + logo)
  const referencedPaths = new Set<string>();

  if (validConfig?.brand.logo) {
    const logoResolved = path.resolve(configDir, validConfig.brand.logo);
    referencedPaths.add(normalizeFsPath(logoResolved));
    if (!fs.existsSync(logoResolved)) {
      errors.push({
        code: 'missing-image',
        file: configRelFile,
        message: lintStrings.messages.missingLogo(validConfig.brand.logo, configRelFile),
      });
    }
  }

  const figureBlocks = ast.blocks.filter(
    (b): b is Extract<BlockNode, { type: 'figure' }> => b.type === 'figure',
  );

  const densityChecked = new Set<string>();
  for (const fig of figureBlocks) {
    for (const img of fig.images) {
      const resolved = resolveFigureImagePath(manualDir, img.path);
      referencedPaths.add(normalizeFsPath(resolved));
      // A diagram source whose PNG is not rendered yet is not a lint error: `check` reports
      // diagram-stale and `build`/`handover diagrams` render it. Only a missing source is an error.
      const figSource = resolveFigureSourcePath(manualDir, img.path);
      if (isFlowSource(figSource) && !fs.existsSync(figSource)) {
        errors.push({ code: 'missing-image', ...loc(fig.line), message: lintStrings.messages.missingImage(img.path) });
        continue;
      }
      if (isDiagramSource(figSource) && (fig.generated || fs.existsSync(figSource))) {
        if (!fig.generated && figSource.toLowerCase().endsWith('.mmd') && !densityChecked.has(figSource)) {
          densityChecked.add(figSource);
          const density = mermaidDensity(figSource);
          if (density) {
            warnings.push({
              code: 'diagram-too-dense',
              ...loc(fig.line),
              message: lintStrings.messages.diagramTooDense(img.path, density.kind, density.count, density.max),
            });
          }
        }
        continue;
      }
      if (fs.existsSync(resolved) && !isInside(configDir, resolved)) {
        warnings.push({ code: 'image-outside-package', ...loc(fig.line), message: lintStrings.messages.imageOutsidePackage(img.path) });
      }
      if (!fs.existsSync(resolved)) {
        errors.push({
          code: 'missing-image',
          ...loc(fig.line),
          message: lintStrings.messages.missingImage(img.path),
        });
      }
    }
  }

  // Flows: the file and its screenshots must be right, and the same steps must also be written.
  const flowErrors = flowStrings(locale).errors;
  const captures = new Set<string>();
  for (const source of listDiagramSourcesInDir(manualDir).filter(isFlowSource)) flowCaptures(source).forEach((c) => captures.add(c));
  for (const figure of flowFigures(manualDir, ast)) {
    if (!fs.existsSync(figure.source)) continue;
    flowCaptures(figure.source).forEach((c) => captures.add(c));
    if (!isInside(configDir, figure.source)) {
      errors.push({ code: 'flow-invalid', ...loc(figure.line), message: flowErrors.outsidePackage(figure.path) });
      continue;
    }
    try {
      for (const screen of loadFlow(figure.source, locale).screens) {
        if (screen.markOutdated) {
          warnings.push({ code: 'flow-mark-outdated', ...loc(figure.line), message: lintStrings.messages.flowMarkOutdated(screen.captura) });
        }
      }
    } catch (err) {
      if (!(err instanceof FlowError)) throw err;
      errors.push({ code: 'flow-invalid', ...loc(figure.line), message: `${flowErrors.heading(figure.path)}\n${err.message}` });
      continue;
    }
    const steps = countFlowSteps(figure.source, locale) ?? 0;
    const at = ast.blocks.findIndex((b) => b.type === 'figure' && b.line === figure.line);
    const nearby = sectionBlocks(ast.blocks, at);
    // The visual guide lists every flow in one annex, so there the table may be anywhere.
    const listed = (docType === 'guia-visual' ? ast.blocks : nearby).some((b) => b.type === 'table' && b.flow === figure.source);
    const written =
      listed ||
      nearby.some((b) => b.type === 'table' && b.rows.length >= steps) ||
      nearby.filter((b) => b.type === 'list_item' && b.ordered).length >= steps;
    if (!written) {
      warnings.push({ code: 'flow-without-text', ...loc(figure.line), message: lintStrings.messages.flowWithoutText(figure.path) });
    }
  }
  for (const capture of captures) referencedPaths.add(normalizeFsPath(capture));

  for (const n of ast.notices ?? []) {
    warnings.push({ code: n.code, ...loc(n.line), message: n.message });
  }

  // 3. Tables without caption
  for (const block of ast.blocks) {
    if (block.type === 'table' && (!block.caption || !block.caption.trim())) {
      errors.push({
        code: 'table-missing-caption',
        ...loc(block.line),
        message: lintStrings.messages.tableMissingCaption(),
      });
    }
  }

  // 4. Procedures missing any of the 5 blocks (warning — never blocks build)
  const normalizedRoleNames = [
    ...new Set(
      (validConfig?.app.roles ?? [])
        .flatMap((r) => [normalizeText(r.name), normalizeText(r.id)])
        .filter((value) => value.length > 0),
    ),
  ];
  const procedures = extractProcedureSections(ast, locale, normalizedRoleNames);
  // "Who" only tells roles apart: with one role, or in an internal delivery where everybody does the same, it is noise.
  const whoOptional = validConfig?.internal === true || (validConfig !== undefined && validConfig.app.roles.length === 1);
  for (const proc of procedures) {
    const missingLabels: string[] = [];
    for (const key of REQUIRED_PROCEDURE_KEYS) {
      if (key === 'who' && (proc.insideRoleHeading || whoOptional)) {
        continue;
      }
      const short = proc.stepCount > 0 && proc.stepCount <= SHORT_PROCEDURE_STEPS;
      if ((proc.lookup || short) && key !== 'who' && key !== 'steps' && key !== 'result') {
        continue;
      }
      if (proc.lookup && key === 'who') {
        continue;
      }
      if (!proc.foundBlocks.has(key)) {
        missingLabels.push(lintStrings.procedureBlocks[key].label);
      }
    }
    if (missingLabels.length > 0) {
      warnings.push({
        code: 'procedure-missing-block',
        ...loc(proc.line),
        message: lintStrings.messages.procedureMissingBlocks(proc.heading, missingLabels),
      });
    }
  }

  // 5. Orphan images in assets/
  const assetsDir = path.join(manualDir, 'assets');
  const assetFiles = listFilesRecursive(assetsDir);
  const usedElsewhere = assetFiles.length > 0 ? imagesUsedBySiblings(manualDir) : new Set<string>();
  for (const relAsset of assetFiles) {
    // Sidecars written by recapture, not images.
    if (relAsset.endsWith('.mark.json')) continue;
    const absAsset = path.resolve(assetsDir, relAsset);
    if (!referencedPaths.has(normalizeFsPath(absAsset)) && !usedElsewhere.has(normalizeImagePath(absAsset))) {
      warnings.push({
        code: 'orphan-image',
        file: `${docRelDir}/assets/${relAsset}`,
        message: lintStrings.messages.orphanImage(relAsset),
      });
    }
  }

  // 6. Referenced images without capture recipe or static.txt entry (only if captures/ exists).
  // A screenshot of another document is checked against the recipes of that document, its owner.
  const ownAssets = path.join(manualDir, 'assets');
  // Screenshots drawn inside this document's flows need a recipe like any other figure.
  const shown = [
    ...figureBlocks,
    ...flowFigures(manualDir, ast).map((figure) => ({
      line: figure.line,
      images: flowCaptures(figure.source)
        .filter((c) => isInside(ownAssets, c))
        .map((c) => ({ path: path.relative(manualDir, c).replace(/\\/g, '/') })),
    })),
  ];
  const recipesByDir = new Map<string, { shots: Set<string>; allowed: Set<string> } | null>();
  const recipesOf = async (dir: string) => {
    if (!recipesByDir.has(dir)) {
      const capturesDir = path.join(dir, 'captures');
      let found: { shots: Set<string>; allowed: Set<string> } | null = null;
      if (fs.existsSync(capturesDir) && fs.statSync(capturesDir).isDirectory()) {
        try {
          const shots = await listRecipeShots(dir, locale);
          found = { shots: new Set(shots.map((s) => s.toLowerCase())), allowed: readStaticAllowlist(capturesDir) };
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          if (dir === manualDir) {
            warnings.push({
              code: 'invalid-capture-recipe',
              file: `${docRelDir}/captures`,
              message: lintStrings.messages.invalidCaptureRecipe(msg),
            });
          }
        }
      }
      recipesByDir.set(dir, found);
    }
    return recipesByDir.get(dir)!;
  };
  await recipesOf(manualDir);
  for (const fig of shown) {
    for (const img of fig.images) {
      const normalizedPath = img.path.replace(/\\/g, '/').toLowerCase();
      // Diagram sources (.mmd/.drawio/.flujo.yaml) are rendered from text, not captured: they have no recipe.
      if (isDiagramSource(normalizedPath)) continue;
      const abs = resolveFigureImagePath(manualDir, img.path);
      const owner = isInside(manualDir, abs) || !fs.existsSync(abs) ? manualDir : (assetOwnerDir(abs) ?? manualDir);
      const recipes = await recipesOf(owner);
      if (!recipes) continue;
      const base = path.posix.basename(normalizedPath);
      const stem = path.posix.basename(normalizedPath, path.posix.extname(normalizedPath));
      const hasRecipe = recipes.shots.has(stem) || recipes.shots.has(base);
      const ownerRelative = path.relative(owner, abs).replace(/\\/g, '/').toLowerCase();
      const isStatic = recipes.allowed.has(base) || recipes.allowed.has(normalizedPath) || recipes.allowed.has(ownerRelative);
      if (!hasRecipe && !isStatic) {
        warnings.push({
          code: 'image-missing-recipe',
          ...loc(fig.line),
          message: lintStrings.messages.imageMissingRecipe(img.path),
        });
      }
    }
  }

  // 7. Heading numbering & index of numbered headings
  const HEADING_NUM_RE = /^(\d+(?:\.\d+)*)\.?\s+(.*)$/;
  const headingTargets = new Map<string, string>();
  const seenHeadingNums = new Map<string, number>();
  const lastChildByParent = new Map<string, number>();
  let currentL2: string | undefined;
  let currentL3: string | undefined;

  for (const block of ast.blocks) {
    if (block.type !== 'heading') {
      continue;
    }

    const match = HEADING_NUM_RE.exec(block.text.trim());
    if (!match) {
      if (block.level === 2) {
        currentL2 = undefined;
        currentL3 = undefined;
      } else if (block.level === 3) {
        currentL3 = undefined;
      }
      continue;
    }

    const numStr = match[1];
    const parts = numStr.split('.').map((p) => Number.parseInt(p, 10));

    if (!headingTargets.has(numStr)) {
      headingTargets.set(numStr, block.text.trim());
    }

    // Check duplicate
    const firstLine = seenHeadingNums.get(numStr);
    if (firstLine !== undefined) {
      const firstLoc = options.sourceMap ? loc(firstLine) : undefined;
      const firstRef =
        firstLoc && firstLoc.line !== undefined ? `${firstLoc.file}:${firstLoc.line}` : firstLine;
      warnings.push({
        code: 'heading-numbering',
        ...loc(block.line),
        message: lintStrings.messages.headingNumberingDuplicate(numStr, firstRef),
      });
      continue;
    }
    seenHeadingNums.set(numStr, block.line);

    // Check parent mismatch
    let parentMismatch = false;
    if (block.level === 3 && currentL2 !== undefined && parts.length >= 2 && String(parts[0]) !== currentL2) {
      warnings.push({
        code: 'heading-numbering',
        ...loc(block.line),
        message: lintStrings.messages.headingNumberingParentMismatch(numStr, currentL2),
      });
      parentMismatch = true;
    } else if (block.level === 4) {
      if (currentL3 !== undefined && parts.length >= 3 && `${parts[0]}.${parts[1]}` !== currentL3) {
        warnings.push({
          code: 'heading-numbering',
          ...loc(block.line),
          message: lintStrings.messages.headingNumberingParentMismatch(numStr, currentL3),
        });
        parentMismatch = true;
      } else if (currentL3 === undefined && currentL2 !== undefined && parts.length >= 2 && String(parts[0]) !== currentL2) {
        warnings.push({
          code: 'heading-numbering',
          ...loc(block.line),
          message: lintStrings.messages.headingNumberingParentMismatch(numStr, currentL2),
        });
        parentMismatch = true;
      }
    }

    // Check consecutive numbering within parent
    if (!parentMismatch) {
      const parentKey = parts.length === 1 ? '' : parts.slice(0, -1).join('.');
      const lastSeg = parts[parts.length - 1];
      const prevSeg = lastChildByParent.get(parentKey) ?? 0;
      const expectedSeg = prevSeg + 1;
      if (lastSeg !== expectedSeg) {
        const expectedNum = parentKey ? `${parentKey}.${expectedSeg}` : String(expectedSeg);
        warnings.push({
          code: 'heading-numbering',
          ...loc(block.line),
          message: lintStrings.messages.headingNumberingSkipped(numStr, expectedNum),
        });
      }
      lastChildByParent.set(parentKey, lastSeg);
    }

    if (block.level === 2) {
      currentL2 = numStr;
      currentL3 = undefined;
    } else if (block.level === 3) {
      currentL3 = numStr;
    }
  }

  // Captioned tables (1-based) and figures (1-based) for numeric reference resolution
  const captionedTables = ast.blocks.filter(
    (b): b is Extract<BlockNode, { type: 'table' }> =>
      b.type === 'table' && Boolean(b.caption && b.caption.trim()),
  );

  // 8 & 9. Unresolved markers & broken numeric references
  const lines = markdownText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const crossRefRe = new RegExp(
    `\\b(${lintStrings.crossRefKeywords.join('|')})\\s+(\\d+(?:\\.\\d+)*)\\b`,
    'gi',
  );
  const references: ResolvedReference[] = [];

  const commentState = { inComment: false };
  const markerCommentState = { inComment: false };
  const anchors = new Set(ast.blocks.flatMap((b) => (b.type === 'heading' && b.anchor ? [b.anchor] : [])));
  let codeFenceChar: string | null = null;
  let codeFenceLen = 0;

  for (let i = 0; i < lines.length; i++) {
    const lineNum = i + 1;
    const raw = lines[i];
    const trimmed = raw.trim();

    // Pending markers: code blocks count (they are printed), HTML comments do not.
    for (const marker of findMarkers(codeFenceChar ? raw : stripHtmlComments(raw, markerCommentState))) {
      const m = lintStrings.messages;
      warnings.push({
        code: MARKER_CODES[marker.kind],
        ...loc(lineNum),
        message:
          marker.kind === 'question'
            ? m.openQuestion(marker.text)
            : marker.kind === 'verify'
              ? m.pendingVerification(marker.text)
              : m.unresolvedMarker(marker.raw),
      });
    }

    // Track fenced code blocks (skipped for template placeholders & cross-refs)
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
      continue;
    }
    if (codeFenceChar) {
      continue;
    }

    // Strip HTML comments (handles single-line and multi-line comments)
    const withoutComments = stripHtmlComments(raw, commentState);
    if (!withoutComments.trim()) {
      continue;
    }

    for (const [, anchor] of withoutComments.replace(/`[^`]*`/g, '').matchAll(/\]\(#([^)\s]+)\)/g)) {
      if (anchors.has(anchor)) continue;
      warnings.push({
        code: 'broken-anchor',
        ...loc(lineNum),
        message: lintStrings.messages.brokenAnchor(anchor),
      });
    }

    // Variables inside inline code spans are kept literally by design — warn unless escaped (\{{)
    for (const varPath of findVariablesInInlineCodeOnLine(withoutComments)) {
      warnings.push({
        code: 'variable-in-code',
        ...loc(lineNum),
        message: lintStrings.messages.variableInCode(varPath),
      });
    }

    // Template placeholders check (outside code blocks/spans and HTML comments)
    for (const placeholder of findTemplatePlaceholdersOnLine(withoutComments)) {
      warnings.push({
        code: 'template-placeholder',
        ...loc(lineNum),
        message: lintStrings.messages.templatePlaceholder(placeholder),
      });
    }

    // Skip headings (and their numbering) for cross-reference check
    if (/^#{1,6}\s/.test(trimmed)) {
      continue;
    }

    crossRefRe.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = crossRefRe.exec(withoutComments)) !== null) {
      const fullRef = m[0];
      if (refNamesOtherDocument(withoutComments, m.index, fullRef.length)) continue;
      const kwNorm = normalizeText(m[1]);
      const numStr = m[2];

      let kind: ResolvedReference['kind'];
      if (kwNorm === 'tabla' || kwNorm === 'table') {
        kind = 'table';
      } else if (kwNorm === 'figura' || kwNorm === 'figure') {
        kind = 'figure';
      } else if (kwNorm === 'capitulo' || kwNorm === 'chapter') {
        kind = 'chapter';
      } else {
        kind = 'section';
      }

      let target: string | undefined;
      if (kind === 'table') {
        const idx = /^\d+$/.test(numStr) ? Number.parseInt(numStr, 10) : -1;
        if (idx >= 1 && idx <= captionedTables.length) {
          target = captionedTables[idx - 1].caption;
        } else {
          warnings.push({
            code: 'broken-reference',
            ...loc(lineNum),
            message: lintStrings.messages.brokenReferenceTable(fullRef, captionedTables.length),
          });
        }
      } else if (kind === 'figure') {
        const idx = /^\d+$/.test(numStr) ? Number.parseInt(numStr, 10) : -1;
        if (idx >= 1 && idx <= figureBlocks.length) {
          target = figureBlocks[idx - 1].caption || figureBlocks[idx - 1].path;
        } else {
          warnings.push({
            code: 'broken-reference',
            ...loc(lineNum),
            message: lintStrings.messages.brokenReferenceFigure(fullRef, figureBlocks.length),
          });
        }
      } else {
        const resolvedHeading = headingTargets.get(numStr);
        if (resolvedHeading) {
          target = resolvedHeading;
        } else {
          warnings.push({
            code: 'broken-reference',
            ...loc(lineNum),
            message: lintStrings.messages.brokenReferenceSection(fullRef),
          });
        }
      }

      const refLoc = loc(lineNum);
      references.push({
        file: refLoc.file,
        line: refLoc.line ?? lineNum,
        raw: fullRef,
        kind,
        number: numStr,
        target,
      });
    }
  }

  // 10. Missing mandatory chapters (specific to manual-usuario)
  if (docType === 'manual-usuario') {
    const chapterAnalysis = analyzeMandatoryChapters(ast, validConfig);
    for (const missing of chapterAnalysis.missing) {
      warnings.push({
        code: 'missing-mandatory-chapter',
        file: defaultFile,
        message: lintStrings.messages.missingMandatoryChapter(missing.label),
      });
    }
  }

  return { errors, warnings, references };
}

const GROUPED_WARNING_CODES = new Set<string>(['template-placeholder', ...Object.values(MARKER_CODES)]);

/** Grouping key: unresolved markers are summed per document (all its files), template placeholders per file. */
function groupKeyOf(issue: { code: string; file?: string }): string {
  const file = issue.file ?? '';
  if (isMarkerCode(issue.code)) {
    const m = /^(documents\/[^/]+)\//.exec(file.replace(/\\/g, '/'));
    if (m) return `${m[1]}\0${issue.code}`;
  }
  return `${file}\0${issue.code}`;
}

function extractQuotedToken(message: string): string {
  const match = /: "(.+)"\. (?:Reemplácelo|Replace|Complételo|Resolve)/.exec(message);
  return match ? match[1] : message;
}

export function groupNoisyWarnings<
  T extends {
    code: string;
    file?: string;
    line?: number;
    message: string;
    level?: 'error' | 'warning';
  },
>(issues: T[], locale: Locale): T[] {
  const lintMessages = getStrings(locale).lint.messages;
  const groups = new Map<string, T[]>();

  for (const issue of issues) {
    if (issue.level === 'error' || !GROUPED_WARNING_CODES.has(issue.code) || !issue.file) {
      continue;
    }
    const key = groupKeyOf(issue);
    const list = groups.get(key);
    if (list) {
      list.push(issue);
    } else {
      groups.set(key, [issue]);
    }
  }

  const emitted = new Set<string>();
  const out: T[] = [];

  for (const issue of issues) {
    if (issue.level === 'error' || !GROUPED_WARNING_CODES.has(issue.code) || !issue.file) {
      out.push(issue);
      continue;
    }
    const key = groupKeyOf(issue);
    const list = groups.get(key)!;
    if (list.length <= 1) {
      out.push(issue);
      continue;
    }
    if (emitted.has(key)) {
      continue;
    }
    emitted.add(key);

    const isMarker = isMarkerCode(issue.code);
    const base = isMarker ? 5 : 3;
    const files = [...new Set(list.map((l) => l.file!))];
    const first3 = list
      // Hiding a single one saves nothing: show them all.
      .slice(0, list.length === base + 1 ? list.length : base)
      .map((item) => {
        const example = lintMessages.lineExample(item.line, extractQuotedToken(item.message));
        // A document group spans several files: say which one each marker is in.
        return files.length > 1 ? `${item.file}: ${example}` : example;
      });
    const body =
      issue.code === 'template-placeholder'
        ? lintMessages.groupedTemplatePlaceholders(list.length, first3)
        : issue.code === MARKER_CODES.question
          ? lintMessages.groupedOpenQuestions(list.length, first3)
          : issue.code === MARKER_CODES.verify
            ? lintMessages.groupedPendingVerifications(list.length, first3)
            : lintMessages.groupedUnresolvedMarkers(list.length, first3);
    const prefixMatch = /^(\[[^\]]+\]\s+)/.exec(issue.message);
    const grouped = { ...issue, message: prefixMatch ? `${prefixMatch[1]}${body}` : body };
    delete grouped.line;
    // A group over several files is not listed under the first one alone.
    if (files.length > 1) grouped.file = [files[0], ...files.slice(1).map((f) => f.slice(f.lastIndexOf('/') + 1))].join(', ');
    out.push(grouped);
  }

  return out;
}

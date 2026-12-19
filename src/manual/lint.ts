import fs from 'node:fs';
import path from 'node:path';
import { ConfigError, handoverConfigSchema, loadConfig, type HandoverConfig, type Locale } from '../config.js';
import { getStrings, type MandatoryChapterDef, type ProcedureBlockKey } from '../i18n.js';
import { listRecipeShots } from '../recapture/run.js';
import type { BlockNode, ParsedManual } from './parse.js';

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
}

function extractProcedureSections(ast: ParsedManual, locale: Locale): ProcedureSection[] {
  const procedures: ProcedureSection[] = [];
  const blocks = ast.blocks;

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    if (block.type !== 'heading' || (block.level !== 3 && block.level !== 4)) {
      continue;
    }

    const found = new Set<ProcedureBlockKey>();
    for (let j = i + 1; j < blocks.length; j++) {
      const inner = blocks[j];
      if (inner.type === 'heading') {
        break;
      }
      const key = detectProcedureBlockKey(inner, locale);
      if (key) {
        found.add(key);
      }
    }

    if (found.has('steps')) {
      procedures.push({
        heading: block.text,
        line: block.line,
        foundBlocks: found,
      });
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

function readStaticAllowlist(capturesDir: string): Set<string> {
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

const UNRESOLVED_MARKER_PATTERNS: RegExp[] = [
  /\[por confirmar\]/gi,
  /\bpor confirmar\b/gi,
  /\[pending\]/gi,
  /\bTBD\b/gi,
  /\bTODO\b/g,
  /\[todo\]/gi,
  /\btodo:/gi,
];

function findUnresolvedMarkersOnLine(line: string): string[] {
  const matches: string[] = [];
  const coveredRanges: Array<[number, number]> = [];

  for (const re of UNRESOLVED_MARKER_PATTERNS) {
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(line)) !== null) {
      const start = m.index;
      const end = start + m[0].length;
      const overlaps = coveredRanges.some(([s, e]) => start < e && end > s);
      if (!overlaps) {
        coveredRanges.push([start, end]);
        matches.push(m[0]);
      }
    }
  }

  return matches;
}

export async function lintManual(options: LintManualOptions): Promise<LintResult> {
  const { dir, ast, markdownText } = options;
  const configDir = path.resolve(dir);
  const manualDir = path.join(configDir, 'manual-usuario');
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
        file: CONFIG_REL_FILE,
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
        file: CONFIG_REL_FILE,
        message: getStrings(locale).lint.messages.invalidConfig(msg),
      });
    }
  }

  const lintStrings = getStrings(locale).lint;

  // Include parser warnings
  for (const problem of ast.problems) {
    warnings.push({
      code: 'parse-warning',
      file: MANUAL_REL_FILE,
      line: problem.line,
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
        file: CONFIG_REL_FILE,
        message: lintStrings.messages.missingLogo(validConfig.brand.logo),
      });
    }
  }

  const figureBlocks = ast.blocks.filter(
    (b): b is Extract<BlockNode, { type: 'figure' }> => b.type === 'figure',
  );

  for (const fig of figureBlocks) {
    const resolved = path.resolve(manualDir, fig.path);
    referencedPaths.add(normalizeFsPath(resolved));
    if (!fs.existsSync(resolved)) {
      errors.push({
        code: 'missing-image',
        file: MANUAL_REL_FILE,
        line: fig.line,
        message: lintStrings.messages.missingImage(fig.path),
      });
    }
  }

  // 3. Tables without caption
  for (const block of ast.blocks) {
    if (block.type === 'table' && (!block.caption || !block.caption.trim())) {
      errors.push({
        code: 'table-missing-caption',
        file: MANUAL_REL_FILE,
        line: block.line,
        message: lintStrings.messages.tableMissingCaption(),
      });
    }
  }

  // 4. Procedures missing any of the 5 blocks (warning — never blocks build)
  const procedures = extractProcedureSections(ast, locale);
  for (const proc of procedures) {
    const missingLabels: string[] = [];
    for (const key of REQUIRED_PROCEDURE_KEYS) {
      if (!proc.foundBlocks.has(key)) {
        missingLabels.push(lintStrings.procedureBlocks[key].label);
      }
    }
    if (missingLabels.length > 0) {
      warnings.push({
        code: 'procedure-missing-block',
        file: MANUAL_REL_FILE,
        line: proc.line,
        message: lintStrings.messages.procedureMissingBlocks(proc.heading, missingLabels),
      });
    }
  }

  // 5. Orphan images in assets/
  const assetsDir = path.join(manualDir, 'assets');
  const assetFiles = listFilesRecursive(assetsDir);
  for (const relAsset of assetFiles) {
    const absAsset = path.resolve(assetsDir, relAsset);
    if (!referencedPaths.has(normalizeFsPath(absAsset))) {
      warnings.push({
        code: 'orphan-image',
        file: `manual-usuario/assets/${relAsset}`,
        message: lintStrings.messages.orphanImage(relAsset),
      });
    }
  }

  // 6. Referenced images without capture recipe or static.txt entry (only if captures/ exists)
  const capturesDir = path.join(manualDir, 'captures');
  if (fs.existsSync(capturesDir) && fs.statSync(capturesDir).isDirectory()) {
    let recipeShotNames: Set<string> | null = null;
    try {
      const shots = await listRecipeShots(manualDir);
      recipeShotNames = new Set(shots.map((s) => s.toLowerCase()));
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      warnings.push({
        code: 'invalid-capture-recipe',
        file: 'manual-usuario/captures',
        message: lintStrings.messages.invalidCaptureRecipe(msg),
      });
    }

    if (recipeShotNames !== null) {
      const staticAllowlist = readStaticAllowlist(capturesDir);
      for (const fig of figureBlocks) {
        const normalizedPath = fig.path.replace(/\\/g, '/').toLowerCase();
        const base = path.posix.basename(normalizedPath);
        const stem = path.posix.basename(normalizedPath, path.posix.extname(normalizedPath));
        const hasRecipe = recipeShotNames.has(stem) || recipeShotNames.has(base);
        const isStatic = staticAllowlist.has(base) || staticAllowlist.has(normalizedPath);
        if (!hasRecipe && !isStatic) {
          warnings.push({
            code: 'image-missing-recipe',
            file: MANUAL_REL_FILE,
            line: fig.line,
            message: lintStrings.messages.imageMissingRecipe(fig.path),
          });
        }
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
      warnings.push({
        code: 'heading-numbering',
        file: MANUAL_REL_FILE,
        line: block.line,
        message: lintStrings.messages.headingNumberingDuplicate(numStr, firstLine),
      });
      continue;
    }
    seenHeadingNums.set(numStr, block.line);

    // Check parent mismatch
    let parentMismatch = false;
    if (block.level === 3 && currentL2 !== undefined && parts.length >= 2 && String(parts[0]) !== currentL2) {
      warnings.push({
        code: 'heading-numbering',
        file: MANUAL_REL_FILE,
        line: block.line,
        message: lintStrings.messages.headingNumberingParentMismatch(numStr, currentL2),
      });
      parentMismatch = true;
    } else if (block.level === 4) {
      if (currentL3 !== undefined && parts.length >= 3 && `${parts[0]}.${parts[1]}` !== currentL3) {
        warnings.push({
          code: 'heading-numbering',
          file: MANUAL_REL_FILE,
          line: block.line,
          message: lintStrings.messages.headingNumberingParentMismatch(numStr, currentL3),
        });
        parentMismatch = true;
      } else if (currentL3 === undefined && currentL2 !== undefined && parts.length >= 2 && String(parts[0]) !== currentL2) {
        warnings.push({
          code: 'heading-numbering',
          file: MANUAL_REL_FILE,
          line: block.line,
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
          file: MANUAL_REL_FILE,
          line: block.line,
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

  let inHtmlComment = false;
  for (let i = 0; i < lines.length; i++) {
    const lineNum = i + 1;
    const raw = lines[i];
    const trimmed = raw.trim();

    // Unresolved markers check (scan raw line)
    for (const marker of findUnresolvedMarkersOnLine(raw)) {
      warnings.push({
        code: 'unresolved-marker',
        file: MANUAL_REL_FILE,
        line: lineNum,
        message: lintStrings.messages.unresolvedMarker(marker),
      });
    }

    // Track HTML comments for cross-reference check
    if (inHtmlComment) {
      if (trimmed.includes('-->')) {
        inHtmlComment = false;
      }
      continue;
    }
    if (trimmed.startsWith('<!--')) {
      if (!trimmed.includes('-->')) {
        inHtmlComment = true;
      }
      continue;
    }

    // Skip headings (and their numbering) for cross-reference check
    if (/^#{1,6}\s/.test(trimmed)) {
      continue;
    }

    crossRefRe.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = crossRefRe.exec(raw)) !== null) {
      const fullRef = m[0];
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
            file: MANUAL_REL_FILE,
            line: lineNum,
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
            file: MANUAL_REL_FILE,
            line: lineNum,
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
            file: MANUAL_REL_FILE,
            line: lineNum,
            message: lintStrings.messages.brokenReferenceSection(fullRef),
          });
        }
      }

      references.push({
        file: MANUAL_REL_FILE,
        line: lineNum,
        raw: fullRef,
        kind,
        number: numStr,
        target,
      });
    }
  }

  // 10. Missing mandatory chapters
  const chapterAnalysis = analyzeMandatoryChapters(ast, validConfig);
  for (const missing of chapterAnalysis.missing) {
    warnings.push({
      code: 'missing-mandatory-chapter',
      file: MANUAL_REL_FILE,
      message: lintStrings.messages.missingMandatoryChapter(missing.label),
    });
  }

  return { errors, warnings, references };
}

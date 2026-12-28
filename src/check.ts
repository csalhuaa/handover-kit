import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import YAML, { isMap, isNode, isSeq, LineCounter } from 'yaml';
import type { Locale } from './config.js';
import { coverGaps, originOfWarning } from './delivery-gaps.js';
import {
  DATA_DIRNAME,
  DEPENDENCIES_FILENAME,
  DEPENDENCIES_NOTES_FILENAME,
  DEPENDENCIES_NOTES_REL_PATH,
  DEPENDENCIES_REL_PATH,
  dependenciesDataSchema,
  dependenciesNotesSchema,
  type DependencyEntry,
  isAttentionLicense,
  isSkippedOptional,
  lookupPackagePurpose,
  applyLicenseOverrides,
  mostlyUnlicensed,
  NOTES_DIRNAME,
  type DependenciesData,
  type DependenciesNotes,
} from './dependencies.js';
import { groupUnresolvedLicenses } from './vendors.js';
import {
  columnDescription,
  displayTableName,
  hasMultipleSchemas,
  loadSchemaData,
  loadSchemaNotes,
  qualifiedTableName,
  resolveSchemaTable,
  SCHEMA_NOTES_REL_PATH,
  SCHEMA_REL_PATH,
  schemaNotesSchema,
  type SchemaData,
  type SchemaNotes,
} from './schema.js';
import {
  API_NOTES_REL_PATH,
  API_REL_PATH,
  apiNotesSchema,
  loadApiData,
  loadApiNotes,
  operationKey,
  operationSummary,
  type ApiData,
  type ApiNotes,
} from './api.js';
import { ACCEPTANCE_FILENAME, acceptancePath, buildAcceptanceView, loadAcceptance, type CaseDef } from './acceptance.js';
import { buildTraceability } from './traceability.js';
import { loadDocumentSource, prepareDocument, undecidedDeliveryData, type DocumentSource } from './document.js';
import { partOfBlock, partStatus, type PlanPart, type PlanSource } from './plan.js';
import { looksLikeTemplate } from './scaffold.js';
import { readDecisions } from './review.js';
import { checkFacts } from './facts-check.js';
import { FACTS_BLOCK_NAMES } from './facts-blocks.js';
import { FACTS_REL_PATH } from './facts-types.js';
import {
  createFindingSchema,
  FINDINGS_FILENAME,
  FindingsError,
  loadFindings,
  type Finding,
} from './findings.js';
import { getStrings } from './i18n.js';
import {
  DEFAULT_ATTENTION_LICENSES,
  getDocumentOutputFilename,
  type LoadedPackage,
  type ResolvedDocument,
} from './manifest.js';
import { documentKind, isUserManual } from './manifest.js';
import {
  findTemplatePlaceholdersOnLine,
  findUnresolvedMarkersOnLine,
  isMarkerCode,
  MARKER_CODES,
  lintManual,
} from './manual/lint.js';
import { parseManual } from './manual/parse.js';
import {
  collectReferencedDiagrams,
  diagramMetaPath,
  diagramState,
  variantOf,
  generatedDiagramState,
  isDiagramSource,
} from './diagrams/index.js';
import { flowFigures, flowInputs } from './diagrams/flow/document.js';
import { readStaticAllowlist } from './manual/lint.js';
import { listRecipeShots } from './recapture/run.js';
import { resolveFigureImagePath, resolveFigureSourcePath, type ParsedManual } from './manual/parse.js';
import { sameCodeTree } from './git.js';
import { loadReviewFile, REVIEW_FILENAME } from './review.js';
import {
  RESULTS_DIRNAME,
  storedTestResultSchema,
  type StoredTestResult,
} from './results.js';

const execFileAsync = promisify(execFile);
const GIT_TIMEOUT_MS = 10_000;
const FINDING_REF_RE = /\bH-\d{3,}\b/g;

export type CheckIssueLevel = 'error' | 'warning';

export interface CheckIssue {
  code: string;
  level: CheckIssueLevel;
  area: string;
  file?: string;
  line?: number;
  message: string;
  /** Exact command that fixes the issue, when it is obvious. */
  fix?: string;
  /** blocker-finding-open: the finding behind the issue. */
  finding?: { id: string; title: string };
  /** manifest-placeholder: path of the field in handover.yaml ("delivery.client.organization"). */
  field?: string;
  /** manifest-placeholder: the unfilled text, and the documents that print it. */
  placeholder?: string;
  citedIn?: string[];
  /** manifest-placeholder and delivery-undecided: where each document prints it (no file: its cover). */
  places?: DataPlace[];
  /** doc-stale: only delivery data changed since the build. */
  reason?: 'delivery';
}

export interface DataPlace {
  document: string;
  file?: string;
  line?: number;
}

function fixHintFor(issue: CheckIssue, locale: Locale): string | undefined {
  const { code, area, file } = issue;
  const hints = getStrings(locale).check.fixHints;
  const dataArea = area === 'dependencies' || area === 'schema' || area === 'api' || area === 'facts';
  if (dataArea && code === 'data-dirty') return hints.commitOutside;
  if (code === 'schema-missing') return hints.schemaMissing;
  if (code === 'facts-missing') return 'handover extract facts';
  if (dataArea && (code === 'data-commit-mismatch' || code === 'api-missing')) {
    return 'handover sync';
  }
  if (dataArea && code === 'data-invalid' && file?.startsWith(`${DATA_DIRNAME}/`)) {
    return 'handover sync --force';
  }
  if (code === 'doc-not-built' || code === 'doc-stale' || code === 'pdf-stale') return 'handover build --all';
  if (code === 'diagram-stale') return getStrings(locale).diagrams.checkFix;
  if (area === 'results' && (code === 'result-commit-mismatch' || code === 'result-dirty')) {
    const name = file?.match(/([^/\\]+)\.json$/)?.[1];
    return code === 'result-dirty' ? hints.resultCommitOutside(name) : hints.resultsImport(name);
  }
  return undefined;
}

export interface CheckResult {
  issues: CheckIssue[];
  errors: number;
  warnings: number;
}

export interface CheckPackageOptions {
  pkg: LoadedPackage;
  final?: boolean;
  pkgData?: {
    findings: Finding[];
    results: StoredTestResult[];
    dependencies?: DependenciesData | null;
    dependencyNotes?: DependenciesNotes;
  };
}

type GitRunResult =
  | { ok: true; stdout: string }
  | { ok: false; code?: number | string; stderr: string };

function isSafeGitRef(ref: string): boolean {
  const trimmed = ref.trim();
  return trimmed.length > 0 && !trimmed.startsWith('-') && !/\s/.test(trimmed);
}

async function runGit(repoDir: string, args: string[]): Promise<GitRunResult> {
  try {
    const { stdout } = await execFileAsync('git', args, {
      cwd: repoDir,
      encoding: 'utf8',
      timeout: GIT_TIMEOUT_MS,
      windowsHide: true,
    });
    return { ok: true, stdout: stdout.trim() };
  } catch (err) {
    const e = err as { code?: number | string; stderr?: string; message?: string };
    return {
      ok: false,
      code: e.code,
      stderr: (e.stderr ?? e.message ?? String(err)).trim(),
    };
  }
}

async function resolveCommitSha(repoDir: string, ref: string): Promise<string | null> {
  if (!isSafeGitRef(ref)) {
    return null;
  }
  const res = await runGit(repoDir, ['rev-parse', '--verify', `${ref}^{commit}`]);
  if (!res.ok || !res.stdout) {
    return null;
  }
  return res.stdout.toLowerCase();
}

function getLineForPath(
  doc: YAML.Document,
  lineCounter: LineCounter,
  yamlPath: Array<string | number>,
): number | undefined {
  for (let len = yamlPath.length; len >= 0; len--) {
    const subPath = yamlPath.slice(0, len);
    const node = subPath.length === 0 ? doc.contents : doc.getIn(subPath, true);
    if (isNode(node) && node.range) {
      return lineCounter.linePos(node.range[0]).line;
    }
  }
  return undefined;
}

function parseYamlWithLines(filePath: string): { doc: YAML.Document; lineCounter: LineCounter } | null {
  try {
    const content = fs.readFileSync(filePath, 'utf8');
    const lineCounter = new LineCounter();
    const doc = YAML.parseDocument(content, { lineCounter });
    return { doc, lineCounter };
  } catch {
    return null;
  }
}

function inspectFindings(
  pkgDir: string,
  locale: Locale,
): {
  findings: Finding[];
  loadFailed: boolean;
  lineNumbers: Map<string, number>;
  issues: CheckIssue[];
} {
  const findingsPath = path.join(pkgDir, FINDINGS_FILENAME);
  if (!fs.existsSync(findingsPath)) {
    return { findings: [], loadFailed: false, lineNumbers: new Map(), issues: [] };
  }

  const parsedYaml = parseYamlWithLines(findingsPath);
  const lineNumbers = new Map<string, number>();
  if (parsedYaml && isSeq(parsedYaml.doc.contents)) {
    parsedYaml.doc.contents.items.forEach((item, idx) => {
      if (isMap(item)) {
        const id = item.get('id');
        if (typeof id === 'string') {
          const line = getLineForPath(parsedYaml.doc, parsedYaml.lineCounter, [idx, 'id']);
          if (line !== undefined) {
            lineNumbers.set(id, line);
          }
        }
      }
    });
  }

  try {
    const findings = loadFindings(findingsPath, locale);
    return { findings, loadFailed: false, lineNumbers, issues: [] };
  } catch (err) {
    const cStrings = getStrings(locale).check;
    const vStrings = getStrings(locale).findings.validation;
    const issues: CheckIssue[] = [];

    if (parsedYaml && parsedYaml.doc.errors.length === 0 && isSeq(parsedYaml.doc.contents)) {
      const rawItems = parsedYaml.doc.toJS();
      if (Array.isArray(rawItems)) {
        const findingSchema = createFindingSchema(locale);
        const validFindings: Finding[] = [];
        const seenIds = new Map<string, number | undefined>();

        rawItems.forEach((rawItem, idx) => {
          const obj =
            rawItem && typeof rawItem === 'object' && !Array.isArray(rawItem)
              ? (rawItem as Record<string, unknown>)
              : null;
          const id = obj && typeof obj.id === 'string' ? obj.id : `#${idx + 1}`;
          let reportedMissingFixCommit = false;

          if (obj && obj.status === 'fixed') {
            const fix = obj.fix;
            const hasCommit =
              fix !== null &&
              typeof fix === 'object' &&
              !Array.isArray(fix) &&
              typeof (fix as Record<string, unknown>).commit === 'string' &&
              ((fix as Record<string, unknown>).commit as string).trim().length > 0;
            if (!hasCommit) {
              reportedMissingFixCommit = true;
              const line = getLineForPath(parsedYaml.doc, parsedYaml.lineCounter, [idx, 'fix']);
              issues.push({
                code: 'finding-fix-commit-missing',
                level: 'error',
                area: 'findings',
                file: FINDINGS_FILENAME,
                ...(line !== undefined ? { line } : {}),
                message: cStrings.findingFixCommitMissing(id),
              });
            }
          }

          const parsed = findingSchema.safeParse(rawItem);
          if (parsed.success) {
            if (seenIds.has(parsed.data.id)) {
              const line = getLineForPath(parsedYaml.doc, parsedYaml.lineCounter, [idx, 'id']);
              issues.push({
                code: 'findings-invalid',
                level: 'error',
                area: 'findings',
                file: FINDINGS_FILENAME,
                ...(line !== undefined ? { line } : {}),
                message: vStrings.duplicateId(parsed.data.id, seenIds.get(parsed.data.id)),
              });
            } else {
              seenIds.set(
                parsed.data.id,
                getLineForPath(parsedYaml.doc, parsedYaml.lineCounter, [idx, 'id']),
              );
              validFindings.push(parsed.data);
            }
            return;
          }

          for (const issue of parsed.error.issues) {
            const fieldPath = issue.path.join('.');
            const isMissingFixCustom =
              reportedMissingFixCommit &&
              issue.code === 'custom' &&
              (fieldPath === 'fix' || fieldPath === 'fix.commit');
            if (isMissingFixCustom) {
              continue;
            }
            const line = getLineForPath(parsedYaml.doc, parsedYaml.lineCounter, [
              idx,
              ...(issue.path as Array<string | number>),
            ]);
            const fullField = fieldPath ? `${idx}.${fieldPath}` : `${idx}`;
            issues.push({
              code: 'findings-invalid',
              level: 'error',
              area: 'findings',
              file: FINDINGS_FILENAME,
              ...(line !== undefined ? { line } : {}),
              message: `${fullField}: ${issue.message}`,
            });
          }
        });

        return { findings: validFindings, loadFailed: false, lineNumbers, issues };
      }
    }

    const msg = err instanceof FindingsError ? err.message : String(err);
    issues.push({
      code: 'findings-invalid',
      level: 'error',
      area: 'findings',
      file: FINDINGS_FILENAME,
      message: msg,
    });

    return { findings: [], loadFailed: true, lineNumbers, issues };
  }
}

function inspectResults(
  pkgDir: string,
  locale: Locale,
  preloaded?: StoredTestResult[],
): { results: StoredTestResult[]; issues: CheckIssue[] } {
  if (preloaded) {
    return { results: preloaded, issues: [] };
  }

  const resultsDir = path.join(pkgDir, RESULTS_DIRNAME);
  if (!fs.existsSync(resultsDir) || !fs.statSync(resultsDir).isDirectory()) {
    return { results: [], issues: [] };
  }

  const cStrings = getStrings(locale).check;
  const files = fs
    .readdirSync(resultsDir, { withFileTypes: true })
    .filter((e) => e.isFile() && e.name.toLowerCase().endsWith('.json'))
    .map((e) => e.name)
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

  const results: StoredTestResult[] = [];
  const issues: CheckIssue[] = [];

  for (const name of files) {
    const filePath = path.join(resultsDir, name);
    const relFile = `${RESULTS_DIRNAME}/${name}`;
    let raw: unknown;
    try {
      raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    } catch (err) {
      issues.push({
        code: 'result-invalid',
        level: 'error',
        area: 'results',
        file: relFile,
        message: cStrings.resultInvalid(err instanceof Error ? err.message : String(err)),
      });
      continue;
    }

    const parsed = storedTestResultSchema.safeParse(raw);
    if (!parsed.success) {
      const details = parsed.error.issues
        .map((i) => `${i.path.join('.') || '<root>'}: ${i.message}`)
        .join('; ');
      issues.push({
        code: 'result-invalid',
        level: 'error',
        area: 'results',
        file: relFile,
        message: cStrings.resultInvalid(details),
      });
      continue;
    }

    results.push(parsed.data);
  }

  return { results, issues };
}

function inspectDependencies(
  pkgDir: string,
  locale: Locale,
  preloadedData?: DependenciesData | null,
  preloadedNotes?: DependenciesNotes,
): { data: DependenciesData | null; notes: DependenciesNotes; issues: CheckIssue[] } {
  const cStrings = getStrings(locale).check;
  const issues: CheckIssue[] = [];

  let data: DependenciesData | null = null;
  if (preloadedData !== undefined) {
    data = preloadedData;
  } else {
    const dataPath = path.join(pkgDir, DATA_DIRNAME, DEPENDENCIES_FILENAME);
    if (fs.existsSync(dataPath)) {
      let raw: unknown;
      try {
        raw = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
        const parsed = dependenciesDataSchema.safeParse(raw);
        if (!parsed.success) {
          const details = parsed.error.issues
            .map((i) => `${i.path.join('.') || '<root>'}: ${i.message}`)
            .join('; ');
          issues.push({
            code: 'data-invalid',
            level: 'error',
            area: 'dependencies',
            file: DEPENDENCIES_REL_PATH,
            message: cStrings.dataInvalid(DEPENDENCIES_REL_PATH, details, 'dependencies'),
          });
        } else {
          data = parsed.data;
        }
      } catch (err) {
        issues.push({
          code: 'data-invalid',
          level: 'error',
          area: 'dependencies',
          file: DEPENDENCIES_REL_PATH,
          message: cStrings.dataInvalid(
            DEPENDENCIES_REL_PATH,
            err instanceof Error ? err.message : String(err),
            'dependencies',
          ),
        });
      }
    }
  }

  let notes: DependenciesNotes = { purposes: {}, exceptions: {}, licenses: {} };
  if (preloadedNotes !== undefined) {
    notes = preloadedNotes;
  } else {
    const notesPath = path.join(pkgDir, NOTES_DIRNAME, DEPENDENCIES_NOTES_FILENAME);
    if (fs.existsSync(notesPath)) {
      try {
        const content = fs.readFileSync(notesPath, 'utf8');
        if (content.trim()) {
          const raw = YAML.parse(content);
          if (raw !== null && raw !== undefined) {
            const parsed = dependenciesNotesSchema.safeParse(raw);
            if (!parsed.success) {
              const details = parsed.error.issues
                .map((i) => `${i.path.join('.') || '<root>'}: ${i.message}`)
                .join('; ');
              issues.push({
                code: 'deps-notes-invalid',
                level: 'error',
                area: 'dependencies',
                file: DEPENDENCIES_NOTES_REL_PATH,
                message: cStrings.depsNotesInvalid(details),
              });
            } else {
              notes = parsed.data;
            }
          }
        }
      } catch (err) {
        issues.push({
          code: 'deps-notes-invalid',
          level: 'error',
          area: 'dependencies',
          file: DEPENDENCIES_NOTES_REL_PATH,
          message: cStrings.depsNotesInvalid(err instanceof Error ? err.message : String(err)),
        });
      }
    }
  }

  return { data, notes, issues };
}

function listFilesRecursiveAbs(rootDir: string): string[] {
  if (!fs.existsSync(rootDir) || !fs.statSync(rootDir).isDirectory()) {
    return [];
  }
  const out: string[] = [];
  for (const entry of fs.readdirSync(rootDir, { withFileTypes: true })) {
    const full = path.join(rootDir, entry.name);
    if (entry.isDirectory()) {
      out.push(...listFilesRecursiveAbs(full));
    } else if (entry.isFile()) {
      out.push(full);
    }
  }
  return out;
}

export const BUILD_META_DIRNAME = '.build';
export const INPUTS_MANIFEST_SUFFIX = '.inputs.json';

export function getBuildInputsManifestPath(outPath: string): string {
  return path.join(path.dirname(outPath), BUILD_META_DIRNAME, `${path.basename(outPath)}${INPUTS_MANIFEST_SUFFIX}`);
}

export interface BuildInputsManifest {
  inputs: Record<string, string>;
  /** Build of the kit that produced the output; another one may render it differently. */
  kit?: string;
  /** Hash of the delivery data the build printed. */
  delivery?: string;
}

function hashFileSha256(absPath: string): string {
  return createHash('sha256').update(fs.readFileSync(absPath)).digest('hex');
}

/** Shared files a document never prints: a change in them does not make its output stale. */
function unusedSharedInputs(source: DocumentSource | null): Set<string> {
  const unused = new Set<string>();
  if (!source) return unused;
  const text = source.markdown;
  const blocks = [...text.matchAll(/\[\[\s*([A-Za-z_]+)/g)].map((m) => m[1].toUpperCase());
  if (!blocks.some((b) => FACTS_BLOCK_NAMES.has(b))) unused.add(FACTS_REL_PATH);
  if (!blocks.some((b) => b === 'ACUERDOS_HALLAZGOS' || b === 'FINDING_AGREEMENTS')) unused.add(REVIEW_FILENAME);
  const printsFindings = blocks.some((b) => /^(HALLAZGOS|FINDINGS|TRAZABILIDAD|TRACEABILITY|ACUERDOS_HALLAZGOS|FINDING_AGREEMENTS)$/.test(b)) || /\{\{[^}]*findings|\bH-\d/i.test(text);
  if (!printsFindings) unused.add(FINDINGS_FILENAME);
  return unused;
}

/**
 * A screenshot copied from another document stays old after that one is recaptured: warns once per
 * document holding images, without a recipe of their own, that differ from a same-named screenshot elsewhere.
 */
async function inspectCopiedScreenshots(pkg: LoadedPackage): Promise<CheckIssue[]> {
  const all = [...pkg.documents, ...pkg.excluded];
  const docs = await Promise.all(
    all.map(async (doc) => {
      const capturesDir = path.join(doc.dir, 'captures');
      let shots = new Set<string>();
      try {
        shots = new Set((await listRecipeShots(doc.dir, pkg.config.locale)).map((s) => s.toLowerCase()));
      } catch {
        // An unreadable recipe is reported by lint.
      }
      const assets = listFilesRecursiveAbs(path.join(doc.dir, 'assets')).filter((f) => /\.(png|jpe?g|gif|webp)$/i.test(f));
      const hasRecipe = (file: string) => shots.has(path.parse(file).name.toLowerCase()) || shots.has(path.basename(file).toLowerCase());
      return { doc, assets, hasRecipe, allowed: readStaticAllowlist(capturesDir) };
    }),
  );
  const issues: CheckIssue[] = [];
  for (const mine of docs.filter((d) => pkg.documents.includes(d.doc))) {
    const copies: string[] = [];
    for (const file of mine.assets.filter((f) => !mine.hasRecipe(f))) {
      const name = path.basename(file).toLowerCase();
      const originals = docs
        .filter((d) => d !== mine)
        .flatMap((d) => d.assets.filter((f) => path.basename(f).toLowerCase() === name && (d.hasRecipe(f) || d.allowed.has(name))));
      if (!originals.length) continue;
      const bytes = fs.readFileSync(file);
      if (originals.some((f) => fs.readFileSync(f).equals(bytes))) continue;
      const from = (f: string) => path.relative(mine.doc.dir, f).replace(/\\/g, '/');
      copies.push(`${path.relative(mine.doc.dir, file).replace(/\\/g, '/')} -> ${from(originals[0])}`);
    }
    if (copies.length) {
      issues.push({
        code: 'copy-outdated',
        level: 'warning',
        area: mine.doc.type,
        file: `${mine.doc.relDir}/assets`,
        message: getStrings(pkg.config.locale).check.copyOutdated(mine.doc.type, copies.join(', ')),
      });
    }
  }
  return issues;
}

export function collectDocumentInputs(
  pkg: LoadedPackage,
  doc: ResolvedDocument,
  source: DocumentSource | null,
  parsed?: ParsedManual,
): Record<string, string> {
  const candidateSet = new Set<string>();
  const addFile = (absPath: string) => {
    const resolved = path.resolve(absPath);
    if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
      candidateSet.add(resolved);
    }
  };

  if (source) {
    for (const rel of source.files) {
      addFile(path.join(pkg.dir, rel));
    }
  }
  for (const absPath of listFilesRecursiveAbs(path.join(doc.dir, 'assets'))) {
    addFile(absPath);
  }
  if (parsed) {
    for (const block of parsed.blocks) {
      if (block.type === 'figure') {
        for (const img of block.images) {
          addFile(resolveFigureImagePath(doc.dir, img.path, variantOf(doc)));
          const figSource = resolveFigureSourcePath(doc.dir, img.path);
          if (isDiagramSource(figSource)) {
            addFile(figSource);
            addFile(diagramMetaPath(figSource, variantOf(doc)));
          }
        }
      }
    }
    flowInputs(doc.dir, parsed).forEach(addFile);
  }
  addFile(pkg.configPath);
  const unused = unusedSharedInputs(source);
  if (!unused.has(FINDINGS_FILENAME)) addFile(path.join(pkg.dir, FINDINGS_FILENAME));
  if (!unused.has(REVIEW_FILENAME)) addFile(path.join(pkg.dir, REVIEW_FILENAME));
  addFile(path.join(pkg.dir, DATA_DIRNAME, DEPENDENCIES_FILENAME));
  addFile(path.join(pkg.dir, NOTES_DIRNAME, DEPENDENCIES_NOTES_FILENAME));
  addFile(path.join(pkg.dir, SCHEMA_REL_PATH));
  addFile(path.join(pkg.dir, SCHEMA_NOTES_REL_PATH));
  addFile(path.join(pkg.dir, API_REL_PATH));
  addFile(path.join(pkg.dir, API_NOTES_REL_PATH));
  if (!unused.has(FACTS_REL_PATH)) addFile(path.join(pkg.dir, FACTS_REL_PATH));
  if (/\[\[\s*(REGISTRO_|OBSERVACIONES_|RESUMEN_|ACCEPTANCE_|TRAZABILIDAD|TRACEABILITY)/i.test(source?.markdown ?? '')) {
    addFile(path.join(pkg.dir, ACCEPTANCE_FILENAME));
  }

  const resultsDir = path.join(pkg.dir, RESULTS_DIRNAME);
  if (fs.existsSync(resultsDir) && fs.statSync(resultsDir).isDirectory()) {
    for (const entry of fs.readdirSync(resultsDir, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.toLowerCase().endsWith('.json')) {
        addFile(path.join(resultsDir, entry.name));
      }
    }
  }
  if (pkg.config.brand.logo) {
    addFile(path.resolve(pkg.dir, pkg.config.brand.logo));
  }
  if (pkg.config.brand.referenceDoc) {
    addFile(path.resolve(pkg.dir, pkg.config.brand.referenceDoc));
  }

  const inputs: Record<string, string> = {};
  const sorted = [...candidateSet]
    .map((absPath) => ({
      absPath,
      relPath: path.relative(pkg.dir, absPath).replace(/\\/g, '/'),
    }))
    .sort((a, b) => (a.relPath < b.relPath ? -1 : a.relPath > b.relPath ? 1 : 0));

  for (const { absPath, relPath } of sorted) {
    inputs[relPath] = hashFileSha256(absPath);
  }
  // {{ref:...}} prints the number and title of a section of another document: only its headings matter.
  const cited = new Set([...(source?.markdown ?? '').matchAll(/\{\{\s*ref:([\w-]+)#/g)].map((m) => m[1]));
  for (const type of [...cited].sort()) {
    const other = pkg.documents.find((d) => d.type === type);
    const headings = other && loadDocumentSource(other.dir, other.relDir)?.markdown.match(/^#{1,6} .*$/gm);
    if (headings) inputs[`${other.relDir} (#)`] = createHash('sha256').update(headings.join('\n')).digest('hex');
  }
  return inputs;
}

export function writeBuildInputsManifest(
  outPath: string,
  pkg: LoadedPackage,
  doc: ResolvedDocument,
  source: DocumentSource,
  parsed: ParsedManual,
  kit?: string,
): void {
  const manifest: BuildInputsManifest = {
    inputs: collectDocumentInputs(pkg, doc, source, parsed),
    ...(kit ? { kit } : {}),
    ...(pkg.manifest ? { delivery: deliveryHash(pkg) } : {}),
  };
  const inputsPath = getBuildInputsManifestPath(outPath);
  fs.mkdirSync(path.dirname(inputsPath), { recursive: true });
  fs.writeFileSync(inputsPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
}

/** The output exists, this same build of the kit made it, and nothing it prints has changed since. */
export function isOutputCurrent(
  pkg: LoadedPackage,
  doc: ResolvedDocument,
  outPath: string,
  source: DocumentSource,
  parsed: ParsedManual,
  kit: string,
): boolean {
  return (
    fs.existsSync(outPath) &&
    readBuildInputsManifest(outPath)?.kit === kit &&
    detectStaleOutput(pkg, doc, outPath, source, parsed) === null
  );
}

function readBuildInputsManifest(outPath: string): BuildInputsManifest | null {
  const newPath = getBuildInputsManifestPath(outPath);
  const legacyPath = `${outPath}${INPUTS_MANIFEST_SUFFIX}`;
  const inputsPath = fs.existsSync(newPath)
    ? newPath
    : fs.existsSync(legacyPath)
      ? legacyPath
      : null;
  if (!inputsPath) {
    return null;
  }
  try {
    const raw = JSON.parse(fs.readFileSync(inputsPath, 'utf8')) as unknown;
    if (
      raw &&
      typeof raw === 'object' &&
      !Array.isArray(raw) &&
      'inputs' in raw &&
      raw.inputs &&
      typeof raw.inputs === 'object' &&
      !Array.isArray(raw.inputs)
    ) {
      const entries = Object.entries(raw.inputs as Record<string, unknown>);
      if (entries.every(([, v]) => typeof v === 'string')) {
        const kit = 'kit' in raw && typeof raw.kit === 'string' ? raw.kit : undefined;
        const delivery = 'delivery' in raw && typeof raw.delivery === 'string' ? raw.delivery : undefined;
        return { inputs: raw.inputs as Record<string, string>, ...(kit ? { kit } : {}), ...(delivery ? { delivery } : {}) };
      }
    }
    return null;
  } catch {
    return null;
  }
}

function findNewestSource(
  pkg: LoadedPackage,
  sourceAbsFiles: string[],
  assetsDir: string,
  figureAbsFiles: string[] = [],
): { relPath: string; mtimeMs: number } | null {
  const candidates: string[] = [
    ...sourceAbsFiles,
    ...listFilesRecursiveAbs(assetsDir),
    ...figureAbsFiles,
  ];
  if (fs.existsSync(pkg.configPath)) {
    candidates.push(pkg.configPath);
  }
  const findingsPath = path.join(pkg.dir, FINDINGS_FILENAME);
  if (fs.existsSync(findingsPath)) {
    candidates.push(findingsPath);
  }
  const depsDataPath = path.join(pkg.dir, DATA_DIRNAME, DEPENDENCIES_FILENAME);
  if (fs.existsSync(depsDataPath)) {
    candidates.push(depsDataPath);
  }
  const depsNotesPath = path.join(pkg.dir, NOTES_DIRNAME, DEPENDENCIES_NOTES_FILENAME);
  if (fs.existsSync(depsNotesPath)) {
    candidates.push(depsNotesPath);
  }
  for (const rel of [SCHEMA_REL_PATH, SCHEMA_NOTES_REL_PATH, API_REL_PATH, API_NOTES_REL_PATH, FACTS_REL_PATH]) {
    const p = path.join(pkg.dir, rel);
    if (fs.existsSync(p)) candidates.push(p);
  }
  const resultsDir = path.join(pkg.dir, RESULTS_DIRNAME);
  if (fs.existsSync(resultsDir) && fs.statSync(resultsDir).isDirectory()) {
    for (const entry of fs.readdirSync(resultsDir, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.toLowerCase().endsWith('.json')) {
        candidates.push(path.join(resultsDir, entry.name));
      }
    }
  }
  if (pkg.config.brand.logo) {
    const logoPath = path.resolve(pkg.dir, pkg.config.brand.logo);
    if (fs.existsSync(logoPath)) {
      candidates.push(logoPath);
    }
  }
  if (pkg.config.brand.referenceDoc) {
    const refPath = path.resolve(pkg.dir, pkg.config.brand.referenceDoc);
    if (fs.existsSync(refPath)) {
      candidates.push(refPath);
    }
  }

  let newest: { relPath: string; mtimeMs: number } | null = null;
  for (const absPath of candidates) {
    const stat = fs.statSync(absPath);
    if (!newest || stat.mtimeMs > newest.mtimeMs) {
      const relPath = path.relative(pkg.dir, absPath).replace(/\\/g, '/');
      newest = { relPath, mtimeMs: stat.mtimeMs };
    }
  }
  return newest;
}

function detectStaleOutput(
  pkg: LoadedPackage,
  doc: ResolvedDocument,
  outPath: string,
  source: DocumentSource | null,
  parsed?: ParsedManual,
): string | null {
  const saved = readBuildInputsManifest(outPath);
  if (saved) {
    const current = collectDocumentInputs(pkg, doc, source, parsed);
    const unused = unusedSharedInputs(source);
    for (const [relPath, oldHash] of Object.entries(saved.inputs)) {
      if (unused.has(relPath)) continue; // listed by builds made before unused files were left out
      if (!(relPath in current) || current[relPath] !== oldHash) {
        return relPath;
      }
    }
    for (const relPath of Object.keys(current)) {
      if (!(relPath in saved.inputs)) {
        return relPath;
      }
    }
    return null;
  }

  const outMtime = fs.statSync(outPath).mtimeMs;
  const sourceAbsFiles = source
    ? source.files.map((rel) => path.join(pkg.dir, rel))
    : [];
  const figureAbsFiles: string[] = [];
  if (parsed) {
    for (const block of parsed.blocks) {
      if (block.type === 'figure') {
        for (const img of block.images) {
          for (const abs of [
            resolveFigureImagePath(doc.dir, img.path, variantOf(doc)),
            resolveFigureSourcePath(doc.dir, img.path),
          ]) {
            if (fs.existsSync(abs) && fs.statSync(abs).isFile()) {
              figureAbsFiles.push(abs);
            }
          }
        }
      }
    }
  }
  if (parsed) figureAbsFiles.push(...flowInputs(doc.dir, parsed).filter((abs) => fs.existsSync(abs)));
  const newest = findNewestSource(pkg, sourceAbsFiles, path.join(doc.dir, 'assets'), figureAbsFiles);
  return newest && newest.mtimeMs > outMtime ? newest.relPath : null;
}

const deliveryHash = (pkg: LoadedPackage): string => createHash('sha256').update(JSON.stringify(pkg.manifest?.delivery ?? null)).digest('hex');

/** Whether the delivery data changed and nothing but handover.yaml did: only then is the reason known. */
function onlyDeliveryChanged(pkg: LoadedPackage, doc: ResolvedDocument, outPath: string, source: DocumentSource | null, parsed?: ParsedManual): boolean {
  const saved = readBuildInputsManifest(outPath);
  if (!saved?.delivery || saved.delivery === deliveryHash(pkg)) return false;
  const current = collectDocumentInputs(pkg, doc, source, parsed);
  const unused = unusedSharedInputs(source);
  return [...new Set([...Object.keys(saved.inputs), ...Object.keys(current)])].every(
    (file) => unused.has(file) || file === pkg.configFile || saved.inputs[file] === current[file],
  );
}

function stripHtmlCommentsLine(line: string, state: { inComment: boolean }): string {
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

function formatFieldPath(yamlPath: Array<string | number>): string {
  let out = '';
  for (const seg of yamlPath) {
    if (typeof seg === 'number') {
      out += `[${seg}]`;
    } else {
      out += out ? `.${seg}` : seg;
    }
  }
  return out;
}

export function collectManifestPlaceholders(
  pkg: LoadedPackage,
  level: CheckIssueLevel,
): CheckIssue[] {
  if (!pkg.manifest) {
    return [];
  }

  const cStrings = getStrings(pkg.config.locale).check;
  const parsedYaml = parseYamlWithLines(pkg.configPath);
  const issues: CheckIssue[] = [];

  const internal = pkg.manifest.delivery.internal === true;
  const visit = (value: unknown, yamlPath: Array<string | number>) => {
    if (
      internal &&
      yamlPath[0] === 'delivery' &&
      (yamlPath[1] === 'client' ||
        yamlPath[1] === 'approver' ||
        (yamlPath[1] === 'dates' && yamlPath[2] === 'signature'))
    ) {
      return;
    }
    if (typeof value === 'string') {
      const matches = [
        ...findTemplatePlaceholdersOnLine(value),
        ...findUnresolvedMarkersOnLine(value),
      ];
      if (matches.length > 0) {
        const line = parsedYaml
          ? getLineForPath(parsedYaml.doc, parsedYaml.lineCounter, yamlPath)
          : undefined;
        const fieldPath = formatFieldPath(yamlPath);
        for (const placeholder of matches) {
          issues.push({
            code: 'manifest-placeholder',
            level,
            area: 'delivery',
            file: pkg.configFile,
            ...(line !== undefined ? { line } : {}),
            message: cStrings.manifestPlaceholder(fieldPath, placeholder),
            field: fieldPath,
            placeholder,
          });
        }
      }
      return;
    }

    if (Array.isArray(value)) {
      value.forEach((item, idx) => visit(item, [...yamlPath, idx]));
      return;
    }

    if (value && typeof value === 'object') {
      for (const [key, val] of Object.entries(value)) {
        visit(val, [...yamlPath, key]);
      }
    }
  };

  visit(pkg.manifest.delivery, ['delivery']);
  pkg.manifest.documents.forEach((doc, idx) => {
    if (doc.included === false) return;
    if (doc.title !== undefined) {
      visit(doc.title, ['documents', idx, 'title']);
    }
    if (doc.audience !== undefined) {
      visit(doc.audience, ['documents', idx, 'audience']);
    }
  });
  return issues;
}

/** acceptance.yaml against the cases of the pruebas-aceptacion document (rules acceptance-*). */
function inspectAcceptance(
  pkg: LoadedPackage,
  doc: ResolvedDocument,
  cases: CaseDef[],
  final: boolean,
  locale: Locale,
): CheckIssue[] {
  const c = getStrings(locale).check;
  const issues: CheckIssue[] = [];
  const file = acceptancePath(pkg.dir);
  if (!fs.existsSync(file)) return issues;
  const base = { area: doc.type, file: ACCEPTANCE_FILENAME } as const;
  let loaded;
  try {
    loaded = loadAcceptance(pkg.dir);
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    issues.push({ ...base, code: 'acceptance-invalid', level: 'error', message: c.acceptanceInvalid(detail) });
    return issues;
  }
  const parsedYaml = parseYamlWithLines(file);
  const lineOf = (yamlPath: Array<string | number>): { line: number } | Record<string, never> => {
    const line = parsedYaml ? getLineForPath(parsedYaml.doc, parsedYaml.lineCounter, yamlPath) : undefined;
    return line !== undefined ? { line } : {};
  };
  const known = new Set(cases.map((x) => x.id));
  for (const id of Object.keys(loaded.data.cases)) {
    if (!known.has(id)) {
      issues.push({ ...base, code: 'acceptance-unknown-case', level: 'error', ...lineOf(['cases', id]), message: c.acceptanceUnknownCase(id, `cases.${id}`) });
    }
  }
  loaded.data.observations.forEach((o, idx) => {
    if (!known.has(o.case)) {
      issues.push({ ...base, code: 'acceptance-unknown-case', level: 'error', ...lineOf(['observations', idx, 'case']), message: c.acceptanceUnknownCase(o.case, `observations.${o.id}`) });
    }
  });
  const view = buildAcceptanceView(cases, loaded.data);
  if (view.totals.pending > 0) {
    issues.push({ ...base, code: 'acceptance-pending', level: 'warning', message: c.acceptancePending(view.totals.pending, view.totals.total) });
  }
  if (final) {
    const failed = view.cases.filter((x) => x.critical && x.result === 'fail').map((x) => x.id);
    if (failed.length > 0) {
      issues.push({ ...base, code: 'acceptance-critical-failed', level: 'error', message: c.acceptanceCriticalFailed(failed) });
    }
    const open = view.observations.filter((o) => o.severity === 'critical' && o.status === 'open').map((o) => o.id);
    if (open.length > 0) {
      issues.push({ ...base, code: 'acceptance-critical-failed', level: 'error', message: c.acceptanceCriticalObservation(open) });
    }
  }
  return issues;
}

/** Traceability matrix checks between sections 4 and 5 and manual-usuario (rules trace-*). */
function inspectTraceability(
  pkg: LoadedPackage,
  doc: ResolvedDocument,
  source: DocumentSource,
  final: boolean,
  locale: Locale,
): CheckIssue[] {
  const matrix = buildTraceability(pkg, { sourceMarkdown: source.markdown });
  if (!matrix.hasFeatures || matrix.isTemplate) return [];

  const c = getStrings(locale).check;
  const issues: CheckIssue[] = [];
  const file = source.files[0];
  const base = { area: doc.type, file } as const;

  for (const inc of matrix.inconsistencies) {
    if (inc.kind === 'case-missing' && inc.featureId && inc.caseId) {
      issues.push({
        ...base,
        code: 'trace-case-missing',
        level: 'error',
        message: c.traceCaseMissing(inc.featureId, inc.caseId),
      });
    } else if (inc.kind === 'case-orphan' && inc.caseId) {
      issues.push({
        ...base,
        code: 'trace-case-orphan',
        level: 'warning',
        message: c.traceCaseOrphan(inc.caseId),
      });
    } else if (inc.kind === 'inconsistent' && inc.featureId && inc.caseId) {
      issues.push({
        ...base,
        code: 'trace-inconsistent',
        level: 'warning',
        message: c.traceInconsistent(inc.caseId, inc.featureId),
      });
    }
  }

  for (const f of matrix.features) {
    if (f.coverage === 'untested') {
      issues.push({
        ...base,
        code: 'trace-feature-untested',
        level: 'warning',
        message: c.traceFeatureUntested(f.id),
      });
    }
  }

  // With a user manual out of the delivery every citation of it is missing for one and the same reason.
  const manualsOut = pkg.excluded.filter(isUserManual).map((d) => d.type);
  const noManual = !pkg.documents.some(isUserManual);
  const cites = new Set<string>();
  const unexplained = matrix.missingManualRefs.filter((missing) => {
    const key = missing.ref.anchor ? (missing.ref.document ?? 'manual-usuario') : noManual ? manualsOut[0] : undefined;
    if (!key || !manualsOut.includes(key)) return true;
    cites.add(key);
    return false;
  });
  for (const key of cites) {
    issues.push({ ...base, code: 'trace-manual-ref-missing', level: final ? 'error' : 'warning', message: c.traceManualExcluded(key) });
  }
  for (const missing of unexplained) {
    const where = [missing.featureId, missing.caseId].filter(Boolean).join(' / ') || doc.type;
    issues.push({
      ...base,
      code: 'trace-manual-ref-missing',
      level: final ? 'error' : 'warning',
      message: c.traceManualRefMissing(missing.ref.raw, where),
    });
  }

  return issues;
}

export async function checkPackage(options: CheckPackageOptions): Promise<CheckResult> {
  const { pkg, final = false } = options;
  const locale = pkg.config.locale;
  const strings = getStrings(locale);
  const cStrings = strings.check;
  const issues: CheckIssue[] = [];

  const findingsState =
    pkg.mode === 'manifest'
      ? options.pkgData
        ? {
            findings: options.pkgData.findings,
            loadFailed: false,
            lineNumbers: (() => {
              const map = new Map<string, number>();
              const fp = path.join(pkg.dir, FINDINGS_FILENAME);
              const parsedYaml = fs.existsSync(fp) ? parseYamlWithLines(fp) : null;
              if (parsedYaml && isSeq(parsedYaml.doc.contents)) {
                parsedYaml.doc.contents.items.forEach((item, idx) => {
                  if (isMap(item)) {
                    const id = item.get('id');
                    if (typeof id === 'string') {
                      const line = getLineForPath(parsedYaml.doc, parsedYaml.lineCounter, [
                        idx,
                        'id',
                      ]);
                      if (line !== undefined) map.set(id, line);
                    }
                  }
                });
              }
              return map;
            })(),
            issues: [] as CheckIssue[],
          }
        : inspectFindings(pkg.dir, locale)
      : { findings: [], loadFailed: false, lineNumbers: new Map<string, number>(), issues: [] as CheckIssue[] };

  const resultsState =
    pkg.mode === 'manifest'
      ? inspectResults(pkg.dir, locale, options.pkgData?.results)
      : { results: [], issues: [] as CheckIssue[] };

  const depsState =
    pkg.mode === 'manifest'
      ? inspectDependencies(
          pkg.dir,
          locale,
          options.pkgData?.dependencies,
          options.pkgData?.dependencyNotes,
        )
      : { data: null, notes: { purposes: {}, exceptions: {}, licenses: {} }, issues: [] as CheckIssue[] };

  issues.push(...findingsState.issues, ...resultsState.issues, ...depsState.issues);

  let isGitRepo = false;
  let repoDir = pkg.dir;
  let deliveredFullSha: string | null = null;
  let deliveredShortSha: string | null = null;
  let schemaData: SchemaData | null = null;
  let schemaNotes: SchemaNotes = schemaNotesSchema.parse({});
  let apiData: ApiData | null = null;
  let apiNotes: ApiNotes = apiNotesSchema.parse({});
  const documentUsesDataBlock = (doc: ResolvedDocument, names: ReadonlySet<string>): boolean => {
    const src = loadDocumentSource(doc.dir, doc.relDir);
    if (!src) return false;
    return parseManual(src.markdown).blocks.some((b) => b.type === 'data_block' && names.has(b.name));
  };

  if (pkg.mode === 'manifest' && pkg.manifest) {
    const source = pkg.manifest.delivery.source;
    if (!source?.commit) {
      issues.push({
        code: 'source-commit-missing',
        level: 'error',
        area: 'source',
        file: pkg.configFile,
        message: cStrings.sourceCommitMissingConfig,
      });
    } else {
      repoDir = path.resolve(pkg.dir, source.repo ?? '../..');
      const dirExists = fs.existsSync(repoDir) && fs.statSync(repoDir).isDirectory();
      if (!dirExists) {
        issues.push({
          code: 'source-repo-not-git',
          level: 'error',
          area: 'source',
          file: pkg.configFile,
          message: cStrings.sourceRepoNotGit(repoDir),
        });
      } else {
        const inside = await runGit(repoDir, ['rev-parse', '--is-inside-work-tree']);
        if (!inside.ok || inside.stdout !== 'true') {
          issues.push({
            code: 'source-repo-not-git',
            level: 'error',
            area: 'source',
            file: pkg.configFile,
            message: cStrings.sourceRepoNotGit(repoDir),
          });
        } else {
          isGitRepo = true;
          // Rule 1: delivery.source.commit exists in delivery.source.repo
          const catOk =
            isSafeGitRef(source.commit) &&
            (await runGit(repoDir, ['cat-file', '-e', `${source.commit}^{commit}`])).ok;
          if (!catOk) {
            issues.push({
              code: 'source-commit-not-found',
              level: 'error',
              area: 'source',
              file: pkg.configFile,
              message: /^<.*>$/.test(source.commit) ? cStrings.sourceCommitUnset : cStrings.sourceCommitNotFound(source.commit, repoDir),
            });
          } else {
            deliveredFullSha = await resolveCommitSha(repoDir, source.commit);
            deliveredShortSha = deliveredFullSha ? deliveredFullSha.slice(0, 7) : source.commit.slice(0, 7);

            // Rule 2: HEAD differs from delivered commit
            const headRes = await runGit(repoDir, ['rev-parse', 'HEAD']);
            if (
              headRes.ok &&
              deliveredFullSha &&
              headRes.stdout.toLowerCase() !== deliveredFullSha &&
              !sameCodeTree(repoDir, headRes.stdout, deliveredFullSha, pkg.dir)
            ) {
              issues.push({
                code: 'head-differs-from-delivered',
                level: 'warning',
                area: 'source',
                file: pkg.configFile,
                message: cStrings.sourceHeadDiffers(headRes.stdout.slice(0, 7), deliveredShortSha),
              });
            }
          }
        }
      }
    }

    // Rule 3: results/<name>.json commit match and dirty flag
    for (const r of resultsState.results) {
      const relFile = `${RESULTS_DIRNAME}/${r.name}.json`;
      if (r.dirty) {
        issues.push({
          code: 'result-dirty',
          level: 'error',
          area: 'results',
          file: relFile,
          message: cStrings.resultDirty(r.name, r.dirtyFiles),
        });
      }

      if (final && (r.runner === undefined || r.runner === 'import')) {
        issues.push({
          code: 'result-unverified-provenance',
          level: 'warning',
          area: 'results',
          file: relFile,
          message: cStrings.resultUnverifiedProvenance(r.name),
        });
      }

      if (deliveredFullSha && deliveredShortSha) {
        const resolvedResultSha = isGitRepo
          ? (await resolveCommitSha(repoDir, r.commit)) ?? r.commit.toLowerCase()
          : r.commit.toLowerCase();
        if (resolvedResultSha !== deliveredFullSha && !(isGitRepo && sameCodeTree(repoDir, resolvedResultSha, deliveredFullSha, pkg.dir))) {
          issues.push({
            code: 'result-commit-mismatch',
            level: 'error',
            area: 'results',
            file: relFile,
            message: cStrings.resultCommitMismatch(
              r.name,
              r.commit.slice(0, 7),
              deliveredShortSha,
            ),
          });
        }
      }
    }

    // Rule 3b: data/dependencies.json commit/dirty, purposes, attention licenses, NOASSERTION
    if (depsState.data) {
      const d = depsState.data;
      if (d.dirty) {
        issues.push({
          code: 'data-dirty',
          level: 'error',
          area: 'dependencies',
          file: DEPENDENCIES_REL_PATH,
          message: cStrings.dataDirty(DEPENDENCIES_REL_PATH, 'dependencies', d.dirtyFiles),
        });
      }

      if (deliveredFullSha && deliveredShortSha) {
        const resolvedDataSha = isGitRepo
          ? (await resolveCommitSha(repoDir, d.commit)) ?? d.commit.toLowerCase()
          : d.commit.toLowerCase();
        if (resolvedDataSha !== deliveredFullSha && !(isGitRepo && sameCodeTree(repoDir, resolvedDataSha, deliveredFullSha, pkg.dir))) {
          issues.push({
            code: 'data-commit-mismatch',
            level: 'error',
            area: 'dependencies',
            file: DEPENDENCIES_REL_PATH,
            message: cStrings.dataCommitMismatch(
              DEPENDENCIES_REL_PATH,
              d.commit.slice(0, 7),
              deliveredShortSha,
              'dependencies',
            ),
          });
        }
      }

      if (mostlyUnlicensed(d)) {
        issues.push({
          code: 'deps-licenses-unread',
          level: 'warning',
          area: 'dependencies',
          file: DEPENDENCIES_REL_PATH,
          message: cStrings.depsInstallHint,
        });
      }

      const attentionList = pkg.manifest.dependencies?.attention ?? DEFAULT_ATTENTION_LICENSES;
      // Data imported from an SBOM (no lockfile): the generator could not read the license, installing node_modules does not help.
      const fromSbom = (d.source.sbom?.length ?? 0) > 0 && d.source.lockfiles.length === 0;
      const noAssertionByWorkspace = new Map<string, DependencyEntry[]>();
      for (const dep of applyLicenseOverrides(d.packages, depsState.notes.licenses)) {
        if (dep.dev || isSkippedOptional(dep)) continue;
        if (dep.direct && !lookupPackagePurpose(depsState.notes.purposes, dep.name, dep.version)) {
          issues.push({
            code: 'deps-missing-purpose',
            level: 'warning',
            area: 'dependencies',
            file: DEPENDENCIES_NOTES_REL_PATH,
            message: cStrings.depsMissingPurpose(dep.name, dep.version),
          });
        }
        if (
          isAttentionLicense(dep.license, attentionList) &&
          !depsState.notes.exceptions[dep.name]?.trim()
        ) {
          issues.push({
            code: 'deps-attention-license',
            level: final ? 'error' : 'warning',
            area: 'dependencies',
            file: DEPENDENCIES_NOTES_REL_PATH,
            message: cStrings.depsAttentionLicense(dep.name, dep.version, dep.license),
          });
        }
        if (dep.license === 'NOASSERTION') {
          const ws = dep.workspaces[0] ?? '.';
          const list = noAssertionByWorkspace.get(ws) ?? [];
          list.push(dep);
          noAssertionByWorkspace.set(ws, list);
        }
      }
      for (const [ws, unread] of noAssertionByWorkspace) {
        issues.push({
          code: 'deps-noassertion',
          level: 'warning',
          area: 'dependencies',
          file: DEPENDENCIES_REL_PATH,
          message: cStrings.depsNoAssertion(ws, unread.length, groupUnresolvedLicenses(unread), fromSbom),
        });
      }
    }

    // Rule 3c: data/schema.json commit/dirty, undescribed columns, stale notes
    {
      let schemaNotesLoaded = false;
      try {
        schemaData = loadSchemaData(pkg.dir, locale);
      } catch (err) {
        schemaData = null;
        issues.push({
          code: 'data-invalid',
          level: 'error',
          area: 'schema',
          file: SCHEMA_REL_PATH,
          message: cStrings.dataInvalid(SCHEMA_REL_PATH, err instanceof Error ? err.message : String(err), 'schema'),
        });
      }
      if (!schemaData) {
        const schemaBlockNames = new Set(['ESQUEMA', 'SCHEMA']);
        const usesSchema = pkg.documents.some((doc) => documentUsesDataBlock(doc, schemaBlockNames));
        if (usesSchema) {
          issues.push({
            code: 'schema-missing',
            level: final ? 'error' : 'warning',
            area: 'schema',
            file: SCHEMA_REL_PATH,
            message: cStrings.schemaMissing,
          });
        }
      }
      if (schemaData) {
        try {
          schemaNotes = loadSchemaNotes(pkg.dir, locale);
          schemaNotesLoaded = true;
        } catch (err) {
          schemaNotes = schemaNotesSchema.parse({});
          issues.push({
            code: 'data-invalid',
            level: 'error',
            area: 'schema',
            file: SCHEMA_NOTES_REL_PATH,
            message: cStrings.dataInvalid(SCHEMA_NOTES_REL_PATH, err instanceof Error ? err.message : String(err), 'schema'),
          });
        }
        if (schemaData.dirty) {
          issues.push({
            code: 'data-dirty',
            level: 'error',
            area: 'schema',
            file: SCHEMA_REL_PATH,
            message: cStrings.dataDirty(SCHEMA_REL_PATH, 'schema', schemaData.dirtyFiles),
          });
        }
        if (deliveredFullSha && deliveredShortSha) {
          const resolved = isGitRepo
            ? (await resolveCommitSha(repoDir, schemaData.commit)) ?? schemaData.commit.toLowerCase()
            : schemaData.commit.toLowerCase();
          if (resolved !== deliveredFullSha && !(isGitRepo && sameCodeTree(repoDir, resolved, deliveredFullSha, pkg.dir))) {
            issues.push({
              code: 'data-commit-mismatch',
              level: 'error',
              area: 'schema',
              file: SCHEMA_REL_PATH,
              message: cStrings.dataCommitMismatch(SCHEMA_REL_PATH, schemaData.commit.slice(0, 7), deliveredShortSha, 'schema'),
            });
          }
        }
        if (schemaNotesLoaded) {
          const undocumented = new Set(schemaNotes.undocumented);
          const multiSchema = hasMultipleSchemas(schemaData);
          for (const t of schemaData.tables) {
            const qName = qualifiedTableName(t);
            const bareAmbiguous = resolveSchemaTable(schemaData.tables, t.name).ambiguous === true;
            const missing = t.columns
              .filter((c) => {
                if (columnDescription(t, c.name, schemaNotes)) return false;
                if (undocumented.has(`${qName}.${c.name}`)) return false;
                if (!bareAmbiguous && undocumented.has(`${t.name}.${c.name}`)) return false;
                return true;
              })
              .map((c) => c.name);
            if (missing.length > 0) {
              issues.push({
                code: 'schema-undescribed',
                level: 'warning',
                area: 'schema',
                file: SCHEMA_NOTES_REL_PATH,
                message: cStrings.schemaUndescribed(displayTableName(t, multiSchema), missing.length, missing),
              });
            }
          }
          for (const g of schemaNotes.groups) {
            for (const tableRef of g.tables) {
              if (resolveSchemaTable(schemaData.tables, tableRef).ambiguous) {
                issues.push({
                  code: 'schema-note-stale',
                  level: 'error',
                  area: 'schema',
                  file: SCHEMA_NOTES_REL_PATH,
                  message: cStrings.schemaNoteAmbiguousTable(tableRef),
                });
              }
            }
          }
          for (const [tableRef, note] of Object.entries(schemaNotes.tables)) {
            const resolved = resolveSchemaTable(schemaData.tables, tableRef);
            if (!resolved.table) {
              issues.push({
                code: 'schema-note-stale',
                level: 'error',
                area: 'schema',
                file: SCHEMA_NOTES_REL_PATH,
                message: resolved.ambiguous
                  ? cStrings.schemaNoteAmbiguousTable(tableRef)
                  : cStrings.schemaNoteUnknownTable(tableRef),
              });
              continue;
            }
            for (const col of Object.keys(note.columns)) {
              if (!resolved.table.columns.some((c) => c.name === col)) {
                issues.push({
                  code: 'schema-note-stale',
                  level: 'error',
                  area: 'schema',
                  file: SCHEMA_NOTES_REL_PATH,
                  message: cStrings.schemaNoteUnknownColumn(tableRef, col),
                });
              }
            }
          }
        }
      }
    }

    // Rule 3d: data/api.json commit/dirty, operations without summary, stale notes
    {
      let apiNotesLoaded = false;
      try {
        apiData = loadApiData(pkg.dir, locale);
      } catch (err) {
        apiData = null;
        issues.push({
          code: 'data-invalid',
          level: 'error',
          area: 'api',
          file: API_REL_PATH,
          message: cStrings.dataInvalid(API_REL_PATH, err instanceof Error ? err.message : String(err), 'api'),
        });
      }
      if (!apiData) {
        const apiBlockNames = new Set(['ENDPOINTS']);
        const usesApi = pkg.documents.some((doc) => documentUsesDataBlock(doc, apiBlockNames));
        if (usesApi) {
          issues.push({
            code: 'api-missing',
            level: final ? 'error' : 'warning',
            area: 'api',
            file: API_REL_PATH,
            message: cStrings.apiMissing,
          });
        }
      } else {
        try {
          apiNotes = loadApiNotes(pkg.dir, locale);
          apiNotesLoaded = true;
        } catch (err) {
          apiNotes = apiNotesSchema.parse({});
          issues.push({
            code: 'data-invalid',
            level: 'error',
            area: 'api',
            file: API_NOTES_REL_PATH,
            message: cStrings.dataInvalid(API_NOTES_REL_PATH, err instanceof Error ? err.message : String(err), 'api'),
          });
        }
        if (apiData.dirty) {
          issues.push({
            code: 'data-dirty',
            level: 'error',
            area: 'api',
            file: API_REL_PATH,
            message: cStrings.dataDirty(API_REL_PATH, 'api', apiData.dirtyFiles),
          });
        }
        if (deliveredFullSha && deliveredShortSha) {
          const resolved = isGitRepo
            ? (await resolveCommitSha(repoDir, apiData.commit)) ?? apiData.commit.toLowerCase()
            : apiData.commit.toLowerCase();
          if (resolved !== deliveredFullSha && !(isGitRepo && sameCodeTree(repoDir, resolved, deliveredFullSha, pkg.dir))) {
            issues.push({
              code: 'data-commit-mismatch',
              level: 'error',
              area: 'api',
              file: API_REL_PATH,
              message: cStrings.dataCommitMismatch(API_REL_PATH, apiData.commit.slice(0, 7), deliveredShortSha, 'api'),
            });
          }
        }
        if (apiNotesLoaded) {
          const missing = apiData.operations.filter((op) => !operationSummary(op, apiNotes)).map(operationKey);
          if (missing.length > 0) {
            issues.push({
              code: 'api-undescribed',
              level: 'warning',
              area: 'api',
              file: API_NOTES_REL_PATH,
              message: cStrings.apiNoSummary(missing.length, missing),
            });
          }
          const keys = new Set(apiData.operations.map(operationKey));
          for (const key of Object.keys(apiNotes.operations)) {
            if (!keys.has(key)) {
              issues.push({
                code: 'api-note-stale',
                level: 'error',
                area: 'api',
                file: API_NOTES_REL_PATH,
                message: cStrings.apiNoteStale(key),
              });
            }
          }
        }
      }
    }

    // Rule 3e: data/facts.json (missing, invalid, dirty, other commit, ambiguous facts)
    issues.push(
      ...(await checkFacts({
        packageDir: pkg.dir,
        locale,
        usesFactsBlocks: pkg.documents.some((doc) => documentUsesDataBlock(doc, FACTS_BLOCK_NAMES)),
        final,
        repoDir,
        isGitRepo,
        deliveredFullSha,
        deliveredShortSha,
        resolveCommit: (sha) => resolveCommitSha(repoDir, sha),
      })),
    );

    // Rule 4 & Rule 8: findings checks
    for (const f of findingsState.findings) {
      const line = findingsState.lineNumbers.get(f.id);

      if (f.status === 'fixed') {
        if (!f.fix?.commit) {
          issues.push({
            code: 'finding-fix-commit-missing',
            level: 'error',
            area: 'findings',
            file: FINDINGS_FILENAME,
            ...(line !== undefined ? { line } : {}),
            message: cStrings.findingFixCommitMissing(f.id),
          });
        } else if (isGitRepo) {
          const fixCommit = f.fix.commit;
          const fixExists =
            isSafeGitRef(fixCommit) &&
            (await runGit(repoDir, ['cat-file', '-e', `${fixCommit}^{commit}`])).ok;
          if (!fixExists) {
            issues.push({
              code: 'finding-fix-commit-unknown',
              level: 'error',
              area: 'findings',
              file: FINDINGS_FILENAME,
              ...(line !== undefined ? { line } : {}),
              message: cStrings.findingFixCommitUnknown(f.id, fixCommit, repoDir),
            });
          } else if (deliveredFullSha && deliveredShortSha) {
            const anc = await runGit(repoDir, [
              'merge-base',
              '--is-ancestor',
              fixCommit,
              deliveredFullSha,
            ]);
            if (!anc.ok) {
              if (anc.code === 1) {
                issues.push({
                  code: 'finding-fix-not-in-delivery',
                  level: 'error',
                  area: 'findings',
                  file: FINDINGS_FILENAME,
                  ...(line !== undefined ? { line } : {}),
                  message: cStrings.findingFixNotInDelivery(f.id, fixCommit, deliveredShortSha),
                });
              } else {
                issues.push({
                  code: 'finding-fix-commit-unknown',
                  level: 'error',
                  area: 'findings',
                  file: FINDINGS_FILENAME,
                  ...(line !== undefined ? { line } : {}),
                  message: cStrings.findingFixCommitUnknown(f.id, fixCommit, repoDir),
                });
              }
            }
          }
        }
      }

      if (f.status === 'open' && f.severity === 'blocker') {
        issues.push({
          code: 'blocker-finding-open',
          level: final ? 'error' : 'warning',
          area: 'findings',
          file: FINDINGS_FILENAME,
          ...(line !== undefined ? { line } : {}),
          message: cStrings.blockerFindingOpen(f.id, f.title),
          finding: { id: f.id, title: f.title },
        });
      }
    }

    // Rule 7 (manifest part): <...> placeholders in delivery values
    const hasFinalDoc = pkg.documents.some((d) => d.status === 'final');
    issues.push(...collectManifestPlaceholders(pkg, final || hasFinalDoc ? 'error' : 'warning'));
  }

  const knownFindingIds = new Set(findingsState.findings.map((f) => f.id));

  // Data nobody decided: what each included document cites, to report each one once for the whole package.
  const manifestDelivery = pkg.manifest?.delivery;
  const plannedBy = new Map<PlanPart, ResolvedDocument[]>();
  const askedBy = new Map<string, ResolvedDocument[]>();
  const note = <K>(map: Map<K, ResolvedDocument[]>, key: K, doc: ResolvedDocument) => {
    const list = map.get(key) ?? [];
    if (!list.includes(doc)) map.set(key, [...list, doc]);
  };
  const deliveryQuestions = strings.plan.deliveryQuestions;
  const undecidedData = new Set(undecidedDeliveryData(manifestDelivery));
  const generatedQuestions = new Set(Object.values(deliveryQuestions).map((q) => strings.lint.messages.openQuestion(q)));

  const holes = issues.flatMap((i) => (i.code === 'manifest-placeholder' ? [{ field: i.field!, placeholder: i.placeholder! }] : []));
  const noteHole = (field: string, place: DataPlace, elevate: boolean) => {
    for (const hole of issues.filter((i) => i.code === 'manifest-placeholder' && i.field === field)) {
      if (elevate) hole.level = 'error';
      if (!hole.citedIn?.includes(place.document)) hole.citedIn = [...(hole.citedIn ?? []), place.document];
      hole.places = [...(hole.places ?? []), place];
    }
  };
  const undecidedPlaces = new Map<string, DataPlace[]>();

  // Rules 5, 6, 7 (documents), 9, 10
  issues.push(...(await inspectCopiedScreenshots(pkg)));

  for (const doc of pkg.documents) {
    if (!fs.existsSync(doc.dir) || !fs.statSync(doc.dir).isDirectory()) {
      issues.push({
        code: 'doc-dir-missing',
        level: 'error',
        area: doc.type,
        file: doc.relDir,
        message: cStrings.docDirMissing(doc.type, doc.relDir),
      });
      continue;
    }

    const source = loadDocumentSource(doc.dir, doc.relDir);
    const outFileName = getDocumentOutputFilename(doc, pkg.mode);
    const outPath = path.join(doc.dir, 'dist', outFileName);
    const relOutPath = `${doc.relDir}/dist/${outFileName}`;

    const prepared = source
      ? prepareDocument(pkg, doc, source, {
          findings: findingsState.findings,
          results: resultsState.results,
          dependencies: depsState.data,
          dependencyNotes: depsState.notes,
          schema: schemaData,
          schemaNotes,
          api: apiData,
          apiNotes,
        })
      : null;

    const buildStatusLevel: CheckIssueLevel =
      final || doc.status === 'final' ? 'error' : 'warning';

    // Rule 5: output exists and matches build inputs manifest (or mtime fallback)
    if (!fs.existsSync(outPath)) {
      issues.push({
        code: 'doc-not-built',
        level: buildStatusLevel,
        area: doc.type,
        file: relOutPath,
        message: cStrings.docNotBuilt(doc.type, outFileName),
      });
    } else {
      if (pkg.manifest?.pdf?.engine !== 'none' && /\.docx$/i.test(outFileName)) {
        const pdfName = outFileName.replace(/\.docx$/i, '.pdf');
        const pdfPath = path.join(doc.dir, 'dist', pdfName);
        if (final && !fs.existsSync(pdfPath)) {
          issues.push({
            code: 'pdf-missing',
            level: 'error',
            area: doc.type,
            file: `${doc.relDir}/dist/${pdfName}`,
            message: cStrings.pdfMissing(doc.type, pdfName),
          });
        } else if (fs.existsSync(pdfPath) && fs.statSync(pdfPath).mtimeMs + 1000 < fs.statSync(outPath).mtimeMs) {
          issues.push({
            code: 'pdf-stale',
            level: buildStatusLevel,
            area: doc.type,
            file: `${doc.relDir}/dist/${pdfName}`,
            message: cStrings.pdfStale(doc.type, pdfName, outFileName),
          });
        }
      }
      const staleInput = detectStaleOutput(pkg, doc, outPath, source, prepared?.parsed);
      if (staleInput) {
        issues.push({
          ...(onlyDeliveryChanged(pkg, doc, outPath, source, prepared?.parsed) ? { reason: 'delivery' as const } : {}),
          code: 'doc-stale',
          level: buildStatusLevel,
          area: doc.type,
          file: relOutPath,
          message: cStrings.docStale(doc.type, outFileName, staleInput),
        });
      }
    }

    if (!source || !prepared) {
      issues.push({
        code: 'doc-source-missing',
        level: 'error',
        area: doc.type,
        file: doc.relDir,
        message: strings.cli.manualNotFound(doc.dir),
      });
      continue;
    }

    // Rule 6: unresolved variables and unknown blocks (reuse build resolver without rendering)
    const { resolvedMarkdown, parsed, varIssues, blockIssues } = prepared;

    // Visual guide: check that the 5-second reading test record exists and is up to date.
    if (doc.type === 'guia-visual' && !looksLikeTemplate(doc.dir, documentKind(doc))) {
      const recordName = ['prueba-lectura.yaml', 'reading-test.yaml'].find((name) => {
        const p = path.join(doc.dir, name);
        return fs.existsSync(p) && fs.readFileSync(p, 'utf8').trim().length > 0;
      });
      if (!recordName) {
        issues.push({
          code: 'reading-test-missing',
          level: 'warning',
          area: doc.type,
          file: `${doc.relDir}/prueba-lectura.yaml`,
          message: cStrings.readingTestMissing(doc.type),
        });
      } else {
        const recordMtime = fs.statSync(path.join(doc.dir, recordName)).mtimeMs;
        for (const flow of flowFigures(doc.dir, parsed)) {
          if (fs.existsSync(flow.source) && fs.statSync(flow.source).mtimeMs > recordMtime + 1000) {
            issues.push({
              code: 'reading-test-stale',
              level: 'warning',
              area: doc.type,
              file: `${doc.relDir}/${recordName}`,
              message: cStrings.readingTestStale(doc.type, path.basename(flow.source)),
            });
          }
        }
      }
    }

    // Completeness audit: catches missing coverage before handing a document to the person.
    if (!looksLikeTemplate(doc.dir, documentKind(doc))) {
      const compName = ['completitud.yaml', 'completeness.yaml'].find((name) => {
        const p = path.join(doc.dir, name);
        return fs.existsSync(p) && fs.readFileSync(p, 'utf8').trim().length > 0;
      });
      if (!compName) {
        if (documentKind(doc) === 'manual-usuario' || doc.type === 'guia-visual') {
          issues.push({
            code: 'completeness-missing',
            level: 'warning',
            area: doc.type,
            file: `${doc.relDir}/completitud.yaml`,
            message: cStrings.completenessMissing(doc.type),
          });
        }
      } else {
        const compPath = path.join(doc.dir, compName);
        const compMtime = fs.statSync(compPath).mtimeMs;
        const tracked = [
          ...source.files.map((f) => path.resolve(doc.dir, f)),
          ...flowFigures(doc.dir, parsed).map((f) => f.source),
        ];
        const newer = tracked.find((f) => fs.existsSync(f) && fs.statSync(f).mtimeMs > compMtime + 1000);
        if (newer) {
          issues.push({
            code: 'completeness-stale',
            level: 'warning',
            area: doc.type,
            file: `${doc.relDir}/${compName}`,
            message: cStrings.completenessStale(doc.type, path.basename(newer)),
          });
        }
        try {
          const parsedComp = YAML.parse(fs.readFileSync(compPath, 'utf8')) as {
            faltantes?: unknown;
            missing?: unknown;
          } | null;
          const rawGaps = [
            ...(Array.isArray(parsedComp?.faltantes) ? parsedComp.faltantes : []),
            ...(Array.isArray(parsedComp?.missing) ? parsedComp.missing : []),
          ];
          for (const entry of rawGaps) {
            if (typeof entry === 'string' && entry.trim().length > 0) {
              issues.push({
                code: 'completeness-gap',
                level: 'warning',
                area: doc.type,
                file: `${doc.relDir}/${compName}`,
                message: cStrings.completenessGap(doc.type, entry.trim()),
              });
            }
          }
        } catch {
          // Ignore malformed YAML here; completeness-missing/stale handle freshness.
        }
      }
    }

    const authored = source.markdown.replace(/<!--[\s\S]*?-->/g, '');
    if (manifestDelivery) {
      for (const block of parseManual(source.markdown).blocks) {
        const part = block.type === 'data_block' ? partOfBlock(block.name) : undefined;
        if (part) note(plannedBy, part, doc);
      }
      for (const [, key] of authored.matchAll(/\{\{\s*([\w.]+)\s*\}\}/g)) {
        if (undecidedData.has(key)) note(askedBy, key, doc);
      }
      const concerned = findingsState.findings.filter((f) => (f.status === 'open' || f.status === 'accepted') && f.affects?.includes(doc.type));
      if (concerned.length && !looksLikeTemplate(doc.dir, documentKind(doc))) {
        const text = `${authored}\n${JSON.stringify(parsed.blocks)}`;
        for (const f of concerned) {
          if (new RegExp(`\\b${f.id}\\b`).test(text)) continue;
          issues.push({ code: 'finding-not-cited', level: 'warning', area: doc.type, file: source.files[0], message: cStrings.findingNotCited(f.id, doc.title) });
        }
      }
    }

    // Rule 12: acceptance.yaml against the cases of the acceptance document
    if (pkg.mode === 'manifest' && doc.type === 'pruebas-aceptacion') {
      issues.push(...inspectAcceptance(pkg, doc, prepared.acceptanceCases, final, locale));
      issues.push(...inspectTraceability(pkg, doc, source, final, locale));
    }

    // Rule 6a: rendered diagram images must match their sources (.mmd/.drawio)
    // Generated diagrams (ER) are compared in memory: check never writes their source.
    const generatedAbs = new Map(
      Object.entries(prepared.generatedDiagrams).map(([rel, content]) => [path.join(doc.dir, rel), { rel, content }]),
    );
    const referenced = collectReferencedDiagrams(doc.dir, parsed).filter((s) => !generatedAbs.has(s));
    for (const [abs] of generatedAbs) referenced.push(abs);
    for (const diagramSource of referenced) {
      const gen = generatedAbs.get(diagramSource);
      const state = gen ? generatedDiagramState(doc.dir, gen.rel, gen.content) : diagramState(diagramSource, variantOf(doc));
      if (state === 'fresh') continue;
      const rel = path.relative(pkg.dir, diagramSource).replace(/\\/g, '/');
      issues.push({
        code: 'diagram-stale',
        level: final ? 'error' : 'warning',
        area: doc.type,
        file: rel,
        message:
          state === 'missing'
            ? strings.diagrams.checkMissing(path.basename(diagramSource))
            : strings.diagrams.checkStale(path.basename(diagramSource)),
      });
    }

    for (const err of varIssues) {
      issues.push({
        code: err.code,
        level: 'error',
        area: doc.type,
        file: err.file,
        ...(err.line !== undefined ? { line: err.line } : {}),
        message: err.message,
      });
    }

    for (const err of blockIssues) {
      issues.push({
        code: err.code,
        level: 'error',
        area: doc.type,
        file: err.file,
        ...(err.line !== undefined ? { line: err.line } : {}),
        message: err.message,
      });
    }

    // Rule 9 + Rule 7 (document placeholders/markers elevated when final or doc.status === 'final')
    const lintResult = await lintManual({
      dir: pkg.dir,
      config: pkg.config,
      ast: parsed,
      markdownText: resolvedMarkdown,
      docRelDir: doc.relDir,
      sourceMap: source.sourceMap,
      configRelFile: pkg.configFile,
      docType: documentKind(doc),
    });

    for (const err of lintResult.errors) {
      issues.push({
        code: err.code,
        level: 'error',
        area: doc.type,
        file: err.file,
        ...(err.line !== undefined ? { line: err.line } : {}),
        message: `[${doc.type}] ${err.message}`,
      });
    }

    const elevatePlaceholders = final || doc.status === 'final';
    for (const field of coverGaps(pkg, parsed.cover, holes)) noteHole(field, { document: doc.type }, elevatePlaceholders);
    for (const warn of lintResult.warnings) {
      // The question a missing delivery datum renders as is reported once, below, with where to answer it.
      const origin = originOfWarning(pkg, warn, holes);
      const place = { document: doc.type, file: warn.file, line: warn.line };
      if (warn.code === MARKER_CODES.question && generatedQuestions.has(warn.message)) {
        for (const field of origin?.kind === 'delivery' ? origin.fields : []) {
          undecidedPlaces.set(field, [...(undecidedPlaces.get(field) ?? []), place]);
        }
        continue;
      }
      // A hole that comes from handover.yaml is one datum to fill there, not a defect of each document that prints it.
      if (warn.code === 'template-placeholder' && origin?.kind === 'delivery') {
        for (const field of origin.fields) noteHole(field, place, elevatePlaceholders);
        continue;
      }
      const isPlaceholder =
        isMarkerCode(warn.code) || warn.code === 'template-placeholder';
      issues.push({
        code: warn.code,
        level: isPlaceholder && elevatePlaceholders ? 'error' : 'warning',
        area: doc.type,
        file: warn.file,
        ...(warn.line !== undefined ? { line: warn.line } : {}),
        message: `[${doc.type}] ${warn.message}`,
      });
    }

    // A findings block without the file says "no findings" on its own.
    const written = source.markdown.replace(/<!--[\s\S]*?-->/g, '').replace(/^(`{3,}|~{3,})[\s\S]*?^\1\s*$/gm, '');
    if (/^\s*\[\[HALLAZGOS\b/m.test(written) && !fs.existsSync(path.join(pkg.dir, FINDINGS_FILENAME))) {
      issues.push({
        code: 'findings-missing',
        level: 'warning',
        area: doc.type,
        file: doc.relDir,
        message: cStrings.findingsMissing,
      });
    }

    // Rule 10: references matching /\bH-\d{3,}\b/ that do not exist in findings.yaml
    if (!findingsState.loadFailed) {
      const lines = resolvedMarkdown.split('\n');
      // Findings with a row written by hand (id -> 0-based line).
      const tabledFindings = new Map<string, number>();
      const commentState = { inComment: false };
      let codeFenceChar: string | null = null;
      let codeFenceLen = 0;

      for (let i = 0; i < lines.length; i++) {
        const raw = lines[i];
        const trimmed = raw.trim();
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

        const withoutComments = stripHtmlCommentsLine(raw, commentState);
        if (!withoutComments) {
          continue;
        }

        FINDING_REF_RE.lastIndex = 0;
        let m: RegExpExecArray | null;
        while ((m = FINDING_REF_RE.exec(withoutComments)) !== null) {
          const id = m[0];
          if (trimmed.startsWith('|')) tabledFindings.set(id, i);
          if (!knownFindingIds.has(id)) {
            const loc = source.mapLine(i + 1);
            issues.push({
              code: 'unknown-finding-ref',
              level: 'error',
              area: doc.type,
              file: loc.file,
              ...(loc.line !== undefined ? { line: loc.line } : {}),
              message: cStrings.unknownFindingRef(id),
            });
          }
        }
      }

      // The certificate settles what happens with each open finding: a table with only some of them is out of date.
      const unsettled = findingsState.findings.filter((f) => f.status === 'open' && !tabledFindings.has(f.id)).map((f) => f.id);
      if (doc.type === 'acta-entrega' && tabledFindings.size > 0 && unsettled.length > 0) {
        const loc = source.mapLine(Math.max(...tabledFindings.values()) + 1);
        issues.push({
          code: 'finding-without-agreement',
          level: 'warning',
          area: doc.type,
          file: loc.file,
          ...(loc.line !== undefined ? { line: loc.line } : {}),
          message: cStrings.findingWithoutAgreement(unsettled),
        });
      }
    }
  }

  // What a dependency is for is only missed when a document of the delivery prints it.
  if (pkg.documents.length > 0 && !pkg.documents.some((d) => /\[\[(DEPENDENCIAS|DEPENDENCIES)\s[^\]]*(directas|direct)\b/.test(loadDocumentSource(d.dir, d.relDir)?.markdown ?? ''))) {
    for (let i = issues.length - 1; i >= 0; i--) if (issues[i].code === 'deps-missing-purpose') issues.splice(i, 1);
  }

  // Rule 11: open items in review.yaml
  if (pkg.mode === 'manifest') {
    try {
      const review = loadReviewFile(pkg.dir, locale, repoDir);
      // A decision about a finding is the agent's to apply only while the finding is open and was not kept by the person.
      const openFindings = new Set(findingsState.findings.filter((f) => f.status === 'open').map((f) => f.id));
      const outside = new Set(pkg.excluded.map((d) => d.type));
      const openCount = review.items.filter(
        (item) =>
          item.status === 'open' &&
          !(item.target.document && outside.has(item.target.document)) &&
          (!item.target.finding || (item.decision !== 'person' && openFindings.has(item.target.finding))),
      ).length;
      if (openCount > 0) {
        issues.push({
          code: 'review-open',
          level: final ? 'error' : 'warning',
          area: 'review',
          file: REVIEW_FILENAME,
          message: cStrings.reviewOpen(openCount),
        });
      }
    } catch (err) {
      issues.push({
        code: 'review-invalid',
        level: 'error',
        area: 'review',
        file: REVIEW_FILENAME,
        message: cStrings.reviewInvalid(err instanceof Error ? err.message : String(err)),
      });
    }
  }

  // The certificate prints how each pending finding will be handled: what is not agreed yet is reported once.
  const agreementDocs = pkg.documents.filter((d) => /^\s*\[\[(ACUERDOS_HALLAZGOS|FINDING_AGREEMENTS)\]\]/m.test((loadDocumentSource(d.dir, d.relDir)?.markdown ?? '').replace(/<!--[\s\S]*?-->/g, '')));
  if (agreementDocs.length > 0 && !findingsState.loadFailed) {
    let decisions: ReturnType<typeof readDecisions> = {};
    try {
      decisions = readDecisions(pkg.dir, locale);
    } catch {
      // A broken review.yaml is reported above.
    }
    const open = findingsState.findings.filter((f) => f.status === 'open');
    const undecided = open.filter((f) => !decisions[f.id]).length;
    const undated = open.filter((f) => decisions[f.id] && !decisions[f.id].due).length;
    if (undecided + undated > 0) {
      issues.push({
        code: 'agreement-pending',
        level: final || agreementDocs.some((d) => d.status === 'final') ? 'error' : 'warning',
        area: 'findings',
        file: FINDINGS_FILENAME,
        message: cStrings.agreementPending(undecided, undated, agreementDocs.map((d) => d.title).join(', ')),
      });
    }
  }

  // Rule 13: decisions and optional data that a document prints and nobody took.
  if (manifestDelivery) {
    const levelFor = (docs: ResolvedDocument[]): CheckIssueLevel => (final || docs.some((d) => d.status === 'final') ? 'error' : 'warning');
    for (const [part, docs] of plannedBy) {
      if (partStatus(part, manifestDelivery as PlanSource).missing.length === 0) continue;
      issues.push({
        code: 'plan-undecided',
        level: levelFor(docs),
        area: 'delivery',
        file: pkg.configFile,
        message: cStrings.planUndecided(strings.plan.partNames[part], docs.map((d) => d.title)),
        field: `delivery.plan.${part}`,
      });
    }
    for (const [key, docs] of askedBy) {
      issues.push({
        code: 'delivery-undecided',
        level: levelFor(docs),
        area: 'delivery',
        file: pkg.configFile,
        message: cStrings.deliveryUndecided(strings.plan.deliveryNames[key], key),
        field: `delivery.${key}`,
        places: undecidedPlaces.get(`delivery.${key}`) ?? docs.map((d) => ({ document: d.type })),
      });
    }
  }

  let errors = 0;
  let warnings = 0;
  for (const issue of issues) {
    const fix = fixHintFor(issue, locale);
    if (fix) issue.fix = fix;
    if (issue.level === 'error') {
      errors++;
    } else {
      warnings++;
    }
  }

  return { issues, errors, warnings };
}

export function groupCheckIssues(
  result: CheckResult,
  areaOrder: string[],
): Array<{ area: string; issues: CheckIssue[] }> {
  const byArea = new Map<string, CheckIssue[]>();
  for (const issue of result.issues) {
    const list = byArea.get(issue.area);
    if (list) {
      list.push(issue);
    } else {
      byArea.set(issue.area, [issue]);
    }
  }

  const orderIndex = (area: string) => {
    const idx = areaOrder.indexOf(area);
    return idx === -1 ? areaOrder.length : idx;
  };

  const groups = [...byArea.entries()].map(([area, list]) => {
    const sorted = [...list].sort((a, b) => {
      if (a.level === b.level) return 0;
      return a.level === 'error' ? -1 : 1;
    });
    const hasErrors = sorted.some((i) => i.level === 'error');
    return { area, issues: sorted, hasErrors };
  });

  groups.sort((a, b) => {
    if (a.hasErrors !== b.hasErrors) {
      return a.hasErrors ? -1 : 1;
    }
    const diff = orderIndex(a.area) - orderIndex(b.area);
    if (diff !== 0) return diff;
    return a.area.localeCompare(b.area);
  });

  return groups.map(({ area, issues }) => ({ area, issues }));
}

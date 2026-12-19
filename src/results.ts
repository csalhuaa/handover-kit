import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import type { Locale } from './config.js';
import { getStrings } from './i18n.js';

export const RESULTS_DIRNAME = 'results';
export const RESULT_FORMATS = ['junit', 'vitest', 'jest', 'playwright'] as const;
export type ResultFormat = (typeof RESULT_FORMATS)[number];

const RESULT_SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const storedTestResultSchema = z.object({
  name: z.string().regex(RESULT_SLUG_RE),
  sourceFile: z.string().min(1),
  format: z.enum(RESULT_FORMATS),
  total: z.number().int().nonnegative(),
  passed: z.number().int().nonnegative(),
  failed: z.number().int().nonnegative(),
  skipped: z.number().int().nonnegative(),
  files: z.number().int().nonnegative().optional(),
  durationMs: z.number().int().nonnegative().optional(),
  commit: z.string().min(1),
  dirty: z.boolean(),
  dirtyFiles: z.array(z.string()).max(20).optional(),
  importedAt: z.string().min(1),
});

export type StoredTestResult = z.infer<typeof storedTestResultSchema>;

export interface ParsedTestCounts {
  format: ResultFormat;
  total: number;
  passed: number;
  failed: number;
  skipped: number;
  files?: number;
  durationMs?: number;
}

export class ResultsError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ResultsError';
  }
}

export function isValidResultName(name: string): boolean {
  return RESULT_SLUG_RE.test(name);
}

export function formatResultDate(iso: string, locale: Locale): string {
  let ymd = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!ymd) {
    const parsed = new Date(iso);
    if (!Number.isNaN(parsed.getTime())) {
      ymd = /^(\d{4})-(\d{2})-(\d{2})/.exec(parsed.toISOString());
    }
  }
  if (!ymd) {
    return iso;
  }
  const [, year, month, day] = ymd;
  return locale === 'es' ? `${day}/${month}/${year}` : `${year}-${month}-${day}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseXmlAttributes(rawAttrs: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRe = /([A-Za-z_][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let match: RegExpExecArray | null;
  while ((match = attrRe.exec(rawAttrs)) !== null) {
    attrs[match[1]] = match[2] ?? match[3] ?? '';
  }
  return attrs;
}

function parseNonNegIntAttr(attrs: Record<string, string>, key: string): number | undefined {
  const raw = attrs[key];
  if (raw === undefined || raw.trim() === '') return undefined;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return undefined;
  return Math.round(n);
}

function parseNonNegFloatAttr(attrs: Record<string, string>, key: string): number | undefined {
  const raw = attrs[key];
  if (raw === undefined || raw.trim() === '') return undefined;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return undefined;
  return n;
}

interface JunitSuiteFrame {
  attrs: Record<string, string>;
  hasChildSuite: boolean;
  caseCount: number;
  failureCount: number;
  errorCount: number;
  skippedCount: number;
}

function parseJunitXml(content: string, sourceFile: string, locale: Locale): ParsedTestCounts {
  const stripped = content
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, '')
    .replace(/<\?[\s\S]*?\?>/g, '');

  const tagRe = /<(\/?)(testsuites|testsuite|testcase|failure|error|skipped)\b((?:"[^"]*"|'[^']*'|[^>"'])*)>/gi;
  const stack: JunitSuiteFrame[] = [];
  let seenAnySuite = false;
  let rootTestsuitesAttrs: Record<string, string> | undefined;

  let total = 0;
  let failures = 0;
  let errors = 0;
  let skipped = 0;
  let leafSuites = 0;
  let totalTimeSec = 0;
  let hasTime = false;

  const accumulateLeaf = (frame: JunitSuiteFrame) => {
    leafSuites++;
    const testsAttr = parseNonNegIntAttr(frame.attrs, 'tests');
    const failuresAttr = parseNonNegIntAttr(frame.attrs, 'failures');
    const errorsAttr = parseNonNegIntAttr(frame.attrs, 'errors');
    const skippedAttr = parseNonNegIntAttr(frame.attrs, 'skipped');
    const timeAttr = parseNonNegFloatAttr(frame.attrs, 'time');

    if (testsAttr !== undefined) {
      total += testsAttr;
      failures += failuresAttr ?? frame.failureCount;
      errors += errorsAttr ?? frame.errorCount;
      skipped += skippedAttr ?? frame.skippedCount;
    } else {
      total += frame.caseCount;
      failures += frame.failureCount;
      errors += frame.errorCount;
      skipped += frame.skippedCount;
    }

    if (timeAttr !== undefined) {
      totalTimeSec += timeAttr;
      hasTime = true;
    }
  };

  const accumulateDirectCases = (frame: JunitSuiteFrame) => {
    total += frame.caseCount;
    failures += frame.failureCount;
    errors += frame.errorCount;
    skipped += frame.skippedCount;
  };

  let match: RegExpExecArray | null;
  while ((match = tagRe.exec(stripped)) !== null) {
    const isClosing = match[1] === '/';
    const tagName = match[2].toLowerCase();
    const rawTail = match[3] ?? '';
    const isSelfClosing = !isClosing && rawTail.trimEnd().endsWith('/');
    const attrs = isClosing ? {} : parseXmlAttributes(rawTail);

    if (tagName === 'testsuites') {
      if (!isClosing && !rootTestsuitesAttrs) {
        rootTestsuitesAttrs = attrs;
      }
      continue;
    }

    if (tagName === 'testsuite') {
      if (!isClosing) {
        seenAnySuite = true;
        if (stack.length > 0) {
          stack[stack.length - 1].hasChildSuite = true;
        }
        const frame: JunitSuiteFrame = {
          attrs,
          hasChildSuite: false,
          caseCount: 0,
          failureCount: 0,
          errorCount: 0,
          skippedCount: 0,
        };
        if (isSelfClosing) {
          accumulateLeaf(frame);
        } else {
          stack.push(frame);
        }
      } else {
        const frame = stack.pop();
        if (frame) {
          if (frame.hasChildSuite) {
            accumulateDirectCases(frame);
          } else {
            accumulateLeaf(frame);
          }
        }
      }
      continue;
    }

    const current = stack[stack.length - 1];
    if (!current || isClosing) {
      continue;
    }

    if (tagName === 'testcase') {
      current.caseCount++;
    } else if (tagName === 'failure') {
      current.failureCount++;
    } else if (tagName === 'error') {
      current.errorCount++;
    } else if (tagName === 'skipped') {
      current.skippedCount++;
    }
  }

  // Handle unclosed <testsuite> frames gracefully if XML was slightly truncated
  while (stack.length > 0) {
    const frame = stack.pop()!;
    if (frame.hasChildSuite) {
      accumulateDirectCases(frame);
    } else {
      accumulateLeaf(frame);
    }
  }

  if (!seenAnySuite) {
    if (!rootTestsuitesAttrs) {
      throw new ResultsError(getStrings(locale).results.unsupportedFormat(sourceFile));
    }
    total = parseNonNegIntAttr(rootTestsuitesAttrs, 'tests') ?? 0;
    failures = parseNonNegIntAttr(rootTestsuitesAttrs, 'failures') ?? 0;
    errors = parseNonNegIntAttr(rootTestsuitesAttrs, 'errors') ?? 0;
    skipped = parseNonNegIntAttr(rootTestsuitesAttrs, 'skipped') ?? 0;
    const t = parseNonNegFloatAttr(rootTestsuitesAttrs, 'time');
    if (t !== undefined) {
      totalTimeSec = t;
      hasTime = true;
    }
  }

  const failed = failures + errors;
  const passed = Math.max(0, total - failed - skipped);

  return {
    format: 'junit',
    total,
    passed,
    failed,
    skipped,
    ...(seenAnySuite ? { files: leafSuites } : {}),
    ...(hasTime ? { durationMs: Math.round(totalTimeSec * 1000) } : {}),
  };
}

function countPlaywrightFiles(suites: unknown[]): number {
  const fileSet = new Set<string>();
  const visit = (node: unknown) => {
    if (!isRecord(node)) return;
    if (typeof node.file === 'string' && node.file.trim().length > 0) {
      fileSet.add(node.file);
    }
    if (Array.isArray(node.suites)) {
      for (const child of node.suites) {
        visit(child);
      }
    }
  };
  for (const s of suites) {
    visit(s);
  }
  return fileSet.size > 0 ? fileSet.size : suites.length;
}

function computeSuiteDurationMs(obj: Record<string, unknown>): number | undefined {
  const testResults = obj.testResults;
  if (!Array.isArray(testResults) || testResults.length === 0) {
    return undefined;
  }

  let minStart = Infinity;
  let maxEnd = -Infinity;
  for (const item of testResults) {
    if (!isRecord(item)) continue;
    if (typeof item.startTime === 'number' && Number.isFinite(item.startTime)) {
      minStart = Math.min(minStart, item.startTime);
    }
    if (typeof item.endTime === 'number' && Number.isFinite(item.endTime)) {
      maxEnd = Math.max(maxEnd, item.endTime);
    }
  }

  if (Number.isFinite(minStart) && Number.isFinite(maxEnd) && maxEnd >= minStart) {
    return Math.round(maxEnd - minStart);
  }
  return undefined;
}

function parseJsonResults(content: string, sourceFile: string, locale: Locale): ParsedTestCounts {
  let raw: unknown;
  try {
    raw = JSON.parse(content);
  } catch {
    throw new ResultsError(getStrings(locale).results.unsupportedFormat(sourceFile));
  }

  if (!isRecord(raw)) {
    throw new ResultsError(getStrings(locale).results.unsupportedFormat(sourceFile));
  }

  // Playwright JSON reporter: { stats: { expected, unexpected, skipped, flaky, duration? } }
  if (
    isRecord(raw.stats) &&
    typeof raw.stats.expected === 'number' &&
    typeof raw.stats.unexpected === 'number'
  ) {
    const expected = Math.max(0, Math.round(raw.stats.expected));
    const unexpected = Math.max(0, Math.round(raw.stats.unexpected));
    const skipped =
      typeof raw.stats.skipped === 'number' ? Math.max(0, Math.round(raw.stats.skipped)) : 0;
    const flaky =
      typeof raw.stats.flaky === 'number' ? Math.max(0, Math.round(raw.stats.flaky)) : 0;
    const passed = expected + flaky;
    const failed = unexpected;
    const total = passed + failed + skipped;
    const durationMs =
      typeof raw.stats.duration === 'number' &&
      Number.isFinite(raw.stats.duration) &&
      raw.stats.duration >= 0
        ? Math.round(raw.stats.duration)
        : undefined;
    const files =
      Array.isArray(raw.suites) && raw.suites.length > 0
        ? countPlaywrightFiles(raw.suites)
        : undefined;

    return {
      format: 'playwright',
      total,
      passed,
      failed,
      skipped,
      ...(files !== undefined ? { files } : {}),
      ...(durationMs !== undefined ? { durationMs } : {}),
    };
  }

  // Vitest / Jest JSON reporter: numTotalTests / numPassedTests / numFailedTests / numPendingTests
  if (
    typeof raw.numTotalTests === 'number' &&
    typeof raw.numPassedTests === 'number' &&
    typeof raw.numFailedTests === 'number' &&
    typeof raw.numPendingTests === 'number'
  ) {
    const isJestExplicit =
      'numRuntimeErrorTestSuites' in raw || 'openHandles' in raw || 'wasInterrupted' in raw;
    const format: ResultFormat = isJestExplicit
      ? 'jest'
      : 'numTodoTests' in raw
        ? 'vitest'
        : 'jest';

    const total = Math.max(0, Math.round(raw.numTotalTests));
    const passed = Math.max(0, Math.round(raw.numPassedTests));
    const failed = Math.max(0, Math.round(raw.numFailedTests));
    const pending = Math.max(0, Math.round(raw.numPendingTests));
    const todo =
      typeof raw.numTodoTests === 'number' ? Math.max(0, Math.round(raw.numTodoTests)) : 0;
    const skipped = pending + todo;
    const files =
      typeof raw.numTotalTestSuites === 'number' &&
      Number.isFinite(raw.numTotalTestSuites) &&
      raw.numTotalTestSuites >= 0
        ? Math.round(raw.numTotalTestSuites)
        : undefined;
    const durationMs = computeSuiteDurationMs(raw);

    return {
      format,
      total,
      passed,
      failed,
      skipped,
      ...(files !== undefined ? { files } : {}),
      ...(durationMs !== undefined ? { durationMs } : {}),
    };
  }

  throw new ResultsError(getStrings(locale).results.unsupportedFormat(sourceFile));
}

export function parseTestResults(
  content: string,
  sourceFile: string,
  locale: Locale = 'es',
): ParsedTestCounts {
  const trimmed = content.replace(/^\uFEFF/, '').trimStart();
  if (trimmed.startsWith('<')) {
    return parseJunitXml(trimmed, sourceFile, locale);
  }
  if (trimmed.startsWith('{')) {
    return parseJsonResults(trimmed, sourceFile, locale);
  }
  throw new ResultsError(getStrings(locale).results.unsupportedFormat(sourceFile));
}

export function readGitInfo(
  repoDir: string,
  locale: Locale = 'es',
  excludeDir?: string,
): { commit: string; dirty: boolean; dirtyFiles?: string[] } {
  const resolvedRepo = path.resolve(repoDir);
  try {
    const commit = execFileSync('git', ['rev-parse', 'HEAD'], {
      cwd: resolvedRepo,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
    const statusArgs = ['status', '--porcelain', '--', '.'];
    if (excludeDir) {
      const topLevel = execFileSync('git', ['rev-parse', '--show-toplevel'], {
        cwd: resolvedRepo,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      }).trim();
      const rel = path.relative(topLevel, path.resolve(excludeDir)).replace(/\\/g, '/').replace(/\/+$/, '');
      if (rel && !rel.startsWith('..') && !path.isAbsolute(rel)) {
        const relFromRepo = path
          .relative(resolvedRepo, path.resolve(topLevel, rel))
          .replace(/\\/g, '/')
          .replace(/\/+$/, '');
        if (relFromRepo && !relFromRepo.startsWith('..') && !path.isAbsolute(relFromRepo)) {
          statusArgs.push(`:(exclude)${relFromRepo}`);
        }
      }
    }
    const porcelain = execFileSync('git', statusArgs, {
      cwd: resolvedRepo,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const rawLines = porcelain.split(/\r?\n/).filter((line) => line.length > 0);
    const dirty = rawLines.length > 0;
    const dirtyFiles = dirty ? rawLines.slice(0, 20).map((line) => line.slice(3).trim()) : undefined;
    return {
      commit,
      dirty,
      ...(dirtyFiles ? { dirtyFiles } : {}),
    };
  } catch (err) {
    const details = err instanceof Error ? err.message : String(err);
    throw new ResultsError(getStrings(locale).results.gitRepoError(resolvedRepo, details));
  }
}

export interface ImportTestResultsOptions {
  packageDir: string;
  name: string;
  filePath: string;
  repoDir: string;
  locale?: Locale;
  importedAt?: string;
}

export function importTestResults(
  options: ImportTestResultsOptions,
): { outPath: string; result: StoredTestResult } {
  const locale = options.locale ?? 'es';
  const rStrings = getStrings(locale).results;

  if (!isValidResultName(options.name)) {
    throw new ResultsError(rStrings.invalidSlug(options.name));
  }

  const resolvedFile = path.resolve(options.filePath);
  if (!fs.existsSync(resolvedFile) || !fs.statSync(resolvedFile).isFile()) {
    throw new ResultsError(rStrings.fileNotFound(resolvedFile));
  }

  const content = fs.readFileSync(resolvedFile, 'utf8');
  const sourceFile = path.basename(resolvedFile);
  const counts = parseTestResults(content, sourceFile, locale);
  const git = readGitInfo(options.repoDir, locale, options.packageDir);

  const result: StoredTestResult = {
    name: options.name,
    sourceFile,
    format: counts.format,
    total: counts.total,
    passed: counts.passed,
    failed: counts.failed,
    skipped: counts.skipped,
    ...(counts.files !== undefined ? { files: counts.files } : {}),
    ...(counts.durationMs !== undefined ? { durationMs: counts.durationMs } : {}),
    commit: git.commit,
    dirty: git.dirty,
    ...(git.dirtyFiles && git.dirtyFiles.length > 0 ? { dirtyFiles: git.dirtyFiles } : {}),
    importedAt: options.importedAt ?? new Date().toISOString(),
  };

  const resultsDir = path.join(path.resolve(options.packageDir), RESULTS_DIRNAME);
  fs.mkdirSync(resultsDir, { recursive: true });
  const outPath = path.join(resultsDir, `${options.name}.json`);
  fs.writeFileSync(outPath, `${JSON.stringify(result, null, 2)}\n`, 'utf8');

  return { outPath, result };
}

export function loadAllResults(packageDir: string, locale: Locale = 'es'): StoredTestResult[] {
  const resultsDir = path.join(path.resolve(packageDir), RESULTS_DIRNAME);
  if (!fs.existsSync(resultsDir) || !fs.statSync(resultsDir).isDirectory()) {
    return [];
  }

  const rStrings = getStrings(locale).results;
  const files = fs
    .readdirSync(resultsDir, { withFileTypes: true })
    .filter((e) => e.isFile() && e.name.toLowerCase().endsWith('.json'))
    .map((e) => e.name)
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

  const results: StoredTestResult[] = [];
  for (const name of files) {
    const filePath = path.join(resultsDir, name);
    let raw: unknown;
    try {
      raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new ResultsError(rStrings.invalidStoredFile(filePath, msg));
    }
    const parsed = storedTestResultSchema.safeParse(raw);
    if (!parsed.success) {
      const details = parsed.error.issues
        .map((i) => `${i.path.join('.') || '<root>'}: ${i.message}`)
        .join('; ');
      throw new ResultsError(rStrings.invalidStoredFile(filePath, details));
    }
    results.push(parsed.data);
  }

  return results;
}

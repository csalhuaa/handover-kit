import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import type { Locale } from './config.js';
import { redactCommand } from './facts-util.js';
import { GitRepoError, readGitInfo as readRepoGitInfo } from './git.js';
import { getStrings } from './i18n.js';
import { trackProcess } from './proc.js';

export const RESULTS_DIRNAME = 'results';
export const RESULT_FORMATS = ['junit', 'vitest', 'jest', 'playwright'] as const;
export type ResultFormat = (typeof RESULT_FORMATS)[number];
export const MAX_STORED_FAILURES = 50;
const MAX_FAILURE_MESSAGE_CHARS = 500;

const RESULT_SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const testFailureSchema = z.object({
  suite: z.string(),
  name: z.string(),
  message: z.string(),
});

export type StoredTestFailure = z.infer<typeof testFailureSchema>;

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
  /** Test suites that could not run at all (syntax error, missing module...); each one is counted as a failure. */
  suiteErrors: z.number().int().positive().optional(),
  commit: z.string().min(1),
  dirty: z.boolean(),
  dirtyFiles: z.array(z.string()).max(20).optional(),
  importedAt: z.string().min(1),
  /** How the result was produced: `handover test` ran the command itself; `import` was imported by hand. */
  runner: z.enum(['import', 'handover test']).optional(),
  command: z.string().optional(),
  exitCode: z.number().int().nullable().optional(),
  startedAt: z.string().optional(),
  /** Wall-clock duration of the whole test command (not just the test time in the report). */
  runDurationMs: z.number().int().nonnegative().optional(),
  /** Up to 50 failure details (message trimmed to 500 chars and redacted). */
  failures: z.array(testFailureSchema).optional(),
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
  suiteErrors?: number;
  failures?: StoredTestFailure[];
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number.parseInt(dec, 10)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function normalizeFailureMessage(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const redacted = redactCommand(trimmed);
  return redacted.length > MAX_FAILURE_MESSAGE_CHARS
    ? redacted.slice(0, MAX_FAILURE_MESSAGE_CHARS)
    : redacted;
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
  const cdataBlocks: string[] = [];
  const stripped = content
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_, body: string) => {
      const idx = cdataBlocks.length;
      cdataBlocks.push(body);
      return `\u0000CDATA_${idx}\u0000`;
    })
    .replace(/<\?[\s\S]*?\?>/g, '');
  const restoreCdata = (text: string): string =>
    text.replace(/\u0000CDATA_(\d+)\u0000/g, (_, idx: string) => cdataBlocks[Number(idx)] ?? '');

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
  const failureDetails: StoredTestFailure[] = [];
  let currentTestCase: { suite: string; name: string } | null = null;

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
    if (!current) {
      continue;
    }

    if (tagName === 'testcase') {
      if (isClosing) {
        currentTestCase = null;
      } else {
        current.caseCount++;
        const suiteName = attrs.classname ?? current.attrs.name ?? '';
        currentTestCase = isSelfClosing
          ? null
          : { suite: decodeXmlEntities(suiteName), name: decodeXmlEntities(attrs.name ?? '') };
      }
    } else if (!isClosing && (tagName === 'failure' || tagName === 'error')) {
      if (tagName === 'failure') current.failureCount++;
      else current.errorCount++;
      if (failureDetails.length < MAX_STORED_FAILURES) {
        let msg = attrs.message ? decodeXmlEntities(attrs.message) : '';
        if (!msg && !isSelfClosing) {
          const closeIdx = stripped.indexOf(`</`, match.index + match[0].length);
          if (closeIdx !== -1) {
            msg = decodeXmlEntities(restoreCdata(stripped.slice(match.index + match[0].length, closeIdx)));
          }
        }
        failureDetails.push({
          suite: currentTestCase?.suite ?? decodeXmlEntities(current.attrs.name ?? ''),
          name: currentTestCase?.name ?? '',
          message: normalizeFailureMessage(msg || tagName),
        });
      }
    } else if (!isClosing && tagName === 'skipped') {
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
    ...(failureDetails.length > 0 ? { failures: failureDetails } : {}),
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

/** Counts Jest/Vitest suites that failed to load: no assertions at all plus an error message (a bare failed status is not enough). */
function countBrokenSuites(raw: Record<string, unknown>): number {
  let fromResults = 0;
  if (Array.isArray(raw.testResults)) {
    for (const item of raw.testResults) {
      if (!isRecord(item)) continue;
      const assertions = Array.isArray(item.assertionResults) ? item.assertionResults.length : 0;
      if (assertions > 0) continue;
      const hasExecError = isRecord(item.testExecError) || item.testExecError === true;
      const hasMessage = typeof item.message === 'string' && item.message.trim() !== '';
      const hasFailure = typeof item.failureMessage === 'string' && item.failureMessage.trim() !== '';
      if (hasExecError || hasFailure || (hasMessage && item.status !== 'passed')) {
        fromResults++;
      }
    }
  }
  const runtime =
    typeof raw.numRuntimeErrorTestSuites === 'number' && raw.numRuntimeErrorTestSuites > 0
      ? Math.round(raw.numRuntimeErrorTestSuites)
      : 0;
  return Math.max(fromResults, runtime);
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

    const failureDetails: StoredTestFailure[] = [];
    const visitPwSuite = (node: unknown, parentTitles: string[]) => {
      if (failureDetails.length >= MAX_STORED_FAILURES || !isRecord(node)) return;
      const ownTitle =
        typeof node.title === 'string' && node.title.trim()
          ? node.title.trim()
          : typeof node.file === 'string' && node.file.trim()
            ? node.file.trim()
            : '';
      const nextTitles = ownTitle ? [...parentTitles, ownTitle] : parentTitles;
      if (Array.isArray(node.specs)) {
        for (const spec of node.specs) {
          if (failureDetails.length >= MAX_STORED_FAILURES || !isRecord(spec)) break;
          const tests = Array.isArray(spec.tests) ? spec.tests : [];
          for (const test of tests) {
            if (failureDetails.length >= MAX_STORED_FAILURES || !isRecord(test)) break;
            const results = Array.isArray(test.results) ? test.results : [];
            const failedResult = results.find(
              (r) =>
                isRecord(r) &&
                (r.status === 'failed' || r.status === 'timedOut' || r.status === 'interrupted'),
            );
            const isUnexpected = test.status === 'unexpected' || (!test.status && Boolean(failedResult));
            if (!isUnexpected) continue;
            let rawMsg = '';
            if (isRecord(failedResult)) {
              if (isRecord(failedResult.error) && typeof failedResult.error.message === 'string') {
                rawMsg = failedResult.error.message;
              } else if (Array.isArray(failedResult.errors)) {
                const firstErr = failedResult.errors.find((e) => isRecord(e) && typeof e.message === 'string');
                if (isRecord(firstErr) && typeof firstErr.message === 'string') rawMsg = firstErr.message;
              } else if (isRecord(failedResult.error) && typeof failedResult.error.stack === 'string') {
                rawMsg = failedResult.error.stack;
              }
            }
            const suiteLabel =
              nextTitles.join(' > ') || (typeof spec.file === 'string' ? spec.file : '');
            failureDetails.push({
              suite: suiteLabel,
              name: typeof spec.title === 'string' ? spec.title : '',
              message: normalizeFailureMessage(rawMsg || 'unexpected'),
            });
          }
        }
      }
      if (Array.isArray(node.suites)) {
        for (const child of node.suites) {
          visitPwSuite(child, nextTitles);
        }
      }
    };
    if (Array.isArray(raw.suites)) {
      for (const s of raw.suites) visitPwSuite(s, []);
    }

    return {
      format: 'playwright',
      total,
      passed,
      failed,
      skipped,
      ...(files !== undefined ? { files } : {}),
      ...(durationMs !== undefined ? { durationMs } : {}),
      ...(failureDetails.length > 0 ? { failures: failureDetails } : {}),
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

    const suiteErrors = countBrokenSuites(raw);
    const total = Math.max(0, Math.round(raw.numTotalTests)) + suiteErrors;
    const passed = Math.max(0, Math.round(raw.numPassedTests));
    const failed = Math.max(0, Math.round(raw.numFailedTests)) + suiteErrors;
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

    const failureDetails: StoredTestFailure[] = [];
    if (Array.isArray(raw.testResults)) {
      for (const item of raw.testResults) {
        if (failureDetails.length >= MAX_STORED_FAILURES || !isRecord(item)) break;
        const suiteName = typeof item.name === 'string' ? item.name : '';
        const assertions = Array.isArray(item.assertionResults) ? item.assertionResults : [];
        let foundAssertionFailure = false;
        for (const a of assertions) {
          if (failureDetails.length >= MAX_STORED_FAILURES || !isRecord(a)) break;
          if (a.status !== 'failed') continue;
          foundAssertionFailure = true;
          const testName =
            typeof a.fullName === 'string' && a.fullName.trim()
              ? a.fullName.trim()
              : typeof a.title === 'string'
                ? a.title
                : '';
          const msg = Array.isArray(a.failureMessages)
            ? a.failureMessages.filter((m): m is string => typeof m === 'string').join('\n')
            : typeof a.failureMessage === 'string'
              ? a.failureMessage
              : '';
          failureDetails.push({
            suite: suiteName,
            name: testName,
            message: normalizeFailureMessage(msg || 'failed'),
          });
        }
        if (
          !foundAssertionFailure &&
          assertions.length === 0 &&
          failureDetails.length < MAX_STORED_FAILURES
        ) {
          const hasExecError = isRecord(item.testExecError) || item.testExecError === true;
          const msg =
            typeof item.message === 'string' && item.message.trim()
              ? item.message
              : typeof item.failureMessage === 'string' && item.failureMessage.trim()
                ? item.failureMessage
                : '';
          if (hasExecError || (msg && item.status !== 'passed')) {
            failureDetails.push({
              suite: suiteName,
              name: suiteName,
              message: normalizeFailureMessage(msg || 'Suite failed to load'),
            });
          }
        }
      }
    }

    return {
      format,
      total,
      passed,
      failed,
      skipped,
      ...(files !== undefined ? { files } : {}),
      ...(durationMs !== undefined ? { durationMs } : {}),
      ...(suiteErrors > 0 ? { suiteErrors } : {}),
      ...(failureDetails.length > 0 ? { failures: failureDetails } : {}),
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
  try {
    return readRepoGitInfo(repoDir, locale, excludeDir);
  } catch (err) {
    if (err instanceof GitRepoError) {
      throw new ResultsError(err.message);
    }
    throw err;
  }
}

const GLOB_CHARS = /[*?]/;

function globToRegExp(pattern: string): RegExp {
  let re = '';
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === '*') {
      if (pattern[i + 1] === '*') {
        i++;
        if (pattern[i + 1] === '/') {
          i++;
          re += '(?:.*/)?';
        } else {
          re += '.*';
        }
      } else {
        re += '[^/]*';
      }
    } else if (c === '?') {
      re += '[^/]';
    } else {
      re += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
    }
  }
  return new RegExp(`^${re}$`);
}

function walkFiles(dir: string): string[] {
  const out: string[] = [];
  let entries: fs.Dirent[] = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walkFiles(full));
    else if (e.isFile()) out.push(full);
  }
  return out;
}

/**
 * Resolves a report specification to files: a plain file, a directory (every `.xml` file below it,
 * for example Gradle's build/test-results/<task>/TEST-*.xml) or a glob (`*`, `?`, `**`).
 * Returns absolute paths, sorted; an empty list when nothing matches.
 */
export function resolveReportFiles(spec: string, cwd: string = process.cwd()): string[] {
  const abs = path.resolve(cwd, spec);
  if (!GLOB_CHARS.test(spec)) {
    try {
      const st = fs.statSync(abs);
      if (st.isFile()) return [abs];
      if (st.isDirectory()) {
        return walkFiles(abs).filter((f) => f.toLowerCase().endsWith('.xml')).sort();
      }
    } catch {
      // not found
    }
    return [];
  }
  const norm = abs.replace(/\\/g, '/');
  const parts = norm.split('/');
  const firstGlob = parts.findIndex((seg) => GLOB_CHARS.test(seg));
  const baseDir = parts.slice(0, firstGlob).join('/') || '/';
  const rest = parts.slice(firstGlob).join('/');
  const re = globToRegExp(rest);
  return walkFiles(baseDir.length === 2 && baseDir.endsWith(':') ? `${baseDir}/` : baseDir)
    .filter((f) => re.test(path.relative(baseDir, f).replace(/\\/g, '/')))
    .sort();
}

/** Parses one or several report files; several JUnit files are aggregated (counts summed, files = number of suites). */
export function parseTestResultFiles(files: string[], label: string, locale: Locale = 'es'): ParsedTestCounts {
  if (files.length === 1) return parseTestResults(fs.readFileSync(files[0], 'utf8'), label, locale);
  const parts = files.map((f) => parseTestResults(fs.readFileSync(f, 'utf8'), path.basename(f), locale));
  if (parts.some((c) => c.format !== 'junit')) {
    throw new ResultsError(getStrings(locale).results.unsupportedFormat(label));
  }
  const sum = (pick: (c: ParsedTestCounts) => number | undefined): number =>
    parts.reduce((n, c) => n + (pick(c) ?? 0), 0);
  const hasTime = parts.some((c) => c.durationMs !== undefined);
  const suiteErrors = sum((c) => c.suiteErrors);
  const failures: StoredTestFailure[] = [];
  for (const part of parts) {
    if (!part.failures) continue;
    for (const f of part.failures) {
      if (failures.length >= MAX_STORED_FAILURES) break;
      failures.push(f);
    }
  }
  return {
    format: 'junit',
    total: sum((c) => c.total),
    passed: sum((c) => c.passed),
    failed: sum((c) => c.failed),
    skipped: sum((c) => c.skipped),
    files: sum((c) => c.files),
    ...(hasTime ? { durationMs: sum((c) => c.durationMs) } : {}),
    ...(suiteErrors > 0 ? { suiteErrors } : {}),
    ...(failures.length > 0 ? { failures } : {}),
  };
}

export interface ImportTestResultsOptions {
  packageDir: string;
  name: string;
  /** Report file, directory of JUnit XML files, or glob (relative paths resolve against the current directory). */
  filePath: string;
  /** Already resolved report files (skips resolving `filePath`; used by `handover test` after the freshness check). */
  files?: string[];
  repoDir: string;
  locale?: Locale;
  importedAt?: string;
  /** Attribute the results to this commit instead of the repository HEAD. */
  commit?: string;
  /** Git state already read by the caller (for example before running the tests). */
  git?: { commit: string; dirty: boolean; dirtyFiles?: string[] };
  /** Provenance of a result produced by `handover test`. */
  run?: {
    command: string;
    exitCode: number | null;
    startedAt: string;
    durationMs: number;
  };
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
  const reportFiles = options.files ?? resolveReportFiles(options.filePath);
  if (reportFiles.length === 0) {
    throw new ResultsError(rStrings.fileNotFound(resolvedFile));
  }
  const isSingleFile = reportFiles.length === 1 && !GLOB_CHARS.test(options.filePath) && reportFiles[0] === resolvedFile;
  const sourceFile = isSingleFile
    ? path.basename(resolvedFile)
    : `${path.basename(resolvedFile) || resolvedFile}${GLOB_CHARS.test(options.filePath) ? '' : '/'} (${reportFiles.length} files)`;
  const counts = parseTestResultFiles(reportFiles, sourceFile, locale);
  let git: { commit: string; dirty: boolean; dirtyFiles?: string[] };
  if (options.git) {
    git = options.git;
  } else if (options.commit) {
    let full: string | null = null;
    if (!options.commit.startsWith('-')) {
      try {
        full = execFileSync('git', ['rev-parse', '--verify', `${options.commit}^{commit}`], {
          cwd: path.resolve(options.repoDir),
          encoding: 'utf8',
          stdio: ['ignore', 'pipe', 'ignore'],
        }).trim();
      } catch {
        full = null;
      }
    }
    if (!full) throw new ResultsError(rStrings.commitNotFound(options.commit, options.repoDir));
    git = { commit: full, dirty: false };
  } else {
    git = readGitInfo(options.repoDir, locale, options.packageDir);
  }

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
    ...(counts.suiteErrors ? { suiteErrors: counts.suiteErrors } : {}),
    commit: git.commit,
    dirty: git.dirty,
    ...(git.dirtyFiles && git.dirtyFiles.length > 0 ? { dirtyFiles: git.dirtyFiles } : {}),
    importedAt: options.importedAt ?? new Date().toISOString(),
    runner: options.run ? 'handover test' : 'import',
    ...(options.run
      ? {
          command: options.run.command,
          exitCode: options.run.exitCode,
          startedAt: options.run.startedAt,
          runDurationMs: Math.max(0, Math.round(options.run.durationMs)),
        }
      : {}),
    ...(counts.failures && counts.failures.length > 0
      ? { failures: counts.failures.slice(0, MAX_STORED_FAILURES) }
      : {}),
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

export interface RunTestCommandOptions {
  packageDir: string;
  name: string;
  /** Test command and its arguments (everything after `--`). */
  command: string[];
  /** Report written by the command (JUnit, Vitest JSON, Jest JSON or Playwright JSON); relative to `cwd`. */
  report: string;
  repoDir: string;
  /** Working directory of the command (default: the repository root). */
  cwd?: string;
  allowDirty?: boolean;
  locale?: Locale;
  /** Called with the command line right before it starts. */
  onStart?: (commandLine: string, cwd: string) => void;
  /** Called with warnings (for example stale report files that were ignored). */
  onWarn?: (message: string) => void;
}

export interface RunTestCommandResult {
  outPath: string;
  result: StoredTestResult;
  exitCode: number | null;
  commandLine: string;
}

function quoteShellArg(arg: string): string {
  if (arg !== '' && !/[\s"'`$&|<>^;()]/.test(arg)) return arg;
  return `"${arg.replace(/"/g, '\\"')}"`;
}

export function formatCommandLine(command: string[]): string {
  // A single argument is already a complete shell command line ("pnpm build && pnpm test").
  if (command.length === 1) return command[0];
  return command.map(quoteShellArg).join(' ');
}

/** Resolves `file` to an executable on Windows using PATH and PATHEXT (Node cannot run `pnpm` without the shim extension). */
export function resolveWindowsExecutable(file: string, cwd: string, env: NodeJS.ProcessEnv = process.env): string {
  const exts = (env.PATHEXT ?? '.COM;.EXE;.BAT;.CMD').split(';').filter(Boolean);
  const hasExt = exts.some((e) => file.toLowerCase().endsWith(e.toLowerCase()));
  const hasDir = /[\\/]/.test(file);
  const dirs = hasDir ? [''] : (env.PATH ?? env.Path ?? '').split(';').filter(Boolean);
  const names = hasExt ? [file, ...exts.map((e) => file + e)] : exts.map((e) => file + e);
  for (const dir of dirs) {
    for (const name of names) {
      const candidate = path.resolve(cwd, dir, name);
      try {
        if (fs.statSync(candidate).isFile()) return candidate;
      } catch {
        // keep looking
      }
    }
  }
  return file;
}

const CMD_META = /([()\][%!^"`<>&|;, *?])/g;

function cmdEscapeMeta(arg: string, twice: boolean): string {
  let out = arg.replace(CMD_META, '^$1');
  if (twice) out = out.replace(CMD_META, '^$1');
  return out;
}

/**
 * Escapes one argument for cmd.exe running a .cmd/.bat shim: first as a CommandLineToArgvW argument
 * (so the target program receives it intact), then with ^ before every cmd metacharacter so cmd.exe
 * does not interpret it. Shims under node_modules/.bin re-expand their arguments, hence the second pass.
 */
export function escapeCmdArgument(arg: string, twice: boolean): string {
  let out = `${arg}`;
  out = out.replace(/(\\*)"/g, '$1$1\\"');
  out = out.replace(/(\\*)$/, '$1$1');
  out = `"${out}"`;
  return cmdEscapeMeta(out, twice);
}

/** Builds the spawn call for an argv without ever handing it to a shell to parse. */
export function buildSpawnPlan(
  argv: string[],
  cwd: string,
  platform: NodeJS.Platform = process.platform,
  env: NodeJS.ProcessEnv = process.env,
): { file: string; args: string[]; verbatim: boolean } {
  if (platform !== 'win32') return { file: argv[0], args: argv.slice(1), verbatim: false };
  const exe = resolveWindowsExecutable(argv[0], cwd, env);
  if (!/\.(cmd|bat)$/i.test(exe)) return { file: exe, args: argv.slice(1), verbatim: false };
  const twice = /node_modules[\\/]\.bin[\\/][^\\/]+\.(cmd|bat)$/i.test(exe);
  const normalized = path.normalize(exe);
  const line = [cmdEscapeMeta(normalized, false), ...argv.slice(1).map((a) => escapeCmdArgument(a, twice))].join(' ');
  return {
    file: env.ComSpec ?? process.env.ComSpec ?? 'cmd.exe',
    args: ['/d', '/s', '/c', `"${line}"`],
    verbatim: true,
  };
}

export function runCommand(command: string[], cwd: string): Promise<{ exitCode: number | null; error?: Error }> {
  return new Promise((resolve) => {
    // A single argument is a complete shell command line ("pnpm build && pnpm test"), run by the shell on purpose.
    // Several arguments are an argv: never go through a shell, so $VAR, backticks and ; & | stay literal.
    const child =
      command.length === 1
        ? spawn(command[0], { cwd, shell: true, stdio: 'inherit' })
        : (() => {
            const plan = buildSpawnPlan(command, cwd);
            return spawn(plan.file, plan.args, {
              cwd,
              shell: false,
              stdio: 'inherit',
              windowsVerbatimArguments: plan.verbatim,
            });
          })();
    // Tracked: if handover is interrupted, the command's whole tree is stopped with it.
    const untrack = trackProcess(child.pid);
    child.on('error', (error) => {
      untrack();
      resolve({ exitCode: null, error });
    });
    child.on('close', (code) => {
      untrack();
      resolve({ exitCode: code });
    });
  });
}

/**
 * Runs the project's test command itself so the result has real provenance: it refuses a dirty tree
 * (unless allowed), runs the command streaming its output, and imports the report it wrote at HEAD.
 * A non-zero exit is allowed: failing tests are still results.
 */
export async function runTestCommand(options: RunTestCommandOptions): Promise<RunTestCommandResult> {
  const locale = options.locale ?? 'es';
  const rStrings = getStrings(locale).results;

  if (!isValidResultName(options.name)) {
    throw new ResultsError(rStrings.invalidSlug(options.name));
  }
  if (options.command.length === 0) throw new ResultsError(rStrings.testCommandRequired);
  if (!options.report) throw new ResultsError(rStrings.testReportRequired);

  const repoDir = path.resolve(options.repoDir);
  const git = readGitInfo(repoDir, locale, options.packageDir);
  if (git.dirty && !options.allowDirty) {
    throw new ResultsError(rStrings.testDirtyTree(git.dirtyFiles ?? []));
  }

  const cwd = path.resolve(options.cwd ?? repoDir);
  const reportPath = path.resolve(cwd, options.report);
  const commandLine = formatCommandLine(options.command);
  options.onStart?.(commandLine, cwd);

  if (!GLOB_CHARS.test(options.report)) fs.mkdirSync(path.dirname(reportPath), { recursive: true });

  const started = Date.now();
  const startedAt = new Date(started).toISOString();
  const run = await runCommand(options.command, cwd);
  if (run.error) throw new ResultsError(rStrings.testSpawnError(run.error.message));
  const durationMs = Date.now() - started;

  // Only reports written by this run count: a stale file from an earlier run is not evidence.
  const found = resolveReportFiles(options.report, cwd);
  const fresh = found.filter((f) => fs.statSync(f).mtimeMs >= started - 2000);
  if (fresh.length === 0) throw new ResultsError(rStrings.testReportMissing(reportPath, run.exitCode, cwd));
  if (fresh.length < found.length) {
    options.onWarn?.(rStrings.testStaleReportsIgnored(found.length - fresh.length, reportPath));
  }

  const after = readGitInfo(repoDir, locale).commit;
  if (after !== git.commit) {
    throw new ResultsError(rStrings.testHeadChanged(git.commit.slice(0, 7), after.slice(0, 7)));
  }

  const { outPath, result } = importTestResults({
    packageDir: options.packageDir,
    name: options.name,
    filePath: reportPath,
    files: fresh,
    repoDir,
    locale,
    git,
    run: { command: commandLine, exitCode: run.exitCode, startedAt, durationMs },
  });
  return { outPath, result, exitCode: run.exitCode, commandLine };
}

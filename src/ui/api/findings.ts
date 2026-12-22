import { execFile } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import YAML, { isMap, isNode, isSeq, LineCounter, Scalar, YAMLMap } from 'yaml';
import { z } from 'zod';
import type { Locale } from '../../config.js';
import {
  createFindingSchema,
  FINDING_STATUSES,
  FINDINGS_FILENAME,
  FindingsError,
  loadFindings,
  type Finding,
} from '../../findings.js';
import { getStrings } from '../../i18n.js';
import type { LoadedPackage } from '../../manifest.js';
import { normalizeEtag, sha256Text } from '../../review.js';
import type { ApiError, FindingsResponse, FindingView } from '../contract.js';

const execFileAsync = promisify(execFile);
const GIT_TIMEOUT_MS = 10_000;

export interface FindingsHttpResult {
  status: number;
  etag?: string;
  body: unknown;
}

function isSafeGitRef(ref: string): boolean {
  const trimmed = ref.trim();
  return trimmed.length > 0 && !trimmed.startsWith('-') && !/\s/.test(trimmed);
}

async function runGit(
  repoDir: string,
  args: string[],
): Promise<{ ok: true; stdout: string } | { ok: false; code?: number | string }> {
  try {
    const { stdout } = await execFileAsync('git', args, {
      cwd: repoDir,
      encoding: 'utf8',
      timeout: GIT_TIMEOUT_MS,
      windowsHide: true,
    });
    return { ok: true, stdout: stdout.trim() };
  } catch (err) {
    const e = err as { code?: number | string };
    return { ok: false, code: e.code };
  }
}

async function resolveDeliveryGit(
  repoDir: string,
  deliveredCommit: string | null,
): Promise<{ isGitRepo: boolean; deliveredFullSha: string | null }> {
  if (!deliveredCommit || !isSafeGitRef(deliveredCommit)) {
    return { isGitRepo: false, deliveredFullSha: null };
  }
  if (!fs.existsSync(repoDir) || !fs.statSync(repoDir).isDirectory()) {
    return { isGitRepo: false, deliveredFullSha: null };
  }
  const inside = await runGit(repoDir, ['rev-parse', '--is-inside-work-tree']);
  if (!inside.ok || inside.stdout !== 'true') {
    return { isGitRepo: false, deliveredFullSha: null };
  }
  const resolved = await runGit(repoDir, ['rev-parse', '--verify', `${deliveredCommit}^{commit}`]);
  if (!resolved.ok || !resolved.stdout) {
    return { isGitRepo: true, deliveredFullSha: null };
  }
  return { isGitRepo: true, deliveredFullSha: resolved.stdout.toLowerCase() };
}

async function isFixCommitIncluded(
  repoDir: string,
  git: { isGitRepo: boolean; deliveredFullSha: string | null },
  fixCommit: string | null,
): Promise<boolean | null> {
  if (!fixCommit || !git.isGitRepo || !git.deliveredFullSha) {
    return null;
  }
  if (!isSafeGitRef(fixCommit)) {
    return false;
  }
  const exists = await runGit(repoDir, ['cat-file', '-e', `${fixCommit}^{commit}`]);
  if (!exists.ok) {
    return false;
  }
  const anc = await runGit(repoDir, ['merge-base', '--is-ancestor', fixCommit, git.deliveredFullSha]);
  if (anc.ok) {
    return true;
  }
  return false;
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

function extractFindingIdLines(content: string): Map<string, number> {
  const map = new Map<string, number>();
  try {
    const lineCounter = new LineCounter();
    const doc = YAML.parseDocument(content, { lineCounter });
    if (isSeq(doc.contents)) {
      doc.contents.items.forEach((item, idx) => {
        if (isMap(item)) {
          const id = item.get('id');
          if (typeof id === 'string') {
            const line = getLineForPath(doc, lineCounter, [idx, 'id']);
            if (line !== undefined) {
              map.set(id, line);
            }
          }
        }
      });
    }
  } catch {
    // Ignore line extraction errors; loadFindings reports parse errors.
  }
  return map;
}

async function toFindingView(
  f: Finding,
  lineNumbers: Map<string, number>,
  repoDir: string,
  git: { isGitRepo: boolean; deliveredFullSha: string | null },
): Promise<FindingView> {
  const fixCommit = f.fix?.commit ?? null;
  const fixIncluded = await isFixCommitIncluded(repoDir, git, fixCommit);
  return {
    id: f.id,
    title: f.title,
    severity: f.severity,
    status: f.status,
    area: f.where ?? null,
    description: null,
    fixCommit,
    fixIncluded,
    verified: f.verified ? { date: f.verified.date, method: f.verified.method } : null,
    note: f.note ?? null,
    line: lineNumbers.get(f.id) ?? null,
  };
}

function writeFindingsAtomic(filePath: string, content: string): string {
  const dir = path.dirname(filePath);
  const tmpPath = path.join(dir, `.findings.${process.pid}.${randomBytes(6).toString('hex')}.tmp`);
  try {
    fs.writeFileSync(tmpPath, content, 'utf8');
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // ignore cleanup failure
    }
    throw err;
  }
  return sha256Text(content);
}

function createFindingUpdateSchema(locale: Locale) {
  const v = getStrings(locale).findings.validation;
  return z
    .object({
      status: z.enum(FINDING_STATUSES).optional(),
      note: z.string().nullable().optional(),
      fixCommit: z
        .string({
          error: (issue) => (issue.input === undefined ? undefined : v.commitMustBeQuoted),
        })
        .nullable()
        .optional(),
    })
    .strict();
}

export async function getFindingsResponse(
  pkg: LoadedPackage,
  repoDir: string,
): Promise<FindingsHttpResult> {
  const locale = pkg.config.locale;
  const findingsPath = path.join(pkg.dir, FINDINGS_FILENAME);
  if (!fs.existsSync(findingsPath)) {
    const body: FindingsResponse = { findings: [], etag: null };
    return { status: 200, body };
  }

  const buf = fs.readFileSync(findingsPath);
  const etag = createHash('sha256').update(buf).digest('hex');
  const content = buf.toString('utf8');

  let findings: Finding[];
  try {
    findings = loadFindings(findingsPath, locale);
  } catch (err) {
    if (err instanceof FindingsError) {
      return { status: 400, body: { error: err.message } satisfies ApiError };
    }
    throw err;
  }

  const lineNumbers = extractFindingIdLines(content);
  const deliveredCommit = pkg.manifest?.delivery.source?.commit ?? null;
  const git = await resolveDeliveryGit(repoDir, deliveredCommit);
  const views = await Promise.all(
    findings.map((f) => toFindingView(f, lineNumbers, repoDir, git)),
  );

  const body: FindingsResponse = { findings: views, etag };
  return { status: 200, etag, body };
}

export async function patchFindingResponse(options: {
  pkg: LoadedPackage;
  repoDir: string;
  id: string;
  payload: unknown;
  ifMatchHeader: string | undefined;
}): Promise<FindingsHttpResult> {
  const { pkg, repoDir, id, payload, ifMatchHeader } = options;
  const locale = pkg.config.locale;
  const ui = getStrings(locale).ui;
  const v = getStrings(locale).findings.validation;

  const findingsPath = path.join(pkg.dir, FINDINGS_FILENAME);
  if (!fs.existsSync(findingsPath)) {
    return { status: 404, body: { error: ui.findingsNotFound(id) } satisfies ApiError };
  }

  const buf = fs.readFileSync(findingsPath);
  const currentEtag = createHash('sha256').update(buf).digest('hex');
  const content = buf.toString('utf8');

  const deliveredCommit = pkg.manifest?.delivery.source?.commit ?? null;
  const git = await resolveDeliveryGit(repoDir, deliveredCommit);

  const normalizedIfMatch = normalizeEtag(ifMatchHeader);
  if (!normalizedIfMatch || normalizedIfMatch !== currentEtag) {
    let currentViews: FindingView[] = [];
    try {
      const currentFindings = loadFindings(findingsPath, locale);
      const lineNumbers = extractFindingIdLines(content);
      currentViews = await Promise.all(
        currentFindings.map((f) => toFindingView(f, lineNumbers, repoDir, git)),
      );
    } catch {
      currentViews = [];
    }
    const body: ApiError = {
      error: ui.findingsConflict,
      current: currentViews,
      etag: currentEtag,
    };
    return { status: 409, etag: currentEtag, body };
  }

  const parsedUpdate = createFindingUpdateSchema(locale).safeParse(payload);
  if (!parsedUpdate.success) {
    const details = parsedUpdate.error.issues
      .map((i) => `${i.path.join('.') || '<root>'}: ${i.message}`)
      .join('; ');
    return { status: 400, body: { error: ui.findingsInvalidBody(details) } satisfies ApiError };
  }
  const update = parsedUpdate.data;

  const lineCounter = new LineCounter();
  const doc = YAML.parseDocument(content, { lineCounter });
  if (doc.errors.length > 0) {
    const first = doc.errors[0];
    const line = first.linePos?.[0]?.line;
    return {
      status: 400,
      body: { error: v.yamlParseError(first.message, line) } satisfies ApiError,
    };
  }
  if (doc.contents === null) {
    return { status: 404, body: { error: ui.findingsNotFound(id) } satisfies ApiError };
  }
  if (!isSeq(doc.contents)) {
    return { status: 400, body: { error: v.mustBeSequence } satisfies ApiError };
  }

  const idx = doc.contents.items.findIndex((_, i) => doc.getIn([i, 'id']) === id);
  if (idx === -1) {
    return { status: 404, body: { error: ui.findingsNotFound(id) } satisfies ApiError };
  }

  if (update.status !== undefined) {
    doc.setIn([idx, 'status'], update.status);
  }

  if (update.note !== undefined) {
    if (update.note === null) {
      doc.deleteIn([idx, 'note']);
    } else {
      doc.setIn([idx, 'note'], update.note);
    }
  }

  if (update.fixCommit !== undefined) {
    if (update.fixCommit === null) {
      if (doc.hasIn([idx, 'fix'])) {
        doc.deleteIn([idx, 'fix', 'commit']);
        const fixNode = doc.getIn([idx, 'fix'], true);
        if (isMap(fixNode) && fixNode.items.length === 0) {
          doc.deleteIn([idx, 'fix']);
        }
      }
    } else {
      const existingFix = doc.getIn([idx, 'fix'], true);
      if (!isMap(existingFix)) {
        doc.setIn([idx, 'fix'], new YAMLMap());
      }
      const existingCommit = doc.getIn([idx, 'fix', 'commit'], true);
      const commitScalar = new Scalar(update.fixCommit);
      commitScalar.type = Scalar.QUOTE_DOUBLE;
      if (isNode(existingCommit) && existingCommit.comment) {
        commitScalar.comment = existingCommit.comment;
      }
      doc.setIn([idx, 'fix', 'commit'], commitScalar);
    }
  }

  const updatedListRaw = doc.toJS();
  if (!Array.isArray(updatedListRaw)) {
    return { status: 400, body: { error: v.mustBeSequence } satisfies ApiError };
  }

  const validated = createFindingSchema(locale).safeParse(updatedListRaw[idx]);
  if (!validated.success) {
    const details = validated.error.issues
      .map((i) => `${i.path.join('.') || '<root>'}: ${i.message}`)
      .join('; ');
    return { status: 400, body: { error: ui.findingsInvalidBody(details) } satisfies ApiError };
  }

  const nextContent = doc.toString({ lineWidth: 0 });
  const newEtag = writeFindingsAtomic(findingsPath, nextContent);
  const newLines = extractFindingIdLines(nextContent);
  const view = await toFindingView(validated.data, newLines, repoDir, git);

  return { status: 200, etag: newEtag, body: view };
}

export interface NewFindingInput {
  title: string;
  severity: Finding['severity'];
  where: string;
  /** ISO date (YYYY-MM-DD). */
  date: string;
  by?: string;
  note?: string;
}

export class FindingAppendError extends Error {}

/** Appends an open finding with the next free id (H-###), keeping the comments and format of findings.yaml. */
export function appendFinding(pkg: LoadedPackage, input: NewFindingInput): { id: string; etag: string } {
  const locale = pkg.config.locale;
  const v = getStrings(locale).findings.validation;
  const findingsPath = path.join(pkg.dir, FINDINGS_FILENAME);
  let existing: Finding[] = [];
  let doc: YAML.Document;
  if (fs.existsSync(findingsPath)) {
    try {
      existing = loadFindings(findingsPath, locale);
    } catch (err) {
      throw new FindingAppendError(err instanceof Error ? err.message : String(err));
    }
    doc = YAML.parseDocument(fs.readFileSync(findingsPath, 'utf8'));
  } else {
    doc = YAML.parseDocument('');
  }
  let max = 0;
  for (const f of existing) {
    const m = /^H-(\d+)$/.exec(f.id);
    if (m) max = Math.max(max, Number(m[1]));
  }
  const id = `H-${String(max + 1).padStart(3, '0')}`;
  const finding = {
    id,
    title: input.title,
    severity: input.severity,
    where: input.where,
    found: { date: input.date, ...(input.by ? { by: input.by } : {}) },
    status: 'open' as const,
    ...(input.note ? { note: input.note } : {}),
  };
  const validated = createFindingSchema(locale).safeParse(finding);
  if (!validated.success) {
    throw new FindingAppendError(validated.error.issues.map((i) => `${i.path.join('.') || '<root>'}: ${i.message}`).join('; '));
  }
  if (!isSeq(doc.contents)) {
    if (doc.contents !== null && doc.contents !== undefined) throw new FindingAppendError(v.mustBeSequence);
    doc.contents = new YAML.YAMLSeq();
  } else if (doc.contents.items.length === 0) {
    doc.contents.flow = false;
  }
  doc.contents.add(doc.createNode(finding));
  const etag = writeFindingsAtomic(findingsPath, doc.toString({ lineWidth: 0 }));
  return { id, etag };
}

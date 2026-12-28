import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { CheckIssue, CheckResult } from '../../check.js';
import type { Locale } from '../../config.js';
import { redactCommand } from '../../facts-util.js';
import { FINDINGS_FILENAME, loadFindings } from '../../findings.js';
import { planQuestion } from '../../plan-questions.js';
import type { PlanSource } from '../../plan.js';
import { getStrings, planWords } from '../../i18n.js';
import { isMarkerCode, MARKER_CODES } from '../../manual/lint.js';
import type { LoadedPackage } from '../../manifest.js';
import { findMarkers, sameQuestion } from '../../markers.js';
import type { InboxItem, InboxResponse, KitAction, Owner, ReviewItem } from '../contract.js';
import { DELIVERY_KEYS } from './delivery.js';
import type { PlanPart } from '../../plan.js';
import { isDeniedSecretPath } from './file.js';

const MAX_TITLE_LEN = 90;
const MAX_DETAIL_LEN = 200;

/** What only a person can answer or decide. Everything the agent can look up or fix goes to the agent. */
const HUMAN_CODES = new Set([
  'open-question',
  'delivery-undecided',
  'plan-undecided',
  'manifest-placeholder',
  'deps-attention-license',
  'head-differs-from-delivered',
  'source-commit-missing',
  'blocker-finding-open',
  'acceptance-pending',
  'acceptance-critical-failed',
]);

const AGENT_CODES = new Set([
  'unresolved-marker',
  'pending-verification',
  'template-placeholder',
  'deps-noassertion',
  'deps-missing-purpose',
  'deps-licenses-unread',
  'deps-notes-invalid',
  'schema-undescribed',
  'api-undescribed',
  'facts-uncertain',
  'data-dirty',
  'result-dirty',
  'result-commit-mismatch',
  'result-unverified-provenance',
  'result-invalid',
  'source-repo-not-git',
  'source-commit-not-found',
  'finding-fix-commit-missing',
  'finding-fix-commit-unknown',
  'finding-fix-not-in-delivery',
  'findings-invalid',
  'acceptance-invalid',
  'procedure-missing-block',
  'image-missing-recipe',
  'invalid-capture-recipe',
  'orphan-image',
  'missing-image',
  'broken-reference',
  'table-missing-caption',
  'heading-numbering',
  'variable-in-code',
  'missing-mandatory-chapter',
  'parse-warning',
  'unknown-finding-ref',
  'schema-note-stale',
  'api-note-stale',
  'review-open',
  'review-invalid',
]);

function stableId(owner: Owner, rule: string, file: string | null, groupedText: string): string {
  return createHash('sha256')
    .update(`${owner}\0${rule}\0${file ?? ''}\0${groupedText}`, 'utf8')
    .digest('hex')
    .slice(0, 12);
}

/** Parses a check issue's `fix` hint into an allowlisted KitAction, or undefined if not directly runnable. */
function parseKitAction(
  issue: CheckIssue,
  locale: Locale,
  docTypes: ReadonlySet<string>,
): KitAction | undefined {
  const labels = getStrings(locale).ui.actions;
  const fix = issue.fix?.trim();
  const isDoc = docTypes.has(issue.area);

  if (fix === 'handover sync' || (fix && fix.startsWith('handover sync ('))) {
    return { name: 'sync', args: [], label: labels.sync };
  }
  if (fix === 'handover sync --force') {
    return { name: 'sync', args: ['--force'], label: labels.syncForce };
  }
  if (fix === 'handover build --all') {
    return isDoc
      ? { name: 'build', args: [issue.area], label: labels.buildDoc(issue.area) }
      : { name: 'build', args: ['--all'], label: labels.buildAll };
  }
  if (fix === 'handover diagrams') {
    return { name: 'diagrams', args: [], label: labels.diagrams };
  }
  if (fix === 'handover check') {
    return { name: 'check', args: [], label: labels.check };
  }
  if (fix === 'handover lint') {
    return { name: 'lint', args: isDoc ? [issue.area] : [], label: labels.lint };
  }
  if (fix === 'handover extract facts') {
    return { name: 'extract-facts', args: [], label: labels.extractFacts };
  }
  if (issue.code === 'pdf-missing') {
    return isDoc
      ? { name: 'build', args: [issue.area], label: labels.buildDoc(issue.area) }
      : { name: 'build', args: ['--all'], label: labels.buildAll };
  }
  return undefined;
}

function isDeliveryKey(field: string | undefined): boolean {
  return !!field && DELIVERY_KEYS.some((key) => `delivery.${key}` === field);
}

function classifyOwner(issue: CheckIssue, action: KitAction | undefined): Owner {
  if (action) return 'kit';
  if (HUMAN_CODES.has(issue.code)) return 'human';
  if (AGENT_CODES.has(issue.code)) return 'agent';
  return 'agent';
}

function stripDocPrefix(message: string, docType: string): string {
  const prefix = `[${docType}] `;
  return message.startsWith(prefix) ? message.slice(prefix.length) : message;
}

function extractMarkerToken(message: string): string | null {
  const match = /: "(.+)"\. (?:Reemplácelo|Replace|Complételo|Resolve)/.exec(message);
  return match ? match[1] : null;
}

function truncateText(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, Math.max(1, maxLen - 1)).trimEnd()}…`;
}

function truncateAroundMarker(text: string, marker: string | null, maxLen: number): string {
  if (text.length <= maxLen) return text;
  if (!marker) return truncateText(text, maxLen);
  const idx = text.toLowerCase().indexOf(marker.toLowerCase());
  if (idx === -1 || idx + marker.length <= maxLen - 1) {
    return truncateText(text, maxLen);
  }
  // Start at the beginning of the sentence or clause that holds the marker, not mid-word.
  const before = text.slice(0, idx);
  const boundary = Math.max(before.lastIndexOf('. '), before.lastIndexOf('; '), before.lastIndexOf(', '));
  const sentenceStart = boundary >= 0 ? boundary + 2 : 0;
  if (idx + marker.length - sentenceStart <= maxLen - 2) {
    const clause = text.slice(sentenceStart);
    const prefixDots = sentenceStart > 0 ? '…' : '';
    return clause.length <= maxLen - prefixDots.length
      ? `${prefixDots}${clause}`
      : `${prefixDots}${clause.slice(0, maxLen - prefixDots.length - 1).trimEnd()}…`;
  }
  const budget = Math.max(1, maxLen - 2);
  let start = Math.max(0, Math.min(text.length - budget, Math.floor(idx - (budget - marker.length) / 2)));
  // Never start or end mid-word.
  if (start > 0) {
    const space = text.indexOf(' ', start);
    if (space !== -1 && space < idx) start = space + 1;
  }
  let end = Math.min(text.length, start + budget);
  if (end < text.length) {
    const space = text.lastIndexOf(' ', end);
    if (space > idx + marker.length) end = space;
  }
  const prefix = start > 0 ? '…' : '';
  const suffix = end < text.length ? '…' : '';
  return `${prefix}${text.slice(start, end).trim()}${suffix}`;
}

/** Cleans a markdown source line into a readable inbox title. */
export function cleanMarkerTitle(rawLine: string, marker: string | null): string {
  let text = rawLine.replace(/\r?\n/g, ' ').trim();
  if (text.startsWith('|')) {
    const inner = text.replace(/^\|+/, '').replace(/\|+$/, '');
    const cells = inner
      .split('|')
      .map((cell) => cell.trim())
      .filter((cell) => cell.length > 0 && !/^:?-{3,}:?$/.test(cell));
    text = cells.join(', ');
  } else {
    text = text.replace(/^(?:\s*(?:>+\s*|[-*+]\s+|\d+[.)]\s+))+/, '');
  }
  text = text
    .replace(/\*\*/g, '')
    .replace(/__/g, '')
    .replace(/`/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return truncateAroundMarker(text, marker, MAX_TITLE_LEN);
}

function splitLongMessage(
  issue: CheckIssue,
  cleanMessage: string,
  locale: Locale,
): { title: string; detail: string | null } {
  if (issue.code === 'deps-noassertion') {
    // The first sentence already says how many, whose and what happened; the rest says what to do.
    const periodIdx = cleanMessage.indexOf('. ');
    const title = truncateText(periodIdx >= 0 ? cleanMessage.slice(0, periodIdx) : cleanMessage, MAX_TITLE_LEN);
    const rest = periodIdx >= 0 ? cleanMessage.slice(periodIdx + 2).trim() : cleanMessage;
    return { title, detail: rest ? truncateText(rest.replace(/\s+/g, ' '), MAX_DETAIL_LEN) : null };
  }

  const singleLine = cleanMessage.replace(/\r?\n+/g, ' ').replace(/\s+/g, ' ').trim();
  const hasNewline = /\r?\n/.test(cleanMessage);
  if (singleLine.length <= MAX_TITLE_LEN && !hasNewline) {
    return {
      title: singleLine,
      detail: issue.fix ? truncateText(redactCommand(issue.fix), MAX_DETAIL_LEN) : null,
    };
  }

  const firstLine = cleanMessage.split(/\r?\n/)[0].trim();
  const sentenceMatch = /^(.+?[.!?])(?:\s+|$)/.exec(firstLine);
  const rawTitle = sentenceMatch ? sentenceMatch[1].trim() : firstLine;
  const title = truncateText(rawTitle.replace(/\s+/g, ' '), MAX_TITLE_LEN);

  let rest = '';
  if (hasNewline) {
    const nlIdx = cleanMessage.search(/\r?\n/);
    const afterFirstLine = cleanMessage.slice(nlIdx).replace(/\s+/g, ' ').trim();
    const afterSentence =
      sentenceMatch && firstLine.length > sentenceMatch[1].length
        ? firstLine.slice(sentenceMatch[1].length).trim()
        : '';
    rest = [afterSentence, afterFirstLine].filter(Boolean).join(' ');
  } else if (sentenceMatch) {
    rest = singleLine.slice(sentenceMatch[0].length).trim();
  } else {
    rest = singleLine;
  }

  if (!rest && issue.fix) {
    rest = redactCommand(issue.fix);
  }
  return {
    title,
    detail: rest ? truncateText(rest, MAX_DETAIL_LEN) : null,
  };
}

function isInsidePkgDir(pkgDir: string, absPath: string): boolean {
  const normRoot = process.platform === 'win32' ? path.resolve(pkgDir).toLowerCase() : path.resolve(pkgDir);
  const normTarget = process.platform === 'win32' ? path.resolve(absPath).toLowerCase() : path.resolve(absPath);
  const prefix = normRoot.endsWith(path.sep) ? normRoot : `${normRoot}${path.sep}`;
  return normTarget === normRoot || normTarget.startsWith(prefix);
}

function readPackageFileLines(
  pkgDir: string,
  relFile: string | null,
  cache: Map<string, string[] | null>,
): string[] | null {
  if (!relFile) return null;
  if (cache.has(relFile)) return cache.get(relFile) ?? null;
  if (isDeniedSecretPath(relFile)) {
    cache.set(relFile, null);
    return null;
  }
  const candidate = path.resolve(pkgDir, relFile);
  if (!isInsidePkgDir(pkgDir, candidate)) {
    cache.set(relFile, null);
    return null;
  }
  try {
    const realRoot = fs.realpathSync.native(path.resolve(pkgDir));
    const realTarget = fs.realpathSync.native(candidate);
    if (!isInsidePkgDir(realRoot, realTarget) || isDeniedSecretPath(realTarget)) {
      cache.set(relFile, null);
      return null;
    }
    const lines = fs.readFileSync(realTarget, 'utf8').split(/\r?\n/);
    cache.set(relFile, lines);
    return lines;
  } catch {
    cache.set(relFile, null);
    return null;
  }
}

function readExcerpt(
  pkgDir: string,
  relFile: string | null,
  line: number | null,
  cache: Map<string, string[] | null>,
): string | null {
  if (!relFile || line === null || line < 1) return null;
  const cached = readPackageFileLines(pkgDir, relFile, cache);
  if (!cached || line > cached.length) return null;
  return redactCommand(cached[line - 1]);
}

function findOpenReviewId(
  item: InboxItem,
  openReviews: ReviewItem[],
): string | undefined {
  for (const rev of openReviews) {
    if (rev.status !== 'open') continue;
    // Two questions can share a line: the answer belongs to its question, not to the line.
    if (item.rule === MARKER_CODES.question) {
      if (sameQuestion(rev.prompt, item.title)) return rev.id;
      continue;
    }
    if (item.excerpt && findMarkers(item.excerpt).some((m) => m.text && sameQuestion(m.text, rev.prompt))) continue;
    const sameFile = (rev.target.file ?? null) === (item.file ?? null);
    const sameLine = (rev.target.line ?? null) === (item.line ?? null);
    const sameDoc = (rev.target.document ?? null) === (item.document ?? null);
    if (item.file && item.line !== null && sameFile && sameLine && sameDoc) {
      return rev.id;
    }
    if (!item.file && sameDoc && rev.prompt === item.title) {
      return rev.id;
    }
  }
  return undefined;
}

export function buildInboxFromCheck(
  pkg: LoadedPackage,
  checkResult: CheckResult,
  openReviews: ReviewItem[] = [],
): InboxResponse {
  const locale = pkg.config.locale;
  const uiStrings = getStrings(locale).ui;
  const docTypes = new Set(pkg.documents.map((d) => d.type));
  const docTitles = new Map(pkg.documents.map((d) => [d.type, d.title]));
  const fileCache = new Map<string, string[] | null>();

  const items: InboxItem[] = [];
  const groupedMarkers = new Map<string, InboxItem>();
  const usedIds = new Set<string>();

  const reserveUniqueId = (baseId: string, disambiguator: string): string => {
    if (!usedIds.has(baseId)) {
      usedIds.add(baseId);
      return baseId;
    }
    const alt = createHash('sha256').update(`${baseId}\0${disambiguator}`, 'utf8').digest('hex').slice(0, 12);
    if (!usedIds.has(alt)) {
      usedIds.add(alt);
      return alt;
    }
    let counter = 2;
    while (usedIds.has(`${baseId}-${counter}`)) counter += 1;
    const finalId = `${baseId}-${counter}`;
    usedIds.add(finalId);
    return finalId;
  };

  // Every unfilled field the delivery form covers is one item: "Datos de la entrega".
  const isDeliveryData = (i: CheckIssue): boolean => (i.code === 'manifest-placeholder' || i.code === 'delivery-undecided') && isDeliveryKey(i.field);
  const deliveryData = checkResult.issues.filter(isDeliveryData);
  if (deliveryData.length > 0) {
    items.push({
      id: reserveUniqueId(stableId('human', 'delivery-data', pkg.configFile, ''), ''),
      owner: 'human',
      rule: 'delivery-data',
      document: null,
      title: uiStrings.deliveryData.title,
      detail: uiStrings.deliveryData.missing(deliveryData.length),
      file: pkg.configFile,
      line: null,
      excerpt: null,
      occurrences: deliveryData.length,
    });
  }
  // Every undecided part is one item too: they are all taken on the same screen.
  const planParts = checkResult.issues.filter((i) => i.code === 'plan-undecided').map((i) => i.field!.slice('delivery.plan.'.length) as PlanPart);
  if (planParts.length > 0) {
    const names = planWords(locale, pkg.manifest?.delivery.internal).partNames;
    items.push({
      id: reserveUniqueId(stableId('human', 'delivery-plan', pkg.configFile, ''), ''),
      owner: 'human',
      rule: 'delivery-plan',
      document: null,
      title: uiStrings.plan.title,
      detail: uiStrings.plan.missing(planParts.map((p) => names[p])),
      file: pkg.configFile,
      line: null,
      excerpt: null,
      occurrences: planParts.length,
    });
  }
  // Open high findings nobody decided about are one task for the person: blockers already have their own items.
  let graves = 0;
  try {
    const decided = new Set(openReviews.filter((r) => r.decision).map((r) => r.target.finding));
    graves = loadFindings(path.join(pkg.dir, FINDINGS_FILENAME), locale).filter((f) => f.status === 'open' && f.severity === 'high' && !decided.has(f.id)).length;
  } catch {
    // A broken findings.yaml is reported by check.
  }
  if (graves > 0) {
    items.push({
      id: reserveUniqueId(stableId('human', 'high-findings', FINDINGS_FILENAME, ''), ''),
      owner: 'human',
      rule: 'high-findings',
      document: null,
      title: uiStrings.highFindings.title(graves),
      detail: uiStrings.highFindings.detail,
      file: FINDINGS_FILENAME,
      line: null,
      excerpt: null,
      occurrences: graves,
    });
  }
  // What the certificate still has to ask about findings, beyond those already listed as serious or blocking.
  if (checkResult.issues.some((i) => i.code === 'agreement-pending')) {
    let pending = 0;
    try {
      const decisions = new Map(openReviews.filter((r) => r.decision && r.target.finding).map((r) => [r.target.finding, r]));
      pending = loadFindings(path.join(pkg.dir, FINDINGS_FILENAME), locale).filter((f) => {
        const d = decisions.get(f.id);
        return f.status === 'open' && (d ? !d.due : f.severity !== 'blocker' && f.severity !== 'high');
      }).length;
    } catch {
      pending = 0;
    }
    if (pending > 0) {
      items.push({
        id: reserveUniqueId(stableId('human', 'agreement-pending', FINDINGS_FILENAME, ''), ''),
        owner: 'human',
        rule: 'agreement-pending',
        document: null,
        title: uiStrings.agreements.title(pending),
        detail: uiStrings.agreements.detail,
        file: FINDINGS_FILENAME,
        line: null,
        excerpt: null,
        occurrences: pending,
      });
    }
  }
  const delivery = pkg.manifest?.delivery;
  const planSource: PlanSource = { internal: delivery?.internal, plan: delivery?.plan as PlanSource['plan'], contacts: delivery?.contacts, environments: delivery?.environments };
  // What the dependencies are for is one task, however many there are.
  const purposes = checkResult.issues.filter((i) => i.code === 'deps-missing-purpose');
  if (purposes.length > 1) {
    const file = purposes[0].file ?? null;
    items.push({
      id: reserveUniqueId(stableId('agent', 'deps-missing-purpose', file, ''), ''),
      owner: 'agent',
      rule: 'deps-missing-purpose',
      document: null,
      title: uiStrings.depsWithoutPurpose(purposes.length),
      detail: null,
      file,
      line: null,
      excerpt: null,
      occurrences: purposes.length,
    });
  }
  // The delivered commit is fixed at the end with `handover set-commit`, and check already says so.
  const commitReported = checkResult.issues.some((i) => i.code === 'source-commit-not-found' || i.code === 'source-commit-missing');

  for (const issue of checkResult.issues) {
    if (isDeliveryData(issue) || issue.code === 'plan-undecided' || issue.code === 'agreement-pending' || (issue.code === 'deps-missing-purpose' && purposes.length > 1) || (commitReported && issue.field === 'delivery.source.commit')) continue;
    if (issue.code === 'manifest-placeholder') {
      const commit = issue.field === 'delivery.source.commit';
      const placeholder = extractMarkerToken(issue.message)?.replace(/^<|>$/g, '') ?? '';
      const title = commit ? uiStrings.deliveryData.commit : uiStrings.deliveryData.other(placeholder);
      const relFile = issue.file ?? pkg.configFile;
      items.push({
        id: reserveUniqueId(stableId(commit ? 'agent' : 'human', issue.code, relFile, issue.field ?? title), `${issue.line ?? ''}`),
        owner: commit ? 'agent' : 'human',
        rule: issue.code,
        document: null,
        title,
        detail: null,
        file: relFile,
        line: issue.line ?? null,
        excerpt: readExcerpt(pkg.dir, relFile, issue.line ?? null, fileCache),
        occurrences: 1,
      });
      continue;
    }
    if (issue.finding) {
      const relFile = issue.file ?? null;
      const title = `${issue.finding.id}: ${issue.finding.title}`;
      items.push({
        id: reserveUniqueId(stableId('human', issue.code, relFile, issue.finding.id), ''),
        owner: 'human',
        rule: issue.code,
        document: null,
        title,
        detail: null,
        file: relFile,
        line: issue.line ?? null,
        excerpt: null,
        occurrences: 1,
        finding: issue.finding.id,
      });
      continue;
    }
    const action = parseKitAction(issue, locale, docTypes);
    const owner = classifyOwner(issue, action);
    const relFile = issue.file ? issue.file.replace(/\\/g, '/') : null;
    const line = issue.line ?? null;
    const document = docTypes.has(issue.area) ? issue.area : null;
    const cleanMessage = redactCommand(stripDocPrefix(issue.message, issue.area));
    const excerpt = readExcerpt(pkg.dir, relFile, line, fileCache);

    if (isMarkerCode(issue.code)) {
      const markerText = extractMarkerToken(cleanMessage);
      const isQuestion = issue.code === MARKER_CODES.question;
      // A question or a missing check speaks for itself; a bare marker only makes sense with its line.
      const title =
        issue.code === MARKER_CODES.unclear || !markerText
          ? cleanMarkerTitle(excerpt ?? cleanMessage, markerText)
          : markerText;
      const docLabel = document ? (docTitles.get(document) ?? document) : relFile;
      const detail =
        docLabel && line !== null
          ? uiStrings.docLine(docLabel, line)
          : docLabel
            ? docLabel
            : line !== null
              ? uiStrings.lineOnly(line)
              : null;

      // The same question is asked once for the whole package; the rest is grouped within its document.
      const groupKey = `${owner}\0${issue.code}\0${isQuestion ? '' : (document ?? '')}\0${title.toLowerCase()}`;
      const existing = groupedMarkers.get(groupKey);
      if (existing) {
        existing.occurrences += 1;
        existing.places ??= [{ document: existing.document, file: existing.file, line: existing.line }];
        existing.places.push({ document, file: relFile, line });
        continue;
      }

      const id = reserveUniqueId(stableId(owner, issue.code, isQuestion ? null : relFile, title), `${line ?? ''}`);
      const item: InboxItem = {
        id,
        owner,
        rule: issue.code,
        document,
        title,
        detail,
        file: relFile,
        line,
        excerpt,
        occurrences: 1,
      };
      const reviewId = findOpenReviewId(item, openReviews);
      if (reviewId) item.reviewId = reviewId;
      // A question a decision answers: offered there, and once decided only the text is left, which is the agent's.
      const match = isQuestion && !reviewId ? planQuestion(title, planSource) : null;
      if (match) {
        item.plan = { part: match.part, done: match.answered };
        if (match.answered) item.owner = 'agent';
      }
      groupedMarkers.set(groupKey, item);
      items.push(item);
      continue;
    }

    const split = splitLongMessage(issue, cleanMessage, locale);
    const { title, detail } = issue.code === 'source-commit-missing' ? { title: uiStrings.deliveryData.commit, detail: null } : split;
    const id = reserveUniqueId(stableId(owner, issue.code, relFile, title), `${line ?? ''}`);
    const item: InboxItem = {
      id,
      owner,
      rule: issue.code,
      document,
      title,
      detail,
      file: relFile,
      line,
      excerpt,
      occurrences: 1,
      ...(action ? { action } : {}),
    };
    const reviewId = findOpenReviewId(item, openReviews);
    if (reviewId) item.reviewId = reviewId;
    items.push(item);
  }

  return { items };
}

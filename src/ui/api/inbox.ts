import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { CheckIssue, CheckResult } from '../../check.js';
import type { Locale } from '../../config.js';
import { redactCommand } from '../../facts-util.js';
import { getStrings } from '../../i18n.js';
import type { LoadedPackage } from '../../manifest.js';
import type { InboxItem, InboxResponse, KitAction, Owner } from '../contract.js';
import { isDeniedSecretPath } from './file.js';

const HUMAN_CODES = new Set([
  'unresolved-marker',
  'template-placeholder',
  'manifest-placeholder',
  'deps-noassertion',
  'deps-missing-purpose',
  'deps-attention-license',
  'deps-licenses-unread',
  'schema-undescribed',
  'api-undescribed',
  'facts-uncertain',
  'head-differs-from-delivered',
  'data-dirty',
  'result-dirty',
  'result-commit-mismatch',
  'result-unverified-provenance',
  'source-commit-missing',
  'source-repo-not-git',
  'source-commit-not-found',
  'blocker-finding-open',
  'finding-fix-commit-missing',
  'finding-fix-commit-unknown',
  'finding-fix-not-in-delivery',
  'findings-invalid',
  'result-invalid',
  'deps-notes-invalid',
]);

const AGENT_CODES = new Set([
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

function classifyOwner(
  issue: CheckIssue,
  action: KitAction | undefined,
): Owner {
  if (action) return 'kit';
  if (HUMAN_CODES.has(issue.code)) return 'human';
  if (AGENT_CODES.has(issue.code)) return 'agent';
  return 'agent';
}

function stripDocPrefix(message: string, docType: string): string {
  const prefix = `[${docType}] `;
  return message.startsWith(prefix) ? message.slice(prefix.length) : message;
}

function extractMarkerToken(message: string): string {
  const match = /: "(.+)"\. (?:Reemplácelo|Replace|Complételo|Resolve)/.exec(message);
  return match ? match[1] : message;
}

function isInsidePkgDir(pkgDir: string, absPath: string): boolean {
  const normRoot = process.platform === 'win32' ? path.resolve(pkgDir).toLowerCase() : path.resolve(pkgDir);
  const normTarget = process.platform === 'win32' ? path.resolve(absPath).toLowerCase() : path.resolve(absPath);
  const prefix = normRoot.endsWith(path.sep) ? normRoot : `${normRoot}${path.sep}`;
  return normTarget === normRoot || normTarget.startsWith(prefix);
}

interface CachedFileLines {
  lines: string[];
  tableByLine: Map<number, number>;
}

function readPackageFileLines(
  pkgDir: string,
  relFile: string | null,
  cache: Map<string, CachedFileLines | null>,
): CachedFileLines | null {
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
    const tableByLine = new Map<number, number>();
    let currentTable = 0;
    let inTable = false;
    for (let i = 0; i < lines.length; i++) {
      const trimmed = lines[i].trim();
      if (trimmed.startsWith('|')) {
        if (!inTable) {
          currentTable += 1;
          inTable = true;
        }
        tableByLine.set(i + 1, currentTable);
      } else {
        inTable = false;
      }
    }
    const entry = { lines, tableByLine };
    cache.set(relFile, entry);
    return entry;
  } catch {
    cache.set(relFile, null);
    return null;
  }
}

function readExcerpt(
  pkgDir: string,
  relFile: string | null,
  line: number | null,
  cache: Map<string, CachedFileLines | null>,
): string | null {
  if (!relFile || line === null || line < 1) return null;
  const cached = readPackageFileLines(pkgDir, relFile, cache);
  if (!cached || line > cached.lines.length) return null;
  return redactCommand(cached.lines[line - 1]);
}

function tableKeyForLine(
  pkgDir: string,
  relFile: string | null,
  line: number | null,
  cache: Map<string, CachedFileLines | null>,
): string {
  if (!relFile || line === null || line < 1) return 'none';
  const cached = readPackageFileLines(pkgDir, relFile, cache);
  const tableId = cached?.tableByLine.get(line);
  return tableId !== undefined ? `table:${tableId}` : 'none';
}

export function buildInboxFromCheck(pkg: LoadedPackage, checkResult: CheckResult): InboxResponse {
  const locale = pkg.config.locale;
  const uiStrings = getStrings(locale).ui;
  const docTypes = new Set(pkg.documents.map((d) => d.type));
  const fileCache = new Map<string, CachedFileLines | null>();

  const items: InboxItem[] = [];
  const groupedMarkers = new Map<string, { item: InboxItem; tableKey: string; groupedText: string }>();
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

  for (const issue of checkResult.issues) {
    const action = parseKitAction(issue, locale, docTypes);
    const owner = classifyOwner(issue, action);
    const relFile = issue.file ? issue.file.replace(/\\/g, '/') : null;
    const line = issue.line ?? null;
    const document = docTypes.has(issue.area) ? issue.area : null;
    const cleanMessage = redactCommand(stripDocPrefix(issue.message, issue.area));

    if (owner === 'human' && issue.code === 'unresolved-marker') {
      const markerText = extractMarkerToken(cleanMessage);
      const tableKey = tableKeyForLine(pkg.dir, relFile, line, fileCache);
      const groupKey = `${owner}\0${issue.code}\0${document ?? ''}\0${relFile ?? ''}\0${tableKey}\0${markerText}`;
      const existing = groupedMarkers.get(groupKey);
      if (existing) {
        existing.item.occurrences += 1;
        existing.item.detail = uiStrings.groupedOccurrences(existing.item.occurrences);
        continue;
      }

      const id = reserveUniqueId(stableId(owner, issue.code, relFile, markerText), `${tableKey}\0${line ?? ''}`);
      const item: InboxItem = {
        id,
        owner,
        rule: issue.code,
        document,
        title: uiStrings.markerTitle(markerText),
        detail: cleanMessage,
        file: relFile,
        line,
        excerpt: readExcerpt(pkg.dir, relFile, line, fileCache),
        occurrences: 1,
      };
      groupedMarkers.set(groupKey, { item, tableKey, groupedText: markerText });
      items.push(item);
      continue;
    }

    const id = reserveUniqueId(stableId(owner, issue.code, relFile, cleanMessage), `${line ?? ''}`);
    const item: InboxItem = {
      id,
      owner,
      rule: issue.code,
      document,
      title: cleanMessage,
      detail: issue.fix ? redactCommand(issue.fix) : null,
      file: relFile,
      line,
      excerpt: readExcerpt(pkg.dir, relFile, line, fileCache),
      occurrences: 1,
      ...(action ? { action } : {}),
    };
    items.push(item);
  }

  return { items };
}

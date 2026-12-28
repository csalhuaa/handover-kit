import fs from 'node:fs';
import path from 'node:path';
import type { CheckResult } from '../../check.js';
import { documentKind } from '../../manifest.js';
import { loadDependenciesData } from '../../dependencies.js';
import { listDiagramSourcesInDir } from '../../diagrams/index.js';
import { FINDINGS_FILENAME, loadFindings } from '../../findings.js';
import { loadDocumentSource } from '../../document.js';
import { readGitInfo, sameCodeTree } from '../../git.js';
import type { LoadedPackage, ResolvedDocument } from '../../manifest.js';
import { listRecipeShots } from '../../recapture/run.js';
import { loadAllResults } from '../../results.js';
import { looksLikeTemplate } from '../../scaffold.js';
import type { FolioInfo, Freshness, InboxResponse, SealState, StateResponse } from '../contract.js';
import { builtDocumentFiles } from './asset.js';
import { formField } from './delivery.js';

const documentContent = (doc: ResolvedDocument): FolioInfo['content'] =>
  looksLikeTemplate(doc.dir, documentKind(doc)) ? 'template' : 'written';

/** Length of each markdown file, in reading order. */
function documentSources(doc: ResolvedDocument): FolioInfo['sources'] {
  const lines = new Map<string, number>();
  try {
    for (const loc of loadDocumentSource(doc.dir, doc.relDir)?.sourceMap ?? []) lines.set(loc.file, Math.max(lines.get(loc.file) ?? 0, loc.line));
  } catch {
    // A document without markdown has no positions.
  }
  return [...lines].map(([file, n]) => ({ file, lines: n }));
}

function safeCountFindings(pkg: LoadedPackage): { total: number; open: number } {
  if (pkg.mode !== 'manifest') return { total: 0, open: 0 };
  try {
    const findings = loadFindings(path.join(pkg.dir, FINDINGS_FILENAME), pkg.config.locale);
    return {
      total: findings.length,
      open: findings.filter((f) => f.status === 'open').length,
    };
  } catch {
    return { total: 0, open: 0 };
  }
}

function safeCountResults(pkg: LoadedPackage): number {
  if (pkg.mode !== 'manifest') return 0;
  try {
    return loadAllResults(pkg.dir, pkg.config.locale).length;
  } catch {
    return 0;
  }
}

function safeCountDependencies(pkg: LoadedPackage): number {
  if (pkg.mode !== 'manifest') return 0;
  try {
    return loadDependenciesData(pkg.dir, pkg.config.locale)?.packages.length ?? 0;
  } catch {
    return 0;
  }
}

async function safeCountEvidence(pkg: LoadedPackage): Promise<number> {
  let count = 0;
  for (const doc of pkg.documents) {
    try {
      count += listDiagramSourcesInDir(doc.dir).length;
    } catch {
      // Ignore unreadable diagram folders
    }
    const capturesDir = path.join(doc.dir, 'captures');
    if (fs.existsSync(capturesDir)) {
      try {
        const shots = await listRecipeShots(doc.dir, pkg.config.locale);
        count += shots.length;
      } catch {
        // Ignore broken capture recipes when computing dashboard counts
      }
    }
  }
  return count;
}

export async function buildStateResponse(options: {
  pkg: LoadedPackage;
  repoDir: string;
  normalCheck: CheckResult;
  finalCheck: CheckResult;
  inbox: InboxResponse;
  readyToSign?: boolean;
}): Promise<StateResponse> {
  const { pkg, repoDir, normalCheck, finalCheck, inbox, readyToSign = false } = options;
  const locale = pkg.config.locale;
  const deliveredCommit = pkg.manifest?.delivery.source?.commit ?? null;

  let head: string | null = null;
  let dirty = false;
  try {
    const gitInfo = readGitInfo(repoDir, locale, pkg.dir);
    head = gitInfo.commit;
    dirty = gitInfo.dirty;
  } catch {
    head = null;
    dirty = false;
  }

  let sameTree: boolean | null = null;
  if (deliveredCommit && head) {
    sameTree = sameCodeTree(repoDir, head, deliveredCommit, pkg.dir);
  }

  // Seal state reflects normal `check` (non-final). `blocking` reports how many
  // issues would become errors under `check --final` (informational).
  const sealState: SealState =
    normalCheck.errors > 0
      ? 'blocked'
      : normalCheck.warnings > 0
        ? 'observations'
        : 'ready';

  const issuesByArea = new Map<string, CheckResult['issues']>();
  for (const issue of normalCheck.issues) {
    const list = issuesByArea.get(issue.area);
    if (list) list.push(issue);
    else issuesByArea.set(issue.area, [issue]);
  }

  const pendingByDoc = new Map<string, number>();
  for (const item of inbox.items) {
    // A question shared by several documents is pending in each of them.
    for (const document of new Set((item.places ?? [item]).map((p) => p.document))) {
      if (document) pendingByDoc.set(document, (pendingByDoc.get(document) ?? 0) + 1);
    }
  }

  const gaps = normalCheck.issues.filter((i) => i.code === 'manifest-placeholder' || i.code === 'delivery-undecided');
  const dataMissing = (type: string): FolioInfo['dataMissing'] => gaps.flatMap((i) => {
    const places = (i.places ?? []).filter((p) => p.document === type).map((p) => ({ file: p.file ?? null, line: p.line ?? null }));
    return places.length ? [{ field: formField(i.field!), places }] : [];
  });

  const folios: FolioInfo[] = pkg.documents.map((doc, idx) => {
    const { docxPath: outPath, docxUrl, pdfUrl, images } = builtDocumentFiles(doc, pkg.mode);
    const docIssues = issuesByArea.get(doc.type) ?? [];

    let lastBuildAt: string | null = null;
    let build: Freshness = 'missing';
    if (fs.existsSync(outPath)) {
      try {
        lastBuildAt = fs.statSync(outPath).mtime.toISOString();
      } catch {
        lastBuildAt = null;
      }
      build = docIssues.some((i) => i.code === 'doc-stale') ? 'stale' : 'fresh';
    }

    let lintWarnings = 0;
    let lintErrors = 0;
    for (const issue of docIssues) {
      if (issue.level === 'error') lintErrors += 1;
      else lintWarnings += 1;
    }

    return {
      order: idx + 1,
      type: doc.type,
      code: doc.code || null,
      title: doc.title,
      version: doc.version,
      status: doc.status,
      lastBuildAt,
      build,
      pending: pendingByDoc.get(doc.type) ?? 0,
      dataMissing: dataMissing(doc.type),
      ...(docIssues.some((i) => i.code === 'doc-stale' && i.reason === 'delivery') ? { staleByData: true } : {}),
      lintWarnings,
      lintErrors,
      content: documentContent(doc),
      sources: documentSources(doc),
      pdfUrl,
      docxUrl,
      ...(images ? { images } : {}),
    };
  });

  const findings = safeCountFindings(pkg);
  const evidence = await safeCountEvidence(pkg);

  const internal = pkg.manifest?.delivery.internal === true;
  return {
    ...(internal ? { internal: true as const } : {}),
    product: {
      name: pkg.manifest?.delivery.product.name ?? pkg.documents[0]?.title ?? pkg.config.organization,
      version: pkg.manifest?.delivery.product.version ?? pkg.documents[0]?.version ?? '1.0',
      client: internal ? null : (pkg.manifest?.delivery.client.organization ?? null),
      prefix: pkg.manifest?.delivery.codePrefix ?? null,
    },
    seal: {
      state: sealState,
      errors: normalCheck.errors,
      warnings: normalCheck.warnings,
      blocking: finalCheck.errors,
      deliveredCommit,
      head,
      sameCodeTree: sameTree,
      dirty,
      readyToSign,
      checkedAt: new Date().toISOString(),
    },
    folios,
    counts: {
      inbox: inbox.items.length,
      findingsOpen: findings.open,
      findings: findings.total,
      results: safeCountResults(pkg),
      dependencies: safeCountDependencies(pkg),
      evidence,
    },
  };
}

import fs from 'node:fs';
import path from 'node:path';
import { documentKind } from '../../manifest.js';
import { variantOf } from '../../diagrams/index.js';
import { loadApiData, loadApiNotes } from '../../api.js';
import { checkPackage, collectManifestPlaceholders } from '../../check.js';
import { coverGaps, originOfWarning, type GapOrigin } from '../../delivery-gaps.js';
import { formField } from './delivery.js';
import { loadDependenciesData, loadDependenciesNotes } from '../../dependencies.js';
import { readImageDimensions } from './evidence.js';
import { loadDocumentSource, prepareDocument, type DocumentSource } from '../../document.js';
import { FINDINGS_FILENAME, loadFindings } from '../../findings.js';
import { getStrings } from '../../i18n.js';
import type { LoadedPackage, ResolvedDocument } from '../../manifest.js';
import { lintManual } from '../../manual/lint.js';
import {
  resolveFigureImagePath,
  type BlockNode,
  type InlineNode,
} from '../../manual/parse.js';
import { loadAllResults } from '../../results.js';
import { loadSchemaData, loadSchemaNotes } from '../../schema.js';
import {
  SOURCE_ATTR,
  type ApiError,
  type DocumentLintIssue,
  type DocumentView,
  type Freshness,
  type OutlineEntry,
} from '../contract.js';
import { assetUrl, builtDocumentFiles } from './asset.js';

export interface DocumentHttpResult {
  status: number;
  body: unknown;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeHref(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('#')) return trimmed;
  const schemeMatch = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(trimmed);
  if (schemeMatch) {
    const scheme = schemeMatch[1].toLowerCase();
    if (scheme === 'http' || scheme === 'https' || scheme === 'mailto') {
      return trimmed;
    }
    return null;
  }
  if (trimmed.startsWith('//')) return null;
  return trimmed;
}

function renderInlines(inlines: InlineNode[]): string {
  return inlines
    .map((node) => {
      switch (node.type) {
        case 'text':
          return escapeHtml(node.text);
        case 'bold':
          return `<strong>${escapeHtml(node.text)}</strong>`;
        case 'italic':
          return `<em>${escapeHtml(node.text)}</em>`;
        case 'code': {
          let html = `<code>${escapeHtml(node.text)}</code>`;
          if (node.italic) html = `<em>${html}</em>`;
          if (node.bold) html = `<strong>${html}</strong>`;
          return html;
        }
        case 'link': {
          const href = safeHref(node.url);
          if (!href) return escapeHtml(node.text);
          const isExternal = /^https?:\/\//i.test(href);
          const rel = isExternal ? ' rel="noopener noreferrer"' : '';
          return `<a href="${escapeHtml(href)}"${rel}>${escapeHtml(node.text)}</a>`;
        }
      }
    })
    .join('');
}

function slugifyAnchor(text: string): string {
  const slug = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'section';
}

function isInsidePkg(pkgDir: string, absPath: string): boolean {
  const normPkg = process.platform === 'win32' ? path.resolve(pkgDir).toLowerCase() : path.resolve(pkgDir);
  const normAbs = process.platform === 'win32' ? path.resolve(absPath).toLowerCase() : path.resolve(absPath);
  const prefix = normPkg.endsWith(path.sep) ? normPkg : `${normPkg}${path.sep}`;
  return normAbs === normPkg || normAbs.startsWith(prefix);
}

function figureAssetUrl(pkg: LoadedPackage, doc: ResolvedDocument, imgPath: string): string | null {
  const abs = resolveFigureImagePath(doc.dir, imgPath, variantOf(doc));
  if (!isInsidePkg(pkg.dir, abs)) return null;
  const rel = path.relative(pkg.dir, abs).replace(/\\/g, '/');
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return null;
  return assetUrl(rel);
}

/** Tallest a figure is shown in the reader; matches `.documento figure img` in the stylesheet. */
const MAX_FIGURE_HEIGHT = 620;

/** Displayed size of the image, so the text does not jump when a lazy image finishes loading. */
function sizeAttrs(abs: string): string {
  const { width, height } = readImageDimensions(abs);
  if (!width || !height) return '';
  const scale = Math.min(1, MAX_FIGURE_HEIGHT / height);
  return ` width="${Math.round(width * scale)}" height="${Math.round(height * scale)}"`;
}

function srcAttr(source: DocumentSource, line: number | undefined): string {
  if (line === undefined || line < 1) return '';
  const loc = source.mapLine(line);
  const file = loc.file.replace(/\\/g, '/');
  const lineNum = loc.line ?? line;
  if (!file || lineNum < 1) return '';
  return ` ${SOURCE_ATTR}="${escapeHtml(`${file}:${lineNum}`)}"`;
}

function renderFigureInner(
  pkg: LoadedPackage,
  doc: ResolvedDocument,
  source: DocumentSource,
  block: Extract<BlockNode, { type: 'figure' }>,
): string {
  const imgs = block.images
    .map((img) => {
      const url = figureAssetUrl(pkg, doc, img.path);
      if (!url) return '';
      return `<img src="${escapeHtml(url)}" alt="${escapeHtml(block.caption)}"${sizeAttrs(resolveFigureImagePath(doc.dir, img.path, variantOf(doc)))} loading="lazy" />`;
    })
    .filter(Boolean)
    .join('');
  const captionHtml =
    block.inlines.length > 0 ? `<figcaption>${renderInlines(block.inlines)}</figcaption>` : '';
  return `<figure${srcAttr(source, block.line)}>${imgs}${captionHtml}</figure>`;
}

function renderBlocksToHtml(
  blocks: BlockNode[],
  pkg: LoadedPackage,
  doc: ResolvedDocument,
  source: DocumentSource,
): { html: string; outline: OutlineEntry[] } {
  const outline: OutlineEntry[] = [];
  const usedAnchors = new Set<string>();
  const parts: string[] = [];

  const uniqueAnchor = (preferred: string): string => {
    const base = preferred || 'section';
    if (!usedAnchors.has(base)) {
      usedAnchors.add(base);
      return base;
    }
    let n = 2;
    while (usedAnchors.has(`${base}-${n}`)) n++;
    const next = `${base}-${n}`;
    usedAnchors.add(next);
    return next;
  };

  let i = 0;
  while (i < blocks.length) {
    const block = blocks[i];

    if (block.type === 'heading') {
      const anchor = uniqueAnchor(block.anchor || slugifyAnchor(block.text));
      outline.push({ level: block.level, text: block.text, anchor });
      parts.push(
        `<h${block.level} id="${escapeHtml(anchor)}"${srcAttr(source, block.line)}>${escapeHtml(block.text)}</h${block.level}>`,
      );
      i++;
      continue;
    }

    if (block.type === 'paragraph') {
      parts.push(`<p${srcAttr(source, block.line)}>${renderInlines(block.inlines)}</p>`);
      i++;
      continue;
    }

    if (block.type === 'list_item') {
      const listBlocks: Array<Extract<BlockNode, { type: 'list_item' }>> = [];
      while (i < blocks.length && blocks[i].type === 'list_item') {
        listBlocks.push(blocks[i] as Extract<BlockNode, { type: 'list_item' }>);
        i++;
      }
      let out = '';
      let rootTag: 'ul' | 'ol' | null = null;
      let subTag: 'ul' | 'ol' | null = null;
      let hasOpenRootLi = false;

      const closeSub = () => {
        if (subTag) {
          out += `</${subTag}>`;
          subTag = null;
        }
      };
      const closeRootLi = () => {
        closeSub();
        if (hasOpenRootLi) {
          out += '</li>';
          hasOpenRootLi = false;
        }
      };
      const closeRoot = () => {
        closeRootLi();
        if (rootTag) {
          out += `</${rootTag}>`;
          rootTag = null;
        }
      };

      for (const item of listBlocks) {
        const tag: 'ul' | 'ol' = item.ordered ? 'ol' : 'ul';
        if (item.level === 0) {
          if (rootTag !== tag) {
            closeRoot();
            rootTag = tag;
            out += `<${rootTag}>`;
          } else {
            closeRootLi();
          }
          out += `<li${srcAttr(source, item.line)}>${renderInlines(item.inlines)}`;
          hasOpenRootLi = true;
        } else {
          if (!rootTag) {
            rootTag = tag;
            out += `<${rootTag}><li>`;
            hasOpenRootLi = true;
          }
          if (subTag !== tag) {
            closeSub();
            subTag = tag;
            out += `<${subTag}>`;
          }
          out += `<li${srcAttr(source, item.line)}>${renderInlines(item.inlines)}</li>`;
        }
      }
      closeRoot();
      parts.push(out);
      continue;
    }

    if (block.type === 'code_block') {
      const safeLang = block.language?.replace(/[^A-Za-z0-9_+-]/g, '') ?? '';
      const langAttr = safeLang ? ` class="language-${escapeHtml(safeLang)}"` : '';
      parts.push(
        `<pre${srcAttr(source, block.line)}><code${langAttr}>${escapeHtml(block.lines.join('\n'))}</code></pre>`,
      );
      i++;
      continue;
    }

    if (block.type === 'table') {
      const captionHtml =
        block.captionInlines && block.captionInlines.length > 0
          ? `<figcaption>${renderInlines(block.captionInlines)}</figcaption>`
          : block.caption
            ? `<figcaption>${escapeHtml(block.caption)}</figcaption>`
            : '';
      const tableSrc = srcAttr(source, block.line);
      const headHtml = block.headers
        .map((cell) => `<th>${renderInlines(cell.inlines)}</th>`)
        .join('');
      const bodyHtml = block.rows
        .map(
          (row, rIdx) =>
            `<tr${srcAttr(source, block.rowLines?.[rIdx] ?? block.line)}>${row.map((cell) => `<td>${renderInlines(cell.inlines)}</td>`).join('')}</tr>`,
        )
        .join('');
      parts.push(
        `<figure class="table-block"${tableSrc}>${captionHtml}<table><thead><tr${tableSrc}>${headHtml}</tr></thead><tbody>${bodyHtml}</tbody></table></figure>`,
      );
      i++;
      continue;
    }

    if (block.type === 'callout') {
      parts.push(
        `<aside class="callout callout-${escapeHtml(block.kind)}"${srcAttr(source, block.line)}>${renderInlines(block.inlines)}</aside>`,
      );
      i++;
      continue;
    }

    if (block.type === 'figure') {
      if (block.rowId !== undefined) {
        const rowFigures: Array<Extract<BlockNode, { type: 'figure' }>> = [];
        const rowId = block.rowId;
        while (
          i < blocks.length &&
          blocks[i].type === 'figure' &&
          (blocks[i] as Extract<BlockNode, { type: 'figure' }>).rowId === rowId
        ) {
          rowFigures.push(blocks[i] as Extract<BlockNode, { type: 'figure' }>);
          i++;
        }
        parts.push(
          `<div class="figure-row">${rowFigures.map((f) => renderFigureInner(pkg, doc, source, f)).join('')}</div>`,
        );
        continue;
      }
      parts.push(renderFigureInner(pkg, doc, source, block));
      i++;
      continue;
    }

    if (block.type === 'page_break') {
      parts.push('<hr class="page-break" />');
      i++;
      continue;
    }

    if (block.type === 'list_of_figures' || block.type === 'list_of_tables') {
      parts.push(
        `<p class="indice-generado"${srcAttr(source, block.line)}>Word genera este índice al compilar.</p>`,
      );
      i++;
      continue;
    }

    // toc, data_block (already expanded)
    i++;
  }

  return { html: parts.join('\n'), outline };
}

function safeLoad<T>(fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch {
    return fallback;
  }
}

export async function getDocumentResponse(
  pkg: LoadedPackage,
  docType: string,
  /** Freshness of the built file when the caller already has it; otherwise the whole package is checked. */
  knownBuild?: () => Promise<{ build: Freshness; staleByData?: boolean } | undefined>,
): Promise<DocumentHttpResult> {
  const locale = pkg.config.locale;
  const ui = getStrings(locale).ui;
  const doc = pkg.documents.find((d) => d.type === docType);
  if (!doc) {
    return { status: 404, body: { error: ui.documentNotFound(docType) } satisfies ApiError };
  }

  const { docxPath: outPath, docxUrl, pdfUrl, images } = builtDocumentFiles(doc, pkg.mode);

  const source = loadDocumentSource(doc.dir, doc.relDir);
  if (!source) {
    const view: DocumentView = {
      type: doc.type,
      code: doc.code || null,
      title: doc.title,
      version: doc.version,
      status: doc.status,
      outline: [],
      html: '',
      lint: [],
      build: fs.existsSync(outPath) ? 'stale' : 'missing',
      pdfUrl,
      docxUrl,
      ...(images ? { images } : {}),
    };
    return { status: 200, body: view };
  }

  const findings =
    pkg.mode === 'manifest'
      ? safeLoad(() => loadFindings(path.join(pkg.dir, FINDINGS_FILENAME), locale), [])
      : [];
  const results =
    pkg.mode === 'manifest' ? safeLoad(() => loadAllResults(pkg.dir, locale), []) : [];
  const dependencies =
    pkg.mode === 'manifest' ? safeLoad(() => loadDependenciesData(pkg.dir, locale), null) : null;
  const dependencyNotes =
    pkg.mode === 'manifest'
      ? safeLoad(() => loadDependenciesNotes(pkg.dir, locale), undefined)
      : undefined;
  const schema =
    pkg.mode === 'manifest' ? safeLoad(() => loadSchemaData(pkg.dir, locale), null) : null;
  const schemaNotes =
    pkg.mode === 'manifest' ? safeLoad(() => loadSchemaNotes(pkg.dir, locale), undefined) : undefined;
  const api = pkg.mode === 'manifest' ? safeLoad(() => loadApiData(pkg.dir, locale), null) : null;
  const apiNotes =
    pkg.mode === 'manifest' ? safeLoad(() => loadApiNotes(pkg.dir, locale), undefined) : undefined;

  const prepared = prepareDocument(pkg, doc, source, {
    findings,
    results,
    dependencies,
    dependencyNotes,
    schema,
    schemaNotes,
    api,
    apiNotes,
  });

  const lintResult = await lintManual({
    dir: pkg.dir,
    config: pkg.config,
    ast: prepared.parsed,
    markdownText: prepared.resolvedMarkdown,
    docRelDir: doc.relDir,
    sourceMap: source.sourceMap,
    configRelFile: pkg.configFile,
    docType: documentKind(doc),
  });

  const holes = collectManifestPlaceholders(pkg, 'warning').map((i) => ({ field: i.field!, placeholder: i.placeholder! }));
  const forPerson = (origin: GapOrigin | null) =>
    origin ? { origin: origin.kind === 'delivery' ? { ...origin, fields: origin.fields.map(formField) } : origin } : {};

  const lint: DocumentLintIssue[] = [
    ...coverGaps(pkg, prepared.parsed.cover, holes).map((field) => ({
      line: null,
      file: null,
      rule: 'template-placeholder',
      severity: 'warning' as const,
      message: field,
      origin: { kind: 'delivery' as const, fields: [formField(field)], cover: true },
    })),
    ...prepared.varIssues.map((i) => ({
      line: i.line ?? null,
      file: i.file ?? null,
      rule: i.code,
      severity: 'error' as const,
      message: i.message,
    })),
    ...prepared.blockIssues.map((i) => ({
      line: i.line ?? null,
      file: i.file ?? null,
      rule: i.code,
      severity: 'error' as const,
      message: i.message,
    })),
    ...lintResult.errors.map((i) => ({
      line: i.line ?? null,
      file: i.file ?? null,
      rule: i.code,
      severity: 'error' as const,
      message: i.message,
    })),
    ...lintResult.warnings.map((i) => ({
      line: i.line ?? null,
      file: i.file ?? null,
      rule: i.code,
      severity: 'warning' as const,
      message: i.message,
      ...forPerson(originOfWarning(pkg, i, holes)),
    })),
  ];

  let build: Freshness = 'missing';
  let staleByData = false;
  const known = fs.existsSync(outPath) ? await knownBuild?.() : undefined;
  if (known) {
    ({ build, staleByData = false } = known);
  } else if (fs.existsSync(outPath)) {
    const normalCheck = await checkPackage({
      pkg,
      final: false,
      pkgData: {
        findings,
        results,
        dependencies,
        ...(dependencyNotes ? { dependencyNotes } : {}),
      },
    });
    const stale = normalCheck.issues.find((i) => i.area === doc.type && i.code === 'doc-stale');
    build = stale ? 'stale' : 'fresh';
    staleByData = stale?.reason === 'delivery';
  }

  const { html, outline } = renderBlocksToHtml(prepared.parsed.blocks, pkg, doc, source);
  const view: DocumentView = {
    type: doc.type,
    code: doc.code || null,
    title: doc.title,
    version: doc.version,
    status: doc.status,
    outline,
    html,
    lint,
    build,
    ...(staleByData ? { staleByData } : {}),
    pdfUrl,
    docxUrl,
    ...(images ? { images } : {}),
  };
  return { status: 200, body: view };
}

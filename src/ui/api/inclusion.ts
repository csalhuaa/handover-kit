import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { z } from 'zod';
import { loadDocumentSource } from '../../document.js';
import { getStrings } from '../../i18n.js';
import { isUserManual, loadPackage, MANUAL_VIEWS, setDocumentIncluded, setManualFields, type LoadedPackage, type ResolvedDocument } from '../../manifest.js';
import { viewChange } from '../../manual-view.js';
import { normalizeEtag } from '../../review.js';
import type { ApiError, DocumentListResponse } from '../contract.js';

export interface InclusionHttpResult {
  status: number;
  etag?: string;
  body: unknown;
}

const etagOf = (file: string): string => createHash('sha256').update(fs.readFileSync(file)).digest('hex');

/** Types cited by the text of a document with `{{docs.<type>…}}` or `{{ref:<type>#…}}`. */
function citations(doc: ResolvedDocument): Set<string> {
  const text = loadDocumentSource(doc.dir, doc.relDir)?.markdown.replace(/<!--[\s\S]*?-->/g, '') ?? '';
  return new Set([...text.matchAll(/\{\{\s*(?:docs\.|ref:)([\w-]+)[.#]/g)].map((m) => m[1]));
}

function listOf(pkg: LoadedPackage): DocumentListResponse {
  const cited = pkg.documents.map((d) => ({ title: d.title, types: citations(d), type: d.type }));
  const entry = (included: boolean) => (d: ResolvedDocument) => ({
    type: d.type,
    title: d.title,
    code: d.code || null,
    included,
    citedBy: cited.filter((c) => c.type !== d.type && c.types.has(d.type)).map((c) => c.title),
    ...(isUserManual(d) ? { view: d.view ?? 'computer' } : {}),
  });
  return { etag: etagOf(pkg.configPath), documents: [...pkg.documents.map(entry(true)), ...pkg.excluded.map(entry(false))] };
}

export function getDocumentListResponse(pkg: LoadedPackage): InclusionHttpResult & { etag: string } {
  const body = listOf(pkg);
  return { status: 200, etag: body.etag, body };
}

export async function patchDocumentResponse(options: { pkg: LoadedPackage; id: string; payload: unknown; ifMatchHeader: string | undefined }): Promise<InclusionHttpResult> {
  const { pkg, id, payload, ifMatchHeader } = options;
  const ui = getStrings(pkg.config.locale).ui;
  const etag = etagOf(pkg.configPath);
  if (normalizeEtag(ifMatchHeader) !== etag) {
    return { status: 409, etag, body: { error: ui.deliveryData.conflict, current: listOf(pkg), etag } satisfies ApiError };
  }
  if (payload && typeof payload === 'object' && 'view' in payload) return patchView(pkg, id, payload);
  const parsed = z.object({ included: z.boolean() }).strict().safeParse(payload);
  if (!parsed.success) return { status: 400, body: { error: ui.deliveryData.invalid('included') } satisfies ApiError };
  if (pkg.mode !== 'manifest' || setDocumentIncluded(pkg.configPath, id, parsed.data.included) === 'unknown') {
    return { status: 404, body: { error: ui.notFound } satisfies ApiError };
  }
  const body = listOf(loadPackage(pkg.dir));
  return { status: 200, etag: body.etag, body };
}

/** What a user manual shows; the answer says which screenshots the new view asks for. */
async function patchView(pkg: LoadedPackage, id: string, payload: unknown): Promise<InclusionHttpResult> {
  const ui = getStrings(pkg.config.locale).ui;
  const parsed = z.object({ view: z.enum(MANUAL_VIEWS) }).strict().safeParse(payload);
  if (!parsed.success) return { status: 400, body: { error: ui.deliveryData.invalid('view') } satisfies ApiError };
  const doc = [...pkg.documents, ...pkg.excluded].find((d) => d.type === id && isUserManual(d));
  if (pkg.mode !== 'manifest' || !doc) return { status: 404, body: { error: ui.notFound } satisfies ApiError };
  const change = await viewChange(doc.dir, doc.view ?? 'computer', parsed.data.view, pkg.config.locale);
  if (setManualFields(pkg.configPath, id, { view: parsed.data.view }) === 'unknown') {
    return { status: 404, body: { error: ui.notFound } satisfies ApiError };
  }
  const body: DocumentListResponse = { ...listOf(loadPackage(pkg.dir)), change };
  return { status: 200, etag: body.etag, body };
}

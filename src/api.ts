import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { z } from 'zod';
import type { Locale } from './config.js';
import { dataContractBaseSchema, DATA_DIRNAME, NOTES_DIRNAME } from './dependencies.js';
import { readGitInfo } from './git.js';
import { getStrings } from './i18n.js';
import type { ApiConfig } from './manifest.js';

export const API_FILENAME = 'api.json';
export const API_REL_PATH = `${DATA_DIRNAME}/${API_FILENAME}`;
export const API_NOTES_FILENAME = 'api.yaml';
export const API_NOTES_REL_PATH = `${NOTES_DIRNAME}/${API_NOTES_FILENAME}`;

const HTTP_METHODS = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options', 'trace'] as const;

const operationSchema = z.object({
  method: z.string(),
  path: z.string(),
  operationId: z.string().nullable(),
  tags: z.array(z.string()),
  summary: z.string().nullable(),
  description: z.string().nullable(),
  deprecated: z.boolean(),
  /** Effective security requirement names (operation level, else document level). Empty: public. */
  security: z.array(z.string()),
  /** Roles declared by the OpenAPI (extension configured in api.rolesExtension). */
  roles: z.array(z.string()),
});

export const apiDataSchema = dataContractBaseSchema.extend({
  extractor: z.literal('api'),
  source: z.object({
    format: z.literal('openapi'),
    specVersion: z.string(),
    location: z.string(),
    method: z.enum(['file', 'url']),
    title: z.string().nullable(),
    apiVersion: z.string().nullable(),
    basePath: z.string().nullable(),
  }),
  tags: z.array(z.object({ name: z.string(), description: z.string().nullable() })),
  securitySchemes: z.array(z.object({ name: z.string(), type: z.string(), scheme: z.string().nullable() })),
  operations: z.array(operationSchema),
});

export type ApiData = z.infer<typeof apiDataSchema>;
export type ApiOperation = z.infer<typeof operationSchema>;

export const apiNotesSchema = z.object({
  /** Tag display: title shown in the document and a description. Keys are OpenAPI tag names. */
  tags: z
    .record(z.object({ title: z.string().optional(), description: z.string().optional() }))
    .default({}),
  /** Per operation, keyed "METHOD /path" as shown in the document (after basePath is removed). */
  operations: z
    .record(z.object({ summary: z.string().optional(), roles: z.array(z.string()).optional() }))
    .default({}),
  /** Text shown for an operation that requires a session but declares no roles. */
  authenticated: z.string().optional(),
});

export type ApiNotes = z.infer<typeof apiNotesSchema>;

export class ApiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ApiError';
  }
}

type Json = Record<string, unknown>;

function asObject(v: unknown): Json {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : {};
}

function asString(v: unknown): string | null {
  return typeof v === 'string' && v.trim() ? v.trim() : null;
}

function securityNames(req: unknown): string[] | null {
  if (!Array.isArray(req)) return null;
  // An empty object in the list ({}) means "no authentication" is accepted: the operation is public.
  if (req.some((r) => r && typeof r === 'object' && Object.keys(r).length === 0)) return [];
  const names = new Set<string>();
  for (const r of req) for (const k of Object.keys(asObject(r))) names.add(k);
  return [...names];
}

function stripBase(p: string, basePath: string | null): string {
  if (!basePath) return p;
  const base = basePath.replace(/\/+$/, '');
  if (p === base) return '/';
  return p.startsWith(`${base}/`) ? p.slice(base.length) : p;
}

/** Normalizes a parsed OpenAPI 3.x (or Swagger 2.0) document into the operations the document lists. */
export function parseOpenApi(
  doc: unknown,
  options: { basePath?: string | null; rolesExtension?: string },
): Pick<ApiData, 'tags' | 'securitySchemes' | 'operations'> & { specVersion: string; title: string | null; apiVersion: string | null } {
  const root = asObject(doc);
  const specVersion = asString(root.openapi) ?? asString(root.swagger);
  if (!specVersion || !root.paths) throw new ApiError('not-openapi');
  const info = asObject(root.info);
  const rolesKey = options.rolesExtension ?? 'x-roles';
  const basePath = options.basePath ?? null;
  const docSecurity = securityNames(root.security) ?? [];

  const tags = (Array.isArray(root.tags) ? root.tags : [])
    .map((t) => asObject(t))
    .filter((t) => asString(t.name))
    .map((t) => ({ name: asString(t.name)!, description: asString(t.description) }));

  const schemesObj = asObject(asObject(root.components).securitySchemes ?? root.securityDefinitions);
  const securitySchemes = Object.entries(schemesObj).map(([name, v]) => {
    const o = asObject(v);
    return { name, type: asString(o.type) ?? 'unknown', scheme: asString(o.scheme) };
  });

  const operations: ApiOperation[] = [];
  for (const [rawPath, item] of Object.entries(asObject(root.paths))) {
    const pathItem = asObject(item);
    // Keep the document's own method order within a path.
    for (const key of Object.keys(pathItem)) {
      const method = key.toLowerCase();
      if (!(HTTP_METHODS as readonly string[]).includes(method)) continue;
      const op = asObject(pathItem[key]);
      const rolesRaw = op[rolesKey] ?? pathItem[rolesKey];
      operations.push({
        method: method.toUpperCase(),
        path: stripBase(rawPath, basePath),
        operationId: asString(op.operationId),
        tags: Array.isArray(op.tags) ? op.tags.filter((t): t is string => typeof t === 'string') : [],
        summary: asString(op.summary),
        description: asString(op.description),
        deprecated: op.deprecated === true,
        security: securityNames(op.security) ?? docSecurity,
        roles: Array.isArray(rolesRaw) ? rolesRaw.filter((r): r is string => typeof r === 'string') : [],
      });
    }
  }
  return { specVersion, title: asString(info.title), apiVersion: asString(info.version), tags, securitySchemes, operations };
}

function parseText(text: string): unknown {
  const trimmed = text.trimStart();
  return trimmed.startsWith('{') ? JSON.parse(text) : YAML.parse(text);
}

export interface ExtractApiOptions {
  packageDir: string;
  repoDir: string;
  config: ApiConfig;
  /** Overrides config.openapi (file path relative to the repository, or http(s) URL). */
  from?: string;
  locale?: Locale;
  extractedAt?: string;
}

export async function extractApi(options: ExtractApiOptions): Promise<{ outPath: string; data: ApiData }> {
  const locale = options.locale ?? 'es';
  const s = getStrings(locale).api;
  const repoDir = path.resolve(options.repoDir);
  const location = options.from ?? options.config.openapi;
  const git = readGitInfo(repoDir, locale, options.packageDir);

  const isUrl = /^https?:\/\//i.test(location);
  let text: string;
  if (isUrl) {
    let res: Response;
    try {
      res = await fetch(location, { headers: { accept: 'application/json, application/yaml;q=0.9, */*;q=0.5' } });
    } catch (err) {
      throw new ApiError(s.fetchFailed(location, err instanceof Error ? err.message : String(err)));
    }
    if (!res.ok) throw new ApiError(s.fetchFailed(location, `HTTP ${res.status}`));
    text = await res.text();
  } else {
    const file = path.resolve(repoDir, location);
    if (!fs.existsSync(file)) throw new ApiError(s.fileMissing(location));
    text = fs.readFileSync(file, 'utf8');
  }

  let parsedDoc: ReturnType<typeof parseOpenApi>;
  try {
    parsedDoc = parseOpenApi(parseText(text), {
      basePath: options.config.basePath ?? null,
      rolesExtension: options.config.rolesExtension,
    });
  } catch {
    throw new ApiError(s.notOpenApi(location));
  }

  const data: ApiData = {
    extractor: 'api',
    source: {
      format: 'openapi',
      specVersion: parsedDoc.specVersion,
      location,
      method: isUrl ? 'url' : 'file',
      title: parsedDoc.title,
      apiVersion: parsedDoc.apiVersion,
      basePath: options.config.basePath ?? null,
    },
    commit: git.commit,
    dirty: git.dirty,
    ...(git.dirtyFiles && git.dirtyFiles.length > 0 ? { dirtyFiles: git.dirtyFiles } : {}),
    extractedAt: options.extractedAt ?? new Date().toISOString(),
    tags: parsedDoc.tags,
    securitySchemes: parsedDoc.securitySchemes,
    operations: parsedDoc.operations,
  };
  const valid = apiDataSchema.parse(data);
  const outPath = path.join(options.packageDir, API_REL_PATH);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, `${JSON.stringify(valid, null, 2)}\n`, 'utf8');
  return { outPath, data: valid };
}

export function loadApiData(packageDir: string): ApiData | null {
  const p = path.join(packageDir, API_REL_PATH);
  if (!fs.existsSync(p)) return null;
  return apiDataSchema.parse(JSON.parse(fs.readFileSync(p, 'utf8')));
}

export function loadApiNotes(packageDir: string): ApiNotes {
  const p = path.join(packageDir, API_NOTES_REL_PATH);
  if (!fs.existsSync(p)) return apiNotesSchema.parse({});
  return apiNotesSchema.parse(YAML.parse(fs.readFileSync(p, 'utf8')) ?? {});
}

/** Key of an operation in notes/api.yaml, as shown in the document. */
export function operationKey(op: ApiOperation): string {
  return `${op.method} ${op.path}`;
}

/**
 * Tags in display order: those listed in notes/api.yaml (in that order), then the OpenAPI's declared
 * tags (document order), then the rest alphabetically. Only tags that group at least one operation.
 */
export function orderedTags(data: ApiData, notes?: ApiNotes): string[] {
  const used = new Set(data.operations.map((o) => o.tags[0] ?? ''));
  const order: string[] = [];
  for (const t of [...Object.keys(notes?.tags ?? {}), ...data.tags.map((x) => x.name)]) {
    if (used.has(t) && !order.includes(t)) order.push(t);
  }
  const rest = [...used].filter((t) => !order.includes(t)).sort((a, b) => a.localeCompare(b));
  return [...order, ...rest];
}

/** Operations of a tag; an operation with several tags appears only under its first one. */
export function operationsOfTag(data: ApiData, tag: string): ApiOperation[] {
  return data.operations.filter((o) => (o.tags[0] ?? '') === tag);
}

export function operationSummary(op: ApiOperation, notes: ApiNotes): string | null {
  return notes.operations[operationKey(op)]?.summary?.trim() || op.summary || null;
}

export function operationRoles(op: ApiOperation, notes: ApiNotes): string[] {
  return notes.operations[operationKey(op)]?.roles ?? op.roles;
}

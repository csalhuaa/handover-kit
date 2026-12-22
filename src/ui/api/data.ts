import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import YAML, { isMap, YAMLMap } from 'yaml';
import { z } from 'zod';
import {
  API_NOTES_REL_PATH,
  apiNotesSchema,
  loadApiData,
  loadApiNotes,
  operationKey,
  operationSummary,
} from '../../api.js';
import type { Locale } from '../../config.js';
import {
  applyLicenseOverrides,
  DEPENDENCIES_NOTES_REL_PATH,
  dependenciesNotesSchema,
  loadDependenciesData,
  loadDependenciesNotes,
  lookupPackagePurpose,
  normalizeLicense,
  refreshSbomExports,
} from '../../dependencies.js';
import { groupUnresolvedLicenses, matchesPackagePattern, vendorOf, type LicenseGroup } from '../../vendors.js';
import { getStrings } from '../../i18n.js';
import type { LoadedPackage } from '../../manifest.js';
import { normalizeEtag, sha256Text } from '../../review.js';
import {
  displayTableName,
  hasMultipleSchemas,
  loadSchemaData,
  loadSchemaNotes,
  qualifiedTableName,
  resolveSchemaTable,
  SCHEMA_NOTES_REL_PATH,
  schemaNotesSchema,
  tableDescription,
} from '../../schema.js';
import type {
  ApiError,
  DataPage,
  DependencyRow,
  EndpointRow,
  NotesKind,
  TableRow,
} from '../contract.js';

const DEFAULT_PAGE_SIZE = 100;
const MAX_PAGE_SIZE = 500;

export interface DataHttpResult {
  status: number;
  etag?: string;
  body: unknown;
}

const VALID_KINDS = new Set<string>(['dependencies', 'schema', 'api']);

const FIELD_BY_KIND: Record<NotesKind, 'purpose' | 'description' | 'summary'> = {
  dependencies: 'purpose',
  schema: 'description',
  api: 'summary',
};

const NOTES_REL_BY_KIND: Record<NotesKind, string> = {
  dependencies: DEPENDENCIES_NOTES_REL_PATH,
  schema: SCHEMA_NOTES_REL_PATH,
  api: API_NOTES_REL_PATH,
};

const notesUpdateSchema = z
  .object({
    key: z.string().min(1),
    field: z.enum(['purpose', 'description', 'summary']),
    value: z.string().nullable(),
  })
  .strict();

const licenseUpdateSchema = z
  .object({
    key: z.string().min(1),
    license: z.string().trim().min(1).max(500),
    source: z.string().trim().min(1).max(2000),
  })
  .strict();

export function parseNotesKind(raw: string): NotesKind | null {
  return VALID_KINDS.has(raw) ? (raw as NotesKind) : null;
}

function readRawNotes(pkgDir: string, kind: NotesKind): {
  filePath: string;
  exists: boolean;
  raw: string;
  etag: string | null;
} {
  const filePath = path.join(pkgDir, NOTES_REL_BY_KIND[kind]);
  if (!fs.existsSync(filePath)) {
    return { filePath, exists: false, raw: '', etag: null };
  }
  const buf = fs.readFileSync(filePath);
  return {
    filePath,
    exists: true,
    raw: buf.toString('utf8'),
    etag: createHash('sha256').update(buf).digest('hex'),
  };
}

function writeYamlAtomic(filePath: string, content: string): string {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const base = path.basename(filePath, '.yaml');
  const tmpPath = path.join(dir, `.${base}.${process.pid}.${randomBytes(6).toString('hex')}.tmp`);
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

function buildDependencyRows(pkgDir: string, locale: Locale): DependencyRow[] {
  const data = loadDependenciesData(pkgDir, locale);
  if (!data) return [];
  const notes = loadDependenciesNotes(pkgDir, locale);
  const packages = applyLicenseOverrides(data.packages, notes.licenses);

  const rows: DependencyRow[] = packages.map((p) => {
    const versionedKey = `${p.name}@${p.version}`;
    const key = Object.prototype.hasOwnProperty.call(notes.purposes, versionedKey)
      ? versionedKey
      : p.name;
    const purpose = lookupPackagePurpose(notes.purposes, p.name, p.version) ?? null;
    const license = p.license ?? null;
    return {
      key,
      name: p.name,
      version: p.version,
      ecosystem: p.ecosystem ?? null,
      scope: p.dev ? 'dev' : 'prod',
      direct: p.direct,
      license,
      noassertion: license === 'NOASSERTION',
      purpose,
    };
  });

  rows.sort((a, b) => {
    if (a.name !== b.name) return a.name.localeCompare(b.name);
    return a.version.localeCompare(b.version);
  });
  return rows;
}

/** Vendor groups of the dependencies page, and the attention filter that does not repeat them. */
function dependencyAttention(
  pkgDir: string,
  locale: Locale,
  q: string,
): { groups: LicenseGroup[]; needsPurpose: (row: DependencyRow) => boolean } {
  const data = loadDependenciesData(pkgDir, locale);
  if (!data) return { groups: [], needsPurpose: () => false };
  const packages = applyLicenseOverrides(data.packages, loadDependenciesNotes(pkgDir, locale).licenses);
  const skipped = new Set(
    packages.filter((p) => p.optional === true && p.installed === false).map((p) => `${p.name}@${p.version}`),
  );
  const groups = groupUnresolvedLicenses(packages).filter(
    (g) => !q || g.vendor.toLowerCase().includes(q) || g.packages.some((p) => p.toLowerCase().includes(q)),
  );
  return {
    groups,
    // The license is handled by vendor above, so a row stays only for its missing purpose (as `check` counts it).
    needsPurpose: (r) => r.scope === 'prod' && r.direct && !r.purpose && !skipped.has(`${r.name}@${r.version}`),
  };
}

function buildTableRows(pkgDir: string, locale: Locale): TableRow[] {
  const data = loadSchemaData(pkgDir, locale);
  if (!data) return [];
  const notes = loadSchemaNotes(pkgDir, locale);
  const multiSchema = hasMultipleSchemas(data);

  const rows: TableRow[] = data.tables.map((t) => {
    const qName = qualifiedTableName(t);
    const bareAmbiguous = resolveSchemaTable(data.tables, t.name).ambiguous === true;
    const key = Object.prototype.hasOwnProperty.call(notes.tables, qName)
      ? qName
      : !bareAmbiguous && Object.prototype.hasOwnProperty.call(notes.tables, t.name)
        ? t.name
        : multiSchema
          ? qName
          : t.name;
    const groupEntry = notes.groups.find((g) =>
      g.tables.some((ref) => ref === qName || (!bareAmbiguous && ref === t.name)),
    );
    const description = tableDescription(t, notes);
    return {
      key,
      name: displayTableName(t, multiSchema),
      group: groupEntry?.title ?? null,
      columns: t.columns.length,
      description,
      undocumented: !description,
    };
  });

  rows.sort((a, b) => a.name.localeCompare(b.name));
  return rows;
}

function buildEndpointRows(pkgDir: string, locale: Locale): EndpointRow[] {
  const data = loadApiData(pkgDir, locale);
  if (!data) return [];
  const notes = loadApiNotes(pkgDir, locale);

  return data.operations.map((op) => ({
    key: operationKey(op),
    method: op.method,
    path: op.path,
    tag: op.tags[0] ?? null,
    summary: operationSummary(op, notes),
  }));
}

function parsePositiveIntParam(
  raw: string | null,
  fallback: number,
  paramName: string,
  locale: Locale,
): { ok: true; value: number } | { ok: false; error: string } {
  if (raw === null || raw === '') {
    return { ok: true, value: fallback };
  }
  if (!/^\d+$/.test(raw) || Number(raw) < 1) {
    return { ok: false, error: getStrings(locale).ui.invalidQuery(paramName) };
  }
  return { ok: true, value: Number(raw) };
}

export function getDataResponse(
  pkg: LoadedPackage,
  kindRaw: string,
  searchParams: URLSearchParams,
): DataHttpResult {
  const locale = pkg.config.locale;
  const kind = parseNotesKind(kindRaw);
  if (!kind) {
    return { status: 404, body: { error: getStrings(locale).ui.notFound } satisfies ApiError };
  }

  const pageParsed = parsePositiveIntParam(searchParams.get('page'), 1, 'page', locale);
  if (!pageParsed.ok) {
    return { status: 400, body: { error: pageParsed.error } satisfies ApiError };
  }
  const sizeParsed = parsePositiveIntParam(
    searchParams.get('pageSize'),
    DEFAULT_PAGE_SIZE,
    'pageSize',
    locale,
  );
  if (!sizeParsed.ok) {
    return { status: 400, body: { error: sizeParsed.error } satisfies ApiError };
  }

  const page = pageParsed.value;
  const pageSize = Math.min(MAX_PAGE_SIZE, sizeParsed.value);
  const q = (searchParams.get('q') ?? '').trim().toLowerCase();
  const attentionRaw = searchParams.get('attention');
  const attentionOnly = attentionRaw === '1' || attentionRaw === 'true';
  const { etag: notesEtag } = readRawNotes(pkg.dir, kind);

  try {
    let rows: Array<DependencyRow | TableRow | EndpointRow>;
    let licenseGroups: LicenseGroup[] | undefined;
    if (kind === 'dependencies') {
      const attention = dependencyAttention(pkg.dir, locale, q);
      licenseGroups = attention.groups;
      let depRows = buildDependencyRows(pkg.dir, locale);
      if (q) depRows = depRows.filter((r) => r.name.toLowerCase().includes(q));
      if (attentionOnly) {
        depRows = depRows.filter(attention.needsPurpose);
      }
      rows = depRows;
    } else if (kind === 'schema') {
      let tableRows = buildTableRows(pkg.dir, locale);
      if (q) tableRows = tableRows.filter((r) => r.name.toLowerCase().includes(q));
      if (attentionOnly) {
        tableRows = tableRows.filter((r) => r.undocumented || !r.description);
      }
      rows = tableRows;
    } else {
      let endpointRows = buildEndpointRows(pkg.dir, locale);
      if (q) {
        endpointRows = endpointRows.filter(
          (r) => r.path.toLowerCase().includes(q) || r.key.toLowerCase().includes(q),
        );
      }
      if (attentionOnly) {
        endpointRows = endpointRows.filter((r) => !r.summary);
      }
      rows = endpointRows;
    }

    const total = rows.length;
    const start = (page - 1) * pageSize;
    const pageRows = rows.slice(start, start + pageSize);
    const body: DataPage<DependencyRow | TableRow | EndpointRow> = {
      total,
      page,
      pageSize,
      rows: pageRows,
      notesEtag,
      ...(licenseGroups ? { licenseGroups } : {}),
    };
    return { status: 200, ...(notesEtag ? { etag: notesEtag } : {}), body };
  } catch (err) {
    return {
      status: 400,
      body: { error: err instanceof Error ? err.message : String(err) } satisfies ApiError,
    };
  }
}

function keyExistsInData(pkgDir: string, kind: NotesKind, key: string, locale: Locale): boolean {
  if (kind === 'dependencies') {
    const data = loadDependenciesData(pkgDir, locale);
    if (!data) return false;
    return data.packages.some((p) => p.name === key || `${p.name}@${p.version}` === key);
  }
  if (kind === 'schema') {
    const data = loadSchemaData(pkgDir, locale);
    if (!data) return false;
    const resolved = resolveSchemaTable(data.tables, key);
    return resolved.table !== null;
  }
  const data = loadApiData(pkgDir, locale);
  if (!data) return false;
  return data.operations.some((op) => operationKey(op) === key);
}

/** A name, a name@version or a vendor pattern that matches at least one extracted package. */
function licenseKeyMatches(pkgDir: string, key: string, locale: Locale): boolean {
  const data = loadDependenciesData(pkgDir, locale);
  if (!data) return false;
  return data.packages.some(
    (p) =>
      p.name === key ||
      `${p.name}@${p.version}` === key ||
      (vendorOf(p).pattern === key && matchesPackagePattern(key, p.name)),
  );
}

function ensureMapAt(doc: YAML.Document, pathSegments: string[]): void {
  if (!isMap(doc.contents)) {
    doc.contents = new YAMLMap();
  }
  for (let len = 1; len <= pathSegments.length; len++) {
    const sub = pathSegments.slice(0, len);
    const existing = doc.getIn(sub, true);
    if (!isMap(existing)) {
      doc.setIn(sub, new YAMLMap());
    }
  }
}

function deleteIfEmptyMap(doc: YAML.Document, pathSegments: string[]): void {
  const node = doc.getIn(pathSegments, true);
  if (isMap(node) && node.items.length === 0) {
    doc.deleteIn(pathSegments);
  }
}

export function patchNotesResponse(options: {
  pkg: LoadedPackage;
  kindRaw: string;
  payload: unknown;
  ifMatchHeader: string | undefined;
}): DataHttpResult {
  const { pkg, kindRaw, payload, ifMatchHeader } = options;
  const locale = pkg.config.locale;
  const ui = getStrings(locale).ui;

  const kind = parseNotesKind(kindRaw);
  if (!kind) {
    return { status: 404, body: { error: ui.notFound } satisfies ApiError };
  }

  const isLicense =
    kind === 'dependencies' && typeof payload === 'object' && payload !== null && 'license' in payload;
  const parsed = isLicense ? licenseUpdateSchema.safeParse(payload) : notesUpdateSchema.safeParse(payload);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((i) => `${i.path.join('.') || '<root>'}: ${i.message}`)
      .join('; ');
    return { status: 400, body: { error: ui.notesInvalidBody(details) } satisfies ApiError };
  }

  const { key } = parsed.data;
  const license = 'license' in parsed.data ? parsed.data : null;
  const { field, value } = 'field' in parsed.data ? parsed.data : { field: null, value: null };
  if (!license && field !== FIELD_BY_KIND[kind]) {
    return {
      status: 400,
      body: {
        error: ui.notesInvalidBody(`field "${field}" is not valid for "${kind}"`),
      } satisfies ApiError,
    };
  }

  const notesRel = NOTES_REL_BY_KIND[kind];
  const { filePath, exists, raw, etag: currentEtag } = readRawNotes(pkg.dir, kind);
  const normalizedIfMatch = normalizeEtag(ifMatchHeader);

  if (exists) {
    if (!normalizedIfMatch || normalizedIfMatch !== currentEtag) {
      let current: unknown = undefined;
      try {
        current =
          kind === 'dependencies'
            ? loadDependenciesNotes(pkg.dir, locale)
            : kind === 'schema'
              ? loadSchemaNotes(pkg.dir, locale)
              : loadApiNotes(pkg.dir, locale);
      } catch {
        current = undefined;
      }
      const body: ApiError = {
        error: ui.notesConflict(notesRel),
        current,
        etag: currentEtag ?? undefined,
      };
      return { status: 409, ...(currentEtag ? { etag: currentEtag } : {}), body };
    }
  } else if (
    normalizedIfMatch !== null &&
    normalizedIfMatch !== 'null' &&
    normalizedIfMatch !== '*'
  ) {
    const body: ApiError = {
      error: ui.notesConflict(notesRel),
      current: null,
    };
    return { status: 409, body };
  }

  let keyValid = false;
  try {
    keyValid = license ? licenseKeyMatches(pkg.dir, key, locale) : keyExistsInData(pkg.dir, kind, key, locale);
  } catch (err) {
    return {
      status: 400,
      body: { error: err instanceof Error ? err.message : String(err) } satisfies ApiError,
    };
  }
  if (!keyValid) {
    return { status: 400, body: { error: ui.notesUnknownKey(key) } satisfies ApiError };
  }

  const doc = raw.trim() ? YAML.parseDocument(raw) : new YAML.Document(new YAMLMap());
  if (doc.errors.length > 0) {
    return {
      status: 400,
      body: {
        error: ui.notesInvalidBody(doc.errors.map((e) => e.message).join('; ')),
      } satisfies ApiError,
    };
  }
  if (doc.contents === null) {
    doc.contents = new YAMLMap();
  }
  if (!isMap(doc.contents)) {
    return {
      status: 400,
      body: { error: ui.notesInvalidBody('root must be a YAML mapping') } satisfies ApiError,
    };
  }

  const shouldRemove = !license && (value === null || value.trim() === '');
  if (license) {
    ensureMapAt(doc, ['licenses']);
    doc.setIn(['licenses', key], doc.createNode({ license: normalizeLicense(license.license), source: license.source }));
  } else if (kind === 'dependencies') {
    if (shouldRemove) {
      if (isMap(doc.get('purposes', true))) {
        doc.deleteIn(['purposes', key]);
      }
    } else {
      ensureMapAt(doc, ['purposes']);
      doc.setIn(['purposes', key], value);
    }
  } else if (kind === 'schema') {
    if (shouldRemove) {
      if (isMap(doc.getIn(['tables', key], true))) {
        doc.deleteIn(['tables', key, 'description']);
        deleteIfEmptyMap(doc, ['tables', key]);
      }
    } else {
      ensureMapAt(doc, ['tables', key]);
      doc.setIn(['tables', key, 'description'], value);
    }
  } else {
    if (shouldRemove) {
      if (isMap(doc.getIn(['operations', key], true))) {
        doc.deleteIn(['operations', key, 'summary']);
        deleteIfEmptyMap(doc, ['operations', key]);
      }
    } else {
      ensureMapAt(doc, ['operations', key]);
      doc.setIn(['operations', key, 'summary'], value);
    }
  }

  const js = doc.toJS() ?? {};
  const validated =
    kind === 'dependencies'
      ? dependenciesNotesSchema.safeParse(js)
      : kind === 'schema'
        ? schemaNotesSchema.safeParse(js)
        : apiNotesSchema.safeParse(js);
  if (!validated.success) {
    const details = validated.error.issues
      .map((i) => `${i.path.join('.') || '<root>'}: ${i.message}`)
      .join('; ');
    return { status: 400, body: { error: ui.notesInvalidBody(details) } satisfies ApiError };
  }

  const newEtag = writeYamlAtomic(filePath, doc.toString({ lineWidth: 0 }));

  if (license) {
    try {
      if (pkg.manifest) refreshSbomExports(pkg.dir, pkg.manifest.delivery.product, locale);
    } catch {
      // the license is saved; the SBOM files are refreshed again by sync and build
    }
    return {
      status: 200,
      etag: newEtag,
      body: { key, license: normalizeLicense(license.license), source: license.source },
    };
  }

  let updatedRow: DependencyRow | TableRow | EndpointRow | null = null;
  if (kind === 'dependencies') {
    updatedRow = buildDependencyRows(pkg.dir, locale).find((r) => r.key === key) ?? null;
  } else if (kind === 'schema') {
    updatedRow = buildTableRows(pkg.dir, locale).find((r) => r.key === key) ?? null;
  } else {
    updatedRow = buildEndpointRows(pkg.dir, locale).find((r) => r.key === key) ?? null;
  }

  return {
    status: 200,
    etag: newEtag,
    body: updatedRow ?? { key, field, value: shouldRemove ? null : value },
  };
}

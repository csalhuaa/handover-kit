import fs from 'node:fs';
import path from 'node:path';
import YAML, { isSeq, YAMLMap, YAMLSeq, isMap, isScalar } from 'yaml';
import { z } from 'zod';
import {
  useValidationLanguage,
  brandSchema,
  ConfigError,
  createAppSchema,
  loadConfig,
  type HandoverConfig,
  type Locale,
} from './config.js';
import { getStrings } from './i18n.js';
import { DESTINATIONS } from './plan.js';
import { setConfiguredTools } from './tools.js';

export const MANIFEST_FILENAME = 'handover.yaml';
export const LEGACY_CONFIG_FILENAME = 'handover.config.yaml';

export const DOCUMENT_TYPES = [
  'manual-usuario',
  'manual-despliegue',
  'informe-verificacion',
  'acta-entrega',
  'pruebas-aceptacion',
  'notas-version',
  'manual-tecnico',
  'diccionario-datos',
  'dependencias-licencias',
  'guias-rapidas',
  'guia-visual',
] as const;

export type DocumentType = (typeof DOCUMENT_TYPES)[number];
export type DocumentLevel = 'core' | 'recommended' | 'custom';

/** `type` value of a document that is not part of the built-in catalog; it is keyed by its `id`. */
export const CUSTOM_DOCUMENT_TYPE = 'personalizado';
export const CUSTOM_ID_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const CUSTOM_CODE_PATTERN = /^[A-Z0-9]{1,6}$/;

/** What a user manual shows. Absent means `computer`; `computer-phone` adds the phone only where it changes. */
export const MANUAL_VIEWS = ['computer', 'phone', 'computer-phone'] as const;
export type ManualView = (typeof MANUAL_VIEWS)[number];

export function isManualView(value: string): value is ManualView {
  return (MANUAL_VIEWS as readonly string[]).includes(value);
}

export interface DocumentCatalogEntry {
  sigla: string;
  level: DocumentLevel;
  chapterPageBreak: boolean;
  /** Default page orientation of the type (portrait when omitted). */
  orientation?: 'landscape';
  titles: Record<Locale, string>;
}

export const DOCUMENT_CATALOG: Record<DocumentType, DocumentCatalogEntry> = {
  'manual-usuario': {
    sigla: 'MU',
    level: 'core',
    chapterPageBreak: true,
    titles: { es: 'Manual de usuario', en: 'User manual' },
  },
  'manual-despliegue': {
    sigla: 'MD',
    level: 'core',
    chapterPageBreak: true,
    titles: { es: 'Manual de despliegue y operación', en: 'Deployment and operations manual' },
  },
  'informe-verificacion': {
    sigla: 'IVF',
    level: 'core',
    chapterPageBreak: false,
    titles: { es: 'Informe de verificación funcional', en: 'Functional verification report' },
  },
  'acta-entrega': {
    sigla: 'AE',
    level: 'core',
    chapterPageBreak: false,
    titles: { es: 'Acta de entrega y conformidad', en: 'Delivery and acceptance certificate' },
  },
  'pruebas-aceptacion': {
    sigla: 'PA',
    level: 'recommended',
    chapterPageBreak: false,
    titles: { es: 'Plan y casos de pruebas de aceptación', en: 'Acceptance test plan and cases' },
  },
  'notas-version': {
    sigla: 'NV',
    level: 'recommended',
    chapterPageBreak: false,
    titles: { es: 'Notas de versión', en: 'Release notes' },
  },
  'manual-tecnico': {
    sigla: 'MT',
    level: 'recommended',
    chapterPageBreak: false,
    titles: { es: 'Manual técnico', en: 'Technical manual' },
  },
  'diccionario-datos': {
    sigla: 'DD',
    level: 'recommended',
    chapterPageBreak: true,
    titles: { es: 'Diccionario de datos', en: 'Data dictionary' },
  },
  'dependencias-licencias': {
    sigla: 'IL',
    level: 'recommended',
    chapterPageBreak: false,
    titles: {
      es: 'Inventario de dependencias y licencias',
      en: 'Dependencies and licenses inventory',
    },
  },
  'guias-rapidas': {
    sigla: 'GR',
    level: 'recommended',
    chapterPageBreak: true,
    titles: { es: 'Guías rápidas', en: 'Quick guides' },
  },
  'guia-visual': {
    sigla: 'GV',
    level: 'recommended',
    chapterPageBreak: true,
    orientation: 'landscape',
    titles: { es: 'Guía visual', en: 'Visual guide' },
  },
};

export function isDocumentType(value: string): value is DocumentType {
  return (DOCUMENT_TYPES as readonly string[]).includes(value);
}

export function documentCodeFromSigla(codePrefix: string, sigla: string): string {
  return `${codePrefix}-${sigla}-001`;
}

export function documentCode(codePrefix: string, type: DocumentType): string {
  return documentCodeFromSigla(codePrefix, DOCUMENT_CATALOG[type].sigla);
}

export interface ResolvedDocumentEntry {
  /** Folder name, variable key ({{docs.<key>.*}}) and CLI argument: the built-in type or the custom id. */
  key: string;
  title: string;
  sigla: string;
  level: DocumentLevel;
  chapterPageBreak: boolean;
  landscape?: boolean;
  custom: boolean;
  /** A user manual: the plain `manual-usuario` or another one with its own id. */
  userManual?: true;
}

/** True for the user manual and for every additional one (one per application). */
export function isUserManual(doc: { type: string; userManual?: boolean }): boolean {
  return doc.userManual === true || doc.type === 'manual-usuario';
}

/** Catalog kind of a document: which template, skill and rules apply to it. */
export function documentKind(doc: { type: string; custom?: boolean; userManual?: boolean }): string {
  return doc.custom ? CUSTOM_DOCUMENT_TYPE : isUserManual(doc) ? 'manual-usuario' : doc.type;
}

/** Single place that turns a manifest entry (built-in or custom) into its catalog data. */
export function resolveDocumentEntry(entry: DocumentEntry, locale: Locale): ResolvedDocumentEntry {
  if (entry.type === CUSTOM_DOCUMENT_TYPE) {
    const id = entry.id ?? '';
    return {
      key: id,
      title: entry.title ?? id,
      sigla: entry.code ?? '',
      level: 'custom',
      chapterPageBreak: entry.chapterPageBreak ?? true,
      custom: true,
    };
  }
  const cat = DOCUMENT_CATALOG[entry.type];
  const extraManual = entry.type === 'manual-usuario' && entry.id !== undefined;
  return {
    key: extraManual ? entry.id! : entry.type,
    title: entry.title ?? cat.titles[locale],
    sigla: extraManual ? (entry.code ?? '') : cat.sigla,
    ...(entry.type === 'manual-usuario' ? { userManual: true as const } : {}),
    level: cat.level,
    chapterPageBreak: entry.chapterPageBreak ?? cat.chapterPageBreak,
    ...(cat.orientation === 'landscape' ? { landscape: true } : {}),
    custom: false,
  };
}

/** Problems (localized) of the fields that define a custom document; empty when valid. */
export function customDocumentProblems(
  locale: Locale,
  fields: { id?: string; title?: string; code?: string },
): string[] {
  const m = getStrings(locale).manifest;
  const problems: string[] = [];
  if (!fields.id) {
    problems.push(m.customIdRequired);
  } else if (!CUSTOM_ID_PATTERN.test(fields.id)) {
    problems.push(m.customIdInvalid(fields.id));
  } else if (isDocumentType(fields.id) || fields.id === CUSTOM_DOCUMENT_TYPE) {
    problems.push(m.customIdReserved(fields.id));
  }
  if (!fields.title || !fields.title.trim()) problems.push(m.customTitleRequired);
  if (!fields.code) {
    problems.push(m.customCodeRequired);
  } else if (!CUSTOM_CODE_PATTERN.test(fields.code)) {
    problems.push(m.customCodeInvalid(fields.code));
  }
  return problems;
}

export function sanitizeFilename(name: string): string {
  return name
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/, '');
}

export function getDocumentOutputFilename(
  doc: Pick<ResolvedDocument, 'code' | 'title' | 'version'>,
  mode: 'manifest' | 'legacy',
  titleOverride?: string,
): string {
  if (mode === 'legacy') {
    return 'manual.docx';
  }
  const title = titleOverride ?? doc.title;
  const base = sanitizeFilename(`${doc.code} ${title} v${doc.version}`);
  return `${base}.docx`;
}

export const documentTypeSchema = z.enum([...DOCUMENT_TYPES, CUSTOM_DOCUMENT_TYPE]);
export const documentStatusSchema = z.enum(['draft', 'review', 'final']);

export const DEFAULT_ATTENTION_LICENSES = [
  'GPL-2.0-only',
  'GPL-2.0-or-later',
  'GPL-3.0-only',
  'GPL-3.0-or-later',
  'AGPL-3.0-only',
  'AGPL-3.0-or-later',
  'SSPL-1.0',
] as const;

export const dependenciesConfigSchema = z.object({
  attention: z.array(z.string().min(1)).default([...DEFAULT_ATTENTION_LICENSES]),
  exclude: z.array(z.string().min(1)).default([]),
  /** SBOM (CycloneDX or SPDX JSON) to import, relative to the repository; one path or several. Merged with any Node lockfile. */
  sbom: z.union([z.string().min(1), z.array(z.string().min(1)).min(1)]).optional(),
  /** Command that regenerates the SBOM; `handover sync` runs it in the repository first. One string = shell line; a list = argv (no shell). */
  sbomCommand: z.union([z.string().min(1), z.array(z.string().min(1)).min(1)]).optional(),
});

export const schemaConfigSchema = z.object({
  /**
   * Database engine for the extraction. PostgreSQL: `pglite` (embedded, no Docker), `docker` (disposable container)
   * or `url` (existing database, see urlEnv); `postgres` is the legacy value: pglite, or url when urlEnv is set.
   * Other dialects: `sqlite` (database file, SQL files or Android Room, see database/sql/room) and `mysql`
   * (existing database with urlEnv, or a disposable mysql container with migrate).
   */
  engine: z.enum(['postgres', 'pglite', 'docker', 'url', 'sqlite', 'mysql']).default('postgres'),
  /** Command run in the repository to create the schema (the project's own migration command). */
  migrate: z.string().min(1).optional(),
  /** Docker image for the disposable database (default postgres:16-alpine, or mysql:8 with engine: mysql). */
  image: z.string().min(1).optional(),
  /** Use an existing database instead of a container: the name of the env var holding its URL. */
  urlEnv: z.string().min(1).optional(),
  /** engine: sqlite: an existing SQLite database file (path relative to the repository), read-only. */
  database: z.string().min(1).optional(),
  /** engine: sqlite: SQL files or globs (relative to the repository) applied in order to an in-memory database. */
  sql: z.array(z.string().min(1)).min(1).optional(),
  /** engine: sqlite: Android Room module directory (exported schema JSON, or the generated *_Impl after a build). */
  room: z.string().min(1).optional(),
  /** Schemas to read (MySQL: database names; by default the connected database). */
  schemas: z.array(z.string().min(1)).min(1).default(['public']),
  /** Server version to record instead of the one reported by the extraction engine (PGlite reports its own). */
  serverVersion: z.string().min(1).optional(),
  /** Tables to leave out (migration bookkeeping, for example). */
  excludeTables: z.array(z.string().min(1)).default([]),
  /** Extra env vars for the migration command; values may use {host} {port} {user} {password} {database} {url}. */
  env: z.record(z.string(), z.string()).default({}),
});

export type SchemaConfig = z.infer<typeof schemaConfigSchema>;

/** Locations of external tools (the env vars HANDOVER_DRAWIO / HANDOVER_SOFFICE win over these). */
export const toolsConfigSchema = z.object({
  drawio: z.string().min(1).optional(),
  soffice: z.string().min(1).optional(),
});

export type ToolsConfig = z.infer<typeof toolsConfigSchema>;

export const apiConfigSchema = z.object({
  /** OpenAPI document: a file path relative to the repository, or the http(s) URL of the running app. */
  openapi: z.string().min(1),
  /** Prefix removed from every path in the document (for example "/api"). */
  basePath: z.string().min(1).optional(),
  /** OpenAPI extension that lists the roles allowed on an operation. */
  rolesExtension: z.string().min(1).default('x-roles'),
});

export type ApiConfig = z.infer<typeof apiConfigSchema>;

export const factsConfigSchema = z.object({
  /** Heuristic scan of code for environment reads (process.env.X, os.getenv...). Default on. */
  codeEnv: z.boolean().default(true),
  /** Extra directories (relative to the repository) with migrations. */
  migrations: z.array(z.string().min(1)).default([]),
  /** Paths (prefixes, relative to the repository) never scanned. */
  exclude: z.array(z.string().min(1)).default([]),
  /** Globs (relative to the repository) of the compose files the extractor reads. Empty: all of them. */
  compose: z.array(z.string().min(1)).default([]),
});

export type FactsConfig = z.infer<typeof factsConfigSchema>;

export const pdfConfigSchema = z.object({
  /** auto: Word (Windows) o LibreOffice; docker solo si se pide aquí de forma explícita. */
  engine: z.enum(['auto', 'word', 'libreoffice', 'docker', 'none']).default('auto'),
  /** Imagen con LibreOffice para engine: docker. */
  image: z.string().min(1).optional(),
});

export type PdfConfig = z.infer<typeof pdfConfigSchema>;

export type DocumentStatus = z.infer<typeof documentStatusSchema>;

const stringOrDateSchema = z.union([
  z.string().min(1),
  z.date().transform((d) => d.toISOString().slice(0, 10)),
]);

function createCommitSchema(locale: Locale) {
  const m = getStrings(locale).manifest;
  return z
    .string({
      error: (issue) => (issue.input === undefined ? m.commitRequired : m.commitMustBeQuoted),
    })
    .min(1);
}

const personRefSchema = z.object({
  name: z.string().min(1),
  role: z.string().min(1).optional(),
});

const contactSchema = z.object({
  role: z.string().min(1),
  name: z.string().min(1),
  phone: z.string().optional(),
  email: z.string().optional(),
  /** The support channel the documents print. */
  support: z.boolean().optional(),
});

const environmentSchema = z.object({
  name: z.string().min(1),
  url: z.string().min(1),
  note: z.string().optional(),
  /** Trial platform that is not the client's destination; its details are in delivery.plan.temporary. */
  temporary: z.boolean().optional(),
});

const technicalDeliverableSchema = z.object({
  name: z.string().min(1),
  detail: z.string().optional(),
});

const unknown = z.literal('unknown');
const optionalText = z.string().min(1).optional();

/** Decisions taken before writing (see plan.ts). Every part and every field is optional. */
export const planSchema = z.object({
  destination: z
    .union([
      unknown,
      z.object({
        type: z.enum(DESTINATIONS),
        service: optionalText,
        system: optionalText,
        domain: optionalText,
        https: optionalText,
        operator: optionalText,
        distribution: optionalText,
      }),
    ])
    .optional(),
  temporary: z
    .union([unknown, z.literal('none'), z.object({ platform: optionalText, until: stringOrDateSchema.optional(), moveData: z.enum(['yes', 'no']).optional() })])
    .optional(),
  handover: z.union([unknown, z.enum(['source', 'running', 'both'])]).optional(),
  accounts: z.union([unknown, z.literal('none'), z.array(z.object({ service: z.string().min(1), owner: optionalText, payer: optionalText }))]).optional(),
  support: z
    .union([unknown, z.object({ duration: optionalText, start: optionalText, covered: optionalText, excluded: optionalText, hours: optionalText, response: optionalText })])
    .optional(),
  acceptance: z
    .union([
      unknown,
      z.object({
        testers: z.array(z.object({ name: z.string().min(1), role: optionalText })).optional(),
        where: optionalText,
        from: stringOrDateSchema.optional(),
        to: stringOrDateSchema.optional(),
      }),
    ])
    .optional(),
});

function createDeliverySchema(locale: Locale) {
  const m = getStrings(locale).manifest;
  const membersFormat = (issue: { input?: unknown }) => (issue.input === undefined ? undefined : m.providerMembersFormat);
  // An internal delivery has no client: the team itself receives it, so the client is the provider when left out.
  const withInternalClient = (input: unknown): unknown => {
    if (!input || typeof input !== 'object') return input;
    const d = input as Record<string, unknown>;
    if (d.internal !== true || d.client !== undefined) return input;
    const provider = d.provider as { name?: unknown } | undefined;
    return { ...d, client: { organization: typeof provider?.name === 'string' && provider.name ? provider.name : '-' } };
  };
  return z.preprocess(withInternalClient, z.object({
    /** Internal delivery: no client data, no signatures, and procedures need no `Quién` block. */
    internal: z.boolean().optional(),
    codePrefix: z.string().min(1, m.codePrefixRequired),
    product: z.object({
      name: z.string().min(1),
      version: z.string().min(1),
    }),
    source: z
      .object({
        repo: z.string().min(1).default('../..'),
        commit: createCommitSchema(locale),
        branch: z.string().min(1).optional(),
      })
      .optional(),
    /** Commit of the previous delivery: the start of the range listed by [[CAMBIOS]] (last tag when absent). `root`: first delivery, the whole history up to the delivered commit. */
    previousCommit: z.string().min(1).optional(),
    client: z.object({
      organization: z.string().min(1),
      representative: personRefSchema.optional(),
      /** Tax identifier of the organization (shown in [[PARTES]]). */
      taxId: z.string().min(1).optional(),
      address: z.string().min(1).optional(),
    }),
    approver: personRefSchema.optional(),
    provider: z.object({
      name: z.string().min(1),
      taxId: z.string().min(1).optional(),
      address: z.string().min(1).optional(),
      members: z
        .array(z.string({ error: membersFormat }).min(1), { error: membersFormat })
        .default([]),
    }),
    contacts: z.array(contactSchema).default([]),
    environments: z.array(environmentSchema).default([]),
    dates: z.object({
      delivery: stringOrDateSchema,
      signature: stringOrDateSchema.optional(),
    }),
    technicalDeliverables: z.array(technicalDeliverableSchema).default([]),
    plan: planSchema.optional(),
    /** Optional data the person declared as not applying ("client.taxId"). Absent and not listed here: still undecided. */
    notApplicable: z.array(z.string().min(1)).optional(),
  }));
}

export const deliverySchema = createDeliverySchema('es');

export const documentEntrySchema = z.object({
  type: documentTypeSchema,
  version: z.string().min(1).default('1.0'),
  status: documentStatusSchema.default('draft'),
  title: z.string().min(1).optional(),
  audience: z.string().min(1).optional(),
  chapterPageBreak: z.boolean().optional(),
  /** For `type: personalizado` and additional user manuals: slug that keys the document (folder, variables, CLI). */
  id: z.string().optional(),
  /** Same documents: short uppercase sigla used in the document code. */
  code: z.string().optional(),
  /** Only user manuals: which screen they show (absent: computer). */
  view: z.enum(MANUAL_VIEWS).optional(),
  /** Only user manuals: the application it covers, when the package has one manual per application. */
  application: z.string().min(1).optional(),
  /** false: the document is out of this delivery. Its files stay; nothing builds, checks or cites it. */
  included: z.boolean().optional(),
});

export function createManifestSchema(locale: Locale) {
  useValidationLanguage(locale);
  const m = getStrings(locale).manifest;
  return z
    .object({
      locale: z.enum(['es', 'en']).default('es'),
      brand: brandSchema.default({
        primaryColor: '#1F3A5F',
        font: 'Calibri',
      }),
      app: createAppSchema(locale).prefault({
        viewport: { width: 1366, height: 800 },
        roles: [],
      }),
      delivery: createDeliverySchema(locale),
      dependencies: dependenciesConfigSchema.optional(),
      schema: schemaConfigSchema.optional(),
      api: apiConfigSchema.optional(),
      facts: factsConfigSchema.optional(),
      pdf: pdfConfigSchema.optional(),
      tools: toolsConfigSchema.optional(),
      documents: z.array(documentEntrySchema).default([]),
    })
    .superRefine((manifest, ctx) => {
      const seen = new Set<string>();
      const siglas = new Set<string>();
      manifest.documents.forEach((doc, idx) => {
        if (doc.type === CUSTOM_DOCUMENT_TYPE) {
          for (const message of customDocumentProblems(manifest.locale, doc)) {
            ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['documents', idx], message });
          }
        } else if (doc.type === 'manual-usuario' && (doc.id !== undefined || doc.code !== undefined)) {
          // An additional user manual is identified like a custom document.
          for (const message of customDocumentProblems(manifest.locale, doc)) {
            ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['documents', idx], message });
          }
        } else if (doc.id !== undefined || doc.code !== undefined) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['documents', idx],
            message: m.customFieldsOnlyCustom(doc.type),
          });
        }
        if (doc.type !== 'manual-usuario' && (doc.view !== undefined || doc.application !== undefined)) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['documents', idx], message: m.manualFieldsOnlyManual(doc.type) });
        }
        const resolved = resolveDocumentEntry(doc, manifest.locale);
        const isDuplicateKey = Boolean(resolved.key && seen.has(resolved.key));
        if (isDuplicateKey) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['documents', idx, doc.id !== undefined ? 'id' : 'type'],
            message: m.duplicateDocType(resolved.key),
          });
        }
        if (resolved.sigla && siglas.has(resolved.sigla) && !isDuplicateKey) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['documents', idx, doc.code !== undefined ? 'code' : 'type'],
            message: m.customCodeDuplicate(resolved.sigla),
          });
        }
        if (resolved.key) seen.add(resolved.key);
        if (resolved.sigla) siglas.add(resolved.sigla);
      });
    });
}

export const handoverManifestSchema = createManifestSchema('es');

export type DeliveryConfig = z.infer<typeof deliverySchema>;
export type DocumentEntry = z.infer<typeof documentEntrySchema>;
export type HandoverManifest = z.infer<typeof handoverManifestSchema>;

export interface ResolvedDocument {
  /** Document key: the built-in type, or the `id` of a custom document. */
  type: string;
  custom?: boolean;
  code: string;
  version: string;
  status: DocumentStatus;
  title: string;
  audience?: string;
  /** Printed on landscape pages (flows use their wide drawing). */
  landscape?: boolean;
  chapterPageBreak: boolean;
  dir: string;
  relDir: string;
  /** A user manual (the plain one or an additional one). */
  userManual?: boolean;
  view?: ManualView;
  application?: string;
}

export interface LoadedPackage {
  mode: 'manifest' | 'legacy';
  dir: string;
  configFile: typeof MANIFEST_FILENAME | typeof LEGACY_CONFIG_FILENAME;
  configPath: string;
  manifest?: HandoverManifest;
  config: HandoverConfig;
  /** The documents of the delivery, in order. */
  documents: ResolvedDocument[];
  /** Listed in the manifest with `included: false`. */
  excluded: ResolvedDocument[];
}

export function loadManifest(manifestPath: string): HandoverManifest {
  const resolved = path.resolve(manifestPath);
  const defaultM = getStrings('es').manifest;
  if (!fs.existsSync(resolved)) {
    throw new ConfigError(resolved, defaultM.fileNotFound);
  }

  let raw: unknown;
  try {
    const content = fs.readFileSync(resolved, 'utf8');
    raw = YAML.parse(content);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new ConfigError(resolved, defaultM.yamlParseError(msg));
  }

  if (raw === null || raw === undefined || typeof raw !== 'object') {
    throw new ConfigError(resolved, defaultM.mustBeMapping);
  }

  const locale: Locale =
    'locale' in raw && (raw as { locale?: unknown }).locale === 'en' ? 'en' : 'es';
  const m = getStrings(locale).manifest;

  const parsed = createManifestSchema(locale).safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => {
        const field = issue.path.length > 0 ? issue.path.join('.') : '<root>';
        return `  - ${field}: ${issue.message}`;
      })
      .join('\n');
    throw new ConfigError(resolved, m.validationFailed(details));
  }

  // Tool locations are process-wide settings of the project being processed (doctor, diagrams and PDF read them).
  setConfiguredTools(parsed.data.tools, path.dirname(resolved));
  return parsed.data;
}

export function manifestToConfig(manifest: HandoverManifest): HandoverConfig {
  return {
    locale: manifest.locale,
    organization: manifest.delivery.client.organization,
    author: manifest.delivery.provider.name,
    ...(manifest.delivery.internal ? { internal: true } : {}),
    brand: manifest.brand,
    app: manifest.app,
  };
}

/** True when the folder has a manifest (current or legacy), valid or not. */
export function hasPackageManifest(dir: string): boolean {
  return [MANIFEST_FILENAME, LEGACY_CONFIG_FILENAME].some((name) => fs.existsSync(path.join(path.resolve(dir), name)));
}

export function loadPackage(dir: string): LoadedPackage {
  const packageDir = path.resolve(dir);
  const manifestPath = path.join(packageDir, MANIFEST_FILENAME);
  if (fs.existsSync(manifestPath)) {
    const manifest = loadManifest(manifestPath);
    const config = manifestToConfig(manifest);
    const resolved = manifest.documents.map((doc) => {
      const r = resolveDocumentEntry(doc, manifest.locale);
      return {
        type: r.key,
        custom: r.custom,
        code: documentCodeFromSigla(manifest.delivery.codePrefix, r.sigla),
        version: doc.version,
        status: doc.status,
        title: r.title,
        audience: doc.audience,
        chapterPageBreak: r.chapterPageBreak,
        ...(r.landscape ? { landscape: true } : {}),
        ...(r.userManual ? { userManual: true } : {}),
        ...(doc.view ? { view: doc.view } : {}),
        ...(doc.application ? { application: doc.application } : {}),
        dir: path.join(packageDir, 'documents', r.key),
        relDir: `documents/${r.key}`,
        included: doc.included !== false,
      };
    });
    return {
      mode: 'manifest',
      dir: packageDir,
      configFile: MANIFEST_FILENAME,
      configPath: manifestPath,
      manifest,
      config,
      documents: resolved.filter((d) => d.included).map(({ included: _, ...d }) => d),
      excluded: resolved.filter((d) => !d.included).map(({ included: _, ...d }) => d),
    };
  }

  const legacyPath = path.join(packageDir, LEGACY_CONFIG_FILENAME);
  if (fs.existsSync(legacyPath)) {
    const config = loadConfig(legacyPath);
    return {
      mode: 'legacy',
      dir: packageDir,
      configFile: LEGACY_CONFIG_FILENAME,
      configPath: legacyPath,
      config,
      excluded: [],
      documents: [
        {
          type: 'manual-usuario',
          code: '',
          version: '1.0',
          status: 'draft',
          title: DOCUMENT_CATALOG['manual-usuario'].titles[config.locale],
          userManual: true,
          chapterPageBreak: true,
          dir: path.join(packageDir, 'manual-usuario'),
          relDir: 'manual-usuario',
        },
      ],
    };
  }

  throw new ConfigError(
    manifestPath,
    getStrings('es').manifest.neitherConfigExists(MANIFEST_FILENAME, LEGACY_CONFIG_FILENAME),
  );
}

/**
 * Adds a document entry to `documents:` in handover.yaml using the yaml Document API
 * so comments and formatting are preserved. Returns true if added, false if already present.
 */
export function addDocumentToManifest(
  manifestPath: string,
  entry: {
    type: DocumentEntry['type'];
    version?: string;
    status?: DocumentStatus;
    id?: string;
    title?: string;
    code?: string;
    chapterPageBreak?: boolean;
    view?: ManualView;
    application?: string;
  },
): boolean {
  const resolved = path.resolve(manifestPath);
  const content = fs.readFileSync(resolved, 'utf8');
  const doc = YAML.parseDocument(content, { keepSourceTokens: true });

  if (doc.errors.length > 0) {
    const rawLocale = doc.get('locale');
    const locale: Locale = rawLocale === 'en' ? 'en' : 'es';
    throw new ConfigError(resolved, getStrings(locale).manifest.yamlParseError(doc.errors[0].message));
  }

  const existing = doc.get('documents', true);
  if (isSeq(existing)) {
    for (const item of existing.items) {
      if (item && typeof item === 'object' && 'get' in item) {
        const map = item as YAMLMap;
        const t = map.get('type');
        if (entry.id !== undefined) {
          if (map.get('id') === entry.id) return false;
        } else if (t === entry.type && !map.has('id')) {
          return false;
        }
      }
    }
  }

  const itemMap = doc.createNode({
    type: entry.type,
    ...(entry.id !== undefined ? { id: entry.id } : {}),
    ...(entry.title !== undefined ? { title: entry.title } : {}),
    ...(entry.code !== undefined ? { code: entry.code } : {}),
    ...(entry.chapterPageBreak !== undefined ? { chapterPageBreak: entry.chapterPageBreak } : {}),
    ...(entry.view !== undefined ? { view: entry.view } : {}),
    ...(entry.application !== undefined ? { application: entry.application } : {}),
    version: entry.version ?? '1.0',
    status: entry.status ?? 'draft',
  }) as YAMLMap;
  itemMap.flow = true;

  // Splice directly into an existing block sequence so inline comments, spacing, and EOLs are preserved verbatim.
  if (isSeq(existing) && !existing.flow && existing.items.length > 0 && existing.range) {
    const firstItem = existing.items[0] as { range?: [number, number, number] } | null;
    const lastItem = existing.items[existing.items.length - 1] as { range?: [number, number, number] } | null;
    if (firstItem?.range && lastItem?.range) {
      const eol = content.includes('\r\n') ? '\r\n' : '\n';
      const firstLineStart = content.lastIndexOf('\n', firstItem.range[0]) + 1;
      const indentMatch = /^([ \t]*)/.exec(content.slice(firstLineStart));
      const indent = indentMatch ? indentMatch[1] : '  ';
      const insertPos = lastItem.range[2];
      const needsLeadingEol = insertPos > 0 && content[insertPos - 1] !== '\n';
      const itemText = new YAML.Document(itemMap).toString({ lineWidth: 0 }).trim();
      const insertion = `${needsLeadingEol ? eol : ''}${indent}- ${itemText}${eol}`;
      const updated = content.slice(0, insertPos) + insertion + content.slice(insertPos);
      fs.writeFileSync(resolved, updated, 'utf8');
      return true;
    }
  }

  if (isSeq(existing)) {
    existing.add(itemMap);
  } else {
    const seq = new YAMLSeq();
    seq.add(itemMap);
    doc.set('documents', seq);
  }

  fs.writeFileSync(resolved, doc.toString(), 'utf8');
  return true;
}

/** The entry of `documents:` whose key (id, or type) is `key`. */
function findDocumentItem(list: YAMLSeq, key: string): YAMLMap | undefined {
  return list.items.find((i): i is YAMLMap => isMap(i) && (i.get('id') ?? i.get('type')) === key);
}

/**
 * Sets `view`, `title` or `application` on a user manual, editing only its entry, so comments and line endings stay.
 * `computer` removes the `view` key, which is the same thing.
 */
export function setManualFields(
  manifestPath: string,
  key: string,
  fields: { view?: ManualView; title?: string; application?: string },
): 'changed' | 'unchanged' | 'unknown' {
  const original = fs.readFileSync(manifestPath, 'utf8');
  let content = original;
  for (const [name, value] of Object.entries(fields)) {
    if (value === undefined) continue;
    const doc = YAML.parseDocument(content);
    const list = doc.get('documents', true);
    if (doc.errors.length > 0 || !isSeq(list)) return 'unknown';
    const item = findDocumentItem(list, key);
    if (!item?.range || item.get('type') !== 'manual-usuario') return 'unknown';
    content = editEntry(content, item, name, name === 'view' && value === 'computer' ? null : value);
  }
  if (content === original) return 'unchanged';
  createManifestSchema(YAML.parse(content)?.locale === 'en' ? 'en' : 'es').parse(YAML.parse(content));
  fs.writeFileSync(manifestPath, content, 'utf8');
  return 'changed';
}

/** One key of one entry: replaced, added or (value null) removed, without reformatting the rest. */
function editEntry(content: string, item: YAMLMap, name: string, value: string | null): string {
  const [start, valueEnd] = item.range!;
  const entry = content.slice(start, valueEnd);
  const eol = content.includes('\r\n') ? '\r\n' : '\n';
  const current = item.get(name, true);
  const text = value === null ? '' : /^[a-z-]+$/.test(value) ? value : JSON.stringify(value);
  if (isScalar(current) && current.range) {
    if (value !== null) {
      return current.value === value ? content : content.slice(0, current.range[0]) + text + content.slice(current.range[1]);
    }
    const cut = item.flow
      ? entry.replace(new RegExp(`,\\s*${name}\\s*:\\s*[\\w-]+`), '')
      : entry.replace(new RegExp(`\\r?\\n[ \\t]+${name}[ \\t]*:[^\\r\\n]*`), '');
    return content.slice(0, start) + cut + content.slice(valueEnd);
  }
  if (value === null) return content;
  if (item.flow) {
    const brace = start + entry.lastIndexOf('}');
    const head = content.slice(0, brace).replace(/\s+$/, '');
    return `${head}, ${name}: ${text}${content.slice(head.length)}`;
  }
  const lineStart = content.lastIndexOf('\n', start) + 1;
  const indent = ' '.repeat(start - lineStart);
  // After the last value of the entry, keeping a comment on that line where it is.
  const last = start + entry.replace(/\s+$/, '').length;
  const newline = content.indexOf('\n', last);
  const at = newline < 0 ? content.length : newline + 1;
  return `${content.slice(0, at)}${newline < 0 ? eol : ''}${indent}${name}: ${text}${eol}${content.slice(at)}`;
}

/**
 * Takes a document out of the delivery or brings it back, by editing only its entry in `documents:`, so comments,
 * alignment and line endings stay. `key` is the built-in type or the id of a custom document.
 */
export function setDocumentIncluded(manifestPath: string, key: string, included: boolean): 'changed' | 'unchanged' | 'unknown' {
  const content = fs.readFileSync(manifestPath, 'utf8');
  const doc = YAML.parseDocument(content);
  const list = doc.get('documents', true);
  if (doc.errors.length > 0 || !isSeq(list)) return 'unknown';
  const item = findDocumentItem(list, key);
  if (!item?.range) return 'unknown';
  if ((item.get('included') !== false) === included) return 'unchanged';

  const [start, valueEnd] = item.range;
  const entry = content.slice(start, valueEnd);
  const eol = content.includes('\r\n') ? '\r\n' : '\n';
  let next: string;
  const current = item.get('included', true);
  if (isScalar(current) && current.range) {
    // Back in: the flag is removed when it can be cut cleanly, else it just says true.
    const cut = item.flow ? entry.replace(/,\s*included\s*:\s*false/, '') : entry.replace(/\r?\n[ \t]+included[ \t]*:[ \t]*false(?=[ \t]*(?:\r?\n|$))/, '');
    next =
      included && cut !== entry
        ? content.slice(0, start) + cut + content.slice(valueEnd)
        : content.slice(0, current.range[0]) + String(included) + content.slice(current.range[1]);
  } else if (item.flow) {
    const brace = start + entry.lastIndexOf('}');
    const head = content.slice(0, brace).replace(/\s+$/, '');
    next = `${head}, included: false${content.slice(head.length)}`;
  } else {
    const lineStart = content.lastIndexOf('\n', start) + 1;
    const indent = ' '.repeat(start - lineStart);
    // After the last value of the entry, keeping a comment on that line where it is.
    const last = start + entry.replace(/\s+$/, '').length;
    const newline = content.indexOf('\n', last);
    const at = newline < 0 ? content.length : newline + 1;
    next = `${content.slice(0, at)}${newline < 0 ? eol : ''}${indent}included: false${eol}${content.slice(at)}`;
  }
  createManifestSchema(doc.get('locale') === 'en' ? 'en' : 'es').parse(YAML.parse(next));
  fs.writeFileSync(manifestPath, next, 'utf8');
  return 'changed';
}

export const DEFAULT_MANIFEST_YAML = `# Manifiesto de entrega de handover-kit
locale: es                    # es | en: textos del documento («Figura», «Tabla», «Página», «Contenido»)
brand:
  primaryColor: "#1F3A5F"     # títulos y encabezados de tabla (hex de 6 dígitos)
  # logo: assets/logo.png     # opcional; ruta relativa a docs/handover/
  # referenceDoc: assets/plantilla-cliente.docx  # opcional; reutiliza estilos, márgenes, encabezados y pies de un .docx/.dotx
  # referenceHeaders: true      # false = no copiar encabezados y pies de la plantilla
  # tableHeaderColor: "#1F3A5F" # relleno del encabezado de tabla (por defecto: color de Título 1 de la plantilla o primaryColor)
  font: Calibri
app:
  baseUrl: http://localhost:3000
  viewport:
    width: 1366
    height: 800
    # scale: 2                 # nitidez de las capturas de computadora (1 a 4); no cambia el tamaño impreso
  roles:                      # credenciales SOLO por variables de entorno, nunca en este archivo
    - id: admin
      name: Administrador
      userEnv: HANDOVER_ADMIN_USER
      passwordEnv: HANDOVER_ADMIN_PASSWORD

delivery:
  # internal: true            # entrega interna: sin datos del cliente ni firmas, y «Quién» opcional
  codePrefix: "<PREFIJO>"     # códigos automáticos: <PREFIJO>-MU-001
  product:
    name: "<Nombre del sistema>"
    version: "<1.0>"
  source:
    repo: ../..
    commit: "<commit>"
    branch: main
  client:
    organization: "<Nombre de la organización>"
    taxId: "<Identificador fiscal>"      # opcional; lo usa el acta de entrega ({{client.taxId}})
    address: "<Domicilio legal>"         # opcional; lo usa el acta de entrega ({{client.address}})
    representative:
      name: "<Nombre del representante>"
      role: "<Cargo>"
  approver:
    name: "<Nombre de quien aprueba>"
    role: "<Cargo>"
  provider:
    name: "<Equipo de entrega>"
    members: []               # lista de textos, p. ej.: ["Nombre Apellido (Rol)"]
  contacts: []
  environments: []
  dates:
    delivery: "<AAAA-MM-DD>"
    signature: "<AAAA-MM-DD>"
  technicalDeliverables: []

documents:                    # el orden es el del acta de entrega
  - { type: manual-usuario, version: "1.0", status: draft }
`;

export function buildManifestYamlFromLegacy(config: HandoverConfig): string {
  const brandObj: Record<string, unknown> = {
    primaryColor: config.brand.primaryColor,
  };
  if (config.brand.logo) {
    brandObj.logo = config.brand.logo;
  }
  if (config.brand.referenceDoc) {
    brandObj.referenceDoc = config.brand.referenceDoc;
  }
  if (config.brand.referenceHeaders !== undefined) {
    brandObj.referenceHeaders = config.brand.referenceHeaders;
  }
  if (config.brand.tableHeaderColor) {
    brandObj.tableHeaderColor = config.brand.tableHeaderColor;
  }
  brandObj.font = config.brand.font;

  const appObj: Record<string, unknown> = {};
  if (config.app.baseUrl) {
    appObj.baseUrl = config.app.baseUrl;
  }
  appObj.viewport = config.app.viewport;
  appObj.roles = config.app.roles;

  const headerObj = {
    locale: config.locale,
    brand: brandObj,
    app: appObj,
  };

  const deliveryObj = {
    codePrefix: '<PREFIJO>',
    product: {
      name: '<Nombre del sistema>',
      version: '<1.0>',
    },
    source: {
      repo: '../..',
      commit: '<commit>',
      branch: 'main',
    },
    client: {
      organization: config.organization,
      taxId: '<Identificador fiscal>',
      address: '<Domicilio legal>',
      representative: {
        name: '<Nombre del representante>',
        role: '<Cargo>',
      },
    },
    approver: {
      name: '<Nombre de quien aprueba>',
      role: '<Cargo>',
    },
    provider: {
      name: config.author || '<Equipo de entrega>',
      members: [],
    },
    contacts: [],
    environments: [],
    dates: {
      delivery: '<AAAA-MM-DD>',
      signature: '<AAAA-MM-DD>',
    },
    technicalDeliverables: [],
  };

  const headerYaml = YAML.stringify(headerObj).trimEnd();
  const deliveryDoc = new YAML.Document({ delivery: deliveryObj });
  const commitNode = deliveryDoc.getIn(['delivery', 'source', 'commit'], true);
  if (YAML.isScalar(commitNode)) {
    commitNode.type = YAML.Scalar.QUOTE_DOUBLE;
  }
  const deliveryYaml = deliveryDoc.toString().trimEnd();

  return `# Manifiesto de entrega de handover-kit (migrado desde ${LEGACY_CONFIG_FILENAME})
${headerYaml}

${deliveryYaml}

documents:
  - { type: manual-usuario, version: "1.0", status: draft }
`;
}

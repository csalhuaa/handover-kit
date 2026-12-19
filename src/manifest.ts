import fs from 'node:fs';
import path from 'node:path';
import YAML, { isSeq, YAMLMap, YAMLSeq } from 'yaml';
import { z } from 'zod';
import {
  appSchema,
  brandSchema,
  ConfigError,
  loadConfig,
  type HandoverConfig,
  type Locale,
} from './config.js';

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
] as const;

export type DocumentType = (typeof DOCUMENT_TYPES)[number];
export type DocumentLevel = 'core' | 'recommended';

export interface DocumentCatalogEntry {
  sigla: string;
  level: DocumentLevel;
  titles: Record<Locale, string>;
}

export const DOCUMENT_CATALOG: Record<DocumentType, DocumentCatalogEntry> = {
  'manual-usuario': {
    sigla: 'MU',
    level: 'core',
    titles: { es: 'Manual de Usuario', en: 'User Manual' },
  },
  'manual-despliegue': {
    sigla: 'MD',
    level: 'core',
    titles: { es: 'Manual de Despliegue', en: 'Deployment Manual' },
  },
  'informe-verificacion': {
    sigla: 'IVF',
    level: 'core',
    titles: { es: 'Informe de Verificación', en: 'Verification Report' },
  },
  'acta-entrega': {
    sigla: 'AE',
    level: 'core',
    titles: { es: 'Acta de Entrega', en: 'Delivery Certificate' },
  },
  'pruebas-aceptacion': {
    sigla: 'PA',
    level: 'recommended',
    titles: { es: 'Pruebas de Aceptación', en: 'Acceptance Tests' },
  },
  'notas-version': {
    sigla: 'NV',
    level: 'recommended',
    titles: { es: 'Notas de Versión', en: 'Release Notes' },
  },
  'manual-tecnico': {
    sigla: 'MT',
    level: 'recommended',
    titles: { es: 'Manual Técnico', en: 'Technical Manual' },
  },
  'diccionario-datos': {
    sigla: 'DD',
    level: 'recommended',
    titles: { es: 'Diccionario de Datos', en: 'Data Dictionary' },
  },
  'dependencias-licencias': {
    sigla: 'IL',
    level: 'recommended',
    titles: { es: 'Dependencias y Licencias', en: 'Dependencies and Licenses' },
  },
  'guias-rapidas': {
    sigla: 'GR',
    level: 'recommended',
    titles: { es: 'Guías Rápidas', en: 'Quick Guides' },
  },
};

export function isDocumentType(value: string): value is DocumentType {
  return (DOCUMENT_TYPES as readonly string[]).includes(value);
}

export function documentCode(codePrefix: string, type: DocumentType): string {
  return `${codePrefix}-${DOCUMENT_CATALOG[type].sigla}-001`;
}

export const documentTypeSchema = z.enum(DOCUMENT_TYPES);
export const documentStatusSchema = z.enum(['draft', 'review', 'final']);

export type DocumentStatus = z.infer<typeof documentStatusSchema>;

const stringOrDateSchema = z.union([
  z.string().min(1),
  z.date().transform((d) => d.toISOString().slice(0, 10)),
]);

const commitSchema = z
  .string({
    required_error: 'delivery.source.commit is required',
    invalid_type_error:
      'Must be a quoted string (e.g. commit: "3117940"). YAML parses unquoted numeric or scientific-notation SHAs as numbers.',
  })
  .min(1);

const personRefSchema = z.object({
  name: z.string().min(1),
  role: z.string().min(1).optional(),
});

const contactSchema = z.object({
  role: z.string().min(1),
  name: z.string().min(1),
  phone: z.string().optional(),
  email: z.string().optional(),
});

const environmentSchema = z.object({
  name: z.string().min(1),
  url: z.string().min(1),
});

const technicalDeliverableSchema = z.object({
  name: z.string().min(1),
  detail: z.string().optional(),
});

export const deliverySchema = z.object({
  codePrefix: z.string().min(1, 'delivery.codePrefix is required'),
  product: z.object({
    name: z.string().min(1),
    version: z.string().min(1),
  }),
  source: z
    .object({
      repo: z.string().min(1).default('../..'),
      commit: commitSchema,
      branch: z.string().min(1).optional(),
    })
    .optional(),
  client: z.object({
    organization: z.string().min(1),
    representative: personRefSchema.optional(),
  }),
  approver: personRefSchema.optional(),
  provider: z.object({
    name: z.string().min(1),
    members: z.array(z.string().min(1)).default([]),
  }),
  contacts: z.array(contactSchema).default([]),
  environments: z.array(environmentSchema).default([]),
  dates: z.object({
    delivery: stringOrDateSchema,
    signature: stringOrDateSchema.optional(),
  }),
  technicalDeliverables: z.array(technicalDeliverableSchema).default([]),
});

export const documentEntrySchema = z.object({
  type: documentTypeSchema,
  version: z.string().min(1).default('1.0'),
  status: documentStatusSchema.default('draft'),
  title: z.string().min(1).optional(),
  audience: z.string().min(1).optional(),
});

export const handoverManifestSchema = z
  .object({
    locale: z.enum(['es', 'en']).default('es'),
    brand: brandSchema.default({
      primaryColor: '#1F3A5F',
      font: 'Calibri',
    }),
    app: appSchema.default({
      viewport: { width: 1366, height: 800 },
      roles: [],
    }),
    delivery: deliverySchema,
    documents: z.array(documentEntrySchema).default([]),
  })
  .superRefine((manifest, ctx) => {
    const seen = new Set<string>();
    manifest.documents.forEach((doc, idx) => {
      if (seen.has(doc.type)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['documents', idx, 'type'],
          message: `Duplicate document type "${doc.type}" in manifest.`,
        });
      }
      seen.add(doc.type);
    });
  });

export type DeliveryConfig = z.infer<typeof deliverySchema>;
export type DocumentEntry = z.infer<typeof documentEntrySchema>;
export type HandoverManifest = z.infer<typeof handoverManifestSchema>;

export interface ResolvedDocument {
  type: DocumentType;
  code: string;
  version: string;
  status: DocumentStatus;
  title: string;
  audience?: string;
  dir: string;
  relDir: string;
}

export interface LoadedPackage {
  mode: 'manifest' | 'legacy';
  dir: string;
  configFile: typeof MANIFEST_FILENAME | typeof LEGACY_CONFIG_FILENAME;
  configPath: string;
  manifest?: HandoverManifest;
  config: HandoverConfig;
  documents: ResolvedDocument[];
}

export function loadManifest(manifestPath: string): HandoverManifest {
  const resolved = path.resolve(manifestPath);
  if (!fs.existsSync(resolved)) {
    throw new ConfigError(resolved, 'File not found.');
  }

  let raw: unknown;
  try {
    const content = fs.readFileSync(resolved, 'utf8');
    raw = YAML.parse(content);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new ConfigError(resolved, `YAML parse error: ${msg}`);
  }

  if (raw === null || raw === undefined || typeof raw !== 'object') {
    throw new ConfigError(resolved, 'Manifest file must contain a YAML mapping.');
  }

  const parsed = handoverManifestSchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => {
        const field = issue.path.length > 0 ? issue.path.join('.') : '<root>';
        return `  - ${field}: ${issue.message}`;
      })
      .join('\n');
    throw new ConfigError(resolved, `Validation failed:\n${details}`);
  }

  return parsed.data;
}

export function manifestToConfig(manifest: HandoverManifest): HandoverConfig {
  return {
    locale: manifest.locale,
    organization: manifest.delivery.client.organization,
    author: manifest.delivery.provider.name,
    brand: manifest.brand,
    app: manifest.app,
  };
}

export function loadPackage(dir: string): LoadedPackage {
  const packageDir = path.resolve(dir);
  const manifestPath = path.join(packageDir, MANIFEST_FILENAME);
  if (fs.existsSync(manifestPath)) {
    const manifest = loadManifest(manifestPath);
    const config = manifestToConfig(manifest);
    const documents: ResolvedDocument[] = manifest.documents.map((doc) => ({
      type: doc.type,
      code: documentCode(manifest.delivery.codePrefix, doc.type),
      version: doc.version,
      status: doc.status,
      title: doc.title ?? DOCUMENT_CATALOG[doc.type].titles[manifest.locale],
      audience: doc.audience,
      dir: path.join(packageDir, 'documents', doc.type),
      relDir: `documents/${doc.type}`,
    }));
    return {
      mode: 'manifest',
      dir: packageDir,
      configFile: MANIFEST_FILENAME,
      configPath: manifestPath,
      manifest,
      config,
      documents,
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
      documents: [
        {
          type: 'manual-usuario',
          code: '',
          version: '1.0',
          status: 'draft',
          title: DOCUMENT_CATALOG['manual-usuario'].titles[config.locale],
          dir: path.join(packageDir, 'manual-usuario'),
          relDir: 'manual-usuario',
        },
      ],
    };
  }

  throw new ConfigError(
    manifestPath,
    `File not found (neither ${MANIFEST_FILENAME} nor ${LEGACY_CONFIG_FILENAME} exists).`,
  );
}

/**
 * Adds a document entry to `documents:` in handover.yaml using the yaml Document API
 * so comments and formatting are preserved. Returns true if added, false if already present.
 */
export function addDocumentToManifest(
  manifestPath: string,
  entry: { type: DocumentType; version?: string; status?: DocumentStatus },
): boolean {
  const resolved = path.resolve(manifestPath);
  const content = fs.readFileSync(resolved, 'utf8');
  const doc = YAML.parseDocument(content);

  if (doc.errors.length > 0) {
    throw new ConfigError(resolved, `YAML parse error: ${doc.errors[0].message}`);
  }

  const existing = doc.get('documents', true);
  if (isSeq(existing)) {
    for (const item of existing.items) {
      if (item && typeof item === 'object' && 'get' in item) {
        const t = (item as YAMLMap).get('type');
        if (t === entry.type) {
          return false;
        }
      }
    }
  }

  const itemMap = doc.createNode({
    type: entry.type,
    version: entry.version ?? '1.0',
    status: entry.status ?? 'draft',
  }) as YAMLMap;
  itemMap.flow = true;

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

export const DEFAULT_MANIFEST_YAML = `# Manifiesto de entrega de handover-kit
locale: es                    # es | en: textos del documento («Figura», «Tabla», «Página», «Contenido»)
brand:
  primaryColor: "#1F3A5F"     # títulos y encabezados de tabla (hex de 6 dígitos)
  # logo: assets/logo.png     # opcional; ruta relativa a docs/handover/
  font: Calibri
app:
  baseUrl: http://localhost:3000
  viewport:
    width: 1366
    height: 800
  roles:                      # credenciales SOLO por variables de entorno, nunca en este archivo
    - id: admin
      name: Administrador
      userEnv: HANDOVER_ADMIN_USER
      passwordEnv: HANDOVER_ADMIN_PASSWORD

delivery:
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
    representative:
      name: "<Nombre del representante>"
      role: "<Cargo>"
  approver:
    name: "<Nombre de quien aprueba>"
    role: "<Cargo>"
  provider:
    name: "<Equipo de entrega>"
    members: []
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

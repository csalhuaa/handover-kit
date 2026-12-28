import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { z } from 'zod';
import { getStrings } from './i18n.js';

export type Locale = 'es' | 'en';

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

const FORBIDDEN_CREDENTIAL_KEYS = new Set([
  'password',
  'pass',
  'secret',
  'token',
  'apiKey',
  'api_key',
  'user',
  'username',
  'email',
]);

function createRoleSchema(locale: Locale) {
  return z
    .object({
      id: z.string().min(1),
      name: z.string().min(1),
      userEnv: z.string().min(1).optional(),
      passwordEnv: z.string().min(1).optional(),
    })
    .passthrough()
    .superRefine((obj, ctx) => {
      const m = getStrings(locale).manifest;
      for (const key of Object.keys(obj)) {
        if (FORBIDDEN_CREDENTIAL_KEYS.has(key)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [key],
            message: m.credentialsInConfig(key),
          });
        }
      }
    });
}

const viewportSchema = z.object({
  width: z.number().int().positive().default(1366),
  height: z.number().int().positive().default(800),
  /** Pixels per screen pixel of computer screenshots (default 2). The printed size does not change, only the sharpness. */
  scale: z.number().min(1).max(4).optional(),
});

export const brandSchema = z.object({
  primaryColor: z
    .string()
    .regex(HEX_COLOR_RE, 'Must be a 6-digit hex color like #1F3A5F')
    .default('#1F3A5F'),
  logo: z.string().min(1).optional(),
  font: z.string().min(1).default('Calibri'),
  referenceDoc: z.string().min(1).optional(),
  /** Copy the reference document's headers and footers (default: true when referenceDoc is set). */
  referenceHeaders: z.boolean().optional(),
  /** Fill color of table header rows (default: reference Heading1 color, else primaryColor). */
  tableHeaderColor: z
    .string()
    .regex(HEX_COLOR_RE, 'Must be a 6-digit hex color like #1F3A5F')
    .optional(),
});

export const androidAppSchema = z.object({
  package: z.string().min(1),
  activity: z.string().min(1).optional(),
  launchUrl: z.string().min(1).optional(),
  serial: z.string().min(1).optional(),
  adb: z.string().min(1).optional(),
  reverse: z.array(z.number().int().min(1).max(65535)).optional(),
  timezone: z.string().min(1).optional(),
  demoMode: z.boolean().default(true),
});

export type AndroidAppConfig = z.infer<typeof androidAppSchema>;

export function createAppSchema(locale: Locale) {
  return z.object({
    baseUrl: z.string().url().optional(),
    viewport: viewportSchema.default({ width: 1366, height: 800 }),
    roles: z.array(createRoleSchema(locale)).default([]),
    android: androidAppSchema.optional(),
  });
}

export const appSchema = createAppSchema('es');

/** Validation messages in the language of the package, in words the person can act on. */
export function useValidationLanguage(locale: Locale): void {
  if (locale === 'en') {
    z.config(z.locales.en());
    return;
  }
  const spanish = z.locales.es().localeError;
  z.config({
    localeError: (issue) => {
      if (issue.code === 'invalid_type' && issue.input === undefined) return 'Falta este dato.';
      if (issue.code === 'too_small' && issue.origin === 'string' && issue.minimum === 1) return 'No puede quedar vacío.';
      return spanish(issue);
    },
  });
}

export function createHandoverConfigSchema(locale: Locale) {
  useValidationLanguage(locale);
  return z.object({
    locale: z.enum(['es', 'en']).default('es'),
    organization: z.string().min(1, 'organization is required'),
    author: z.string().default(''),
    /** Internal delivery (delivery.internal): no client, no signatures, procedures without a "Quién" block. */
    internal: z.boolean().optional(),
    brand: brandSchema.default({
      primaryColor: '#1F3A5F',
      font: 'Calibri',
    }),
    app: createAppSchema(locale).prefault({
      viewport: { width: 1366, height: 800 },
      roles: [],
    }),
  });
}

export const handoverConfigSchema = createHandoverConfigSchema('es');

export type HandoverConfig = z.infer<typeof handoverConfigSchema>;

export class ConfigError extends Error {
  constructor(
    public readonly configPath: string,
    message: string,
  ) {
    super(`${configPath}: ${message}`);
    this.name = 'ConfigError';
  }
}

export function loadConfig(configPath: string): HandoverConfig {
  const resolved = path.resolve(configPath);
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
    throw new ConfigError(resolved, 'Config file must contain a YAML mapping.');
  }

  const locale: Locale =
    'locale' in raw && (raw as { locale?: unknown }).locale === 'en' ? 'en' : 'es';
  const parsed = createHandoverConfigSchema(locale).safeParse(raw);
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

import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { z } from 'zod';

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

const roleSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    userEnv: z.string().min(1).optional(),
    passwordEnv: z.string().min(1).optional(),
  })
  .passthrough()
  .superRefine((obj, ctx) => {
    for (const key of Object.keys(obj)) {
      if (FORBIDDEN_CREDENTIAL_KEYS.has(key)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [key],
          message: `Credentials must not be stored in config ("${key}"); use userEnv and passwordEnv instead.`,
        });
      }
    }
  });

const viewportSchema = z.object({
  width: z.number().int().positive().default(1366),
  height: z.number().int().positive().default(800),
});

export const brandSchema = z.object({
  primaryColor: z
    .string()
    .regex(HEX_COLOR_RE, 'Must be a 6-digit hex color like #1F3A5F')
    .default('#1F3A5F'),
  logo: z.string().min(1).optional(),
  font: z.string().min(1).default('Calibri'),
});

export const appSchema = z.object({
  baseUrl: z.string().url().optional(),
  viewport: viewportSchema.default({ width: 1366, height: 800 }),
  roles: z.array(roleSchema).default([]),
});

export const handoverConfigSchema = z.object({
  locale: z.enum(['es', 'en']).default('es'),
  organization: z.string().min(1, 'organization is required'),
  author: z.string().default(''),
  brand: brandSchema.default({
    primaryColor: '#1F3A5F',
    font: 'Calibri',
  }),
  app: appSchema.default({
    viewport: { width: 1366, height: 800 },
    roles: [],
  }),
});

export type HandoverConfig = z.infer<typeof handoverConfigSchema>;
export type Locale = HandoverConfig['locale'];

export class ConfigError extends Error {
  constructor(
    public readonly configPath: string,
    message: string,
  ) {
    super(`Invalid config (${configPath}): ${message}`);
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

  const parsed = handoverConfigSchema.safeParse(raw);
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

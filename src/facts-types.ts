import { z } from 'zod';
import { DATA_DIRNAME, dataContractBaseSchema } from './dependencies.js';

export const FACTS_FILENAME = 'facts.json';
export const FACTS_REL_PATH = `${DATA_DIRNAME}/${FACTS_FILENAME}`;
export const CONTEXT_FILENAME = 'context.md';
export const CONTEXT_REL_PATH = `${DATA_DIRNAME}/${CONTEXT_FILENAME}`;

/** Where a fact was literally read: path relative to the repository and 1-based line. */
export const provenanceSchema = z.object({ file: z.string(), line: z.number().int().min(1) });
export type Provenance = z.infer<typeof provenanceSchema>;

/**
 * Every fact says whether it is ambiguous. `uncertain` facts carry the reasons and the fields that
 * cannot be trusted; blocks render those fields as "[por confirmar]".
 */
const uncertaintyShape = {
  uncertain: z.boolean(),
  reasons: z.array(z.string()),
  uncertainFields: z.array(z.string()),
};

export const ENV_SOURCE_TYPES = ['env-file', 'compose-environment', 'compose-reference', 'code-read', 'spring-placeholder'] as const;

const envSourceSchema = provenanceSchema.extend({
  type: z.enum(ENV_SOURCE_TYPES),
  service: z.string().optional(),
  /** Literal value as written. Never present for variables that look secret. */
  value: z.string().optional(),
  /** Interpolation expression as written (for example ${X:-a}). Never present for secrets. */
  expr: z.string().optional(),
  hasValue: z.boolean(),
  /** `${X:?msg}` / `${X?msg}`: compose aborts when it is not set. */
  requiredMarker: z.boolean().optional(),
  heuristic: z.boolean().optional(),
  /** The value is built by interpolation (kept to recompute the variable for a subset of files). */
  interpolated: z.boolean().optional(),
  /** `${X:-d}`: the expression carries its own fallback. */
  fallback: z.boolean().optional(),
  /** Declared without a value. */
  passthrough: z.boolean().optional(),
  /** Ordinal of the literal among the distinct literals of the variable (secrets are never stored, but can be compared). */
  valueId: z.number().int().min(0).optional(),
});

export const envFactSchema = z.object({
  name: z.string(),
  /** The name or the value looks like a secret: values are never stored. */
  secret: z.boolean(),
  secretReason: z.enum(['name', 'value']).optional(),
  /** A literal default exists in compose (value, `${X:-d}`) or in a Spring placeholder. */
  hasDefault: z.enum(['yes', 'no', 'unknown']),
  default: z.string().optional(),
  /** `.env.example`-style files: the value is an example, not a default of the application. */
  hasExample: z.boolean(),
  example: z.string().optional(),
  /** yes: `${X:?}`. no-default: declared in compose without any default. no: has a default. unknown: not derivable. */
  required: z.enum(['yes', 'no-default', 'no', 'unknown']),
  services: z.array(z.string()),
  /** Only read from code (heuristic); not declared in any env file or compose. */
  codeOnly: z.boolean(),
  heuristic: z.boolean(),
  sources: z.array(envSourceSchema),
  origin: provenanceSchema,
  ...uncertaintyShape,
});
export type EnvFact = z.infer<typeof envFactSchema>;
export type EnvSource = z.infer<typeof envSourceSchema>;

export const serviceFactSchema = z.object({
  name: z.string(),
  file: z.string(),
  line: z.number().int().min(1),
  profiles: z.array(z.string()),
  image: z.string().optional(),
  build: z.object({ context: z.string().optional(), dockerfile: z.string().optional() }).optional(),
  ports: z.array(z.object({ raw: z.string(), host: z.string().optional(), container: z.string().optional(), protocol: z.string().optional() })),
  volumes: z.array(z.object({ raw: z.string(), source: z.string().optional(), target: z.string().optional(), type: z.string().optional() })),
  dependsOn: z.array(z.object({ service: z.string(), condition: z.string().optional() })),
  healthcheck: z.object({ present: z.boolean(), test: z.string().optional(), disabled: z.boolean().optional() }),
  restart: z.string().optional(),
  user: z.string().optional(),
  extends: z.string().optional(),
  envFiles: z.array(z.object({ path: z.string(), required: z.boolean(), resolved: z.string().nullable() })),
  environmentKeys: z.array(z.string()),
  /** Other compose files of the same directory that define this service (they are merged by compose). */
  mergedWith: z.array(z.string()).optional(),
  /** The reason added to `reasons` because of `mergedWith` (removed when a file filter leaves one definition). */
  mergeReason: z.string().optional(),
  ...uncertaintyShape,
});
export type ServiceFact = z.infer<typeof serviceFactSchema>;

export const scriptFactSchema = provenanceSchema.extend({
  kind: z.enum(['npm', 'make', 'just', 'task']),
  name: z.string(),
  command: z.string(),
  /** package name (npm) or directory of the file. */
  workspace: z.string().optional(),
  ...uncertaintyShape,
});
export type ScriptFact = z.infer<typeof scriptFactSchema>;

export const migrationFactSchema = provenanceSchema.extend({
  /** Directory that groups the migrations. */
  dir: z.string(),
  framework: z.string().optional(),
  /** Number or version taken literally from the file name; null when the name carries none. */
  number: z.string().nullable(),
  name: z.string(),
  /** Path of the matching `.down` file when the migration is an up/down pair. */
  down: z.string().optional(),
  ...uncertaintyShape,
});
export type MigrationFact = z.infer<typeof migrationFactSchema>;

export const ciJobSchema = provenanceSchema.extend({
  system: z.enum(['github-actions', 'gitlab-ci']),
  id: z.string(),
  name: z.string().optional(),
  runsOn: z.string().optional(),
  stage: z.string().optional(),
  triggers: z.array(z.string()),
  steps: z.array(z.object({ line: z.number().int().min(1), name: z.string().optional(), uses: z.string().optional(), run: z.string().optional() })),
  ...uncertaintyShape,
});
export type CiJob = z.infer<typeof ciJobSchema>;

export const CHANGE_TYPES = ['feat', 'fix', 'perf', 'security', 'refactor', 'docs', 'chore', 'other'] as const;
export type ChangeType = (typeof CHANGE_TYPES)[number];

export const changeSchema = z.object({
  hash: z.string(),
  subject: z.string(),
  type: z.enum(CHANGE_TYPES),
  scope: z.string().optional(),
  breaking: z.boolean(),
  prs: z.array(z.number().int()),
});
export type ChangeFact = z.infer<typeof changeSchema>;

export const changesSchema = z.object({
  /** Commit the range starts after (exclusive); null when no base could be found or when `fromSource` is `root` (whole history). */
  from: z.string().nullable(),
  fromSource: z.enum(['manifest', 'tag', 'root', 'none']),
  tag: z.string().optional(),
  to: z.string().nullable(),
  truncated: z.boolean(),
  commits: z.array(changeSchema),
  ...uncertaintyShape,
});
export type ChangesFact = z.infer<typeof changesSchema>;

export const factsDataSchema = dataContractBaseSchema.extend({
  extractor: z.literal('facts'),
  source: z.object({
    codeEnv: z.boolean(),
    filesScanned: z.number().int().min(0),
    composeFiles: z.array(z.string()),
    envFiles: z.array(z.string()),
    /** Files that could not be read or parsed (never silently skipped). */
    problems: z.array(z.string()).default([]),
  }),
  env: z.array(envFactSchema),
  services: z.array(serviceFactSchema),
  scripts: z.array(scriptFactSchema),
  migrations: z.array(migrationFactSchema),
  ci: z.array(ciJobSchema),
  changes: changesSchema,
});
export type FactsData = z.infer<typeof factsDataSchema>;

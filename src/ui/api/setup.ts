/**
 * Setup screen of `handover ui`: what the repository says (GET /api/setup) and the creation of the
 * package (POST /api/setup), with the same pieces as `handover init` and `handover new`.
 */
import fs from 'node:fs';
import path from 'node:path';
import YAML, { isSeq, type YAMLMap } from 'yaml';
import { z } from 'zod';
import type { Locale } from '../../config.js';
import { getStrings } from '../../i18n.js';
import { buildInitManifest, defaultGitProbe, detectApps, detectDeploymentVariant, detectRepoFacts, type GitProbe, type RepoFacts } from '../../init-detect.js';
import {
  createManifestSchema,
  DEFAULT_MANIFEST_YAML,
  DOCUMENT_CATALOG,
  DOCUMENT_TYPES,
  hasPackageManifest,
  loadPackage,
  MANIFEST_FILENAME,
  MANUAL_VIEWS,
  type DocumentType,
  type ManualView,
} from '../../manifest.js';
import { scaffoldDocument, scaffoldPackage, setCoverTitle, type ScaffoldCounts, type ScaffoldLog } from '../../scaffold.js';
import type { ApiError, KitInfo, SetupResponse } from '../contract.js';

const RECOMMENDED = new Set<DocumentType>([
  'manual-usuario',
  'manual-tecnico',
  'manual-despliegue',
  'notas-version',
  'pruebas-aceptacion',
  'acta-entrega',
]);

const oneLine = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .regex(/^[^\u0000-\u001f\u007f]*$/);

const setupSchema = z.object({
  name: oneLine(200).pipe(z.string().min(1)),
  version: oneLine(50).pipe(z.string().min(1)),
  client: oneLine(200).nullable(),
  prefix: z.string().regex(/^[A-Z0-9]{2,6}$/),
  /** «¿Para quién es?» «Mi propio equipo». */
  internal: z.boolean().optional(),
  documents: z.array(z.enum(DOCUMENT_TYPES)).min(1),
  view: z.enum(MANUAL_VIEWS).optional(),
  manuals: z
    .array(z.object({ app: z.enum(['web', 'mobile']), title: oneLine(120).pipe(z.string().min(1)) }).strict())
    .min(1)
    .max(2)
    .refine((list) => new Set(list.map((m) => m.app)).size === list.length)
    .optional(),
});

/** The second user manual of a package with one per application. */
export const SECOND_MANUAL = { id: 'manual-movil', code: 'MUM' } as const;

interface ManualEntry {
  view?: ManualView;
  title?: string;
  application?: string;
}

const APPLICATION_NAMES = { web: 'aplicación web', mobile: 'aplicación móvil' } as const;

/** The user manuals the form asked for: the plain one and, with one per application, the mobile one. */
function manualEntries(view: ManualView | undefined, manuals: Array<{ app: 'web' | 'mobile'; title: string }> | undefined): ManualEntry[] {
  const shown = (v: ManualView | undefined) => (v === 'computer' ? undefined : v);
  if (!manuals) return [{ view: shown(view) }];
  // The web manual first: it is the one that keeps the plain key, folder and code.
  return [...manuals]
    .sort((a) => (a.app === 'web' ? -1 : 1))
    .map((m) => ({ title: m.title, application: APPLICATION_NAMES[m.app], view: m.app === 'mobile' ? ('phone' as const) : shown(view) }));
}

export interface SetupHttpResult {
  status: number;
  body: SetupResponse | ApiError;
}

/** Root of the repository of a package that does not exist yet: its git root, else two levels above docs/handover. */
export function setupRepoDir(packageDir: string, cwd: string = process.cwd()): string {
  const resolved = path.resolve(packageDir);
  for (let current = resolved; ; current = path.dirname(current)) {
    if (fs.existsSync(path.join(current, '.git'))) return current;
    if (path.dirname(current) === current) break;
  }
  const isDefault = path.basename(resolved) === 'handover' && path.basename(path.dirname(resolved)) === 'docs';
  return isDefault ? path.resolve(resolved, '..', '..') : path.resolve(cwd);
}

function relativePosix(from: string, to: string): string {
  return path.relative(from, to).replace(/\\/g, '/');
}

/** 2 to 6 uppercase letters or digits from the product name: initials, or the start of a single word. */
export function suggestPrefix(name: string): string {
  const words = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .split(/[^A-Z0-9]+/)
    .filter(Boolean);
  const prefix = words.length > 1 ? words.map((w) => w[0]).join('').slice(0, 6) : (words[0] ?? '').slice(0, 3);
  return prefix.length >= 2 ? prefix : 'APP';
}

function repoInfo(packageDir: string, repoDir: string): SetupResponse['repo'] {
  const git = (...args: string[]): string | null => defaultGitProbe(args, repoDir);
  const isGit = git('rev-parse', '--is-inside-work-tree') === 'true';
  const rel = relativePosix(repoDir, packageDir);
  const exclude = rel && !rel.startsWith('..') && !path.isAbsolute(rel) ? [`:(exclude)${rel}`] : [];
  return {
    name: path.basename(repoDir),
    isGit,
    branch: isGit ? git('symbolic-ref', '--short', '-q', 'HEAD') || null : null,
    commit: isGit ? git('rev-parse', '--verify', '-q', 'HEAD') || null : null,
    dirty: isGit && Boolean(git('status', '--porcelain', '--', '.', ...exclude)),
  };
}

function existingTypes(packageDir: string): Set<string> {
  try {
    return new Set(loadPackage(packageDir).documents.map((d) => d.type));
  } catch {
    return new Set();
  }
}

export function getSetupResponse(packageDir: string, repoDir: string, kit: KitInfo, agent = false): SetupResponse {
  const hasPackage = hasPackageManifest(packageDir);
  const facts = detectRepoFacts(repoDir);
  const name = facts.productName ?? path.basename(repoDir);
  const existing = hasPackage ? existingTypes(packageDir) : new Set<string>();
  const apps = hasPackage ? undefined : detectApps(repoDir);
  return {
    hasPackage,
    ...(apps && apps.web.length > 0 && apps.mobile.length > 0 ? { apps } : {}),
    packageDir: relativePosix(repoDir, packageDir),
    repo: repoInfo(packageDir, repoDir),
    suggested: { name, version: facts.version ?? '1.0', prefix: suggestPrefix(name) },
    documents: DOCUMENT_TYPES.map((type) => ({
      type,
      title: DOCUMENT_CATALOG[type].titles.es,
      code: DOCUMENT_CATALOG[type].sigla,
      recommended: RECOMMENDED.has(type),
      exists: existing.has(type),
    })),
    kit,
    agent,
  };
}

/** What the form of the interface says about the delivery; `handover init --docs` leaves it to the detection. */
type Identity = Pick<z.infer<typeof setupSchema>, 'name' | 'version' | 'client' | 'prefix' | 'internal'>;

function buildManifest(
  types: DocumentType[],
  packageDir: string,
  repoDir: string,
  identity?: Identity,
  gitProbe?: GitProbe,
  manuals: ManualEntry[] = [{}],
): string {
  const facts: RepoFacts = { ...detectRepoFacts(repoDir, gitProbe) };
  // With a name and version from the form, their "detected, please confirm" notes are left out.
  if (identity) {
    delete facts.productName;
    delete facts.version;
  }
  const doc = YAML.parseDocument(buildInitManifest(DEFAULT_MANIFEST_YAML, facts));
  if (identity) {
    doc.setIn(['delivery', 'codePrefix'], identity.prefix);
    doc.setIn(['delivery', 'product', 'name'], identity.name);
    doc.setIn(['delivery', 'product', 'version'], identity.version);
    if (identity.client && !identity.internal) doc.setIn(['delivery', 'client', 'organization'], identity.client);
  }
  const repo = relativePosix(packageDir, repoDir) || '.';
  if (repo !== '../..') doc.setIn(['delivery', 'source', 'repo'], repo);

  const documents = doc.get('documents', true);
  if (!isSeq(documents)) throw new Error('DEFAULT_MANIFEST_YAML has no documents list');
  documents.items = types.flatMap((type) => {
    const own = type === 'manual-usuario' ? manuals : [{} as ManualEntry];
    return own.map(({ view, title, application }, i) => {
      const item = doc.createNode({
        type,
        ...(i > 0 ? SECOND_MANUAL : {}),
        ...(title ? { title } : {}),
        ...(application ? { application } : {}),
        ...(view ? { view } : {}),
        version: '1.0',
        status: 'draft',
      }) as YAMLMap;
      item.flow = true;
      (item.get('version', true) as YAML.Scalar).type = 'QUOTE_DOUBLE';
      return item;
    });
  });
  const text = doc.toString({ lineWidth: 0 });
  createManifestSchema('es').parse(YAML.parse(text));
  return text;
}

/** The manifest of a delivery to the team itself: `internal: true`, with no client, approver or signature date. */
export function internalManifest(text: string): string {
  const doc = YAML.parseDocument(text.replace(/^  # internal: true.*$/m, '  internal: true'));
  if (doc.getIn(['delivery', 'internal']) !== true) doc.setIn(['delivery', 'internal'], true);
  for (const path of [['client'], ['approver'], ['dates', 'signature']]) doc.deleteIn(['delivery', ...path]);
  return doc.toString({ lineWidth: 0 });
}

/** First path that must be a folder but is a file, so nothing gets half created. */
function blockedFolder(packageDir: string, types: DocumentType[], manuals: ManualEntry[]): string | null {
  const keys: string[] = [...types, ...(types.includes('manual-usuario') && manuals.length > 1 ? [SECOND_MANUAL.id] : [])];
  const folders = keys.flatMap((key) => {
    const docDir = path.join(packageDir, 'documents', key);
    const own = [path.join(docDir, 'assets')];
    return key === 'manual-usuario' || key === SECOND_MANUAL.id ? [...own, path.join(docDir, 'captures')] : own;
  });
  for (const folder of folders) {
    for (let current = folder; path.dirname(current) !== current; current = path.dirname(current)) {
      if (fs.existsSync(current) && !fs.statSync(current).isDirectory()) return current;
    }
  }
  return null;
}

/**
 * Creates a package with exactly these documents (catalog order, no repetitions). The caller checks that there is
 * no package yet. `blocked` names a file standing where a folder must go; then nothing was written.
 */
export function createPackage(options: {
  packageDir: string;
  repoDir: string;
  types: readonly DocumentType[];
  identity?: Identity;
  gitProbe?: GitProbe;
  templatePath?: string;
  io?: ScaffoldLog;
  view?: ManualView;
  manuals?: Array<{ app: 'web' | 'mobile'; title: string }>;
  internal?: boolean;
}): { blocked: string } | ({ blocked?: undefined } & ScaffoldCounts) {
  const { packageDir, repoDir, identity, gitProbe, templatePath } = options;
  const io = options.io ?? { log: () => {}, warn: () => {} };
  const types = DOCUMENT_TYPES.filter((type) => options.types.includes(type));
  const manuals = manualEntries(options.view, options.manuals);
  const blocked = blockedFolder(packageDir, types, manuals);
  if (blocked) return { blocked: relativePosix(repoDir, blocked) };

  const built = buildManifest(types, packageDir, repoDir, identity, gitProbe, manuals);
  const manifest = options.internal ? internalManifest(built) : built;
  let created = 0;
  let skipped = 0;
  for (const type of types) {
    if (type !== 'manual-usuario') {
      const variant = type === 'manual-despliegue' ? detectDeploymentVariant(repoDir) : undefined;
      const counts = scaffoldDocument({ configDir: packageDir, type, key: type, locale: 'es', io, variant, hasUserManual: types.includes('manual-usuario') });
      created += counts.created;
      skipped += counts.skipped;
    }
  }
  const defaultTitle = DOCUMENT_CATALOG['manual-usuario'].titles.es;
  if (types.includes('manual-usuario') && manuals.length > 1) {
    const counts = scaffoldDocument({ configDir: packageDir, type: 'manual-usuario', key: SECOND_MANUAL.id, locale: 'es', io });
    setCoverTitle(path.join(packageDir, 'documents', SECOND_MANUAL.id), defaultTitle, manuals[1].title!);
    created += counts.created;
    skipped += counts.skipped;
  }
  // Last, because it writes the manifest: a failure before this leaves no package and can be retried.
  const counts = scaffoldPackage({ configDir: packageDir, manifest, userManual: types.includes('manual-usuario'), templatePath, locale: 'es', io });
  if (types.includes('manual-usuario') && manuals[0].title) {
    setCoverTitle(path.join(packageDir, 'documents', 'manual-usuario'), defaultTitle, manuals[0].title);
  }
  return { created: created + counts.created, skipped: skipped + counts.skipped };
}

export function postSetupResponse(options: {
  packageDir: string;
  repoDir: string;
  locale: Locale;
  payload: unknown;
  kit: KitInfo;
  agent?: boolean;
}): SetupHttpResult {
  const { packageDir, repoDir, locale, payload, kit, agent } = options;
  const ui = getStrings(locale).ui;
  if (hasPackageManifest(packageDir)) return { status: 409, body: { error: ui.setupExists } };

  const parsed = setupSchema.safeParse(payload);
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path.join('.') || 'body';
    return { status: 400, body: { error: ui.setupInvalid(field) } };
  }
  const created = createPackage({ packageDir, repoDir, types: parsed.data.documents, identity: parsed.data, view: parsed.data.view, manuals: parsed.data.manuals, internal: parsed.data.internal });
  if (created.blocked) return { status: 409, body: { error: ui.setupBlocked(created.blocked) } };
  return { status: 201, body: getSetupResponse(packageDir, repoDir, kit, agent) };
}

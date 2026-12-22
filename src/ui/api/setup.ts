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
import { buildInitManifest, defaultGitProbe, detectDeploymentVariant, detectRepoFacts, type RepoFacts } from '../../init-detect.js';
import {
  createManifestSchema,
  DEFAULT_MANIFEST_YAML,
  DOCUMENT_CATALOG,
  DOCUMENT_TYPES,
  hasPackageManifest,
  loadPackage,
  MANIFEST_FILENAME,
  type DocumentType,
} from '../../manifest.js';
import { scaffoldDocument, scaffoldPackage } from '../../scaffold.js';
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
  documents: z.array(z.enum(DOCUMENT_TYPES)).min(1),
});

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

export function getSetupResponse(packageDir: string, repoDir: string, kit: KitInfo): SetupResponse {
  const hasPackage = hasPackageManifest(packageDir);
  const facts = detectRepoFacts(repoDir);
  const name = facts.productName ?? path.basename(repoDir);
  const existing = hasPackage ? existingTypes(packageDir) : new Set<string>();
  return {
    hasPackage,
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
  };
}

function buildManifest(
  data: z.infer<typeof setupSchema>,
  types: DocumentType[],
  packageDir: string,
  repoDir: string,
): string {
  // The product name and version come from the form, so their "detected, please confirm" notes are left out.
  const facts: RepoFacts = { ...detectRepoFacts(repoDir) };
  delete facts.productName;
  delete facts.version;
  const doc = YAML.parseDocument(buildInitManifest(DEFAULT_MANIFEST_YAML, facts));
  doc.setIn(['delivery', 'codePrefix'], data.prefix);
  doc.setIn(['delivery', 'product', 'name'], data.name);
  doc.setIn(['delivery', 'product', 'version'], data.version);
  if (data.client) doc.setIn(['delivery', 'client', 'organization'], data.client);
  const repo = relativePosix(packageDir, repoDir) || '.';
  if (repo !== '../..') doc.setIn(['delivery', 'source', 'repo'], repo);

  const documents = doc.get('documents', true);
  if (!isSeq(documents)) throw new Error('DEFAULT_MANIFEST_YAML has no documents list');
  documents.items = types.map((type) => {
    const item = doc.createNode({ type, version: '1.0', status: 'draft' }) as YAMLMap;
    item.flow = true;
    (item.get('version', true) as YAML.Scalar).type = 'QUOTE_DOUBLE';
    return item;
  });
  const text = doc.toString({ lineWidth: 0 });
  createManifestSchema('es').parse(YAML.parse(text));
  return text;
}

/** First path that must be a folder but is a file, so nothing gets half created. */
function blockedFolder(packageDir: string, types: DocumentType[]): string | null {
  const folders = types.flatMap((type) => {
    const docDir = path.join(packageDir, 'documents', type);
    const own = [path.join(docDir, 'assets')];
    return type === 'manual-usuario' ? [...own, path.join(docDir, 'captures')] : own;
  });
  for (const folder of folders) {
    for (let current = folder; path.dirname(current) !== current; current = path.dirname(current)) {
      if (fs.existsSync(current) && !fs.statSync(current).isDirectory()) return current;
    }
  }
  return null;
}

export function postSetupResponse(options: {
  packageDir: string;
  repoDir: string;
  locale: Locale;
  payload: unknown;
  kit: KitInfo;
}): SetupHttpResult {
  const { packageDir, repoDir, locale, payload, kit } = options;
  const ui = getStrings(locale).ui;
  if (hasPackageManifest(packageDir)) return { status: 409, body: { error: ui.setupExists } };

  const parsed = setupSchema.safeParse(payload);
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path.join('.') || 'body';
    return { status: 400, body: { error: ui.setupInvalid(field) } };
  }
  // Catalog order, without repetitions.
  const types = DOCUMENT_TYPES.filter((type) => parsed.data.documents.includes(type));
  const blocked = blockedFolder(packageDir, types);
  if (blocked) return { status: 409, body: { error: ui.setupBlocked(relativePosix(repoDir, blocked)) } };

  const manifest = buildManifest(parsed.data, types, packageDir, repoDir);
  const io = { log: () => {}, warn: () => {} };
  for (const type of types) {
    if (type !== 'manual-usuario') {
      const variant = type === 'manual-despliegue' ? detectDeploymentVariant(repoDir) : undefined;
      scaffoldDocument({ configDir: packageDir, type, key: type, locale: 'es', io, variant });
    }
  }
  // Last, because it writes the manifest: a failure before this leaves no package and can be retried.
  scaffoldPackage({ configDir: packageDir, manifest, userManual: types.includes('manual-usuario'), locale: 'es', io });
  return { status: 201, body: getSetupResponse(packageDir, repoDir, kit) };
}

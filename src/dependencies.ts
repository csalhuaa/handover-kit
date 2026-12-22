import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { z } from 'zod';
import type { Locale } from './config.js';
import { GitRepoError, readGitInfo } from './git.js';
import { getStrings } from './i18n.js';
import { DEFAULT_ATTENTION_LICENSES } from './manifest.js';
import { parseSbomFile, SbomError, type ParsedSbom } from './sbom.js';
import { matchesPackagePattern } from './vendors.js';

export const DATA_DIRNAME = 'data';
export const DEPENDENCIES_FILENAME = 'dependencies.json';
export const DEPENDENCIES_REL_PATH = `${DATA_DIRNAME}/${DEPENDENCIES_FILENAME}`;
export const NOTES_DIRNAME = 'notes';
export const DEPENDENCIES_NOTES_FILENAME = 'dependencies.yaml';
export const DEPENDENCIES_NOTES_REL_PATH = `${NOTES_DIRNAME}/${DEPENDENCIES_NOTES_FILENAME}`;
export const TOOL_VERSION = '2.0.0';

export const LICENSE_SOURCES = ['package.json', 'license-file', 'sbom', 'manual', 'none'] as const;
export type LicenseSource = (typeof LICENSE_SOURCES)[number];

export const dataContractBaseSchema = z.object({
  extractor: z.string().min(1),
  source: z.record(z.string(), z.unknown()),
  commit: z.string().min(1),
  dirty: z.boolean(),
  dirtyFiles: z.array(z.string()).max(20).optional(),
  extractedAt: z.string().min(1),
});

export const dependencyEntrySchema = z.object({
  name: z.string().min(1),
  version: z.string().min(1),
  direct: z.boolean(),
  dev: z.boolean(),
  workspaces: z.array(z.string()),
  declaredAs: z.record(z.string(), z.enum(['prod', 'dev'])).optional(),
  /** Package ecosystem (purl type: maven, pypi, golang, npm...). Absent means npm (lockfile entries). */
  ecosystem: z.string().min(1).optional(),
  /** Package URL as given by the SBOM. */
  purl: z.string().min(1).optional(),
  optional: z.boolean().optional(),
  installed: z.boolean().optional(),
  license: z.string().min(1),
  licenseSource: z.enum(LICENSE_SOURCES),
});

export type DependencyEntry = z.infer<typeof dependencyEntrySchema>;

export const dependenciesDataSchema = dataContractBaseSchema.extend({
  extractor: z.literal('dependencies'),
  source: z.object({
    lockfiles: z.array(z.string()).default([]),
    /** SBOM files the data was imported from (method `sbom`). */
    sbom: z
      .array(
        z.object({
          file: z.string(),
          format: z.enum(['cyclonedx', 'spdx']),
          specVersion: z.string().optional(),
          tool: z.string().optional(),
        }),
      )
      .optional(),
  }),
  excludedWorkspaces: z.array(z.string()).optional(),
  packages: z.array(dependencyEntrySchema),
});

export type DependenciesData = z.infer<typeof dependenciesDataSchema>;

export const dependenciesNotesSchema = z.object({
  purposes: z.record(z.string(), z.string()).default({}),
  exceptions: z.record(z.string(), z.string()).default({}),
  /**
   * Manual license override for licenses the SBOM/lockfile could not read. Key `name@version`, `name`,
   * or a pattern with `*` (`com.acme.*`, `@acme/*`) for every package of a vendor.
   */
  licenses: z
    .record(
      z.string(),
      z.object({
        license: z.string().trim().min(1),
        source: z.string().trim().min(1),
      }),
    )
    .default({}),
});

export type DependenciesNotes = z.infer<typeof dependenciesNotesSchema>;

/** Purpose of a package: a `name@version` key takes precedence over a plain `name` key. */
export function lookupPackagePurpose(
  purposes: Record<string, string>,
  name: string,
  version: string,
): string | undefined {
  return purposes[`${name}@${version}`]?.trim() || purposes[name]?.trim() || undefined;
}

/**
 * Applies the manual license overrides of notes/dependencies.yaml; licenseSource becomes 'manual' and
 * `licenseReference` keeps where it was checked. Precedence: `name@version`, `name`, then the longest
 * matching pattern, which only fills packages whose license could not be read (NOASSERTION).
 */
export function applyLicenseOverrides<T extends DependencyEntry>(
  packages: readonly T[],
  licenses: DependenciesNotes['licenses'] | undefined,
): Array<T & { licenseReference?: string }> {
  if (!licenses || Object.keys(licenses).length === 0) return [...packages];
  const patterns = Object.keys(licenses)
    .filter((key) => key.includes('*'))
    .sort((a, b) => b.length - a.length || a.localeCompare(b));
  return packages.map((p) => {
    let o = licenses[`${p.name}@${p.version}`] ?? licenses[p.name];
    if (!o && p.license === 'NOASSERTION') {
      const key = patterns.find((pattern) => matchesPackagePattern(pattern, p.name));
      if (key) o = licenses[key];
    }
    return o ? { ...p, license: o.license, licenseSource: 'manual' as const, licenseReference: o.source } : p;
  });
}

export class DependenciesError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DependenciesError';
  }
}

export interface DependenciesSummary {
  total: number;
  directProd: number;
  allProd: number;
  dev: number;
  noAssertion: number;
  skippedOptional: number;
  excludedWorkspaces: string[];
  unknownLicenses: string[];
  nodeModulesMissing: boolean;
}

export function isSkippedOptional(pkg: Pick<DependencyEntry, 'optional' | 'installed'>): boolean {
  return pkg.optional === true && pkg.installed === false;
}

export function matchesWorkspaceGlob(ws: string, pattern: string): boolean {
  const normWs = ws.replace(/\\/g, '/').replace(/^\.\//, '').replace(/\/+$/, '');
  const normPat = pattern.replace(/\\/g, '/').replace(/^\.\//, '').replace(/\/+$/, '');
  if (!normPat) return false;
  if (normWs === normPat) return true;
  let reStr = '^';
  for (let i = 0; i < normPat.length; i++) {
    const ch = normPat[i];
    if (ch === '*') {
      if (normPat[i + 1] === '*') {
        reStr += '.*';
        i++;
      } else {
        reStr += '[^/]*';
      }
    } else if (ch === '?') {
      reStr += '[^/]';
    } else if (/[.+^${}()|[\]\\]/.test(ch)) {
      reStr += `\\${ch}`;
    } else {
      reStr += ch;
    }
  }
  reStr += '$';
  return new RegExp(reStr).test(normWs);
}

function shouldExcludeWorkspace(
  repoDir: string,
  ws: string,
  excludePatterns: readonly string[],
): boolean {
  if (excludePatterns.some((pat) => matchesWorkspaceGlob(ws, pat))) {
    return true;
  }
  if (ws !== '.') {
    const abs = path.join(repoDir, ws);
    if (!fs.existsSync(abs) || !fs.statSync(abs).isDirectory()) {
      return true;
    }
  }
  return false;
}

function hasPlatformConstraints(entry: Record<string, unknown>): boolean {
  return entry.os !== undefined || entry.cpu !== undefined || entry.libc !== undefined;
}

const LICENSE_FILE_RE = /^(?:licen[cs]e|copying)(?:[-_.][a-z0-9]+)?$/i;

const LICENSE_NORMALIZATION_MAP: Record<string, string> = {
  'apache 2.0': 'Apache-2.0',
  'apache-2.0': 'Apache-2.0',
  'apache 2': 'Apache-2.0',
  'apache-2': 'Apache-2.0',
  'apache v2': 'Apache-2.0',
  'apache2': 'Apache-2.0',
  'apache license 2.0': 'Apache-2.0',
  'apache license 2': 'Apache-2.0',
  'apache license, version 2.0': 'Apache-2.0',
  'apache software license 2.0': 'Apache-2.0',
  'apache software license, version 2.0': 'Apache-2.0',
  'the apache software license, version 2.0': 'Apache-2.0',
  'the apache license, version 2.0': 'Apache-2.0',
  'the apache license 2.0': 'Apache-2.0',
  'the 3-clause bsd license': 'BSD-3-Clause',
  'eclipse public license - v 1.0': 'EPL-1.0',
  'eclipse public license v1.0': 'EPL-1.0',
  'eclipse public license - v 2.0': 'EPL-2.0',
  'eclipse public license v2.0': 'EPL-2.0',
  'asl 2.0': 'Apache-2.0',
  'asl-2.0': 'Apache-2.0',
  'apache 1.1': 'Apache-1.1',
  'apache-1.1': 'Apache-1.1',
  'mit': 'MIT',
  'mit license': 'MIT',
  'the mit license': 'MIT',
  'mit/x11': 'MIT',
  'mit-0': 'MIT-0',
  'isc': 'ISC',
  'isc license': 'ISC',
  'bsd-2-clause': 'BSD-2-Clause',
  'bsd 2-clause': 'BSD-2-Clause',
  'bsd 2 clause': 'BSD-2-Clause',
  'bsd-2': 'BSD-2-Clause',
  'bsd 2': 'BSD-2-Clause',
  'bsd-2-clause license': 'BSD-2-Clause',
  'simplified bsd': 'BSD-2-Clause',
  'simplified bsd license': 'BSD-2-Clause',
  'freebsd': 'BSD-2-Clause',
  'bsd-3-clause': 'BSD-3-Clause',
  'bsd 3-clause': 'BSD-3-Clause',
  'bsd 3 clause': 'BSD-3-Clause',
  'bsd-3': 'BSD-3-Clause',
  'bsd 3': 'BSD-3-Clause',
  'bsd-3-clause license': 'BSD-3-Clause',
  'new bsd': 'BSD-3-Clause',
  'new bsd license': 'BSD-3-Clause',
  'modified bsd': 'BSD-3-Clause',
  'bsd-3-clause-clear': 'BSD-3-Clause-Clear',
  'bsd-4-clause': 'BSD-4-Clause',
  '0bsd': '0BSD',
  'unlicense': 'Unlicense',
  'the unlicense': 'Unlicense',
  'blueoak-1.0.0': 'BlueOak-1.0.0',
  'cc0-1.0': 'CC0-1.0',
  'cc0 1.0': 'CC0-1.0',
  'cc0': 'CC0-1.0',
  'cc-by-3.0': 'CC-BY-3.0',
  'cc by 3.0': 'CC-BY-3.0',
  'cc-by-4.0': 'CC-BY-4.0',
  'cc by 4.0': 'CC-BY-4.0',
  'cc-by-sa-3.0': 'CC-BY-SA-3.0',
  'cc-by-sa-4.0': 'CC-BY-SA-4.0',
  'mpl-2.0': 'MPL-2.0',
  'mpl 2.0': 'MPL-2.0',
  'mpl-2': 'MPL-2.0',
  'mozilla public license 2.0': 'MPL-2.0',
  'mpl-1.1': 'MPL-1.1',
  'zlib': 'Zlib',
  'ofl-1.1': 'OFL-1.1',
  'ofl 1.1': 'OFL-1.1',
  'python-2.0': 'Python-2.0',
  'python 2.0': 'Python-2.0',
  'psf-2.0': 'PSF-2.0',
  'gpl-2.0': 'GPL-2.0',
  'gpl 2.0': 'GPL-2.0',
  'gplv2': 'GPL-2.0',
  'gpl-2.0-only': 'GPL-2.0-only',
  'gpl-2.0-or-later': 'GPL-2.0-or-later',
  'gpl-2.0+': 'GPL-2.0-or-later',
  'gplv2+': 'GPL-2.0-or-later',
  'gpl-3.0': 'GPL-3.0',
  'gpl 3.0': 'GPL-3.0',
  'gplv3': 'GPL-3.0',
  'gpl-3.0-only': 'GPL-3.0-only',
  'gpl-3.0-or-later': 'GPL-3.0-or-later',
  'gpl-3.0+': 'GPL-3.0-or-later',
  'gplv3+': 'GPL-3.0-or-later',
  'agpl-3.0': 'AGPL-3.0',
  'agpl 3.0': 'AGPL-3.0',
  'agplv3': 'AGPL-3.0',
  'agpl-3.0-only': 'AGPL-3.0-only',
  'agpl-3.0-or-later': 'AGPL-3.0-or-later',
  'agpl-3.0+': 'AGPL-3.0-or-later',
  'lgpl-2.1': 'LGPL-2.1',
  'lgpl 2.1': 'LGPL-2.1',
  'lgpl-2.1-only': 'LGPL-2.1-only',
  'lgpl-2.1-or-later': 'LGPL-2.1-or-later',
  'lgpl-2.1+': 'LGPL-2.1-or-later',
  'lgpl-3.0': 'LGPL-3.0',
  'lgpl 3.0': 'LGPL-3.0',
  'lgpl-3.0-only': 'LGPL-3.0-only',
  'lgpl-3.0-or-later': 'LGPL-3.0-or-later',
  'lgpl-3.0+': 'LGPL-3.0-or-later',
  'sspl-1.0': 'SSPL-1.0',
  'sspl 1.0': 'SSPL-1.0',
  'wtfpl': 'WTFPL',
  'artistic-2.0': 'Artistic-2.0',
  'epl-1.0': 'EPL-1.0',
  'epl-2.0': 'EPL-2.0',
  'bsl-1.0': 'BSL-1.0',
  'postgresql': 'PostgreSQL',
  'cddl-1.0': 'CDDL-1.0',
  'unlicensed': 'UNLICENSED',
  'noassertion': 'NOASSERTION',
  'llvm-exception': 'LLVM-exception',
  'classpath-exception-2.0': 'Classpath-exception-2.0',
  'gpl-1.0-only': 'GPL-1.0-only',
  'gpl-1.0-or-later': 'GPL-1.0-or-later',
  'gpl-1.0': 'GPL-1.0',
};

const KNOWN_SPDX_IDS = new Set<string>(Object.values(LICENSE_NORMALIZATION_MAP));

const DEPRECATED_EQUIVALENTS: Record<string, string[]> = {
  'gpl-2.0': ['gpl-2.0-only', 'gpl-2.0-or-later'],
  'gpl-3.0': ['gpl-3.0-only', 'gpl-3.0-or-later'],
  'agpl-3.0': ['agpl-3.0-only', 'agpl-3.0-or-later'],
  'lgpl-2.1': ['lgpl-2.1-only', 'lgpl-2.1-or-later'],
  'lgpl-3.0': ['lgpl-3.0-only', 'lgpl-3.0-or-later'],
};

const SPDX_OPERATORS = new Set(['AND', 'OR', 'WITH']);

function normalizeSingleToken(raw: string): string {
  const collapsed = raw.trim().replace(/\s+/g, ' ');
  if (!collapsed) return 'NOASSERTION';
  const mapped = LICENSE_NORMALIZATION_MAP[collapsed.toLowerCase()];
  return mapped ?? collapsed;
}

function tokenizeSpdx(expr: string): string[] {
  const tokens: string[] = [];
  const re = /[()]|[^\s()]+/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(expr)) !== null) {
    tokens.push(match[0]);
  }
  return tokens;
}

export function normalizeLicense(raw: string): string {
  const collapsed = raw.trim().replace(/\s+/g, ' ');
  if (!collapsed) return 'NOASSERTION';

  const wholeMapped = LICENSE_NORMALIZATION_MAP[collapsed.toLowerCase()];
  if (wholeMapped) return wholeMapped;

  const tokens = tokenizeSpdx(collapsed);
  const hasOperator = tokens.some((t) => SPDX_OPERATORS.has(t.toUpperCase()));
  if (!hasOperator) {
    return collapsed;
  }

  const out: string[] = [];
  let operandBuf: string[] = [];
  const flushOperand = () => {
    if (operandBuf.length > 0) {
      out.push(normalizeSingleToken(operandBuf.join(' ')));
      operandBuf = [];
    }
  };
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const upper = tok.toUpperCase();
    if (tok === '(' || tok === ')') {
      flushOperand();
      out.push(tok);
    } else if (SPDX_OPERATORS.has(upper)) {
      flushOperand();
      out.push(upper);
    } else {
      operandBuf.push(tok);
    }
  }
  flushOperand();
  return out
    .join(' ')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')');
}

export function extractLicenseIdentifiers(licenseExpr: string): string[] {
  const tokens = tokenizeSpdx(licenseExpr);
  return tokens.filter((t) => t !== '(' && t !== ')' && !SPDX_OPERATORS.has(t.toUpperCase()));
}

export function isKnownSpdxLicense(licenseExpr: string): boolean {
  const ids = extractLicenseIdentifiers(licenseExpr);
  if (ids.length === 0) return false;
  return ids.every((id) => {
    if (KNOWN_SPDX_IDS.has(id)) return true;
    if (/^(?:LicenseRef|DocumentRef)-[A-Za-z0-9.-]+$/.test(id)) return true;
    return false;
  });
}

function expandAttentionTargets(targets: readonly string[]): Set<string> {
  const expanded = new Set<string>();
  for (const raw of targets) {
    const norm = normalizeSingleToken(raw).toLowerCase();
    if (!norm) continue;
    expanded.add(norm);
    const eqs = DEPRECATED_EQUIVALENTS[norm];
    if (eqs) {
      for (const e of eqs) expanded.add(e);
    }
    for (const [deprecated, forms] of Object.entries(DEPRECATED_EQUIVALENTS)) {
      if (forms.includes(norm)) {
        expanded.add(deprecated);
      }
    }
  }
  return expanded;
}

export function licenseMatchesAny(licenseExpr: string, targets: readonly string[]): boolean {
  if (!licenseExpr || targets.length === 0) return false;
  const expanded = expandAttentionTargets(targets);
  const ids = extractLicenseIdentifiers(licenseExpr);
  return ids.some((id) => expanded.has(normalizeSingleToken(id).toLowerCase()));
}

export function isAttentionLicense(
  licenseExpr: string,
  attentionList: readonly string[] = DEFAULT_ATTENTION_LICENSES,
): boolean {
  return licenseMatchesAny(licenseExpr, attentionList);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonExternalRef(ref: string): boolean {
  return (
    ref.startsWith('link:') ||
    ref.startsWith('file:') ||
    ref.startsWith('workspace:') ||
    ref.startsWith('portal:')
  );
}

function stripPnpmPeers(key: string): string {
  const idx = key.indexOf('(');
  return idx === -1 ? key : key.slice(0, idx);
}

function parseNameVersion(key: string): { name: string; version: string } | null {
  const clean = stripPnpmPeers(key.replace(/^\/+/, ''));
  if (!clean || isNonExternalRef(clean)) return null;
  const atIdx = clean.lastIndexOf('@');
  if (atIdx <= 0) return null;
  const name = clean.slice(0, atIdx);
  const version = clean.slice(atIdx + 1);
  if (!name || !version || isNonExternalRef(version)) return null;
  return { name, version };
}

interface RawGraphNode {
  name: string;
  version: string;
  deps: string[];
  optionalDeps: string[];
  markedOptional?: boolean;
  hasPlatformConstraint?: boolean;
  /** Optional lockfile path (for npm package-lock.json node_modules lookup). */
  lockfilePath?: string;
}

interface RawGraphRoot {
  workspace: string;
  key: string;
  dev: boolean;
  optional?: boolean;
}

interface ParsedLockfileGraph {
  lockfile: string;
  nodes: Map<string, RawGraphNode>;
  roots: RawGraphRoot[];
  excludedWorkspaces: string[];
}

function normalizePnpmDepKey(
  depName: string,
  rawVersion: string,
  nodes: Map<string, RawGraphNode>,
): string | null {
  if (!rawVersion || isNonExternalRef(rawVersion)) return null;

  // Exact match (v9 style: "foo@1.2.3(peers)" or v6 style stripped of leading "/")
  const stripped = rawVersion.replace(/^\/+/, '');
  if (nodes.has(stripped)) return stripped;

  const full = `${depName}@${stripped}`;
  if (nodes.has(full)) return full;

  // npm alias like "npm:real-pkg@1.2.3(peers)"
  if (stripped.startsWith('npm:')) {
    const aliasTarget = stripped.slice(4);
    if (nodes.has(aliasTarget)) return aliasTarget;
    const base = stripPnpmPeers(aliasTarget);
    if (nodes.has(base)) return base;
  }

  // Fallback by base name@version without peer suffix
  const baseFull = stripPnpmPeers(full);
  if (nodes.has(baseFull)) return baseFull;

  const baseStripped = stripPnpmPeers(stripped);
  if (nodes.has(baseStripped)) return baseStripped;

  return null;
}

function extractPnpmDepMap(obj: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!isRecord(obj)) return out;
  for (const [name, val] of Object.entries(obj)) {
    if (typeof val === 'string') {
      out[name] = val;
    } else if (isRecord(val) && typeof val.version === 'string') {
      out[name] = val.version;
    }
  }
  return out;
}

function parsePnpmLockfile(
  repoDir: string,
  lockfileRel: string,
  excludePatterns: readonly string[],
): ParsedLockfileGraph {
  const content = fs.readFileSync(path.join(repoDir, lockfileRel), 'utf8');
  const raw = YAML.parse(content);
  if (!isRecord(raw)) {
    throw new DependenciesError(`Invalid pnpm-lock.yaml in ${repoDir}`);
  }

  const rawSnapshots = isRecord(raw.snapshots) ? raw.snapshots : undefined;
  const rawPackages = isRecord(raw.packages) ? raw.packages : {};
  const edgeSource = rawSnapshots ?? rawPackages;

  const pkgMeta = new Map<string, Record<string, unknown>>();
  for (const [rawKey, entry] of Object.entries(rawPackages)) {
    if (!isRecord(entry)) continue;
    pkgMeta.set(rawKey.replace(/^\/+/, ''), entry);
  }

  const nodes = new Map<string, RawGraphNode>();
  const pendingDeps = new Map<string, { req: Record<string, string>; opt: Record<string, string> }>();

  // Pass 1: register all nodes
  for (const [rawKey, entry] of Object.entries(edgeSource)) {
    const key = rawKey.replace(/^\/+/, '');
    const parsed = parseNameVersion(key);
    if (!parsed) continue;
    const baseKey = stripPnpmPeers(key);
    const meta = pkgMeta.get(key) ?? pkgMeta.get(baseKey);
    const snapOptional = isRecord(entry) && entry.optional === true;
    const metaOptional = meta !== undefined && meta.optional === true;
    const platformConstraint = meta !== undefined && hasPlatformConstraints(meta);
    nodes.set(key, {
      name: parsed.name,
      version: parsed.version,
      deps: [],
      optionalDeps: [],
      markedOptional: snapOptional || metaOptional,
      hasPlatformConstraint: platformConstraint,
    });
    if (isRecord(entry)) {
      pendingDeps.set(key, {
        req: extractPnpmDepMap(entry.dependencies),
        opt: extractPnpmDepMap(entry.optionalDependencies),
      });
    }
  }

  // Pass 2: link edges
  for (const [key, { req, opt }] of pendingDeps.entries()) {
    const node = nodes.get(key);
    if (!node) continue;
    for (const [depName, depVer] of Object.entries(req)) {
      const target = normalizePnpmDepKey(depName, depVer, nodes);
      if (target && !node.deps.includes(target)) {
        node.deps.push(target);
      }
    }
    for (const [depName, depVer] of Object.entries(opt)) {
      const target = normalizePnpmDepKey(depName, depVer, nodes);
      if (target && !node.deps.includes(target) && !node.optionalDeps.includes(target)) {
        node.optionalDeps.push(target);
      }
    }
  }

  // Importers (workspaces or single root)
  const importers: Record<string, Record<string, unknown>> = {};
  if (isRecord(raw.importers)) {
    for (const [ws, imp] of Object.entries(raw.importers)) {
      if (isRecord(imp)) importers[ws] = imp;
    }
  } else {
    importers['.'] = raw;
  }

  const roots: RawGraphRoot[] = [];
  const excludedWorkspaces: string[] = [];
  for (const [ws, imp] of Object.entries(importers)) {
    if (shouldExcludeWorkspace(repoDir, ws, excludePatterns)) {
      excludedWorkspaces.push(ws);
      continue;
    }
    const reqProdDeps = extractPnpmDepMap(imp.dependencies);
    const optProdDeps = extractPnpmDepMap(imp.optionalDependencies);
    const devDeps = extractPnpmDepMap(imp.devDependencies);

    for (const [depName, depVer] of Object.entries(reqProdDeps)) {
      const target = normalizePnpmDepKey(depName, depVer, nodes);
      if (target) roots.push({ workspace: ws, key: target, dev: false, optional: false });
    }
    for (const [depName, depVer] of Object.entries(optProdDeps)) {
      const target = normalizePnpmDepKey(depName, depVer, nodes);
      if (target) roots.push({ workspace: ws, key: target, dev: false, optional: true });
    }
    for (const [depName, depVer] of Object.entries(devDeps)) {
      const target = normalizePnpmDepKey(depName, depVer, nodes);
      if (target) roots.push({ workspace: ws, key: target, dev: true, optional: false });
    }
  }

  return {
    lockfile: lockfileRel,
    nodes,
    roots,
    excludedWorkspaces: [...new Set(excludedWorkspaces)].sort(),
  };
}

function npmPackageNameFromKey(pkgKey: string): string | null {
  const marker = 'node_modules/';
  const idx = pkgKey.lastIndexOf(marker);
  if (idx === -1) return null;
  const name = pkgKey.slice(idx + marker.length);
  return name || null;
}

function resolveNpmDepKey(
  fromKey: string,
  depName: string,
  allPackages: Record<string, unknown>,
): string | null {
  let cursor = fromKey;
  while (true) {
    const candidate = cursor ? `${cursor}/node_modules/${depName}` : `node_modules/${depName}`;
    if (candidate in allPackages) {
      const entry = allPackages[candidate];
      if (isRecord(entry) && entry.link === true) {
        return null;
      }
      return candidate;
    }
    if (!cursor) return null;
    const nmIdx = cursor.lastIndexOf('/node_modules/');
    if (nmIdx !== -1) {
      cursor = cursor.slice(0, nmIdx);
    } else if (cursor.startsWith('node_modules/')) {
      cursor = '';
    } else {
      const slashIdx = cursor.lastIndexOf('/');
      cursor = slashIdx === -1 ? '' : cursor.slice(0, slashIdx);
    }
  }
}

function extractStringKeys(obj: unknown): string[] {
  return isRecord(obj) ? Object.keys(obj) : [];
}

function parseNpmLockfile(
  repoDir: string,
  lockfileRel: string,
  excludePatterns: readonly string[],
): ParsedLockfileGraph {
  const content = fs.readFileSync(path.join(repoDir, lockfileRel), 'utf8');
  const raw = JSON.parse(content) as unknown;
  if (!isRecord(raw) || !isRecord(raw.packages)) {
    throw new DependenciesError(
      `Unsupported package-lock.json format in ${repoDir} (expected lockfileVersion 2 or 3 with "packages").`,
    );
  }

  const allPackages = raw.packages;
  const nodes = new Map<string, RawGraphNode>();
  const importerKeys: string[] = [];

  for (const [pkgKey, entry] of Object.entries(allPackages)) {
    if (!isRecord(entry)) continue;
    if (entry.link === true) continue;

    if (pkgKey === '' || !pkgKey.includes('node_modules/')) {
      importerKeys.push(pkgKey);
      continue;
    }

    const name = typeof entry.name === 'string' && entry.name ? entry.name : npmPackageNameFromKey(pkgKey);
    const version = typeof entry.version === 'string' ? entry.version : '';
    if (!name || !version) continue;

    nodes.set(pkgKey, {
      name,
      version,
      deps: [],
      optionalDeps: [],
      markedOptional: entry.optional === true,
      hasPlatformConstraint: hasPlatformConstraints(entry),
      lockfilePath: pkgKey,
    });
  }

  // Link transitive edges
  for (const [pkgKey, node] of nodes.entries()) {
    const entry = allPackages[pkgKey];
    if (!isRecord(entry)) continue;
    for (const depName of extractStringKeys(entry.dependencies)) {
      const target = resolveNpmDepKey(pkgKey, depName, allPackages);
      if (target && nodes.has(target) && !node.deps.includes(target)) {
        node.deps.push(target);
      }
    }
    for (const depName of extractStringKeys(entry.optionalDependencies)) {
      const target = resolveNpmDepKey(pkgKey, depName, allPackages);
      if (target && nodes.has(target) && !node.deps.includes(target) && !node.optionalDeps.includes(target)) {
        node.optionalDeps.push(target);
      }
    }
  }

  // Link roots from importers
  const roots: RawGraphRoot[] = [];
  const excludedWorkspaces: string[] = [];
  for (const impKey of importerKeys) {
    const entry = allPackages[impKey];
    if (!isRecord(entry)) continue;
    const ws = impKey === '' ? '.' : impKey;
    if (shouldExcludeWorkspace(repoDir, ws, excludePatterns)) {
      excludedWorkspaces.push(ws);
      continue;
    }
    const reqProdNames = extractStringKeys(entry.dependencies);
    const optProdNames = extractStringKeys(entry.optionalDependencies);
    const devNames = extractStringKeys(entry.devDependencies);

    for (const depName of reqProdNames) {
      const target = resolveNpmDepKey(impKey, depName, allPackages);
      if (target && nodes.has(target)) {
        roots.push({ workspace: ws, key: target, dev: false, optional: false });
      }
    }
    for (const depName of optProdNames) {
      const target = resolveNpmDepKey(impKey, depName, allPackages);
      if (target && nodes.has(target)) {
        roots.push({ workspace: ws, key: target, dev: false, optional: true });
      }
    }
    for (const depName of devNames) {
      const target = resolveNpmDepKey(impKey, depName, allPackages);
      if (target && nodes.has(target)) {
        roots.push({ workspace: ws, key: target, dev: true, optional: false });
      }
    }
  }

  return {
    lockfile: lockfileRel,
    nodes,
    roots,
    excludedWorkspaces: [...new Set(excludedWorkspaces)].sort(),
  };
}

interface YarnLockEntry {
  descriptors: string[];
  name: string;
  version: string;
  isWorkspace: boolean;
  deps: Record<string, string>;
}

function unquoteYarn(value: string): string {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function splitYarnDescriptors(header: string): string[] {
  const parts: string[] = [];
  let cur = '';
  let inQuote: string | null = null;
  for (let i = 0; i < header.length; i++) {
    const ch = header[i];
    if (inQuote) {
      if (ch === inQuote && header[i - 1] !== '\\') {
        inQuote = null;
      }
      cur += ch;
    } else if (ch === '"' || ch === "'") {
      inQuote = ch;
      cur += ch;
    } else if (ch === ',') {
      if (cur.trim()) parts.push(unquoteYarn(cur));
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) parts.push(unquoteYarn(cur));
  return parts;
}

function yarnPackageNameFromDescriptor(descriptor: string): string | null {
  const atIdx = descriptor.indexOf('@', descriptor.startsWith('@') ? 1 : 0);
  if (atIdx <= 0) return null;
  return descriptor.slice(0, atIdx);
}

function parseYarnV1(content: string): YarnLockEntry[] {
  const lines = content.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const entries: YarnLockEntry[] = [];
  let current: YarnLockEntry | null = null;
  let section: 'deps' | null = null;

  const flush = () => {
    if (current && current.name && current.version) {
      entries.push(current);
    }
    current = null;
    section = null;
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    if (!/^\s/.test(line)) {
      flush();
      if (trimmed.endsWith(':')) {
        const descriptors = splitYarnDescriptors(trimmed.slice(0, -1));
        const name = descriptors[0] ? yarnPackageNameFromDescriptor(descriptors[0]) ?? '' : '';
        current = {
          descriptors,
          name,
          version: '',
          isWorkspace: descriptors.some((d) => d.includes('@workspace:') || d.includes('@link:')),
          deps: {},
        };
      }
      continue;
    }

    if (!current) continue;
    const indent = line.length - line.trimStart().length;

    if (indent === 2) {
      section = null;
      if (trimmed === 'dependencies:' || trimmed === 'optionalDependencies:') {
        section = 'deps';
      } else {
        const m = /^version\s+(.+)$/.exec(trimmed);
        if (m) {
          current.version = unquoteYarn(m[1]);
        }
      }
    } else if (indent >= 4 && section === 'deps') {
      const m = /^("([^"]+)"|'([^']+)'|(\S+))\s+(.+)$/.exec(trimmed);
      if (m) {
        const depName = m[2] ?? m[3] ?? m[4];
        const depRange = unquoteYarn(m[5]);
        if (depName && depRange) {
          current.deps[depName] = depRange;
        }
      }
    }
  }

  flush();
  return entries;
}

function parseYarnBerry(content: string): YarnLockEntry[] {
  const raw = YAML.parse(content);
  if (!isRecord(raw)) return [];
  const entries: YarnLockEntry[] = [];

  for (const [key, val] of Object.entries(raw)) {
    if (key === '__metadata' || !isRecord(val)) continue;
    const descriptors = splitYarnDescriptors(key);
    const resolution = typeof val.resolution === 'string' ? val.resolution : '';
    const isWorkspace =
      resolution.includes('@workspace:') ||
      resolution.includes('@link:') ||
      resolution.includes('@portal:');
    const name =
      (resolution ? yarnPackageNameFromDescriptor(resolution) : null) ??
      (descriptors[0] ? yarnPackageNameFromDescriptor(descriptors[0]) : null) ??
      '';
    const version =
      val.version !== undefined && val.version !== null ? String(val.version) : '';
    if (!name || !version) continue;

    const deps: Record<string, string> = {};
    for (const field of ['dependencies', 'optionalDependencies'] as const) {
      const rawDeps = val[field];
      if (isRecord(rawDeps)) {
        for (const [dName, dRange] of Object.entries(rawDeps)) {
          if (typeof dRange === 'string') {
            deps[dName] = dRange;
          }
        }
      }
    }

    entries.push({ descriptors, name, version, isWorkspace, deps });
  }

  return entries;
}

function expandWorkspaceGlobs(repoDir: string, patterns: string[]): string[] {
  const result = new Set<string>();
  for (const rawPattern of patterns) {
    const pattern = rawPattern.replace(/\\/g, '/').replace(/\/+$/, '');
    if (!pattern || pattern.startsWith('!')) continue;
    if (!pattern.includes('*')) {
      const abs = path.join(repoDir, pattern);
      if (fs.existsSync(path.join(abs, 'package.json'))) {
        result.add(pattern);
      }
      continue;
    }
    const parts = pattern.split('/');
    const walk = (dirRel: string, idx: number) => {
      if (idx >= parts.length) {
        if (fs.existsSync(path.join(repoDir, dirRel, 'package.json'))) {
          result.add(dirRel);
        }
        return;
      }
      const seg = parts[idx];
      const baseAbs = path.join(repoDir, dirRel);
      if (!fs.existsSync(baseAbs) || !fs.statSync(baseAbs).isDirectory()) return;
      if (seg === '*') {
        for (const entry of fs.readdirSync(baseAbs, { withFileTypes: true })) {
          if (entry.isDirectory() && entry.name !== 'node_modules' && !entry.name.startsWith('.')) {
            walk(dirRel ? `${dirRel}/${entry.name}` : entry.name, idx + 1);
          }
        }
      } else {
        walk(dirRel ? `${dirRel}/${seg}` : seg, idx + 1);
      }
    };
    walk('', 0);
  }
  return [...result].sort();
}

function readJsonFileIfExists(filePath: string): Record<string, unknown> | null {
  if (!fs.existsSync(filePath)) return null;
  try {
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8')) as unknown;
    return isRecord(raw) ? raw : null;
  } catch {
    return null;
  }
}

function resolveYarnTarget(
  depName: string,
  range: string,
  descriptorMap: Map<string, string>,
): string | null {
  if (isNonExternalRef(range) || range.startsWith('workspace:')) return null;
  const candidates = [
    `${depName}@${range}`,
    `${depName}@npm:${range}`,
    range.startsWith('npm:') ? `${depName}@${range}` : '',
    range.startsWith('npm:') ? range.slice(4) : '',
  ].filter(Boolean);
  for (const c of candidates) {
    const hit = descriptorMap.get(c);
    if (hit) return hit;
  }
  return null;
}

function parseYarnLockfile(
  repoDir: string,
  lockfileRel: string,
  excludePatterns: readonly string[],
): ParsedLockfileGraph {
  const rootPkgPath = path.join(repoDir, 'package.json');
  const rootPkg = readJsonFileIfExists(rootPkgPath);
  if (!rootPkg) {
    throw new DependenciesError(`yarn.lock requires package.json in ${repoDir}`);
  }

  const content = fs.readFileSync(path.join(repoDir, lockfileRel), 'utf8');
  const isBerry = /^\s*__metadata\s*:/m.test(content);
  const entries = isBerry ? parseYarnBerry(content) : parseYarnV1(content);

  const nodes = new Map<string, RawGraphNode>();
  const descriptorMap = new Map<string, string>();

  for (const entry of entries) {
    if (entry.isWorkspace) continue;
    const key = `${entry.name}@${entry.version}`;
    if (!nodes.has(key)) {
      nodes.set(key, { name: entry.name, version: entry.version, deps: [], optionalDeps: [] });
    }
    for (const d of entry.descriptors) {
      descriptorMap.set(d, key);
    }
  }

  for (const entry of entries) {
    if (entry.isWorkspace) continue;
    const key = `${entry.name}@${entry.version}`;
    const node = nodes.get(key);
    if (!node) continue;
    for (const [depName, depRange] of Object.entries(entry.deps)) {
      const target = resolveYarnTarget(depName, depRange, descriptorMap);
      if (target && !node.deps.includes(target)) {
        node.deps.push(target);
      }
    }
  }

  // Importers from root package.json + workspaces
  const workspacesRel: string[] = ['.'];
  const rawWs = rootPkg.workspaces;
  const wsPatterns = Array.isArray(rawWs)
    ? rawWs.filter((w): w is string => typeof w === 'string')
    : isRecord(rawWs) && Array.isArray(rawWs.packages)
      ? rawWs.packages.filter((w): w is string => typeof w === 'string')
      : [];
  if (wsPatterns.length > 0) {
    for (const ws of expandWorkspaceGlobs(repoDir, wsPatterns)) {
      if (!workspacesRel.includes(ws)) workspacesRel.push(ws);
    }
  }

  const roots: RawGraphRoot[] = [];
  const excludedWorkspaces: string[] = [];
  for (const ws of workspacesRel) {
    if (shouldExcludeWorkspace(repoDir, ws, excludePatterns)) {
      excludedWorkspaces.push(ws);
      continue;
    }
    const pkg = ws === '.' ? rootPkg : readJsonFileIfExists(path.join(repoDir, ws, 'package.json'));
    if (!pkg) continue;
    const reqProdDeps: Record<string, string> = {};
    if (isRecord(pkg.dependencies)) {
      for (const [k, v] of Object.entries(pkg.dependencies)) {
        if (typeof v === 'string') reqProdDeps[k] = v;
      }
    }
    const optProdDeps: Record<string, string> = {};
    if (isRecord(pkg.optionalDependencies)) {
      for (const [k, v] of Object.entries(pkg.optionalDependencies)) {
        if (typeof v === 'string') optProdDeps[k] = v;
      }
    }
    const devDeps: Record<string, string> = {};
    if (isRecord(pkg.devDependencies)) {
      for (const [k, v] of Object.entries(pkg.devDependencies)) {
        if (typeof v === 'string') devDeps[k] = v;
      }
    }
    for (const [depName, range] of Object.entries(reqProdDeps)) {
      const target = resolveYarnTarget(depName, range, descriptorMap);
      if (target) roots.push({ workspace: ws, key: target, dev: false, optional: false });
    }
    for (const [depName, range] of Object.entries(optProdDeps)) {
      const target = resolveYarnTarget(depName, range, descriptorMap);
      if (target) roots.push({ workspace: ws, key: target, dev: false, optional: true });
    }
    for (const [depName, range] of Object.entries(devDeps)) {
      const target = resolveYarnTarget(depName, range, descriptorMap);
      if (target) roots.push({ workspace: ws, key: target, dev: true, optional: false });
    }
  }

  return {
    lockfile: lockfileRel,
    nodes,
    roots,
    excludedWorkspaces: [...new Set(excludedWorkspaces)].sort(),
  };
}

/**
 * pnpm shortens long virtual-store directory names (virtual-store-dir-max-length, 60 on Windows) to
 * `<prefix>_<32 hex chars>`, dropping the version. The real package is the only non-link entry inside
 * `<dir>/node_modules` whose escaped name starts with that prefix; read its package.json instead of the name.
 */
function readHashedPnpmEntry(pnpmDir: string, dirName: string): { name: string; version: string; pkgDir: string } | null {
  const m = /^(.+)_[0-9a-f]{32}$/i.exec(dirName);
  if (!m) return null;
  // The prefix may include "@<version>" (hashed peer suffix) or stop inside the name (truncated).
  const at = m[1].indexOf('@', m[1].startsWith('@') ? 1 : 0);
  const prefix = at > 0 ? m[1].slice(0, at) : m[1];
  const nm = path.join(pnpmDir, dirName, 'node_modules');
  const candidates: string[] = [];
  try {
    for (const entry of fs.readdirSync(nm, { withFileTypes: true })) {
      if (entry.name.startsWith('@')) {
        for (const sub of fs.readdirSync(path.join(nm, entry.name))) candidates.push(`${entry.name}/${sub}`);
      } else if (entry.name !== '.bin') {
        candidates.push(entry.name);
      }
    }
  } catch {
    return null;
  }
  for (const cand of candidates) {
    if (!cand.replace(/\//g, '+').startsWith(prefix)) continue;
    const pkgDir = path.join(nm, ...cand.split('/'));
    try {
      if (fs.lstatSync(pkgDir).isSymbolicLink()) continue;
    } catch {
      continue;
    }
    const json = readJsonFileIfExists(path.join(pkgDir, 'package.json'));
    if (json && typeof json.name === 'string' && typeof json.version === 'string') {
      return { name: json.name, version: json.version, pkgDir };
    }
  }
  return null;
}

function buildPnpmStoreIndex(repoDir: string): Map<string, string> {
  const index = new Map<string, string>();
  const pnpmDir = path.join(repoDir, 'node_modules', '.pnpm');
  if (!fs.existsSync(pnpmDir) || !fs.statSync(pnpmDir).isDirectory()) {
    return index;
  }
  for (const entry of fs.readdirSync(pnpmDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const dirName = entry.name;
    const hashed = readHashedPnpmEntry(pnpmDir, dirName);
    if (hashed) {
      if (!index.has(`${hashed.name}@${hashed.version}`)) index.set(`${hashed.name}@${hashed.version}`, hashed.pkgDir);
      continue;
    }
    const atIdx = dirName.indexOf('@', dirName.startsWith('@') ? 1 : 0);
    if (atIdx > 0) {
      const escapedName = dirName.slice(0, atIdx);
      const name = escapedName.startsWith('@') ? escapedName.replace(/\+/g, '/') : escapedName;
      const version = dirName.slice(atIdx + 1).split('_')[0];
      if (name && version) {
        const mapKey = `${name}@${version}`;
        const pkgDir = path.join(pnpmDir, dirName, 'node_modules', ...name.split('/'));
        if (!index.has(mapKey) && fs.existsSync(path.join(pkgDir, 'package.json'))) {
          index.set(mapKey, pkgDir);
          continue;
        }
      }
    }
  }
  return index;
}

function findInstalledPackageDir(
  repoDir: string,
  name: string,
  version: string,
  workspaces: string[],
  pnpmIndex: Map<string, string>,
  lockfilePath?: string,
): string | null {
  const parts = name.split('/');
  if (lockfilePath) {
    const exact = path.join(repoDir, lockfilePath);
    if (fs.existsSync(path.join(exact, 'package.json'))) {
      return exact;
    }
  }

  for (const ws of workspaces) {
    const candidate =
      ws === '.'
        ? path.join(repoDir, 'node_modules', ...parts)
        : path.join(repoDir, ws, 'node_modules', ...parts);
    const pkgJson = readJsonFileIfExists(path.join(candidate, 'package.json'));
    if (pkgJson && (typeof pkgJson.version !== 'string' || pkgJson.version === version)) {
      return candidate;
    }
  }

  const rootCandidate = path.join(repoDir, 'node_modules', ...parts);
  const rootPkgJson = readJsonFileIfExists(path.join(rootCandidate, 'package.json'));
  if (rootPkgJson && (typeof rootPkgJson.version !== 'string' || rootPkgJson.version === version)) {
    return rootCandidate;
  }

  const pnpmHit = pnpmIndex.get(`${name}@${version}`);
  if (pnpmHit) return pnpmHit;

  // Fallback without version check if only one copy exists in workspace/root
  for (const ws of workspaces) {
    const candidate =
      ws === '.'
        ? path.join(repoDir, 'node_modules', ...parts)
        : path.join(repoDir, ws, 'node_modules', ...parts);
    if (fs.existsSync(path.join(candidate, 'package.json'))) {
      return candidate;
    }
  }
  if (fs.existsSync(path.join(rootCandidate, 'package.json'))) {
    return rootCandidate;
  }

  return null;
}

function hasLicenseFile(pkgDir: string): boolean {
  try {
    return fs.readdirSync(pkgDir).some((entry) => LICENSE_FILE_RE.test(entry));
  } catch {
    return false;
  }
}

/**
 * Reads an SPDX id from a LICENSE file only when its heading is unambiguous
 * (MIT, ISC, Apache 2.0). Anything else stays NOASSERTION: never guess.
 */
export function licenseFromFileHeading(text: string): string | null {
  const head = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .slice(0, 3);
  const first = head[0] ?? '';
  if (/^(the\s+)?mit\s+license(\s+\(mit\))?$/i.test(first)) return 'MIT';
  if (/^isc\s+license(\s+\(isc\))?$/i.test(first)) return 'ISC';
  if (/^apache\s+license$/i.test(first) && /^version\s+2\.0\b/i.test(head[1] ?? '')) return 'Apache-2.0';
  return null;
}

function licenseFromFile(pkgDir: string): { license: string; licenseSource: LicenseSource } {
  try {
    const file = fs.readdirSync(pkgDir).find((entry) => LICENSE_FILE_RE.test(entry));
    if (!file) return { license: 'NOASSERTION', licenseSource: 'none' };
    const id = licenseFromFileHeading(fs.readFileSync(path.join(pkgDir, file), 'utf8').slice(0, 2000));
    return { license: id ?? 'NOASSERTION', licenseSource: 'license-file' };
  } catch {
    return { license: 'NOASSERTION', licenseSource: 'none' };
  }
}

export function readPackageLicense(pkgDir: string | null): {
  license: string;
  licenseSource: LicenseSource;
} {
  if (!pkgDir) {
    return { license: 'NOASSERTION', licenseSource: 'none' };
  }
  const pkgJson = readJsonFileIfExists(path.join(pkgDir, 'package.json'));
  if (!pkgJson) {
    return licenseFromFile(pkgDir);
  }

  if (typeof pkgJson.license === 'string' && pkgJson.license.trim().length > 0) {
    const raw = pkgJson.license.trim();
    if (/^see\s+licen[cs]e\s+in\b/i.test(raw)) {
      return { license: 'NOASSERTION', licenseSource: 'license-file' };
    }
    return { license: normalizeLicense(raw), licenseSource: 'package.json' };
  }

  if (isRecord(pkgJson.license) && typeof pkgJson.license.type === 'string' && pkgJson.license.type.trim().length > 0) {
    return { license: normalizeLicense(pkgJson.license.type), licenseSource: 'package.json' };
  }

  if (Array.isArray(pkgJson.licenses) && pkgJson.licenses.length > 0) {
    const types: string[] = [];
    for (const item of pkgJson.licenses) {
      if (typeof item === 'string' && item.trim()) {
        types.push(normalizeLicense(item));
      } else if (isRecord(item) && typeof item.type === 'string' && item.type.trim()) {
        types.push(normalizeLicense(item.type));
      }
    }
    if (types.length === 1) {
      return { license: types[0], licenseSource: 'package.json' };
    }
    if (types.length > 1) {
      return { license: `(${types.join(' OR ')})`, licenseSource: 'package.json' };
    }
  }

  if (hasLicenseFile(pkgDir)) {
    return licenseFromFile(pkgDir);
  }

  return { license: 'NOASSERTION', licenseSource: 'none' };
}

function hasAnyNodeModules(repoDir: string, workspaces: Set<string>): boolean {
  if (fs.existsSync(path.join(repoDir, 'node_modules'))) return true;
  for (const ws of workspaces) {
    if (ws === '.') continue;
    if (fs.existsSync(path.join(repoDir, ws, 'node_modules'))) return true;
  }
  return false;
}

function findLockfile(repoDir: string): { kind: 'pnpm' | 'npm' | 'yarn'; file: string } | null {
  const candidates: Array<{ kind: 'pnpm' | 'npm' | 'yarn'; file: string }> = [
    { kind: 'pnpm', file: 'pnpm-lock.yaml' },
    { kind: 'npm', file: 'package-lock.json' },
    { kind: 'yarn', file: 'yarn.lock' },
  ];
  for (const c of candidates) {
    if (fs.existsSync(path.join(repoDir, c.file))) {
      return c;
    }
  }
  return null;
}

interface AggregatedPackage {
  name: string;
  version: string;
  direct: boolean;
  dev: boolean;
  optional: boolean;
  workspaces: Set<string>;
  declaredAs: Record<string, 'prod' | 'dev'>;
  lockfilePath?: string;
}

function traverseGraph(graph: ParsedLockfileGraph): {
  packages: AggregatedPackage[];
  allWorkspaces: Set<string>;
} {
  const allWorkspaces = new Set<string>();
  const directProd = new Set<string>();
  const directDev = new Set<string>();
  const directProdWorkspaces = new Map<string, Set<string>>();
  const directDevWorkspaces = new Map<string, Set<string>>();
  const declaredAsByKey = new Map<string, Record<string, 'prod' | 'dev'>>();
  const reachableProd = new Set<string>();
  const reachableAll = new Set<string>();
  const reachableRequired = new Set<string>();
  const reachableProdWorkspaces = new Map<string, Set<string>>();
  const reachableWorkspaces = new Map<string, Set<string>>();

  const addWs = (map: Map<string, Set<string>>, key: string, ws: string) => {
    let s = map.get(key);
    if (!s) {
      s = new Set<string>();
      map.set(key, s);
    }
    s.add(ws);
  };

  for (const r of graph.roots) {
    allWorkspaces.add(r.workspace);
    let declared = declaredAsByKey.get(r.key);
    if (!declared) {
      declared = {};
      declaredAsByKey.set(r.key, declared);
    }
    if (r.dev) {
      directDev.add(r.key);
      addWs(directDevWorkspaces, r.key, r.workspace);
      if (!declared[r.workspace]) declared[r.workspace] = 'dev';
    } else {
      directProd.add(r.key);
      addWs(directProdWorkspaces, r.key, r.workspace);
      declared[r.workspace] = 'prod';
    }
  }

  // BFS per root tracking prod reachability, required (non-optional) reachability, and workspaces
  const bfs = (startKey: string, ws: string, isProd: boolean, rootOptional: boolean) => {
    const queue: Array<{ key: string; viaOptional: boolean }> = [
      { key: startKey, viaOptional: rootOptional },
    ];
    const seenRequired = new Set<string>();
    const seenOptional = new Set<string>();
    while (queue.length > 0) {
      const { key: current, viaOptional } = queue.shift()!;
      const node = graph.nodes.get(current);
      const isOptHere = viaOptional || node?.markedOptional === true;
      const seenSet = isOptHere ? seenOptional : seenRequired;
      if (seenSet.has(current)) continue;
      seenSet.add(current);

      if (isProd) {
        reachableProd.add(current);
        addWs(reachableProdWorkspaces, current, ws);
      }
      reachableAll.add(current);
      addWs(reachableWorkspaces, current, ws);
      if (!isOptHere) {
        reachableRequired.add(current);
      }

      if (!node) continue;
      for (const next of node.deps) {
        queue.push({ key: next, viaOptional: isOptHere });
      }
      for (const next of node.optionalDeps) {
        queue.push({ key: next, viaOptional: true });
      }
    }
  };

  // Run prod roots first, then dev roots
  for (const r of graph.roots) {
    if (!r.dev) bfs(r.key, r.workspace, true, r.optional === true);
  }
  for (const r of graph.roots) {
    if (r.dev) bfs(r.key, r.workspace, false, r.optional === true);
  }

  // Merge by (name, version)
  const merged = new Map<string, AggregatedPackage>();
  for (const key of reachableAll) {
    const node = graph.nodes.get(key);
    if (!node) continue;
    const id = `${node.name}@${node.version}`;
    const isDev = !reachableProd.has(key);
    const isDirect = isDev ? directDev.has(key) : directProd.has(key);
    const isOptional =
      node.hasPlatformConstraint === true ||
      node.markedOptional === true ||
      !reachableRequired.has(key);

    const wsSource = isDirect
      ? isDev
        ? (directDevWorkspaces.get(key) ?? reachableWorkspaces.get(key))
        : (directProdWorkspaces.get(key) ?? reachableProdWorkspaces.get(key))
      : isDev
        ? reachableWorkspaces.get(key)
        : (reachableProdWorkspaces.get(key) ?? reachableWorkspaces.get(key));

    const keyDeclared = declaredAsByKey.get(key) ?? {};

    const existing = merged.get(id);
    if (existing) {
      const nextDev = existing.dev && isDev;
      const nextDirect = nextDev
        ? existing.direct || isDirect
        : (!existing.dev && existing.direct) || (!isDev && isDirect);
      existing.dev = nextDev;
      existing.direct = nextDirect;
      existing.optional = existing.optional && isOptional;
      for (const [ws, kind] of Object.entries(keyDeclared)) {
        if (kind === 'prod' || !existing.declaredAs[ws]) {
          existing.declaredAs[ws] = kind;
        }
      }
      if (wsSource) {
        if (!existing.dev && isDev) {
          // Don't mix dev-only workspaces into a prod package
        } else {
          for (const w of wsSource) existing.workspaces.add(w);
        }
      }
      if (!existing.lockfilePath && node.lockfilePath) {
        existing.lockfilePath = node.lockfilePath;
      }
    } else {
      merged.set(id, {
        name: node.name,
        version: node.version,
        direct: isDirect,
        dev: isDev,
        optional: isOptional,
        workspaces: new Set(wsSource ?? []),
        declaredAs: { ...keyDeclared },
        lockfilePath: node.lockfilePath,
      });
    }
  }

  const packages = [...merged.values()].sort((a, b) => {
    if (a.name !== b.name) return a.name < b.name ? -1 : 1;
    return a.version < b.version ? -1 : a.version > b.version ? 1 : 0;
  });

  return { packages, allWorkspaces };
}

/** True when more than half of the production packages have an undetermined license. */
export function mostlyUnlicensed(data: DependenciesData): boolean {
  // The "install the dependencies" hint only makes sense for lockfile data, not for an imported SBOM.
  if ((data.source.sbom?.length ?? 0) > 0 && data.source.lockfiles.length === 0) return false;
  const prod = data.packages.filter((p) => !p.dev && !isSkippedOptional(p));
  if (prod.length === 0) return false;
  return prod.filter((p) => p.license === 'NOASSERTION').length > prod.length / 2;
}

export function summarizeDependencies(
  data: DependenciesData,
  nodeModulesMissing = false,
): DependenciesSummary {
  let total = 0;
  let directProd = 0;
  let allProd = 0;
  let dev = 0;
  let noAssertion = 0;
  let skippedOptional = 0;
  const unknownSet = new Set<string>();

  for (const pkg of data.packages) {
    if (isSkippedOptional(pkg)) {
      skippedOptional++;
      continue;
    }
    total++;
    if (pkg.dev) {
      dev++;
    } else {
      allProd++;
      if (pkg.direct) directProd++;
    }
    if (pkg.license === 'NOASSERTION') {
      noAssertion++;
    } else if (!isKnownSpdxLicense(pkg.license)) {
      unknownSet.add(pkg.license);
    }
  }

  return {
    total,
    directProd,
    allProd,
    dev,
    noAssertion,
    skippedOptional,
    excludedWorkspaces: data.excludedWorkspaces ?? [],
    unknownLicenses: [...unknownSet].sort(),
    nodeModulesMissing,
  };
}

function purlOf(pkg: Pick<DependencyEntry, 'name' | 'version' | 'purl'>): string {
  return pkg.purl ?? buildPurl(pkg.name, pkg.version);
}

function buildPurl(name: string, version: string): string {
  const encodedName = name.startsWith('@')
    ? `%40${name.slice(1).split('/').map(encodeURIComponent).join('/')}`
    : encodeURIComponent(name);
  return `pkg:npm/${encodedName}@${encodeURIComponent(version)}`;
}

function sanitizeSpdxId(raw: string): string {
  return raw.replace(/[^A-Za-z0-9.-]/g, '-');
}

function formatSpdxTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  }
  return d.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

/**
 * The license as an SPDX document can carry it. Free text and `LicenseRef-*` ids are not on the SPDX list,
 * so each one is declared in `extracted` (hasExtractedLicensingInfos).
 */
function spdxLicense(
  pkg: DependencyEntry & { licenseReference?: string },
  extracted: Map<string, Record<string, unknown>>,
): string {
  const license = normalizeLicense(pkg.license);
  if (license === 'NOASSERTION' || license === 'NONE') return license;
  const declare = (id: string, name: string): void => {
    if (extracted.has(id)) return;
    const ref = pkg.licenseReference;
    extracted.set(id, {
      licenseId: id,
      name,
      extractedText: ref ? `License text not included. Checked at: ${ref}` : 'License text not included; see the package.',
      ...(ref && /^https?:\/\/\S+$/.test(ref) ? { seeAlsos: [ref] } : {}),
    });
  };
  const tokens = extractLicenseIdentifiers(license);
  const hasOperator = /\s(?:AND|OR|WITH)\s/.test(license);
  if (!hasOperator && (license === 'UNLICENSED' || !/^[A-Za-z0-9._+-]+$/.test(license) || license.startsWith('LicenseRef-'))) {
    const id = `LicenseRef-${sanitizeSpdxId(license.replace(/^LicenseRef-/, ''))}`;
    declare(id, license);
    return id;
  }
  let expression = license;
  for (const token of tokens) {
    if (!token.startsWith('LicenseRef-')) continue;
    const id = `LicenseRef-${sanitizeSpdxId(token.slice('LicenseRef-'.length))}`;
    declare(id, token);
    expression = expression.replace(token, () => id);
  }
  return expression;
}

export function generateSpdxDocument(
  data: DependenciesData,
  options: { name: string } = { name: 'software' },
): Record<string, unknown> {
  const created = formatSpdxTimestamp(data.extractedAt);
  const slug = sanitizeSpdxId(options.name.toLowerCase().replace(/\s+/g, '-')) || 'software';
  const commitShort = data.commit.slice(0, 7);
  const usedIds = new Set<string>();

  const packages: Array<Record<string, unknown>> = [];
  const relationships: Array<Record<string, unknown>> = [];
  const extracted = new Map<string, Record<string, unknown>>();

  for (const pkg of data.packages) {
    let spdxId = `SPDXRef-Package-${sanitizeSpdxId(`${pkg.name}-${pkg.version}`)}`;
    if (usedIds.has(spdxId)) {
      let n = 2;
      while (usedIds.has(`${spdxId}-${n}`)) n++;
      spdxId = `${spdxId}-${n}`;
    }
    usedIds.add(spdxId);

    packages.push({
      SPDXID: spdxId,
      name: pkg.name,
      versionInfo: pkg.version,
      downloadLocation: 'NOASSERTION',
      filesAnalyzed: false,
      licenseConcluded: 'NOASSERTION',
      licenseDeclared: spdxLicense(pkg, extracted),
      externalRefs: [
        {
          referenceCategory: 'PACKAGE-MANAGER',
          referenceType: 'purl',
          referenceLocator: purlOf(pkg),
        },
      ],
    });

    if (pkg.direct) {
      relationships.push({
        spdxElementId: 'SPDXRef-DOCUMENT',
        relationshipType: 'DESCRIBES',
        relatedSpdxElement: spdxId,
      });
    }
  }

  return {
    spdxVersion: 'SPDX-2.3',
    dataLicense: 'CC0-1.0',
    SPDXID: 'SPDXRef-DOCUMENT',
    name: options.name,
    documentNamespace: `https://handover-kit.local/spdx/${slug}-${commitShort}-${created.replace(/[:]/g, '')}`,
    creationInfo: {
      created,
      creators: [`Tool: handover-kit-${TOOL_VERSION}`],
    },
    packages,
    relationships,
    ...(extracted.size > 0 ? { hasExtractedLicensingInfos: [...extracted.values()] } : {}),
  };
}

export function generateCycloneDxDocument(
  data: DependenciesData,
  options: { name: string; version?: string } = { name: 'software' },
): Record<string, unknown> {
  const components = data.packages.map((pkg) => {
    const purl = purlOf(pkg);
    const component: Record<string, unknown> = {
      type: 'library',
      'bom-ref': purl,
      name: pkg.name,
      version: pkg.version,
      purl,
      scope: pkg.dev ? 'optional' : 'required',
    };
    if (pkg.license && pkg.license !== 'NOASSERTION') {
      const license = normalizeLicense(pkg.license);
      const ref = (pkg as { licenseReference?: string }).licenseReference;
      // A single id outside the SPDX list goes by name; expressions and SPDX ids stay as expressions.
      component.licenses =
        /\s(?:AND|OR|WITH)\s/.test(license) || KNOWN_SPDX_IDS.has(license) && license !== 'UNLICENSED'
          ? [{ expression: license }]
          : [{ license: { name: license, ...(ref && /^https?:\/\/\S+$/.test(ref) ? { url: ref } : {}) } }];
    }
    return component;
  });

  return {
    bomFormat: 'CycloneDX',
    specVersion: '1.5',
    serialNumber: `urn:uuid:${randomUUID()}`,
    version: 1,
    metadata: {
      timestamp: data.extractedAt,
      tools: [
        {
          vendor: 'handover-kit',
          name: 'handover',
          version: TOOL_VERSION,
        },
      ],
      component: {
        type: 'application',
        name: options.name,
        version: options.version ?? data.commit.slice(0, 7),
      },
    },
    components,
  };
}

export interface ExtractDependenciesOptions {
  packageDir: string;
  repoDir: string;
  locale?: Locale;
  extractedAt?: string;
  spdxPath?: string;
  cyclonedxPath?: string;
  productName?: string;
  productVersion?: string;
  excludeWorkspaces?: string[];
  /** SBOM files to import (CycloneDX / SPDX JSON); relative paths resolve against repoDir. Merged with any Node lockfile. */
  sbomFiles?: string[];
}

export interface ExtractDependenciesResult {
  outPath: string;
  data: DependenciesData;
  summary: DependenciesSummary;
  spdxOutPath?: string;
  cyclonedxOutPath?: string;
  /** SBOMs imported without a dependency graph (every package was marked as direct). */
  sbomWithoutGraph: string[];
}

export function extractDependencies(
  options: ExtractDependenciesOptions,
): ExtractDependenciesResult {
  const locale = options.locale ?? 'es';
  const resolvedRepo = path.resolve(options.repoDir);
  const resolvedPkgDir = path.resolve(options.packageDir);

  if (!fs.existsSync(resolvedRepo) || !fs.statSync(resolvedRepo).isDirectory()) {
    throw new DependenciesError(`Repository directory not found: ${resolvedRepo}`);
  }

  let git;
  try {
    git = readGitInfo(resolvedRepo, locale, resolvedPkgDir);
  } catch (err) {
    if (err instanceof GitRepoError) {
      throw new DependenciesError(err.message);
    }
    throw err;
  }

  const excludePatterns = options.excludeWorkspaces ?? [];
  const sbomPaths = (options.sbomFiles ?? []).map((f) => path.resolve(resolvedRepo, f));
  const detected = findLockfile(resolvedRepo);
  if (!detected && sbomPaths.length === 0) {
    throw new DependenciesError(
      `No supported lockfile found in ${resolvedRepo} (expected pnpm-lock.yaml, package-lock.json, or yarn.lock) and no SBOM configured (dependencies.sbom or --from <sbom.json>).`,
    );
  }

  const parsedSboms: Array<{ file: string; sbom: ParsedSbom }> = [];
  for (const abs of sbomPaths) {
    try {
      parsedSboms.push({ file: abs, sbom: parseSbomFile(abs) });
    } catch (err) {
      if (err instanceof SbomError) throw new DependenciesError(err.message);
      throw err;
    }
  }

  let entries: DependencyEntry[] = [];
  let graph: ParsedLockfileGraph | null = null;
  let nodeModulesMissing = false;
  if (detected) {
    graph =
      detected.kind === 'pnpm'
        ? parsePnpmLockfile(resolvedRepo, detected.file, excludePatterns)
        : detected.kind === 'npm'
          ? parseNpmLockfile(resolvedRepo, detected.file, excludePatterns)
          : parseYarnLockfile(resolvedRepo, detected.file, excludePatterns);

    const { packages: aggregated, allWorkspaces } = traverseGraph(graph);
    nodeModulesMissing = !hasAnyNodeModules(resolvedRepo, allWorkspaces);
    const pnpmIndex =
      detected.kind === 'pnpm' && !nodeModulesMissing
        ? buildPnpmStoreIndex(resolvedRepo)
        : new Map<string, string>();

    entries = aggregated.map((pkg) => {
      const workspaces = [...pkg.workspaces].sort();
      const declaredKeys = Object.keys(pkg.declaredAs).sort();
      const declaredAs =
        declaredKeys.length > 0
          ? Object.fromEntries(declaredKeys.map((k) => [k, pkg.declaredAs[k]]))
          : undefined;
      // With an SBOM alongside, mark the Node packages explicitly so the ecosystems stay distinguishable.
      const eco = parsedSboms.length > 0 ? { ecosystem: 'npm' } : {};
      if (nodeModulesMissing) {
        return {
          name: pkg.name,
          version: pkg.version,
          direct: pkg.direct,
          dev: pkg.dev,
          workspaces,
          ...eco,
          ...(declaredAs ? { declaredAs } : {}),
          ...(pkg.optional ? { optional: true } : {}),
          license: 'NOASSERTION',
          licenseSource: 'none' as const,
        };
      }
      const pkgDir = findInstalledPackageDir(
        resolvedRepo,
        pkg.name,
        pkg.version,
        workspaces,
        pnpmIndex,
        pkg.lockfilePath,
      );
      const installed = pkgDir !== null;
      const { license, licenseSource } = readPackageLicense(pkgDir);
      return {
        name: pkg.name,
        version: pkg.version,
        direct: pkg.direct,
        dev: pkg.dev,
        workspaces,
        ...eco,
        ...(declaredAs ? { declaredAs } : {}),
        ...(pkg.optional ? { optional: true } : {}),
        ...(pkg.optional && !installed ? { installed: false } : {}),
        license,
        licenseSource,
      };
    });
  }

  // Merge the SBOM packages; the lockfile entry wins on a duplicate unless it has no license.
  const sbomSources: NonNullable<DependenciesData['source']['sbom']> = [];
  const sbomWithoutGraph: string[] = [];
  if (parsedSboms.length > 0) {
    const index = new Map<string, DependencyEntry>();
    const keyOf = (e: DependencyEntry): string => `${e.ecosystem ?? 'npm'}|${e.name}|${e.version}`;
    for (const e of entries) index.set(keyOf(e), e);
    for (const { file, sbom } of parsedSboms) {
      const rel = path.relative(resolvedRepo, file).replace(/\\/g, '/');
      const shown = rel && !rel.startsWith('..') && !path.isAbsolute(rel) ? rel : path.basename(file);
      sbomSources.push({
        file: shown,
        format: sbom.format,
        specVersion: sbom.specVersion,
        ...(sbom.tool ? { tool: sbom.tool } : {}),
      });
      if (!sbom.hasGraph) sbomWithoutGraph.push(shown);
      for (const e of sbom.packages) {
        const k = keyOf(e);
        const prev = index.get(k);
        if (!prev) {
          index.set(k, e);
          entries.push(e);
        } else if (prev.license === 'NOASSERTION' && e.license !== 'NOASSERTION') {
          prev.license = e.license;
          prev.licenseSource = e.licenseSource;
        }
      }
    }
    entries.sort((a, b) => {
      const ea = a.ecosystem ?? 'npm';
      const eb = b.ecosystem ?? 'npm';
      if (ea !== eb) return ea < eb ? -1 : 1;
      if (a.name !== b.name) return a.name < b.name ? -1 : 1;
      return a.version < b.version ? -1 : a.version > b.version ? 1 : 0;
    });
  }

  const data: DependenciesData = {
    extractor: 'dependencies',
    source: {
      lockfiles: graph ? [graph.lockfile] : [],
      ...(sbomSources.length > 0 ? { sbom: sbomSources } : {}),
    },
    ...(graph && graph.excludedWorkspaces.length > 0 ? { excludedWorkspaces: graph.excludedWorkspaces } : {}),
    commit: git.commit,
    dirty: git.dirty,
    ...(git.dirtyFiles && git.dirtyFiles.length > 0 ? { dirtyFiles: git.dirtyFiles } : {}),
    extractedAt: options.extractedAt ?? new Date().toISOString(),
    packages: entries,
  };

  const outPath = path.join(resolvedPkgDir, DATA_DIRNAME, DEPENDENCIES_FILENAME);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');

  const productName = options.productName || path.basename(resolvedRepo);
  // The SBOM files are delivered, so they carry the licenses recorded by hand; dependencies.json stays as extracted.
  const delivered = withManualLicenses(resolvedPkgDir, data, locale);
  let spdxOutPath: string | undefined;
  if (options.spdxPath) {
    spdxOutPath = path.resolve(options.spdxPath);
    fs.mkdirSync(path.dirname(spdxOutPath), { recursive: true });
    const spdx = generateSpdxDocument(delivered, { name: productName });
    fs.writeFileSync(spdxOutPath, `${JSON.stringify(spdx, null, 2)}\n`, 'utf8');
  }

  let cyclonedxOutPath: string | undefined;
  if (options.cyclonedxPath) {
    cyclonedxOutPath = path.resolve(options.cyclonedxPath);
    fs.mkdirSync(path.dirname(cyclonedxOutPath), { recursive: true });
    const cdx = generateCycloneDxDocument(delivered, {
      name: productName,
      version: options.productVersion,
    });
    fs.writeFileSync(cyclonedxOutPath, `${JSON.stringify(cdx, null, 2)}\n`, 'utf8');
  }

  const summary = summarizeDependencies(data, nodeModulesMissing);
  return { outPath, data, summary, spdxOutPath, cyclonedxOutPath, sbomWithoutGraph };
}

/** The data with the licenses of notes/dependencies.yaml applied; unreadable notes are reported by `check`. */
function withManualLicenses(packageDir: string, data: DependenciesData, locale: Locale): DependenciesData {
  try {
    return { ...data, packages: applyLicenseOverrides(data.packages, loadDependenciesNotes(packageDir, locale).licenses) };
  } catch {
    return data;
  }
}

/**
 * Rewrites the SBOM files already in data/ when the licenses recorded by hand changed after the extraction.
 * Returns the files rewritten.
 */
export function refreshSbomExports(
  packageDir: string,
  product: { name: string; version: string },
  locale: Locale = 'es',
): string[] {
  const data = loadDependenciesData(packageDir, locale);
  if (!data) return [];
  const delivered = withManualLicenses(packageDir, data, locale);
  const comparable = (doc: unknown): string => JSON.stringify({ ...(doc as object), serialNumber: undefined });
  const written: string[] = [];
  const targets: Array<[string, () => Record<string, unknown>]> = [
    ['sbom.spdx.json', () => generateSpdxDocument(delivered, { name: product.name })],
    ['sbom.cdx.json', () => generateCycloneDxDocument(delivered, product)],
  ];
  for (const [file, generate] of targets) {
    const target = path.join(path.resolve(packageDir), DATA_DIRNAME, file);
    if (!fs.existsSync(target)) continue;
    const next = generate();
    let current: unknown = null;
    try {
      current = JSON.parse(fs.readFileSync(target, 'utf8'));
    } catch {
      // unreadable: rewrite it
    }
    if (current && comparable(current) === comparable(next)) continue;
    fs.writeFileSync(target, `${JSON.stringify(next, null, 2)}\n`, 'utf8');
    written.push(target);
  }
  return written;
}

export function loadDependenciesData(
  packageDir: string,
  locale: Locale = 'es',
): DependenciesData | null {
  const filePath = path.join(path.resolve(packageDir), DATA_DIRNAME, DEPENDENCIES_FILENAME);
  if (!fs.existsSync(filePath)) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new DependenciesError(getStrings(locale).dependencies.invalidDataFile(filePath, msg));
  }
  const parsed = dependenciesDataSchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((i) => `${i.path.join('.') || '<root>'}: ${i.message}`)
      .join('; ');
    throw new DependenciesError(getStrings(locale).dependencies.invalidDataFile(filePath, details));
  }
  return parsed.data;
}

export function loadDependenciesNotes(
  packageDir: string,
  locale: Locale = 'es',
): DependenciesNotes {
  const filePath = path.join(path.resolve(packageDir), NOTES_DIRNAME, DEPENDENCIES_NOTES_FILENAME);
  if (!fs.existsSync(filePath)) {
    return { purposes: {}, exceptions: {}, licenses: {} };
  }
  let raw: unknown;
  try {
    const content = fs.readFileSync(filePath, 'utf8');
    if (!content.trim()) return { purposes: {}, exceptions: {}, licenses: {} };
    raw = YAML.parse(content);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new DependenciesError(getStrings(locale).dependencies.invalidNotesFile(filePath, msg));
  }
  if (raw === null || raw === undefined) {
    return { purposes: {}, exceptions: {}, licenses: {} };
  }
  const parsed = dependenciesNotesSchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((i) => `${i.path.join('.') || '<root>'}: ${i.message}`)
      .join('; ');
    throw new DependenciesError(getStrings(locale).dependencies.invalidNotesFile(filePath, details));
  }
  return parsed.data;
}

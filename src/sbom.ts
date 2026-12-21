import fs from 'node:fs';
import path from 'node:path';
import type { DependencyEntry } from './dependencies.js';
import { normalizeLicense } from './dependencies.js';

export type SbomFormat = 'cyclonedx' | 'spdx';

export interface ParsedSbom {
  format: SbomFormat;
  /** Spec version as written in the file (e.g. "1.6" or "SPDX-2.3"). */
  specVersion: string;
  /** Generator recorded in the SBOM (e.g. "cyclonedx-gradle-plugin 3.6.1"), when present. */
  tool?: string;
  packages: DependencyEntry[];
  /** True when the SBOM carries a dependency graph, so direct/transitive is reliable. */
  hasGraph: boolean;
}

export class SbomError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SbomError';
  }
}

type Json = Record<string, unknown>;

function isObj(v: unknown): v is Json {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function arr(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}

function s(v: unknown): string | undefined {
  return typeof v === 'string' && v.trim() ? v.trim() : undefined;
}

interface PurlParts {
  type: string;
  namespace?: string;
  name: string;
  version?: string;
}

/** Minimal package-url parser (pkg:type/namespace/name@version?qualifiers#subpath). */
export function parsePurl(purl: string): PurlParts | null {
  const m = /^pkg:([A-Za-z0-9.+-]+)\/([^?#]+)/.exec(purl.trim());
  if (!m) return null;
  const type = m[1].toLowerCase();
  let rest = m[2];
  let version: string | undefined;
  const at = rest.lastIndexOf('@');
  if (at > 0) {
    version = safeDecode(rest.slice(at + 1));
    rest = rest.slice(0, at);
  }
  const segments = rest.split('/').map(safeDecode).filter((x) => x.length > 0);
  if (segments.length === 0) return null;
  const name = segments[segments.length - 1];
  const namespace = segments.length > 1 ? segments.slice(0, -1).join('/') : undefined;
  return { type, namespace, name, version };
}

function safeDecode(v: string): string {
  try {
    return decodeURIComponent(v);
  } catch {
    return v;
  }
}

/** Display name for a package: Maven is group:artifact, the rest keep their natural path (npm @scope/name, Go module path). */
function displayName(parts: PurlParts | null, group?: string, name?: string): string | undefined {
  if (parts) {
    if (!parts.namespace) return parts.name;
    return parts.type === 'maven' ? `${parts.namespace}:${parts.name}` : `${parts.namespace}/${parts.name}`;
  }
  if (!name) return undefined;
  if (!group) return name;
  return group.startsWith('@') ? `${group}/${name}` : `${group}:${name}`;
}

const NO_LICENSE = new Set(['', 'NOASSERTION', 'NONE', 'UNKNOWN']);

function cleanLicense(raw: string | undefined): string {
  if (!raw || NO_LICENSE.has(raw.trim().toUpperCase())) return 'NOASSERTION';
  return normalizeLicense(raw);
}

/** CycloneDX licenses[]: one expression wins; several entries are joined with AND (the conservative reading). */
function cdxLicense(licenses: unknown): string {
  const parts: string[] = [];
  for (const item of arr(licenses)) {
    if (!isObj(item)) continue;
    const expr = s(item.expression);
    if (expr) {
      parts.push(arr(licenses).length > 1 ? `(${expr})` : expr);
      continue;
    }
    const lic = item.license;
    if (!isObj(lic)) continue;
    const v = s(lic.id) ?? s(lic.name);
    if (v && !NO_LICENSE.has(v.toUpperCase())) parts.push(normalizeLicense(v));
  }
  const unique = [...new Set(parts)];
  if (unique.length === 0) return 'NOASSERTION';
  return unique.length === 1 ? unique[0].replace(/^\((.*)\)$/, '$1') : unique.join(' AND ');
}

function toolFromCdx(metadata: unknown): string | undefined {
  if (!isObj(metadata)) return undefined;
  const tools = metadata.tools;
  const list: unknown[] = Array.isArray(tools)
    ? tools
    : isObj(tools)
      ? [...arr(tools.components), ...arr(tools.services)]
      : [];
  const names = list
    .filter(isObj)
    .map((t) => [s(t.name), s(t.version)].filter(Boolean).join(' '))
    .filter((t) => t.length > 0);
  return names.length > 0 ? names.join(', ') : undefined;
}

function entry(
  name: string,
  version: string,
  ecosystem: string | undefined,
  purl: string | undefined,
  license: string,
  direct: boolean,
  dev: boolean,
): DependencyEntry {
  return {
    name,
    version,
    direct,
    dev,
    workspaces: [],
    ...(ecosystem ? { ecosystem } : {}),
    ...(purl ? { purl } : {}),
    license,
    licenseSource: license === 'NOASSERTION' ? 'none' : 'sbom',
  };
}

function parseCycloneDx(doc: Json): ParsedSbom {
  const specVersion = s(doc.specVersion) ?? 'unknown';
  const metadata = isObj(doc.metadata) ? doc.metadata : undefined;
  const root = metadata && isObj(metadata.component) ? metadata.component : undefined;
  const rootRef = root ? s(root['bom-ref']) : undefined;

  interface Comp {
    ref?: string;
    obj: Json;
  }
  const comps: Comp[] = [];
  const walk = (list: unknown): void => {
    for (const c of arr(list)) {
      if (!isObj(c)) continue;
      comps.push({ ref: s(c['bom-ref']), obj: c });
      walk(c.components);
    }
  };
  walk(doc.components);

  // Dependency graph.
  const graph = new Map<string, string[]>();
  for (const d of arr(doc.dependencies)) {
    if (!isObj(d)) continue;
    const ref = s(d.ref);
    if (!ref) continue;
    graph.set(ref, arr(d.dependsOn).filter((x): x is string => typeof x === 'string'));
  }
  // Gradle lists its own sub-projects as components (purl qualifier project_path); they are not third-party packages.
  const isProjectModule = (c: Json): boolean => /[?&]project_path=/.test(s(c.purl) ?? '');
  const componentRefs = new Set(
    comps.filter((c) => !isProjectModule(c.obj)).map((c) => c.ref).filter((r): r is string => !!r),
  );

  // Direct = reachable from the root without crossing a real component. Refs that are neither components nor the
  // root (e.g. Gradle sub-project modules) are traversed through.
  const directRefs = new Set<string>();
  const hasGraph = graph.size > 0 && !!rootRef && graph.has(rootRef);
  if (hasGraph && rootRef) {
    const seen = new Set<string>([rootRef]);
    const queue = [rootRef];
    while (queue.length > 0) {
      const cur = queue.shift()!;
      for (const next of graph.get(cur) ?? []) {
        if (seen.has(next)) continue;
        seen.add(next);
        if (componentRefs.has(next)) directRefs.add(next);
        else queue.push(next);
      }
    }
  }

  const merged = new Map<string, DependencyEntry>();
  for (const { ref, obj } of comps) {
    const type = s(obj.type);
    if (type === 'file' || type === 'operating-system' || type === 'data') continue;
    if (isProjectModule(obj)) continue;
    const purlStr = s(obj.purl);
    const parts = purlStr ? parsePurl(purlStr) : null;
    const name = displayName(parts, s(obj.group), s(obj.name));
    if (!name) continue;
    const version = s(obj.version) ?? parts?.version ?? 'unknown';
    const scope = s(obj.scope);
    if (scope === 'excluded') continue;
    const testProp = arr(obj.properties).some(
      (p) => isObj(p) && p.name === 'cdx:maven:package:test' && String(p.value).toLowerCase() === 'true',
    );
    const dev = scope === 'optional' || testProp;
    const direct = hasGraph ? !!ref && directRefs.has(ref) : true;
    const e = entry(name, version, parts?.type, purlStr, cdxLicense(obj.licenses), direct, dev);
    const key = `${e.ecosystem ?? ''}|${name}|${version}`;
    const prev = merged.get(key);
    if (!prev) {
      merged.set(key, e);
    } else {
      prev.direct = prev.direct || e.direct;
      prev.dev = prev.dev && e.dev;
      if (prev.license === 'NOASSERTION' && e.license !== 'NOASSERTION') {
        prev.license = e.license;
        prev.licenseSource = e.licenseSource;
      }
    }
  }

  return {
    format: 'cyclonedx',
    specVersion,
    tool: toolFromCdx(metadata),
    packages: sortEntries([...merged.values()]),
    hasGraph,
  };
}

const SPDX_DEV_RELS = new Set(['DEV_DEPENDENCY_OF', 'TEST_DEPENDENCY_OF', 'BUILD_DEPENDENCY_OF']);

function parseSpdx(doc: Json): ParsedSbom {
  const specVersion = s(doc.spdxVersion) ?? 'unknown';
  const creators = isObj(doc.creationInfo) ? arr(doc.creationInfo.creators) : [];
  const tool = creators
    .filter((c): c is string => typeof c === 'string' && c.startsWith('Tool:'))
    .map((c) => c.slice('Tool:'.length).trim())
    .join(', ');

  const pkgs = arr(doc.packages).filter(isObj);
  const byId = new Map<string, Json>();
  for (const p of pkgs) {
    const id = s(p.SPDXID);
    if (id) byId.set(id, p);
  }

  // Normalized edges: from depends on to.
  const outgoing = new Map<string, Set<string>>();
  const described = new Set<string>(arr(doc.documentDescribes).filter((x): x is string => typeof x === 'string'));
  const devOnlySources = new Set<string>();
  const runtimeSources = new Set<string>();
  const addEdge = (from: string, to: string): void => {
    let set = outgoing.get(from);
    if (!set) outgoing.set(from, (set = new Set()));
    set.add(to);
  };
  let relCount = 0;
  for (const r of arr(doc.relationships)) {
    if (!isObj(r)) continue;
    const type = s(r.relationshipType);
    const a = s(r.spdxElementId);
    const b = s(r.relatedSpdxElement);
    if (!type || !a || !b) continue;
    relCount++;
    if (type === 'DESCRIBES' && a === 'SPDXRef-DOCUMENT') described.add(b);
    else if (type === 'DESCRIBED_BY' && b === 'SPDXRef-DOCUMENT') described.add(a);
    else if (type === 'DEPENDS_ON') {
      addEdge(a, b);
      runtimeSources.add(b);
    } else if (type === 'DEPENDENCY_OF') {
      addEdge(b, a);
      runtimeSources.add(a);
    } else if (SPDX_DEV_RELS.has(type)) {
      addEdge(b, a);
      devOnlySources.add(a);
    }
  }

  // A described package that itself depends on others is the root project; otherwise the described
  // packages are the direct dependencies (the shape handover's own SPDX export uses).
  const roots = [...described].filter((id) => (outgoing.get(id)?.size ?? 0) > 0);
  const hasGraph = relCount > 0 && (roots.length > 0 || described.size > 0);
  const directIds = new Set<string>();
  if (roots.length > 0) {
    for (const r of roots) for (const t of outgoing.get(r) ?? []) directIds.add(t);
  } else {
    for (const d of described) directIds.add(d);
  }

  const merged = new Map<string, DependencyEntry>();
  for (const p of pkgs) {
    const id = s(p.SPDXID);
    if (id && roots.includes(id)) continue;
    const refs = arr(p.externalRefs).filter(isObj);
    const purlRef = refs.find((r) => s(r.referenceType) === 'purl');
    const purlStr = purlRef ? s(purlRef.referenceLocator) : undefined;
    const parts = purlStr ? parsePurl(purlStr) : null;
    const name = displayName(parts, undefined, s(p.name));
    if (!name) continue;
    const version = s(p.versionInfo) ?? parts?.version ?? 'unknown';
    const concluded = s(p.licenseConcluded);
    const license = cleanLicense(concluded && !NO_LICENSE.has(concluded.toUpperCase()) ? concluded : s(p.licenseDeclared));
    const dev = !!id && devOnlySources.has(id) && !runtimeSources.has(id);
    const direct = hasGraph ? !!id && directIds.has(id) : true;
    const e = entry(name, version, parts?.type, purlStr, license, direct, dev);
    const key = `${e.ecosystem ?? ''}|${name}|${version}`;
    if (!merged.has(key)) merged.set(key, e);
  }

  return {
    format: 'spdx',
    specVersion,
    ...(tool ? { tool } : {}),
    packages: sortEntries([...merged.values()]),
    hasGraph,
  };
}

function sortEntries(list: DependencyEntry[]): DependencyEntry[] {
  return list.sort((a, b) => {
    if ((a.ecosystem ?? '') !== (b.ecosystem ?? '')) return (a.ecosystem ?? '') < (b.ecosystem ?? '') ? -1 : 1;
    if (a.name !== b.name) return a.name < b.name ? -1 : 1;
    return a.version < b.version ? -1 : a.version > b.version ? 1 : 0;
  });
}

/** Parses an SBOM (CycloneDX 1.4-1.6 JSON or SPDX 2.x JSON) into the dependency data model. */
export function parseSbomFile(file: string): ParsedSbom {
  let text: string;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    throw new SbomError(`SBOM not found or unreadable: ${file}`);
  }
  let doc: unknown;
  try {
    doc = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch (err) {
    throw new SbomError(
      `SBOM is not valid JSON (${path.basename(file)}): ${err instanceof Error ? err.message : String(err)}. Only JSON is supported (CycloneDX or SPDX).`,
    );
  }
  if (!isObj(doc)) throw new SbomError(`SBOM has an unexpected shape: ${path.basename(file)}`);
  if (doc.bomFormat === 'CycloneDX') return parseCycloneDx(doc);
  if (typeof doc.spdxVersion === 'string') return parseSpdx(doc);
  throw new SbomError(
    `Unrecognized SBOM format in ${path.basename(file)}: expected CycloneDX JSON (bomFormat) or SPDX JSON (spdxVersion).`,
  );
}

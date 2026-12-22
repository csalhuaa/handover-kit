/**
 * Groups the packages whose license could not be read by vendor, so one decision
 * (`licenses: "com.acme.*"` in notes/dependencies.yaml) covers all of them.
 * Pure: no Node imports.
 */

export interface VendorRef {
  /** Maven group prefix (`com.acme`), npm scope (`@acme`) or the package name. */
  vendor: string;
  /** Key for `licenses` that covers the vendor's packages shaped like this one. */
  pattern: string;
}

export interface LicenseGroup extends VendorRef {
  /** Every key needed to cover the group (two when a Maven group mixes `com.acme:x` and `com.acme.y:z`). */
  patterns: string[];
  /** Packages in the group (`name@version`). */
  count: number;
  /** How many of them the product declares itself. */
  direct: number;
  packages: string[];
}

export interface VendorPackage {
  name: string;
  version: string;
  ecosystem?: string | null;
  direct: boolean;
  dev: boolean;
  license: string | null;
  optional?: boolean;
  installed?: boolean;
}

/** Code hosting domains, where the second segment of a Maven group is not the author. */
const HOSTED_GROUP = /^(?:io|com)\.(?:github|gitlab)(?:\.|$)/;

export function vendorOf(pkg: { name: string; ecosystem?: string | null }): VendorRef {
  const colon = pkg.name.indexOf(':');
  if (pkg.ecosystem === 'maven' && colon > 0) {
    const group = pkg.name.slice(0, colon);
    const segments = group.split('.');
    const size = HOSTED_GROUP.test(group) ? 3 : 2;
    const vendor = segments.slice(0, size).join('.');
    // `com.acme.*` needs the dot, so it never reaches `com.acmeother`.
    return { vendor, pattern: segments.length > size ? `${vendor}.*` : `${vendor}:*` };
  }
  const slash = pkg.name.indexOf('/');
  if (pkg.name.startsWith('@') && slash > 1) {
    const scope = pkg.name.slice(0, slash);
    return { vendor: scope, pattern: `${scope}/*` };
  }
  return { vendor: pkg.name, pattern: pkg.name };
}

/** `*` matches any run of characters; everything else is literal. */
export function matchesPackagePattern(pattern: string, name: string): boolean {
  const source = pattern
    .split('*')
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*');
  return new RegExp(`^${source}$`).test(name);
}

/** Production packages (skipped optional ones aside) whose license is NOASSERTION, by vendor, largest first. */
export function groupUnresolvedLicenses(packages: readonly VendorPackage[]): LicenseGroup[] {
  const groups = new Map<string, LicenseGroup>();
  for (const p of packages) {
    if (p.dev || (p.optional === true && p.installed === false) || p.license !== 'NOASSERTION') continue;
    const { vendor, pattern } = vendorOf(p);
    let group = groups.get(vendor);
    if (!group) {
      group = { vendor, pattern, patterns: [], count: 0, direct: 0, packages: [] };
      groups.set(vendor, group);
    }
    if (!group.patterns.includes(pattern)) group.patterns.push(pattern);
    // The subgroup form is the one worth showing when both are present.
    if (pattern.endsWith('.*')) group.pattern = pattern;
    group.count++;
    if (p.direct) group.direct++;
    group.packages.push(`${p.name}@${p.version}`);
  }
  return [...groups.values()].sort((a, b) => b.count - a.count || a.vendor.localeCompare(b.vendor));
}

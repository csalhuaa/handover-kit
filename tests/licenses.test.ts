import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import YAML from 'yaml';
import {
  applyLicenseOverrides,
  extractDependencies,
  generateCycloneDxDocument,
  generateSpdxDocument,
  refreshSbomExports,
  type DependenciesData,
  type DependencyEntry,
} from '../src/dependencies.js';
import { getStrings } from '../src/i18n.js';
import { loadPackage } from '../src/manifest.js';
import { getDataResponse, patchNotesResponse } from '../src/ui/api/data.js';
import type { DataPage, DependencyRow } from '../src/ui/contract.js';
import { groupUnresolvedLicenses, matchesPackagePattern, vendorOf } from '../src/vendors.js';

const dirs: string[] = [];
afterEach(() => {
  while (dirs.length) fs.rmSync(dirs.pop()!, { recursive: true, force: true });
});

const entry = (name: string, extra: Partial<DependencyEntry> = {}): DependencyEntry => ({
  name,
  version: '1.0.0',
  direct: false,
  dev: false,
  workspaces: ['.'],
  ecosystem: 'maven',
  license: 'NOASSERTION',
  licenseSource: 'none',
  ...extra,
});

const PACKAGES = [
  entry('com.acme.maps:android', { direct: true }),
  entry('com.acme.maps:base'),
  entry('com.acme.ui:icons'),
  entry('com.acmeother:thing'),
  entry('@acme/ui', { ecosystem: 'npm' }),
  entry('com.acme.read:licensed', { license: 'MIT', licenseSource: 'sbom' }),
  entry('com.acme.test:junit', { dev: true }),
];

const data = (packages: DependencyEntry[]): DependenciesData => ({
  extractor: 'dependencies',
  source: { lockfiles: [] },
  commit: 'abcdef1234567890',
  dirty: false,
  extractedAt: '2026-12-22T00:00:00.000Z',
  packages,
});

describe('license patterns', () => {
  const rule = (license: string) => ({ license, source: 'https://acme.example/terms' });

  it('name@version wins over name, name over the longest pattern, and a pattern never replaces a read license', () => {
    const got = applyLicenseOverrides(PACKAGES, {
      'com.acme*': rule('Short'),
      'com.acme.*': rule('Apache-2.0'),
      'com.acme.maps:base': rule('BSD-3-Clause'),
      'com.acme.ui:icons': rule('ISC'),
      'com.acme.ui:icons@1.0.0': rule('MIT'),
    });
    expect(got.map((p) => p.license)).toEqual([
      'Apache-2.0',
      'BSD-3-Clause',
      'MIT',
      'Short',
      'NOASSERTION',
      'MIT',
      'Apache-2.0',
    ]);
    expect(got[0]).toMatchObject({ licenseSource: 'manual', licenseReference: 'https://acme.example/terms' });
    expect(got[5].licenseSource).toBe('sbom');
    // An exact key still replaces a read license, as before.
    expect(applyLicenseOverrides(PACKAGES, { 'com.acme.read:licensed': rule('ISC') })[5].license).toBe('ISC');
  });

  it('only * is special in a pattern', () => {
    expect(matchesPackagePattern('com.acme.*', 'comXacme.maps:base')).toBe(false);
    expect(matchesPackagePattern('@acme/*', '@acme/ui')).toBe(true);
    expect(matchesPackagePattern('a+b*', 'a+b:c')).toBe(true);
  });

  it('groups by vendor without crossing vendor boundaries', () => {
    expect(vendorOf({ name: 'junit:junit', ecosystem: 'maven' })).toEqual({ vendor: 'junit', pattern: 'junit:*' });
    expect(vendorOf({ name: 'com.acme:core', ecosystem: 'maven' })).toEqual({ vendor: 'com.acme', pattern: 'com.acme:*' });
    expect(vendorOf({ name: 'io.github.ana.lib:core', ecosystem: 'maven' }).pattern).toBe('io.github.ana.*');
    expect(vendorOf({ name: 'left-pad', ecosystem: 'npm' })).toEqual({ vendor: 'left-pad', pattern: 'left-pad' });

    const groups = groupUnresolvedLicenses([...PACKAGES, entry('com.acme:core'), entry('com.acme.opt:x', { optional: true, installed: false })]);
    expect(groups.map((g) => [g.vendor, g.pattern, g.count, g.direct])).toEqual([
      ['com.acme', 'com.acme.*', 4, 1],
      ['@acme', '@acme/*', 1, 0],
      ['com.acmeother', 'com.acmeother:*', 1, 0],
    ]);
    expect(groups[0].patterns.sort()).toEqual(['com.acme.*', 'com.acme:*']);
    for (const p of groups[0].packages) {
      expect(groups[0].patterns.some((pattern) => matchesPackagePattern(pattern, p))).toBe(true);
    }
    expect(groups[0].patterns.some((pattern) => matchesPackagePattern(pattern, 'com.acmeother:thing'))).toBe(false);
  });

  it('summarises the warning by vendor', () => {
    const message = getStrings('es').check.depsNoAssertion('.', 27, [{ vendor: 'com.acme', pattern: 'com.acme.*', count: 27 }], true);
    expect(message).toMatch(/^27 dependencias de com\.acme: no se pudo leer su licencia\. /);
    expect(message).toContain('"com.acme.*"');
    expect(message).toContain('fuente oficial');
  });
});

describe('SBOM exports with licenses recorded by hand', () => {
  const manual = applyLicenseOverrides(
    [entry('com.acme.maps:android'), entry('com.acme.ui:icons'), entry('com.acme.x:y'), entry('com.acme.z:w')],
    {
      'com.acme.maps:android': { license: 'LicenseRef-Acme-Terms', source: 'https://acme.example/terms' },
      'com.acme.ui:icons': { license: 'Acme Commercial License', source: 'contrato' },
      'com.acme.x:y': { license: 'Apache 2.0', source: 'LICENSE' },
      'com.acme.z:w': { license: 'MIT OR LicenseRef-Acme-Terms', source: 'LICENSE' },
    },
  );

  it('SPDX declares every LicenseRef it uses', () => {
    const spdx = generateSpdxDocument(data(manual), { name: 'demo' }) as {
      packages: Array<{ licenseDeclared: string }>;
      hasExtractedLicensingInfos: Array<{ licenseId: string; extractedText: string; seeAlsos?: string[] }>;
    };
    expect(spdx.packages.map((p) => p.licenseDeclared)).toEqual([
      'LicenseRef-Acme-Terms',
      'LicenseRef-Acme-Commercial-License',
      'Apache-2.0',
      'MIT OR LicenseRef-Acme-Terms',
    ]);
    expect(spdx.hasExtractedLicensingInfos.map((l) => l.licenseId)).toEqual(['LicenseRef-Acme-Terms', 'LicenseRef-Acme-Commercial-License']);
    expect(spdx.hasExtractedLicensingInfos[0].seeAlsos).toEqual(['https://acme.example/terms']);
    expect(spdx.hasExtractedLicensingInfos[1].extractedText).toContain('contrato');
  });

  it('CycloneDX names the ids outside the SPDX list', () => {
    const cdx = generateCycloneDxDocument(data(manual), { name: 'demo' }) as { components: Array<{ licenses: unknown }> };
    expect(cdx.components.map((c) => c.licenses)).toEqual([
      [{ license: { name: 'LicenseRef-Acme-Terms', url: 'https://acme.example/terms' } }],
      [{ license: { name: 'Acme Commercial License' } }],
      [{ expression: 'Apache-2.0' }],
      [{ expression: 'MIT OR LicenseRef-Acme-Terms' }],
    ]);
  });
});

/** A repository with a CycloneDX SBOM of Maven packages without license, and its package. */
function mavenRepo(): { repoDir: string; pkgDir: string } {
  const repoDir = fs.mkdtempSync(path.join(os.tmpdir(), 'handover-lic-'));
  dirs.push(repoDir);
  const pkgDir = path.join(repoDir, 'docs', 'handover');
  fs.mkdirSync(pkgDir, { recursive: true });
  const component = (group: string, name: string) => ({
    type: 'library',
    group,
    name,
    version: '1.0.0',
    purl: `pkg:maven/${group}/${name}@1.0.0`,
  });
  fs.writeFileSync(
    path.join(repoDir, 'bom.json'),
    JSON.stringify({
      bomFormat: 'CycloneDX',
      specVersion: '1.5',
      components: [component('com.acme.maps', 'android'), component('com.acme.maps', 'base')],
    }),
  );
  fs.writeFileSync(
    path.join(pkgDir, 'handover.yaml'),
    'delivery:\n  codePrefix: DEMO\n  product: { name: Demo, version: "1.0" }\n  client: { organization: Cliente }\n  provider: { name: Proveedor }\n  dates: { delivery: "2026-12-22" }\n  source: { repo: "../..", commit: HEAD }\ndependencies: { sbom: bom.json }\ndocuments:\n  - { type: notas-version, version: "1.0", status: draft }\n',
  );
  const git = (...args: string[]) => execFileSync('git', args, { cwd: repoDir, stdio: 'ignore' });
  git('init');
  git('config', 'user.email', 'a@example.invalid');
  git('config', 'user.name', 'a');
  git('add', '-A');
  git('commit', '-m', 'x');
  extractDependencies({
    packageDir: pkgDir,
    repoDir,
    sbomFiles: ['bom.json'],
    productName: 'Demo',
    productVersion: '1.0',
    spdxPath: path.join(pkgDir, 'data', 'sbom.spdx.json'),
    cyclonedxPath: path.join(pkgDir, 'data', 'sbom.cdx.json'),
  });
  return { repoDir, pkgDir };
}

describe('license decisions through the UI API', () => {
  const notesFile = (pkgDir: string) => path.join(pkgDir, 'notes', 'dependencies.yaml');
  const patch = (pkgDir: string, payload: unknown, ifMatchHeader: string | undefined) =>
    patchNotesResponse({ pkg: loadPackage(pkgDir), kindRaw: 'dependencies', payload, ifMatchHeader });
  const page = (pkgDir: string, query: string) =>
    getDataResponse(loadPackage(pkgDir), 'dependencies', new URLSearchParams(query)).body as DataPage<DependencyRow>;

  it('records one license per vendor, keeps the YAML, and writes it into the SBOM files', () => {
    const { pkgDir } = mavenRepo();
    expect(page(pkgDir, 'attention=1').licenseGroups).toMatchObject([{ vendor: 'com.acme', pattern: 'com.acme.*', count: 2 }]);
    fs.mkdirSync(path.dirname(notesFile(pkgDir)), { recursive: true });
    fs.writeFileSync(notesFile(pkgDir), '# mis notas\npurposes: {}\n');
    const etag = page(pkgDir, '').notesEtag!;

    const body = { key: 'com.acme.*', license: ' apache 2.0 ', source: ' https://acme.example/LICENSE ' };
    const res = patch(pkgDir, body, `"${etag}"`);
    expect(res.status).toBe(200);
    const yaml = fs.readFileSync(notesFile(pkgDir), 'utf8');
    expect(yaml).toContain('# mis notas');
    expect(YAML.parse(yaml).licenses).toEqual({ 'com.acme.*': { license: 'Apache-2.0', source: 'https://acme.example/LICENSE' } });
    expect(page(pkgDir, 'attention=1').licenseGroups).toEqual([]);
    for (const file of ['sbom.spdx.json', 'sbom.cdx.json']) {
      expect(fs.readFileSync(path.join(pkgDir, 'data', file), 'utf8')).toContain('Apache-2.0');
    }
    // Stored data keeps what was extracted.
    expect(fs.readFileSync(path.join(pkgDir, 'data', 'dependencies.json'), 'utf8')).not.toContain('Apache-2.0');
    // Nothing changed since: the SBOM files are not rewritten.
    expect(refreshSbomExports(pkgDir, { name: 'Demo', version: '1.0' })).toEqual([]);

    // The old etag is now a conflict and nothing is written.
    expect(patch(pkgDir, { ...body, license: 'MIT' }, `"${etag}"`).status).toBe(409);
    expect(fs.readFileSync(notesFile(pkgDir), 'utf8')).toBe(yaml);
  });

  it('rejects keys that match no package and incomplete bodies', () => {
    const { pkgDir } = mavenRepo();
    for (const key of ['*', 'com.*', 'com.other.*', 'com.acme:*', 'com.acme.maps:nope']) {
      expect(patch(pkgDir, { key, license: 'MIT', source: 'x' }, '*').status, key).toBe(400);
    }
    expect(patch(pkgDir, { key: 'com.acme.*', license: 'MIT', source: '  ' }, '*').status).toBe(400);
    expect(patch(pkgDir, { key: 'com.acme.*', license: 'MIT' }, '*').status).toBe(400);
    expect(fs.existsSync(notesFile(pkgDir))).toBe(false);
    expect(patch(pkgDir, { key: 'com.acme.maps:base@1.0.0', license: 'MIT', source: 'x' }, '*').status).toBe(200);
  });
});

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import { afterEach, describe, expect, it } from 'vitest';
import { checkPackage } from '../src/check.js';
import { runCli, type CliIo } from '../src/commands.js';
import {
  applyLicenseOverrides,
  extractDependencies,
  generateCycloneDxDocument,
  generateSpdxDocument,
  isAttentionLicense,
  isKnownSpdxLicense,
  licenseFromFileHeading,
  normalizeLicense,
  type DependenciesData,
} from '../src/dependencies.js';
import { loadDocumentSource, prepareDocument } from '../src/document.js';
import { loadPackage } from '../src/manifest.js';

const tempDirs: string[] = [];

function makeTempDir(prefix = 'handover-deps-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function createCaptureIo(): { io: CliIo; logs: string[]; warns: string[]; errors: string[] } {
  const logs: string[] = [];
  const warns: string[] = [];
  const errors: string[] = [];
  return {
    io: {
      log: (m) => logs.push(m),
      warn: (m) => warns.push(m),
      error: (m) => errors.push(m),
    },
    logs,
    warns,
    errors,
  };
}

function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function copyDir(src: string, dest: string): void {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDir(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function initGitFixture(fixtureDir?: string): { repoDir: string; commit: string } {
  const repoDir = makeTempDir('handover-deps-git-');
  if (fixtureDir) {
    copyDir(fixtureDir, repoDir);
  }
  fs.writeFileSync(path.join(repoDir, '.gitignore'), 'node_modules/\ndocs/\n', 'utf8');
  git(repoDir, 'init');
  git(repoDir, 'config', 'user.email', 'test@example.com');
  git(repoDir, 'config', 'user.name', 'Test User');
  git(repoDir, 'add', '.');
  git(repoDir, 'commit', '-m', 'Initial commit');
  const commit = git(repoDir, 'rev-parse', 'HEAD');
  return { repoDir, commit };
}

function writeManifest(
  pkgDir: string,
  opts: { commit: string; locale?: 'es' | 'en'; attention?: string[]; docs?: string[] },
): void {
  const locale = opts.locale ?? 'es';
  const attentionBlock = opts.attention
    ? `dependencies:\n  attention: [${opts.attention.map((a) => `"${a}"`).join(', ')}]\n`
    : '';
  const docs = opts.docs ?? ['dependencias-licencias'];
  const docsYaml = docs
    .map((t) => `  - { type: ${t}, version: "1.0", status: draft }`)
    .join('\n');
  fs.mkdirSync(pkgDir, { recursive: true });
  fs.writeFileSync(
    path.join(pkgDir, 'handover.yaml'),
    `locale: ${locale}
brand:
  primaryColor: "#1F3A5F"
  font: Calibri
delivery:
  codePrefix: TEST
  product:
    name: "Demo App"
    version: "1.0"
  source:
    repo: ../..
    commit: "${opts.commit}"
    branch: main
  client:
    organization: "Client Corp"
    representative:
      name: "Alice"
      role: "CTO"
  approver:
    name: "Bob"
    role: "Lead"
  provider:
    name: "Team"
    members: ["Dev One"]
  dates:
    delivery: 2026-12-19
    signature: 2026-12-20
${attentionBlock}documents:
${docsYaml}
`,
    'utf8',
  );
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('license normalization and attention matching', () => {
  it('normalizes common non-SPDX strings conservatively and leaves unknown as written', () => {
    expect(normalizeLicense('Apache 2.0')).toBe('Apache-2.0');
    expect(normalizeLicense('Apache License, Version 2.0')).toBe('Apache-2.0');
    expect(normalizeLicense('MIT License')).toBe('MIT');
    expect(normalizeLicense('BSD 2-Clause')).toBe('BSD-2-Clause');
    expect(normalizeLicense('BSD 3-Clause')).toBe('BSD-3-Clause');
    expect(normalizeLicense('(mit or apache 2.0)')).toBe('(MIT OR Apache-2.0)');
    expect(normalizeLicense('BSD')).toBe('BSD');
    expect(normalizeLicense('Proprietary-Acme')).toBe('Proprietary-Acme');
    expect(normalizeLicense('GPL-3.0')).toBe('GPL-3.0');

    expect(isKnownSpdxLicense('MIT')).toBe(true);
    expect(isKnownSpdxLicense('Apache-2.0')).toBe(true);
    expect(isKnownSpdxLicense('(BSD-3-Clause OR GPL-2.0)')).toBe(true);
    expect(isKnownSpdxLicense('BSD')).toBe(false);
    expect(isKnownSpdxLicense('Proprietary-Acme')).toBe(false);
  });

  it('matches default attention licenses including deprecated GPL-3.0 / AGPL-3.0 / GPL-2.0 forms', () => {
    expect(isAttentionLicense('GPL-3.0')).toBe(true);
    expect(isAttentionLicense('GPL-3.0-only')).toBe(true);
    expect(isAttentionLicense('GPL-3.0-or-later')).toBe(true);
    expect(isAttentionLicense('AGPL-3.0')).toBe(true);
    expect(isAttentionLicense('SSPL-1.0')).toBe(true);
    expect(isAttentionLicense('(BSD-3-Clause OR GPL-2.0)')).toBe(true);
    expect(isAttentionLicense('MIT')).toBe(false);
    expect(isAttentionLicense('MPL-2.0')).toBe(false);
    expect(isAttentionLicense('MPL-2.0', ['MPL-2.0'])).toBe(true);
  });
});

describe('extractDependencies lockfile parsers', () => {
  it('parses pnpm v9 fixture with direct/transitive/prod/dev, workspace links, legacy licenses, and LICENSE file', () => {
    const { repoDir, commit } = initGitFixture(path.resolve('tests/fixtures/deps/pnpm'));
    const pkgDir = path.join(repoDir, 'docs', 'handover');
    const res = extractDependencies({
      packageDir: pkgDir,
      repoDir,
      extractedAt: '2026-12-19T12:00:00.000Z',
    });

    expect(res.data.extractor).toBe('dependencies');
    expect(res.data.source.lockfiles).toEqual(['pnpm-lock.yaml']);
    expect(res.data.commit).toBe(commit);
    expect(res.data.dirty).toBe(false);
    expect(res.summary.nodeModulesMissing).toBe(false);

    const byName = new Map(res.data.packages.map((p) => [p.name, p]));
    // Workspace link @acme/shared must be excluded
    expect(byName.has('@acme/shared')).toBe(false);

    expect(byName.get('express')).toMatchObject({
      version: '4.19.2',
      direct: true,
      dev: false,
      workspaces: ['apps/api'],
      license: 'MIT',
      licenseSource: 'package.json',
    });
    expect(byName.get('apache-lib')).toMatchObject({
      version: '1.0.0',
      direct: true,
      dev: false,
      license: 'Apache-2.0',
      licenseSource: 'package.json',
    });
    // shared-util is declared only as dev in apps/api but reachable from prod express -> prod, NOT direct
    expect(byName.get('shared-util')).toMatchObject({
      direct: false,
      dev: false,
      license: 'MIT',
    });
    expect(byName.get('legacy-bsd')).toMatchObject({
      direct: true,
      dev: false,
      workspaces: ['packages/shared'],
      license: 'BSD-2-Clause',
      licenseSource: 'package.json',
    });
    expect(byName.get('file-only')).toMatchObject({
      direct: false,
      dev: false,
      license: 'NOASSERTION',
      licenseSource: 'license-file',
    });
    expect(byName.get('gpl-dep')).toMatchObject({
      direct: false,
      dev: false,
      license: 'GPL-3.0',
      licenseSource: 'package.json',
    });
    expect(byName.get('vitest')).toMatchObject({
      direct: true,
      dev: true,
      workspaces: ['.'],
      license: 'MIT',
    });

    expect(res.summary.directProd).toBe(3); // apache-lib, express, legacy-bsd (shared-util is dev-declared)
    expect(res.summary.allProd).toBe(6);
    expect(res.summary.dev).toBe(1);
    expect(res.summary.noAssertion).toBe(1);
  });

  it('parses pnpm v6 lockfile format', () => {
    const { repoDir } = initGitFixture();
    fs.writeFileSync(
      path.join(repoDir, 'pnpm-lock.yaml'),
      `lockfileVersion: '6.0'

importers:
  .:
    dependencies:
      alpha:
        specifier: ^1.0.0
        version: 1.0.0
    devDependencies:
      beta:
        specifier: ^1.0.0
        version: 1.0.0

packages:
  /alpha@1.0.0:
    resolution: {integrity: sha512-fake}
    dependencies:
      gamma: 2.0.0
    dev: false
  /gamma@2.0.0:
    resolution: {integrity: sha512-fake}
    dev: false
  /beta@1.0.0:
    resolution: {integrity: sha512-fake}
    dev: true
`,
      'utf8',
    );
    const gammaDir = path.join(repoDir, 'node_modules', '.pnpm', 'gamma@2.0.0', 'node_modules', 'gamma');
    fs.mkdirSync(gammaDir, { recursive: true });
    fs.writeFileSync(path.join(gammaDir, 'package.json'), JSON.stringify({ name: 'gamma', version: '2.0.0', license: 'ISC' }));

    const res = extractDependencies({
      packageDir: path.join(repoDir, 'docs', 'handover'),
      repoDir,
    });
    const byName = new Map(res.data.packages.map((p) => [p.name, p]));
    expect(byName.get('alpha')).toMatchObject({ direct: true, dev: false, license: 'NOASSERTION', licenseSource: 'none' });
    expect(byName.get('gamma')).toMatchObject({ direct: false, dev: false, license: 'ISC', licenseSource: 'package.json' });
    expect(byName.get('beta')).toMatchObject({ direct: true, dev: true });
  });

  it('reads licenses from pnpm virtual-store directories shortened to <prefix>_<hash> (Windows)', () => {
    const { repoDir } = initGitFixture();
    fs.writeFileSync(
      path.join(repoDir, 'pnpm-lock.yaml'),
      `lockfileVersion: '6.0'

importers:
  .:
    dependencies:
      '@scope/long-package-name':
        specifier: ^1.2.3
        version: 1.2.3
      other-package:
        specifier: ^4.0.0
        version: 4.0.0

packages:
  /@scope/long-package-name@1.2.3:
    resolution: {integrity: sha512-fake}
    dev: false
  /other-package@4.0.0:
    resolution: {integrity: sha512-fake}
    dev: false
`,
      'utf8',
    );
    const store = path.join(repoDir, 'node_modules', '.pnpm');
    // Name cut inside the scope/name; the version is gone from the directory name.
    const a = path.join(store, '@scope+long-pack_0123456789abcdef0123456789abcdef', 'node_modules', '@scope', 'long-package-name');
    fs.mkdirSync(a, { recursive: true });
    fs.writeFileSync(path.join(a, 'package.json'), JSON.stringify({ name: '@scope/long-package-name', version: '1.2.3', license: 'MIT' }));
    // Cut right after "@<partial version>": parsing the name would yield version "4".
    const b = path.join(store, 'other-package@4_fedcba9876543210fedcba9876543210', 'node_modules', 'other-package');
    fs.mkdirSync(b, { recursive: true });
    fs.writeFileSync(path.join(b, 'package.json'), JSON.stringify({ name: 'other-package', version: '4.0.0', license: { type: 'ISC' } }));

    const res = extractDependencies({ packageDir: path.join(repoDir, 'docs', 'handover'), repoDir });
    const byName = new Map(res.data.packages.map((p) => [p.name, p]));
    expect(byName.get('@scope/long-package-name')).toMatchObject({ license: 'MIT', licenseSource: 'package.json' });
    expect(byName.get('other-package')).toMatchObject({ license: 'ISC', licenseSource: 'package.json' });
  });

  it('parses npm v3 fixture and flags unknown non-SPDX license', () => {
    const { repoDir } = initGitFixture(path.resolve('tests/fixtures/deps/npm'));
    const res = extractDependencies({
      packageDir: path.join(repoDir, 'docs', 'handover'),
      repoDir,
    });

    expect(res.data.source.lockfiles).toEqual(['package-lock.json']);
    const byName = new Map(res.data.packages.map((p) => [p.name, p]));
    expect(byName.get('express')).toMatchObject({ direct: true, dev: false, license: 'MIT' });
    expect(byName.get('dual-pkg')).toMatchObject({
      direct: true,
      dev: false,
      license: '(BSD-3-Clause OR GPL-2.0)',
    });
    // shared-util is dev-declared but reachable from prod express -> prod, not direct
    expect(byName.get('shared-util')).toMatchObject({ direct: false, dev: false, license: 'ISC' });
    expect(byName.get('custom-pkg')).toMatchObject({
      direct: false,
      dev: false,
      license: 'Proprietary-Acme',
    });
    expect(byName.get('dev-only')).toMatchObject({ direct: true, dev: true, license: 'MIT' });
    expect(res.summary.unknownLicenses).toEqual(['Proprietary-Acme']);
  });

  it('parses yarn v1 fixture and preserves ambiguous BSD string', () => {
    const { repoDir } = initGitFixture(path.resolve('tests/fixtures/deps/yarn'));
    const res = extractDependencies({
      packageDir: path.join(repoDir, 'docs', 'handover'),
      repoDir,
    });

    expect(res.data.source.lockfiles).toEqual(['yarn.lock']);
    const byName = new Map(res.data.packages.map((p) => [p.name, p]));
    expect(byName.get('express')).toMatchObject({ direct: true, dev: false, license: 'MIT' });
    expect(byName.get('bsd-pkg')).toMatchObject({ direct: true, dev: false, license: 'BSD' });
    expect(byName.get('shared-util')).toMatchObject({ direct: false, dev: false, license: 'Apache-2.0' });
    expect(byName.get('jest')).toMatchObject({ direct: true, dev: true, license: 'MIT' });
    expect(res.summary.unknownLicenses).toEqual(['BSD']);
  });

  it('parses yarn berry lockfile format', () => {
    const { repoDir } = initGitFixture();
    fs.writeFileSync(
      path.join(repoDir, 'package.json'),
      JSON.stringify({
        name: 'berry-app',
        dependencies: { foo: '^1.0.0' },
        devDependencies: { bar: '^2.0.0' },
      }),
    );
    fs.writeFileSync(
      path.join(repoDir, 'yarn.lock'),
      `__metadata:
  version: 8
  cacheKey: 10

"foo@npm:^1.0.0":
  version: 1.2.0
  resolution: "foo@npm:1.2.0"
  dependencies:
    baz: "npm:^3.0.0"

"baz@npm:^3.0.0":
  version: 3.0.1
  resolution: "baz@npm:3.0.1"

"bar@npm:^2.0.0":
  version: 2.0.0
  resolution: "bar@npm:2.0.0"
`,
      'utf8',
    );
    fs.mkdirSync(path.join(repoDir, 'node_modules', 'foo'), { recursive: true });
    fs.writeFileSync(path.join(repoDir, 'node_modules', 'foo', 'package.json'), JSON.stringify({ name: 'foo', version: '1.2.0', license: 'MIT' }));

    const res = extractDependencies({
      packageDir: path.join(repoDir, 'docs', 'handover'),
      repoDir,
    });
    const byName = new Map(res.data.packages.map((p) => [p.name, p]));
    expect(byName.get('foo')).toMatchObject({ direct: true, dev: false, version: '1.2.0', license: 'MIT' });
    expect(byName.get('baz')).toMatchObject({ direct: false, dev: false, version: '3.0.1', license: 'NOASSERTION' });
    expect(byName.get('bar')).toMatchObject({ direct: true, dev: true, version: '2.0.0' });
  });

  it('extracts graph with NOASSERTION and warns when node_modules is missing', async () => {
    const { repoDir, commit } = initGitFixture(path.resolve('tests/fixtures/deps/npm'));
    fs.rmSync(path.join(repoDir, 'node_modules'), { recursive: true, force: true });
    const pkgDir = path.join(repoDir, 'docs', 'handover');
    writeManifest(pkgDir, { commit });

    const io = createCaptureIo();
    const code = await runCli(['extract', 'dependencies', '--dir', pkgDir], { io: io.io });
    expect(code).toBe(0);
    expect(io.warns.some((w) => w.includes('node_modules'))).toBe(true);

    const saved = JSON.parse(
      fs.readFileSync(path.join(pkgDir, 'data', 'dependencies.json'), 'utf8'),
    ) as DependenciesData;
    expect(saved.packages.length).toBe(5);
    expect(saved.packages.every((p) => p.license === 'NOASSERTION' && p.licenseSource === 'none')).toBe(true);
  });
});

describe('license from LICENSE file heading', () => {
  it('reads only unambiguous headings and never guesses', () => {
    expect(licenseFromFileHeading('MIT License\n\nCopyright (c) 2020 X')).toBe('MIT');
    expect(licenseFromFileHeading('The MIT License (MIT)\n\nCopyright')).toBe('MIT');
    expect(licenseFromFileHeading('ISC License\n\nCopyright')).toBe('ISC');
    expect(licenseFromFileHeading('\n   Apache License\n   Version 2.0, January 2004\n')).toBe('Apache-2.0');
    expect(licenseFromFileHeading('Apache License\nVersion 1.1')).toBeNull();
    expect(licenseFromFileHeading('Copyright (c) 2020 X\n\nPermission is hereby granted')).toBeNull();
    expect(licenseFromFileHeading('BSD 3-Clause License')).toBeNull();
    expect(licenseFromFileHeading('Custom license text')).toBeNull();
  });
});

describe('workspace exclusion and platform-specific optional packages', () => {
  it('excludes missing and configured workspaces and skips uninstalled platform binaries', () => {
    const src = makeTempDir('handover-deps-excl-src-');
    copyDir(path.resolve('tests/fixtures/deps/pnpm'), src);
    let lock = fs.readFileSync(path.join(src, 'pnpm-lock.yaml'), 'utf8');
    lock = lock.replace(
      'packages:\n',
      [
        '  apps/mobile:',
        '    dependencies:',
        '      mobile-only:',
        '        specifier: ^1.0.0',
        '        version: 1.0.0',
        '  apps/stale:',
        '    dependencies:',
        '      stale-only:',
        '        specifier: ^1.0.0',
        '        version: 1.0.0',
        '',
        'packages:',
        '  mobile-only@1.0.0:',
        '    resolution: { integrity: sha512-fake }',
        '  stale-only@1.0.0:',
        '    resolution: { integrity: sha512-fake }',
        '  native-bin-win32@1.0.0:',
        '    resolution: { integrity: sha512-fake }',
        "    os: [win32]",
        '    optional: true',
        '',
      ].join('\n'),
    );
    lock = lock.replace(
      '      apache-lib:\n        specifier: ^1.0.0\n        version: 1.0.0\n',
      '      apache-lib:\n        specifier: ^1.0.0\n        version: 1.0.0\n    optionalDependencies:\n      native-bin-win32:\n        specifier: ^1.0.0\n        version: 1.0.0\n',
    );
    lock = lock.replace('snapshots:\n', 'snapshots:\n  native-bin-win32@1.0.0:\n    optional: true\n  mobile-only@1.0.0: {}\n  stale-only@1.0.0: {}\n');
    fs.writeFileSync(path.join(src, 'pnpm-lock.yaml'), lock, 'utf8');
    // apps/mobile exists on disk but is excluded by configuration; apps/stale does not exist.
    fs.mkdirSync(path.join(src, 'apps', 'mobile'), { recursive: true });
    fs.writeFileSync(path.join(src, 'apps', 'mobile', 'package.json'), '{"name":"mobile"}\n', 'utf8');
    const { repoDir } = initGitFixture(src);

    const res = extractDependencies({
      packageDir: path.join(repoDir, 'docs', 'handover'),
      repoDir,
      excludeWorkspaces: ['apps/mobile'],
    });

    const names = res.data.packages.map((p) => p.name);
    expect(names).not.toContain('mobile-only');
    expect(names).not.toContain('stale-only');
    expect([...(res.data.excludedWorkspaces ?? [])].sort()).toEqual(['apps/mobile', 'apps/stale']);

    const bin = res.data.packages.find((p) => p.name === 'native-bin-win32');
    expect(bin).toMatchObject({ optional: true, installed: false });
    // Skipped optional binaries are neither counted nor reported as NOASSERTION in production.
    expect(res.summary.directProd).toBe(3);
  });
});

describe('SPDX 2.3 and CycloneDX 1.5 export shapes', () => {
  it('writes valid SPDX 2.3 and CycloneDX 1.5 JSON via CLI flags', async () => {
    const { repoDir, commit } = initGitFixture(path.resolve('tests/fixtures/deps/pnpm'));
    const pkgDir = path.join(repoDir, 'docs', 'handover');
    writeManifest(pkgDir, { commit });
    const spdxPath = path.join(pkgDir, 'sbom.spdx.json');
    const cdxPath = path.join(pkgDir, 'sbom.cdx.json');

    const io = createCaptureIo();
    const code = await runCli(
      ['extract', 'dependencies', '--dir', pkgDir, '--spdx', spdxPath, '--cyclonedx', cdxPath],
      { io: io.io },
    );
    expect(code).toBe(0);
    expect(fs.existsSync(spdxPath)).toBe(true);
    expect(fs.existsSync(cdxPath)).toBe(true);

    const spdx = JSON.parse(fs.readFileSync(spdxPath, 'utf8'));
    expect(spdx.spdxVersion).toBe('SPDX-2.3');
    expect(spdx.dataLicense).toBe('CC0-1.0');
    expect(spdx.SPDXID).toBe('SPDXRef-DOCUMENT');
    expect(typeof spdx.name).toBe('string');
    expect(typeof spdx.documentNamespace).toBe('string');
    expect(spdx.creationInfo.created).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
    expect(Array.isArray(spdx.creationInfo.creators)).toBe(true);
    expect(Array.isArray(spdx.packages)).toBe(true);
    expect(spdx.packages.length).toBe(7);
    for (const pkg of spdx.packages) {
      expect(pkg.SPDXID).toMatch(/^SPDXRef-Package-[A-Za-z0-9.-]+$/);
      expect(typeof pkg.name).toBe('string');
      expect(typeof pkg.versionInfo).toBe('string');
      expect(pkg.downloadLocation).toBe('NOASSERTION');
      expect(pkg.filesAnalyzed).toBe(false);
      expect(typeof pkg.licenseDeclared).toBe('string');
      expect(pkg.externalRefs[0].referenceType).toBe('purl');
      expect(pkg.externalRefs[0].referenceLocator).toMatch(/^pkg:npm\//);
    }
    expect(Array.isArray(spdx.relationships)).toBe(true);
    expect(spdx.relationships.every((r: { relationshipType: string }) => r.relationshipType === 'DESCRIBES')).toBe(true);

    const cdx = JSON.parse(fs.readFileSync(cdxPath, 'utf8'));
    expect(cdx.bomFormat).toBe('CycloneDX');
    expect(cdx.specVersion).toBe('1.5');
    expect(cdx.serialNumber).toMatch(/^urn:uuid:[0-9a-f-]{36}$/);
    expect(cdx.version).toBe(1);
    expect(typeof cdx.metadata.timestamp).toBe('string');
    expect(Array.isArray(cdx.metadata.tools)).toBe(true);
    expect(cdx.metadata.component.type).toBe('application');
    expect(Array.isArray(cdx.components)).toBe(true);
    expect(cdx.components.length).toBe(7);
    const expressComp = cdx.components.find((c: { name: string }) => c.name === 'express');
    expect(expressComp.type).toBe('library');
    expect(expressComp.scope).toBe('required');
    expect(expressComp.licenses).toEqual([{ expression: 'MIT' }]);
    const vitestComp = cdx.components.find((c: { name: string }) => c.name === 'vitest');
    expect(vitestComp.scope).toBe('optional');
    const fileOnlyComp = cdx.components.find((c: { name: string }) => c.name === 'file-only');
    expect(fileOnlyComp.licenses).toBeUndefined();

    // Direct helper smoke check with scoped package purl encoding
    const scopedData: DependenciesData = {
      extractor: 'dependencies',
      source: { lockfiles: ['pnpm-lock.yaml'] },
      commit,
      dirty: false,
      extractedAt: '2026-12-19T00:00:00.000Z',
      packages: [
        {
          name: '@scope/pkg',
          version: '1.2.3',
          direct: true,
          dev: false,
          workspaces: ['.'],
          license: 'MIT',
          licenseSource: 'package.json',
        },
      ],
    };
    const scopedSpdx = generateSpdxDocument(scopedData, { name: 'Scoped' });
    expect(
      (scopedSpdx.packages as Array<{ externalRefs: Array<{ referenceLocator: string }> }>)[0]
        .externalRefs[0].referenceLocator,
    ).toBe('pkg:npm/%40scope/pkg@1.2.3');
    const scopedCdx = generateCycloneDxDocument(scopedData, { name: 'Scoped', version: '1.0' });
    expect((scopedCdx.components as Array<{ purl: string }>)[0].purl).toBe('pkg:npm/%40scope/pkg@1.2.3');
  });
});

describe('DEPENDENCIAS blocks, check rules, status, and template', () => {
  it('expands Spanish and English DEPENDENCIAS/DEPENDENCIES blocks with default prod filter and dev=si', () => {
    const { repoDir, commit } = initGitFixture(path.resolve('tests/fixtures/deps/pnpm'));
    const pkgDir = path.join(repoDir, 'docs', 'handover');
    writeManifest(pkgDir, { commit });
    const extracted = extractDependencies({ packageDir: pkgDir, repoDir });

    fs.mkdirSync(path.join(pkgDir, 'notes'), { recursive: true });
    fs.writeFileSync(
      path.join(pkgDir, 'notes', 'dependencies.yaml'),
      `purposes:
  express: "Servidor HTTP"
exceptions:
  gpl-dep: "Solo uso interno de ejemplo"
`,
      'utf8',
    );

    const docDir = path.join(pkgDir, 'documents', 'dependencias-licencias');
    fs.mkdirSync(docDir, { recursive: true });
    fs.writeFileSync(
      path.join(docDir, 'manual.md'),
      `# Test

[[DEPENDENCIAS resumen]]

[[DEPENDENCIAS directas]]

[[DEPENDENCIAS directas dev=si]]

[[DEPENDENCIAS licencias=GPL-3.0,Apache-2.0]]

[[DEPENDENCIES summary]]

[[DEPENDENCIES direct]]

[[DEPENDENCIES licenses=GPL-3.0-only]]

[[DEPENDENCIAS licencias=SSPL-1.0]]
`,
      'utf8',
    );

    const pkg = loadPackage(pkgDir);
    const doc = pkg.documents[0];
    const source = loadDocumentSource(docDir, doc.relDir)!;
    const prepared = prepareDocument(pkg, doc, source, {
      findings: [],
      results: [],
      dependencies: extracted.data,
      dependencyNotes: {
        purposes: { express: 'Servidor HTTP' },
        exceptions: { 'gpl-dep': 'Solo uso interno de ejemplo' },
      },
    });

    expect(prepared.blockIssues).toEqual([]);
    const tables = prepared.parsed.blocks.filter((b) => b.type === 'table');
    expect(tables.length).toBe(8);

    // Table 0: resumen (prod only: 3 direct, 6 total)
    const summaryRows = tables[0].rows.map((r) => r.map((c) => c.raw));
    expect(summaryRows.find((r) => r[0] === 'MIT')).toEqual(['MIT', '1', '2']);
    expect(summaryRows.find((r) => r[0] === 'Total')).toEqual(['Total', '3', '6']);

    // Table 1: directas (prod only, includes purpose from notes)
    const directRows = tables[1].rows.map((r) => r.map((c) => c.raw));
    expect(directRows.length).toBe(3);
    expect(directRows.find((r) => r[0] === 'express')?.[4]).toBe('Servidor HTTP');
    expect(directRows.find((r) => r[0] === 'vitest')).toBeUndefined();

    // Table 2: directas dev=si (includes vitest)
    const directDevRows = tables[2].rows.map((r) => r.map((c) => c.raw));
    expect(directDevRows.length).toBe(5);
    expect(directDevRows.find((r) => r[0] === 'vitest')).toBeDefined();

    // Table 3: licencias=GPL-3.0,Apache-2.0
    const filteredRows = tables[3].rows.map((r) => r.map((c) => c.raw));
    expect(filteredRows.map((r) => r[0]).sort()).toEqual(['apache-lib', 'gpl-dep']);
    expect(filteredRows.find((r) => r[0] === 'gpl-dep')?.[5]).toBe('Solo uso interno de ejemplo');

    // Table 6: EN alias licenses=GPL-3.0-only matches deprecated GPL-3.0
    const enFilteredRows = tables[6].rows.map((r) => r.map((c) => c.raw));
    expect(enFilteredRows.map((r) => r[0])).toEqual(['gpl-dep']);

    // Table 7: a filter with no matches renders one explicit row, never a header-only table
    const emptyRows = tables[7].rows.map((r) => r.map((c) => c.raw));
    expect(emptyRows.length).toBe(1);
    expect(emptyRows[0][0]).toBe('Sin registros');
  });

  it('enforces all check rules for dependencies and shows data in status', async () => {
    const { repoDir, commit } = initGitFixture(path.resolve('tests/fixtures/deps/pnpm'));
    const pkgDir = path.join(repoDir, 'docs', 'handover');
    writeManifest(pkgDir, { commit });

    const newIo = createCaptureIo();
    expect(await runCli(['new', 'dependencias-licencias', '--dir', pkgDir], { io: newIo.io })).toBe(0);
    expect(await runCli(['extract', 'dependencies', '--dir', pkgDir], { io: createCaptureIo().io })).toBe(0);

    // Check without notes: missing purposes, attention license (warning), NOASSERTION (warning)
    const pkg = loadPackage(pkgDir);
    const draftCheck = await checkPackage({ pkg, final: false });
    expect(draftCheck.issues.filter((i) => i.code === 'deps-missing-purpose').length).toBe(3);
    const attnDraft = draftCheck.issues.filter((i) => i.code === 'deps-attention-license');
    expect(attnDraft.length).toBe(1);
    expect(attnDraft[0].level).toBe('warning');
    expect(draftCheck.issues.filter((i) => i.code === 'deps-noassertion').length).toBe(1);

    // With --final: attention license without exception becomes ERROR
    const finalCheck = await checkPackage({ pkg, final: true });
    const attnFinal = finalCheck.issues.filter((i) => i.code === 'deps-attention-license');
    expect(attnFinal.length).toBe(1);
    expect(attnFinal[0].level).toBe('error');

    // Add notes covering all direct prod purposes and the GPL exception
    fs.mkdirSync(path.join(pkgDir, 'notes'), { recursive: true });
    fs.writeFileSync(
      path.join(pkgDir, 'notes', 'dependencies.yaml'),
      `purposes:
  express: "HTTP framework"
  apache-lib: "HTTP client"
  shared-util: "Utility helpers"
  legacy-bsd: "Shared crypto helper"
exceptions:
  gpl-dep: "Approved internal fixture exception"
`,
      'utf8',
    );

    const fixedNotesCheck = await checkPackage({ pkg, final: true });
    expect(fixedNotesCheck.issues.filter((i) => i.code === 'deps-missing-purpose')).toEqual([]);
    expect(fixedNotesCheck.issues.filter((i) => i.code === 'deps-attention-license')).toEqual([]);
    expect(fixedNotesCheck.issues.filter((i) => i.code === 'deps-noassertion').length).toBe(1);

    // status shows extracted data/dependencies.json
    const statusIo = createCaptureIo();
    expect(await runCli(['status', '--dir', pkgDir], { io: statusIo.io })).toBe(0);
    expect(statusIo.logs.some((l) => l.includes('data/dependencies.json'))).toBe(true);

    // Dirty flag -> error
    const dataPath = path.join(pkgDir, 'data', 'dependencies.json');
    const savedData = JSON.parse(fs.readFileSync(dataPath, 'utf8')) as DependenciesData;
    fs.writeFileSync(
      dataPath,
      JSON.stringify({ ...savedData, dirty: true, dirtyFiles: ['pnpm-lock.yaml'] }, null, 2),
      'utf8',
    );
    const dirtyCheck = await checkPackage({ pkg, final: false });
    expect(dirtyCheck.issues.some((i) => i.code === 'data-dirty' && i.level === 'error')).toBe(true);

    // Commit mismatch -> error
    fs.writeFileSync(
      dataPath,
      JSON.stringify({ ...savedData, dirty: false, commit: '0000000000000000000000000000000000000000' }, null, 2),
      'utf8',
    );
    const mismatchCheck = await checkPackage({ pkg, final: false });
    expect(mismatchCheck.issues.some((i) => i.code === 'data-commit-mismatch' && i.level === 'error')).toBe(true);

    // Restore clean data and build template dependencias-licencias with --no-pdf
    fs.writeFileSync(dataPath, JSON.stringify(savedData, null, 2), 'utf8');
    const buildIo = createCaptureIo();
    expect(await runCli(['build', 'dependencias-licencias', '--no-pdf', '--dir', pkgDir], { io: buildIo.io })).toBe(0);
    const docxPath = path.join(
      pkgDir,
      'documents',
      'dependencias-licencias',
      'dist',
      'TEST-IL-001 Inventario de dependencias y licencias v1.0.docx',
    );
    expect(fs.existsSync(docxPath)).toBe(true);
    const zip = await JSZip.loadAsync(fs.readFileSync(docxPath));
    const xml = await zip.file('word/document.xml')!.async('string');
    expect(xml).toContain('Apache-2.0');
    expect(xml).toContain('HTTP framework');
    expect(xml).toContain('Approved internal fixture exception');
  });
});

describe('lookupPackagePurpose', () => {
  it('prefers name@version over name', async () => {
    const { lookupPackagePurpose } = await import('../src/dependencies.js');
    const purposes = { react: 'UI', 'react@18.2.0': 'UI legado' };
    expect(lookupPackagePurpose(purposes, 'react', '18.2.0')).toBe('UI legado');
    expect(lookupPackagePurpose(purposes, 'react', '19.0.0')).toBe('UI');
    expect(lookupPackagePurpose(purposes, 'vue', '3.0.0')).toBeUndefined();
  });
});

describe('Gradle/SBOM data: manual licenses and direct table', () => {
  function sbomRepo(file: string): { repoDir: string; pkgDir: string; commit: string } {
    const { repoDir, commit } = initGitFixture(path.resolve('tests/fixtures/sbom'));
    const pkgDir = path.join(repoDir, 'docs', 'handover');
    writeManifest(pkgDir, { commit });
    extractDependencies({ packageDir: pkgDir, repoDir, sbomFiles: [file] });
    return { repoDir, pkgDir, commit };
  }

  it('omits the Workspaces column when no direct package has a workspace (SBOM data) and keeps it otherwise', () => {
    const { pkgDir } = sbomRepo('cyclonedx-gradle.json');
    const docDir = path.join(pkgDir, 'documents', 'dependencias-licencias');
    fs.mkdirSync(docDir, { recursive: true });
    fs.writeFileSync(path.join(docDir, 'manual.md'), '# T\n\n[[DEPENDENCIAS directas]]\n', 'utf8');
    const pkg = loadPackage(pkgDir);
    const doc = pkg.documents[0];
    const source = loadDocumentSource(docDir, doc.relDir)!;
    const data = JSON.parse(fs.readFileSync(path.join(pkgDir, 'data', 'dependencies.json'), 'utf8')) as DependenciesData;
    const prepared = prepareDocument(pkg, doc, source, { findings: [], results: [], dependencies: data, dependencyNotes: { purposes: {}, exceptions: {}, licenses: {} } });
    const table = prepared.parsed.blocks.find((b) => b.type === 'table')!;
    expect(table.headers.map((h) => h.raw)).toEqual(['Paquete', 'Versión', 'Licencia', 'Propósito']);
    expect(table.rows.length).toBeGreaterThan(0);
    expect(table.rows.every((r) => r.length === 4)).toBe(true);
  });

  it('applies manual license overrides from notes (name@version wins over name) with licenseSource manual, and the check hint is SBOM-aware', async () => {
    const { pkgDir } = sbomRepo('cyclonedx-python.json');
    const data = JSON.parse(fs.readFileSync(path.join(pkgDir, 'data', 'dependencies.json'), 'utf8')) as DependenciesData;
    const missing = data.packages.find((p) => p.license === 'NOASSERTION')!;
    expect(missing).toBeDefined();

    const pkg = loadPackage(pkgDir);
    const before = await checkPackage({ pkg, final: false });
    const msg = before.issues.find((i) => i.code === 'deps-noassertion')!.message;
    expect(msg).toContain('SBOM');
    expect(msg).not.toContain('pnpm install');

    const applied = applyLicenseOverrides(data.packages, {
      [missing.name]: { license: 'GPL-2.0', source: 'general' },
      [`${missing.name}@${missing.version}`]: { license: 'Apache-2.0', source: 'https://example.invalid/LICENSE' },
    });
    const got = applied.find((p) => p.name === missing.name)!;
    expect(got).toMatchObject({ license: 'Apache-2.0', licenseSource: 'manual' });
    // Stored data is never modified.
    expect(data.packages.find((p) => p.name === missing.name)!.license).toBe('NOASSERTION');

    fs.mkdirSync(path.join(pkgDir, 'notes'), { recursive: true });
    fs.writeFileSync(
      path.join(pkgDir, 'notes', 'dependencies.yaml'),
      `licenses:\n  "${missing.name}@${missing.version}": { license: "Apache-2.0", source: "https://example.invalid/LICENSE" }\n`,
      'utf8',
    );
    const after = await checkPackage({ pkg, final: false });
    expect(after.issues.some((i) => i.code === 'deps-noassertion')).toBe(false);
    expect(after.issues.some((i) => i.code === 'deps-notes-invalid')).toBe(false);
  });

  it('still accepts notes files with only purposes and exceptions', async () => {
    const { pkgDir } = sbomRepo('cyclonedx-python.json');
    fs.mkdirSync(path.join(pkgDir, 'notes'), { recursive: true });
    fs.writeFileSync(path.join(pkgDir, 'notes', 'dependencies.yaml'), 'purposes:\n  requests: "HTTP"\n', 'utf8');
    const res = await checkPackage({ pkg: loadPackage(pkgDir), final: false });
    expect(res.issues.some((i) => i.code === 'deps-notes-invalid')).toBe(false);
  });
});

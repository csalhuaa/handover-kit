import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { checkPackage } from '../src/check.js';
import { runCli, type CliIo } from '../src/commands.js';
import { extractDependencies, loadDependenciesData } from '../src/dependencies.js';
import { detectRepoFacts } from '../src/init-detect.js';
import { loadPackage } from '../src/manifest.js';
import { detectSbomRecommendations, formatSbomRecommendations, kitRoot, resolveSbomCommand } from '../src/sbom-hints.js';
import { parsePurl, parseSbomFile, SbomError } from '../src/sbom.js';
import { runSync } from '../src/sync.js';

const FIX = path.resolve('tests/fixtures/sbom');
const tempDirs: string[] = [];

function tmp(prefix = 'handover-sbom-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
});

function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function initRepo(files: Record<string, string>): { repoDir: string; commit: string } {
  const repoDir = tmp();
  for (const [rel, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(repoDir, rel)), { recursive: true });
    fs.writeFileSync(path.join(repoDir, rel), content, 'utf8');
  }
  fs.writeFileSync(path.join(repoDir, '.gitignore'), 'node_modules/\ndocs/\nbuild/\n', 'utf8');
  git(repoDir, 'init');
  git(repoDir, 'config', 'user.email', 'test@example.com');
  git(repoDir, 'config', 'user.name', 'Test User');
  git(repoDir, 'add', '.');
  git(repoDir, 'commit', '-m', 'Initial commit');
  return { repoDir, commit: git(repoDir, 'rev-parse', 'HEAD') };
}

function capture(): { io: CliIo; logs: string[]; warns: string[]; errors: string[] } {
  const logs: string[] = [];
  const warns: string[] = [];
  const errors: string[] = [];
  return { io: { log: (m) => logs.push(m), warn: (m) => warns.push(m), error: (m) => errors.push(m) }, logs, warns, errors };
}

function writeManifest(pkgDir: string, commit: string, extra = ''): void {
  fs.mkdirSync(pkgDir, { recursive: true });
  fs.writeFileSync(
    path.join(pkgDir, 'handover.yaml'),
    `locale: es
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
    commit: "${commit}"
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
${extra}documents:
  - { type: dependencias-licencias, version: "1.0", status: draft }
`,
    'utf8',
  );
}

const read = (f: string): string => fs.readFileSync(path.join(FIX, f), 'utf8');

describe('parsePurl', () => {
  it('parses namespace, name and version, decoding percent escapes', () => {
    expect(parsePurl('pkg:maven/com.squareup.okhttp3/okhttp@4.12.0?type=jar')).toEqual({
      type: 'maven',
      namespace: 'com.squareup.okhttp3',
      name: 'okhttp',
      version: '4.12.0',
    });
    expect(parsePurl('pkg:npm/%40scope/pkg@1.0.0')).toMatchObject({ namespace: '@scope', name: 'pkg' });
    expect(parsePurl('pkg:golang/github.com/gin-gonic/gin@v1.10.0')).toMatchObject({
      namespace: 'github.com/gin-gonic',
      name: 'gin',
    });
    expect(parsePurl('not-a-purl')).toBeNull();
  });
});

describe('parseSbomFile', () => {
  it('imports a Gradle-style CycloneDX 1.6: group:name, ecosystem, licenses, scope and direct/transitive', () => {
    const sbom = parseSbomFile(path.join(FIX, 'cyclonedx-gradle.json'));
    expect(sbom.format).toBe('cyclonedx');
    expect(sbom.specVersion).toBe('1.6');
    expect(sbom.tool).toBe('cyclonedx-gradle-plugin 3.6.1');
    expect(sbom.hasGraph).toBe(true);
    expect(sbom.packages).toHaveLength(6);
    const by = new Map(sbom.packages.map((p) => [p.name, p]));

    expect(by.get('com.squareup.okhttp3:okhttp')).toMatchObject({
      version: '4.12.0',
      ecosystem: 'maven',
      license: 'Apache-2.0',
      licenseSource: 'sbom',
      direct: true,
      dev: false,
      purl: 'pkg:maven/com.squareup.okhttp3/okhttp@4.12.0?type=jar',
    });
    // license.name is normalized to SPDX when known
    expect(by.get('com.squareup.okio:okio')).toMatchObject({ license: 'Apache-2.0', direct: false });
    // direct through a sub-project module that is not a component
    expect(by.get('org.jetbrains.kotlin:kotlin-stdlib')).toMatchObject({ direct: true, license: 'Apache-2.0' });
    expect(by.get('org.hibernate:hibernate-core')?.license).toBe('LGPL-2.1-only');
    // no license -> NOASSERTION / none
    expect(by.get('com.mapbox.common:loader')).toMatchObject({ license: 'NOASSERTION', licenseSource: 'none' });
    // scope optional -> dev
    expect(by.get('junit:junit')).toMatchObject({ dev: true, direct: true });
  });

  it('imports a Python CycloneDX 1.5 with the legacy tools array', () => {
    const sbom = parseSbomFile(path.join(FIX, 'cyclonedx-python.json'));
    expect(sbom.tool).toBe('cyclonedx-py 5.0.0');
    const by = new Map(sbom.packages.map((p) => [p.name, p]));
    expect(by.get('requests')).toMatchObject({ ecosystem: 'pypi', direct: true, license: 'Apache-2.0' });
    expect(by.get('urllib3')).toMatchObject({ direct: false, license: 'MIT' });
    expect(by.get('mystery')).toMatchObject({ license: 'NOASSERTION', direct: true });
  });

  it('imports SPDX 2.3: root excluded, license from declared when concluded is missing, NONE -> NOASSERTION', () => {
    const sbom = parseSbomFile(path.join(FIX, 'spdx.json'));
    expect(sbom.format).toBe('spdx');
    expect(sbom.tool).toBe('syft-1.20.0');
    expect(sbom.packages.map((p) => p.name).sort()).toEqual([
      'example.com/unlicensed',
      'github.com/bytedance/sonic',
      'github.com/gin-gonic/gin',
    ]);
    const by = new Map(sbom.packages.map((p) => [p.name, p]));
    expect(by.get('github.com/gin-gonic/gin')).toMatchObject({ ecosystem: 'golang', direct: true, license: 'MIT' });
    expect(by.get('github.com/bytedance/sonic')).toMatchObject({ direct: false, license: 'Apache-2.0' });
    expect(by.get('example.com/unlicensed')).toMatchObject({ license: 'NOASSERTION', licenseSource: 'none' });
  });

  it('marks everything direct when the SBOM has no graph', () => {
    const dir = tmp();
    const doc = JSON.parse(read('cyclonedx-python.json')) as Record<string, unknown>;
    delete doc.dependencies;
    fs.writeFileSync(path.join(dir, 'b.json'), JSON.stringify(doc));
    const sbom = parseSbomFile(path.join(dir, 'b.json'));
    expect(sbom.hasGraph).toBe(false);
    expect(sbom.packages.every((p) => p.direct)).toBe(true);
  });

  it('rejects unreadable, non-JSON and unrecognized files', () => {
    const dir = tmp();
    fs.writeFileSync(path.join(dir, 'x.xml'), '<bom/>');
    fs.writeFileSync(path.join(dir, 'y.json'), '{"hello":1}');
    expect(() => parseSbomFile(path.join(dir, 'missing.json'))).toThrow(SbomError);
    expect(() => parseSbomFile(path.join(dir, 'x.xml'))).toThrow(/not valid JSON/);
    expect(() => parseSbomFile(path.join(dir, 'y.json'))).toThrow(/Unrecognized SBOM format/);
  });
});

describe('extractDependencies with an SBOM', () => {
  it('works without a Node lockfile and writes data plus SPDX/CycloneDX exports from the imported data', () => {
    const { repoDir, commit } = initRepo({
      'build.gradle.kts': '// gradle',
      'build/reports/cyclonedx/bom.json': read('cyclonedx-gradle.json'),
    });
    const pkgDir = path.join(repoDir, 'docs', 'handover');
    const spdxPath = path.join(pkgDir, 'out', 'sbom.spdx.json');
    const cdxPath = path.join(pkgDir, 'out', 'sbom.cdx.json');
    const res = extractDependencies({
      packageDir: pkgDir,
      repoDir,
      sbomFiles: ['build/reports/cyclonedx/bom.json'],
      spdxPath,
      cyclonedxPath: cdxPath,
      extractedAt: '2026-12-19T12:00:00.000Z',
    });
    expect(res.data.commit).toBe(commit);
    expect(res.data.source.lockfiles).toEqual([]);
    expect(res.data.source.sbom).toEqual([
      { file: 'build/reports/cyclonedx/bom.json', format: 'cyclonedx', specVersion: '1.6', tool: 'cyclonedx-gradle-plugin 3.6.1' },
    ]);
    expect(res.summary).toMatchObject({ total: 6, dev: 1, allProd: 5, directProd: 4, noAssertion: 1, nodeModulesMissing: false });
    expect(res.sbomWithoutGraph).toEqual([]);

    // round-trip through the schema
    const loaded = loadDependenciesData(pkgDir);
    expect(loaded?.packages).toHaveLength(6);

    const spdx = JSON.parse(fs.readFileSync(spdxPath, 'utf8')) as { packages: Array<{ name: string; externalRefs: Array<{ referenceLocator: string }> }> };
    expect(spdx.packages.find((p) => p.name === 'com.squareup.okhttp3:okhttp')?.externalRefs[0].referenceLocator).toBe(
      'pkg:maven/com.squareup.okhttp3/okhttp@4.12.0?type=jar',
    );
    const cdx = JSON.parse(fs.readFileSync(cdxPath, 'utf8')) as { components: unknown[] };
    expect(cdx.components).toHaveLength(6);
  });

  it('fails clearly with neither a lockfile nor an SBOM', () => {
    const { repoDir } = initRepo({ 'build.gradle.kts': '// gradle' });
    expect(() => extractDependencies({ packageDir: path.join(repoDir, 'docs', 'handover'), repoDir })).toThrow(
      /no SBOM configured/,
    );
  });

  it('merges a Node lockfile with an SBOM, distinguishing ecosystems and keeping duplicates once', () => {
    const lock = fs.readFileSync(path.resolve('tests/fixtures/deps/npm/package-lock.json'), 'utf8');
    const { repoDir } = initRepo({
      'package-lock.json': lock,
      'sbom.json': read('cyclonedx-gradle.json'),
    });
    const res = extractDependencies({
      packageDir: path.join(repoDir, 'docs', 'handover'),
      repoDir,
      sbomFiles: ['sbom.json'],
    });
    const npm = res.data.packages.filter((p) => p.ecosystem === 'npm');
    const maven = res.data.packages.filter((p) => p.ecosystem === 'maven');
    expect(npm.length).toBeGreaterThan(0);
    expect(maven).toHaveLength(6);
    expect(npm.some((p) => p.name === 'express')).toBe(true);
    expect(res.data.source.lockfiles).toEqual(['package-lock.json']);
    expect(res.data.source.sbom).toHaveLength(1);
    expect(res.data.packages.length).toBe(npm.length + maven.length);

    // Importing the same SBOM twice does not duplicate entries
    const again = extractDependencies({
      packageDir: path.join(repoDir, 'docs', 'handover'),
      repoDir,
      sbomFiles: ['sbom.json', 'sbom.json'],
    });
    expect(again.data.packages.length).toBe(res.data.packages.length);
  });

  it('keeps the Node-only output unchanged (no ecosystem field)', () => {
    const lock = fs.readFileSync(path.resolve('tests/fixtures/deps/npm/package-lock.json'), 'utf8');
    const { repoDir } = initRepo({ 'package-lock.json': lock });
    const res = extractDependencies({ packageDir: path.join(repoDir, 'docs', 'handover'), repoDir });
    expect(res.data.packages.every((p) => p.ecosystem === undefined)).toBe(true);
    expect(res.data.source.sbom).toBeUndefined();
  });
});

describe('handover extract dependencies --from and check rules', () => {
  it('imports via --from, warns without a graph, and the attention/NOASSERTION rules apply', async () => {
    const { repoDir, commit } = initRepo({ 'build.gradle.kts': '// gradle' });
    const pkgDir = path.join(repoDir, 'docs', 'handover');
    writeManifest(pkgDir, commit, 'dependencies:\n  attention: ["LGPL-2.1-only"]\n');
    const sbomPath = path.join(tmp(), 'bom.json');
    fs.copyFileSync(path.join(FIX, 'cyclonedx-gradle.json'), sbomPath);

    const io = capture();
    expect(await runCli(['extract', 'dependencies', '--from', sbomPath, '--dir', pkgDir], { io: io.io })).toBe(0);
    expect(io.errors).toEqual([]);
    expect(io.logs.some((l) => l.includes('SBOM importado') && l.includes('cyclonedx-gradle-plugin 3.6.1'))).toBe(true);
    // outside the repo: only the file name is recorded
    expect(loadDependenciesData(pkgDir)?.source.sbom?.[0].file).toBe('bom.json');

    const check = await checkPackage({ pkg: loadPackage(pkgDir), final: true });
    expect(check.issues.filter((i) => i.code === 'deps-attention-license')).toHaveLength(1);
    expect(check.issues.filter((i) => i.code === 'deps-noassertion')).toHaveLength(1);
    // The "install node_modules" hint must not fire for imported SBOMs
    expect(check.issues.filter((i) => i.code === 'deps-licenses-unread')).toEqual([]);
  });

  it('reports a missing --from file and the missing-source hint', async () => {
    const { repoDir, commit } = initRepo({ 'build.gradle.kts': '// gradle' });
    const pkgDir = path.join(repoDir, 'docs', 'handover');
    writeManifest(pkgDir, commit);
    const io = capture();
    expect(await runCli(['extract', 'dependencies', '--from', path.join(repoDir, 'nope.json'), '--dir', pkgDir], { io: io.io })).toBe(1);
    expect(io.errors.join('\n')).toContain('nope.json');
    const io2 = capture();
    expect(await runCli(['extract', 'dependencies', '--dir', pkgDir], { io: io2.io })).toBe(1);
    expect(io2.errors.join('\n')).toContain('--from');
  });
});

describe('handover sync with dependencies.sbom', () => {
  const syncOpts = (pkgDir: string, io: ReturnType<typeof capture>) => ({
    pkg: loadPackage(pkgDir),
    log: (m: string) => io.logs.push(m),
    warn: (m: string) => io.warns.push(m),
    error: (m: string) => io.errors.push(m),
    only: ['dependencies'],
  });

  it('imports the configured SBOM when there is no Node lockfile', async () => {
    const { repoDir, commit } = initRepo({
      'build.gradle.kts': '// gradle',
      'reports/bom.json': read('cyclonedx-gradle.json'),
    });
    const pkgDir = path.join(repoDir, 'docs', 'handover');
    writeManifest(pkgDir, commit, 'dependencies:\n  sbom: reports/bom.json\n');
    const io = capture();
    expect(await runSync(syncOpts(pkgDir, io))).toBe(0);
    expect(io.errors).toEqual([]);
    expect(loadDependenciesData(pkgDir)?.packages).toHaveLength(6);
  });

  it('runs dependencies.sbomCommand first (argv, no shell) and imports its output', async () => {
    const { repoDir, commit } = initRepo({ 'build.gradle.kts': '// gradle' });
    const pkgDir = path.join(repoDir, 'docs', 'handover');
    const src = path.join(FIX, 'cyclonedx-python.json').replace(/\\/g, '/');
    const script = `require('fs').copyFileSync(${JSON.stringify(src)}, 'build/gen.json')`;
    fs.mkdirSync(path.join(repoDir, 'build'), { recursive: true });
    writeManifest(
      pkgDir,
      commit,
      `dependencies:\n  sbom: build/gen.json\n  sbomCommand: ["node", "-e", ${JSON.stringify(script)}]\n`,
    );
    const io = capture();
    expect(await runSync(syncOpts(pkgDir, io))).toBe(0);
    expect(io.errors).toEqual([]);
    expect(loadDependenciesData(pkgDir)?.packages.map((p) => p.name).sort()).toEqual(['mystery', 'requests', 'urllib3']);
  });

  it('replaces {kit} with the installed package root and writes data/sbom.spdx.json and data/sbom.cdx.json', async () => {
    const { repoDir, commit } = initRepo({ 'build.gradle.kts': '// gradle' });
    const pkgDir = path.join(repoDir, 'docs', 'handover');
    const src = path.join(FIX, 'cyclonedx-python.json').replace(/\\/g, '/');
    // The init script must exist under {kit}; the command copies the fixture only when it does.
    const script = `const fs=require('fs');const k=process.argv[1];if(!fs.existsSync(k+'/scripts/cyclonedx-init.gradle'))process.exit(4);fs.copyFileSync(${JSON.stringify(src)}, 'build/gen.json')`;
    fs.mkdirSync(path.join(repoDir, 'build'), { recursive: true });
    writeManifest(
      pkgDir,
      commit,
      `dependencies:\n  sbom: build/gen.json\n  sbomCommand: ["node", "-e", ${JSON.stringify(script)}, "{kit}"]\n`,
    );
    const io = capture();
    expect(await runSync(syncOpts(pkgDir, io))).toBe(0);
    expect(io.errors).toEqual([]);
    const spdx = JSON.parse(fs.readFileSync(path.join(pkgDir, 'data', 'sbom.spdx.json'), 'utf8'));
    expect(spdx.spdxVersion).toBe('SPDX-2.3');
    const cdx = JSON.parse(fs.readFileSync(path.join(pkgDir, 'data', 'sbom.cdx.json'), 'utf8'));
    expect(cdx.bomFormat).toBe('CycloneDX');
  });

  it('fails with the command output reason when sbomCommand fails, and when the file is missing', async () => {
    const { repoDir, commit } = initRepo({ 'build.gradle.kts': '// gradle' });
    const pkgDir = path.join(repoDir, 'docs', 'handover');
    writeManifest(pkgDir, commit, 'dependencies:\n  sbom: build/gen.json\n  sbomCommand: ["node", "-e", "process.exit(3)"]\n');
    const io = capture();
    expect(await runSync(syncOpts(pkgDir, io))).toBe(1);
    expect(io.errors.join('\n')).toContain('exit 3');

    writeManifest(pkgDir, commit, 'dependencies:\n  sbom: build/missing.json\n');
    const io2 = capture();
    expect(await runSync(syncOpts(pkgDir, io2))).toBe(1);
    expect(io2.errors.join('\n')).toContain('build/missing.json');
  });

  it('suggests the generator (with exact command and output) instead of failing when no source is configured', async () => {
    const { repoDir, commit } = initRepo({ 'build.gradle.kts': '// gradle', 'gradlew': '' });
    const pkgDir = path.join(repoDir, 'docs', 'handover');
    writeManifest(pkgDir, commit);
    const io = capture();
    expect(await runSync(syncOpts(pkgDir, io))).toBe(0);
    const out = io.logs.join('\n');
    expect(out).toContain('cyclonedxBom');
    expect(out).toContain('cyclonedx-init.gradle');
    expect(out).toContain('build/reports/cyclonedx/bom.json');
    expect(out).toContain('dependencies.sbom');
  });
});

describe('resolveSbomCommand', () => {
  it('replaces {kit} in every argument and picks the platform Gradle wrapper', () => {
    const argv = ['gradlew', '--no-daemon', '--init-script', '{kit}/scripts/cyclonedx-init.gradle', 'cyclonedxBom'];
    const win = resolveSbomCommand(argv, 'C:/proj', 'win32', 'D:\\kit');
    expect(win[0]).toBe(path.join('C:/proj', 'gradlew.bat'));
    expect(win[3]).toBe('D:/kit/scripts/cyclonedx-init.gradle');
    const nix = resolveSbomCommand(['./gradlew', '{kit}/x'], '/p', 'linux', '/opt/kit');
    expect(nix).toEqual(['./gradlew', '/opt/kit/x']);
    // Single string = shell line: only {kit} is replaced, the wrapper is not touched.
    expect(resolveSbomCommand(['gradlew {kit}/a'], '/p', 'linux', '/k')).toEqual(['gradlew /k/a']);
    expect(resolveSbomCommand(['node', '-v'], '/p', 'win32', '/k')).toEqual(['node', '-v']);
    expect(fs.existsSync(path.join(kitRoot(), 'scripts', 'cyclonedx-init.gradle'))).toBe(true);
  });

  it('suggests the portable argv with {kit} and the gradlew placeholder', () => {
    const { repoDir } = initRepo({ 'build.gradle.kts': '', gradlew: '' });
    const rec = detectSbomRecommendations(repoDir).find((r) => r.ecosystem.startsWith('Gradle'))!;
    expect(rec.sbomCommand).toEqual(['gradlew', '--no-daemon', '--init-script', '{kit}/scripts/cyclonedx-init.gradle', 'cyclonedxBom']);
    expect(formatSbomRecommendations([rec], 'en').join('\n')).toContain('"{kit}/scripts/cyclonedx-init.gradle"');
  });
});

describe('build system detection', () => {
  it('recognizes Gradle, Maven, Python, Go, .NET and Rust with the verified generator commands', () => {
    const { repoDir } = initRepo({
      'settings.gradle.kts': '',
      'pom.xml': '<project/>',
      'pyproject.toml': '[project]\nname="x"\n',
      'poetry.lock': '',
      'go.mod': 'module x',
      'App/App.csproj': '<Project/>',
      'Cargo.toml': '[package]\nname="x"\n',
    });
    const recs = detectSbomRecommendations(repoDir);
    const by = new Map(recs.map((r) => [r.ecosystem.split(' ')[0], r]));
    expect([...by.keys()].sort()).toEqual(['.NET', 'Go', 'Gradle', 'Maven', 'Python', 'Rust']);
    expect(by.get('Gradle')!.commands[0]).toMatch(/--init-script ".*cyclonedx-init\.gradle" cyclonedxBom$/);
    expect(by.get('Gradle')!.output).toBe('build/reports/cyclonedx/bom.json');
    expect(by.get('Maven')!.commands).toEqual(['mvn org.cyclonedx:cyclonedx-maven-plugin:makeAggregateBom']);
    expect(by.get('Maven')!.output).toBe('target/bom.json');
    expect(by.get('Python')!.commands).toContain('cyclonedx-py poetry -o sbom.json');
    expect(by.get('Go')!.commands).toContain('cyclonedx-gomod mod -json -licenses -output sbom.json');
    expect(by.get('.NET')!.detected).toEqual(['App/App.csproj']);
    const text = formatSbomRecommendations(recs, 'en').join('\n');
    expect(text).toContain('cdxgen -o sbom.json');
    expect(text).toContain('syft');
  });

  it('adds hints in init for non-Node repos but not for Node lockfile repos', () => {
    const gradle = initRepo({ 'build.gradle.kts': '' });
    const facts = detectRepoFacts(gradle.repoDir, () => null);
    expect(facts.hints.some((h) => h.includes('Gradle') && h.includes('dependencies.sbom'))).toBe(true);
    const node = initRepo({ 'package-lock.json': '{}', 'build.gradle.kts': '' });
    expect(detectRepoFacts(node.repoDir, () => null).hints.some((h) => h.includes('Gradle'))).toBe(false);
  });

  it('ships the Gradle init script with the verified plugin id/version', () => {
    const script = fs.readFileSync(path.resolve('scripts/cyclonedx-init.gradle'), 'utf8');
    expect(script).toContain('org.cyclonedx.bom:org.cyclonedx.bom.gradle.plugin:3.6.1');
    expect(script).toContain('CyclonedxPlugin');
  });
});

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import YAML from 'yaml';
import { runCli, type CliIo } from '../src/commands.js';
import { detectRepoFacts, stripUrlCredentials, type GitProbe } from '../src/init-detect.js';
import { loadManifest } from '../src/manifest.js';

const tempDirs: string[] = [];
function tmp(): string {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'handover-initdetect-'));
  tempDirs.push(d);
  return d;
}
afterEach(() => {
  while (tempDirs.length) fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
});

const fakeGit: GitProbe = (args) => {
  if (args[0] === 'config') return 'https://user:s3cr3t-token@github.com/acme/gruta.git';
  if (args[0] === 'rev-parse') return 'a'.repeat(40);
  return null;
};

function capture(): { io: CliIo; logs: string[] } {
  const logs: string[] = [];
  return { io: { log: (m) => logs.push(m), warn: (m) => logs.push(m), error: (m) => logs.push(m) }, logs };
}

describe('stripUrlCredentials', () => {
  it('removes user and token from http(s) URLs', () => {
    expect(stripUrlCredentials('https://user:token@github.com/x/y.git')).toBe('https://github.com/x/y.git');
    expect(stripUrlCredentials('https://ghp_abc@github.com/x/y.git')).toBe('https://github.com/x/y.git');
  });
  it('keeps scp-style and plain URLs', () => {
    expect(stripUrlCredentials('git@github.com:x/y.git')).toBe('git@github.com:x/y.git');
    expect(stripUrlCredentials('https://github.com/x/y.git')).toBe('https://github.com/x/y.git');
  });
});

describe('init pre-fill', () => {
  it('fills name and version from package.json, suggests commit, strips credentials', async () => {
    const root = tmp();
    fs.writeFileSync(
      path.join(root, 'package.json'),
      JSON.stringify({ name: '@acme/gruta-web', version: '2.4.1' }),
    );
    fs.writeFileSync(path.join(root, 'pnpm-lock.yaml'), '');
    fs.writeFileSync(path.join(root, 'docker-compose.yml'), '');
    fs.mkdirSync(path.join(root, 'migrations'));
    const dir = path.join(root, 'docs', 'handover');
    const { io, logs } = capture();
    expect(await runCli(['init', '--dir', dir], { io, gitProbe: fakeGit })).toBe(0);

    const text = fs.readFileSync(path.join(dir, 'handover.yaml'), 'utf8');
    expect(text).not.toContain('s3cr3t-token');
    expect(text).toContain('# remoto: https://github.com/acme/gruta.git');
    expect(text).toContain(`# sugerido: ${'a'.repeat(40)}`);
    expect(text).toContain('commit: "<commit>"');
    expect(text).toContain('pnpm-lock.yaml');
    expect(text).toContain('docker-compose.yml');
    expect(text).toContain('migrations/');
    expect(text).toContain('# Siguiente paso: handover sync');

    const parsed = YAML.parse(text) as { delivery: { product: { name: string; version: string } } };
    expect(parsed.delivery.product).toEqual({ name: 'Gruta Web', version: '2.4.1' });
    expect(() => loadManifest(path.join(dir, 'handover.yaml'))).not.toThrow();

    const out = logs.join('\n');
    expect(out).toContain('Lo que aún debe aportar');
    expect(out).toContain('handover sync');
    expect(out).not.toContain('s3cr3t-token');
  });

  it('still works with no package.json and no git', async () => {
    const root = tmp();
    const dir = path.join(root, 'docs', 'handover');
    const { io } = capture();
    expect(await runCli(['init', '--dir', dir], { io, gitProbe: () => null })).toBe(0);
    const text = fs.readFileSync(path.join(dir, 'handover.yaml'), 'utf8');
    expect(text).toContain('name: "<Nombre del sistema>"');
    expect(text).toContain('version: "<1.0>"');
    expect(text).not.toContain('# sugerido');
  });

  it('does not overwrite an existing manifest', async () => {
    const root = tmp();
    const dir = path.join(root, 'docs', 'handover');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'handover.yaml'), 'custom: true\n');
    fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name: 'x', version: '1.0.0' }));
    await runCli(['init', '--dir', dir], { io: capture().io, gitProbe: fakeGit });
    expect(fs.readFileSync(path.join(dir, 'handover.yaml'), 'utf8')).toBe('custom: true\n');
  });

  it('reads pyproject, composer and pom', () => {
    const a = tmp();
    fs.writeFileSync(path.join(a, 'pyproject.toml'), '[project]\nname = "my-api"\nversion = "0.3.0"\n');
    expect(detectRepoFacts(a, () => null)).toMatchObject({ productName: 'My Api', version: '0.3.0' });
    const b = tmp();
    fs.writeFileSync(path.join(b, 'composer.json'), JSON.stringify({ name: 'acme/shop', version: '1.2.0' }));
    expect(detectRepoFacts(b, () => null)).toMatchObject({ productName: 'Shop', version: '1.2.0' });
    const c = tmp();
    fs.writeFileSync(
      path.join(c, 'pom.xml'),
      '<project><parent><artifactId>p</artifactId><version>9</version></parent><artifactId>core-svc</artifactId><version>3.1.0</version><dependencies><dependency><artifactId>z</artifactId><version>1</version></dependency></dependencies></project>',
    );
    expect(detectRepoFacts(c, () => null)).toMatchObject({ productName: 'Core Svc', version: '3.1.0' });
  });
});

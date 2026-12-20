import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { CheckIssue } from '../src/check.js';
import { runCli, type CliIo } from '../src/commands.js';
import { loadManifest, loadPackage } from '../src/manifest.js';

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function createCaptureIo(): { io: CliIo; logs: string[]; warns: string[]; errors: string[] } {
  const logs: string[] = [];
  const warns: string[] = [];
  const errors: string[] = [];
  return {
    io: { log: (m) => logs.push(m), warn: (m) => warns.push(m), error: (m) => errors.push(m) },
    logs,
    warns,
    errors,
  };
}

function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

const DOCS_BASE = `locale: es
brand:
  primaryColor: "#1F4E79"
  font: Calibri
delivery:
  codePrefix: TEST
  product:
    name: "Sistema Demo"
    version: "1.0"
  source:
    repo: "../.."
    commit: "COMMIT"
    branch: main
  client:
    organization: "Cliente S.A."
  provider:
    name: "Equipo Dev"
    members: []
  dates:
    delivery: 2026-12-18
documents:
  - { type: manual-usuario, version: "1.0", status: draft }
`;

/** Git repo with docs/handover initialized and a valid manifest; returns the package dir. */
async function setupPackage(): Promise<string> {
  const repoDir = makeTempDir('handover-custom-');
  git(repoDir, 'init');
  git(repoDir, 'config', 'user.email', 'test@example.com');
  git(repoDir, 'config', 'user.name', 'Test User');
  fs.writeFileSync(path.join(repoDir, 'app.txt'), 'v1\n', 'utf8');
  git(repoDir, 'add', 'app.txt');
  git(repoDir, 'commit', '-m', 'Commit A');
  const commit = git(repoDir, 'rev-parse', 'HEAD');
  const pkgDir = path.join(repoDir, 'docs', 'handover');
  expect(await runCli(['init', '--dir', pkgDir], { io: createCaptureIo().io })).toBe(0);
  fs.writeFileSync(path.join(pkgDir, 'handover.yaml'), DOCS_BASE.replace('COMMIT', commit), 'utf8');
  return pkgDir;
}

async function newCustom(pkgDir: string, extra: string[] = ['--id', 'plan-capacitacion', '--title', 'Plan de capacitación', '--code', 'PC']) {
  const cap = createCaptureIo();
  const code = await runCli(['new', 'personalizado', ...extra, '--dir', pkgDir], { io: cap.io });
  return { code, ...cap };
}

afterEach(() => {
  while (tempDirs.length > 0) fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
});

describe('custom documents', () => {
  it('parses a manifest with a custom document and resolves it', () => {
    const dir = makeTempDir('handover-custom-parse-');
    const manifestPath = path.join(dir, 'handover.yaml');
    fs.writeFileSync(
      manifestPath,
      DOCS_BASE +
        '  - { type: personalizado, id: plan-capacitacion, title: "Plan de capacitación", code: PC, chapterPageBreak: false }\n',
      'utf8',
    );
    const manifest = loadManifest(manifestPath);
    expect(manifest.documents).toHaveLength(2);
    const pkg = loadPackage(dir);
    const doc = pkg.documents[1];
    expect(doc).toMatchObject({
      type: 'plan-capacitacion',
      code: 'TEST-PC-001',
      title: 'Plan de capacitación',
      chapterPageBreak: false,
      relDir: 'documents/plan-capacitacion',
    });
  });

  it('rejects invalid, reserved, duplicate and incomplete custom entries in the manifest', () => {
    const dir = makeTempDir('handover-custom-bad-');
    const manifestPath = path.join(dir, 'handover.yaml');
    const attempt = (line: string): string => {
      fs.writeFileSync(manifestPath, DOCS_BASE + line + '\n', 'utf8');
      try {
        loadManifest(manifestPath);
      } catch (err) {
        return (err as Error).message;
      }
      return '';
    };
    expect(attempt('  - { type: personalizado, title: X, code: PC }')).toContain('requiere "id"');
    expect(attempt('  - { type: personalizado, id: Plan_X, title: X, code: PC }')).toContain('no es válido');
    expect(attempt('  - { type: personalizado, id: manual-usuario, title: X, code: PC }')).toContain(
      'tipo de documento predefinido',
    );
    expect(attempt('  - { type: personalizado, id: abc, code: PC }')).toContain('requiere "title"');
    expect(attempt('  - { type: personalizado, id: abc, title: X }')).toContain('requiere "code"');
    expect(attempt('  - { type: personalizado, id: abc, title: X, code: pc }')).toContain('sigla');
    expect(attempt('  - { type: personalizado, id: abc, title: X, code: MU }')).toContain('ya la usa');
    expect(
      attempt(
        '  - { type: personalizado, id: abc, title: X, code: AB }\n  - { type: personalizado, id: abc, title: Y, code: AC }',
      ),
    ).toContain('duplicado');
    expect(attempt('  - { type: personalizado, id: abc, title: X, code: AB }')).toBe('');
  });

  it('"new personalizado" creates the manifest entry and the folder from the generic template', async () => {
    const pkgDir = await setupPackage();
    const res = await newCustom(pkgDir);
    expect(res.code, res.errors.join('\n')).toBe(0);

    const md = path.join(pkgDir, 'documents', 'plan-capacitacion', 'manual.md');
    expect(fs.existsSync(md)).toBe(true);
    expect(fs.readFileSync(md, 'utf8')).toContain('# {{doc.title}}');

    const yaml = fs.readFileSync(path.join(pkgDir, 'handover.yaml'), 'utf8');
    expect(yaml).toContain('type: personalizado');
    expect(yaml).toContain('id: plan-capacitacion');
    expect(loadPackage(pkgDir).documents.map((d) => d.type)).toEqual(['manual-usuario', 'plan-capacitacion']);

    // Running it again does not duplicate the entry.
    const again = await newCustom(pkgDir);
    expect(again.code).toBe(1);
    expect(again.errors.join('\n')).toContain('plan-capacitacion');
  });

  it('"new personalizado" reports clear errors for missing, invalid and colliding fields', async () => {
    const pkgDir = await setupPackage();

    const missing = await newCustom(pkgDir, []);
    expect(missing.code).toBe(1);
    expect(missing.errors.join('\n')).toContain('"id"');
    expect(missing.errors.join('\n')).toContain('"title"');
    expect(missing.errors.join('\n')).toContain('"code"');

    const bad = await newCustom(pkgDir, ['--id', 'Plan X', '--title', 'T', '--code', 'PC']);
    expect(bad.code).toBe(1);
    expect(bad.errors.join('\n')).toContain('no es válido');

    const reserved = await newCustom(pkgDir, ['--id', 'acta-entrega', '--title', 'T', '--code', 'PC']);
    expect(reserved.code).toBe(1);
    expect(reserved.errors.join('\n')).toContain('predefinido');

    expect((await newCustom(pkgDir)).code).toBe(0);
    const dupCode = await newCustom(pkgDir, ['--id', 'otro', '--title', 'Otro', '--code', 'PC']);
    expect(dupCode.code).toBe(1);
    expect(dupCode.errors.join('\n')).toContain('"PC"');
    expect(fs.existsSync(path.join(pkgDir, 'documents', 'otro'))).toBe(false);

    // Colliding with a built-in document sigla (manual-usuario -> MU) must be rejected before writing handover.yaml
    const beforeYaml = fs.readFileSync(path.join(pkgDir, 'handover.yaml'), 'utf8');
    const dupBuiltin = await newCustom(pkgDir, ['--id', 'mi-manual', '--title', 'Mi manual', '--code', 'MU']);
    expect(dupBuiltin.code).toBe(1);
    expect(dupBuiltin.errors.join('\n')).toContain('La sigla "MU" ya la usa otro documento');
    expect(fs.readFileSync(path.join(pkgDir, 'handover.yaml'), 'utf8')).toBe(beforeYaml);
    expect(fs.existsSync(path.join(pkgDir, 'documents', 'mi-manual'))).toBe(false);
  });

  it('detects duplicate siglas regardless of document order in handover.yaml', () => {
    const dir = makeTempDir('handover-custom-order-');
    const manifestPath = path.join(dir, 'handover.yaml');
    const yaml = DOCS_BASE.replace(
      '  - { type: manual-usuario, version: "1.0", status: draft }',
      [
        '  - { type: personalizado, id: primero, title: "Primero", code: MU }',
        '  - { type: manual-usuario, version: "1.0", status: draft }',
      ].join('\n'),
    );
    fs.writeFileSync(manifestPath, yaml, 'utf8');
    expect(() => loadManifest(manifestPath)).toThrowError(/La sigla "MU" ya la usa otro documento/);
  });

  it('"new personalizado" accepts --flag=value syntax including --chapter-page-break=false', async () => {
    const pkgDir = await setupPackage();
    const res = await newCustom(pkgDir, [
      '--id=plan-eq',
      '--title=Plan A=B',
      '--code=PE',
      '--chapter-page-break=false',
    ]);
    expect(res.code, res.errors.join('\n')).toBe(0);
    const pkg = loadPackage(pkgDir);
    const doc = pkg.documents.find((d) => d.type === 'plan-eq');
    expect(doc).toMatchObject({
      type: 'plan-eq',
      title: 'Plan A=B',
      code: 'TEST-PE-001',
      chapterPageBreak: false,
    });
  });

  it('builds "<code> <title> v<version>.docx", resolves {{docs.<id>.code}} and lists it in [[DOCUMENTOS]]', async () => {
    const pkgDir = await setupPackage();
    expect((await newCustom(pkgDir)).code).toBe(0);

    const userMd = path.join(pkgDir, 'documents', 'manual-usuario', 'manual.md');
    fs.appendFileSync(
      userMd,
      '\n## 99. Referencias cruzadas\n\nVer {{docs.plan-capacitacion.code}} ({{docs.plan-capacitacion.title}}).\n\n[[DOCUMENTOS]]\n',
      'utf8',
    );

    const lintIo = createCaptureIo();
    expect(await runCli(['lint', 'plan-capacitacion', '--dir', pkgDir], { io: lintIo.io })).toBe(0);
    expect(lintIo.errors).toEqual([]);

    const build = createCaptureIo();
    expect(await runCli(['build', 'plan-capacitacion', '--no-pdf', '--dir', pkgDir], { io: build.io }), build.errors.join('\n')).toBe(0);
    const outDir = path.join(pkgDir, 'documents', 'plan-capacitacion', 'dist');
    expect(fs.readdirSync(outDir)).toContain('TEST-PC-001 Plan de capacitación v1.0.docx');

    const all = createCaptureIo();
    expect(await runCli(['build', '--all', '--no-pdf', '--dir', pkgDir], { io: all.io }), all.errors.join('\n')).toBe(0);

    // Variable resolution in another document: render via a docx text dump.
    const JSZip = (await import('jszip')).default;
    const userOut = path.join(pkgDir, 'documents', 'manual-usuario', 'dist');
    const userDocx = fs.readdirSync(userOut).find((f) => f.startsWith('TEST-MU-001') && f.endsWith('.docx'));
    expect(userDocx).toBeDefined();
    const zip = await JSZip.loadAsync(fs.readFileSync(path.join(userOut, userDocx!)));
    const xml = (await zip.file('word/document.xml')!.async('string')).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    expect(xml).toContain('TEST-PC-001');
    expect(xml).toContain('Plan de capacitación');
  });

  it('check flags the custom document as stale after its manual.md changes', async () => {
    const pkgDir = await setupPackage();
    expect((await newCustom(pkgDir)).code).toBe(0);
    const all = createCaptureIo();
    expect(await runCli(['build', '--all', '--no-pdf', '--dir', pkgDir], { io: all.io }), all.errors.join('\n')).toBe(0);

    fs.appendFileSync(path.join(pkgDir, 'documents', 'plan-capacitacion', 'manual.md'), '\nCambio.\n', 'utf8');
    const chk = createCaptureIo();
    await runCli(['check', '--json', '--dir', pkgDir], { io: chk.io });
    const issues = JSON.parse(chk.logs.join('\n')) as CheckIssue[];
    expect(
      issues.some(
        (i) =>
          i.code === 'doc-stale' &&
          i.area === 'plan-capacitacion' &&
          i.message.includes('handover build plan-capacitacion'),
      ),
    ).toBe(true);
    expect(issues.some((i) => i.code === 'doc-stale' && i.area === 'manual-usuario')).toBe(false);
  });
});

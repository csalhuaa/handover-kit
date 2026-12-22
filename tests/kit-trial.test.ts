import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import YAML from 'yaml';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { runCli, type CliIo } from '../src/commands.js';
import { loadFindings } from '../src/findings.js';
import { findGuideTopic } from '../src/guide.js';
import { detectDeploymentVariant } from '../src/init-detect.js';
import { analyzeDocumentLayout } from '../src/layout.js';
import { loadPackage } from '../src/manifest.js';
import { groupNoisyWarnings } from '../src/manual/lint.js';
import { parseManual } from '../src/manual/parse.js';
import { renderDocx } from '../src/manual/render-docx.js';
import { resolveTemplateDir } from '../src/scaffold.js';
import { buildStateResponse } from '../src/ui/api/state.js';

const tmpDirs: string[] = [];
afterEach(() => {
  vi.restoreAllMocks();
  for (const d of tmpDirs.splice(0)) fs.rmSync(d, { recursive: true, force: true });
});

function capture(): { io: CliIo; out: string[] } {
  const out: string[] = [];
  const push = (m: string) => void out.push(m);
  return { io: { log: push, warn: push, error: push }, out };
}

function write(root: string, rel: string, text: string): void {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  fs.writeFileSync(path.join(root, rel), text, 'utf8');
}

async function repo(files: Record<string, string> = {}): Promise<{ root: string; pkg: string; run: (...args: string[]) => Promise<{ code: number; text: string }> }> {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'handover-trial-')));
  tmpDirs.push(root);
  for (const [rel, text] of Object.entries(files)) write(root, rel, text);
  const pkg = path.join(root, 'docs', 'handover');
  const run = async (...args: string[]) => {
    const c = capture();
    const code = await runCli([...args, '--dir', pkg], { io: c.io });
    return { code, text: c.out.join('\n') };
  };
  expect((await run('init')).code).toBe(0);
  return { root, pkg, run };
}

const ANDROID = { 'settings.gradle.kts': '', 'android/app/build.gradle.kts': 'plugins { id("com.android.application") }\n' };
const mdFiles = (pkg: string, doc = 'manual-despliegue') => fs.readdirSync(path.join(pkg, 'documents', doc)).filter((f) => f.endsWith('.md')).sort();
const serverFiles = fs.readdirSync(resolveTemplateDir('manual-despliegue')).sort();
const mobileFiles = fs.readdirSync(resolveTemplateDir('manual-despliegue-movil')).sort();

describe('deployment manual variant', () => {
  it('is mobile for an Android app without a server', async () => {
    const { root } = await repo(ANDROID);
    expect(detectDeploymentVariant(root)).toBe('movil');
    write(root, 'infra/docker-compose.yml', 'services: {}\n');
    expect(detectDeploymentVariant(root)).toBe('servidor');
    expect(detectDeploymentVariant(root, true)).toBe('servidor');
    const plain = await repo({ 'build.gradle.kts': 'plugins { id("com.android.application") apply false }\n' });
    expect(detectDeploymentVariant(plain.root)).toBe('servidor');
    expect(detectDeploymentVariant(plain.root, true)).toBe('movil');
  });

  it('new creates the detected variant, which lints without errors and counts as unwritten', async () => {
    const { pkg, run } = await repo(ANDROID);
    expect((await run('new', 'manual-despliegue')).code).toBe(0);
    expect(mdFiles(pkg)).toEqual(mobileFiles);
    const lint = await run('lint', 'manual-despliegue');
    expect(lint.code).toBe(0);
    expect(lint.text).not.toMatch(/broken-reference|procedure-missing-block|heading-numbering/);
    const none = { issues: [], errors: 0, warnings: 0 };
    const state = await buildStateResponse({ pkg: loadPackage(pkg), repoDir: path.resolve(pkg, '../..'), normalCheck: none, finalCheck: none, inbox: { items: [] } as never });
    expect(state.folios.find((f) => f.type === 'manual-despliegue')?.content).toBe('template');
  });

  it('switches an unwritten manual and refuses a written one', async () => {
    const { pkg, run } = await repo();
    expect((await run('new', 'manual-despliegue')).code).toBe(0);
    expect(mdFiles(pkg)).toEqual(serverFiles);
    expect((await run('new', 'manual-despliegue', '--variant', 'movil')).code).toBe(0);
    expect(mdFiles(pkg)).toEqual(mobileFiles);
    // Without the override a second run keeps the variant the folder has.
    expect((await run('new', 'manual-despliegue')).code).toBe(0);
    expect(mdFiles(pkg)).toEqual(mobileFiles);

    const chapter = path.join(pkg, 'documents', 'manual-despliegue', mobileFiles[1]);
    fs.appendFileSync(chapter, '\nTexto propio.\n');
    const refused = await run('new', 'manual-despliegue', '--variant', 'servidor');
    expect(refused.code).toBe(1);
    expect(refused.text).toContain('ya tiene texto propio');
    expect(mdFiles(pkg)).toEqual(mobileFiles);
    expect(fs.readFileSync(chapter, 'utf8')).toContain('Texto propio.');

    expect((await run('new', 'acta-entrega', '--variant', 'movil')).code).toBe(1);
    expect((await run('new', 'manual-despliegue', '--variant', 'web')).code).toBe(1);
  });

  it('does not assert that a restore was tested', () => {
    for (const dir of ['manual-despliegue', 'manual-despliegue-movil']) {
      for (const f of fs.readdirSync(resolveTemplateDir(dir))) {
        expect(fs.readFileSync(path.join(resolveTemplateDir(dir), f), 'utf8')).not.toContain('procedimiento probado');
      }
    }
  });
});

describe('check on a fresh package', () => {
  it('summarizes unwritten documents, keeps the JSON detail and asks for findings.yaml', async () => {
    const { pkg, run } = await repo();
    expect((await run('new', 'acta-entrega')).code).toBe(0);
    const json = JSON.parse((await run('check', '--json')).text) as Array<{ code: string; document: string }>;
    const holes = json.filter((i) => i.code === 'template-placeholder' && i.document === 'acta-entrega').length;
    expect(holes).toBeGreaterThan(3);
    expect(json.some((i) => i.code === 'findings-missing' && i.document === 'acta-entrega')).toBe(true);

    for (const extra of [[], ['--verbose']]) {
      const { text } = await run('check', ...extra);
      expect(text).toContain(`sin escribir: ${holes} huecos de la plantilla`);
      expect(text).toContain('2 documentos sin escribir.');
      expect(text).not.toMatch(/acta-entrega\/manual\.md:\d+ \[template-placeholder\]/);
    }
    // --final keeps one error per placeholder.
    expect((await run('check', '--final')).text).toMatch(/\[error\] documents\/acta-entrega\/manual\.md:\d+ \[template-placeholder\]/);

    write(pkg, 'findings.yaml', '[]\n');
    expect((await run('check', '--json')).text).not.toContain('findings-missing');
  });

  it('build names the document of each list of warnings', async () => {
    const { run } = await repo();
    expect((await run('new', 'manual-despliegue')).code).toBe(0);
    const built = await run('build', 'manual-despliegue', '--no-pdf');
    expect(built.text).toContain('manual-despliegue · Avisos (');
  });

  it('context run inside the package folder does not double the path', async () => {
    const { pkg } = await repo();
    vi.spyOn(process, 'cwd').mockReturnValue(pkg);
    const c = capture();
    await runCli(['context'], { io: c.io });
    expect(c.out.join('\n').replaceAll('\\', '/')).not.toContain('docs/handover/docs/handover');
    expect(loadPackage(pkg).mode).toBe('manifest');
  });
});

describe('grouped warnings', () => {
  const marker = (file: string, line: number) => ({
    code: 'pending-verification',
    level: 'warning' as const,
    file,
    line,
    message: `Paso por verificar: "[por verificar: x]".`,
  });

  it('names every file of the group and shows all when only one would be hidden', () => {
    const [group] = groupNoisyWarnings(
      [...[1, 2, 3].map((l) => marker('documents/a/01-a.md', l)), ...[4, 5, 6].map((l) => marker('documents/a/02-b.md', l))],
      'es',
    );
    expect(group.file).toBe('documents/a/01-a.md, 02-b.md');
    expect(group.message).toContain('línea 6');
    expect(group.message).not.toContain('primeros');
    expect(group.message).not.toContain('--verbose');
  });
});

describe('layout', () => {
  it('does not flag a full commit hash in a narrow cell, but flags another long token', async () => {
    const { pkg } = await repo();
    const config = loadPackage(pkg).config;
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'handover-trial-'));
    tmpDirs.push(dir);
    const report = async (token: string) => {
      const header = '| A | B | C | D | E | F |\n|---|---|---|---|---|---|\n';
      const md = `# M\n\n## 1. Uno\n\nTabla: T\n${header}| ${token} | texto largo de relleno | texto largo de relleno | texto largo de relleno | texto largo de relleno | texto largo de relleno |\n`;
      const docxPath = path.join(dir, 'm.docx');
      fs.writeFileSync(docxPath, await renderDocx({ manual: parseManual(md), config, manualDir: dir, configDir: dir }));
      const result = await analyzeDocumentLayout({ document: 'm', docxPath, docxRelPath: 'm.docx', locale: 'es', isPdftotextAvailable: () => false });
      return result.issues.filter((i) => i.rule === 'layout-cell-overflow');
    };
    expect(await report('a1b2c3d4e5f6a7b8c9d0a1b2c3d4e5f6a7b8c9d0')).toEqual([]);
    expect(await report('zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz')).toHaveLength(1);
  });
});

describe('guides', () => {
  it('has a findings guide whose example is a valid findings.yaml', () => {
    const body = findGuideTopic('findings')!.body;
    const example = /```yaml\r?\n([\s\S]*?)```/.exec(body)![1];
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'handover-trial-'));
    tmpDirs.push(dir);
    write(dir, 'findings.yaml', example);
    expect(loadFindings(path.join(dir, 'findings.yaml'))).toHaveLength(2);
    expect((YAML.parse(example) as unknown[]).length).toBe(2);
  });
});

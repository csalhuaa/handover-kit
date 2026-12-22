import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { runCli, type CliIo } from '../src/commands.js';

const tempDirs: string[] = [];

function makeTempDir(prefix = 'handover-cli-'): string {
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

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('CLI commands', () => {
  it('init creates expected files and never overwrites existing ones', async () => {
    const dir = makeTempDir();
    const first = createCaptureIo();

    const code1 = await runCli(['init', '--dir', dir], { io: first.io });
    expect(code1).toBe(0);

    const configPath = path.join(dir, 'handover.yaml');
    const gitignorePath = path.join(dir, '.gitignore');
    const manualPath = path.join(dir, 'documents', 'manual-usuario', 'manual.md');
    const assetsDir = path.join(dir, 'documents', 'manual-usuario', 'assets');
    const loginPath = path.join(dir, 'documents', 'manual-usuario', 'captures', '_login.capture.mjs');
    const examplePath = path.join(dir, 'documents', 'manual-usuario', 'captures', 'ejemplo.capture.mjs.example');
    const staticPath = path.join(dir, 'documents', 'manual-usuario', 'captures', 'static.txt');

    expect(fs.existsSync(configPath)).toBe(true);
    expect(fs.readFileSync(configPath, 'utf8')).toMatch(/commit:\s+"<commit>"/);
    expect(fs.existsSync(gitignorePath)).toBe(true);
    expect(fs.readFileSync(gitignorePath, 'utf8')).toContain('documents/*/dist/');
    expect(fs.existsSync(manualPath)).toBe(true);
    expect(fs.existsSync(assetsDir)).toBe(true);
    expect(fs.existsSync(loginPath)).toBe(true);
    expect(fs.existsSync(examplePath)).toBe(true);
    expect(fs.existsSync(staticPath)).toBe(true);

    const exampleContent = fs.readFileSync(examplePath, 'utf8');
    expect(exampleContent).toContain('login(page, { user, password })');
    expect(exampleContent).toContain('role:');
    expect(exampleContent).toContain('before(page)');
    expect(exampleContent).toContain('clip: { locator:');
    expect(exampleContent).toContain('padding:');
    expect(exampleContent).toContain('mask:');
    expect(exampleContent).toContain('waitMs:');

    // Customize manual.md, .gitignore, and example recipe and re-run init
    fs.writeFileSync(manualPath, '# Custom content\n', 'utf8');
    fs.writeFileSync(gitignorePath, '# Custom gitignore\n', 'utf8');
    fs.writeFileSync(examplePath, '// Custom example\n', 'utf8');
    const second = createCaptureIo();
    const code2 = await runCli(['init', '--dir', dir], { io: second.io });
    expect(code2).toBe(0);
    expect(fs.readFileSync(manualPath, 'utf8')).toBe('# Custom content\n');
    expect(fs.readFileSync(gitignorePath, 'utf8')).toBe('# Custom gitignore\n');
    expect(fs.readFileSync(examplePath, 'utf8')).toBe('// Custom example\n');
    expect(second.logs.some((l) => l.includes('Omitido'))).toBe(true);
  });

  it('fresh init template has cover metadata placeholders warned by lint with 0 errors', async () => {
    const dir = makeTempDir();
    expect(await runCli(['init', '--dir', dir], { io: createCaptureIo().io })).toBe(0);

    const lintIo = createCaptureIo();
    const code = await runCli(['lint', '--dir', dir], { io: lintIo.io });

    expect(code).toBe(0);
    expect(lintIo.errors).toEqual([]);
    expect(lintIo.warns.some((w) => w.includes('template-placeholder'))).toBe(true);
    expect(lintIo.logs.some((l) => l.includes('0 errores'))).toBe(true);
  });

  it('lint groups template-placeholder and unresolved-marker warnings per file unless --verbose is passed', async () => {
    const dir = makeTempDir();
    expect(await runCli(['init', '--dir', dir], { io: createCaptureIo().io })).toBe(0);
    expect(await runCli(['new', 'manual-despliegue', '--dir', dir], { io: createCaptureIo().io })).toBe(0);
    expect(await runCli(['new', 'informe-verificacion', '--dir', dir], { io: createCaptureIo().io })).toBe(0);
    expect(await runCli(['new', 'acta-entrega', '--dir', dir], { io: createCaptureIo().io })).toBe(0);

    // Add repeated [por confirmar] markers in one file to verify unresolved-marker grouping too
    const partPath = path.join(dir, 'documents', 'manual-despliegue', '02-configuracion.md');
    fs.appendFileSync(
      partPath,
      '\nNota [por confirmar] A.\nNota [por confirmar] B.\nNota [por confirmar] C.\nNota [por confirmar] D.\n',
      'utf8',
    );

    const groupedIo = createCaptureIo();
    expect(await runCli(['lint', 'manual-despliegue', '--dir', dir], { io: groupedIo.io })).toBe(0);
    const tpGrouped = groupedIo.warns.filter((w) => w.includes('[template-placeholder]'));
    const umGrouped = groupedIo.warns.filter((w) => w.includes('[unresolved-marker]'));
    // At most one template-placeholder warning per file (5 multi-occurrence files are grouped; 00-portada.md has 1 from {{product.name}})
    expect(tpGrouped).toHaveLength(6);
    const tpMulti = tpGrouped.filter((w) => !w.includes('00-portada.md'));
    expect(tpMulti).toHaveLength(5);
    expect(tpMulti.every((w) => w.includes('--verbose'))).toBe(true);
    expect(tpMulti.every((w) => /marcadores de plantilla sin completar/.test(w))).toBe(true);
    expect(umGrouped).toHaveLength(1);
    expect(umGrouped[0]).toContain('4 marcadores que no dicen qué falta');
    // All four fit in the line, so there is nothing left for --verbose to show.
    expect(umGrouped[0].match(/línea /g)).toHaveLength(4);
    expect(umGrouped[0]).not.toContain('--verbose');

    const verboseIo = createCaptureIo();
    expect(
      await runCli(['lint', 'manual-despliegue', '--verbose', '--dir', dir], { io: verboseIo.io }),
    ).toBe(0);
    expect(verboseIo.warns.filter((w) => w.includes('[template-placeholder]')).length).toBeGreaterThan(20);
    expect(verboseIo.warns.filter((w) => w.includes('[unresolved-marker]'))).toHaveLength(4);
  });

  it('build succeeds on fresh init template with mocked PDF converter and localized output', async () => {
    const dir = makeTempDir();
    const initIo = createCaptureIo();
    expect(await runCli(['init', '--dir', dir], { io: initIo.io })).toBe(0);

    const convertPdf = vi.fn(async (_docx: string, pdfPath: string) => {
      fs.writeFileSync(pdfPath, '%PDF-1.4\n', 'utf8');
      return { method: 'libreoffice' as const, fieldsUpdated: false, message: 'raw english' };
    });

    const buildIo = createCaptureIo();
    const code = await runCli(['build', '--dir', dir], {
      io: buildIo.io,
      convertPdf,
    });

    expect(code).toBe(0);
    expect(convertPdf).toHaveBeenCalledTimes(1);
    expect(
      fs.existsSync(
        path.join(
          dir,
          'documents',
          'manual-usuario',
          'dist',
          'PREFIJO-MU-001 Manual de usuario v1.0.docx',
        ),
      ),
    ).toBe(true);
    expect(buildIo.logs.some((l) => l.includes('[PDF:libreoffice]') && l.includes('LibreOffice'))).toBe(true);
    // Localized Spanish message, not raw English from convert.ts
    expect(buildIo.logs.some((l) => l.includes('Aviso:'))).toBe(true);
  });

  it('build prints the converter explanation when no PDF was produced', async () => {
    const dir = makeTempDir();
    expect(await runCli(['init', '--dir', dir], { io: createCaptureIo().io })).toBe(0);
    const convertPdf = vi.fn(async () => ({
      method: 'none' as const,
      fieldsUpdated: false,
      message: 'pdf.engine: docker requires pdf.image in handover.yaml',
    }));
    const buildIo = createCaptureIo();
    expect(await runCli(['build', '--dir', dir], { io: buildIo.io, convertPdf })).toBe(0);
    expect(buildIo.warns.join('\n')).toContain('pdf.engine: docker requires pdf.image');
  });

  it('build aborts when lint finds errors and does not write manual.docx', async () => {
    const dir = makeTempDir();
    const initIo = createCaptureIo();
    expect(await runCli(['init', '--dir', dir], { io: initIo.io })).toBe(0);

    // Introduce a lint error (table without caption)
    const manualPath = path.join(dir, 'documents', 'manual-usuario', 'manual.md');
    fs.appendFileSync(manualPath, '\n| A | B |\n|---|---|\n| 1 | 2 |\n', 'utf8');

    const convertPdf = vi.fn();
    const buildIo = createCaptureIo();
    const code = await runCli(['build', '--dir', dir], {
      io: buildIo.io,
      convertPdf,
    });

    expect(code).toBe(1);
    expect(convertPdf).not.toHaveBeenCalled();
    expect(
      fs.existsSync(
        path.join(
          dir,
          'documents',
          'manual-usuario',
          'dist',
          'PREFIJO-MU-001 Manual de usuario v1.0.docx',
        ),
      ),
    ).toBe(false);
    expect(buildIo.errors.some((e) => e.includes('table-missing-caption'))).toBe(true);
  });

  it('build succeeds when only procedure-missing-block warnings exist', async () => {
    const dir = makeTempDir();
    expect(await runCli(['init', '--dir', dir], { io: createCaptureIo().io })).toBe(0);

    const manualPath = path.join(dir, 'documents', 'manual-usuario', 'manual.md');
    fs.appendFileSync(
      manualPath,
      '\n#### 3.1.2 Procedimiento incompleto\n\n**Pasos:**\n\n1. Haga clic en «Aceptar».\n',
      'utf8',
    );

    const buildIo = createCaptureIo();
    const code = await runCli(['build', '--dir', dir, '--no-pdf'], { io: buildIo.io });

    expect(code).toBe(0);
    expect(
      fs.existsSync(
        path.join(
          dir,
          'documents',
          'manual-usuario',
          'dist',
          'PREFIJO-MU-001 Manual de usuario v1.0.docx',
        ),
      ),
    ).toBe(true);
    expect(buildIo.warns.some((w) => w.includes('Avisos de lint:'))).toBe(true);
    expect(buildIo.warns.some((w) => w.includes('Avisos ('))).toBe(true);
    expect(buildIo.warns.some((w) => w.includes('[procedure-missing-block]'))).toBe(true);

    const lintIo = createCaptureIo();
    expect(await runCli(['lint', '--dir', dir], { io: lintIo.io })).toBe(0);
    const lintCountMatch = /0 errores, (\d+) avisos/.exec(lintIo.logs.join('\n'));
    const buildCountMatch = /Avisos de lint: (\d+)\./.exec(buildIo.warns.join('\n'));
    expect(buildCountMatch?.[1]).toBe(lintCountMatch?.[1]);
  });

  it('lint --refs prints each numeric reference with file:line and resolved target', async () => {
    const dir = makeTempDir();
    expect(await runCli(['init', '--dir', dir], { io: createCaptureIo().io })).toBe(0);

    const manualPath = path.join(dir, 'documents', 'manual-usuario', 'manual.md');
    fs.appendFileSync(
      manualPath,
      '\nConsulte la sección 1.5, la tabla 1 y la tabla 99.\n',
      'utf8',
    );

    const lintIo = createCaptureIo();
    const code = await runCli(['lint', '--dir', dir, '--refs'], { io: lintIo.io });

    expect(code).toBe(0);
    expect(lintIo.logs.some((l) => l.includes('sección 1.5 -> 1.5 Convenciones de este manual'))).toBe(true);
    expect(lintIo.logs.some((l) => l.includes('tabla 1 -> Documentos relacionados'))).toBe(true);
    expect(lintIo.logs.some((l) => l.includes('tabla 99 -> (no encontrada)'))).toBe(true);
  });

  it('status smoke test reports chapters, procedures, figures, tables, lint, recipes, and build date', async () => {
    const dir = makeTempDir();
    await runCli(['init', '--dir', dir], { io: createCaptureIo().io });

    const beforeIo = createCaptureIo();
    const codeBefore = await runCli(['status', '--dir', dir], { io: beforeIo.io });
    expect(codeBefore).toBe(0);
    expect(beforeIo.logs.some((l) => l.includes('Capítulos obligatorios:'))).toBe(true);
    expect(beforeIo.logs.some((l) => l.includes('Procedimientos: 1'))).toBe(true);
    expect(beforeIo.logs.some((l) => l.includes('sin compilar'))).toBe(true);

    // Build with --no-pdf and check status again
    await runCli(['build', '--dir', dir, '--no-pdf'], { io: createCaptureIo().io });
    const afterIo = createCaptureIo();
    const codeAfter = await runCli(['status', '--dir', dir], { io: afterIo.io });
    expect(codeAfter).toBe(0);
    expect(afterIo.logs.some((l) => l.includes('sin compilar'))).toBe(false);
  });

  it('recapture reports error when app.baseUrl is missing and returns exit 1 on failed shots', async () => {
    const dir = makeTempDir();
    fs.writeFileSync(
      path.join(dir, 'handover.config.yaml'),
      'locale: en\norganization: "Demo"\n',
      'utf8',
    );

    const noUrlIo = createCaptureIo();
    expect(await runCli(['recapture', '--dir', dir], { io: noUrlIo.io })).toBe(1);
    expect(noUrlIo.errors.some((e) => e.includes('app.baseUrl'))).toBe(true);

    fs.writeFileSync(
      path.join(dir, 'handover.config.yaml'),
      'locale: en\norganization: "Demo"\napp:\n  baseUrl: http://localhost:3000\n',
      'utf8',
    );

    const mockRecapture = vi.fn(async () => ({
      captured: ['home'],
      failed: [{ name: 'broken', error: 'timeout' }],
    }));

    const failIo = createCaptureIo();
    const code = await runCli(['recapture', '--dir', dir, '--only', '*', '--headed'], {
      io: failIo.io,
      recapture: mockRecapture,
    });
    expect(code).toBe(1);
    expect(mockRecapture).toHaveBeenCalledWith(
      expect.objectContaining({ only: '*', headless: false }),
    );
    expect(failIo.logs.some((l) => l.includes('Captured (1):'))).toBe(true);
    expect(failIo.errors.some((e) => e.includes('Failed (1):'))).toBe(true);
  });
});

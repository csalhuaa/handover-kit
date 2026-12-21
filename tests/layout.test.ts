import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import { PNG } from 'pngjs';
import { afterEach, describe, expect, it } from 'vitest';
import { runCli, type CliIo } from '../src/commands.js';
import type { HandoverConfig } from '../src/config.js';
import { analyzeDocumentLayout, analyzePdfText } from '../src/layout.js';
import { getDocumentOutputFilename, loadPackage } from '../src/manifest.js';
import { parseManual } from '../src/manual/parse.js';
import { renderDocx } from '../src/manual/render-docx.js';

const tempDirs: string[] = [];

function makeTempDir(prefix = 'handover-layout-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function makePng(width: number, height: number): Buffer {
  const png = new PNG({ width, height });
  for (let i = 0; i < png.data.length; i += 4) {
    png.data[i] = 31;
    png.data[i + 1] = 78;
    png.data[i + 2] = 121;
    png.data[i + 3] = 255;
  }
  return PNG.sync.write(png);
}

function baseConfig(overrides?: Partial<HandoverConfig>): HandoverConfig {
  return {
    locale: 'es',
    organization: 'Org Demo',
    author: 'Equipo QA',
    brand: {
      primaryColor: '#1F4E79',
      font: 'Calibri',
    },
    app: {
      viewport: { width: 1366, height: 800 },
      roles: [],
    },
    ...overrides,
  };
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

async function patchDocxXml(docxPath: string, transform: (xml: string) => string): Promise<void> {
  const zip = await JSZip.loadAsync(fs.readFileSync(docxPath));
  const docXml = await zip.file('word/document.xml')!.async('string');
  zip.file('word/document.xml', transform(docXml));
  fs.writeFileSync(docxPath, await zip.generateAsync({ type: 'nodebuffer' }));
}

async function writeNarrowReferenceDoc(targetPath: string): Promise<void> {
  const zip = new JSZip();
  zip.file(
    'word/styles.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
  <w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/></w:style>
</w:styles>`,
  );
  // 15 cm wide page with 2 cm left/right margins => 11 cm usable text width
  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p/>
    <w:sectPr>
      <w:pgSz w:w="8504" w:h="11906"/>
      <w:pgMar w:top="1134" w:bottom="1134" w:left="1134" w:right="1134"/>
    </w:sectPr>
  </w:body>
</w:document>`,
  );
  fs.writeFileSync(targetPath, await zip.generateAsync({ type: 'nodebuffer' }));
}

function initGitRepo(rootDir: string): string {
  const run = (...args: string[]) =>
    execFileSync('git', args, { cwd: rootDir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  run('init');
  run('config', 'user.email', 'test@example.com');
  run('config', 'user.name', 'Test User');
  fs.writeFileSync(path.join(rootDir, 'app.txt'), 'v1\n', 'utf8');
  run('add', 'app.txt');
  run('commit', '-m', 'init');
  return run('rev-parse', 'HEAD');
}

afterEach(() => {
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe('layout checks', () => {
  it('flags wide table, overflowing unbreakable token, huge image, and tiny image on rendered docx (and ignores 4 cm cover logo)', async () => {
    const dir = makeTempDir();
    const assetsDir = path.join(dir, 'assets');
    fs.mkdirSync(assetsDir, { recursive: true });
    fs.writeFileSync(path.join(assetsDir, 'logo.png'), makePng(400, 100));
    fs.writeFileSync(path.join(assetsDir, 'tiny.png'), makePng(120, 80)); // scales to ~1.45 cm wide (< 4 cm)
    fs.writeFileSync(path.join(assetsDir, 'huge.png'), makePng(1280, 720));

    const md = `# Manual Demo
# Subtítulo

**Versión:** 1.0

## 1. Tablas y figuras

### 1.1 Tabla ancha

Tabla: Parámetros de prueba

| ColA | ColB | ColC |
|---|---|---|
| valor | supercalifragilisticexpialidocioustokenwithoutanybreaks | ok |

![Logo pequeño](assets/tiny.png)

![Diagrama grande](assets/huge.png)
`;

    const parsed = parseManual(md);
    const config = baseConfig({ brand: { primaryColor: '#1F4E79', font: 'Calibri', logo: 'assets/logo.png' } });
    const docxPath = path.join(dir, 'manual.docx');
    const buf = await renderDocx({ manual: parsed, config, manualDir: dir, configDir: dir });
    fs.writeFileSync(docxPath, buf);

    // Widen the data table grid beyond 16 cm text width, and enlarge huge.png extent beyond text area
    await patchDocxXml(docxPath, (xml) => {
      let patched = xml.replace(
        /<w:tblGrid>(?:<w:gridCol w:w="\d+"\/>){3}<\/w:tblGrid>/,
        '<w:tblGrid><w:gridCol w:w="4000"/><w:gridCol w:w="4000"/><w:gridCol w:w="4000"/></w:tblGrid>',
      );
      patched = patched.replace(
        /(<wp:extent cx=")(\d+)(" cy=")(\d+)("\/>[\s\S]{0,400}?descr="Diagrama grande")/,
        '$17200000$34000000$5', // 20 cm × 11.1 cm > 16 cm text width
      );
      return patched;
    });

    const report = await analyzeDocumentLayout({
      document: 'manual-usuario',
      docxPath,
      docxRelPath: 'documents/manual-usuario/dist/manual.docx',
      headings: parsed.blocks
        .filter((b): b is Extract<typeof b, { type: 'heading' }> => b.type === 'heading')
        .map((b) => ({ level: b.level, text: b.text })),
      locale: 'es',
    });

    const rules = report.issues.map((i) => i.rule);
    expect(rules).toContain('layout-table-wide');
    expect(rules).toContain('layout-cell-overflow');
    expect(rules).toContain('layout-image-overflow');
    expect(rules).toContain('layout-image-small');
    // Cover logo (4 cm) must NOT trigger a second layout-image-small warning
    expect(report.issues.filter((i) => i.rule === 'layout-image-small')).toHaveLength(1);
    expect(report.issues.every((i) => i.severity === 'warning' || i.severity === 'info')).toBe(true);
    // No PDF provided -> skipped message explains why
    expect(report.skipped.some((s) => /PDF/i.test(s))).toBe(true);
    // Without PDF, section fallback is populated
    expect(report.issues.some((i) => i.section === '1.1')).toBe(true);
  });

  it('uses page width and margins from a client reference doc sectPr', async () => {
    const dir = makeTempDir();
    const refPath = path.join(dir, 'plantilla.docx');
    await writeNarrowReferenceDoc(refPath);

    const md = `# Manual Ref
# Subtítulo

## 1. Sección

Tabla: Tabla cliente

| A | B |
|---|---|
| uno | dos |
`;
    const parsed = parseManual(md);
    const config = baseConfig({
      brand: { primaryColor: '#1F4E79', font: 'Calibri', referenceDoc: 'plantilla.docx' },
    });
    const docxPath = path.join(dir, 'ref.docx');
    fs.writeFileSync(docxPath, await renderDocx({ manual: parsed, config, manualDir: dir, configDir: dir }));

    // Force table to 13 cm (fits A4 16 cm, but exceeds reference doc 11 cm!)
    await patchDocxXml(docxPath, (xml) =>
      xml.replace(
        /<w:tblGrid>(?:<w:gridCol w:w="\d+"\/>){2}<\/w:tblGrid>/,
        '<w:tblGrid><w:gridCol w:w="3685"/><w:gridCol w:w="3685"/></w:tblGrid>',
      ),
    );

    const report = await analyzeDocumentLayout({
      document: 'manual-usuario',
      docxPath,
      docxRelPath: 'ref.docx',
      locale: 'es',
    });

    const wide = report.issues.find((i) => i.rule === 'layout-table-wide');
    expect(wide).toBeDefined();
    expect(wide!.detail).toContain('11 cm');
  });

  it('detects orphan heading, sparse page (skipping cover/TOC/before chapter), and long split table from PDF text fixture', () => {
    const bodyLines = (prefix: string, n: number) =>
      Array.from({ length: n }, (_, i) => `${prefix} línea ${i + 1}`).join('\n');

    const pdfText = [
      // Page 1: cover (ignored)
      'Sistema Demo\nManual de usuario\nPágina 1',
      // Page 2: TOC (ignored)
      'Contenido\n1. Introducción .................. 3\n2. Operación ..................... 5\nPágina 2',
      // Page 3: orphan heading at bottom (before running footer)
      `${bodyLines('Intro', 20)}\n1.2 Configuración inicial\nPágina 3`,
      // Page 4: sparse page BEFORE chapter 2 (intentional break -> NOT flagged)
      'Continuación breve.\nPágina 4',
      // Page 5: chapter 2 + sparse mid-chapter page next
      `2. Operación\n${bodyLines('Operación', 22)}\nPágina 5`,
      // Page 6: sparse page NOT before a chapter -> FLAGGED
      'Solo una línea suelta.\nPágina 6',
      // Pages 7, 8, 9: long table header repeated on 3 consecutive full pages -> INFO
      `Tabla 1. Catálogo\nCódigo   Nombre   Descripción\n${bodyLines('Fila7', 10)}\nPágina 7`,
      `Código   Nombre   Descripción\n${bodyLines('Fila8', 10)}\nPágina 8`,
      `Código   Nombre   Descripción\n${bodyLines('Fila9', 10)}\nPágina 9`,
    ].join('\f') + '\f';

    const headings = [
      { level: 1, text: '1. Introducción' },
      { level: 2, text: '1.2 Configuración inicial' },
      { level: 1, text: '2. Operación' },
    ];
    const tables = [
      {
        index: 1,
        headerCells: ['Código', 'Nombre', 'Descripción'],
        rowCount: 8,
        section: '2',
        widthCm: 15,
        textWidthCm: 16,
        overflowTokens: [],
        caption: 'Tabla 1. Catálogo',
        isLayoutOnly: false,
      },
    ];

    const { issues } = analyzePdfText(pdfText, headings, tables, 'manual-usuario', 'manual.pdf', 'es');

    const orphan = issues.find((i) => i.rule === 'layout-orphan-heading');
    expect(orphan).toBeDefined();
    expect(orphan!.page).toBe(3);
    expect(orphan!.severity).toBe('warning');

    const sparse = issues.filter((i) => i.rule === 'layout-sparse-page');
    expect(sparse.map((i) => i.page)).toEqual([6]);
    expect(sparse[0].severity).toBe('warning');

    const longTable = issues.find((i) => i.rule === 'layout-long-table');
    expect(longTable).toBeDefined();
    expect(longTable!.page).toBe(7);
    expect(longTable!.severity).toBe('info');
    expect(longTable!.detail).toContain('7–9');
  });

  it('does not flag a page of screenshots as sparse (image pages from pdfimages, or a figure caption)', () => {
    const bodyLines = (prefix: string, n: number) =>
      Array.from({ length: n }, (_, i) => `${prefix} línea ${i + 1}`).join('\n');
    const pdfText = [
      'Sistema Demo\nManual de usuario\nPágina 1',
      `1. Uso\n${bodyLines('Uso', 22)}\nPágina 2`,
      // Page 3: two screenshots, only their captions as text (like a real user manual page).
      'Figura 3. Catálogo con buscador\nFigura 4. Diálogo de orden\nPágina 3',
      // Page 4: one image without caption text: only pdfimages knows it is there.
      'Página 4',
      // Page 5: really almost empty.
      'Solo una línea suelta.\nPágina 5',
      `${bodyLines('Más', 22)}\nPágina 6`,
    ].join('\f') + '\f';
    const headings = [{ level: 1, text: '1. Uso' }];

    const withImages = analyzePdfText(pdfText, headings, [], 'manual-usuario', 'manual.pdf', 'es', new Set([3, 4]));
    expect(withImages.issues.filter((i) => i.rule === 'layout-sparse-page').map((i) => i.page)).toEqual([5]);

    // Without pdfimages, the figure caption still protects page 3; page 4 cannot be told apart from an empty page.
    const noImages = analyzePdfText(pdfText, headings, [], 'manual-usuario', 'manual.pdf', 'es', null);
    expect(noImages.issues.filter((i) => i.rule === 'layout-sparse-page').map((i) => i.page)).toEqual([4, 5]);
  });

  it('skips PDF checks with an info line when pdftotext is missing', async () => {
    const dir = makeTempDir();
    const md = '# Manual\n# Sub\n\n## 1. Inicio\n\nTexto normal.\n';
    const parsed = parseManual(md);
    const docxPath = path.join(dir, 'doc.docx');
    const pdfPath = path.join(dir, 'doc.pdf');
    fs.writeFileSync(docxPath, await renderDocx({ manual: parsed, config: baseConfig(), manualDir: dir, configDir: dir }));
    fs.writeFileSync(pdfPath, '%PDF-1.4 fake');

    const report = await analyzeDocumentLayout({
      document: 'manual-usuario',
      docxPath,
      docxRelPath: 'doc.docx',
      pdfPath,
      pdfRelPath: 'doc.pdf',
      locale: 'en',
      isPdftotextAvailable: () => false,
    });

    expect(report.skipped).toHaveLength(1);
    expect(report.skipped[0]).toMatch(/pdftotext/i);
  });
});

describe('check --layout, --brief, and --json CLI', () => {
  it('supports --layout (human and --json), --brief, and --json aliases while keeping legacy fields', async () => {
    const repoDir = makeTempDir('handover-cli-layout-');
    const commit = initGitRepo(repoDir);
    const pkgDir = path.join(repoDir, 'docs', 'handover');
    const docDir = path.join(pkgDir, 'documents', 'informe-verificacion');
    const assetsDir = path.join(docDir, 'assets');
    const distDir = path.join(docDir, 'dist');
    fs.mkdirSync(assetsDir, { recursive: true });
    fs.mkdirSync(distDir, { recursive: true });
    fs.writeFileSync(path.join(assetsDir, 'tiny.png'), makePng(100, 80));

    fs.writeFileSync(
      path.join(pkgDir, 'handover.yaml'),
      `locale: es
brand:
  primaryColor: "#1F4E79"
  font: Calibri
delivery:
  codePrefix: TEST
  product: { name: "Sistema Demo", version: "1.0" }
  source: { repo: "../..", commit: "${commit}", branch: main }
  client:
    organization: "Cliente S.A."
    representative: { name: "<Pendiente>", role: "Gerente" }
  approver: { name: "Ana Pérez", role: "Directora" }
  provider: { name: "Equipo Dev", members: ["Dev Uno"] }
  dates: { delivery: "2026-12-18" }
documents:
  - { type: informe-verificacion, version: "1.0", status: draft }
`,
      'utf8',
    );
    const md = '# Informe\n# Sub\n\n## 1. Resumen\n\nRef rota H-999.\n\n![Mini](assets/tiny.png)\n';
    fs.writeFileSync(path.join(docDir, 'manual.md'), md, 'utf8');

    // Render docx and create placeholder PDF so injectable pdftotext runs
    const parsed = parseManual(md);
    const pkg = loadPackage(pkgDir);
    const docxPath = path.join(distDir, getDocumentOutputFilename(pkg.documents[0], pkg.mode));
    const pdfPath = docxPath.replace(/\.docx$/, '.pdf');
    fs.writeFileSync(docxPath, await renderDocx({ manual: parsed, config: baseConfig(), manualDir: docDir, configDir: pkgDir }));
    fs.writeFileSync(pdfPath, '%PDF-1.4 fake');

    // 1. check --layout (human)
    const layoutIo = createCaptureIo();
    const layoutCode = await runCli(['check', '--layout', 'informe-verificacion', '--dir', pkgDir], {
      io: layoutIo.io,
      layout: {
        isPdftotextAvailable: () => true,
        extractPdfText: async () =>
          'Portada\nPágina 1\fContenido\n1. Resumen\nPágina 2\fTexto\n1. Resumen\nPágina 3\f',
      },
    });
    expect(layoutCode).toBe(0);
    const combinedLayout = [...layoutIo.logs, ...layoutIo.warns].join('\n');
    expect(combinedLayout).toMatch(/página 3: encabezado huérfano/);
    expect(combinedLayout).toMatch(/imagen muy pequeña/);
    expect(combinedLayout).toMatch(/no aprueba la maquetación/);

    // 2. check --layout with missing pdftotext prints info skipped line
    const skipIo = createCaptureIo();
    await runCli(['check', '--layout', '--dir', pkgDir], {
      io: skipIo.io,
      layout: { isPdftotextAvailable: () => false },
    });
    expect(skipIo.logs.join('\n')).toMatch(/\[info\] omitido:.*pdftotext/i);

    // 3. check --layout --json
    const layoutJsonIo = createCaptureIo();
    expect(
      await runCli(['check', '--layout', '--json', '--dir', pkgDir], {
        io: layoutJsonIo.io,
        layout: { isPdftotextAvailable: () => false },
      }),
    ).toBe(0);
    const layoutJson = JSON.parse(layoutJsonIo.logs.join('\n'));
    expect(Array.isArray(layoutJson.documents)).toBe(true);
    expect(layoutJson.documents[0].skipped.length).toBe(1);
    expect(typeof layoutJson.note).toBe('string');

    // 4. check --layout unknown doc returns 1
    const badIo = createCaptureIo();
    expect(await runCli(['check', '--layout', 'no-existe', '--dir', pkgDir], { io: badIo.io })).toBe(1);

    // 5. check --brief
    const briefIo = createCaptureIo();
    const briefCode = await runCli(['check', '--brief', '--dir', pkgDir], { io: briefIo.io });
    expect(briefCode).toBe(1);
    expect(briefIo.logs.some((l) => /^  informe-verificacion: \d+ errores, \d+ avisos \[.*unknown-finding-ref/.test(l))).toBe(true);
    expect(briefIo.logs[briefIo.logs.length - 1]).toMatch(/^Total: \d+ errores, \d+ avisos$/);

    // 6. check --json has rule, severity, document, file, line, message, hint + legacy fields
    const jsonIo = createCaptureIo();
    expect(await runCli(['check', '--json', '--dir', pkgDir], { io: jsonIo.io })).toBe(1);
    const jsonIssues = JSON.parse(jsonIo.logs.join('\n')) as Array<Record<string, unknown>>;
    expect(jsonIssues.length).toBeGreaterThan(0);
    for (const item of jsonIssues) {
      expect(typeof item.rule).toBe('string');
      expect(item.severity === 'error' || item.severity === 'warning').toBe(true);
      expect(typeof item.document).toBe('string');
      expect(typeof item.message).toBe('string');
      // Legacy aliases remain intact
      expect(item.code).toBe(item.rule);
      expect(item.level).toBe(item.severity);
      expect(item.area).toBe(item.document);
    }

    // 7. positional [tipo] without --layout fails
    const invalidIo = createCaptureIo();
    expect(await runCli(['check', 'informe-verificacion', '--dir', pkgDir], { io: invalidIo.io })).toBe(1);
  });
});

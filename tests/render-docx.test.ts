import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import { PNG } from 'pngjs';
import { afterEach, describe, expect, it } from 'vitest';
import { collectDocumentInputs } from '../src/check.js';
import { ConfigError, loadConfig } from '../src/config.js';
import { loadPackage } from '../src/manifest.js';
import { parseManual } from '../src/manual/parse.js';
import { computeTableColumnWidthsTwips, MissingImagesError, renderDocx, toBookmarkName } from '../src/manual/render-docx.js';

const FIXTURE_DIR = path.resolve('tests/fixtures/basic');
const MANUAL_DIR = path.join(FIXTURE_DIR, 'manual-usuario');

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'handover-refdoc-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

async function buildReferenceDocBuffer(opts?: {
  stylesXml?: string;
  documentXml?: string;
  includeStyles?: boolean;
}): Promise<Buffer> {
  const zip = new JSZip();
  if (opts?.includeStyles !== false) {
    const stylesXml =
      opts?.stylesXml ??
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>
        <w:sz w:val="22"/>
      </w:rPr>
    </w:rPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:rPr>
      <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/>
      <w:sz w:val="22"/>
    </w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading1">
    <w:name w:val="heading 1"/>
    <w:basedOn w:val="Normal"/>
    <w:pPr>
      <w:spacing w:before="360" w:after="120"/>
      <w:outlineLvl w:val="0"/>
    </w:pPr>
    <w:rPr>
      <w:rFonts w:ascii="Georgia" w:hAnsi="Georgia" w:cs="Georgia"/>
      <w:b/>
      <w:color w:val="8B0000"/>
      <w:sz w:val="40"/>
    </w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="TDC1">
    <w:name w:val="toc 1"/>
    <w:basedOn w:val="Normal"/>
    <w:pPr>
      <w:spacing w:after="180"/>
    </w:pPr>
  </w:style>
</w:styles>`;
    zip.file('word/styles.xml', stylesXml);
  }
  if (opts?.documentXml !== undefined) {
    zip.file('word/document.xml', opts.documentXml);
  } else {
    zip.file(
      'word/document.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:sectPr>
      <w:pgSz w:w="12240" w:h="15840"/>
      <w:pgMar w:top="1701" w:right="1984" w:bottom="1559" w:left="1984" w:header="850" w:footer="850" w:gutter="283"/>
    </w:sectPr>
  </w:body>
</w:document>`,
    );
  }
  return zip.generateAsync({ type: 'nodebuffer' });
}

describe('renderDocx', () => {
  it('renders a valid .docx with TOC, SEQ fields, styles, tables, images, and callouts', async () => {
    const config = loadConfig(path.join(FIXTURE_DIR, 'handover.config.yaml'));
    const md = fs.readFileSync(path.join(MANUAL_DIR, 'manual.md'), 'utf8');
    const manual = parseManual(md);

    const buffer = await renderDocx({
      manual,
      config,
      manualDir: MANUAL_DIR,
      configDir: FIXTURE_DIR,
    });

    const zip = await JSZip.loadAsync(buffer);
    const docXml = await zip.file('word/document.xml')!.async('string');
    const stylesXml = await zip.file('word/styles.xml')!.async('string');
    const settingsXml = await zip.file('word/settings.xml')!.async('string');

    // updateFields enabled
    expect(settingsXml).toContain('w:updateFields');

    // TOC field (levels 1-2 with hyperlinks), list of figures, list of tables
    expect(docXml).toMatch(/TOC \\h \\o (&quot;|")1-2(&quot;|") \\u \\z/);
    expect(docXml).toMatch(/TOC \\c (&quot;|")Figura(&quot;|") \\h \\z/);
    expect(docXml).toMatch(/TOC \\c (&quot;|")Tabla(&quot;|") \\h \\z/);

    // SEQ Figura count = 2, SEQ Tabla count = 1
    const seqFiguraMatches = docXml.match(/SEQ Figura/g) ?? [];
    const seqTablaMatches = docXml.match(/SEQ Tabla/g) ?? [];
    expect(seqFiguraMatches).toHaveLength(2);
    expect(seqTablaMatches).toHaveLength(1);

    // Table header repeat & cantSplit
    expect(docXml).toContain('<w:tblHeader/>');
    expect(docXml).toContain('<w:cantSplit/>');

    // Brand primaryColor (#2B547E -> 2B547E) in heading styles and table header fill
    expect(stylesXml).toContain('2B547E');
    expect(docXml).toContain('w:fill="2B547E"');

    // Embedded images: 2 figures + 1 cover logo = 3 media files
    const mediaFiles = Object.keys(zip.files).filter((f) => f.startsWith('word/media/'));
    expect(mediaFiles).toHaveLength(3);

    // Callout tables with distinct fill colors for all 4 types
    expect(docXml).toContain('w:fill="EEF4FB"'); // Nota
    expect(docXml).toContain('w:fill="FFF5E0"'); // Importante
    expect(docXml).toContain('w:fill="FDECEC"'); // Atención
    expect(docXml).toContain('w:fill="EAF7EE"'); // Consejo

    // Organization & author from config, no hardcoded strings
    expect(docXml).toContain('Organización de Prueba');
  });

  it('throws MissingImagesError when an image referenced in manual.md does not exist', async () => {
    const config = loadConfig(path.join(FIXTURE_DIR, 'handover.config.yaml'));
    const manual = parseManual(`# Manual
## 1. Test

![Missing screenshot](assets/does-not-exist.png)
`);

    await expect(
      renderDocx({
        manual,
        config,
        manualDir: MANUAL_DIR,
        configDir: FIXTURE_DIR,
      }),
    ).rejects.toThrowError(MissingImagesError);
  });

  it('detects missing images inside composite and cropped figure specs', async () => {
    const config = loadConfig(path.join(FIXTURE_DIR, 'handover.config.yaml'));
    const manual = parseManual(`# Manual
## 1. Test

![Composite](assets/pantalla-inicio.png@0,0,50,100|assets/missing-part.png@10,10,90,90)
`);

    await expect(
      renderDocx({
        manual,
        config,
        manualDir: MANUAL_DIR,
        configDir: FIXTURE_DIR,
      }),
    ).rejects.toThrow(/missing-part\.png/);
  });

  it('renders literal asterisks, code blocks, links, bookmarks, composite/cropped figures, table sizing/pagination, and compact TOC styles', async () => {
    const config = loadConfig(path.join(FIXTURE_DIR, 'handover.config.yaml'));
    const tenRows = Array.from(
      { length: 10 },
      (_, i) =>
        `| 2026-12-${String(i + 1).padStart(2, '0')} | ACE-MU-${String(i + 1).padStart(3, '0')} | Descripción extensa número ${i + 1} con texto adicional ¦ nota |`,
    ).join('\n');

    const manual = parseManual(`# Manual de Prueba

[[TOC]]

## 1. Sección {#mi-seccion}

Escriba la «Cantidad *» y el «Precio Unitario *».

Visite [OpenAI](https://example.com) o vuelva a [la sección](#mi-seccion).

\`\`\`bash
echo "inicio"
  indented --flag **no-bold**
\`\`\`

![Vista compuesta](assets/pantalla-inicio.png@10,10,90,90|assets/dialogo-filtro.png)

Tabla: Registro largo
| Fecha | Código | Descripción |
|---|---|---|
${tenRows}
`);

    expect(manual.problems).toEqual([]);

    const buffer = await renderDocx({
      manual,
      config,
      manualDir: MANUAL_DIR,
      configDir: FIXTURE_DIR,
    });

    const zip = await JSZip.loadAsync(buffer);
    const docXml = await zip.file('word/document.xml')!.async('string');
    const stylesXml = await zip.file('word/styles.xml')!.async('string');
    const relsXml = await zip.file('word/_rels/document.xml.rels')!.async('string');

    // 1. Literal asterisks preserved (not italicized)
    expect(docXml).toContain('Escriba la «Cantidad *» y el «Precio Unitario *».');

    // 2. Code block: Consolas 8.5pt (sz=17), light grey shading (F1F1F1), keepLines, preserved indent
    expect(docXml).toContain('w:fill="F1F1F1"');
    expect(docXml).toMatch(/<w:rFonts[^>]*w:ascii="Consolas"/);
    expect(docXml).toContain('<w:sz w:val="17"/>');
    expect(docXml).toContain('<w:keepLines/>');
    expect(docXml).toContain('xml:space="preserve">  indented --flag **no-bold**</w:t>');

    // 3. Heading bookmark ({#mi-seccion} stripped from title), internal hyperlink, external hyperlink
    const expectedBookmark = toBookmarkName('mi-seccion');
    expect(expectedBookmark).toMatch(/^[A-Za-z][A-Za-z0-9_]{0,39}$/);
    expect(docXml).toContain(`<w:bookmarkStart w:name="${expectedBookmark}"`);
    expect(docXml).not.toContain('{#mi-seccion}');
    expect(docXml).toMatch(new RegExp(`<w:hyperlink[^>]*w:anchor="${expectedBookmark}"`));
    const extLinkMatch = docXml.match(/<w:hyperlink[^>]*r:id="(rId[\w-]+)"/);
    expect(extLinkMatch).not.toBeNull();
    expect(relsXml).toContain(`Id="${extLinkMatch![1]}"`);
    expect(relsXml).toContain('Target="https://example.com"');

    // 4. Composite figure: 2 images in ONE paragraph under ONE SEQ Figura + srcRect crop (10% = 10000)
    expect(docXml.match(/SEQ Figura/g) ?? []).toHaveLength(1);
    expect(docXml).toMatch(/<a:srcRect[^>]*l="10000"[^>]*t="10000"[^>]*r="10000"[^>]*b="10000"/);
    const figureMediaCount = Object.keys(zip.files).filter((f) => f.startsWith('word/media/')).length;
    expect(figureMediaCount).toBe(3); // 2 figure images + 1 cover logo

    // 5. Table: ¦ rendered as |, date column gridCol >= minimum (10*0.19 + 0.5 = 2.4cm ~= 1361 twips), no keepNext on 10-row body
    expect(docXml).toContain('texto adicional | nota');
    expect(docXml).not.toContain('¦');

    const tblMatch = docXml.match(/<w:tbl>[\s\S]*?<w:tblGrid>([\s\S]*?)<\/w:tblGrid>([\s\S]*?)<\/w:tbl>/);
    expect(tblMatch).not.toBeNull();
    const gridCols = [...tblMatch![1].matchAll(/<w:gridCol w:w="(\d+)"/g)].map((m) => Number(m[1]));
    expect(gridCols).toHaveLength(3);
    expect(gridCols[0]).toBeGreaterThanOrEqual(1360); // YYYY-MM-DD (10 chars)
    expect(gridCols[1]).toBeGreaterThanOrEqual(1360); // ACE-MU-001 (10 chars)

    const bodyRows = [...tblMatch![2].matchAll(/<w:tr>[\s\S]*?<\/w:tr>/g)].slice(1); // skip header row
    expect(bodyRows).toHaveLength(10);
    for (const row of bodyRows) {
      expect(row[0]).toContain('<w:cantSplit/>');
      expect(row[0]).not.toContain('w:keepNext');
    }

    // 6. Compact TOC1 / TOC2 styles (after=40 twips = 2pt, line=240 = single)
    const toc1Match = stylesXml.match(/<w:style[^>]*w:styleId="TOC1"[\s\S]*?<\/w:style>/);
    const toc2Match = stylesXml.match(/<w:style[^>]*w:styleId="TOC2"[\s\S]*?<\/w:style>/);
    expect(toc1Match?.[0]).toContain('w:after="40"');
    expect(toc1Match?.[0]).toContain('w:line="240"');
    expect(toc2Match?.[0]).toContain('w:after="40"');
    expect(toc2Match?.[0]).toContain('w:line="240"');
  });

  it('keeps short tables (<= 6 body rows) together with keepNext between body rows', async () => {
    const config = loadConfig(path.join(FIXTURE_DIR, 'handover.config.yaml'));
    const sixRows = Array.from({ length: 6 }, (_, i) => `| R${i + 1} | Valor ${i + 1} |`).join('\n');
    const manual = parseManual(`# Manual
## 1. Tabla corta

Tabla: Seis filas
| Col A | Col B |
|---|---|
${sixRows}
`);

    const buffer = await renderDocx({
      manual,
      config,
      manualDir: MANUAL_DIR,
      configDir: FIXTURE_DIR,
    });
    const zip = await JSZip.loadAsync(buffer);
    const docXml = await zip.file('word/document.xml')!.async('string');
    const tblMatch = docXml.match(/<w:tbl>[\s\S]*?<\/w:tbl>/);
    const bodyRows = [...tblMatch![0].matchAll(/<w:tr>[\s\S]*?<\/w:tr>/g)].slice(1);
    expect(bodyRows).toHaveLength(6);
    for (let i = 0; i < bodyRows.length - 1; i++) {
      expect(bodyRows[i][0]).toContain('<w:keepNext/>');
    }
    expect(bodyRows[5][0]).not.toContain('w:keepNext');
  });

  it('lets a short table with very tall rows flow instead of keeping it together', async () => {
    const config = loadConfig(path.join(FIXTURE_DIR, 'handover.config.yaml'));
    const long = Array.from({ length: 140 }, (_, i) => `paso${i} del caso de prueba`).join(' ');
    const manual = parseManual(`# Manual
## 1. Casos largos

Tabla: Casos de prueba
| ID | Descripcion |
|---|---|
| CP-1 | ${long} |
| CP-2 | ${long} |
| CP-3 | ${long} |
`);
    const buffer = await renderDocx({ manual, config, manualDir: MANUAL_DIR, configDir: FIXTURE_DIR });
    const docXml = await (await JSZip.loadAsync(buffer)).file('word/document.xml')!.async('string');
    const tbl = docXml.match(/<w:tbl>[\s\S]*?<\/w:tbl>/)![0];
    const bodyRows = [...tbl.matchAll(/<w:tr>[\s\S]*?<\/w:tr>/g)].slice(1);
    expect(bodyRows).toHaveLength(3);
    for (const row of bodyRows) expect(row[0]).not.toContain('<w:keepNext/>');
    expect(tbl).toContain('<w:tblHeader/>');
    expect(docXml).toMatch(/Tabla[\s\S]*?<w:keepNext\/>/);
  });

  it('produces valid unique Word bookmark names for hyphenated and >40-char ids and resolves bare asset names', async () => {
    const config = loadConfig(path.join(FIXTURE_DIR, 'handover.config.yaml'));
    const longA = 'seccion-con-identificador-muy-largo-para-probar-el-limite-alpha';
    const longB = 'seccion-con-identificador-muy-largo-para-probar-el-limite-beta';
    const ids = ['mi-id', 'mi_id', longA, longB];

    const names = ids.map(toBookmarkName);
    for (const name of names) {
      expect(name).toMatch(/^[A-Za-z][A-Za-z0-9_]{0,39}$/);
    }
    expect(new Set(names).size).toBe(ids.length);
    expect(toBookmarkName(longA)).toBe(names[2]);

    const manual = parseManual(`# Manual

## 1. Con guion {#mi-id}

## 2. Con guion bajo {#mi_id}

## 3. Largo A {#${longA}}

## 4. Largo B {#${longB}}

Ver [A](#mi-id), [B](#mi_id), [C](#${longA}), [D](#${longB}).

![Sin carpeta](pantalla-inicio.png)
`);
    expect(manual.problems).toEqual([]);

    const buffer = await renderDocx({
      manual,
      config,
      manualDir: MANUAL_DIR,
      configDir: FIXTURE_DIR,
    });
    const zip = await JSZip.loadAsync(buffer);
    const docXml = await zip.file('word/document.xml')!.async('string');

    for (const name of names) {
      expect(docXml).toContain(`<w:bookmarkStart w:name="${name}"`);
      expect(docXml).toMatch(new RegExp(`<w:hyperlink[^>]*w:anchor="${name}"`));
    }
  });

  it('splits symbol characters into dedicated Segoe UI Symbol runs preserving bold, italic, and color', async () => {
    const config = loadConfig(path.join(FIXTURE_DIR, 'handover.config.yaml'));
    const manual = parseManual(`# Manual

## 1. Símbolos

- ☐ Pendiente
- ☑ **Conforme ✓**
- ☒ *Rechazado ✗*
- ✔ Ok ✘ No ⚠ Alerta

[Enlace ✓](https://example.com)
`);

    const buffer = await renderDocx({
      manual,
      config,
      manualDir: MANUAL_DIR,
      configDir: FIXTURE_DIR,
    });
    const zip = await JSZip.loadAsync(buffer);
    const docXml = await zip.file('word/document.xml')!.async('string');

    const runs = [...docXml.matchAll(/<w:r>[\s\S]*?<\/w:r>/g)].map((m) => m[0]);
    const findRunWithText = (text: string) =>
      runs.find((r) => r.includes(`>${text}</w:t>`));

    for (const sym of ['☐', '☑', '☒', '✓', '✗', '✔', '✘', '⚠']) {
      const symRuns = runs.filter((r) => r.includes(sym));
      expect(symRuns.length).toBeGreaterThan(0);
      for (const run of symRuns) {
        expect(run).toMatch(
          /<w:rFonts[^>]*w:ascii="Segoe UI Symbol"[^>]*w:cs="Segoe UI Symbol"[^>]*w:eastAsia="Segoe UI Symbol"[^>]*w:hAnsi="Segoe UI Symbol"/,
        );
        expect(run).toMatch(new RegExp(`>${sym}</w:t>`));
      }
    }

    // Surrounding text stays out of the Segoe UI Symbol run
    const pendienteRun = findRunWithText('Pendiente');
    expect(pendienteRun).toBeDefined();
    expect(pendienteRun).not.toContain('Segoe UI Symbol');

    // Bold preserved on symbol run inside **Conforme ✓**
    const boldCheckRun = runs.find((r) => r.includes('>✓</w:t>') && r.includes('<w:b/>'));
    expect(boldCheckRun).toBeDefined();
    expect(boldCheckRun).toContain('Segoe UI Symbol');

    // Italic preserved on symbol run inside *Rechazado ✗*
    const italicCrossRun = runs.find((r) => r.includes('>✗</w:t>') && r.includes('<w:i/>'));
    expect(italicCrossRun).toBeDefined();
    expect(italicCrossRun).toContain('Segoe UI Symbol');

    // Link color preserved on symbol run inside [Enlace ✓](https://example.com)
    const coloredCheckRun = runs.find((r) => r.includes('>✓</w:t>') && r.includes('w:color w:val="2B547E"'));
    expect(coloredCheckRun).toBeDefined();
    expect(coloredCheckRun).toContain('Segoe UI Symbol');
  });
});

describe('computeTableColumnWidthsTwips', () => {
  const cell = (text: string) => ({ raw: text, inlines: [{ type: 'text' as const, text }] });
  const twipsToCm = (t: number) => t / 566.929133858;

  it('does not pin a prose column with short words to its minimum width', () => {
    const headers = ['Campo', 'Tipo', 'Detalle', 'Estado', 'Notas'].map(cell);
    const rows = [
      [
        cell('identificador_principal_de_cuenta'),
        cell('caracteres_de_longitud_variable'),
        cell('referencia_externa_del_registro'),
        cell('OK'),
        cell('la de en el si no es un texto largo con solo palabras de dos letras o una y ya'),
      ],
    ];
    const widthsCm = computeTableColumnWidthsTwips(headers, rows).map(twipsToCm);
    // Prose column ("Notas") must be wide, not pinned near ~1.3 cm.
    expect(widthsCm[4]).toBeGreaterThan(3.0);
    expect(widthsCm.reduce((a, b) => a + b, 0)).toBeCloseTo(16.0, 1);
  });

  it('falls back to proportional scaling when an 11-char header column would be squeezed below 1.5 cm', () => {
    const headers = ['Descripción', 'ColumnaUnoLarga', 'ColumnaDosLarga', 'ColumnaTresLarga', 'ColumnaCuatroLarga'].map(cell);
    const rows = [
      [
        cell('Descripción'),
        cell('a'.repeat(60)),
        cell('b'.repeat(60)),
        cell('c'.repeat(60)),
        cell('d'.repeat(60)),
      ],
    ];
    const widthsCm = computeTableColumnWidthsTwips(headers, rows).map(twipsToCm);
    // Without fallback, Descripción gets ~0.70 cm; proportional scaling keeps it >= 1.5 cm.
    expect(widthsCm[0]).toBeGreaterThanOrEqual(1.8);
    expect(widthsCm.reduce((a, b) => a + b, 0)).toBeCloseTo(16.0, 1);
  });

  it('keeps "Nulo" and "Sí"/"No" wide enough not to wrap in the data-dictionary layout', () => {
    const headers = ['Columna', 'Tipo', 'Nulo', 'Valor por defecto', 'Descripción'].map(cell);
    const rows = [
      [
        cell('created_at_organization_id'),
        cell('CHARACTER_VARYING(255)'),
        cell('Sí'),
        cell('gen_random_uuid()'),
        cell('Identificador de la organización que creó el registro de auditoría.'),
      ],
      [
        cell('status'),
        cell('VARCHAR(20)'),
        cell('No'),
        cell("'ACTIVO'"),
        cell('Estado actual del registro dentro del flujo operativo.'),
      ],
    ];
    const widthsCm = computeTableColumnWidthsTwips(headers, rows).map(twipsToCm);
    // "Nulo" minimum width is 4 * 0.19 + 0.5 = 1.26 cm.
    expect(widthsCm[2]).toBeGreaterThanOrEqual(1.25);
    expect(widthsCm[4]).toBeGreaterThan(4.0);
    expect(widthsCm.reduce((a, b) => a + b, 0)).toBeCloseTo(16.0, 1);
  });
});

describe('test-results table widths', () => {
  it('fits the eight-column PRUEBAS table in the text width without squeezing the date column', () => {
    const cell = (text: string) => ({ raw: text, inlines: [{ type: 'text' as const, text }] });
    const headers = ['Conjunto', 'Archivos', 'Total', 'Aprobadas', 'Fallidas', 'Omitidas', 'Commit', 'Fecha'].map(cell);
    const twipsToCm = (t: number) => t / 566.929133858;
    const rows = [['backend-integration-tests', '9', '120', '118', '2', '0', 'abc1234', '20/12/2026'].map(cell)];
    const widthsCm = computeTableColumnWidthsTwips(headers, rows).map(twipsToCm);
    expect(widthsCm.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(16.01);
    // Ten digits of Calibri 9.5 pt need 1.7 cm, plus 0.35 of padding.
    expect(widthsCm[7]).toBeGreaterThanOrEqual(2.15);
  });
});

describe('renderDocx with brand.referenceDoc', () => {
  it('reuses reference .docx styles, page size, and margins without overriding them', async () => {
    const tmpDir = makeTempDir();
    const assetsDir = path.join(tmpDir, 'assets');
    fs.mkdirSync(assetsDir, { recursive: true });
    const refPath = path.join(assetsDir, 'plantilla-cliente.docx');
    fs.writeFileSync(refPath, await buildReferenceDocBuffer());

    const baseConfig = loadConfig(path.join(FIXTURE_DIR, 'handover.config.yaml'));
    const config = {
      ...baseConfig,
      brand: {
        ...baseConfig.brand,
        logo: undefined,
        referenceDoc: 'assets/plantilla-cliente.docx',
      },
    };

    const manual = parseManual(`# Manual con plantilla

[[TOC]]

## 1. Introducción

Párrafo de ejemplo.

Tabla: Datos
| Columna A | Columna B |
|---|---|
| Uno | Dos |
`);

    const buffer = await renderDocx({
      manual,
      config,
      manualDir: MANUAL_DIR,
      configDir: tmpDir,
    });

    const zip = await JSZip.loadAsync(buffer);
    const stylesXml = await zip.file('word/styles.xml')!.async('string');
    const docXml = await zip.file('word/document.xml')!.async('string');

    // Reference Heading1 wins over brand.font (Calibri) / brand.primaryColor (2B547E)
    const h1Match = stylesXml.match(/<w:style[^>]*w:styleId="Heading1"[\s\S]*?<\/w:style>/);
    expect(h1Match).not.toBeNull();
    expect(h1Match![0]).toContain('Georgia');
    expect(h1Match![0]).toContain('8B0000');
    expect(h1Match![0]).toContain('w:val="40"');
    expect(h1Match![0]).not.toContain('2B547E');

    // Reference Normal font preserved
    const normalMatch = stylesXml.match(/<w:style[^>]*w:styleId="Normal"[\s\S]*?<\/w:style>/);
    expect(normalMatch?.[0]).toContain('Times New Roman');

    // Reference Spanish TOC style (TDC1, name="toc 1") wins — built-in TOC1 not injected
    expect(stylesXml).toContain('w:styleId="TDC1"');
    expect(stylesXml).not.toContain('w:styleId="TOC1"');
    // Missing HandoverCaption still added as fallback
    expect(stylesXml).toContain('w:styleId="HandoverCaption"');
    // Missing TOC2 still added as fallback
    expect(stylesXml).toContain('w:styleId="TOC2"');

    // Structure kept: TOC field, SEQ Tabla, table header
    expect(docXml).toMatch(/TOC \\h \\o (&quot;|")1-2(&quot;|") \\u \\z/);
    expect(docXml.match(/SEQ Tabla/g) ?? []).toHaveLength(1);
    expect(docXml).toContain('<w:tblHeader/>');

    // Reference page size and margins applied
    expect(docXml).toContain('w:pgSz w:w="12240" w:h="15840"');
    expect(docXml).toContain('w:top="1701"');
    expect(docXml).toContain('w:right="1984"');
    expect(docXml).toContain('w:bottom="1559"');
    expect(docXml).toContain('w:left="1984"');
    expect(docXml).toContain('w:header="850"');
    expect(docXml).toContain('w:footer="850"');
    expect(docXml).toContain('w:gutter="283"');

    // Table width matches usable width (12240 - 1984 - 1984 = 8272 twips)
    const tblGrid = docXml.match(/<w:tblGrid>([\s\S]*?)<\/w:tblGrid>/);
    expect(tblGrid).not.toBeNull();
    const gridSum = [...tblGrid![1].matchAll(/<w:gridCol w:w="(\d+)"/g)]
      .map((m) => Number(m[1]))
      .reduce((a, b) => a + b, 0);
    expect(gridSum).toBeGreaterThanOrEqual(8268);
    expect(gridSum).toBeLessThanOrEqual(8276);
  });

  it('supports .dotx templates and preserves landscape page orientation', async () => {
    const tmpDir = makeTempDir();
    const refPath = path.join(tmpDir, 'client.dotx');
    fs.writeFileSync(
      refPath,
      await buildReferenceDocBuffer({
        documentXml: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:sectPr>
      <w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/>
      <w:pgMar w:top="1000" w:right="1200" w:bottom="1000" w:left="1200"/>
    </w:sectPr>
  </w:body>
</w:document>`,
      }),
    );

    const baseConfig = loadConfig(path.join(FIXTURE_DIR, 'handover.config.yaml'));
    const config = {
      ...baseConfig,
      brand: { ...baseConfig.brand, logo: undefined, referenceDoc: 'client.dotx' },
    };
    const manual = parseManual('# Manual\n## 1. Landscape\n\nTexto.\n');

    const buffer = await renderDocx({
      manual,
      config,
      manualDir: MANUAL_DIR,
      configDir: tmpDir,
    });
    const zip = await JSZip.loadAsync(buffer);
    const docXml = await zip.file('word/document.xml')!.async('string');

    expect(docXml).toMatch(/<w:pgSz[^>]*w:w="16838"[^>]*w:h="11906"[^>]*w:orient="landscape"/);
  });

  it('throws localized ConfigError when referenceDoc is missing or invalid', async () => {
    const tmpDir = makeTempDir();
    const baseConfig = loadConfig(path.join(FIXTURE_DIR, 'handover.config.yaml'));
    const manual = parseManual('# Manual\n## 1. Test\n\nTexto.\n');

    // Missing (es)
    const missingEs = {
      ...baseConfig,
      locale: 'es' as const,
      brand: { ...baseConfig.brand, logo: undefined, referenceDoc: 'no-existe.docx' },
    };
    await expect(
      renderDocx({ manual, config: missingEs, manualDir: MANUAL_DIR, configDir: tmpDir }),
    ).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof ConfigError && err.message.includes('No se encontró el documento de referencia'),
    );

    // Missing (en)
    const missingEn = {
      ...baseConfig,
      locale: 'en' as const,
      brand: { ...baseConfig.brand, logo: undefined, referenceDoc: 'no-existe.docx' },
    };
    await expect(
      renderDocx({ manual, config: missingEn, manualDir: MANUAL_DIR, configDir: tmpDir }),
    ).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof ConfigError && err.message.includes('was not found'),
    );

    // Not a zip file
    const badZipPath = path.join(tmpDir, 'not-a-docx.docx');
    fs.writeFileSync(badZipPath, 'this is plain text');
    const badZipCfg = {
      ...baseConfig,
      locale: 'es' as const,
      brand: { ...baseConfig.brand, logo: undefined, referenceDoc: 'not-a-docx.docx' },
    };
    await expect(
      renderDocx({ manual, config: badZipCfg, manualDir: MANUAL_DIR, configDir: tmpDir }),
    ).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof ConfigError && err.message.includes('no es un archivo .docx/.dotx válido'),
    );

    // Zip without word/styles.xml
    const noStylesPath = path.join(tmpDir, 'no-styles.docx');
    fs.writeFileSync(noStylesPath, await buildReferenceDocBuffer({ includeStyles: false }));
    const noStylesCfg = {
      ...baseConfig,
      locale: 'en' as const,
      brand: { ...baseConfig.brand, logo: undefined, referenceDoc: 'no-styles.docx' },
    };
    await expect(
      renderDocx({ manual, config: noStylesCfg, manualDir: MANUAL_DIR, configDir: tmpDir }),
    ).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof ConfigError &&
        err.message.includes('is not a valid .docx/.dotx file') &&
        err.message.includes('word/styles.xml'),
    );

    // Zip with malformed word/styles.xml
    const badXmlPath = path.join(tmpDir, 'bad-styles.docx');
    fs.writeFileSync(
      badXmlPath,
      await buildReferenceDocBuffer({ stylesXml: '<w:styles><unclosed' }),
    );
    const badXmlCfg = {
      ...baseConfig,
      locale: 'en' as const,
      brand: { ...baseConfig.brand, logo: undefined, referenceDoc: 'bad-styles.docx' },
    };
    await expect(
      renderDocx({ manual, config: badXmlCfg, manualDir: MANUAL_DIR, configDir: tmpDir }),
    ).rejects.toThrowError(ConfigError);
  });

  it('includes brand.referenceDoc in build inputs hash and changes hash when file changes', async () => {
    const tmpDir = makeTempDir();
    const assetsDir = path.join(tmpDir, 'assets');
    fs.mkdirSync(assetsDir, { recursive: true });
    const refPath = path.join(assetsDir, 'ref.docx');
    fs.writeFileSync(refPath, await buildReferenceDocBuffer());

    const docDir = path.join(tmpDir, 'documents', 'manual-usuario');
    fs.mkdirSync(docDir, { recursive: true });
    fs.writeFileSync(path.join(docDir, 'manual.md'), '# Manual\n## 1. Test\n\nTexto.\n', 'utf8');

    fs.writeFileSync(
      path.join(tmpDir, 'handover.yaml'),
      `locale: es
brand:
  primaryColor: "#1F3A5F"
  font: Calibri
  referenceDoc: assets/ref.docx
delivery:
  codePrefix: "TST"
  product:
    name: "Test"
    version: "1.0"
  source:
    repo: "."
    commit: "abc1234"
  client:
    organization: "Cliente"
  provider:
    name: "Proveedor"
  dates:
    delivery: "2026-12-20"
documents:
  - { type: manual-usuario, version: "1.0", status: draft }
`,
      'utf8',
    );

    const pkg = loadPackage(tmpDir);
    expect(pkg.config.brand.referenceDoc).toBe('assets/ref.docx');
    const inputsBefore = collectDocumentInputs(pkg, pkg.documents[0], null);
    expect(inputsBefore['assets/ref.docx']).toBeDefined();

    // Update template styles so file bytes change
    const updatedBuf = await buildReferenceDocBuffer({
      stylesXml: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
</w:styles>`,
    });
    fs.writeFileSync(refPath, updatedBuf);

    const inputsAfter = collectDocumentInputs(pkg, pkg.documents[0], null);
    expect(inputsAfter['assets/ref.docx']).toBeDefined();
    expect(inputsAfter['assets/ref.docx']).not.toBe(inputsBefore['assets/ref.docx']);
  });

  it('uses reference caption styleId when matched by name instead of nonexistent HandoverCaption', async () => {
    const tmpDir = makeTempDir();
    const refPath = path.join(tmpDir, 'ref-caption.docx');
    fs.writeFileSync(
      refPath,
      await buildReferenceDocBuffer({
        stylesXml: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
  <w:style w:type="paragraph" w:styleId="PieRef">
    <w:name w:val="Pie de figura"/>
    <w:basedOn w:val="Normal"/>
  </w:style>
</w:styles>`,
      }),
    );

    const baseConfig = loadConfig(path.join(FIXTURE_DIR, 'handover.config.yaml'));
    const config = {
      ...baseConfig,
      brand: { ...baseConfig.brand, logo: undefined, referenceDoc: 'ref-caption.docx' },
    };
    const manual = parseManual(`# Manual

## 1. Prueba

![Pantalla](assets/pantalla-inicio.png)

Tabla: Datos
| A | B |
|---|---|
| 1 | 2 |
`);

    const buffer = await renderDocx({
      manual,
      config,
      manualDir: MANUAL_DIR,
      configDir: tmpDir,
    });
    const zip = await JSZip.loadAsync(buffer);
    const stylesXml = await zip.file('word/styles.xml')!.async('string');
    const docXml = await zip.file('word/document.xml')!.async('string');

    expect(stylesXml).toContain('w:styleId="PieRef"');
    expect(stylesXml).not.toContain('w:styleId="HandoverCaption"');
    expect(docXml).not.toContain('w:val="HandoverCaption"');
    expect(docXml.match(/<w:pStyle w:val="PieRef"\/>/g) ?? []).toHaveLength(2);
  });

  it('sets pageBreakBefore on chapter headings with referenceDoc regardless of Heading1 style (no empty break paragraph)', async () => {
    const tmpDir = makeTempDir();
    const refPath = path.join(tmpDir, 'ref-breaks.docx');
    fs.writeFileSync(
      refPath,
      await buildReferenceDocBuffer({
        stylesXml: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
  <w:style w:type="paragraph" w:styleId="Heading1">
    <w:name w:val="heading 1"/>
    <w:pPr><w:pageBreakBefore w:val="0"/></w:pPr>
  </w:style>
</w:styles>`,
      }),
    );

    const baseConfig = loadConfig(path.join(FIXTURE_DIR, 'handover.config.yaml'));
    const config = {
      ...baseConfig,
      brand: { ...baseConfig.brand, logo: undefined, referenceDoc: 'ref-breaks.docx' },
    };
    const manual = parseManual(`# Manual

[[TOC]]

[[FIGURAS]]

[[TABLAS]]

## 1. Primero

Texto uno.

## 2. Segundo

Texto dos.
`);

    const withBreaksBuf = await renderDocx({
      manual,
      config,
      manualDir: MANUAL_DIR,
      configDir: tmpDir,
      chapterPageBreak: true,
    });
    const withBreaksXml = await (await JSZip.loadAsync(withBreaksBuf)).file('word/document.xml')!.async('string');
    expect(withBreaksXml.match(/<w:pageBreakBefore\/>/g) ?? []).toHaveLength(2);
    expect(withBreaksXml).not.toContain('<w:br w:type="page"/>');
    // Headings carry an explicit outline level so LibreOffice can rebuild the table of contents.
    expect(withBreaksXml).toMatch(/<w:outlineLvl w:val="0"\/>[\s\S]*?1\. Primero/);
    expect(withBreaksXml).toMatch(/<w:pageBreakBefore\/>[\s\S]*?1\. Primero/);
    expect(withBreaksXml).toMatch(/1\. Primero[\s\S]*?<w:pageBreakBefore\/>[\s\S]*?2\. Segundo/);

    const withoutBreaksBuf = await renderDocx({
      manual,
      config,
      manualDir: MANUAL_DIR,
      configDir: tmpDir,
      chapterPageBreak: false,
    });
    const withoutBreaksXml = await (await JSZip.loadAsync(withoutBreaksBuf)).file('word/document.xml')!.async('string');
    // Without chapter breaks, the body still starts on a new page after the front matter (once).
    expect(withoutBreaksXml.match(/<w:pageBreakBefore\/>/g) ?? []).toHaveLength(1);
    expect(withoutBreaksXml).toMatch(/<w:pageBreakBefore\/>[\s\S]*?1\. Primero/);
    expect(withoutBreaksXml).not.toContain('<w:br w:type="page"/>');
  });

  it('uses reference Title and TOCHeading styles without direct color or font overrides', async () => {
    const tmpDir = makeTempDir();
    const refPath = path.join(tmpDir, 'ref-headings.docx');
    fs.writeFileSync(
      refPath,
      await buildReferenceDocBuffer({
        stylesXml: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
  <w:style w:type="paragraph" w:styleId="TituloCliente">
    <w:name w:val="Title"/>
    <w:rPr><w:color w:val="112233"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="TituloIndice">
    <w:name w:val="TOC Heading"/>
    <w:rPr><w:color w:val="445566"/></w:rPr>
  </w:style>
</w:styles>`,
      }),
    );

    const baseConfig = loadConfig(path.join(FIXTURE_DIR, 'handover.config.yaml'));
    const config = {
      ...baseConfig,
      brand: {
        ...baseConfig.brand,
        logo: undefined,
        primaryColor: '#AA00BB',
        referenceDoc: 'ref-headings.docx',
      },
    };
    const manual = parseManual(`# Portada con plantilla

[[TOC]]

## 1. Capítulo

Texto.
`);

    const buffer = await renderDocx({
      manual,
      config,
      manualDir: MANUAL_DIR,
      configDir: tmpDir,
    });
    const docXml = await (await JSZip.loadAsync(buffer)).file('word/document.xml')!.async('string');

    const titlePara = docXml.match(/<w:p>(?:(?!<w:p>)[\s\S])*?Portada con plantilla[\s\S]*?<\/w:p>/);
    expect(titlePara).not.toBeNull();
    expect(titlePara![0]).toContain('<w:pStyle w:val="TituloCliente"/>');
    expect(titlePara![0]).not.toContain('AA00BB');
    expect(titlePara![0]).not.toContain('<w:rFonts');
    expect(titlePara![0]).not.toContain('<w:sz ');
    expect(titlePara![0]).not.toContain('<w:b/>');

    const tocHeadingPara = docXml.match(/<w:p>(?:(?!<w:p>)[\s\S])*?<w:pStyle w:val="TituloIndice"\/>[\s\S]*?<\/w:p>/);
    expect(tocHeadingPara).not.toBeNull();
    expect(tocHeadingPara![0]).toContain('Contenido');
    expect(tocHeadingPara![0]).not.toContain('AA00BB');
    expect(tocHeadingPara![0]).not.toContain('<w:rFonts');
    expect(tocHeadingPara![0]).not.toContain('<w:sz ');
    expect(tocHeadingPara![0]).not.toContain('<w:b/>');
  });
});

const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const R_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

async function buildReferenceWithHeaders(opts?: {
  titlePg?: boolean;
  withFirst?: boolean;
  heading1Color?: string | null;
  onlyFooter?: boolean;
}): Promise<Buffer> {
  const zip = new JSZip();
  const h1Color = opts?.heading1Color === undefined ? '8B0000' : opts.heading1Color;
  zip.file(
    'word/styles.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="${W_NS}">
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
  <w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/>
    <w:rPr>${h1Color ? `<w:color w:val="${h1Color}"/>` : ''}<w:sz w:val="32"/></w:rPr></w:style>
</w:styles>`,
  );
  const headerRefs = opts?.onlyFooter
    ? ''
    : `<w:headerReference w:type="default" r:id="rId10"/>${opts?.withFirst ? '<w:headerReference w:type="first" r:id="rId12"/>' : ''}`;
  const footerRefs = `<w:footerReference w:type="default" r:id="rId11"/>${opts?.withFirst ? '<w:footerReference w:type="first" r:id="rId13"/>' : ''}`;
  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="${W_NS}" xmlns:r="${R_NS}"><w:body>
<w:sectPr>${headerRefs}${footerRefs}<w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1417" w:header="708" w:footer="708" w:gutter="0"/>${opts?.titlePg ? '<w:titlePg/>' : ''}</w:sectPr>
</w:body></w:document>`,
  );
  zip.file(
    'word/_rels/document.xml.rels',
    `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId10" Type="${R_NS}/header" Target="header1.xml"/>
<Relationship Id="rId11" Type="${R_NS}/footer" Target="footer1.xml"/>
<Relationship Id="rId12" Type="${R_NS}/header" Target="header2.xml"/>
<Relationship Id="rId13" Type="${R_NS}/footer" Target="footer2.xml"/>
</Relationships>`,
  );
  zip.file(
    'word/header1.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:hdr xmlns:w="${W_NS}" xmlns:r="${R_NS}"><w:p><w:r><w:t>ENCABEZADO CLIENTE</w:t></w:r><w:r><w:drawing><a:blip xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" r:embed="rId1"/></w:drawing></w:r></w:p></w:hdr>`,
  );
  zip.file(
    'word/_rels/header1.xml.rels',
    `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R_NS}/image" Target="media/logo-cliente.png"/></Relationships>`,
  );
  zip.file('word/media/logo-cliente.png', TINY_PNG);
  zip.file(
    'word/header2.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:hdr xmlns:w="${W_NS}"><w:p><w:r><w:t>PRIMERA PAGINA</w:t></w:r></w:p></w:hdr>`,
  );
  zip.file(
    'word/footer1.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr xmlns:w="${W_NS}"><w:p><w:r><w:t xml:space="preserve">Pie cliente - </w:t></w:r><w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p></w:ftr>`,
  );
  zip.file(
    'word/footer2.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr xmlns:w="${W_NS}"><w:p><w:r><w:t>PIE PRIMERA</w:t></w:r></w:p></w:ftr>`,
  );
  return zip.generateAsync({ type: 'nodebuffer' });
}

async function renderWithReference(
  refBuffer: Buffer,
  brandExtra: Record<string, unknown> = {},
): Promise<JSZip> {
  const tmpDir = makeTempDir();
  fs.writeFileSync(path.join(tmpDir, 'ref.docx'), refBuffer);
  const baseConfig = loadConfig(path.join(FIXTURE_DIR, 'handover.config.yaml'));
  const config = {
    ...baseConfig,
    brand: { ...baseConfig.brand, logo: undefined, referenceDoc: 'ref.docx', ...brandExtra },
  };
  const manual = parseManual('# Manual\n\n## 1. Intro\n\nTexto.\n\nTabla: Datos\n| A | B |\n|---|---|\n| 1 | 2 |\n');
  const buffer = await renderDocx({ manual, config, manualDir: MANUAL_DIR, configDir: tmpDir });
  return JSZip.loadAsync(buffer);
}

describe('renderDocx with reference headers and footers', () => {
  it('copies reference header/footer parts, rels and media and points the body section to them', async () => {
    const zip = await renderWithReference(await buildReferenceWithHeaders());
    const docXml = await zip.file('word/document.xml')!.async('string');
    const rels = await zip.file('word/_rels/document.xml.rels')!.async('string');
    const types = await zip.file('[Content_Types].xml')!.async('string');

    const header = await zip.file('word/refheader1.xml')!.async('string');
    expect(header).toContain('ENCABEZADO CLIENTE');
    const footer = await zip.file('word/reffooter2.xml')!.async('string');
    expect(footer).toContain('PAGE');

    // media + header rels rewritten to the copied image
    const hdrRels = await zip.file('word/_rels/refheader1.xml.rels')!.async('string');
    const target = hdrRels.match(/Target="(media\/[^"]+)"/)![1];
    expect(zip.file(`word/${target}`)).not.toBeNull();
    expect(Buffer.from(await zip.file(`word/${target}`)!.async('uint8array')).equals(TINY_PNG)).toBe(true);

    // document rels + content types
    expect(rels).toContain('Target="refheader1.xml"');
    expect(rels).toContain('Target="reffooter2.xml"');
    expect(types).toContain('PartName="/word/refheader1.xml"');
    expect(types).toContain('PartName="/word/reffooter2.xml"');

    // body (last) section references them; our own default header is gone from that section
    const sects = [...docXml.matchAll(/<w:sectPr\b[\s\S]*?<\/w:sectPr>/g)].map((m) => m[0]);
    expect(sects).toHaveLength(2);
    const bodySect = sects[1];
    const hid = rels.match(/Id="([^"]+)"[^>]*Target="refheader1.xml"/)![1];
    const fid = rels.match(/Id="([^"]+)"[^>]*Target="reffooter2.xml"/)![1];
    expect(bodySect).toContain(`<w:headerReference w:type="default" r:id="${hid}"/>`);
    expect(bodySect).toContain(`<w:footerReference w:type="default" r:id="${fid}"/>`);
    expect(bodySect.match(/<w:headerReference/g)).toHaveLength(1);
    // cover has no header and no titlePg when the reference does not use it
    expect(sects[0]).not.toContain('Reference');
    expect(sects[0]).not.toContain('titlePg');
  });

  it('respects titlePg and the first-page header/footer on the cover section', async () => {
    const zip = await renderWithReference(await buildReferenceWithHeaders({ titlePg: true, withFirst: true }));
    const docXml = await zip.file('word/document.xml')!.async('string');
    const sects = [...docXml.matchAll(/<w:sectPr\b[\s\S]*?<\/w:sectPr>/g)].map((m) => m[0]);
    expect(sects[0]).toContain('<w:titlePg/>');
    expect(sects[0]).toMatch(/<w:headerReference w:type="first"/);
    expect(sects[0]).toMatch(/<w:footerReference w:type="first"/);
    expect(sects[1]).not.toContain('titlePg');
    expect(sects[1]).not.toContain('w:type="first"');
    const first = await zip.file('word/refheader2.xml')!.async('string');
    expect(first).toContain('PRIMERA PAGINA');
  });

  it('keeps the generated header when the reference only defines a footer', async () => {
    const zip = await renderWithReference(await buildReferenceWithHeaders({ onlyFooter: true }));
    const docXml = await zip.file('word/document.xml')!.async('string');
    const sects = [...docXml.matchAll(/<w:sectPr\b[\s\S]*?<\/w:sectPr>/g)].map((m) => m[0]);
    const rels = await zip.file('word/_rels/document.xml.rels')!.async('string');
    expect(sects[1]).toContain('<w:footerReference');
    expect(rels).toContain('Target="reffooter1.xml"');
    const ownHeaderId = rels.match(/Id="([^"]+)"[^>]*Target="header1.xml"/)![1];
    expect(sects[1]).toContain(`<w:headerReference w:type="default" r:id="${ownHeaderId}"/>`);
    expect(zip.file('word/refheader1.xml')).toBeNull();
  });

  it('does not copy headers when brand.referenceHeaders is false', async () => {
    const zip = await renderWithReference(await buildReferenceWithHeaders(), { referenceHeaders: false });
    expect(Object.keys(zip.files).some((f) => f.includes('refheader') || f.includes('reffooter'))).toBe(false);
    expect(await zip.file('word/footer1.xml')!.async('string')).toContain('Página');
  });
});

describe('table header color resolution', () => {
  it('uses the reference Heading1 color, then brand.tableHeaderColor overrides it', async () => {
    const withRef = await renderWithReference(await buildReferenceWithHeaders());
    expect(await withRef.file('word/document.xml')!.async('string')).toContain('w:fill="8B0000"');

    const explicit = await renderWithReference(await buildReferenceWithHeaders(), {
      tableHeaderColor: '#112233',
    });
    expect(await explicit.file('word/document.xml')!.async('string')).toContain('w:fill="112233"');
  });

  it('falls back to primaryColor when the reference Heading1 has no color, and without reference', async () => {
    const noColor = await renderWithReference(await buildReferenceWithHeaders({ heading1Color: null }));
    expect(await noColor.file('word/document.xml')!.async('string')).toContain('w:fill="2B547E"');

    const config = loadConfig(path.join(FIXTURE_DIR, 'handover.config.yaml'));
    const buffer = await renderDocx({
      manual: parseManual('# M\n\n## 1. A\n\nTabla: D\n| A | B |\n|---|---|\n| 1 | 2 |\n'),
      config,
      manualDir: MANUAL_DIR,
      configDir: FIXTURE_DIR,
    });
    const zip = await JSZip.loadAsync(buffer);
    expect(await zip.file('word/document.xml')!.async('string')).toContain('w:fill="2B547E"');
  });

  describe('portrait captures and side-by-side figures', () => {
    function writePng(file: string, width: number, height: number): void {
      const png = new PNG({ width, height });
      png.data.fill(200);
      fs.writeFileSync(file, PNG.sync.write(png));
    }

    async function renderWithAssets(markdown: string): Promise<string> {
      const dir = makeTempDir();
      fs.mkdirSync(path.join(dir, 'assets'));
      writePng(path.join(dir, 'assets', 'phone.png'), 540, 1200);
      writePng(path.join(dir, 'assets', 'phone2.png'), 540, 1200);
      writePng(path.join(dir, 'assets', 'phone3.png'), 540, 1200);
      writePng(path.join(dir, 'assets', 'web.png'), 1280, 720);
      const config = loadConfig(path.join(FIXTURE_DIR, 'handover.config.yaml'));
      const manual = parseManual(`# Manual\n\n## 1. Capturas\n\n${markdown}\n`);
      expect(manual.problems).toEqual([]);
      const buffer = await renderDocx({ manual, config, manualDir: dir, configDir: FIXTURE_DIR });
      const zip = await JSZip.loadAsync(buffer);
      return zip.file('word/document.xml')!.async('string');
    }

    function extents(docXml: string): Array<{ cx: number; cy: number }> {
      return [...docXml.matchAll(/<wp:extent cx="(\d+)" cy="(\d+)"/g)].map((m) => ({
        cx: Number(m[1]),
        cy: Number(m[2]),
      }));
    }

    const EMU_PER_CM = 360000;

    it('caps portrait screenshots at 11 cm tall and keeps landscape ones unchanged', async () => {
      const docXml = await renderWithAssets('![Telefono](assets/phone.png)\n\n![Web](assets/web.png)');
      const sizes = extents(docXml).filter((e) => e.cx > 100000);
      const portrait = sizes.find((e) => e.cy > e.cx);
      const landscape = sizes.filter((e) => e.cx > e.cy).sort((a, b) => b.cx - a.cx)[0];
      expect(portrait).toBeDefined();
      expect(portrait!.cy).toBeLessThanOrEqual(11 * EMU_PER_CM + 20000);
      expect(portrait!.cy).toBeGreaterThan(10 * EMU_PER_CM);
      expect(portrait!.cy / portrait!.cx).toBeCloseTo(1200 / 540, 1);
      expect(landscape!.cx).toBeGreaterThan(15 * EMU_PER_CM);
    });

    it('renders consecutive images of one line in a borderless table row with one caption each', async () => {
      const docXml = await renderWithAssets(
        '![Inicio](assets/phone.png) ![Detalle](assets/phone2.png) ![Cierre](assets/phone3.png)',
      );
      expect(docXml.match(/<w:tbl>/g) ?? []).toHaveLength(1);
      const table = docXml.slice(docXml.indexOf('<w:tbl>'), docXml.indexOf('</w:tbl>'));
      expect(table.match(/<w:tc>/g) ?? []).toHaveLength(3);
      expect(table.match(/<w:drawing>/g) ?? []).toHaveLength(3);
      expect(table.match(/SEQ Figura/g) ?? []).toHaveLength(3);
      expect(table).toMatch(/<w:tblBorders>(?:(?!<\/w:tblBorders>).)*w:val="none"/s);
      expect(table).toContain('Inicio');
      expect(table).toContain('Detalle');
      expect(table).toContain('Cierre');
      const slot = extents(table).filter((e) => e.cx > 100000);
      for (const e of slot) {
        expect(e.cx).toBeLessThanOrEqual(((16 - 0.8) / 3) * EMU_PER_CM + 20000);
        expect(e.cy).toBeLessThanOrEqual(11 * EMU_PER_CM + 20000);
      }
    });
  });
});

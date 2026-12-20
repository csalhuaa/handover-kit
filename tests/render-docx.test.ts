import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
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
    const pendienteRun = findRunWithText(' Pendiente');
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

  it('inserts explicit page breaks before chapters with referenceDoc regardless of Heading1 style', async () => {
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
    expect(withBreaksXml.match(/<w:br w:type="page"\/>/g) ?? []).toHaveLength(2);
    expect(withBreaksXml).toMatch(/<w:br w:type="page"\/>[\s\S]*?1\. Primero/);
    expect(withBreaksXml).toMatch(/1\. Primero[\s\S]*?<w:br w:type="page"\/>[\s\S]*?2\. Segundo/);

    const withoutBreaksBuf = await renderDocx({
      manual,
      config,
      manualDir: MANUAL_DIR,
      configDir: tmpDir,
      chapterPageBreak: false,
    });
    const withoutBreaksXml = await (await JSZip.loadAsync(withoutBreaksBuf)).file('word/document.xml')!.async('string');
    // Without chapter breaks, the body still starts on a new page after the front matter (once).
    expect(withoutBreaksXml.match(/<w:br w:type="page"\/>/g) ?? []).toHaveLength(1);
    expect(withoutBreaksXml).toMatch(/<w:br w:type="page"\/>[\s\S]*?1\. Primero/);
    expect(withoutBreaksXml).not.toContain('<w:pageBreakBefore/>');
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

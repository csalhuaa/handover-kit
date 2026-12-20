import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config.js';
import { parseManual } from '../src/manual/parse.js';
import { computeTableColumnWidthsTwips, MissingImagesError, renderDocx, toBookmarkName } from '../src/manual/render-docx.js';

const FIXTURE_DIR = path.resolve('tests/fixtures/basic');
const MANUAL_DIR = path.join(FIXTURE_DIR, 'manual-usuario');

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

import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config.js';
import { parseManual } from '../src/manual/parse.js';
import { MissingImagesError, renderDocx } from '../src/manual/render-docx.js';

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
});

import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Document, Packer, Paragraph, TextRun } from 'docx';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  convertDocxToPdf,
  detectWordAvailable,
  findSofficeBinary,
  WORD_COM_SCRIPT,
} from '../src/pdf/convert.js';

describe('PDF converter method selection', () => {
  let tmpDir: string;

  beforeAll(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'handover-pdf-unit-'));
  });

  afterAll(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('prefers Microsoft Word COM on Windows when available', async () => {
    const runWordCom = vi.fn().mockResolvedValue(undefined);
    const findSoffice = vi.fn().mockResolvedValue('/usr/bin/soffice');
    const runLibreOffice = vi.fn().mockResolvedValue(undefined);

    const result = await convertDocxToPdf(
      path.join(tmpDir, 'in.docx'),
      path.join(tmpDir, 'out.pdf'),
      {
        platform: 'win32',
        detectWord: vi.fn().mockResolvedValue(true),
        runWordCom,
        findSoffice,
        runLibreOffice,
      },
    );

    expect(result.method).toBe('word');
    expect(result.fieldsUpdated).toBe(true);
    expect(runWordCom).toHaveBeenCalledTimes(1);
    expect(findSoffice).not.toHaveBeenCalled();
    expect(runLibreOffice).not.toHaveBeenCalled();
  });

  it('falls back to LibreOffice when Word is unavailable on Windows', async () => {
    const runWordCom = vi.fn().mockResolvedValue(undefined);
    const runLibreOffice = vi.fn().mockResolvedValue(undefined);

    const result = await convertDocxToPdf(
      path.join(tmpDir, 'in.docx'),
      path.join(tmpDir, 'out.pdf'),
      {
        platform: 'win32',
        detectWord: vi.fn().mockResolvedValue(false),
        runWordCom,
        findSoffice: vi.fn().mockResolvedValue('C:\\Program Files\\LibreOffice\\program\\soffice.exe'),
        runLibreOffice,
      },
    );

    expect(result.method).toBe('libreoffice');
    expect(result.fieldsUpdated).toBe(false);
    expect(result.message.toLowerCase()).toContain('warning');
    expect(runWordCom).not.toHaveBeenCalled();
    expect(runLibreOffice).toHaveBeenCalledTimes(1);
  });

  it('skips Word check on non-Windows platforms and uses LibreOffice', async () => {
    const detectWord = vi.fn().mockResolvedValue(true);
    const runLibreOffice = vi.fn().mockResolvedValue(undefined);

    const result = await convertDocxToPdf(
      path.join(tmpDir, 'in.docx'),
      path.join(tmpDir, 'out.pdf'),
      {
        platform: 'linux',
        detectWord,
        findSoffice: vi.fn().mockResolvedValue('/usr/bin/soffice'),
        runLibreOffice,
      },
    );

    expect(result.method).toBe('libreoffice');
    expect(result.fieldsUpdated).toBe(false);
    expect(detectWord).not.toHaveBeenCalled();
    expect(runLibreOffice).toHaveBeenCalledTimes(1);
  });

  it('returns method none with a helpful message when neither converter exists', async () => {
    const result = await convertDocxToPdf(
      path.join(tmpDir, 'in.docx'),
      path.join(tmpDir, 'out.pdf'),
      {
        platform: 'win32',
        detectWord: vi.fn().mockResolvedValue(false),
        findSoffice: vi.fn().mockResolvedValue(null),
      },
    );

    expect(result.method).toBe('none');
    expect(result.fieldsUpdated).toBe(false);
    expect(result.message.length).toBeGreaterThan(20);
  });

  it('exports PDF via Word COM with heading bookmarks, structure tags, and two field/TOC update passes', () => {
    expect(WORD_COM_SCRIPT).toContain(
      '$doc.ExportAsFixedFormat($pdfPath, 17, $false, 0, 0, 1, 1, 0, $true, $true, 1, $true)',
    );
    expect(WORD_COM_SCRIPT.match(/\$doc\.Fields\.Update\(\)/g)).toHaveLength(2);
    expect(WORD_COM_SCRIPT.match(/\$toc\.Update\(\)/g)).toHaveLength(2);
    expect(WORD_COM_SCRIPT.match(/\$tof\.Update\(\)/g)).toHaveLength(2);
  });
});

describe('PDF converter real integration', () => {
  it('converts a generated .docx to a valid %PDF when Word or LibreOffice is installed', async () => {
    const hasWord = await detectWordAvailable();
    const soffice = await findSofficeBinary();

    if (!hasWord && !soffice) {
      return;
    }

    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'handover-pdf-int-'));
    try {
      const docxPath = path.join(tmpDir, 'sample.docx');
      const pdfPath = path.join(tmpDir, 'sample.pdf');

      const doc = new Document({
        sections: [
          {
            children: [
              new Paragraph({
                children: [new TextRun('Handover PDF conversion smoke test')],
              }),
            ],
          },
        ],
      });

      const buffer = await Packer.toBuffer(doc);
      await fs.writeFile(docxPath, buffer);

      const result = await convertDocxToPdf(docxPath, pdfPath);
      expect(['word', 'libreoffice']).toContain(result.method);
      if (hasWord) {
        expect(result.method).toBe('word');
        expect(result.fieldsUpdated).toBe(true);
      }

      const pdfBuffer = await fs.readFile(pdfPath);
      expect(pdfBuffer.subarray(0, 4).toString('ascii')).toBe('%PDF');
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  }, 60_000);
});

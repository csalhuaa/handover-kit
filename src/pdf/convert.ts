import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const DEFAULT_TIMEOUT_MS = 120_000;
const DETECT_TIMEOUT_MS = 10_000;

export type PdfConversionMethod = 'word' | 'libreoffice' | 'none';

export interface PdfConvertResult {
  method: PdfConversionMethod;
  fieldsUpdated: boolean;
  message: string;
}

export interface PdfConvertDeps {
  platform?: NodeJS.Platform;
  timeoutMs?: number;
  detectWord?: () => Promise<boolean>;
  runWordCom?: (docxPath: string, pdfPath: string, timeoutMs: number) => Promise<void>;
  findSoffice?: () => Promise<string | null>;
  runLibreOffice?: (
    sofficePath: string,
    docxPath: string,
    pdfPath: string,
    timeoutMs: number,
  ) => Promise<void>;
}

export const WORD_COM_SCRIPT = [
  "$ErrorActionPreference = 'Stop'",
  '$docxPath = $env:HANDOVER_DOCX_PATH',
  '$pdfPath = $env:HANDOVER_PDF_PATH',
  '$word = $null',
  '$doc = $null',
  'try {',
  '  $word = New-Object -ComObject Word.Application',
  '  $word.Visible = $false',
  '  $word.DisplayAlerts = 0',
  '  $doc = $word.Documents.Open($docxPath, $false, $true)',
  '  $doc.Fields.Update() | Out-Null',
  '  foreach ($toc in $doc.TablesOfContents) { $toc.Update() | Out-Null }',
  '  foreach ($tof in $doc.TablesOfFigures) { $tof.Update() | Out-Null }',
  '  $doc.Fields.Update() | Out-Null',
  '  foreach ($toc in $doc.TablesOfContents) { $toc.Update() | Out-Null }',
  '  foreach ($tof in $doc.TablesOfFigures) { $tof.Update() | Out-Null }',
  '  # 17 = wdExportFormatPDF; 1 = wdExportCreateHeadingBookmarks; $true = DocStructureTags (accessibility)',
  '  $doc.ExportAsFixedFormat($pdfPath, 17, $false, 0, 0, 1, 1, 0, $true, $true, 1, $true)',
  '} finally {',
  '  if ($doc -ne $null) {',
  '    try { $doc.Close($false) } catch {}',
  '    [System.Runtime.InteropServices.Marshal]::ReleaseComObject($doc) | Out-Null',
  '  }',
  '  if ($word -ne $null) {',
  '    try { $word.Quit($false) } catch {}',
  '    [System.Runtime.InteropServices.Marshal]::ReleaseComObject($word) | Out-Null',
  '  }',
  '  [GC]::Collect()',
  '  [GC]::WaitForPendingFinalizers()',
  '}',
].join('\n');

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

export async function detectWordAvailable(): Promise<boolean> {
  if (process.platform !== 'win32') {
    return false;
  }

  try {
    await execFileAsync(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        "if (Test-Path 'Registry::HKEY_CLASSES_ROOT\\Word.Application\\CLSID') { exit 0 } else { exit 1 }",
      ],
      { timeout: DETECT_TIMEOUT_MS, windowsHide: true },
    );
    return true;
  } catch {
    return false;
  }
}

export async function runWordComConversion(
  docxPath: string,
  pdfPath: string,
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): Promise<void> {
  await execFileAsync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', WORD_COM_SCRIPT],
    {
      timeout: timeoutMs,
      windowsHide: true,
      env: {
        ...process.env,
        HANDOVER_DOCX_PATH: docxPath,
        HANDOVER_PDF_PATH: pdfPath,
      },
    },
  );
}

export async function findSofficeBinary(platform: NodeJS.Platform = process.platform): Promise<string | null> {
  const pathEnv = process.env.PATH ?? '';
  const pathEntries = pathEnv.split(path.delimiter).filter(Boolean);
  const names = platform === 'win32' ? ['soffice.exe', 'soffice.com', 'soffice'] : ['soffice'];

  for (const dir of pathEntries) {
    for (const name of names) {
      const candidate = path.join(dir, name);
      if (await fileExists(candidate)) {
        return candidate;
      }
    }
  }

  const usualPaths: string[] =
    platform === 'win32'
      ? [
          'C:\\Program Files\\LibreOffice\\program\\soffice.exe',
          'C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe',
        ]
      : platform === 'darwin'
        ? ['/Applications/LibreOffice.app/Contents/MacOS/soffice']
        : ['/usr/bin/soffice', '/usr/local/bin/soffice', '/snap/bin/libreoffice'];

  for (const candidate of usualPaths) {
    if (await fileExists(candidate)) {
      return candidate;
    }
  }

  return null;
}

export async function runLibreOfficeConversion(
  sofficePath: string,
  docxPath: string,
  pdfPath: string,
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): Promise<void> {
  const tmpOutDir = await fs.mkdtemp(path.join(os.tmpdir(), 'handover-pdf-'));
  try {
    await execFileAsync(
      sofficePath,
      ['--headless', '--convert-to', 'pdf', '--outdir', tmpOutDir, docxPath],
      { timeout: timeoutMs, windowsHide: true },
    );

    const expectedName = `${path.basename(docxPath, path.extname(docxPath))}.pdf`;
    const generatedPdf = path.join(tmpOutDir, expectedName);
    if (!(await fileExists(generatedPdf))) {
      throw new Error(`LibreOffice completed without producing expected PDF at "${generatedPdf}".`);
    }

    await fs.copyFile(generatedPdf, pdfPath);
  } finally {
    await fs.rm(tmpOutDir, { recursive: true, force: true });
  }
}

export async function convertDocxToPdf(
  docxPath: string,
  pdfPath: string,
  deps: PdfConvertDeps = {},
): Promise<PdfConvertResult> {
  const platform = deps.platform ?? process.platform;
  const timeoutMs = deps.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const detectWord = deps.detectWord ?? detectWordAvailable;
  const runWordCom = deps.runWordCom ?? runWordComConversion;
  const findSoffice = deps.findSoffice ?? (() => findSofficeBinary(platform));
  const runLibreOffice = deps.runLibreOffice ?? runLibreOfficeConversion;

  const resolvedDocx = path.resolve(docxPath);
  const resolvedPdf = path.resolve(pdfPath);
  await fs.mkdir(path.dirname(resolvedPdf), { recursive: true });

  if (platform === 'win32' && (await detectWord())) {
    await runWordCom(resolvedDocx, resolvedPdf, timeoutMs);
    return {
      method: 'word',
      fieldsUpdated: true,
      message: 'PDF generated with Microsoft Word (fields and indexes updated).',
    };
  }

  const sofficePath = await findSoffice();
  if (sofficePath) {
    await runLibreOffice(sofficePath, resolvedDocx, resolvedPdf, timeoutMs);
    return {
      method: 'libreoffice',
      fieldsUpdated: false,
      message:
        'PDF generated with LibreOffice. Warning: tables of contents, figures, and Word fields may not be updated; open the .docx in Microsoft Word to refresh fields if needed.',
    };
  }

  return {
    method: 'none',
    fieldsUpdated: false,
    message:
      'Neither Microsoft Word (Windows) nor LibreOffice (soffice) was found. Only the .docx was generated. To produce the PDF, install LibreOffice or open the .docx in Microsoft Word, update all fields (Ctrl+A, F9), and export as PDF.',
  };
}

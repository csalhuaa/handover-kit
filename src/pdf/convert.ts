import { execFile, spawn, spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { homeDir, resolveToolOverride, type ToolLocation } from '../tools.js';
import { ensureProcessGone, killProcessTree, onProcessExit, runTracked, trackProcess } from '../proc.js';

const execFileAsync = promisify(execFile);

const DEFAULT_TIMEOUT_MS = 120_000;
const DETECT_TIMEOUT_MS = 10_000;

export type PdfConversionMethod = 'word' | 'libreoffice' | 'docker' | 'none';

export type PdfEngine = 'auto' | 'word' | 'libreoffice' | 'docker' | 'none';


export interface PdfConvertResult {
  method: PdfConversionMethod;
  fieldsUpdated: boolean;
  message: string;
}

export interface PdfConvertDeps {
  platform?: NodeJS.Platform;
  /** Motor pedido en el manifiesto (pdf.engine); por defecto auto. */
  engine?: PdfEngine;
  dockerImage?: string;
  detectDocker?: () => Promise<boolean>;
  runDocker?: (
    image: string,
    docxPath: string,
    pdfPath: string,
    timeoutMs: number,
  ) => Promise<void | { fieldsUpdated: boolean }>;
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
  /** Intérprete Python con el módulo uno para el camino que actualiza índices; null si no hay. */
  findLoPython?: (sofficePath: string) => Promise<string | null>;
  runLibreOfficeUno?: (
    sofficePath: string,
    pythonPath: string,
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
  "$before = @(Get-Process WINWORD -ErrorAction SilentlyContinue | ForEach-Object { $_.Id })",
  'try {',
  '  $word = New-Object -ComObject Word.Application',
  '  # Report the PID of this Word instance first, so the CLI can close it even if this script is killed.',
  "  $wordPid = @(Get-Process WINWORD -ErrorAction SilentlyContinue | Where-Object { $before -notcontains $_.Id } | ForEach-Object { $_.Id })",
  '  if ($wordPid.Count -eq 1) { [Console]::Out.WriteLine("HANDOVER_WORD_PID=$($wordPid[0])"); [Console]::Out.Flush() }',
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
  '    # Word can reject Quit while it is still busy after the export (RPC_E_CALL_REJECTED): retry.',
  '    # No arguments: Quit takes them by reference, and Quit($false) always throws (the document is already closed).',
  '    for ($i = 0; $i -lt 10; $i++) { try { $word.Quit(); break } catch { Start-Sleep -Milliseconds 500 } }',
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
  const child = spawn(
    'powershell.exe',
    // -EncodedCommand (UTF-16LE base64): Windows command-line quoting would otherwise mangle the script's quotes.
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(WORD_COM_SCRIPT, 'utf16le').toString('base64')],
    {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, HANDOVER_DOCX_PATH: docxPath, HANDOVER_PDF_PATH: pdfPath },
    },
  );
  const untrackShell = trackProcess(child.pid);
  let wordPid: number | undefined;
  let untrackWord = (): void => undefined;
  let stdout = '';
  let stderr = '';
  child.stdout?.on('data', (chunk: Buffer) => {
    stdout += chunk.toString('utf8');
    const match = /HANDOVER_WORD_PID=(\d+)/.exec(stdout);
    if (match && wordPid === undefined) {
      wordPid = Number(match[1]);
      untrackWord = trackProcess(wordPid);
    }
  });
  child.stderr?.on('data', (chunk: Buffer) => {
    stderr += chunk.toString('utf8');
  });
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        if (child.pid) killProcessTree(child.pid);
        reject(new Error(`Microsoft Word did not finish the conversion within ${Math.round(timeoutMs / 1000)} s.`));
      }, timeoutMs);
      child.on('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
      child.on('close', (code) => {
        clearTimeout(timer);
        if (code === 0) resolve();
        else {
          const tail = stderr.trim().split(/\r?\n/).slice(-3).join(' ');
          reject(new Error(`Microsoft Word conversion failed (exit ${code})${tail ? `: ${tail}` : ''}`));
        }
      });
    });
  } finally {
    untrackShell();
    // Word normally quits by itself; if it is still running (Quit rejected, script killed), close it.
    if (wordPid !== undefined) await ensureProcessGone(wordPid);
    untrackWord();
  }
}

/** Locates LibreOffice: env override, handover.yaml `tools.soffice`, PATH, then known install locations. */
export async function locateSoffice(
  platform: NodeJS.Platform = process.platform,
  env: NodeJS.ProcessEnv = process.env,
): Promise<ToolLocation> {
  const override = resolveToolOverride('soffice', env);
  if (override) return override;
  const pathEnv = env.PATH ?? env.Path ?? '';
  const pathEntries = pathEnv.split(path.delimiter).filter(Boolean);
  const names = platform === 'win32' ? ['soffice.exe', 'soffice.com', 'soffice'] : ['soffice'];

  for (const dir of pathEntries) {
    for (const name of names) {
      const candidate = path.join(dir, name);
      if (await fileExists(candidate)) {
        return { bin: candidate, source: 'path' };
      }
    }
  }

  const home = homeDir(env);
  const usualPaths: string[] =
    platform === 'win32'
      ? [
          'C:\\Program Files\\LibreOffice\\program\\soffice.exe',
          'C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe',
          ...(env.LOCALAPPDATA ? [path.join(env.LOCALAPPDATA, 'Programs', 'LibreOffice', 'program', 'soffice.exe')] : []),
        ]
      : platform === 'darwin'
        ? [
            '/Applications/LibreOffice.app/Contents/MacOS/soffice',
            path.join(home, 'Applications', 'LibreOffice.app', 'Contents', 'MacOS', 'soffice'),
          ]
        : ['/usr/bin/soffice', '/usr/local/bin/soffice', '/snap/bin/libreoffice', '/opt/libreoffice/program/soffice'];

  for (const candidate of usualPaths) {
    if (await fileExists(candidate)) {
      return { bin: candidate, source: 'known' };
    }
  }

  return { bin: null, source: null };
}

export async function findSofficeBinary(platform: NodeJS.Platform = process.platform): Promise<string | null> {
  return (await locateSoffice(platform)).bin;
}

export async function runLibreOfficeConversion(
  sofficePath: string,
  docxPath: string,
  pdfPath: string,
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): Promise<void> {
  const tmpOutDir = await fs.mkdtemp(path.join(os.tmpdir(), 'handover-pdf-'));
  try {
    // runTracked: on timeout or Ctrl+C it kills soffice.exe together with soffice.bin.
    await runTracked(sofficePath, ['--headless', '--convert-to', 'pdf', '--outdir', tmpOutDir, docxPath], {
      timeoutMs,
    });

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

const UPDATE_SCRIPT_NAME = 'lo_update_export.py';

/** Busca scripts/lo_update_export.py subiendo desde este archivo (src/pdf/ en desarrollo, dist/ empaquetado). */
export function locateUpdateScript(): string | null {
  let dir = path.dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 4; i += 1) {
    const candidate = path.join(dir, 'scripts', UPDATE_SCRIPT_NAME);
    if (fsSync.existsSync(candidate)) {
      return candidate;
    }
    dir = path.dirname(dir);
  }
  return null;
}

async function pythonHasUno(python: string): Promise<boolean> {
  try {
    await execFileAsync(python, ['-c', 'import uno'], { timeout: DETECT_TIMEOUT_MS, windowsHide: true });
    return true;
  } catch {
    return false;
  }
}

/**
 * Python con UNO: el que trae LibreOffice junto a soffice (Windows/macOS), o el python3
 * del sistema con el paquete python3-uno (Linux). null si ninguno sirve o falta el script.
 */
export async function findLibreOfficePython(sofficePath: string): Promise<string | null> {
  if (!locateUpdateScript()) {
    return null;
  }
  let programDir = path.dirname(sofficePath);
  try {
    programDir = path.dirname(await fs.realpath(sofficePath));
  } catch {
    // se usa el directorio tal cual
  }
  const candidates = [
    path.join(programDir, process.platform === 'win32' ? 'python.exe' : 'python'),
    path.join(programDir, 'python3'),
  ];
  for (const candidate of candidates) {
    if ((await fileExists(candidate)) && (await pythonHasUno(candidate))) {
      return candidate;
    }
  }
  for (const name of process.platform === 'win32' ? [] : ['python3', 'python']) {
    if (await pythonHasUno(name)) {
      return name;
    }
  }
  return null;
}

export interface LoUnoIo {
  spawnSoffice: (sofficePath: string, args: string[]) => { kill: () => Promise<void> };
  runPython: (python: string, args: string[], timeoutMs: number) => Promise<void>;
}

const defaultLoUnoIo: LoUnoIo = {
  spawnSoffice(sofficePath, args) {
    const child = spawn(sofficePath, args, {
      stdio: 'ignore',
      windowsHide: true,
      detached: process.platform !== 'win32',
    });
    child.on('error', () => undefined);
    const untrack = trackProcess(child.pid);
    return {
      async kill() {
        untrack();
        const pid = child.pid;
        if (!pid) return;
        if (process.platform === 'win32') {
          // soffice.exe lanza soffice.bin: se mata el árbol completo.
          await execFileAsync('taskkill', ['/PID', String(pid), '/T', '/F'], {
            timeout: DETECT_TIMEOUT_MS,
            windowsHide: true,
          }).catch(() => undefined);
        } else {
          try {
            process.kill(-pid, 'SIGKILL');
          } catch {
            // ya terminó
          }
        }
      },
    };
  },
  async runPython(python, args, timeoutMs) {
    await runTracked(python, args, { timeoutMs });
  },
};

/**
 * Convierte con LibreOffice vía UNO: carga el documento, actualiza campos e índices
 * (TOC, figuras, tablas) y exporta el PDF. El CLI es dueño del proceso soffice: lo inicia
 * con un perfil temporal propio y lo termina siempre (también si el script agota el tiempo).
 */
export async function runLibreOfficeUnoConversion(
  sofficePath: string,
  pythonPath: string,
  docxPath: string,
  pdfPath: string,
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
  io: LoUnoIo = defaultLoUnoIo,
  scriptPath: string | null = locateUpdateScript(),
): Promise<void> {
  if (!scriptPath) {
    throw new Error(`Missing ${UPDATE_SCRIPT_NAME} in the package.`);
  }
  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), 'handover-lo-'));
  const pipeName = `handover_${crypto.randomBytes(6).toString('hex')}`;
  const tmpPdf = path.join(workDir, 'out.pdf');
  const soffice = io.spawnSoffice(sofficePath, [
    '--headless',
    '--invisible',
    '--norestore',
    '--nologo',
    '--nodefault',
    `--accept=pipe,name=${pipeName};urp;StarOffice.ComponentContext`,
    `-env:UserInstallation=${pathToFileURL(path.join(workDir, 'profile')).href}`,
  ]);
  try {
    await io.runPython(pythonPath, [scriptPath, pipeName, docxPath, tmpPdf], timeoutMs);
    if (!(await fileExists(tmpPdf))) {
      throw new Error(`LibreOffice (UNO) completed without producing expected PDF at "${tmpPdf}".`);
    }
    await fs.copyFile(tmpPdf, pdfPath);
  } finally {
    await soffice.kill();
    await fs.rm(workDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

export async function detectDockerAvailable(): Promise<boolean> {
  try {
    await execFileAsync('docker', ['version', '--format', '{{.Server.Version}}'], {
      timeout: DETECT_TIMEOUT_MS,
      windowsHide: true,
    });
    return true;
  } catch {
    return false;
  }
}

export type DockerPdfMode = 'uno' | 'plain';

export interface DockerExecResult {
  stdout?: string;
  stderr?: string;
}

export type DockerExec = (
  file: string,
  args: string[],
  options: { timeout: number; windowsHide: boolean },
) => Promise<DockerExecResult>;

const defaultDockerExec: DockerExec = async (file, args, options) => {
  const { stdout, stderr } = await execFileAsync(file, args, options);
  return { stdout: String(stdout ?? ''), stderr: String(stderr ?? '') };
};

export const DOCKER_PDF_SCRIPT = [
  'if [ -f /handover-scripts/lo_update_export.py ] && command -v python3 >/dev/null 2>&1 && python3 -c "import uno" >/dev/null 2>&1; then',
  '  echo HANDOVER_PDF_MODE=uno',
  '  soffice --headless --invisible --norestore --nologo --nodefault "--accept=pipe,name=$1;urp;StarOffice.ComponentContext" -env:UserInstallation=file:///tmp/lo-profile &',
  '  SOFFICE_PID=$!',
  '  python3 /handover-scripts/lo_update_export.py "$1" /data/input.docx /data/input.pdf',
  '  RC=$?',
  '  kill "$SOFFICE_PID" 2>/dev/null || true',
  '  wait "$SOFFICE_PID" 2>/dev/null || true',
  '  exit "$RC"',
  'fi',
  'echo HANDOVER_PDF_MODE=plain',
  'exec soffice --headless --convert-to pdf --outdir /data /data/input.docx',
].join('\n');

export function parseDockerPdfMode(stdout: string): DockerPdfMode {
  const match = /^HANDOVER_PDF_MODE=(uno|plain)\r?$/m.exec(stdout);
  return match?.[1] === 'uno' ? 'uno' : 'plain';
}

/**
 * Convierte con LibreOffice dentro de un contenedor efímero (--rm, nombre único).
 * Solo monta un directorio temporal con una copia del .docx y, en solo lectura, el script UNO;
 * no toca otros contenedores.
 */
export async function runDockerConversion(
  image: string,
  docxPath: string,
  pdfPath: string,
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
  exec: DockerExec = defaultDockerExec,
  scriptPath: string | null = locateUpdateScript(),
): Promise<{ fieldsUpdated: boolean }> {
  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), 'handover-pdf-docker-'));
  const containerName = `handover-pdf-${crypto.randomBytes(6).toString('hex')}`;
  const pipeName = `handover_${crypto.randomBytes(6).toString('hex')}`;
  // If the CLI is interrupted, remove this run's own container (only by its unique name).
  const unhookContainer = onProcessExit(() => {
    spawnSync('docker', ['rm', '-f', containerName], { stdio: 'ignore', windowsHide: true, timeout: 20_000 });
  });
  try {
    await fs.copyFile(docxPath, path.join(workDir, 'input.docx'));
    let stdout = '';
    try {
      const result = await exec(
        'docker',
        [
          'run',
          '--rm',
          '--name',
          containerName,
          '-v',
          `${workDir}:/data`,
          ...(scriptPath ? ['-v', `${path.dirname(scriptPath)}:/handover-scripts:ro`] : []),
          '-e',
          'HOME=/tmp',
          '--entrypoint',
          'sh',
          image,
          '-c',
          DOCKER_PDF_SCRIPT,
          'handover',
          pipeName,
        ],
        { timeout: timeoutMs, windowsHide: true },
      );
      stdout = String(result?.stdout ?? '');
    } catch (err) {
      // Si expiró el tiempo, el contenedor propio puede seguir vivo: se elimina solo por su nombre.
      await exec('docker', ['rm', '-f', containerName], {
        timeout: DETECT_TIMEOUT_MS,
        windowsHide: true,
      }).catch(() => undefined);
      throw err;
    }
    const generated = path.join(workDir, 'input.pdf');
    if (!(await fileExists(generated))) {
      throw new Error(`Docker conversion completed without producing expected PDF at "${generated}".`);
    }
    await fs.copyFile(generated, pdfPath);
    return { fieldsUpdated: parseDockerPdfMode(stdout) === 'uno' };
  } finally {
    unhookContainer();
    await fs.rm(workDir, { recursive: true, force: true });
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
  const findLoPython = deps.findLoPython ?? findLibreOfficePython;
  const runLibreOfficeUno = deps.runLibreOfficeUno ?? runLibreOfficeUnoConversion;

  const engine = deps.engine ?? 'auto';
  const detectDocker = deps.detectDocker ?? detectDockerAvailable;
  const runDocker = deps.runDocker ?? runDockerConversion;
  const dockerImage = deps.dockerImage;

  const resolvedDocx = path.resolve(docxPath);
  const resolvedPdf = path.resolve(pdfPath);

  const none = (): PdfConvertResult => ({
    method: 'none',
    fieldsUpdated: false,
    message: NO_ENGINE_MESSAGE,
  });

  if (engine === 'none') {
    return none();
  }

  await fs.mkdir(path.dirname(resolvedPdf), { recursive: true });

  if ((engine === 'auto' || engine === 'word') && platform === 'win32' && (await detectWord())) {
    await runWordCom(resolvedDocx, resolvedPdf, timeoutMs);
    return {
      method: 'word',
      fieldsUpdated: true,
      message: 'PDF generated with Microsoft Word (fields and indexes updated).',
    };
  }

  if (engine === 'auto' || engine === 'libreoffice') {
    const sofficePath = await findSoffice();
    if (sofficePath) {
      const loPython = await findLoPython(sofficePath);
      let unoWarning = '';
      if (loPython) {
        try {
          await runLibreOfficeUno(sofficePath, loPython, resolvedDocx, resolvedPdf, timeoutMs);
          return {
            method: 'libreoffice',
            fieldsUpdated: true,
            message: 'PDF generated with LibreOffice (fields and indexes updated).',
          };
        } catch (err) {
          const stderrTail = String((err as { stderr?: unknown })?.stderr ?? '')
            .trim()
            .split(/\r?\n/)
            .filter(Boolean)
            .slice(-1)[0];
          unoWarning = ` The index-updating path failed (${err instanceof Error ? err.message.split('\n')[0] : String(err)}${stderrTail ? `: ${stderrTail}` : ''}); plain conversion was used.`;
        }
      } else {
        unoWarning =
          ' The index-updating path is unavailable (needs LibreOffice Python with UNO; on Linux install python3-uno).';
      }
      await runLibreOffice(sofficePath, resolvedDocx, resolvedPdf, timeoutMs);
      return {
        method: 'libreoffice',
        fieldsUpdated: false,
        message: `PDF generated with LibreOffice. Warning: tables of contents, figures, and Word fields may not be updated (page numbers missing); open the .docx in Microsoft Word to refresh fields if needed.${unoWarning}`,
      };
    }
  }

  // Docker solo cuando se pide de forma explícita; nunca con auto.
  if (engine === 'docker' && !dockerImage) {
    return {
      method: 'none',
      fieldsUpdated: false,
      message:
        'pdf.engine: docker requires pdf.image in handover.yaml (a LibreOffice image your organization trusts, with soffice on PATH). Only the .docx was generated.',
    };
  }
  if (engine === 'docker' && dockerImage && (await detectDocker())) {
    const dockerResult = await runDocker(dockerImage, resolvedDocx, resolvedPdf, timeoutMs);
    const fieldsUpdated = dockerResult?.fieldsUpdated ?? false;
    if (fieldsUpdated) {
      return {
        method: 'docker',
        fieldsUpdated: true,
        message: `PDF generated with LibreOffice in Docker (${dockerImage}) (fields and indexes updated).`,
      };
    }
    return {
      method: 'docker',
      fieldsUpdated: false,
      message: `PDF generated with LibreOffice in Docker (${dockerImage}). Warning: Word fields and indexes may not be updated; the image lacks python3-uno.`,
    };
  }

  return none();
}

const NO_ENGINE_MESSAGE =
  'No PDF engine available (Microsoft Word, LibreOffice or Docker). Only the .docx was generated. To get PDFs: install LibreOffice or Word, or set pdf.engine: docker in handover.yaml.';

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ConfigError, loadConfig, type HandoverConfig, type Locale } from './config.js';
import { getStrings } from './i18n.js';
import {
  analyzeMandatoryChapters,
  countProcedures,
  lintManual,
  type Issue,
} from './manual/lint.js';
import { parseManual } from './manual/parse.js';
import { MissingImagesError, renderDocx } from './manual/render-docx.js';
import { convertDocxToPdf, type PdfConvertResult } from './pdf/convert.js';
import { listRecipeShots, runRecapture } from './recapture/run.js';
import type { RecaptureOptions, RecaptureResult } from './recapture/types.js';

export interface CliIo {
  log: (msg: string) => void;
  warn: (msg: string) => void;
  error: (msg: string) => void;
}

export interface CliDeps {
  io?: CliIo;
  convertPdf?: (docxPath: string, pdfPath: string) => Promise<PdfConvertResult>;
  recapture?: (options: RecaptureOptions) => Promise<RecaptureResult>;
  templatePath?: string;
}

const DEFAULT_IO: CliIo = {
  log: (msg) => console.log(msg),
  warn: (msg) => console.warn(msg),
  error: (msg) => console.error(msg),
};

const DEFAULT_DIR = 'docs/handover';

const DEFAULT_CONFIG_YAML = `# Configuración de handover-kit
locale: es                    # es | en: textos del documento («Figura», «Tabla», «Página», «Contenido»)
organization: "Nombre de la organización"
author: "Equipo de entrega"
brand:
  primaryColor: "#1F3A5F"     # títulos y encabezados de tabla (hex de 6 dígitos)
  # logo: assets/logo.png     # opcional; ruta relativa a docs/handover/
  font: Calibri
app:
  baseUrl: http://localhost:3000
  viewport:
    width: 1366
    height: 800
  roles:                      # credenciales SOLO por variables de entorno, nunca en este archivo
    - id: admin
      name: Administrador
      userEnv: HANDOVER_ADMIN_USER
      passwordEnv: HANDOVER_ADMIN_PASSWORD
`;

const EXAMPLE_LOGIN_RECIPE = `// Receta especial de inicio de sesión para handover recapture.
// Firma requerida: export async function login(page, { user, password })
// Las credenciales llegan desde las variables de entorno definidas en handover.config.yaml.
// Si la aplicación no requiere inicio de sesión (recetas sin "role", o rol sin userEnv/passwordEnv),
// este archivo no es necesario.
export async function login(page, { user, password }) {
  await page.goto('/login');
  await page.getByLabel('Usuario').fill(user);
  await page.getByLabel('Contraseña').fill(password);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await page.waitForLoadState('networkidle');
}
`;

const EXAMPLE_CAPTURE_RECIPE = `// Ejemplo de receta de captura para handover recapture.
// Este archivo termina en .example, por lo que handover recapture y lint lo ignoran.
// Copie o renombre este archivo a "<modulo>.capture.mjs" para activarlo.
//
// Si usa "role" y ese rol define userEnv y passwordEnv en handover.config.yaml,
// handover recapture ejecuta primero login(page, { user, password }) desde _login.capture.mjs.
// Si la aplicación no tiene login, omita "role" (o defina un rol sin userEnv/passwordEnv).
export default {
  // Opcional: id del rol en config.app.roles. Omita esta línea para capturas sin sesión.
  role: 'admin',
  shots: [
    {
      // Nombre del archivo de salida: manual-usuario/assets/admin-panel.png
      name: 'admin-panel',
      // Ruta relativa a app.baseUrl
      path: '/dashboard',
      // Opcional: acciones antes de la captura (abrir menú, pestaña, filtro, etc.)
      async before(page) {
        await page.getByRole('button', { name: 'Mes' }).click();
      },
      // Opcional: espera adicional (ms) tras before() y networkidle (por defecto: 300)
      waitMs: 500,
    },
    {
      name: 'admin-filtro-detalle',
      path: '/dashboard',
      // Opcional: recorte por locator de Playwright (NO use { x, y, width, height } ni string)
      clip: { locator: '[role="listbox"]', padding: 16 },
      // Opcional: selectores CSS/Playwright para ocultar datos sensibles
      mask: ['.dato-sensible'],
      // Opcional: captura de página completa (por defecto: false)
      // fullPage: false,
    },
  ],
};
`;

const HANDOVER_GITIGNORE = `manual-usuario/dist/
`;

const EXAMPLE_STATIC_TXT = `# Lista de imágenes estáticas (diagramas, logos, etc.) que no tienen receta en captures/.
# Un nombre de archivo por línea; las líneas que comienzan con # se ignoran.
# logo.png
# diagrama-flujo.png
`;

function resolveTemplateManualPath(override?: string): string {
  if (override) {
    return path.resolve(override);
  }
  const here = path.dirname(fileURLToPath(import.meta.url));
  return path.resolve(here, '..', 'templates', 'manual-usuario', 'manual.md');
}

function formatIssue(issue: Issue): string {
  const loc = issue.line !== undefined ? `${issue.file}:${issue.line}` : issue.file;
  return `  ${loc} [${issue.code}] ${issue.message}`;
}

function printGroupedIssues(
  errors: Issue[],
  warnings: Issue[],
  locale: Locale,
  io: CliIo,
): void {
  const cli = getStrings(locale).cli;
  if (errors.length > 0) {
    io.error(`${cli.errorsHeading} (${errors.length}):`);
    for (const err of errors) {
      io.error(formatIssue(err));
    }
  }
  if (warnings.length > 0) {
    io.warn(`${cli.warningsHeading} (${warnings.length}):`);
    for (const warn of warnings) {
      io.warn(formatIssue(warn));
    }
  }
}

function parseDirOnlyArgs(
  command: string,
  args: string[],
  locale: Locale,
): { dir: string; help: boolean } {
  const cli = getStrings(locale).cli;
  let dir = DEFAULT_DIR;
  let help = false;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--dir') {
      const next = args[i + 1];
      if (!next || next.startsWith('--')) {
        throw new Error(cli.optionRequiresArg('--dir'));
      }
      dir = next;
      i++;
    } else if (arg.startsWith('--dir=')) {
      dir = arg.slice('--dir='.length);
    } else if (arg === '--help' || arg === '-h') {
      help = true;
    } else {
      throw new Error(cli.unknownOption(command, arg));
    }
  }

  return { dir, help };
}

function parseBuildArgs(
  args: string[],
  locale: Locale,
): { dir: string; out?: string; noPdf: boolean; help: boolean } {
  const cli = getStrings(locale).cli;
  let dir = DEFAULT_DIR;
  let out: string | undefined;
  let noPdf = false;
  let help = false;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--dir') {
      const next = args[i + 1];
      if (!next || next.startsWith('--')) {
        throw new Error(cli.optionRequiresArg('--dir'));
      }
      dir = next;
      i++;
    } else if (arg.startsWith('--dir=')) {
      dir = arg.slice('--dir='.length);
    } else if (arg === '--out') {
      const next = args[i + 1];
      if (!next || next.startsWith('--')) {
        throw new Error(cli.optionRequiresArg('--out'));
      }
      out = next;
      i++;
    } else if (arg.startsWith('--out=')) {
      out = arg.slice('--out='.length);
    } else if (arg === '--no-pdf') {
      noPdf = true;
    } else if (arg === '--help' || arg === '-h') {
      help = true;
    } else {
      throw new Error(cli.unknownOption('build', arg));
    }
  }

  return { dir, out, noPdf, help };
}

function parseRecaptureArgs(
  args: string[],
  locale: Locale,
): { dir: string; only?: string; role?: string; headed: boolean; help: boolean } {
  const cli = getStrings(locale).cli;
  let dir = DEFAULT_DIR;
  let only: string | undefined;
  let role: string | undefined;
  let headed = false;
  let help = false;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--dir') {
      const next = args[i + 1];
      if (!next || next.startsWith('--')) {
        throw new Error(cli.optionRequiresArg('--dir'));
      }
      dir = next;
      i++;
    } else if (arg.startsWith('--dir=')) {
      dir = arg.slice('--dir='.length);
    } else if (arg === '--only') {
      const next = args[i + 1];
      if (!next || next.startsWith('--')) {
        throw new Error(cli.optionRequiresArg('--only'));
      }
      only = next;
      i++;
    } else if (arg.startsWith('--only=')) {
      only = arg.slice('--only='.length);
    } else if (arg === '--role') {
      const next = args[i + 1];
      if (!next || next.startsWith('--')) {
        throw new Error(cli.optionRequiresArg('--role'));
      }
      role = next;
      i++;
    } else if (arg.startsWith('--role=')) {
      role = arg.slice('--role='.length);
    } else if (arg === '--headed') {
      headed = true;
    } else if (arg === '--help' || arg === '-h') {
      help = true;
    } else {
      throw new Error(cli.unknownOption('recapture', arg));
    }
  }

  return { dir, only, role, headed, help };
}

function detectLocaleFromDir(configDir: string): Locale {
  try {
    const cfg = loadConfig(path.join(configDir, 'handover.config.yaml'));
    return cfg.locale;
  } catch {
    return 'es';
  }
}

export async function runInit(args: string[], deps: CliDeps = {}): Promise<number> {
  const io = deps.io ?? DEFAULT_IO;
  const { dir, help } = parseDirOnlyArgs('init', args, 'es');
  if (help) {
    io.log(getStrings('es').cli.usage);
    return 0;
  }

  const configDir = path.resolve(dir);
  const locale = detectLocaleFromDir(configDir);
  const cli = getStrings(locale).cli;

  const manualDir = path.join(configDir, 'manual-usuario');
  const assetsDir = path.join(manualDir, 'assets');
  const capturesDir = path.join(manualDir, 'captures');

  fs.mkdirSync(assetsDir, { recursive: true });
  fs.mkdirSync(capturesDir, { recursive: true });

  const templateManualPath = resolveTemplateManualPath(deps.templatePath);
  const templateContent = fs.readFileSync(templateManualPath, 'utf8');

  const filesToWrite: Array<{ target: string; content: string }> = [
    { target: path.join(configDir, 'handover.config.yaml'), content: DEFAULT_CONFIG_YAML },
    { target: path.join(configDir, '.gitignore'), content: HANDOVER_GITIGNORE },
    { target: path.join(manualDir, 'manual.md'), content: templateContent },
    { target: path.join(capturesDir, '_login.capture.mjs'), content: EXAMPLE_LOGIN_RECIPE },
    { target: path.join(capturesDir, 'ejemplo.capture.mjs.example'), content: EXAMPLE_CAPTURE_RECIPE },
    { target: path.join(capturesDir, 'static.txt'), content: EXAMPLE_STATIC_TXT },
  ];

  let created = 0;
  let skipped = 0;

  for (const item of filesToWrite) {
    if (fs.existsSync(item.target)) {
      io.log(cli.initSkipped(item.target));
      skipped++;
    } else {
      fs.mkdirSync(path.dirname(item.target), { recursive: true });
      fs.writeFileSync(item.target, item.content, 'utf8');
      io.log(cli.initCreated(item.target));
      created++;
    }
  }

  io.log(cli.initDone(created, skipped));
  return 0;
}

function parseLintArgs(
  args: string[],
  locale: Locale,
): { dir: string; refs: boolean; help: boolean } {
  const cli = getStrings(locale).cli;
  let dir = DEFAULT_DIR;
  let refs = false;
  let help = false;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--dir') {
      const next = args[i + 1];
      if (!next || next.startsWith('--')) {
        throw new Error(cli.optionRequiresArg('--dir'));
      }
      dir = next;
      i++;
    } else if (arg.startsWith('--dir=')) {
      dir = arg.slice('--dir='.length);
    } else if (arg === '--refs') {
      refs = true;
    } else if (arg === '--help' || arg === '-h') {
      help = true;
    } else {
      throw new Error(cli.unknownOption('lint', arg));
    }
  }

  return { dir, refs, help };
}

export async function runLint(args: string[], deps: CliDeps = {}): Promise<number> {
  const io = deps.io ?? DEFAULT_IO;
  const { dir, refs, help } = parseLintArgs(args, 'es');
  if (help) {
    io.log(getStrings('es').cli.usage);
    return 0;
  }

  const configDir = path.resolve(dir);
  const configPath = path.join(configDir, 'handover.config.yaml');
  const manualDir = path.join(configDir, 'manual-usuario');
  const manualPath = path.join(manualDir, 'manual.md');

  let config: HandoverConfig | undefined;
  let locale: Locale = 'es';
  try {
    config = loadConfig(configPath);
    locale = config.locale;
  } catch {
    config = undefined;
  }

  const cli = getStrings(locale).cli;

  if (!fs.existsSync(manualPath)) {
    io.error(cli.manualNotFound(manualPath));
    return 1;
  }

  const markdown = fs.readFileSync(manualPath, 'utf8');
  const parsed = parseManual(markdown);
  const result = await lintManual({
    dir: configDir,
    config,
    ast: parsed,
    markdownText: markdown,
  });

  if (result.errors.length === 0 && result.warnings.length === 0) {
    io.log(cli.lintClean);
  } else {
    printGroupedIssues(result.errors, result.warnings, locale, io);
    io.log(cli.lintSummary(result.errors.length, result.warnings.length));
  }

  if (refs) {
    if (result.references.length === 0) {
      io.log(cli.refsNone);
    } else {
      io.log(`${cli.refsHeading} (${result.references.length}):`);
      for (const ref of result.references) {
        const resolved = ref.target ?? cli.refUnresolved;
        io.log(`  ${ref.file}:${ref.line}  ${ref.raw} -> ${resolved}`);
      }
    }
  }

  return result.errors.length > 0 ? 1 : 0;
}

export async function runBuild(args: string[], deps: CliDeps = {}): Promise<number> {
  const io = deps.io ?? DEFAULT_IO;
  const { dir, out, noPdf, help } = parseBuildArgs(args, 'es');
  if (help) {
    io.log(getStrings('es').cli.usage);
    return 0;
  }

  const configDir = path.resolve(dir);
  const configPath = path.join(configDir, 'handover.config.yaml');
  const manualDir = path.join(configDir, 'manual-usuario');
  const manualPath = path.join(manualDir, 'manual.md');
  const outPath = out
    ? path.resolve(out)
    : path.join(manualDir, 'dist', 'manual.docx');

  const config = loadConfig(configPath);
  const cli = getStrings(config.locale).cli;

  if (!fs.existsSync(manualPath)) {
    io.error(cli.manualNotFound(manualPath));
    return 1;
  }

  const markdown = fs.readFileSync(manualPath, 'utf8');
  const parsed = parseManual(markdown);

  const lintResult = await lintManual({
    dir: configDir,
    config,
    ast: parsed,
    markdownText: markdown,
  });

  if (lintResult.errors.length > 0) {
    printGroupedIssues(lintResult.errors, [], config.locale, io);
    io.error(cli.buildAbortedLint(lintResult.errors.length));
    return 1;
  }

  if (lintResult.warnings.length > 0) {
    io.warn(cli.buildWarningsCount(lintResult.warnings.length));
  }

  const buffer = await renderDocx({
    manual: parsed,
    config,
    manualDir,
    configDir,
  });

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, buffer);

  io.log(cli.buildSuccess(outPath, parsed.counts));

  if (!noPdf) {
    const pdfPath = /\.docx$/i.test(outPath)
      ? outPath.replace(/\.docx$/i, '.pdf')
      : `${outPath}.pdf`;
    const convertPdf = deps.convertPdf ?? ((d, p) => convertDocxToPdf(d, p));
    const pdfResult = await convertPdf(outPath, pdfPath);
    io.log(cli.pdfResult(pdfResult.method));
  }

  return 0;
}

export async function runRecaptureCommand(args: string[], deps: CliDeps = {}): Promise<number> {
  const io = deps.io ?? DEFAULT_IO;
  const { dir, only, role, headed, help } = parseRecaptureArgs(args, 'es');
  if (help) {
    io.log(getStrings('es').cli.usage);
    return 0;
  }

  const configDir = path.resolve(dir);
  const configPath = path.join(configDir, 'handover.config.yaml');
  const manualDir = path.join(configDir, 'manual-usuario');

  const config = loadConfig(configPath);
  const cli = getStrings(config.locale).cli;

  if (!config.app.baseUrl) {
    io.error(cli.recaptureMissingBaseUrl);
    return 1;
  }

  const recaptureFn = deps.recapture ?? runRecapture;
  const result = await recaptureFn({
    manualDir,
    app: {
      baseUrl: config.app.baseUrl,
      viewport: config.app.viewport,
      roles: config.app.roles,
    },
    only,
    role,
    headless: !headed,
    locale: config.locale,
  });

  if (result.captured.length === 0 && result.failed.length === 0) {
    io.log(cli.recaptureNoShots);
    return 0;
  }

  if (result.captured.length > 0) {
    io.log(cli.recaptureCaptured(result.captured.length));
    for (const name of result.captured) {
      io.log(`  - ${name}`);
    }
  }

  if (result.failed.length > 0) {
    io.error(cli.recaptureFailed(result.failed.length));
    for (const item of result.failed) {
      io.error(`  - ${item.name}: ${item.error}`);
    }
    return 1;
  }

  return 0;
}

export async function runStatus(args: string[], deps: CliDeps = {}): Promise<number> {
  const io = deps.io ?? DEFAULT_IO;
  const { dir, help } = parseDirOnlyArgs('status', args, 'es');
  if (help) {
    io.log(getStrings('es').cli.usage);
    return 0;
  }

  const configDir = path.resolve(dir);
  const configPath = path.join(configDir, 'handover.config.yaml');
  const manualDir = path.join(configDir, 'manual-usuario');
  const manualPath = path.join(manualDir, 'manual.md');

  const config = loadConfig(configPath);
  const cli = getStrings(config.locale).cli;

  if (!fs.existsSync(manualPath)) {
    io.error(cli.manualNotFound(manualPath));
    return 1;
  }

  const markdown = fs.readFileSync(manualPath, 'utf8');
  const parsed = parseManual(markdown);
  const lintResult = await lintManual({
    dir: configDir,
    config,
    ast: parsed,
    markdownText: markdown,
  });

  const chapters = analyzeMandatoryChapters(parsed, config);
  const proceduresCount = countProcedures(parsed, config.locale);

  let recipesCount = 0;
  const capturesDir = path.join(manualDir, 'captures');
  if (fs.existsSync(capturesDir) && fs.statSync(capturesDir).isDirectory()) {
    try {
      const shots = await listRecipeShots(manualDir, config.locale);
      recipesCount = shots.length;
    } catch {
      recipesCount = 0;
    }
  }

  const docxPath = path.join(manualDir, 'dist', 'manual.docx');
  let lastBuildDate: string | null = null;
  if (fs.existsSync(docxPath)) {
    lastBuildDate = fs.statSync(docxPath).mtime.toISOString();
  }

  io.log(cli.statusTitle);
  io.log(`  ${cli.statusChapters(chapters.present.length, chapters.required.length, parsed.counts.chapters)}`);
  io.log(`  ${cli.statusProcedures(proceduresCount)}`);
  io.log(`  ${cli.statusFigures(parsed.counts.figures)}`);
  io.log(`  ${cli.statusTables(parsed.counts.tables)}`);
  io.log(`  ${cli.statusCallouts(parsed.counts.callouts)}`);
  io.log(`  ${cli.statusLint(lintResult.errors.length, lintResult.warnings.length)}`);
  io.log(`  ${cli.statusRecipes(recipesCount)}`);
  io.log(`  ${cli.statusLastBuild(lastBuildDate)}`);

  return 0;
}

export async function runCli(argv: string[], deps: CliDeps = {}): Promise<number> {
  const io = deps.io ?? DEFAULT_IO;
  const [command, ...rest] = argv;
  const defaultCli = getStrings('es').cli;

  if (!command || command === '--help' || command === '-h') {
    io.log(defaultCli.usage);
    return 0;
  }

  try {
    switch (command) {
      case 'init':
        return await runInit(rest, deps);
      case 'lint':
        return await runLint(rest, deps);
      case 'build':
        return await runBuild(rest, deps);
      case 'recapture':
        return await runRecaptureCommand(rest, deps);
      case 'status':
        return await runStatus(rest, deps);
      default:
        io.error(defaultCli.unknownCommand(command));
        io.log(defaultCli.usage);
        return 1;
    }
  } catch (err) {
    if (err instanceof ConfigError || err instanceof MissingImagesError) {
      io.error(err.message);
    } else {
      io.error(err instanceof Error ? err.message : String(err));
    }
    return 1;
  }
}

/**
 * Creation of the package and of its documents, shared by `handover init`, `handover new`
 * and the setup screen of `handover ui`. Never overwrites existing files.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Locale } from './config.js';
import { listDocumentMarkdownFiles } from './document.js';
import { findTemplatePlaceholdersOnLine } from './manual/lint.js';
import { getStrings } from './i18n.js';
import { DOCUMENT_CATALOG, MANIFEST_FILENAME, type DocumentType } from './manifest.js';

export interface ScaffoldLog {
  log: (message: string) => void;
  warn: (message: string) => void;
}

export interface ScaffoldCounts {
  created: number;
  skipped: number;
}

const EXAMPLE_LOGIN_RECIPE = `// Receta especial de inicio de sesión para handover recapture.
// Firma requerida: export async function login(page, { user, password })
// Las credenciales llegan desde las variables de entorno definidas en handover.yaml.
// Si la aplicación no requiere inicio de sesión (recetas sin "role", o rol sin userEnv/passwordEnv),
// este archivo no es necesario.
//
// EJEMPLO A ADAPTAR: la ruta, las etiquetas y el botón son inventados. Cámbielos por los de la
// pantalla de acceso real y borre la línea "throw" de abajo.
export async function login(page, { user, password }) {
  throw new Error('Adapte _login.capture.mjs a la pantalla de acceso real');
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
// Si usa "role" y ese rol define userEnv y passwordEnv en handover.yaml,
// handover recapture ejecuta primero login(page, { user, password }) desde _login.capture.mjs.
// Si la aplicación no tiene login, omita "role" (o defina un rol sin userEnv/passwordEnv).
export default {
  // Opcional: id del rol en config.app.roles. Omita esta línea para capturas sin sesión.
  role: 'admin',
  shots: [
    {
      // Nombre del archivo de salida: documents/manual-usuario/assets/admin-panel.png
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
      // Opcional: 'movil' emula un teléfono; 'computadora' usa app.viewport. Sin decirlo vale la vista del manual.
      // device: 'movil',
    },
  ],
};
`;

const HANDOVER_GITIGNORE = `documents/*/dist/
`;

const EXAMPLE_STATIC_TXT = `# Lista de imágenes estáticas (diagramas, logos, etc.) que no tienen receta en captures/.
# Un nombre de archivo por línea; las líneas que comienzan con # se ignoran.
# logo.png
# diagrama-flujo.png
`;

export function resolveTemplateDir(type: string): string {
  const here = path.dirname(fileURLToPath(import.meta.url));
  return path.resolve(here, '..', 'templates', type);
}

export const DEPLOYMENT_VARIANTS = ['servidor', 'movil'] as const;
export type DeploymentVariant = (typeof DEPLOYMENT_VARIANTS)[number];

/** Template folders of a document type, one per variant (only the deployment manual has two). */
export function templateDirsFor(type: string): Array<{ variant?: DeploymentVariant; dir: string }> {
  if (type !== 'manual-despliegue') return [{ dir: resolveTemplateDir(type) }];
  return [
    { variant: 'servidor', dir: resolveTemplateDir(type) },
    { variant: 'movil', dir: resolveTemplateDir(`${type}-movil`) },
  ];
}

/** The top-level markdown files of a folder, by name, with LF line endings. */
export function readMarkdownSet(dir: string): Map<string, string> {
  const files = new Map<string, string>();
  try {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.md')) continue;
      files.set(entry.name, fs.readFileSync(path.join(dir, entry.name), 'utf8').replace(/\r\n?/g, '\n'));
    }
  } catch {
    // A missing folder has no markdown.
  }
  return files;
}

/** True when every markdown file of the document is, word for word, one of a template of its type: nothing to lose. */
export function isUntouchedTemplate(docDir: string, type: string): boolean {
  const own = readMarkdownSet(docDir);
  if (own.size === 0) return false;
  return templateDirsFor(type).some(({ dir }) => {
    const template = readMarkdownSet(dir);
    return [...own].every(([name, text]) => template.get(name) === text);
  });
}

const TEMPLATE_SHARE = 0.85;

/**
 * True while almost every line is still one of the kit template (or there are no files yet). Not an exact
 * comparison: a document created with an older version of the kit, or with a word changed, is not written either.
 * Only for telling the reader; anything that deletes files asks isUntouchedTemplate.
 */
export function looksLikeTemplate(docDir: string, type: string): boolean {
  const own = readMarkdownSet(docDir);
  if (own.size === 0) return true;
  const linesOf = (files: Map<string, string>) =>
    [...files.values()].flatMap((text) => text.split('\n')).map((line) => line.trim()).filter((line) => line !== '');
  const lines = linesOf(own);
  return templateDirsFor(type).some(({ dir }) => {
    const template = readMarkdownSet(dir);
    const known = new Set(linesOf(template));
    const shared = lines.filter((line) => known.has(line)).length;
    if (shared < known.size * TEMPLATE_SHARE || shared < lines.length * TEMPLATE_SHARE) return false;
    // A certificate is mostly fixed text and blocks: with its holes filled it reads like the template and is written.
    const holes = placeholdersOf(template);
    return holes === 0 || placeholdersOf(own) * 2 > holes;
  });
}

/** `<...>` holes still in the text, comments apart. */
function placeholdersOf(files: Map<string, string>): number {
  return [...files.values()]
    .flatMap((text) => text.replace(/<!--[\s\S]*?-->/g, '').split('\n'))
    .reduce((n, line) => n + findTemplatePlaceholdersOnLine(line).length, 0);
}

/** Variant the files of an existing deployment manual come from, by their names; undefined when they say nothing. */
function variantOfFiles(docDir: string): DeploymentVariant | undefined {
  const own = [...readMarkdownSet(docDir).keys()];
  let best: { variant?: DeploymentVariant; count: number } = { count: 0 };
  for (const { variant, dir } of templateDirsFor('manual-despliegue')) {
    const names = readMarkdownSet(dir);
    // The cover is the same in both variants.
    const count = own.filter((name) => name !== '00-portada.md' && names.has(name)).length;
    if (count > best.count) best = { variant, count };
  }
  return best.variant;
}

function resolveTemplateManualPath(override?: string): string {
  if (override) {
    return path.resolve(override);
  }
  return path.join(resolveTemplateDir('manual-usuario'), 'manual.md');
}

function copyDirNoOverwrite(
  srcDir: string,
  destDir: string,
  cli: ReturnType<typeof getStrings>['cli'],
  io: ScaffoldLog,
): { created: number; skipped: number } {
  let created = 0;
  let skipped = 0;
  fs.mkdirSync(destDir, { recursive: true });

  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      const sub = copyDirNoOverwrite(srcPath, destPath, cli, io);
      created += sub.created;
      skipped += sub.skipped;
    } else if (entry.isFile()) {
      if (fs.existsSync(destPath)) {
        io.log(cli.initSkipped(destPath));
        skipped++;
      } else {
        fs.copyFileSync(srcPath, destPath);
        io.log(cli.initCreated(destPath));
        created++;
      }
    }
  }

  return { created, skipped };
}

function buildMinimalSkeleton(type: keyof typeof DOCUMENT_CATALOG, locale: Locale): string {
  const strings = getStrings(locale);
  const title = DOCUMENT_CATALOG[type].titles[locale];
  const { purpose, contents, references } = strings.newSkeleton;
  return `# ${title}
# {{product.name}}

[[TOC]]

## 1. ${purpose.title}

<!-- ${purpose.guide} -->

## 2. ${contents.title}

<!-- ${contents.guide} -->

## 3. ${references.title}

<!-- ${references.guide} -->

${references.block}
`;
}

/** Login and example recipes of a user manual (only the plain one gets them from `scaffoldPackage`). */
function manualCaptureFiles(capturesDir: string): Array<{ target: string; content: string }> {
  return [
    { target: path.join(capturesDir, '_login.capture.mjs'), content: EXAMPLE_LOGIN_RECIPE },
    { target: path.join(capturesDir, 'ejemplo.capture.mjs.example'), content: EXAMPLE_CAPTURE_RECIPE },
    { target: path.join(capturesDir, 'static.txt'), content: EXAMPLE_STATIC_TXT },
  ];
}

/** Puts a manual's own title on the cover line of its `manual.md`, when that line still is `previous`. */
export function setCoverTitle(docDir: string, previous: string, title: string): boolean {
  const file = path.join(docDir, 'manual.md');
  if (previous === title || !fs.existsSync(file)) return false;
  const text = fs.readFileSync(file, 'utf8');
  const first = /^# (.*?)(\r?)$/m.exec(text);
  // The template capitalizes differently from the catalog («Manual de Usuario»).
  if (!first || first[1].trim().toLowerCase() !== previous.toLowerCase()) return false;
  fs.writeFileSync(file, text.slice(0, first.index) + `# ${title}${first[2]}` + text.slice(first.index + first[0].length), 'utf8');
  return true;
}

/** The manifest, .gitignore and (unless `userManual` is false) the user manual with its example capture recipes. */
export function scaffoldPackage(options: {
  configDir: string;
  manifest: string;
  userManual?: boolean;
  templatePath?: string;
  locale: Locale;
  io: ScaffoldLog;
}): ScaffoldCounts {
  const { configDir, manifest, io } = options;
  const userManual = options.userManual ?? true;
  const cli = getStrings(options.locale).cli;
  const manualDir = path.join(configDir, 'documents', 'manual-usuario');
  const capturesDir = path.join(manualDir, 'captures');

  const manualFiles: Array<{ target: string; content: string }> = [];
  if (userManual) {
    fs.mkdirSync(path.join(manualDir, 'assets'), { recursive: true });
    fs.mkdirSync(capturesDir, { recursive: true });
    const templateContent = fs.readFileSync(resolveTemplateManualPath(options.templatePath), 'utf8');
    manualFiles.push(
      { target: path.join(manualDir, 'manual.md'), content: templateContent },
      ...manualCaptureFiles(capturesDir),
    );
  }

  // The manifest goes last: it is what makes the folder a package.
  const filesToWrite = [
    { target: path.join(configDir, '.gitignore'), content: HANDOVER_GITIGNORE },
    ...manualFiles,
    { target: path.join(configDir, MANIFEST_FILENAME), content: manifest },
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
  return { created, skipped };
}

/** False when switching the deployment manual to `variant` would throw away text someone wrote. */
export function canUseVariant(docDir: string, variant: DeploymentVariant): boolean {
  return readMarkdownSet(docDir).size === 0 || variantOfFiles(docDir) === variant || isUntouchedTemplate(docDir, 'manual-despliegue');
}

/** documents/<key>/ with its assets/ folder, filled from the kit template of `type` (a minimal skeleton without one). */
export function scaffoldDocument(options: {
  configDir: string;
  type: string;
  key: string;
  locale: Locale;
  io: ScaffoldLog;
  /** Deployment manual only: which variant to create in an empty folder. */
  variant?: DeploymentVariant;
  /** The variant was asked for by name: an unwritten manual of the other one is replaced, a written one is refused. */
  explicitVariant?: boolean;
  /** Visual guide only: the package has a user manual, whose screenshots the guide reuses. */
  hasUserManual?: boolean;
}): ScaffoldCounts {
  const { configDir, type, key, locale, io, variant, explicitVariant, hasUserManual } = options;
  const cli = getStrings(locale).cli;
  const docDir = path.join(configDir, 'documents', key);
  fs.mkdirSync(path.join(docDir, 'assets'), { recursive: true });

  let templateDir = resolveTemplateDir(type);
  if (type === 'manual-despliegue') {
    // A manual that already has files stays in its variant unless another one is asked for by name.
    const existing = variantOfFiles(docDir);
    const target = explicitVariant && variant ? variant : existing ?? variant ?? 'servidor';
    if (explicitVariant && existing !== target && isUntouchedTemplate(docDir, type)) {
      for (const name of readMarkdownSet(docDir).keys()) fs.rmSync(path.join(docDir, name));
    }
    templateDir = templateDirsFor(type).find((t) => t.variant === target)!.dir;
  }
  if (fs.existsSync(templateDir) && fs.statSync(templateDir).isDirectory()) {
    const counts = copyDirNoOverwrite(templateDir, docDir, cli, io);
    // An additional user manual captures its own screens, like the plain one.
    // A visual guide without a user manual in the package owns its own capture recipes too.
    const needsStandaloneCaptures =
      (type === 'manual-usuario' && key !== type) ||
      (type === 'guia-visual' && !hasUserManual);
    if (needsStandaloneCaptures) {
      const capturesDir = path.join(docDir, 'captures');
      fs.mkdirSync(capturesDir, { recursive: true });
      for (const item of manualCaptureFiles(capturesDir)) {
        if (fs.existsSync(item.target)) continue;
        fs.writeFileSync(item.target, item.content, 'utf8');
        io.log(cli.initCreated(item.target));
        counts.created++;
      }
    }
    return counts;
  }

  io.warn(cli.newNoTemplateNotice(key));
  const existingMd = listDocumentMarkdownFiles(docDir);
  const targetMd = path.join(docDir, 'manual.md');
  if (existingMd.length > 0 || fs.existsSync(targetMd)) {
    io.log(cli.initSkipped(targetMd));
    return { created: 0, skipped: 1 };
  }
  fs.writeFileSync(targetMd, buildMinimalSkeleton(type as DocumentType, locale), 'utf8');
  io.log(cli.initCreated(targetMd));
  return { created: 1, skipped: 0 };
}

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { detectSbomRecommendations } from './sbom-hints.js';

export interface RepoFacts {
  productName?: string;
  productNameSource?: string;
  version?: string;
  remote?: string;
  commit?: string;
  branch?: string;
  hints: string[];
}

export interface DetectedApp {
  /** Folder relative to the repository ("." for the root). */
  dir: string;
  tech: string;
}

/** Applications with a screen found in the repository, by where they run. */
export interface DetectedApps {
  web: DetectedApp[];
  mobile: DetectedApp[];
}

export type GitProbe = (args: string[], cwd: string) => string | null;

export const defaultGitProbe: GitProbe = (args, cwd) => {
  try {
    return execFileSync('git', args, {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 5000,
    }).trim();
  } catch {
    return null;
  }
};

/** Quita usuario y contraseña de una URL de remoto (conserva el usuario en esquemas ssh). */
export function stripUrlCredentials(url: string): string {
  const trimmed = url.trim();
  const m = /^([a-z][a-z0-9+.-]*:\/\/)([^/?#]*)@(.*)$/i.exec(trimmed);
  if (!m) return trimmed;
  const scheme = m[1].toLowerCase();
  const userinfo = m[2];
  if (scheme === 'ssh://' || scheme === 'git+ssh://') {
    if (userinfo.includes(':')) {
      return `${m[1]}${userinfo.slice(0, userinfo.indexOf(':'))}@${m[3]}`;
    }
    return trimmed;
  }
  return `${m[1]}${m[3]}`;
}

export function humanizeProductName(raw: string): string {
  const base = raw.includes('/') ? raw.slice(raw.lastIndexOf('/') + 1) : raw;
  return base
    .split(/[-_.\s]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function readText(file: string): string | null {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch {
    return null;
  }
}

function readJson(file: string): Record<string, unknown> | null {
  const text = readText(file);
  if (text === null) return null;
  try {
    const parsed: unknown = JSON.parse(text);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function str(v: unknown): string | undefined {
  return typeof v === 'string' && v.trim() ? v.trim() : undefined;
}

function detectProduct(repoDir: string): { name?: string; version?: string; source?: string } {
  const pkg = readJson(path.join(repoDir, 'package.json'));
  if (pkg && (str(pkg.name) || str(pkg.version))) {
    return { name: str(pkg.name), version: str(pkg.version), source: 'package.json' };
  }

  const composer = readJson(path.join(repoDir, 'composer.json'));
  if (composer && (str(composer.name) || str(composer.version))) {
    return { name: str(composer.name), version: str(composer.version), source: 'composer.json' };
  }

  const pyproject = readText(path.join(repoDir, 'pyproject.toml'));
  if (pyproject !== null) {
    const section = /^\[(project|tool\.poetry)\]\s*$([\s\S]*?)(?=^\[|(?![\s\S]))/m.exec(pyproject);
    const body = section ? section[2] : '';
    const name = /^name\s*=\s*["']([^"']+)["']/m.exec(body)?.[1];
    const version = /^version\s*=\s*["']([^"']+)["']/m.exec(body)?.[1];
    if (name || version) return { name, version, source: 'pyproject.toml' };
  }

  const pom = readText(path.join(repoDir, 'pom.xml'));
  if (pom !== null) {
    const noParent = pom.replace(/<parent>[\s\S]*?<\/parent>/, '');
    const head = noParent.replace(/<(dependencies|build|profiles|dependencyManagement)>[\s\S]*?<\/\1>/g, '');
    const name = /<artifactId>\s*([^<\s]+)\s*<\/artifactId>/.exec(head)?.[1];
    const version = /<version>\s*([^<\s]+)\s*<\/version>/.exec(head)?.[1];
    if (name || version) return { name, version, source: 'pom.xml' };
  }

  return {};
}

function detectHints(repoDir: string): string[] {
  const hints: string[] = [];
  const has = (rel: string): boolean => fs.existsSync(path.join(repoDir, rel));

  const compose = ['docker-compose.yml', 'docker-compose.yaml', 'compose.yml', 'compose.yaml'].find(has);
  if (compose) hints.push(`${compose} presente (entorno con contenedores; útil para extract schema)`);

  const lock = [
    ['pnpm-lock.yaml', 'pnpm'],
    ['package-lock.json', 'npm'],
    ['yarn.lock', 'yarn'],
    ['poetry.lock', 'poetry'],
    ['composer.lock', 'composer'],
  ].find(([f]) => has(f));
  if (lock) hints.push(`${lock[0]} presente (gestor ${lock[1]}; extract dependencies)`);

  // Non-Node ecosystems: dependencies come from an SBOM; point to the generator, the output and the yaml key.
  if (!['pnpm-lock.yaml', 'package-lock.json', 'yarn.lock'].some(has)) {
    for (const rec of detectSbomRecommendations(repoDir)) {
      const gen = rec.commands[rec.commands.length - 1].replace(/\s+#.*$/, '');
      const how = rec.sbomCommand
        ? `configure dependencies.sbomCommand: ${JSON.stringify(rec.sbomCommand)} y dependencies.sbom: ${rec.output}`
        : `ejecute \`${gen}\` y configure dependencies.sbom: ${rec.output}`;
      hints.push(`${rec.detected[0]} presente (${rec.ecosystem}; dependencias vía SBOM: ${how})`);
    }
  }

  // Android Room (SQLite): the data dictionary can be read from the module's Room schema.
  for (const mod of ['app', '.']) {
    for (const file of ['build.gradle.kts', 'build.gradle']) {
      const p = path.join(repoDir, mod, file);
      if (fs.existsSync(p) && /androidx\.room/.test(fs.readFileSync(p, 'utf8'))) {
        hints.push(`Room en ${path.posix.join(mod === '.' ? '' : mod, file)} (diccionario de datos: schema: { engine: sqlite, room: ${mod} }; requiere exportSchema o una compilación previa)`);
      }
    }
  }

  const openapi = [
    'openapi.yaml',
    'openapi.yml',
    'openapi.json',
    'swagger.yaml',
    'swagger.yml',
    'swagger.json',
    'docs/openapi.yaml',
    'docs/openapi.json',
  ].find(has);
  if (openapi) hints.push(`${openapi} presente (extract api)`);

  const migrations = ['migrations', 'db/migrations', 'supabase/migrations', 'prisma/migrations', 'drizzle'].find(
    (d) => {
      try {
        return fs.statSync(path.join(repoDir, d)).isDirectory();
      } catch {
        return false;
      }
    },
  );
  if (migrations) hints.push(`${migrations}/ presente (extract schema)`);

  const pnpmWsText = readText(path.join(repoDir, 'pnpm-workspace.yaml'));
  if (pnpmWsText !== null) {
    try {
      const parsed: unknown = YAML.parse(pnpmWsText);
      const pkgs =
        parsed && typeof parsed === 'object' && Array.isArray((parsed as { packages?: unknown }).packages)
          ? (parsed as { packages: unknown[] }).packages.filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
          : [];
      if (pkgs.length > 0) {
        hints.push(`pnpm-workspace.yaml presente (monorepo; workspaces: ${pkgs.join(', ')})`);
      }
    } catch {
      // Ignore malformed pnpm-workspace.yaml
    }
  }

  const pkg = readJson(path.join(repoDir, 'package.json'));
  if (pkg) {
    const rawWs = pkg.workspaces;
    const wsGlobs = Array.isArray(rawWs)
      ? rawWs.filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
      : rawWs && typeof rawWs === 'object' && Array.isArray((rawWs as { packages?: unknown }).packages)
        ? (rawWs as { packages: unknown[] }).packages.filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
        : [];
    if (wsGlobs.length > 0) {
      hints.push(`package.json workspaces presente (monorepo; workspaces: ${wsGlobs.join(', ')})`);
    }

    if (pkg.scripts && typeof pkg.scripts === 'object' && !Array.isArray(pkg.scripts)) {
      const migrateScripts = Object.keys(pkg.scripts).filter((name) => {
        const lower = name.toLowerCase();
        return lower.includes('migrat') || lower.includes('db:');
      });
      if (migrateScripts.length > 0) {
        hints.push(
          `scripts en package.json posibles para schema.migrate: ${migrateScripts.join(', ')}`,
        );
      }
    }
  }

  return hints;
}

const WEB_PACKAGES = ['next', 'nuxt', '@angular/core', '@sveltejs/kit', 'svelte', '@remix-run/react', 'astro', 'react-dom', 'vue', 'solid-js', 'preact'];

/** Every file down to four folders (`apps/mobile/app/build.gradle`), without builds, tests or dependencies. */
function appFiles(dir: string): string[] {
  return repoFiles(dir, '', 0, 3);
}

/**
 * Web and mobile applications of the repository. Conservative on purpose: a library (peer dependency on the UI
 * framework) is not an application, and react-native-web alone does not make a web package a mobile one.
 */
export function detectApps(repoDir: string): DetectedApps {
  const files = appFiles(repoDir);
  const apps: DetectedApps = { web: [], mobile: [] };
  const read = (rel: string): string => readText(path.join(repoDir, rel)) ?? '';
  const dirOf = (file: string): string => (file.includes('/') ? file.slice(0, file.lastIndexOf('/')) : '.');
  const under = (dir: string, parent: string): boolean => parent === '.' || dir === parent || dir.startsWith(`${parent}/`);
  const add = (list: DetectedApp[], dir: string, tech: string): void => {
    if (!list.some((a) => a.dir === dir)) list.push({ dir, tech });
  };
  /** Folders of cross-platform apps: the native projects inside them are not other applications. */
  const crossPlatform: string[] = [];

  for (const file of files.filter((f) => /(^|\/)package\.json$/.test(f))) {
    const pkg = readJson(path.join(repoDir, file));
    if (!pkg) continue;
    const deps = (pkg.dependencies ?? {}) as Record<string, string>;
    const dev = (pkg.devDependencies ?? {}) as Record<string, string>;
    const peers = (pkg.peerDependencies ?? {}) as Record<string, string>;
    const dir = dirOf(file);
    if ('react-native' in peers || 'react' in peers || 'vue' in peers) continue;
    const native = 'expo' in deps || 'react-native' in deps;
    const hasNativeProject = files.some((f) => under(dirOf(f), dir) && /(^|\/)(android|ios)\//.test(f.slice(dir === '.' ? 0 : dir.length + 1)));
    const hasAppJson = files.includes(dir === '.' ? 'app.json' : `${dir}/app.json`);
    // `react-native` next to a web framework, with no native project or app.json, is a web package that borrows from it.
    if (native && ('expo' in deps || hasNativeProject || hasAppJson || !WEB_PACKAGES.some((p) => p in deps))) {
      add(apps.mobile, dir, 'expo' in deps ? 'Expo' : 'React Native');
      crossPlatform.push(dir);
      continue;
    }
    const all = { ...dev, ...deps };
    const web = WEB_PACKAGES.find((p) => p in all);
    // A framework with no way to start or build it is a shared package, not an application.
    const scripts = Object.keys((pkg.scripts ?? {}) as Record<string, string>);
    if (web && scripts.some((s) => /^(dev|start|serve|build)/.test(s))) add(apps.web, dir, web);
  }
  for (const file of files.filter((f) => /(^|\/)pubspec\.yaml$/.test(f))) {
    const dir = dirOf(file);
    const at = (rel: string) => (dir === '.' ? rel : `${dir}/${rel}`);
    if (/^\s+sdk:\s*flutter\s*$/m.test(read(file)) && files.includes(at('lib/main.dart'))) {
      add(apps.mobile, dir, 'Flutter');
      crossPlatform.push(dir);
    }
  }
  for (const file of files.filter((f) => /(^|\/)build\.gradle(\.kts)?$/.test(f))) {
    if (!/com\.android\.application|android\.application\b/.test(read(file).replace(/^.*\bapply\s+false\b.*$/gm, ''))) continue;
    // The module folder is `app/` inside the Android project.
    const dir = dirOf(file).replace(/(^|\/)app$/, '') || '.';
    if (!crossPlatform.some((c) => under(dir, c))) add(apps.mobile, dir, 'Android');
  }
  for (const file of files.filter((f) => /\.xcodeproj\/project\.pbxproj$/.test(f))) {
    const dir = dirOf(dirOf(file));
    if (!crossPlatform.some((c) => under(dir, c)) && !apps.mobile.some((a) => a.tech === 'Android' && a.dir !== '.' && under(dir, a.dir))) add(apps.mobile, dir, 'iOS');
  }
  // Server-rendered web: only with views of its own, so an API alone is not taken for a web application.
  for (const file of files) {
    const dir = dirOf(file);
    const name = file.slice(file.lastIndexOf('/') + 1);
    const views = (folder: string) => files.some((f) => f.startsWith(dir === '.' ? folder : `${dir}/${folder}`));
    if (name === 'manage.py' && views('templates/')) add(apps.web, dir, 'Django');
    if (name === 'composer.json' && /"(laravel\/framework|symfony\/framework-bundle)"/.test(read(file)) && (views('resources/views/') || views('templates/'))) add(apps.web, dir, 'PHP');
    if (name === 'Gemfile' && /gem ['"]rails['"]/.test(read(file)) && views('app/views/')) add(apps.web, dir, 'Rails');
  }
  return apps;
}

export function detectRepoFacts(repoDir: string, git: GitProbe = defaultGitProbe): RepoFacts {
  const product = detectProduct(repoDir);
  const facts: RepoFacts = { hints: detectHints(repoDir) };
  const apps = detectApps(repoDir);
  if (apps.web.length > 0 && apps.mobile.length > 0) {
    const list = (all: DetectedApp[]) => all.map((a) => `${a.dir} (${a.tech})`).join(', ');
    facts.hints.push(
      `aplicación web en ${list(apps.web)} y móvil en ${list(apps.mobile)}: pregunte si las usan las mismas personas para las mismas tareas (handover guide manual-devices)`,
    );
  }
  if (product.name) {
    facts.productName = humanizeProductName(product.name);
    facts.productNameSource = `${product.source}: ${product.name}`;
  }
  if (product.version) facts.version = product.version;

  const remote = git(['config', '--get', 'remote.origin.url'], repoDir);
  if (remote) facts.remote = stripUrlCredentials(remote);
  const commit = git(['rev-parse', 'HEAD'], repoDir);
  if (commit && /^[0-9a-f]{7,64}$/i.test(commit)) facts.commit = commit;
  const branch = git(['symbolic-ref', '--short', '-q', 'HEAD'], repoDir);
  if (branch) facts.branch = branch;
  return facts;
}

function yamlQuote(value: string): string {
  return JSON.stringify(value.replace(/[\r\n]+/g, ' '));
}

function oneLine(value: string): string {
  return value.replace(/[\r\n]+/g, ' ');
}

/** Rellena la plantilla del manifiesto con lo que el repositorio puede decir. */
export function buildInitManifest(template: string, facts: RepoFacts): string {
  let out = template;

  if (facts.productName) {
    const note = facts.productNameSource ? `   # detectado en ${oneLine(facts.productNameSource)}; confirme el nombre oficial` : '';
    const quotedName = yamlQuote(facts.productName);
    out = out.replace(
      /^(\s*)name: "<Nombre del sistema>"\s*$/m,
      (_m, indent: string) => `${indent}name: ${quotedName}${note}`,
    );
  }
  if (facts.version) {
    const quotedVersion = yamlQuote(facts.version);
    out = out.replace(
      /^(\s*)version: "<1\.0>"\s*$/m,
      (_m, indent: string) => `${indent}version: ${quotedVersion}   # detectado en el repositorio; confirme la versión entregada`,
    );
  }

  const sourceLines: string[] = [];
  if (facts.remote) sourceLines.push(`    # remoto: ${oneLine(facts.remote)}`);
  out = out.replace(/^(\s*)commit: "<commit>"\s*$/m, (_m, indent: string) => {
    const lines = [...sourceLines.map((l) => l.replace(/^ {4}/, () => indent))];
    if (facts.commit) lines.push(`${indent}# sugerido: ${facts.commit}   (confirme el commit entregado al final)`);
    lines.push(`${indent}commit: "<commit>"`);
    return lines.join('\n');
  });

  if (facts.branch) {
    const branch = /^[\w./-]+$/.test(facts.branch) ? facts.branch : yamlQuote(facts.branch);
    out = out.replace(/^(\s*)branch: main\s*$/m, (_m, indent: string) => `${indent}branch: ${branch}`);
  }

  const header: string[] = [];
  if (facts.hints.length > 0) {
    header.push('# Detectado en el repositorio (pistas para el agente):');
    for (const h of facts.hints) header.push(`#   - ${oneLine(h)}`);
  }
  header.push('# Siguiente paso: handover sync');
  const headerText = header.join('\n');

  out = out.replace(
    /^(# Manifiesto de entrega de handover-kit)\n/,
    (_m, line: string) => `${line}\n${headerText}\n`,
  );
  return out;
}

const SERVER_PACKAGES = ['express', 'fastify', 'koa', 'hono', '@nestjs/core', '@hapi/hapi', 'next', 'nuxt', '@sveltejs/kit', '@remix-run/node'];
const SKIPPED_DIRS = new Set(['node_modules', 'build', 'dist', 'target', 'out', 'vendor', 'docs', 'test', 'tests', 'examples']);

/** File paths relative to the repository, down to three folders (`android/app/build.gradle`). */
function repoFiles(dir: string, prefix = '', depth = 0, maxDepth = 2): string[] {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  return entries.flatMap((e) => {
    if (e.isFile()) return [`${prefix}${e.name}`];
    if (!e.isDirectory() || depth >= maxDepth || e.name.startsWith('.') || SKIPPED_DIRS.has(e.name)) return [];
    return repoFiles(path.join(dir, e.name), `${prefix}${e.name}/`, depth + 1, maxDepth);
  });
}

/**
 * Which deployment manual fits: 'movil' for a mobile app (app.android, or an Android application module) with no
 * server of its own in the repository (compose file, Dockerfile or web framework).
 */
export function detectDeploymentVariant(repoDir: string, androidConfigured = false): 'servidor' | 'movil' {
  const files = repoFiles(repoDir);
  const read = (rel: string): string => readText(path.join(repoDir, rel)) ?? '';
  const android =
    androidConfigured ||
    files.some((f) => /(^|\/)build\.gradle(\.kts)?$/.test(f) && /com\.android\.application|android\.application\b/.test(read(f).replace(/^.*\bapply\s+false\b.*$/gm, '')));
  if (!android) return 'servidor';
  const server = files.some((f) => {
    const name = f.slice(f.lastIndexOf('/') + 1);
    if (/^((docker-)?compose(\.[\w-]+)?\.ya?ml|Dockerfile|manage\.py)$/.test(name)) return true;
    if (name !== 'package.json') return false;
    try {
      const deps = (JSON.parse(read(f)) as { dependencies?: Record<string, string> }).dependencies ?? {};
      return SERVER_PACKAGES.some((p) => p in deps);
    } catch {
      return false;
    }
  });
  return server ? 'servidor' : 'movil';
}

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export interface RepoFacts {
  productName?: string;
  productNameSource?: string;
  version?: string;
  remote?: string;
  commit?: string;
  hints: string[];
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

/** Quita usuario y contraseña de una URL de remoto. */
export function stripUrlCredentials(url: string): string {
  const m = /^([a-z][a-z0-9+.-]*:\/\/)([^/?#]*)@(.*)$/i.exec(url.trim());
  if (!m) return url.trim();
  const scheme = m[1].toLowerCase();
  const userinfo = m[2];
  if (scheme === 'http://' || scheme === 'https://' || scheme === 'ftp://' || userinfo.includes(':')) {
    return `${m[1]}${m[3]}`;
  }
  return url.trim();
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

  return hints;
}

export function detectRepoFacts(repoDir: string, git: GitProbe = defaultGitProbe): RepoFacts {
  const product = detectProduct(repoDir);
  const facts: RepoFacts = { hints: detectHints(repoDir) };
  if (product.name) {
    facts.productName = humanizeProductName(product.name);
    facts.productNameSource = `${product.source}: ${product.name}`;
  }
  if (product.version) facts.version = product.version;

  const remote = git(['config', '--get', 'remote.origin.url'], repoDir);
  if (remote) facts.remote = stripUrlCredentials(remote);
  const commit = git(['rev-parse', 'HEAD'], repoDir);
  if (commit && /^[0-9a-f]{7,64}$/i.test(commit)) facts.commit = commit;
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
    out = out.replace(/^(\s*)name: "<Nombre del sistema>"\s*$/m, `$1name: ${yamlQuote(facts.productName)}${note}`);
  }
  if (facts.version) {
    out = out.replace(
      /^(\s*)version: "<1\.0>"\s*$/m,
      `$1version: ${yamlQuote(facts.version)}   # detectado en el repositorio; confirme la versión entregada`,
    );
  }

  const sourceLines: string[] = [];
  if (facts.remote) sourceLines.push(`    # remoto: ${oneLine(facts.remote)}`);
  out = out.replace(/^(\s*)commit: "<commit>"\s*$/m, (_m, indent: string) => {
    const lines = [...sourceLines.map((l) => l.replace(/^ {4}/, indent))];
    if (facts.commit) lines.push(`${indent}# sugerido: ${facts.commit}   (confirme el commit entregado al final)`);
    lines.push(`${indent}commit: "<commit>"`);
    return lines.join('\n');
  });

  const header: string[] = [];
  if (facts.hints.length > 0) {
    header.push('# Detectado en el repositorio (pistas para el agente):');
    for (const h of facts.hints) header.push(`#   - ${oneLine(h)}`);
  }
  header.push('# Siguiente paso: handover sync');
  const headerText = header.join('\n');

  out = out.replace(/^(# Manifiesto de entrega de handover-kit)\n/, `$1\n${headerText}\n`);
  return out;
}

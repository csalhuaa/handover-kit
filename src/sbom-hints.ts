import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Locale } from './config.js';

export interface SbomRecommendation {
  /** Human name of the build system (Gradle, Maven, Python...). */
  ecosystem: string;
  /** Build files found, relative to the repository (forward slashes). */
  detected: string[];
  /** Commands to run from the repository root, in order. */
  commands: string[];
  /** Portable argv for dependencies.sbomCommand in handover.yaml (`{kit}` = installed package root), when the generator can be run by `handover sync`. */
  sbomCommand?: string[];
  /** Where the generator writes the SBOM, relative to the repository root. */
  output: string;
}

const SKIP_DIRS = new Set(['node_modules', 'build', 'dist', 'target', 'vendor', 'venv', 'env', 'bin', 'obj']);

function exists(p: string): boolean {
  try {
    return fs.existsSync(p);
  } catch {
    return false;
  }
}

/** Locates scripts/cyclonedx-init.gradle going up from this file (src/ in development, dist/ when packaged). */
export function locateGradleInitScript(): string | null {
  let dir = path.dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 4; i += 1) {
    const candidate = path.join(dir, 'scripts', 'cyclonedx-init.gradle');
    if (exists(candidate)) return candidate;
    dir = path.dirname(dir);
  }
  return null;
}

/** Root of the installed package (the directory holding scripts/), going up from this file (src/ or dist/). */
export function kitRoot(): string {
  let dir = path.dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 4; i += 1) {
    if (exists(path.join(dir, 'package.json')) && exists(path.join(dir, 'scripts'))) return dir;
    dir = path.dirname(dir);
  }
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
}

/**
 * Prepares a dependencies.sbomCommand for running: replaces `{kit}` with the installed package root and,
 * when the program is `gradlew` / `./gradlew`, picks the platform wrapper in `cwd` (gradlew.bat on Windows).
 * A single-string command is a shell line: only `{kit}` is replaced.
 */
export function resolveSbomCommand(
  command: string[],
  cwd: string,
  platform: NodeJS.Platform = process.platform,
  kit: string = kitRoot(),
): string[] {
  const kitPath = kit.replace(/\\/g, '/');
  const out = command.map((a) => a.split('{kit}').join(kitPath));
  if (out.length > 1 && /^(\.[\\/])?gradlew(\.bat)?$/i.test(out[0])) {
    out[0] = platform === 'win32' ? path.join(cwd, 'gradlew.bat') : './gradlew';
  }
  return out;
}

/** Files at the repository root and in its first-level directories (no hidden or build directories). */
function listCandidateFiles(repoDir: string): string[] {
  const out: string[] = [];
  let top: fs.Dirent[] = [];
  try {
    top = fs.readdirSync(repoDir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of top) {
    if (e.isFile()) out.push(e.name);
    else if (e.isDirectory() && !e.name.startsWith('.') && !SKIP_DIRS.has(e.name.toLowerCase())) {
      try {
        for (const f of fs.readdirSync(path.join(repoDir, e.name), { withFileTypes: true })) {
          if (f.isFile()) out.push(`${e.name}/${f.name}`);
        }
      } catch {
        // unreadable directory: ignore
      }
    }
  }
  return out.sort();
}

/**
 * Recognizes build systems whose dependencies are not covered by the Node lockfile parsers and
 * proposes the SBOM generator for each. Node projects are not listed (handover reads their lockfile).
 */
export function detectSbomRecommendations(repoDir: string): SbomRecommendation[] {
  const files = listCandidateFiles(repoDir);
  const find = (re: RegExp): string[] => files.filter((f) => re.test(f)).slice(0, 5);
  const recs: SbomRecommendation[] = [];

  const gradle = find(/(^|\/)(build|settings)\.gradle(\.kts)?$/);
  if (gradle.length > 0) {
    const hasWrapper = exists(path.join(repoDir, 'gradlew')) || exists(path.join(repoDir, 'gradlew.bat'));
    const initScript = `${kitRoot().replace(/\\/g, '/')}/scripts/cyclonedx-init.gradle`;
    const wrapper = hasWrapper ? (process.platform === 'win32' ? '.\\gradlew.bat' : './gradlew') : 'gradle';
    recs.push({
      ecosystem: 'Gradle (Kotlin/Java/Android)',
      detected: gradle,
      // --no-daemon: a one-off SBOM run must not leave a Gradle daemon (a JVM of several hundred MB) running for hours.
      commands: [`${wrapper} --no-daemon --init-script "${initScript}" cyclonedxBom`],
      sbomCommand: [hasWrapper ? 'gradlew' : 'gradle', '--no-daemon', '--init-script', '{kit}/scripts/cyclonedx-init.gradle', 'cyclonedxBom'],
      output: 'build/reports/cyclonedx/bom.json',
    });
  }

  const pom = find(/(^|\/)pom\.xml$/);
  if (pom.length > 0) {
    recs.push({
      ecosystem: 'Maven',
      detected: pom,
      commands: ['mvn org.cyclonedx:cyclonedx-maven-plugin:makeAggregateBom'],
      output: 'target/bom.json',
    });
  }

  const py = find(/(^|\/)(pyproject\.toml|requirements[^/]*\.txt|poetry\.lock|uv\.lock|Pipfile\.lock)$/);
  if (py.length > 0) {
    const poetry = py.some((f) => /poetry\.lock$/.test(f));
    recs.push({
      ecosystem: 'Python',
      detected: py,
      commands: [
        'python -m pip install cyclonedx-bom',
        poetry
          ? 'cyclonedx-py poetry -o sbom.json'
          : py.some((f) => /requirements[^/]*\.txt$/.test(f))
            ? 'cyclonedx-py requirements requirements.txt -o sbom.json'
            : 'cyclonedx-py environment -o sbom.json   # desde el entorno virtual del proyecto activado',
      ],
      output: 'sbom.json',
    });
  }

  const gomod = find(/(^|\/)go\.mod$/);
  if (gomod.length > 0) {
    recs.push({
      ecosystem: 'Go',
      detected: gomod,
      commands: [
        'go install github.com/CycloneDX/cyclonedx-gomod/cmd/cyclonedx-gomod@latest',
        'cyclonedx-gomod mod -json -licenses -output sbom.json',
      ],
      output: 'sbom.json',
    });
  }

  const dotnet = find(/\.(csproj|fsproj|vbproj|sln)$/);
  if (dotnet.length > 0) {
    recs.push({
      ecosystem: '.NET',
      detected: dotnet,
      commands: [
        'dotnet tool install --global CycloneDX',
        `dotnet-CycloneDX ${dotnet.find((f) => f.endsWith('.sln')) ?? dotnet[0]} -o . -F Json -fn sbom.json`,
      ],
      output: 'sbom.json',
    });
  }

  const cargo = find(/(^|\/)Cargo\.toml$/);
  if (cargo.length > 0) {
    recs.push({
      ecosystem: 'Rust',
      detected: cargo,
      commands: ['cargo install cargo-cyclonedx', 'cargo cyclonedx --format json'],
      output: 'junto a cada Cargo.toml (consulte la documentación de cargo-cyclonedx para el nombre exacto)',
    });
  }

  return recs;
}

const GENERIC = ['cdxgen -o sbom.json', 'syft ./ -o cyclonedx-json=./sbom.json'];

/**
 * Text lines that tell what to run to get an SBOM and how to wire it into handover.yaml.
 * Empty when no non-Node build system is recognized.
 */
export function formatSbomRecommendations(
  recs: readonly SbomRecommendation[],
  locale: Locale = 'es',
): string[] {
  if (recs.length === 0) return [];
  const es = locale !== 'en';
  const lines: string[] = [];
  lines.push(
    es
      ? 'Dependencias de otros ecosistemas: handover las lee de un SBOM (CycloneDX o SPDX en JSON).'
      : 'Dependencies from other ecosystems: handover reads them from an SBOM (CycloneDX or SPDX JSON).',
  );
  for (const r of recs) {
    lines.push(`- ${r.ecosystem} (${r.detected.join(', ')})`);
    for (const c of r.commands) lines.push(`    ${c}`);
    if (r.sbomCommand) {
      lines.push(`    sbomCommand (handover.yaml, portable): ${JSON.stringify(r.sbomCommand)}`);
    }
    lines.push(`    ${es ? 'salida' : 'output'}: ${r.output}`);
  }
  lines.push(
    es
      ? `Alternativa genérica: ${GENERIC.join('   o   ')}`
      : `Generic alternative: ${GENERIC.join('   or   ')}`,
  );
  lines.push(
    es
      ? 'Luego en handover.yaml: dependencies.sbom: <ruta del archivo> (y opcional sbomCommand: "<comando>" o lista argv; admite el marcador {kit} = carpeta del paquete instalado, y `gradlew` elige gradlew.bat o ./gradlew según el sistema, para que `handover sync` lo regenere), o una sola vez: handover extract dependencies --from <archivo>.'
      : 'Then in handover.yaml: dependencies.sbom: <file path> (and optionally sbomCommand: "<command>" or an argv list; {kit} = installed package folder, and `gradlew` picks gradlew.bat or ./gradlew by platform, so `handover sync` regenerates it), or once: handover extract dependencies --from <file>.',
  );
  return lines;
}

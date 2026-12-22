import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { locateDrawio } from './diagrams/render.js';
import { getStrings } from './i18n.js';
import type { Locale } from './config.js';
import { readGitInfo, type GitInfo } from './git.js';
import { loadPackage, MANIFEST_FILENAME } from './manifest.js';
import { detectWordAvailable, locateSoffice } from './pdf/convert.js';
import { probeAdb, type AdbProbeResult } from './recapture/android.js';
import { installHint, setConfiguredTools, TOOL_ENV_VARS, type ToolLocation, type ToolName } from './tools.js';

const execFileAsync = promisify(execFile);

export type DoctorStatus = 'ok' | 'missing' | 'warning';

export interface DoctorCheck {
  id: 'node' | 'pdf' | 'chromium' | 'adb' | 'docker' | 'drawio' | 'git' | 'package';
  status: DoctorStatus;
  message: string;
  /** Structured details for the tools screen; the printed report only uses `message`. */
  version?: string;
  location?: string;
  /** pdf: which program converts. */
  engine?: 'word' | 'libreoffice';
  /** git: the repository answered, even if it has uncommitted changes. */
  found?: boolean;
}

export interface DoctorProbes {
  nodeVersion: () => string;
  detectWord: () => Promise<boolean>;
  findSoffice: () => Promise<string | null>;
  chromiumInstalled: () => Promise<boolean>;
  /** Ruta de adb, origen y dispositivos conectados, o null si no está disponible (opcional). */
  findAdb?: () => Promise<AdbProbeResult | null>;
  /** Devuelve la versión del servidor Docker o null si no responde. */
  dockerVersion: () => Promise<string | null>;
  gitInfo: (dir: string) => GitInfo | null | Promise<GitInfo | null>;
  /** Ruta del ejecutable de draw.io desktop o null (opcional). */
  findDrawio?: () => string | null;
  /** Como findSoffice/findDrawio pero con el origen de la ruta (tienen prioridad cuando existen). */
  locateSoffice?: () => Promise<ToolLocation>;
  locateDrawio?: () => ToolLocation;
  /** Sistema operativo para los comandos de instalación sugeridos (por defecto el actual). */
  platform?: NodeJS.Platform;
}

export const defaultDoctorProbes: DoctorProbes = {
  nodeVersion: () => process.versions.node,
  detectWord: detectWordAvailable,
  findSoffice: async () => (await locateSoffice()).bin,
  locateSoffice: () => locateSoffice(),
  chromiumInstalled: async () => {
    try {
      const { chromium } = await import('playwright');
      return fs.existsSync(chromium.executablePath());
    } catch {
      return false;
    }
  },
  findAdb: () => probeAdb(),
  dockerVersion: async () => {
    try {
      const { stdout } = await execFileAsync('docker', ['info', '--format', '{{.ServerVersion}}'], {
        timeout: 5000,
        windowsHide: true,
      });
      return stdout.trim() || 'docker';
    } catch {
      return null;
    }
  },
  gitInfo: (dir) => {
    try {
      return readGitInfo(dir);
    } catch {
      return null;
    }
  },
  findDrawio: () => locateDrawio().bin,
  locateDrawio: () => locateDrawio(),
};

export interface DoctorReport {
  checks: DoctorChecks;
  ok: boolean;
}
type DoctorChecks = DoctorCheck[];

export async function runDoctorChecks(
  packageDir: string,
  locale: Locale,
  probes: DoctorProbes = defaultDoctorProbes,
): Promise<DoctorReport> {
  const d = getStrings(locale).cli.doctor;
  const checks: DoctorCheck[] = [];
  const platform = probes.platform ?? process.platform;

  // handover.yaml `tools:` must be known before locating draw.io / LibreOffice.
  let pkgResult: { ok: true; documents: number } | { ok: false; error: string } | null = null;
  if (fs.existsSync(path.join(packageDir, MANIFEST_FILENAME))) {
    try {
      pkgResult = { ok: true, documents: loadPackage(packageDir).documents.length };
    } catch (err) {
      setConfiguredTools(undefined);
      pkgResult = { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  } else {
    setConfiguredTools(undefined);
  }
  const origin = (loc: ToolLocation): string | undefined =>
    loc.source ? d.toolSource(loc.source, loc.envVar) : undefined;
  const invalid = (tool: ToolName, loc: ToolLocation): string | null =>
    loc.invalid ? d.toolInvalid(loc.invalid.source === 'env' ? (loc.invalid.envVar ?? TOOL_ENV_VARS[tool]) : `tools.${tool}`, loc.invalid.value) : null;

  const nodeV = probes.nodeVersion();
  const major = Number.parseInt(nodeV.split('.')[0] ?? '0', 10);
  checks.push(
    major >= 22
      ? { id: 'node', status: 'ok', message: d.nodeOk(nodeV), version: nodeV }
      : { id: 'node', status: 'missing', message: d.nodeFail(nodeV) },
  );

  if (await probes.detectWord()) {
    checks.push({ id: 'pdf', status: 'ok', message: d.pdfWord, engine: 'word' });
  } else {
    const loc: ToolLocation = probes.locateSoffice
      ? await probes.locateSoffice()
      : { bin: await probes.findSoffice(), source: null };
    const bad = invalid('soffice', loc);
    checks.push(
      loc.bin
        ? { id: 'pdf', status: 'ok', message: d.pdfLibre(loc.bin, origin(loc)), engine: 'libreoffice', location: loc.bin }
        : {
            id: 'pdf',
            status: 'warning',
            message: `${bad ? `${bad}. ` : ''}${d.pdfNone}. ${d.installWith(installHint('soffice', platform), TOOL_ENV_VARS.soffice, 'tools.soffice')}`,
          },
    );
  }

  checks.push(
    (await probes.chromiumInstalled())
      ? { id: 'chromium', status: 'ok', message: d.chromiumOk }
      : { id: 'chromium', status: 'warning', message: d.chromiumMissing },
  );

  const adb = (await probes.findAdb?.()) ?? null;
  checks.push(
    adb
      ? { id: 'adb', status: 'ok', message: d.adbOk(adb.path, adb.source, adb.devices), location: adb.path }
      : { id: 'adb', status: 'warning', message: d.adbMissing },
  );

  const docker = await probes.dockerVersion();
  checks.push(
    docker
      ? { id: 'docker', status: 'ok', message: d.dockerOk(docker), version: docker }
      : { id: 'docker', status: 'warning', message: d.dockerMissing },
  );

  const drawioLoc: ToolLocation = probes.locateDrawio
    ? probes.locateDrawio()
    : { bin: probes.findDrawio?.() ?? null, source: null };
  const dg = getStrings(locale).diagrams;
  const drawioBad = invalid('drawio', drawioLoc);
  checks.push(
    drawioLoc.bin
      ? { id: 'drawio', status: 'ok', message: dg.doctorOk(drawioLoc.bin, origin(drawioLoc)), location: drawioLoc.bin }
      : {
          id: 'drawio',
          status: 'warning',
          message: `${drawioBad ? `${drawioBad}. ` : ''}${dg.doctorMissing}. ${d.installWith(installHint('drawio', platform), TOOL_ENV_VARS.drawio, 'tools.drawio')}`,
        },
  );

  const repoDir = fs.existsSync(packageDir) ? path.resolve(packageDir, '..', '..') : process.cwd();
  const git = await probes.gitInfo(fs.existsSync(repoDir) ? repoDir : process.cwd());
  checks.push(
    git
      ? { id: 'git', status: git.dirty ? 'warning' : 'ok', message: d.gitOk(git.commit.slice(0, 12), git.dirty), found: true }
      : { id: 'git', status: 'warning', message: d.gitNone },
  );

  if (pkgResult) {
    checks.push(
      pkgResult.ok
        ? { id: 'package', status: 'ok', message: d.packageOk(pkgResult.documents) }
        : { id: 'package', status: 'missing', message: d.packageBroken(pkgResult.error) },
    );
  }

  const hardFail = checks.some(
    (c) => (c.id === 'node' || c.id === 'package') && c.status === 'missing',
  );
  return { checks, ok: !hardFail };
}

export function formatDoctorReport(report: DoctorReport, locale: Locale): string[] {
  const d = getStrings(locale).cli.doctor;
  const tag = (s: DoctorStatus): string =>
    s === 'ok' ? d.okTag : s === 'missing' ? d.missingTag : d.warnTag;
  const lines = [d.title, ''];
  for (const c of report.checks) lines.push(`[${tag(c.status)}] ${c.message}`);
  lines.push('', report.ok ? d.summaryOk : d.summaryFail);
  return lines;
}

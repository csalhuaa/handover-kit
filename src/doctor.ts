import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { findDrawioBinary } from './diagrams/render.js';
import { getStrings } from './i18n.js';
import type { Locale } from './config.js';
import { readGitInfo, type GitInfo } from './git.js';
import { loadPackage, MANIFEST_FILENAME } from './manifest.js';
import { detectWordAvailable, findSofficeBinary } from './pdf/convert.js';
import { probeAdb, type AdbProbeResult } from './recapture/android.js';

const execFileAsync = promisify(execFile);

export type DoctorStatus = 'ok' | 'missing' | 'warning';

export interface DoctorCheck {
  id: 'node' | 'pdf' | 'chromium' | 'adb' | 'docker' | 'drawio' | 'git' | 'package';
  status: DoctorStatus;
  message: string;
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
  gitInfo: (dir: string) => GitInfo | null;
  /** Ruta del ejecutable de draw.io desktop o null (opcional). */
  findDrawio?: () => string | null;
}

export const defaultDoctorProbes: DoctorProbes = {
  nodeVersion: () => process.versions.node,
  detectWord: detectWordAvailable,
  findSoffice: () => findSofficeBinary(),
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
  findDrawio: () => findDrawioBinary(),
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

  const nodeV = probes.nodeVersion();
  const major = Number.parseInt(nodeV.split('.')[0] ?? '0', 10);
  checks.push(
    major >= 22
      ? { id: 'node', status: 'ok', message: d.nodeOk(nodeV) }
      : { id: 'node', status: 'missing', message: d.nodeFail(nodeV) },
  );

  if (await probes.detectWord()) {
    checks.push({ id: 'pdf', status: 'ok', message: d.pdfWord });
  } else {
    const soffice = await probes.findSoffice();
    checks.push(
      soffice
        ? { id: 'pdf', status: 'ok', message: d.pdfLibre(soffice) }
        : { id: 'pdf', status: 'warning', message: d.pdfNone },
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
      ? { id: 'adb', status: 'ok', message: d.adbOk(adb.path, adb.source, adb.devices) }
      : { id: 'adb', status: 'warning', message: d.adbMissing },
  );

  const docker = await probes.dockerVersion();
  checks.push(
    docker
      ? { id: 'docker', status: 'ok', message: d.dockerOk(docker) }
      : { id: 'docker', status: 'warning', message: d.dockerMissing },
  );

  const drawio = probes.findDrawio?.() ?? null;
  const dg = getStrings(locale).diagrams;
  checks.push(
    drawio
      ? { id: 'drawio', status: 'ok', message: dg.doctorOk(drawio) }
      : { id: 'drawio', status: 'warning', message: dg.doctorMissing },
  );

  const repoDir = fs.existsSync(packageDir) ? path.resolve(packageDir, '..', '..') : process.cwd();
  const git = probes.gitInfo(fs.existsSync(repoDir) ? repoDir : process.cwd());
  checks.push(
    git
      ? { id: 'git', status: git.dirty ? 'warning' : 'ok', message: d.gitOk(git.commit.slice(0, 12), git.dirty) }
      : { id: 'git', status: 'warning', message: d.gitNone },
  );

  if (fs.existsSync(path.join(packageDir, MANIFEST_FILENAME))) {
    try {
      const pkg = loadPackage(packageDir);
      checks.push({ id: 'package', status: 'ok', message: d.packageOk(pkg.documents.length) });
    } catch (err) {
      checks.push({
        id: 'package',
        status: 'missing',
        message: d.packageBroken(err instanceof Error ? err.message : String(err)),
      });
    }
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

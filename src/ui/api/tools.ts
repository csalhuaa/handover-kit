/**
 * GET /api/tools: the external tools on this machine (the probes of `handover doctor`) and whether
 * this delivery needs each one. Nothing is ever installed from here.
 */
import { execFile } from 'node:child_process';
import path from 'node:path';
import { listDiagramSourcesInDir } from '../../diagrams/index.js';
import { diagramKind } from '../../diagrams/paths.js';
import { defaultDoctorProbes, runDoctorChecks, type DoctorCheck, type DoctorProbes } from '../../doctor.js';
import { loadPackage, type LoadedPackage } from '../../manifest.js';
import { probeAdb } from '../../recapture/android.js';
import { countRecipeShots } from '../../recapture/run.js';
import { schemaNeedsDocker } from '../../schema.js';
import { installHint } from '../../tools.js';
import type { KitInfo, ToolNeed, ToolsResponse, ToolStatus } from '../contract.js';
import { cached, type Cached } from './kit.js';

export type PdfEngine = 'auto' | 'word' | 'libreoffice' | 'docker' | 'none';

/** What in this delivery depends on an external tool. */
export interface ToolFacts {
  pdfEngine: PdfEngine;
  documents: number;
  mermaid: number;
  drawio: number;
  /** Visual flows (.flujo.yaml). */
  flows?: number;
  webShots: number;
  androidShots: number;
  androidApp: boolean;
  schemaDocker: boolean;
  /** Titles of the documents whose diagrams draw.io draws better (technical and deployment manuals). */
  architectureDocs: string[];
}

const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
const join = (parts: string[]): string => parts.filter(Boolean).join(' y ');

export function toolNeed(id: Exclude<ToolStatus['id'], 'kit'>, f: ToolFacts): { need: ToolNeed; reason: string } {
  const need = (n: ToolNeed, reason: string): { need: ToolNeed; reason: string } => ({ need: n, reason });
  switch (id) {
    case 'node':
      return need('required', 'El kit funciona con Node.js.');
    case 'git':
      return need('required', 'La entrega se identifica con el commit del repositorio.');
    case 'pdf':
      if (f.pdfEngine === 'none') return need('unused', 'El paquete está configurado para entregar solo en Word (pdf.engine: none).');
      if (f.pdfEngine === 'docker') return need('unused', 'El PDF se genera con Docker (pdf.engine: docker).');
      return f.documents
        ? need('required', `${count(f.documents, 'documento se entrega', 'documentos se entregan')} también en PDF.`)
        : need('unused', 'El paquete todavía no tiene documentos.');
    case 'chromium': {
      const parts = join([
        f.mermaid ? count(f.mermaid, 'diagrama Mermaid', 'diagramas Mermaid') : '',
        f.flows ? count(f.flows, 'flujo visual', 'flujos visuales') : '',
        f.webShots ? count(f.webShots, 'captura', 'capturas') : '',
      ]);
      return parts ? need('required', `La entrega tiene ${parts}.`) : need('unused', 'No hay diagramas Mermaid ni capturas web que generar.');
    }
    case 'drawio':
      if (f.drawio) return need('used', `La entrega tiene ${count(f.drawio, 'diagrama de draw.io', 'diagramas de draw.io')}.`);
      return f.architectureDocs.length
        ? need('recommended', `Los diagramas de arquitectura y despliegue de ${join(f.architectureDocs)} se ven mejor hechos con draw.io.`.replace(/\bde el\b/g, 'del'))
        : need('unused', 'No hay diagramas de draw.io ni manuales que los pidan.');
    case 'adb':
      if (f.androidShots) return need('required', `La entrega tiene ${count(f.androidShots, 'captura de Android', 'capturas de Android')}.`);
      return f.androidApp
        ? need('required', 'El paquete configura una app Android (app.android).')
        : need('unused', 'No hay una app Android configurada.');
    case 'docker':
      if (f.pdfEngine === 'docker') return need('required', 'El PDF se genera con Docker (pdf.engine: docker).');
      return f.schemaDocker
        ? need('required', 'El esquema de la base de datos se extrae con Docker.')
        : need('unused', 'Ningún paso de esta entrega usa Docker.');
  }
}

export async function collectToolFacts(pkg: LoadedPackage): Promise<ToolFacts> {
  let mermaid = 0;
  let drawio = 0;
  let flows = 0;
  let webShots = 0;
  let androidShots = 0;
  for (const doc of pkg.documents) {
    for (const source of listDiagramSourcesInDir(doc.dir)) {
      const kind = diagramKind(source);
      if (kind === 'drawio') drawio++;
      else if (kind === 'flow') flows++;
      else mermaid++;
    }
    const shots = await countRecipeShots(doc.dir, pkg.config.locale);
    webShots += shots.web;
    androidShots += shots.android;
  }
  const manifest = pkg.manifest;
  return {
    pdfEngine: manifest?.pdf?.engine ?? 'auto',
    documents: pkg.documents.length,
    mermaid,
    drawio,
    flows,
    webShots,
    androidShots,
    androidApp: Boolean(pkg.config.app?.android),
    schemaDocker: manifest?.schema ? schemaNeedsDocker(manifest.schema) : false,
    architectureDocs: pkg.documents
      .filter((d) => d.type === 'manual-tecnico' || d.type === 'manual-despliegue')
      .map((d) => (d.type === 'manual-tecnico' ? 'el manual técnico' : 'el manual de despliegue')),
  };
}

const run = (file: string, args: string[], cwd: string): Promise<string | null> =>
  new Promise((resolve) => {
    execFile(file, args, { cwd, timeout: 5000, windowsHide: true }, (err, stdout) => resolve(err ? null : String(stdout).trim()));
  });

/** The doctor probes, adjusted to the package: nothing synchronous that would stall the server. */
function probesFor(base: DoctorProbes, pkg: LoadedPackage, repoDir: string): DoctorProbes {
  const engine = pkg.manifest?.pdf?.engine;
  const adb = pkg.config.app?.android?.adb;
  return {
    ...base,
    // With engine: libreoffice, an installed Word says nothing.
    ...(engine === 'libreoffice' ? { detectWord: async () => false } : {}),
    ...(base === defaultDoctorProbes
      ? {
          ...(adb ? { findAdb: () => probeAdb(adb) } : {}),
          gitInfo: async () => {
            const commit = await run('git', ['rev-parse', 'HEAD'], repoDir);
            return commit ? { commit, dirty: false } : null;
          },
        }
      : {}),
  };
}

const NAMES: Record<Exclude<ToolStatus['id'], 'kit' | 'pdf'>, [name: string, purpose: string]> = {
  node: ['Node.js', 'Ejecuta el kit.'],
  git: ['Git', 'Dice qué versión del código se entrega.'],
  chromium: ['Chromium (Playwright)', 'Dibuja los diagramas Mermaid y toma las capturas de las pantallas web.'],
  drawio: ['draw.io', 'Convierte en imagen los diagramas de arquitectura y despliegue.'],
  adb: ['adb (Android)', 'Toma las capturas de la app Android desde un teléfono o emulador.'],
  docker: ['Docker', 'Levanta una base de datos o un LibreOffice desechable cuando el paquete lo pide.'],
};

function installCommands(check: DoctorCheck, engine: PdfEngine): ToolStatus['install'] {
  const terminal = (command: string) => [{ where: 'En la terminal', command }];
  if (check.id === 'chromium') return terminal('npx playwright install chromium');
  if (check.id === 'drawio') return terminal(installHint('drawio'));
  if (check.id === 'pdf' && engine !== 'word') return terminal(installHint('soffice'));
  return [];
}

const HINTS: Partial<Record<ToolStatus['id'], string>> = {
  node: 'Instala Node.js 22 o posterior desde https://nodejs.org.',
  git: 'Instala Git desde https://git-scm.com y confirma que la carpeta sea un repositorio con al menos un commit.',
  adb: 'Instala las platform-tools del SDK de Android, o indica la ruta en app.android.adb.',
  docker: 'Instala Docker Desktop (o el servicio docker) y déjalo abierto.',
};

function pdfName(check: DoctorCheck | undefined, engine: PdfEngine): string {
  if (engine === 'word') return 'Microsoft Word';
  if (engine === 'libreoffice') return 'LibreOffice';
  if (check?.engine === 'word') return 'Microsoft Word';
  return check?.engine === 'libreoffice' ? 'LibreOffice' : 'Word o LibreOffice';
}

function kitStatus(kit: KitInfo): ToolStatus {
  return {
    id: 'kit',
    name: 'Comando y skills del kit',
    ready: kit.onPath,
    purpose: 'Las órdenes `handover` y las guías que usa el agente.',
    need: 'recommended',
    reason: kit.onPath
      ? 'El agente puede usar `handover` directamente.'
      : 'El encargo ya funciona sin instalar nada: usa este kit desde su carpeta. Instalarlo solo lo hace más cómodo.',
    location: kit.skillsDir,
    version: kit.version,
    install: kit.onPath
      ? []
      : [
          { where: 'En la terminal', command: 'npm i -g github:csalhuaa/handover-kit#dist' },
          {
            where: 'En Claude Code, para tener las skills',
            command: '/plugin marketplace add csalhuaa/handover-kit\n/plugin install handover-kit@csalhuaa-handover',
          },
        ],
    hint: kit.onPath ? null : 'Es opcional. El repositorio del kit es privado: necesitas acceso y git con tus credenciales de GitHub.',
  };
}

export interface ToolsService {
  get: (refresh?: boolean) => Promise<ToolsResponse>;
}

export function createToolsService(options: {
  packageDir: string;
  repoDir: string;
  kit: Cached<KitInfo>;
  probes?: DoctorProbes;
}): ToolsService {
  const base = options.probes ?? defaultDoctorProbes;
  const packageDir = path.resolve(options.packageDir);
  // The probes start processes and take seconds; what the package needs is read on every request.
  const checks = cached(async () => {
    const report = await runDoctorChecks(packageDir, 'es', probesFor(base, loadPackage(packageDir), options.repoDir));
    return { at: new Date().toISOString(), checks: report.checks };
  });
  return {
    get: async (refresh = false) => {
      const pkg = loadPackage(packageDir);
      const [probed, kit, facts] = await Promise.all([checks.get(refresh), options.kit.get(refresh), collectToolFacts(pkg)]);
      const byId = new Map(probed.checks.map((c) => [c.id, c]));
      const tool = (id: Exclude<ToolStatus['id'], 'kit'>): ToolStatus => {
        const check = byId.get(id);
        const [name, purpose] =
          id === 'pdf'
            ? [pdfName(check, facts.pdfEngine), 'Genera el PDF de cada documento y actualiza su índice.']
            : NAMES[id];
        // git reports "warning" for uncommitted changes, which does not make the tool missing.
        const ready = id === 'git' ? check?.found === true : check?.status === 'ok' && (facts.pdfEngine !== 'word' || check.engine !== 'libreoffice');
        return {
          id,
          name,
          ready: Boolean(ready),
          purpose,
          ...toolNeed(id, facts),
          location: ready ? (check?.location ?? null) : null,
          version: ready ? (check?.version ?? null) : null,
          install: ready || !check ? [] : installCommands(check, facts.pdfEngine),
          hint: ready ? null : id === 'pdf' && facts.pdfEngine === 'word' ? 'Instala Microsoft Word, o cambia pdf.engine en handover.yaml.' : (HINTS[id] ?? null),
        };
      };
      return {
        checkedAt: probed.at,
        tools: [...(['pdf', 'chromium', 'drawio', 'adb', 'docker', 'git', 'node'] as const).map(tool), kitStatus(kit)],
      };
    },
  };
}

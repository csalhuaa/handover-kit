import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  checkPackage,
  isOutputCurrent,
  groupCheckIssues,
  writeBuildInputsManifest,
  type CheckIssue,
} from './check.js';
import { ConfigError, loadConfig, type HandoverConfig, type Locale } from './config.js';
import {
  DEPENDENCIES_REL_PATH,
  extractDependencies,
  loadDependenciesData,
  loadDependenciesNotes,
  summarizeDependencies,
  type DependenciesData,
  type DependenciesNotes,
  refreshSbomExports,
} from './dependencies.js';
import { API_REL_PATH, apiNotesSchema, extractApi, loadApiData, loadApiNotes, type ApiData, type ApiNotes } from './api.js';
import { extractSchema, loadSchemaData, loadSchemaNotes, SCHEMA_REL_PATH, schemaNotesSchema, type SchemaData, type SchemaNotes } from './schema.js';
import {
  loadDocumentSource,
  prepareDocument,
} from './document.js';
import { findMarkers, sameQuestion } from './markers.js';
import {
  FINDINGS_FILENAME,
  loadFindings,
  summarizeFindings,
  type Finding,
} from './findings.js';
import { reportFacts, runContext, runFactsExtraction } from './facts-cli.js';
import { getStrings } from './i18n.js';
import {
  analyzeDocumentLayout,
  type DocumentLayoutReport,
  type PdfTextExtractor,
} from './layout.js';
import { resolveRef, staleArtifacts, writeDeliveredCommit } from './set-commit.js';
import { readGitInfo } from './git.js';
import { findGuideTopic, formatGuideList, listGuideTopics } from './guide.js';
import { installBundledSkills, MissingSkillsError, UnknownSkillTargetError, type InstallSkillsResult } from './skills-install.js';
import { COMPLETENESS_RECORDS, fingerprint, READING_RECORDS, readRecord, stampedRecord } from './records.js';
import { runSync as runSyncExtractors, SYNC_EXTRACTORS, type SyncDeps } from './sync.js';
import { defaultDoctorProbes, formatDoctorReport, runDoctorChecks, type DoctorProbes } from './doctor.js';
import { canUseVariant, DEPLOYMENT_VARIANTS, looksLikeTemplate, scaffoldDocument, scaffoldPackage, setCoverTitle, type DeploymentVariant } from './scaffold.js';
import { createPackage, internalManifest, setupRepoDir } from './ui/api/setup.js';
import { findLive, logFailure, packageKey, removeRecord, sessionUrl, startDetached, stopSession, writeRecord } from './ui/session.js';
import { DEFAULT_DIR, defaultPackageDir } from './package-dir.js';
export { defaultPackageDir };
import { buildInitManifest, detectDeploymentVariant, detectRepoFacts, type GitProbe } from './init-detect.js';
import { viewChange } from './manual-view.js';
import {
  addDocumentToManifest,
  setDocumentIncluded,
  hasPackageManifest,
  buildManifestYamlFromLegacy,
  DEFAULT_MANIFEST_YAML,
  CUSTOM_DOCUMENT_TYPE,
  customDocumentProblems,
  type DocumentEntry,
  DOCUMENT_CATALOG,
  DOCUMENT_TYPES,
  documentKind,
  isManualView,
  isUserManual,
  MANUAL_VIEWS,
  setManualFields,
  type ManualView,
  getDocumentOutputFilename,
  isDocumentType,
  LEGACY_CONFIG_FILENAME,
  loadPackage,
  MANIFEST_FILENAME,
  resolveDocumentEntry,
  type LoadedPackage,
  type ResolvedDocument,
} from './manifest.js';
import {
  analyzeMandatoryChapters,
  countProcedures,
  groupNoisyWarnings,
  lintManual,
  type Issue,
} from './manual/lint.js';
import { parseManual } from './manual/parse.js';
import { convertDocxToPdf, type PdfConvertResult } from './pdf/convert.js';
import {
  collectReferencedDiagrams,
  ensureDiagrams,
  createDefaultRenderers,
  variantOf,
  listDiagramSourcesInDir,
  writeGeneratedDiagrams,
  findOrphanedGeneratedDiagrams,
  removeDiagramFiles,
  type DiagramOutcome,
  type DiagramRenderers,
} from './diagrams/index.js';
import { completenessSources, flowFigures, isFlowSource } from './diagrams/flow/document.js';
import { FlowError } from './diagrams/flow/schema.js';
import { loadFlow } from './diagrams/flow/sources.js';
import { exportFlowImages, FLOW_IMAGES_DIR, listFlowImages } from './diagrams/flow/export.js';
import { formatUiNodes } from './recapture/android.js';
import { dumpAndroidScreen, listRecipeShots, runRecapture, type DumpAndroidOptions } from './recapture/run.js';
import type { RecaptureOptions, RecaptureResult, UiNode } from './recapture/types.js';
import {
  formatResultDate,
  importTestResults,
  loadAllResults,
  runTestCommand,
  type StoredTestResult,
} from './results.js';
import { startUiServer } from './ui/server.js';
import { loadReviewFile, ReviewNotFoundError, updateReviewItem } from './review.js';

export interface CliIo {
  log: (msg: string) => void;
  warn: (msg: string) => void;
  error: (msg: string) => void;
}

const VISUAL_GUIDE_TYPE = 'guia-visual';

export interface CliDeps {
  io?: CliIo;
  convertPdf?: (docxPath: string, pdfPath: string) => Promise<PdfConvertResult>;
  recapture?: (options: RecaptureOptions) => Promise<RecaptureResult>;
  /** Reads the current Android screen for `recapture --dump` (tests inject fakes). */
  androidDump?: (options: DumpAndroidOptions) => Promise<UiNode[]>;
  /** Diagram renderers (tests inject fakes; default: Playwright + mermaid, draw.io desktop). */
  diagrams?: DiagramRenderers;
  templatePath?: string;
  sync?: SyncDeps;
  doctorProbes?: DoctorProbes;
  gitProbe?: GitProbe;
  layout?: {
    extractPdfText?: PdfTextExtractor;
    isPdftotextAvailable?: () => boolean | Promise<boolean>;
  };
}

const DEFAULT_IO: CliIo = {
  log: (msg) => console.log(msg),
  warn: (msg) => console.warn(msg),
  error: (msg) => console.error(msg),
};

/** Build metadata injected by tsup (see tsup.config.ts); absent when running from sources. */
declare const __HANDOVER_BUILD__: { commit?: string; date?: string } | undefined;

/** `2.2.0 (abc1234, 2026-12-20)`; just the version when no build metadata is available. */
export function formatVersion(version: string, build?: { commit?: string; date?: string }): string {
  const parts = [build?.commit, build?.date].filter((p): p is string => Boolean(p));
  return parts.length > 0 ? `${version} (${parts.join(', ')})` : version;
}

/** Outputs of a document set aside after a failed build: `x.docx` → `x.ANTERIOR.docx`, same for its PDF. */
export function setAsideOutputs(docxPath: string, stuck: string[] = []): string[] {
  const moved: string[] = [];
  const pdf = /\.docx$/i.test(docxPath) ? docxPath.replace(/\.docx$/i, '.pdf') : `${docxPath}.pdf`;
  for (const file of [docxPath, pdf]) {
    if (!fs.existsSync(file)) continue;
    const target = previousOutputPath(file);
    try {
      fs.rmSync(target, { force: true });
      fs.renameSync(file, target);
      moved.push(target);
    } catch {
      // Open in a viewer: left as is, and the caller says so.
      stuck.push(file);
    }
  }
  return moved;
}

const previousOutputPath = (file: string): string => file.replace(/(\.[^.\\/]+)$/, '.ANTERIOR$1');

function readPackageVersion(): string {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const pkgPath = path.resolve(here, '..', 'package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as { version?: string };
  return pkg.version ?? '0.0.0';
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
  document?: string,
): void {
  const cli = getStrings(locale).cli;
  // `build --all` prints several documents in a row: the heading says whose list it is.
  const of = document ? `${document} · ` : '';
  if (errors.length > 0) {
    io.error(`${of}${cli.errorsHeading} (${errors.length}):`);
    for (const err of errors) {
      io.error(formatIssue(err));
    }
  }
  if (warnings.length > 0) {
    io.warn(`${of}${cli.warningsHeading} (${warnings.length}):`);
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
  // init creates the package: it never relocates to a handover.yaml found elsewhere.
  let dir = command === 'init' ? DEFAULT_DIR : defaultPackageDir();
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

function parseNewArgs(
  args: string[],
  locale: Locale,
): {
  type?: string;
  dir: string;
  help: boolean;
  id?: string;
  title?: string;
  code?: string;
  chapterPageBreak?: boolean;
  variant?: string;
  view?: string;
  application?: string;
} {
  const cli = getStrings(locale).cli;
  let dir = defaultPackageDir();
  let type: string | undefined;
  let help = false;
  const custom: { id?: string; title?: string; code?: string; view?: string; application?: string; chapterPageBreak?: boolean } = {};
  let variant: string | undefined;
  const customFlags: Record<string, 'id' | 'title' | 'code' | 'view' | 'application' | 'chapterPageBreak'> = {
    '--id': 'id',
    '--title': 'title',
    '--code': 'code',
    '--view': 'view',
    '--app': 'application',
    '--chapter-page-break': 'chapterPageBreak',
  };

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
    } else if (arg === '--variant') {
      const next = args[i + 1];
      if (!next || next.startsWith('--')) {
        throw new Error(cli.optionRequiresArg('--variant'));
      }
      variant = next;
      i++;
    } else if (arg.startsWith('--variant=')) {
      variant = arg.slice('--variant='.length);
    } else if (arg.startsWith('--')) {
      const eqIdx = arg.indexOf('=');
      const flag = eqIdx >= 0 ? arg.slice(0, eqIdx) : arg;
      if (!(flag in customFlags)) {
        throw new Error(cli.unknownOption('new', arg));
      }
      const value = eqIdx >= 0 ? arg.slice(eqIdx + 1) : args[i + 1];
      if (eqIdx < 0) {
        if (value === undefined || value.startsWith('--')) {
          throw new Error(cli.optionRequiresArg(flag));
        }
        i++;
      }
      const field = customFlags[flag];
      if (field === 'chapterPageBreak') {
        custom.chapterPageBreak = value !== 'false';
      } else {
        custom[field] = value;
      }
    } else if (arg.startsWith('-')) {
      throw new Error(cli.unknownOption('new', arg));
    } else if (!type) {
      type = arg;
    } else {
      throw new Error(cli.unknownOption('new', arg));
    }
  }

  return { type, dir, help, variant, ...custom };
}

function parseBuildArgs(
  args: string[],
  locale: Locale,
): { type?: string; all: boolean; force: boolean; dir: string; out?: string; noPdf: boolean; help: boolean } {
  const cli = getStrings(locale).cli;
  let type: string | undefined;
  let all = false;
  let force = false;
  let dir = defaultPackageDir();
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
    } else if (arg === '--all') {
      all = true;
    } else if (arg === '--force') {
      force = true;
    } else if (arg === '--no-pdf') {
      noPdf = true;
    } else if (arg === '--help' || arg === '-h') {
      help = true;
    } else if (arg.startsWith('-')) {
      throw new Error(cli.unknownOption('build', arg));
    } else if (!type) {
      type = arg;
    } else {
      throw new Error(cli.unknownOption('build', arg));
    }
  }

  return { type, all, force, dir, out, noPdf, help };
}

function parseLintArgs(
  args: string[],
  locale: Locale,
): { type?: string; dir: string; refs: boolean; verbose: boolean; help: boolean } {
  const cli = getStrings(locale).cli;
  let type: string | undefined;
  let dir = defaultPackageDir();
  let refs = false;
  let verbose = false;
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
    } else if (arg === '--verbose') {
      verbose = true;
    } else if (arg === '--help' || arg === '-h') {
      help = true;
    } else if (arg.startsWith('-')) {
      throw new Error(cli.unknownOption('lint', arg));
    } else if (!type) {
      type = arg;
    } else {
      throw new Error(cli.unknownOption('lint', arg));
    }
  }

  return { type, dir, refs, verbose, help };
}

function parseRecaptureArgs(
  args: string[],
  locale: Locale,
): { type?: string; dir: string; only?: string; role?: string; headed: boolean; dump: boolean; help: boolean } {
  const cli = getStrings(locale).cli;
  let type: string | undefined;
  let dir = defaultPackageDir();
  let only: string | undefined;
  let role: string | undefined;
  let headed = false;
  let dump = false;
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
    } else if (arg === '--dump') {
      dump = true;
    } else if (arg === '--help' || arg === '-h') {
      help = true;
    } else if (arg.startsWith('-')) {
      throw new Error(cli.unknownOption('recapture', arg));
    } else if (!type) {
      type = arg;
    } else {
      throw new Error(cli.unknownOption('recapture', arg));
    }
  }

  return { type, dir, only, role, headed, dump, help };
}

function parseResultsArgs(
  args: string[],
  locale: Locale,
): { subcommand?: string; name?: string; file?: string; dir: string; commit?: string; help: boolean } {
  const cli = getStrings(locale).cli;
  let dir = defaultPackageDir();
  let commit: string | undefined;
  let help = false;
  const positional: string[] = [];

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
    } else if (arg === '--commit') {
      const next = args[i + 1];
      if (!next || next.startsWith('--')) {
        throw new Error(cli.optionRequiresArg('--commit'));
      }
      commit = next;
      i++;
    } else if (arg.startsWith('--commit=')) {
      commit = arg.slice('--commit='.length);
    } else if (arg === '--help' || arg === '-h') {
      help = true;
    } else if (arg.startsWith('-')) {
      throw new Error(cli.unknownOption('results', arg));
    } else {
      positional.push(arg);
    }
  }

  if (positional.length > 3) {
    throw new Error(cli.unknownOption('results', positional[3]));
  }

  return {
    subcommand: positional[0],
    name: positional[1],
    file: positional[2],
    dir,
    ...(commit ? { commit } : {}),
    help,
  };
}

function parseExtractArgs(
  args: string[],
  locale: Locale,
): { subcommand?: string; dir: string; spdx?: string; cyclonedx?: string; from?: string; help: boolean } {
  const cli = getStrings(locale).cli;
  let dir = defaultPackageDir();
  let spdx: string | undefined;
  let cyclonedx: string | undefined;
  let from: string | undefined;
  let help = false;
  const positional: string[] = [];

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
    } else if (arg === '--spdx') {
      const next = args[i + 1];
      if (!next || next.startsWith('--')) {
        throw new Error(cli.optionRequiresArg('--spdx'));
      }
      spdx = next;
      i++;
    } else if (arg.startsWith('--spdx=')) {
      spdx = arg.slice('--spdx='.length);
    } else if (arg === '--cyclonedx') {
      const next = args[i + 1];
      if (!next || next.startsWith('--')) {
        throw new Error(cli.optionRequiresArg('--cyclonedx'));
      }
      cyclonedx = next;
      i++;
    } else if (arg.startsWith('--cyclonedx=')) {
      cyclonedx = arg.slice('--cyclonedx='.length);
    } else if (arg === '--from') {
      const next = args[i + 1];
      if (!next || next.startsWith('--')) {
        throw new Error(cli.optionRequiresArg('--from'));
      }
      from = next;
      i++;
    } else if (arg.startsWith('--from=')) {
      from = arg.slice('--from='.length);
    } else if (arg === '--help' || arg === '-h') {
      help = true;
    } else if (arg.startsWith('-')) {
      throw new Error(cli.unknownOption('extract', arg));
    } else {
      positional.push(arg);
    }
  }

  if (positional.length > 1) {
    throw new Error(cli.unknownOption('extract', positional[1]));
  }

  return {
    subcommand: positional[0],
    dir,
    spdx,
    cyclonedx,
    from,
    help,
  };
}

function parseSyncArgs(
  args: string[],
  locale: Locale,
): { dir: string; only: string[]; skip: string[]; force: boolean; dryRun: boolean; help: boolean } {
  const cli = getStrings(locale).cli;
  let dir = defaultPackageDir();
  let only: string[] = [];
  let skip: string[] = [];
  let force = false;
  let dryRun = false;
  let help = false;
  const valueOf = (opt: string, i: number): string => {
    const next = args[i + 1];
    if (!next || next.startsWith('--')) throw new Error(cli.optionRequiresArg(opt));
    return next;
  };
  const list = (v: string): string[] => v.split(',').map((x) => x.trim()).filter(Boolean);

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--dir') {
      dir = valueOf('--dir', i);
      i++;
    } else if (arg.startsWith('--dir=')) {
      dir = arg.slice('--dir='.length);
    } else if (arg === '--only') {
      only = list(valueOf('--only', i));
      i++;
    } else if (arg.startsWith('--only=')) {
      only = list(arg.slice('--only='.length));
    } else if (arg === '--skip') {
      skip = list(valueOf('--skip', i));
      i++;
    } else if (arg.startsWith('--skip=')) {
      skip = list(arg.slice('--skip='.length));
    } else if (arg === '--force') {
      force = true;
    } else if (arg === '--dry-run') {
      dryRun = true;
    } else if (arg === '--help' || arg === '-h') {
      help = true;
    } else {
      throw new Error(cli.unknownOption('sync', arg));
    }
  }
  return { dir, only, skip, force, dryRun, help };
}

function parseCheckArgs(
  args: string[],
  locale: Locale,
): { dir: string; final: boolean; json: boolean; brief: boolean; layout: boolean; type?: string; verbose: boolean; help: boolean } {
  const cli = getStrings(locale).cli;
  let dir = defaultPackageDir();
  let final = false;
  let json = false;
  let brief = false;
  let layout = false;
  let type: string | undefined;
  let verbose = false;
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
    } else if (arg === '--final') {
      final = true;
    } else if (arg === '--json') {
      json = true;
    } else if (arg === '--brief') {
      brief = true;
    } else if (arg === '--layout') {
      layout = true;
    } else if (arg === '--verbose') {
      verbose = true;
    } else if (arg === '--help' || arg === '-h') {
      help = true;
    } else if (!arg.startsWith('-') && !type) {
      type = arg;
    } else {
      throw new Error(cli.unknownOption('check', arg));
    }
  }

  if (type && !layout) {
    throw new Error(cli.unknownOption('check', type));
  }

  return { dir, final, json, brief, layout, ...(type ? { type } : {}), verbose, help };
}

function detectLocaleFromDir(configDir: string): Locale {
  try {
    return loadPackage(configDir).config.locale;
  } catch {
    return 'es';
  }
}

function warnIfLegacy(pkg: LoadedPackage, io: CliIo): void {
  if (pkg.mode === 'legacy') {
    io.warn(getStrings(pkg.config.locale).cli.legacyDeprecationNotice);
  }
}

/** Takes `--docs a,b` out of the arguments of `init`; the names are checked against the catalog. */
function takeDocs(args: string[], locale: Locale): { rest: string[]; docs?: (typeof DOCUMENT_TYPES)[number][] } {
  const cli = getStrings(locale).cli;
  const rest: string[] = [];
  let raw: string | undefined;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--docs') {
      const next = args[i + 1];
      if (!next || next.startsWith('--')) throw new Error(cli.optionRequiresArg('--docs'));
      raw = raw ? `${raw},${next}` : next;
      i++;
    } else if (arg.startsWith('--docs=')) {
      raw = raw ? `${raw},${arg.slice('--docs='.length)}` : arg.slice('--docs='.length);
    } else {
      rest.push(arg);
    }
  }
  if (raw === undefined) return { rest };
  const names = raw.split(',').map((n) => n.trim()).filter(Boolean);
  const unknown = names.filter((n) => !(DOCUMENT_TYPES as readonly string[]).includes(n));
  if (names.length === 0 || unknown.length > 0) {
    throw new Error(cli.initBadDocs(unknown, [...DOCUMENT_TYPES]));
  }
  return { rest, docs: names as (typeof DOCUMENT_TYPES)[number][] };
}

export async function runInit(args: string[], deps: CliDeps = {}): Promise<number> {
  const io = deps.io ?? DEFAULT_IO;
  const { rest: afterDocs, docs } = takeDocs(args, 'es');
  const { rest: afterView, view } = takeView(afterDocs, 'es');
  const internal = afterView.includes('--internal');
  const rest = afterView.filter((a) => a !== '--internal');
  const { dir, help } = parseDirOnlyArgs('init', rest, 'es');
  if (help) {
    io.log(getStrings('es').cli.usage);
    return 0;
  }

  const configDir = path.resolve(dir);
  const locale = detectLocaleFromDir(configDir);
  const cli = getStrings(locale).cli;

  if (view && docs && !docs.includes('manual-usuario')) throw new Error(cli.viewOnlyManual);

  let created: number;
  let skipped: number;
  if (docs) {
    if (hasPackageManifest(configDir)) throw new Error(cli.initExists(configDir));
    const result = createPackage({
      packageDir: configDir,
      repoDir: setupRepoDir(configDir),
      types: docs,
      gitProbe: deps.gitProbe,
      templatePath: deps.templatePath,
      io,
      internal,
    });
    if (result.blocked !== undefined) throw new Error(getStrings(locale).ui.setupBlocked(result.blocked));
    ({ created, skipped } = result);
  } else {
    const manifest = buildInitManifest(DEFAULT_MANIFEST_YAML, detectRepoFacts(path.resolve(configDir, '..', '..'), deps.gitProbe));
    ({ created, skipped } = scaffoldPackage({
      configDir,
      manifest: internal ? internalManifest(manifest) : manifest,
      templatePath: deps.templatePath,
      locale,
      io,
    }));
  }

  if (view && setManualFields(path.join(configDir, MANIFEST_FILENAME), 'manual-usuario', { view }) === 'unknown') {
    throw new Error(cli.manualNotFoundKey('manual-usuario', []));
  }

  io.log(cli.initDone(created, skipped));
  if (created > 0) {
    io.log('');
    io.log(cli.initChecklistTitle);
    for (const item of internal ? cli.initChecklistInternal : cli.initChecklist) io.log(`  - ${item}`);
  }
  return 0;
}

export async function runDoctor(args: string[], deps: CliDeps = {}): Promise<number> {
  const io = deps.io ?? DEFAULT_IO;
  const json = args.includes('--json');
  const { dir, help } = parseDirOnlyArgs('doctor', args.filter((a) => a !== '--json'), 'es');
  if (help) {
    io.log(getStrings('es').cli.usage);
    return 0;
  }
  const configDir = path.resolve(dir);
  const locale = detectLocaleFromDir(configDir);
  const report = await runDoctorChecks(configDir, locale, deps.doctorProbes ?? defaultDoctorProbes);
  if (json) {
    io.log(JSON.stringify(report, null, 2));
  } else {
    for (const line of formatDoctorReport(report, locale)) io.log(line);
  }
  return report.ok ? 0 : 1;
}

export async function runNew(args: string[], deps: CliDeps = {}): Promise<number> {
  const io = deps.io ?? DEFAULT_IO;
  const { type, dir, help, variant, view: rawView, application, ...customFields } = parseNewArgs(args, 'es');
  if (help) {
    io.log(getStrings('es').cli.usage);
    return 0;
  }

  const configDir = path.resolve(dir);
  const locale = detectLocaleFromDir(configDir);
  const cli = getStrings(locale).cli;

  if (!type) {
    io.error(cli.newMissingType([...DOCUMENT_TYPES, CUSTOM_DOCUMENT_TYPE]));
    return 1;
  }

  const isCustom = type === CUSTOM_DOCUMENT_TYPE;
  if (!isCustom && !isDocumentType(type)) {
    io.error(cli.invalidDocType(type, [...DOCUMENT_TYPES, CUSTOM_DOCUMENT_TYPE]));
    return 1;
  }
  const isManual = type === 'manual-usuario';
  if (!isManual && (rawView !== undefined || application !== undefined)) {
    io.error(cli.viewOnlyManual);
    return 1;
  }
  const view = parseView(rawView, locale);
  // An id or a code asks for another user manual, identified like a custom document.
  const isExtraManual = isManual && (customFields.id !== undefined || customFields.code !== undefined);
  // What `--view`, `--app` and `--title` set on the plain manual, new or already there.
  const plainFields = isManual && !isExtraManual && (view || application || customFields.title)
    ? { view, application, title: customFields.title }
    : null;

  if (isCustom || isExtraManual) {
    const problems = customDocumentProblems(locale, customFields);
    if (problems.length > 0) {
      io.error(cli.newCustomProblems(problems));
      return 1;
    }
  }

  const pkg = loadPackage(configDir);
  if (pkg.mode !== 'manifest') {
    io.error(getStrings(pkg.config.locale).cli.newRequiresManifest);
    return 1;
  }

  const pkgCli = getStrings(pkg.config.locale).cli;
  // Folder / variable key: the built-in type, or the id of a custom document.
  const key = isCustom || isExtraManual ? customFields.id! : type;
  // A document that was left out comes back as it was.
  if (pkg.excluded.some((d) => d.type === key)) {
    setDocumentIncluded(pkg.configPath, key, true);
    io.log(pkgCli.documentIncluded(key));
    return plainFields ? applyManualFields(configDir, key, plainFields, io) : 0;
  }
  if (isCustom || isExtraManual) {
    if (pkg.documents.some((d) => d.type === key)) {
      io.error(pkgCli.newCustomIdExists(key));
      return 1;
    }
    const clash = pkg.manifest?.documents.find(
      (d) => resolveDocumentEntry(d, pkg.config.locale).sigla === customFields.code,
    );
    if (clash) {
      io.error(pkgCli.newCustomProblems([getStrings(pkg.config.locale).manifest.customCodeDuplicate(customFields.code!)]));
      return 1;
    }
  }
  if (variant !== undefined) {
    if (type !== 'manual-despliegue') {
      io.error(pkgCli.newVariantOnlyDeployment);
      return 1;
    }
    if (!(DEPLOYMENT_VARIANTS as readonly string[]).includes(variant)) {
      io.error(pkgCli.newVariantInvalid(variant, [...DEPLOYMENT_VARIANTS]));
      return 1;
    }
    const docDir = path.join(configDir, 'documents', key);
    if (!canUseVariant(docDir, variant as DeploymentVariant)) {
      io.error(pkgCli.newVariantWritten(docDir));
      return 1;
    }
  }
  const { created, skipped } = scaffoldDocument({
    configDir,
    type,
    key,
    locale: pkg.config.locale,
    io,
    hasUserManual: pkg.manifest?.documents.some((d) => isUserManual(d)) ?? false,
    ...(type === 'manual-despliegue'
      ? {
          variant: (variant as DeploymentVariant | undefined) ??
            detectDeploymentVariant(path.resolve(pkg.dir, pkg.manifest?.delivery.source?.repo ?? '../..'), Boolean(pkg.config.app?.android)),
          explicitVariant: variant !== undefined,
        }
      : {}),
  });

  if (isExtraManual) {
    setCoverTitle(path.join(configDir, 'documents', key), DOCUMENT_CATALOG['manual-usuario'].titles.es, customFields.title!);
  }

  const added = addDocumentToManifest(pkg.configPath, {
    type: type as DocumentEntry['type'],
    ...(isCustom || isExtraManual
      ? {
          id: key,
          title: customFields.title,
          code: customFields.code,
          ...(customFields.chapterPageBreak === false ? { chapterPageBreak: false } : {}),
        }
      : {}),
    ...(isExtraManual ? { view: view === 'computer' ? undefined : view, application } : {}),
    version: '1.0',
    status: 'draft',
  });
  if (added) {
    io.log(pkgCli.newManifestAdded(key, pkg.configPath));
  } else {
    io.log(pkgCli.newManifestExists(key, pkg.configPath));
  }

  io.log(pkgCli.newDone(key, created, skipped));
  return plainFields ? applyManualFields(configDir, key, plainFields, io) : 0;
}

/** The view named by the person, or an error that lists the valid ones. */
function parseView(value: string | undefined, locale: Locale): ManualView | undefined {
  if (value === undefined) return undefined;
  if (!isManualView(value)) throw new Error(getStrings(locale).cli.viewInvalid(value, [...MANUAL_VIEWS]));
  return value;
}

/** Takes `--view v` out of the arguments of `init`. */
function takeView(args: string[], locale: Locale): { rest: string[]; view?: ManualView } {
  const rest: string[] = [];
  let raw: string | undefined;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--view') {
      const next = args[++i];
      if (!next || next.startsWith('--')) throw new Error(getStrings(locale).cli.optionRequiresArg('--view'));
      raw = next;
    } else if (arg.startsWith('--view=')) {
      raw = arg.slice('--view='.length);
    } else {
      rest.push(arg);
    }
  }
  return { rest, view: parseView(raw, locale) };
}

/** Writes view, title or application of a user manual and says which screenshots the new view asks for. */
async function applyManualFields(
  configDir: string,
  key: string,
  fields: { view?: ManualView; title?: string; application?: string },
  io: CliIo,
): Promise<number> {
  const pkg = loadPackage(configDir);
  const cli = getStrings(pkg.config.locale).cli;
  const manuals = [...pkg.documents, ...pkg.excluded].filter(isUserManual);
  const doc = manuals.find((d) => d.type === key);
  if (!doc || pkg.mode !== 'manifest') {
    io.error(cli.manualNotFoundKey(key, manuals.map((d) => d.type)));
    return 1;
  }
  const change = fields.view ? await viewChange(doc.dir, doc.view ?? 'computer', fields.view, pkg.config.locale) : null;
  if (setManualFields(pkg.configPath, key, fields) === 'unknown') {
    io.error(cli.manualNotFoundKey(key, manuals.map((d) => d.type)));
    return 1;
  }
  if (fields.title) setCoverTitle(doc.dir, doc.title, fields.title);
  io.log(cli.manualUpdated(key));
  if (change) io.log(change.message);
  return 0;
}

/** `handover manual <id> [--view v] [--title t] [--app a]`. */
export async function runManual(args: string[], deps: CliDeps = {}): Promise<number> {
  const io = deps.io ?? DEFAULT_IO;
  const flags: Record<string, 'view' | 'title' | 'application' | 'dir'> = { '--view': 'view', '--title': 'title', '--app': 'application', '--dir': 'dir' };
  const values: { view?: string; title?: string; application?: string; dir?: string } = {};
  const names: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const eq = args[i].indexOf('=');
    const flag = args[i].startsWith('--') && eq >= 0 ? args[i].slice(0, eq) : args[i];
    if (flag in flags) {
      const value = eq >= 0 ? args[i].slice(eq + 1) : args[++i];
      if (!value || value.startsWith('--')) throw new Error(getStrings('es').cli.optionRequiresArg(flag));
      values[flags[flag]] = value;
    } else names.push(args[i]);
  }
  const [key, ...extra] = names;
  const { dir = defaultPackageDir(), title, application } = values;
  if (!key || extra.length > 0 || key.startsWith('-') || (!values.view && !title && !application)) {
    io.error(getStrings('es').cli.usage);
    return 1;
  }
  const configDir = path.resolve(dir);
  const view = parseView(values.view, detectLocaleFromDir(configDir));
  return applyManualFields(configDir, key, { view, title, application }, io);
}

/** Why a command cannot work on a document: it is not listed, or it was left out of the delivery. */
function notInDelivery(pkg: LoadedPackage, type: string): string {
  const cli = getStrings(pkg.config.locale).cli;
  if (pkg.excluded.some((d) => d.type === type)) return `${cli.documentAlready(type, false)} → handover include ${type}`;
  return cli.docNotInManifest(type, pkg.documents.map((d) => d.type));
}

/** `handover exclude <tipo>` / `handover include <tipo>`: the document leaves the delivery or comes back; its files stay. */
export async function runInclusion(command: 'exclude' | 'include', args: string[], deps: CliDeps = {}): Promise<number> {
  const io = deps.io ?? DEFAULT_IO;
  const rest = [...args];
  const at = rest.indexOf('--dir');
  const dir = at >= 0 ? rest.splice(at, 2)[1] : defaultPackageDir();
  const [key, ...extra] = rest;
  if (!key || !dir || extra.length > 0 || key.startsWith('-')) {
    io.error(getStrings('es').cli.usage);
    return 1;
  }
  const pkg = loadPackage(path.resolve(dir));
  const cli = getStrings(pkg.config.locale).cli;
  const include = command === 'include';
  const result = pkg.mode === 'manifest' ? setDocumentIncluded(pkg.configPath, key, include) : 'unknown';
  if (result === 'unknown') {
    io.error(cli.documentUnknown(key, [...pkg.documents, ...pkg.excluded].map((d) => d.type)));
    return 1;
  }
  io.log(result === 'unchanged' ? cli.documentAlready(key, include) : include ? cli.documentIncluded(key) : cli.documentExcluded(key));
  return 0;
}

function rewriteMigratedLogoPath(
  logo: string | undefined,
  configDir: string,
  legacyManualDir: string,
): string | undefined {
  if (!logo) {
    return logo;
  }
  const resolvedLogo = path.resolve(configDir, logo);
  const relToLegacy = path.relative(legacyManualDir, resolvedLogo);
  if (relToLegacy !== '' && !relToLegacy.startsWith('..') && !path.isAbsolute(relToLegacy)) {
    return path.posix.join('documents/manual-usuario', relToLegacy.replace(/\\/g, '/'));
  }
  return logo;
}

export async function runMigrate(args: string[], deps: CliDeps = {}): Promise<number> {
  const io = deps.io ?? DEFAULT_IO;
  const { dir, help } = parseDirOnlyArgs('migrate', args, 'es');
  if (help) {
    io.log(getStrings('es').cli.usage);
    return 0;
  }

  const configDir = path.resolve(dir);
  const legacyConfigPath = path.join(configDir, LEGACY_CONFIG_FILENAME);
  const legacyManualDir = path.join(configDir, 'manual-usuario');
  const manifestPath = path.join(configDir, MANIFEST_FILENAME);
  const targetDocumentsDir = path.join(configDir, 'documents');
  const targetManualDir = path.join(targetDocumentsDir, 'manual-usuario');

  if (!fs.existsSync(legacyConfigPath)) {
    io.error(getStrings('es').cli.migrateNoLegacyConfig(legacyConfigPath));
    return 1;
  }

  const config = loadConfig(legacyConfigPath);
  const cli = getStrings(config.locale).cli;

  if (fs.existsSync(manifestPath)) {
    io.error(cli.migrateTargetExists(manifestPath));
    return 1;
  }

  const hasLegacyManual = fs.existsSync(legacyManualDir);
  if (hasLegacyManual && fs.existsSync(targetManualDir)) {
    io.error(cli.migrateTargetExists(targetManualDir));
    return 1;
  }

  const createdDocumentsDir = hasLegacyManual && !fs.existsSync(targetDocumentsDir);
  const rewrittenLogo = hasLegacyManual
    ? rewriteMigratedLogoPath(config.brand.logo, configDir, legacyManualDir)
    : config.brand.logo;
  const migratedConfig =
    rewrittenLogo !== config.brand.logo
      ? { ...config, brand: { ...config.brand, logo: rewrittenLogo } }
      : config;
  const manifestYaml = buildManifestYamlFromLegacy(migratedConfig);

  let movedManual = false;
  let wroteManifest = false;
  try {
    if (hasLegacyManual) {
      fs.mkdirSync(targetDocumentsDir, { recursive: true });
      fs.renameSync(legacyManualDir, targetManualDir);
      movedManual = true;
    }

    fs.writeFileSync(manifestPath, manifestYaml, 'utf8');
    wroteManifest = true;

    fs.unlinkSync(legacyConfigPath);
  } catch (err) {
    if (wroteManifest) {
      try {
        fs.unlinkSync(manifestPath);
      } catch {
        // best-effort rollback
      }
    }
    if (movedManual) {
      try {
        fs.renameSync(targetManualDir, legacyManualDir);
        if (createdDocumentsDir) {
          fs.rmdirSync(targetDocumentsDir);
        }
      } catch {
        // best-effort rollback
      }
    } else if (createdDocumentsDir) {
      try {
        fs.rmdirSync(targetDocumentsDir);
      } catch {
        // best-effort rollback
      }
    }
    throw err;
  }

  if (movedManual) {
    io.log(cli.migrateMoved(legacyManualDir, targetManualDir));
  }
  io.log(cli.migrateMoved(legacyConfigPath, manifestPath));
  io.log(cli.migrateDone(manifestPath));
  return 0;
}

function selectDocumentsForBuild(
  pkg: LoadedPackage,
  type: string | undefined,
  all: boolean,
  out: string | undefined,
  io: CliIo,
): ResolvedDocument[] | null {
  const cli = getStrings(pkg.config.locale).cli;

  if (all) {
    if (pkg.documents.length === 0) {
      io.error(cli.buildNoDocuments);
      return null;
    }
    if (out && pkg.documents.length > 1) {
      io.error(cli.buildOutWithAllError);
      return null;
    }
    return pkg.documents;
  }

  if (type) {
    const found = pkg.documents.find((d) => d.type === type);
    if (!found) {
      io.error(notInDelivery(pkg, type));
      return null;
    }
    return [found];
  }

  if (pkg.documents.length === 0) {
    io.error(cli.buildNoDocuments);
    return null;
  }

  if (pkg.documents.length > 1) {
    io.error(cli.buildSelectDocError(pkg.documents.map((d) => d.type)));
    return null;
  }

  return [pkg.documents[0]];
}

function loadPackageData(pkg: LoadedPackage): {
  findings: Finding[];
  results: StoredTestResult[];
  dependencies: DependenciesData | null;
  dependencyNotes: DependenciesNotes;
} {
  if (pkg.mode !== 'manifest') {
    return {
      findings: [],
      results: [],
      dependencies: null,
      dependencyNotes: { purposes: {}, exceptions: {}, licenses: {} },
    };
  }
  const findings = loadFindings(path.join(pkg.dir, FINDINGS_FILENAME), pkg.config.locale);
  const results = loadAllResults(pkg.dir, pkg.config.locale);
  const dependencies = loadDependenciesData(pkg.dir, pkg.config.locale);
  const dependencyNotes = loadDependenciesNotes(pkg.dir, pkg.config.locale);
  return { findings, results, dependencies, dependencyNotes };
}

export async function runLint(args: string[], deps: CliDeps = {}): Promise<number> {
  const io = deps.io ?? DEFAULT_IO;
  const { type, dir, refs, verbose, help } = parseLintArgs(args, 'es');
  if (help) {
    io.log(getStrings('es').cli.usage);
    return 0;
  }

  const configDir = path.resolve(dir);

  let pkg: LoadedPackage | undefined;
  let config: HandoverConfig | undefined;
  let locale: Locale = 'es';
  try {
    pkg = loadPackage(configDir);
    config = pkg.config;
    locale = config.locale;
    warnIfLegacy(pkg, io);
  } catch (err) {
    // A config file exists but is invalid: report that instead of falling back to the legacy path.
    if (
      fs.existsSync(path.join(configDir, MANIFEST_FILENAME)) ||
      fs.existsSync(path.join(configDir, LEGACY_CONFIG_FILENAME))
    ) {
      io.error(err instanceof Error ? err.message : String(err));
      return 1;
    }
    pkg = undefined;
    config = undefined;
  }

  const cli = getStrings(locale).cli;

  if (!pkg) {
    const manualDir = path.join(configDir, 'manual-usuario');
    const source = loadDocumentSource(manualDir, 'manual-usuario');
    if (!source) {
      io.error(cli.manualNotFound(manualDir));
      return 1;
    }
    const parsed = parseManual(source.markdown);
    const result = await lintManual({
      dir: configDir,
      config: undefined,
      ast: parsed,
      markdownText: source.markdown,
      docRelDir: 'manual-usuario',
      sourceMap: source.sourceMap,
      configRelFile: fs.existsSync(path.join(configDir, MANIFEST_FILENAME))
        ? MANIFEST_FILENAME
        : LEGACY_CONFIG_FILENAME,
    });
    const displayedWarnings = verbose ? result.warnings : groupNoisyWarnings(result.warnings, locale);
    printGroupedIssues(result.errors, displayedWarnings, locale, io);
    io.log(cli.lintSummary(result.errors.length, result.warnings.length));
    return result.errors.length > 0 ? 1 : 0;
  }

  let targets: ResolvedDocument[];
  if (type) {
    const found = pkg.documents.find((d) => d.type === type);
    if (!found) {
      io.error(notInDelivery(pkg, type));
      return 1;
    }
    targets = [found];
  } else {
    targets = pkg.documents;
  }

  if (targets.length === 0) {
    io.error(cli.buildNoDocuments);
    return 1;
  }

  let totalErrors = 0;
  let totalWarnings = 0;
  const pkgData = loadPackageData(pkg);

  for (const doc of targets) {
    const source = loadDocumentSource(doc.dir, doc.relDir);
    if (!source) {
      io.error(cli.manualNotFound(doc.dir));
      totalErrors++;
      continue;
    }

    let prepared;
    try {
      prepared = prepareDocument(pkg, doc, source, pkgData);
    } catch (err) {
      io.error(err instanceof Error ? err.message : String(err));
      totalErrors++;
      continue;
    }
    const { resolvedMarkdown, parsed, varIssues, blockIssues } = prepared;
    const result = await lintManual({
      dir: configDir,
      config,
      ast: parsed,
      markdownText: resolvedMarkdown,
      docRelDir: doc.relDir,
      sourceMap: source.sourceMap,
      configRelFile: pkg.configFile,
      docType: documentKind(doc),
    });

    const errors = [...varIssues, ...blockIssues, ...result.errors];
    const warnings = result.warnings;
    totalErrors += errors.length;
    totalWarnings += warnings.length;

    if (targets.length > 1) {
      io.log(cli.statusDocHeader(doc.type, doc.code, doc.version, getStrings(locale).documentStatuses[doc.status]));
    }

    if (errors.length === 0 && warnings.length === 0) {
      io.log(cli.lintClean);
    } else {
      const displayedWarnings = verbose ? warnings : groupNoisyWarnings(warnings, locale);
      printGroupedIssues(errors, displayedWarnings, locale, io);
      io.log(cli.lintSummary(errors.length, warnings.length));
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
  }

  if (targets.length > 1) {
    io.log('');
    io.log(cli.lintTotal(targets.length, totalErrors, totalWarnings));
  }

  return totalErrors > 0 ? 1 : 0;
}

export async function runBuild(args: string[], deps: CliDeps = {}): Promise<number> {
  const io = deps.io ?? DEFAULT_IO;
  const { type, all, force, dir, out, noPdf, help } = parseBuildArgs(args, 'es');
  if (help) {
    io.log(getStrings('es').cli.usage);
    return 0;
  }

  const configDir = path.resolve(dir);
  const pkg = loadPackage(configDir);
  warnIfLegacy(pkg, io);

  const cli = getStrings(pkg.config.locale).cli;
  const targets = selectDocumentsForBuild(pkg, type, all, out, io);
  if (!targets) {
    return 1;
  }

  let failed = false;
  try {
    if (pkg.manifest) refreshSbomExports(pkg.dir, pkg.manifest.delivery.product, pkg.config.locale);
  } catch {
    // invalid data/dependencies.json: check reports it
  }
  const pkgData = loadPackageData(pkg);
  const kitBuild = formatVersion(readPackageVersion(), typeof __HANDOVER_BUILD__ !== 'undefined' ? __HANDOVER_BUILD__ : undefined);

  // A document that fails keeps no output under its usual name: an old PDF must not pass for the new one.
  const setAsidePrevious = (doc: ResolvedDocument): true => {
    if (out) return true;
    const docx = path.join(doc.dir, 'dist', getDocumentOutputFilename(doc, pkg.mode));
    const stuck: string[] = [];
    const moved = setAsideOutputs(docx, stuck);
    const shown = (files: string[]) => files.map((f) => path.relative(configDir, f).replace(/\\/g, '/'));
    if (moved.length > 0) io.warn(cli.buildPreviousSetAside(shown(moved)));
    if (stuck.length > 0) io.warn(cli.buildPreviousStuck(shown(stuck)));
    return true;
  };

  for (const doc of targets) {
    const source = loadDocumentSource(doc.dir, doc.relDir);
    if (!source) {
      io.error(cli.manualNotFound(doc.dir));
      failed = setAsidePrevious(doc);
      continue;
    }

    let prepared;
    try {
      prepared = prepareDocument(pkg, doc, source, pkgData);
    } catch (err) {
      io.error(err instanceof Error ? err.message : String(err));
      failed = setAsidePrevious(doc);
      continue;
    }
    const { resolvedMarkdown, parsed, varIssues, blockIssues } = prepared;

    if (varIssues.length > 0 || blockIssues.length > 0) {
      printGroupedIssues([...varIssues, ...blockIssues], [], pkg.config.locale, io, doc.type);
      if (varIssues.length > 0) {
        io.error(cli.buildAbortedVars(varIssues.length));
      }
      if (blockIssues.length > 0) {
        io.error(cli.buildAbortedBlocks(blockIssues.length));
      }
      failed = setAsidePrevious(doc);
      continue;
    }

    const lintResult = await lintManual({
      dir: configDir,
      config: pkg.config,
      ast: parsed,
      markdownText: resolvedMarkdown,
      docRelDir: doc.relDir,
      sourceMap: source.sourceMap,
      configRelFile: pkg.configFile,
      docType: documentKind(doc),
    });

    if (lintResult.errors.length > 0) {
      printGroupedIssues(lintResult.errors, [], pkg.config.locale, io, doc.type);
      io.error(cli.buildAbortedLint(lintResult.errors.length));
      failed = setAsidePrevious(doc);
      continue;
    }

    if (lintResult.warnings.length > 0) {
      const displayedWarnings = groupNoisyWarnings(lintResult.warnings, pkg.config.locale);
      printGroupedIssues([], displayedWarnings, pkg.config.locale, io, doc.type);
      io.warn(cli.buildWarningsCount(lintResult.warnings.length));
    }

    const outPath = out
      ? path.resolve(out)
      : path.join(doc.dir, 'dist', getDocumentOutputFilename(doc, pkg.mode));
    const pdfSettings = pkg.manifest?.pdf;
    const wantsPdf = !noPdf && pdfSettings?.engine !== 'none';
    const pdfPath = /\.docx$/i.test(outPath) ? outPath.replace(/\.docx$/i, '.pdf') : `${outPath}.pdf`;

    // `--all` leaves alone what is already up to date; asking for one document always builds it.
    // The visual guide also hands out each drawing as a loose image.
    const looseImages = doc.type === VISUAL_GUIDE_TYPE ? [...new Set(flowFigures(doc.dir, parsed).map((f) => f.source))] : null;
    const distDir = path.dirname(outPath);
    if (all && !force && (looseImages === null || listFlowImages(distDir).length === looseImages.length) && (!wantsPdf || fs.existsSync(pdfPath)) && isOutputCurrent(pkg, doc, outPath, source, parsed, kitBuild)) {
      io.log(cli.buildSkipped(path.basename(outPath)));
      continue;
    }

    writeGeneratedDiagrams(doc.dir, prepared.generatedDiagrams);
    const diagramSources = collectReferencedDiagrams(doc.dir, parsed);
    if (diagramSources.length > 0) {
      const outcomes = await ensureDiagrams(diagramSources, {
        locale: pkg.config.locale,
        primaryColor: pkg.config.brand.primaryColor,
        font: pkg.config.brand.font,
        display: (abs) => path.relative(pkg.dir, abs).replace(/\\/g, '/'),
        variant: variantOf(doc),
        renderers: deps.diagrams,
      });
      for (const o of outcomes) if (o.status === 'stale-used' && o.message) io.warn(o.message);
      const failedDiagrams = outcomes.filter((o) => o.status === 'failed');
      if (failedDiagrams.length > 0) {
        for (const o of failedDiagrams) if (o.message) io.error(o.message);
        io.error(getStrings(pkg.config.locale).diagrams.buildFailed(failedDiagrams.length));
        failed = setAsidePrevious(doc);
        continue;
      }
    }

    const { renderDocx } = await import('./manual/render-docx.js');
    const buffer = await renderDocx({
      manual: parsed,
      config: pkg.config,
      manualDir: doc.dir,
      configDir,
      chapterPageBreak: doc.chapterPageBreak,
      landscape: doc.landscape,
    });

    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, buffer);
    // Left by an earlier failed build; the new output replaces them.
    for (const file of [outPath, pdfPath]) {
      try {
        fs.rmSync(previousOutputPath(file), { force: true });
      } catch {
        // Open in a viewer: a leftover copy must not fail a build that worked.
      }
    }
    if (looseImages !== null) {
      const renderers = deps.diagrams ?? createDefaultRenderers();
      try {
        const product = pkg.manifest?.delivery.product;
        const written = await exportFlowImages(distDir, looseImages, {
          locale: pkg.config.locale,
          primaryColor: pkg.config.brand.primaryColor,
          font: pkg.config.brand.font,
          footer: product ? `${product.name} v${product.version}` : '',
          renderers,
        });
        if (written.length > 0) io.log(cli.flowImages(written.length, path.join(distDir, FLOW_IMAGES_DIR)));
      } finally {
        if (!deps.diagrams) await renderers.close?.();
      }
    }
    writeBuildInputsManifest(outPath, pkg, doc, source, parsed, kitBuild);

    io.log(cli.buildSuccess(outPath, parsed.counts));

    if (wantsPdf) {
      // A PDF of the previous text must not pass for the new one if the conversion fails.
      try {
        fs.rmSync(pdfPath, { force: true });
      } catch {
        // Open in a viewer: the conversion reports it.
      }
      const convertPdf = deps.convertPdf ?? ((d, p) =>
        convertDocxToPdf(d, p, {
          ...(pdfSettings ? { engine: pdfSettings.engine } : {}),
          ...(pdfSettings?.image ? { dockerImage: pdfSettings.image } : {}),
        }));
      const pdfResult = await convertPdf(outPath, pdfPath);
      io.log(cli.pdfResult(pdfResult.method, pdfResult.fieldsUpdated));
      // Explains why no PDF was made (for example docker without pdf.image); the generic line above cannot.
      if ((pdfResult.method === 'none' || (pdfResult.method === 'libreoffice' && !pdfResult.fieldsUpdated)) && pdfResult.message) io.warn(pdfResult.message);
    }
  }

  return failed ? 1 : 0;
}

export async function runDiagrams(args: string[], deps: CliDeps = {}): Promise<number> {
  const io = deps.io ?? DEFAULT_IO;
  let dir = defaultPackageDir();
  let force = false;
  let prune = false;
  let checkOnly = false;
  let onlyType: string | undefined;
  let onlyFile: string | undefined;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    const cliEs = getStrings('es').cli;
    if (!arg.startsWith('-') && onlyType === undefined && onlyFile === undefined) {
      if (isFlowSource(arg) || /[\\/]/.test(arg)) {
        onlyFile = arg;
      } else {
        onlyType = arg;
      }
    } else if (arg === '--check') {
      checkOnly = true;
    } else if (arg === '--prune') {
      prune = true;
    } else if (arg === '--dir') {
      const next = args[i + 1];
      if (!next || next.startsWith('--')) throw new Error(cliEs.optionRequiresArg('--dir'));
      dir = next;
      i++;
    } else if (arg.startsWith('--dir=')) {
      dir = arg.slice('--dir='.length);
    } else if (arg === '--force') {
      force = true;
    } else if (arg === '--help' || arg === '-h') {
      io.log(cliEs.usage);
      return 0;
    } else {
      throw new Error(cliEs.unknownOption('diagrams', arg));
    }
  }

  const configDir = path.resolve(dir);
  const pkg = loadPackage(configDir);
  warnIfLegacy(pkg, io);
  const d = getStrings(pkg.config.locale).diagrams;
  const pkgData = loadPackageData(pkg);
  const display = (abs: string) => path.relative(pkg.dir, abs).replace(/\\/g, '/');

  if (onlyFile !== undefined) {
    const resolvedFile = path.resolve(onlyFile);
    if (!fs.existsSync(resolvedFile)) {
      io.error(d.fileMissing(onlyFile));
      return 1;
    }
    if (checkOnly) {
      try {
        loadFlow(resolvedFile, pkg.config.locale);
        io.log(d.summary(0, 1, 0));
        return 0;
      } catch (err) {
        if (err instanceof FlowError) {
          io.error(`${display(resolvedFile)}:\n${err.message}`);
        } else {
          io.error(err instanceof Error ? err.message : String(err));
        }
        io.log(d.summary(0, 0, 1));
        return 1;
      }
    }
  }

  if (onlyType !== undefined && !pkg.documents.some((x) => x.type === onlyType)) {
    io.error(notInDelivery(pkg, onlyType));
    return 1;
  }

  const sources = new Set<string>();
  // Flows have one image for portrait documents and another for landscape ones.
  const wide = new Set<string>();
  const portrait = new Set<string>();
  const collect = (doc: (typeof pkg.documents)[number], source: string) => {
    sources.add(source);
    (variantOf(doc) === 'wide' ? wide : portrait).add(source);
  };
  const orphans: string[] = [];
  if (onlyFile !== undefined) {
    const resolvedFile = path.resolve(onlyFile);
    sources.add(resolvedFile);
    portrait.add(resolvedFile);
  } else {
    for (const doc of pkg.documents) {
      if (onlyType !== undefined && doc.type !== onlyType) continue;
      const source = loadDocumentSource(doc.dir, doc.relDir);
      if (!source) continue;
      try {
        const { parsed, generatedDiagrams } = prepareDocument(pkg, doc, source, pkgData);
        if (!checkOnly) writeGeneratedDiagrams(doc.dir, generatedDiagrams);
        const referenced = collectReferencedDiagrams(doc.dir, parsed);
        referenced.forEach((s) => collect(doc, s));
        orphans.push(...findOrphanedGeneratedDiagrams(doc.dir, generatedDiagrams, referenced));
      } catch (err) {
        io.error(err instanceof Error ? err.message : String(err));
      }
      listDiagramSourcesInDir(doc.dir).forEach((s) => collect(doc, s));
    }
  }

  if (checkOnly) {
    const flows = [...sources].filter(isFlowSource).sort();
    if (flows.length === 0) {
      io.log(d.noDiagrams);
      return 0;
    }
    let valid = 0;
    let problems = 0;
    for (const flowFile of flows) {
      try {
        loadFlow(flowFile, pkg.config.locale);
        valid++;
      } catch (err) {
        problems++;
        if (err instanceof FlowError) {
          io.error(`${display(flowFile)}:\n${err.message}`);
        } else {
          io.error(err instanceof Error ? err.message : String(err));
        }
      }
    }
    io.log(d.summary(0, valid, problems));
    return problems > 0 ? 1 : 0;
  }
  if (orphans.length > 0) {
    orphans.forEach((o) => sources.delete(o));
    if (prune) {
      orphans.forEach(removeDiagramFiles);
      io.log(d.pruned(orphans.length));
    } else {
      io.warn(d.orphaned(orphans.map(display)));
    }
  }
  if (sources.size === 0) {
    io.log(d.noDiagrams);
    return 0;
  }

  const outcomes: DiagramOutcome[] = [];
  const ordered = [...sources].sort();
  for (const variant of ['portrait', 'wide'] as const) {
    const wanted = ordered.filter((s) =>
      variant === 'wide' ? wide.has(s) && isFlowSource(s) : portrait.has(s) || !isFlowSource(s),
    );
    if (wanted.length === 0) continue;
    outcomes.push(
      ...(await ensureDiagrams(wanted, {
        locale: pkg.config.locale,
        primaryColor: pkg.config.brand.primaryColor,
        font: pkg.config.brand.font,
        force,
        display,
        variant,
        renderers: deps.diagrams,
      })),
    );
  }
  let rendered = 0;
  let cached = 0;
  let problems = 0;
  for (const o of outcomes) {
    if (o.status === 'rendered') {
      rendered++;
      io.log(d.rendered(display(o.source)));
    } else if (o.status === 'cached') {
      cached++;
      io.log(d.cached(display(o.source)));
    } else {
      problems++;
      if (o.message) io.error(o.message);
    }
  }
  io.log(d.summary(rendered, cached, problems));
  return problems > 0 ? 1 : 0;
}

export async function runRecaptureCommand(args: string[], deps: CliDeps = {}): Promise<number> {
  const io = deps.io ?? DEFAULT_IO;
  const { type, dir, only, role, headed, dump, help } = parseRecaptureArgs(args, 'es');
  if (help) {
    io.log(getStrings('es').cli.usage);
    return 0;
  }

  const configDir = path.resolve(dir);
  const pkg = loadPackage(configDir);
  warnIfLegacy(pkg, io);

  const cli = getStrings(pkg.config.locale).cli;
  const docType = type ?? 'manual-usuario';

  if (dump) {
    if (!pkg.config.app.android) {
      io.error(cli.recaptureDumpRequiresAndroid);
      return 1;
    }
    const dumpFn = deps.androidDump ?? dumpAndroidScreen;
    const nodes = await dumpFn({
      app: {
        viewport: pkg.config.app.viewport,
        roles: pkg.config.app.roles,
        android: pkg.config.app.android,
      },
    });
    const lines = formatUiNodes(nodes);
    io.log(cli.recaptureDumpHeader(lines.length));
    for (const line of lines) io.log(`  ${line}`);
    return 0;
  }

  if (!pkg.config.app.baseUrl && !pkg.config.app.android) {
    io.error(cli.recaptureMissingBaseUrl(pkg.configFile));
    return 1;
  }

  let docDir: string;
  let foundDoc: (typeof pkg.documents)[number] | undefined;
  if (pkg.mode === 'legacy') {
    docDir = path.join(configDir, 'manual-usuario');
  } else {
    const allDocs = [...pkg.documents, ...pkg.excluded];
    if (type !== undefined) {
      // Explicit type also finds excluded documents (e.g. manual-usuario excluded while recapturing for guia-visual).
      foundDoc = allDocs.find((d) => d.type === type);
    } else {
      const activeManual = pkg.documents.find((d) => d.type === 'manual-usuario');
      const activeGuide = pkg.documents.find((d) => d.type === 'guia-visual');
      const excludedManual = pkg.excluded.find((d) => d.type === 'manual-usuario');
      if (activeManual) {
        foundDoc = activeManual;
      } else if (activeGuide && fs.existsSync(path.join(activeGuide.dir, 'captures'))) {
        foundDoc = activeGuide;
      } else if (excludedManual && fs.existsSync(path.join(excludedManual.dir, 'captures'))) {
        foundDoc = excludedManual;
      }
    }
    if (!foundDoc) {
      io.error(notInDelivery(pkg, docType));
      return 1;
    }
    docDir = foundDoc.dir;
  }

  const recaptureFn = deps.recapture ?? runRecapture;
  const result = await recaptureFn({
    manualDir: docDir,
    app: {
      ...(pkg.config.app.baseUrl ? { baseUrl: pkg.config.app.baseUrl } : {}),
      viewport: pkg.config.app.viewport,
      roles: pkg.config.app.roles,
      ...(pkg.config.app.android ? { android: pkg.config.app.android } : {}),
    },
    only,
    role,
    headless: !headed,
    locale: pkg.config.locale,
    ...(foundDoc?.view === 'phone' ? { phone: true } : {}),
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
  const pkg = loadPackage(configDir);
  warnIfLegacy(pkg, io);

  const strings = getStrings(pkg.config.locale);
  const cli = strings.cli;

  if (pkg.mode === 'legacy') {
    const doc = pkg.documents[0];
    const source = loadDocumentSource(doc.dir, doc.relDir);
    if (!source) {
      io.error(cli.manualNotFound(doc.dir));
      return 1;
    }

    const parsed = parseManual(source.markdown);
    const lintResult = await lintManual({
      dir: configDir,
      config: pkg.config,
      ast: parsed,
      markdownText: source.markdown,
      docRelDir: doc.relDir,
      sourceMap: source.sourceMap,
      configRelFile: pkg.configFile,
      docType: documentKind(doc),
    });

    const chapters = analyzeMandatoryChapters(parsed, pkg.config);
    const proceduresCount = countProcedures(parsed, pkg.config.locale);

    let recipesCount = 0;
    const capturesDir = path.join(doc.dir, 'captures');
    if (fs.existsSync(capturesDir) && fs.statSync(capturesDir).isDirectory()) {
      try {
        const shots = await listRecipeShots(doc.dir, pkg.config.locale);
        recipesCount = shots.length;
      } catch {
        recipesCount = 0;
      }
    }

    const outFileName = getDocumentOutputFilename(doc, pkg.mode);
    const docxPath = path.join(doc.dir, 'dist', outFileName);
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
    io.log(`  ${cli.statusLastBuild(lastBuildDate, outFileName)}`);
    return 0;
  }

  const manifest = pkg.manifest!;
  const pkgData = loadPackageData(pkg);
  const checkResult = await checkPackage({ pkg, pkgData, final: false });
  io.log(
    cli.statusPackageTitle(
      manifest.delivery.product.name,
      manifest.delivery.product.version,
      manifest.delivery.codePrefix,
    ),
  );
  if (manifest.delivery.source?.commit) {
    io.log(`  ${cli.statusPackageCommit(manifest.delivery.source.commit)}`);
  }
  io.log(`  ${cli.statusCheck(checkResult.errors, checkResult.warnings)}`);

  const findingsSummary = summarizeFindings(pkgData.findings);
  if (findingsSummary.total === 0) {
    io.log(`  ${cli.statusFindingsNone}`);
  } else {
    io.log(
      `  ${cli.statusFindingsSummary(findingsSummary.total, findingsSummary.open, findingsSummary.openBySeverity)}`,
    );
  }

  if (pkgData.results.length === 0) {
    io.log(`  ${cli.statusResultsNone}`);
  } else {
    io.log(`  ${cli.statusResultsHeading}`);
    for (const r of pkgData.results) {
      io.log(
        `  ${cli.statusResultLine(
          r.name,
          r.format,
          r,
          r.commit.slice(0, 7),
          formatResultDate(r.importedAt, pkg.config.locale),
          r.dirty,
        )}`,
      );
    }
  }

  let schemaData: SchemaData | null = null;
  let schemaNotes: SchemaNotes = schemaNotesSchema.parse({});
  try {
    schemaData = loadSchemaData(pkg.dir, pkg.config.locale);
  } catch (err) {
    io.error(err instanceof Error ? err.message : String(err));
    schemaData = null;
  }
  if (schemaData) {
    try {
      schemaNotes = loadSchemaNotes(pkg.dir, pkg.config.locale);
    } catch (err) {
      io.error(err instanceof Error ? err.message : String(err));
      schemaNotes = schemaNotesSchema.parse({});
    }
  }
  let apiData: ApiData | null = null;
  let apiNotes: ApiNotes = apiNotesSchema.parse({});
  try {
    apiData = loadApiData(pkg.dir, pkg.config.locale);
  } catch (err) {
    io.error(err instanceof Error ? err.message : String(err));
    apiData = null;
  }
  if (apiData) {
    try {
      apiNotes = loadApiNotes(pkg.dir, pkg.config.locale);
    } catch (err) {
      io.error(err instanceof Error ? err.message : String(err));
      apiNotes = apiNotesSchema.parse({});
    }
  }
  if (!pkgData.dependencies && !schemaData && !apiData) {
    io.log(`  ${cli.statusDataNone}`);
  } else {
    io.log(`  ${cli.statusDataHeading}`);
  }
  if (apiData) {
    io.log(
      `  ${cli.statusDataApiLine(
        API_REL_PATH,
        { operations: apiData.operations.length, tags: new Set(apiData.operations.map((o) => o.tags[0] ?? '')).size },
        apiData.commit.slice(0, 7),
        formatResultDate(apiData.extractedAt, pkg.config.locale),
        apiData.dirty,
      )}`,
    );
  }
  if (schemaData) {
    const columns = schemaData.tables.reduce((n, t) => n + t.columns.length, 0);
    io.log(
      `  ${cli.statusDataSchemaLine(
        SCHEMA_REL_PATH,
        { tables: schemaData.tables.length, columns, functions: schemaData.functions.length },
        schemaData.commit.slice(0, 7),
        formatResultDate(schemaData.extractedAt, pkg.config.locale),
        schemaData.dirty,
      )}`,
    );
  }
  if (pkgData.dependencies) {
    const depSummary = summarizeDependencies(pkgData.dependencies);
    io.log(
      `  ${cli.statusDataDependenciesLine(
        DEPENDENCIES_REL_PATH,
        depSummary,
        pkgData.dependencies.commit.slice(0, 7),
        formatResultDate(pkgData.dependencies.extractedAt, pkg.config.locale),
        pkgData.dependencies.dirty,
      )}`,
    );
  }

  for (const doc of pkg.documents) {
    const statusLabel = strings.documentStatuses[doc.status];
    io.log('');
    io.log(cli.statusDocHeader(doc.type, doc.code, doc.version, statusLabel));

    const outFileName = getDocumentOutputFilename(doc, pkg.mode);
    const docxPath = path.join(doc.dir, 'dist', outFileName);
    const lastBuildDate = fs.existsSync(docxPath)
      ? fs.statSync(docxPath).mtime.toISOString()
      : null;

    const source = loadDocumentSource(doc.dir, doc.relDir);
    if (!source) {
      io.log(`  ${cli.statusDocNoFiles}`);
      io.log(`  ${cli.statusLastBuild(lastBuildDate, outFileName)}`);
      continue;
    }

    const { resolvedMarkdown, parsed, varIssues, blockIssues } = prepareDocument(
      pkg,
      doc,
      source,
      {
        ...pkgData,
        schema: schemaData,
        schemaNotes,
        api: apiData,
        apiNotes,
      },
    );
    const lintResult = await lintManual({
      dir: configDir,
      config: pkg.config,
      ast: parsed,
      markdownText: resolvedMarkdown,
      docRelDir: doc.relDir,
      sourceMap: source.sourceMap,
      configRelFile: pkg.configFile,
      docType: documentKind(doc),
    });

    if (isUserManual(doc)) {
      const chapters = analyzeMandatoryChapters(parsed, pkg.config);
      io.log(`  ${cli.statusChapters(chapters.present.length, chapters.required.length, parsed.counts.chapters)}`);
    }
    io.log(`  ${cli.statusProcedures(countProcedures(parsed, pkg.config.locale))}`);
    io.log(`  ${cli.statusFigures(parsed.counts.figures)}`);
    io.log(`  ${cli.statusTables(parsed.counts.tables)}`);
    io.log(`  ${cli.statusCallouts(parsed.counts.callouts)}`);
    io.log(
      `  ${cli.statusLint(varIssues.length + blockIssues.length + lintResult.errors.length, lintResult.warnings.length)}`,
    );

    let recipesCount = 0;
    const capturesDir = path.join(doc.dir, 'captures');
    if (fs.existsSync(capturesDir) && fs.statSync(capturesDir).isDirectory()) {
      try {
        const shots = await listRecipeShots(doc.dir, pkg.config.locale);
        recipesCount = shots.length;
      } catch {
        recipesCount = 0;
      }
    }
    io.log(`  ${cli.statusRecipes(recipesCount)}`);
    io.log(`  ${cli.statusLastBuild(lastBuildDate, outFileName)}`);
  }

  return 0;
}

export async function runResults(args: string[], deps: CliDeps = {}): Promise<number> {
  const io = deps.io ?? DEFAULT_IO;
  const { subcommand, name, file, dir, commit, help } = parseResultsArgs(args, 'es');
  if (help) {
    io.log(getStrings('es').cli.usage);
    return 0;
  }

  const configDir = path.resolve(dir);
  const locale = detectLocaleFromDir(configDir);
  const cli = getStrings(locale).cli;

  if (subcommand !== 'import' || !name || !file) {
    io.error(cli.resultsMissingSubcommand);
    return 1;
  }

  const pkg = loadPackage(configDir);
  if (pkg.mode !== 'manifest' || !pkg.manifest) {
    io.error(getStrings(pkg.config.locale).cli.resultsRequiresManifest);
    return 1;
  }

  const repoRel = pkg.manifest.delivery.source?.repo ?? '../..';
  const repoDir = path.resolve(configDir, repoRel);
  const { outPath, result } = importTestResults({
    packageDir: configDir,
    name,
    filePath: file,
    repoDir,
    locale: pkg.config.locale,
    ...(commit ? { commit } : {}),
  });

  io.log(
    getStrings(pkg.config.locale).results.imported(
      result.name,
      result.format,
      outPath,
      result,
      result.commit.slice(0, 7),
      result.dirty,
    ),
  );
  if (result.suiteErrors) {
    io.warn(getStrings(pkg.config.locale).results.suiteErrorsWarning(result.suiteErrors));
  }
  if (commit) {
    io.warn(getStrings(pkg.config.locale).results.explicitCommitNotice(result.commit.slice(0, 7)));
  }
  return 0;
}

function parseTestArgs(
  args: string[],
  locale: Locale,
): {
  name?: string;
  report?: string;
  cwd?: string;
  dir: string;
  allowDirty: boolean;
  command: string[];
  help: boolean;
} {
  const cli = getStrings(locale).cli;
  const sep = args.indexOf('--');
  const own = sep === -1 ? args : args.slice(0, sep);
  const command = sep === -1 ? [] : args.slice(sep + 1);
  let dir = defaultPackageDir();
  let report: string | undefined;
  let cwd: string | undefined;
  let allowDirty = false;
  let help = false;
  const positional: string[] = [];

  const valueOf = (flag: string, i: number): string => {
    const next = own[i + 1];
    if (!next || next.startsWith('--')) throw new Error(cli.optionRequiresArg(flag));
    return next;
  };
  for (let i = 0; i < own.length; i++) {
    const arg = own[i];
    if (arg === '--dir') {
      dir = valueOf('--dir', i);
      i++;
    } else if (arg.startsWith('--dir=')) {
      dir = arg.slice('--dir='.length);
    } else if (arg === '--report') {
      report = valueOf('--report', i);
      i++;
    } else if (arg.startsWith('--report=')) {
      report = arg.slice('--report='.length);
    } else if (arg === '--cwd') {
      cwd = valueOf('--cwd', i);
      i++;
    } else if (arg.startsWith('--cwd=')) {
      cwd = arg.slice('--cwd='.length);
    } else if (arg === '--allow-dirty') {
      allowDirty = true;
    } else if (arg === '--help' || arg === '-h') {
      help = true;
    } else if (arg.startsWith('-')) {
      throw new Error(cli.unknownOption('test', arg));
    } else {
      positional.push(arg);
    }
  }
  if (positional.length > 1) throw new Error(cli.unknownOption('test', positional[1]));

  return {
    name: positional[0],
    ...(report ? { report } : {}),
    ...(cwd ? { cwd } : {}),
    dir,
    allowDirty,
    command,
    help,
  };
}

export async function runTest(args: string[], deps: CliDeps = {}): Promise<number> {
  const io = deps.io ?? DEFAULT_IO;
  const { name, report, cwd, dir, allowDirty, command, help } = parseTestArgs(args, 'es');
  if (help) {
    io.log(getStrings('es').cli.usage);
    return 0;
  }

  const configDir = path.resolve(dir);
  const locale = detectLocaleFromDir(configDir);
  const rStrings = getStrings(locale).results;

  if (!name) {
    io.error(rStrings.testUsage);
    return 1;
  }
  if (command.length === 0) {
    io.error(rStrings.testCommandRequired);
    return 1;
  }
  if (!report) {
    io.error(rStrings.testReportRequired);
    return 1;
  }

  const pkg = loadPackage(configDir);
  if (pkg.mode !== 'manifest' || !pkg.manifest) {
    io.error(getStrings(pkg.config.locale).cli.resultsRequiresManifest);
    return 1;
  }

  const repoDir = path.resolve(configDir, pkg.manifest.delivery.source?.repo ?? '../..');
  const strings = getStrings(pkg.config.locale).results;
  const { outPath, result, exitCode } = await runTestCommand({
    packageDir: configDir,
    name,
    command,
    report,
    repoDir,
    ...(cwd ? { cwd: path.resolve(cwd) } : {}),
    allowDirty,
    locale: pkg.config.locale,
    onStart: (line, where) => io.log(strings.testStarting(line, where)),
    onWarn: (m) => io.warn(m),
  });

  io.log(
    strings.imported(
      result.name,
      result.format,
      outPath,
      result,
      result.commit.slice(0, 7),
      result.dirty,
    ),
  );
  if (result.suiteErrors) io.warn(strings.suiteErrorsWarning(result.suiteErrors));
  if (exitCode !== 0) {
    io.warn(strings.testNonZeroExit(exitCode ?? -1));
    return 1;
  }
  return 0;
}

export async function runExtract(args: string[], deps: CliDeps = {}): Promise<number> {
  const io = deps.io ?? DEFAULT_IO;
  const { subcommand, dir, spdx, cyclonedx, from, help } = parseExtractArgs(args, 'es');
  if (help) {
    io.log(getStrings('es').cli.usage);
    return 0;
  }

  const configDir = path.resolve(dir);
  const locale = detectLocaleFromDir(configDir);
  const cli = getStrings(locale).cli;

  if (subcommand !== 'dependencies' && subcommand !== 'schema' && subcommand !== 'api' && subcommand !== 'facts') {
    io.error(cli.extractMissingSubcommand);
    return 1;
  }

  const pkg = loadPackage(configDir);
  if (pkg.mode !== 'manifest' || !pkg.manifest) {
    io.error(getStrings(pkg.config.locale).cli.extractRequiresManifest);
    return 1;
  }

  if (subcommand === 'facts') {
    try {
      reportFacts(io, pkg, runFactsExtraction(pkg));
      return 0;
    } catch (err) {
      io.error(err instanceof Error ? err.message : String(err));
      return 1;
    }
  }

  if (subcommand === 'api') {
    const aStrings = getStrings(pkg.config.locale).api;
    if (!pkg.manifest.api && !from) {
      io.error(aStrings.configMissing);
      return 1;
    }
    const repoDir = path.resolve(configDir, pkg.manifest.delivery.source?.repo ?? '../..');
    try {
      const { outPath, data, skippedRefs } = await extractApi({
        packageDir: configDir,
        repoDir,
        config: pkg.manifest.api ?? { openapi: from!, rolesExtension: 'x-roles' },
        from,
        locale: pkg.config.locale,
      });
      if (skippedRefs.length > 0) {
        io.warn(aStrings.skippedExternalRefs(skippedRefs));
      }
      const tags = new Set(data.operations.map((o) => o.tags[0] ?? '')).size;
      io.log(aStrings.extracted(outPath, data.operations.length, tags, data.commit.slice(0, 7), data.dirty));
      return 0;
    } catch (err) {
      io.error(err instanceof Error ? err.message : String(err));
      return 1;
    }
  }

  if (subcommand === 'schema') {
    const sStrings = getStrings(pkg.config.locale).schema;
    if (!pkg.manifest.schema) {
      io.error(sStrings.configMissing);
      return 1;
    }
    const repoDir = path.resolve(configDir, pkg.manifest.delivery.source?.repo ?? '../..');
    try {
      const { outPath, data } = await extractSchema({
        packageDir: configDir,
        repoDir,
        config: pkg.manifest.schema,
        locale: pkg.config.locale,
        log: (m) => io.log(m),
      });
      const columns = data.tables.reduce((n, t) => n + t.columns.length, 0);
      io.log(sStrings.extracted(outPath, data.tables.length, columns, data.functions.length, data.commit.slice(0, 7), data.dirty));
      return 0;
    } catch (err) {
      io.error(err instanceof Error ? err.message : String(err));
      return 1;
    }
  }

  const dStrings = getStrings(pkg.config.locale).dependencies;
  const repoRel = pkg.manifest.delivery.source?.repo ?? '../..';
  const repoDir = path.resolve(configDir, repoRel);
  const cfgSbom = pkg.manifest.dependencies?.sbom;
  const cfgSbomList = cfgSbom === undefined ? [] : Array.isArray(cfgSbom) ? cfgSbom : [cfgSbom];
  // --from is relative to the current directory; dependencies.sbom is relative to the repository.
  const sbomFiles = from ? [path.resolve(from)] : cfgSbomList.map((f) => path.resolve(repoDir, f));
  const missingSbom = sbomFiles.find((f) => !fs.existsSync(f));
  if (missingSbom) {
    io.error(
      from
        ? getStrings(pkg.config.locale).dependencies.sbomFileMissing(from).replace(' (dependencies.sbom)', '')
        : getStrings(pkg.config.locale).dependencies.sbomFileMissing(path.relative(repoDir, missingSbom)),
    );
    return 1;
  }
  let res: ReturnType<typeof extractDependencies>;
  try {
    res = extractDependencies({
      packageDir: configDir,
      repoDir,
      locale: pkg.config.locale,
      spdxPath: spdx,
      cyclonedxPath: cyclonedx,
      productName: pkg.manifest.delivery.product.name,
      productVersion: pkg.manifest.delivery.product.version,
      excludeWorkspaces: pkg.manifest.dependencies?.exclude,
      sbomFiles,
    });
  } catch (err) {
    io.error(err instanceof Error ? err.message : String(err));
    if (sbomFiles.length === 0) io.error(dStrings.noSourceHint);
    return 1;
  }

  if (res.data.source.sbom && res.data.source.sbom.length > 0) {
    io.log(
      dStrings.sbomImported(
        res.data.source.sbom.map((s) => s.file),
        res.data.source.sbom.map((s) => s.tool).filter((x): x is string => !!x),
      ),
    );
  }
  if (res.sbomWithoutGraph.length > 0) {
    io.warn(dStrings.sbomNoGraphNotice(res.sbomWithoutGraph));
  }

  if (res.summary.excludedWorkspaces.length > 0) {
    io.warn(dStrings.excludedWorkspacesNotice(res.summary.excludedWorkspaces));
  }
  if (res.summary.nodeModulesMissing) {
    io.warn(dStrings.nodeModulesMissingNotice);
  }
  if (res.summary.unknownLicenses.length > 0) {
    io.warn(dStrings.unknownLicensesNotice(res.summary.unknownLicenses));
  }

  io.log(
    dStrings.extracted(
      res.outPath,
      res.summary,
      res.data.commit.slice(0, 7),
      res.data.dirty,
    ),
  );
  if (res.spdxOutPath) {
    io.log(dStrings.exportedSpdx(res.spdxOutPath));
  }
  if (res.cyclonedxOutPath) {
    io.log(dStrings.exportedCycloneDx(res.cyclonedxOutPath));
  }
  return 0;
}

export async function runSetCommit(args: string[], deps: CliDeps = {}): Promise<number> {
  const io = deps.io ?? DEFAULT_IO;
  const cli0 = getStrings('es').cli;
  let dir = defaultPackageDir();
  let ref: string | undefined;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--help' || arg === '-h') {
      io.log(cli0.usage);
      return 0;
    } else if (arg === '--dir') {
      const next = args[i + 1];
      if (!next || next.startsWith('--')) throw new Error(cli0.optionRequiresArg('--dir'));
      dir = next;
      i++;
    } else if (arg.startsWith('--dir=')) {
      dir = arg.slice('--dir='.length);
    } else if (arg.startsWith('-') || ref !== undefined) {
      throw new Error(cli0.unknownOption('set-commit', arg));
    } else {
      ref = arg;
    }
  }

  const pkg = loadPackage(path.resolve(dir));
  const cli = getStrings(pkg.config.locale).cli;
  if (pkg.mode !== 'manifest' || !pkg.manifest) {
    io.error(cli.setCommitRequiresManifest);
    return 1;
  }
  const source = pkg.manifest.delivery.source;
  if (!source) {
    io.error(cli.setCommitNoSource);
    return 1;
  }
  const repoDir = path.resolve(pkg.dir, source.repo ?? '../..');
  const target = ref ?? 'HEAD';
  const commit = resolveRef(repoDir, target);
  if (!commit) {
    io.error(cli.setCommitRefNotFound(target));
    return 1;
  }
  const git = readGitInfo(repoDir, pkg.config.locale, pkg.dir);
  if (git.dirty) {
    io.error(cli.setCommitDirty(git.dirtyFiles ?? []));
    return 1;
  }
  if (source.commit && resolveRef(repoDir, source.commit) === commit) {
    io.log(cli.setCommitUnchanged(commit.slice(0, 7)));
  } else {
    const previous = writeDeliveredCommit(pkg.configPath, commit);
    io.log(cli.setCommitDone(previous ? previous.slice(0, 7) : '-', commit.slice(0, 7)));
  }
  const stale = staleArtifacts(pkg, repoDir, commit);
  if (stale.length > 0) io.warn(cli.setCommitStale(stale));
  else io.log(cli.setCommitNothingStale);
  return 0;
}

export async function runSync(args: string[], deps: CliDeps = {}): Promise<number> {
  const io = deps.io ?? DEFAULT_IO;
  const { dir, only, skip, force, dryRun, help } = parseSyncArgs(args, 'es');
  if (help) {
    io.log(getStrings('es').cli.usage);
    return 0;
  }
  const configDir = path.resolve(dir);
  const pkg = loadPackage(configDir);
  const t = getStrings(pkg.config.locale);
  if (pkg.mode !== 'manifest' || !pkg.manifest) {
    io.error(t.cli.extractRequiresManifest);
    return 1;
  }
  for (const name of [...only, ...skip]) {
    if (!(SYNC_EXTRACTORS as readonly string[]).includes(name)) {
      io.error(t.sync.unknownExtractor(name, [...SYNC_EXTRACTORS]));
      return 1;
    }
  }
  return runSyncExtractors({ pkg, only, skip, force, dryRun, ...io, deps: deps.sync });
}

function formatCheckIssueLine(issue: CheckIssue): string {
  const loc =
    issue.file !== undefined
      ? issue.line !== undefined
        ? `${issue.file}:${issue.line} `
        : `${issue.file} `
      : '';
  const hint = issue.fix ? `\n      → ${issue.fix}` : '';
  return `  [${issue.level}] ${loc}[${issue.code}] ${issue.message}${hint}`;
}

const REPEATED_ISSUE_LIMIT = 5;
const REPEATED_ISSUE_SHOWN = 3;

/** When a code repeats more than 5 times in one file, keep the first 3 and add a "… N more" line. */
export function collapseRepeatedIssues<
  T extends { code: string; file?: string; level: 'error' | 'warning'; area: string; message: string },
>(issues: T[], moreIssues: (count: number) => string): T[] {
  const counts = new Map<string, number>();
  const keyOf = (i: T): string => `${i.area}\0${i.file ?? ''}\0${i.code}`;
  for (const i of issues) counts.set(keyOf(i), (counts.get(keyOf(i)) ?? 0) + 1);
  const seen = new Map<string, number>();
  const out: T[] = [];
  for (const i of issues) {
    const key = keyOf(i);
    const total = counts.get(key)!;
    if (total <= REPEATED_ISSUE_LIMIT) {
      out.push(i);
      continue;
    }
    const n = (seen.get(key) ?? 0) + 1;
    seen.set(key, n);
    if (n <= REPEATED_ISSUE_SHOWN) out.push(i);
    else if (n === REPEATED_ISSUE_SHOWN + 1) {
      out.push({ ...i, line: undefined, fix: undefined, message: moreIssues(total - REPEATED_ISSUE_SHOWN) });
    }
  }
  return out;
}

function formatCheckBriefLine(
  area: string,
  issues: CheckIssue[],
  locale: Locale,
): string {
  const cStrings = getStrings(locale).check;
  let errors = 0;
  let warnings = 0;
  const counts = new Map<string, number>();
  for (const issue of issues) {
    if (issue.level === 'error') errors++;
    else warnings++;
    counts.set(issue.code, (counts.get(issue.code) ?? 0) + 1);
  }
  const top3 = [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 3)
    .map(([code, n]) => `${code} (${n})`)
    .join(', ');
  const base = `${area}: ${cStrings.summary(errors, warnings)}`;
  return top3 ? `  ${base} [${top3}]` : `  ${base}`;
}

export async function runCheck(args: string[], deps: CliDeps = {}): Promise<number> {
  const io = deps.io ?? DEFAULT_IO;
  const { dir, final, json, brief, layout, type, verbose, help } = parseCheckArgs(args, 'es');
  if (help) {
    io.log(getStrings('es').cli.usage);
    return 0;
  }

  const configDir = path.resolve(dir);
  const pkg = loadPackage(configDir);
  if (!json) {
    warnIfLegacy(pkg, io);
  }

  if (layout) {
    const locale = pkg.config.locale;
    const cli = getStrings(locale).cli;
    const lStrings = getStrings(locale).layout;
    let targets: ResolvedDocument[];
    if (type) {
      const found = pkg.documents.find((d) => d.type === type);
      if (!found) {
        io.error(notInDelivery(pkg, type));
        return 1;
      }
      targets = [found];
    } else {
      targets = pkg.documents;
    }

    const reports: DocumentLayoutReport[] = [];
    for (const doc of targets) {
      const outFileName = getDocumentOutputFilename(doc, pkg.mode);
      const docxPath = path.join(doc.dir, 'dist', outFileName);
      const docxRelPath = `${doc.relDir}/dist/${outFileName}`;
      const pdfName = outFileName.replace(/\.docx$/i, '.pdf');
      const pdfPath = /\.docx$/i.test(outFileName) ? path.join(doc.dir, 'dist', pdfName) : undefined;
      const pdfRelPath = pdfPath ? `${doc.relDir}/dist/${pdfName}` : undefined;

      const source = loadDocumentSource(doc.dir, doc.relDir);
      const headings = source
        ? parseManual(source.markdown).blocks
            .filter((b): b is Extract<typeof b, { type: 'heading' }> => b.type === 'heading')
            .map((b) => ({ level: b.level, text: b.text }))
        : undefined;

      const report = await analyzeDocumentLayout({
        document: doc.type,
        docxPath,
        docxRelPath,
        ...(pdfPath ? { pdfPath, pdfRelPath } : {}),
        ...(headings ? { headings } : {}),
        locale,
        ...(deps.layout?.extractPdfText ? { extractPdfText: deps.layout.extractPdfText } : {}),
        ...(deps.layout?.isPdftotextAvailable
          ? { isPdftotextAvailable: deps.layout.isPdftotextAvailable }
          : {}),
      });
      reports.push(report);
    }

    if (json) {
      io.log(JSON.stringify({ documents: reports, note: lStrings.reminder }, null, 2));
      return 0;
    }

    for (const report of reports) {
      const header = report.docx ? `${report.document} (${path.basename(report.docx)})` : report.document;
      io.log(`${header}:`);
      for (const issue of report.issues) {
        const loc =
          issue.page !== undefined
            ? lStrings.pageLabel(issue.page)
            : issue.section
              ? lStrings.sectionLabel(issue.section)
              : lStrings.docLabel;
        const line = `  [${issue.severity}] ${loc}: ${issue.message} (${issue.detail})`;
        if (issue.severity === 'warning') io.warn(line);
        else io.log(line);
      }
      for (const reason of report.skipped) {
        io.log(`  [info] ${lStrings.skippedPrefix(reason)}`);
      }
      if (report.issues.length === 0 && report.skipped.length === 0) {
        io.log(`  ${lStrings.noAlerts}`);
      }
    }
    io.log('');
    io.log(lStrings.reminder);
    return 0;
  }

  const result = await checkPackage({ pkg, final });

  if (json) {
    const payload = result.issues.map((issue) => ({
      rule: issue.code,
      severity: issue.level,
      document: issue.area,
      ...(issue.file !== undefined ? { file: issue.file } : {}),
      ...(issue.line !== undefined ? { line: issue.line } : {}),
      message: issue.message,
      ...(issue.fix !== undefined ? { hint: issue.fix } : {}),
      // Keep legacy field names for existing consumers and tests.
      code: issue.code,
      level: issue.level,
      area: issue.area,
      ...(issue.fix !== undefined ? { fix: issue.fix } : {}),
    }));
    io.log(JSON.stringify(payload, null, 2));
    return result.errors > 0 ? 1 : 0;
  }

  const cStrings = getStrings(pkg.config.locale).check;

  if (brief) {
    const byArea = new Map<string, CheckIssue[]>();
    for (const issue of result.issues) {
      const list = byArea.get(issue.area);
      if (list) list.push(issue);
      else byArea.set(issue.area, [issue]);
    }
    const pkgAreas = ['source', 'delivery', 'findings', 'results', 'dependencies', 'schema', 'api'];
    const docTypes = pkg.documents.map((d) => d.type);
    const seen = new Set<string>();
    for (const area of pkgAreas) {
      const list = byArea.get(area);
      if (list && list.length > 0) {
        io.log(formatCheckBriefLine(area, list, pkg.config.locale));
        seen.add(area);
      }
    }
    for (const docType of docTypes) {
      io.log(formatCheckBriefLine(docType, byArea.get(docType) ?? [], pkg.config.locale));
      seen.add(docType);
    }
    for (const [area, list] of byArea) {
      if (!seen.has(area)) {
        io.log(formatCheckBriefLine(area, list, pkg.config.locale));
      }
    }
    io.log(cStrings.briefTotal(result.errors, result.warnings));
    return result.errors > 0 ? 1 : 0;
  }

  // A document nobody has written says so in one line instead of listing every placeholder of its template.
  const unwritten = new Map(
    pkg.documents
      .filter((d) => looksLikeTemplate(d.dir, documentKind(d)))
      .map((d) => [d.type as string, d.relDir]),
  );
  const isHole = (i: CheckIssue) => i.code === 'template-placeholder' && i.level === 'warning' && unwritten.has(i.area);
  const holes = new Map<string, number>();
  for (const issue of result.issues.filter(isHole)) holes.set(issue.area, (holes.get(issue.area) ?? 0) + 1);
  const listed: CheckIssue[] = [];
  const summarized = new Set<string>();
  for (const issue of result.issues) {
    if (!isHole(issue)) listed.push(issue);
    else if (!summarized.has(issue.area)) {
      summarized.add(issue.area);
      listed.push({
        code: issue.code,
        level: 'warning',
        area: issue.area,
        file: unwritten.get(issue.area),
        message: cStrings.unwritten(holes.get(issue.area)!),
      });
    }
  }

  // Many unfilled delivery data are one task, filled in one place.
  const data = listed.filter((i) => i.code === 'manifest-placeholder' && i.area === 'delivery');
  if (!verbose && data.length > 1) {
    listed.splice(listed.indexOf(data[0]), 0, {
      code: 'manifest-placeholder',
      level: data.some((i) => i.level === 'error') ? 'error' : 'warning',
      area: 'delivery',
      file: data[0].file,
      message: cStrings.deliveryMissing(data.length, new Set(data.flatMap((i) => i.citedIn ?? [])).size),
    });
    for (const issue of data) listed.splice(listed.indexOf(issue), 1);
  }

  const areaOrder = [
    'source',
    'delivery',
    'findings',
    'results',
    'dependencies',
    'schema',
    'api',
    'facts',
    ...pkg.documents.map((d) => d.type),
  ];
  const displayedResult = {
    ...result,
    issues: verbose
      ? listed
      : collapseRepeatedIssues(groupNoisyWarnings(listed, pkg.config.locale), cStrings.moreIssues),
  };
  const groups = groupCheckIssues(displayedResult, areaOrder);

  // Summary first: with hundreds of issues the totals must not be buried at the end.
  io.log(cStrings.summary(result.errors, result.warnings));
  const perCode = new Map<string, number>();
  for (const issue of result.issues) perCode.set(issue.code, (perCode.get(issue.code) ?? 0) + 1);
  const codeCounts = [...perCode.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([code, n]) => `${code} ${n}`)
    .join(', ');
  if (result.issues.length > 0) io.log(cStrings.codeCounts(codeCounts));
  if (unwritten.size > 0) io.log(cStrings.unwrittenDocs(unwritten.size));

  for (const group of groups) {
    const hasErrors = group.issues.some((i) => i.level === 'error');
    const write = hasErrors ? io.error : io.warn;
    write(`${group.area}:`);
    for (const issue of group.issues) {
      const line = formatCheckIssueLine(issue);
      if (issue.level === 'error') {
        io.error(line);
      } else {
        io.warn(line);
      }
    }
  }

  // Repeat the totals at the end: after hundreds of lines the real errors must not be missed.
  if (result.issues.length > 0) {
    io.log(cStrings.summary(result.errors, result.warnings));
    io.log(cStrings.codeCounts(codeCounts));
  }

  return result.errors > 0 ? 1 : 0;
}

/** Usage lines of a single command (taken from the global usage text), or undefined if unknown. */
export function usageForCommand(command: string, usage: string): string | undefined {
  const lines = usage.split('\n');
  const out: string[] = [];
  let inBlock = false;
  for (const line of lines) {
    if (new RegExp(`^  ${command}(\\s|$)`).test(line)) {
      inBlock = true;
      out.push(line);
    } else if (inBlock && /^ {20,}\S/.test(line)) {
      out.push(line);
    } else {
      inBlock = false;
    }
  }
  if (out.length === 0) return undefined;
  const head = lines[0].replace(/<comando>|<command>/, command).replace(/\s*\[opciones\]|\s*\[options\]/, '');
  return `${head}\n\n${out.join('\n')}`;
}

function parseUiArgs(
  args: string[],
  locale: Locale,
): { dir: string; port: number; noOpen: boolean; agent: boolean; stop: boolean; serve?: string; help: boolean } {
  const strings = getStrings(locale);
  const cli = strings.cli;
  let dir = defaultPackageDir();
  let port = 0;
  let noOpen = false;
  let agent = false;
  let stop = false;
  let serve: string | undefined;
  let help = false;

  const parsePort = (raw: string): number => {
    if (!/^\d+$/.test(raw)) throw new Error(strings.ui.invalidPort(raw));
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 0 || n > 65535) {
      throw new Error(strings.ui.invalidPort(raw));
    }
    return n;
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--dir') {
      const next = args[i + 1];
      if (!next || next.startsWith('--')) throw new Error(cli.optionRequiresArg('--dir'));
      dir = next;
      i++;
    } else if (arg.startsWith('--dir=')) {
      dir = arg.slice('--dir='.length);
    } else if (arg === '--port') {
      const next = args[i + 1];
      if (!next || next.startsWith('--')) throw new Error(cli.optionRequiresArg('--port'));
      port = parsePort(next);
      i++;
    } else if (arg.startsWith('--port=')) {
      port = parsePort(arg.slice('--port='.length));
    } else if (arg === '--no-open') {
      noOpen = true;
    } else if (arg === '--agent') {
      agent = true;
    } else if (arg === '--stop') {
      stop = true;
    } else if (arg.startsWith('--serve=')) {
      // Internal: the background server that `--agent` starts.
      serve = arg.slice('--serve='.length);
    } else if (arg === '--help' || arg === '-h') {
      help = true;
    } else {
      throw new Error(cli.unknownOption('ui', arg));
    }
  }

  return { dir, port, noOpen, agent, stop, serve, help };
}

function openBrowser(url: string): void {
  try {
    const child =
      process.platform === 'win32'
        ? spawn('cmd', ['/c', 'start', '', url], {
            detached: true,
            stdio: 'ignore',
            windowsHide: true,
          })
        : process.platform === 'darwin'
          ? spawn('open', [url], { detached: true, stdio: 'ignore' })
          : spawn('xdg-open', [url], { detached: true, stdio: 'ignore' });
    child.on('error', () => {
      // Browser auto-open is best-effort; the URL is already printed to stdout.
    });
    child.unref();
  } catch {
    // Ignore spawn errors; the user can open the printed URL manually.
  }
}

export async function runUi(args: string[], deps: CliDeps = {}): Promise<number> {
  const io = deps.io ?? DEFAULT_IO;
  const { dir, port, noOpen, agent, stop, serve, help } = parseUiArgs(args, 'es');
  if (help) {
    const own = usageForCommand('ui', getStrings('es').cli.usage);
    io.log(own ?? getStrings('es').cli.usage);
    return 0;
  }

  const pkgDir = path.resolve(dir);
  const key = packageKey(pkgDir);
  if (stop) {
    const strings = getStrings(detectLocaleFromDir(pkgDir)).ui;
    const live = await findLive(key);
    if (!live) {
      io.log(strings.notRunning);
      return 0;
    }
    if (!(await stopSession(live))) {
      io.error(strings.stopFailed);
      return 1;
    }
    io.log(strings.stopped);
    return 0;
  }
  // Without a manifest the interface starts on the setup screen; an invalid one still fails here.
  const pkg = hasPackageManifest(pkgDir) ? loadPackage(pkgDir) : null;
  const locale = pkg?.config.locale ?? 'es';
  const uiStrings = getStrings(locale).ui;
  const sourceRepo = pkg?.manifest?.delivery.source?.repo;
  const repoDir = !pkg
    ? setupRepoDir(pkgDir)
    : sourceRepo
      ? path.resolve(pkg.dir, sourceRepo)
      : fs.existsSync(path.join(pkg.dir, '..', '..', '.git'))
        ? path.resolve(pkg.dir, '..', '..')
        : pkg.dir;

  const version = readPackageVersion();
  const open = (url: string): void => {
    if (!noOpen) openBrowser(url);
  };

  if (serve === undefined) {
    const live = await findLive(key);
    if (live) {
      if (live.version === version && (port === 0 || port === live.port)) {
        io.log(uiStrings.reused(sessionUrl(live)));
        open(sessionUrl(live));
        return 0;
      }
      // A background server is replaced; one somebody left running in a terminal stays.
      if (live.agent) await stopSession(live);
    }
    if (agent) {
      let record;
      try {
        record = await startDetached(key, (launch) => ['ui', `--dir=${pkgDir}`, `--port=${port}`, `--serve=${launch}`]);
      } catch (err) {
        throw new Error(uiStrings.startFailed(err instanceof Error ? err.message : String(err)));
      }
      io.log(uiStrings.background(sessionUrl(record)));
      open(sessionUrl(record));
      return 0;
    }
  }

  let finish: () => void = () => {};
  const finished = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const background = serve !== undefined;
  const uiServer = await startUiServer({
    packageDir: pkgDir,
    repoDir,
    port,
    locale,
    warmChecks: true,
    session: { key, version, agent: background, onStop: () => finish() },
    ...(background ? { idle: { ms: idleMs(), everyMs: Math.min(60_000, idleMs()), onIdle: () => finish() } } : {}),
  }).catch((err: unknown) => {
    // Nobody sees the output of the background server.
    if (background) logFailure(key, err instanceof Error ? err.message : String(err));
    throw err;
  });
  writeRecord({
    pid: process.pid,
    port: uiServer.port,
    token: uiServer.token,
    version,
    agent: background,
    packageDir: key,
    ...(serve ? { launch: serve } : {}),
  });
  // The background server prints nothing: its output goes to a log file and the address holds the token.
  if (!background) {
    io.log(uiStrings.started(uiServer.url));
    io.log(uiStrings.stopHint);
    open(uiServer.url);
  }

  process.once('SIGINT', finish);
  process.once('SIGTERM', finish);
  await finished;
  process.off('SIGINT', finish);
  process.off('SIGTERM', finish);
  removeRecord(key, uiServer.token);
  await uiServer.close();
  return 0;
}

/** 4 hours without a browser or a request; the variable is for tests. */
function idleMs(): number {
  return Number(process.env.HANDOVER_UI_IDLE_MS) || 4 * 60 * 60 * 1000;
}

function parseReviewArgs(args: string[]): {
  sub?: 'list' | 'resolve';
  dir: string;
  open: boolean;
  json: boolean;
  id?: string;
  note?: string;
  help: boolean;
  unknown?: string;
} {
  let dir = defaultPackageDir();
  let open = false;
  let json = false;
  let help = false;
  let id: string | undefined;
  let note: string | undefined;
  let sub: 'list' | 'resolve' | undefined;

  let i = 0;
  if (args[0] === 'list' || args[0] === 'resolve') {
    sub = args[0];
    i = 1;
  }

  for (; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--dir') {
      const next = args[i + 1];
      if (!next || next.startsWith('--')) throw new Error(getStrings('es').cli.optionRequiresArg('--dir'));
      dir = next;
      i++;
    } else if (arg.startsWith('--dir=')) {
      dir = arg.slice('--dir='.length);
    } else if (arg === '--open') {
      open = true;
    } else if (arg === '--json') {
      json = true;
    } else if (arg === '--note') {
      const next = args[i + 1];
      if (next === undefined || next.startsWith('--')) {
        throw new Error(getStrings('es').cli.optionRequiresArg('--note'));
      }
      note = next;
      i++;
    } else if (arg.startsWith('--note=')) {
      note = arg.slice('--note='.length);
    } else if (arg === '--help' || arg === '-h') {
      help = true;
    } else if (sub === 'resolve' && !arg.startsWith('-') && !id) {
      id = arg;
    } else {
      return { sub, dir, open, json, id, note, help, unknown: arg };
    }
  }

  return { sub, dir, open, json, id, note, help };
}

export async function runReview(args: string[], deps: CliDeps = {}): Promise<number> {
  const io = deps.io ?? DEFAULT_IO;
  const parsed = parseReviewArgs(args);
  if (parsed.help || !parsed.sub) {
    io.log(getStrings('es').ui.reviewCli.usage);
    return parsed.help ? 0 : 1;
  }
  if (parsed.unknown) {
    io.error(getStrings('es').cli.unknownOption('review', parsed.unknown));
    return 1;
  }

  const pkgDir = path.resolve(parsed.dir);
  const pkg = loadPackage(pkgDir);
  const locale = pkg.config.locale;
  const rStrings = getStrings(locale).ui.reviewCli;
  const sourceRepo = pkg.manifest?.delivery.source?.repo;
  const repoDir = sourceRepo ? path.resolve(pkg.dir, sourceRepo) : pkg.dir;

  if (parsed.sub === 'list') {
    const loaded = loadReviewFile(pkg.dir, locale, repoDir);
    const outside = new Set(pkg.excluded.map((d) => d.type));
    const items = parsed.open ? loaded.items.filter((i) => i.status === 'open' && !(i.target.document && outside.has(i.target.document))) : loaded.items;
    if (parsed.json) {
      io.log(JSON.stringify({ items, etag: loaded.etag }, null, 2));
      return 0;
    }
    if (items.length === 0) {
      io.log(parsed.open ? rStrings.emptyOpen : rStrings.empty);
      return 0;
    }
    for (const item of items) {
      const lineRange =
        item.target.line !== null
          ? item.target.lineEnd && item.target.lineEnd > item.target.line
            ? `:${item.target.line}-${item.target.lineEnd}`
            : `:${item.target.line}`
          : '';
      const loc = item.target.file
        ? `${item.target.file}${lineRange}${item.target.finding ? ` ${item.target.finding}` : ''}`
        : (item.target.document ?? '-');
      const outdatedTag = item.outdated ? ` [${rStrings.outdated}]` : '';
      io.log(`${item.id} [${item.status}] (${item.kind}) ${loc}${outdatedTag}`);
      if (item.target.quote?.trim()) {
        const oneLine = item.target.quote.replace(/\s+/g, ' ').trim();
        const shown = oneLine.length > 120 ? `${oneLine.slice(0, 119)}…` : oneLine;
        io.log(`  "${shown}"`);
      }
      io.log(`  ${item.prompt}`);
      if (item.decision) io.log(`  ${rStrings.decisions[item.decision]}`);
      if (item.reply) io.log(`  -> ${item.reply}`);
      if (item.resolution) io.log(`  resolution: ${item.resolution}`);
    }
    return 0;
  }

  if (!parsed.id) {
    io.error(rStrings.missingId);
    return 1;
  }
  if (!parsed.note || !parsed.note.trim()) {
    io.error(rStrings.missingNote);
    return 1;
  }
  const answered = loadReviewFile(pkg.dir, locale, repoDir).items.find((i) => i.id === parsed.id);
  if (answered?.kind === 'answer') {
    // The same question can be in several documents: closing it with one left would lose the answer.
    const left = pkg.documents.flatMap((doc) => {
      const source = loadDocumentSource(doc.dir, doc.relDir);
      if (!source) return [];
      return source.markdown.split(/\r?\n/).flatMap((text, i) => {
        if (!findMarkers(text).some((m) => m.text && sameQuestion(m.text, answered.prompt))) return [];
        const at = source.mapLine(i + 1);
        return [`${at.file}:${at.line}`];
      });
    });
    if (left.length > 0) {
      io.error(rStrings.stillAsked(parsed.id, left));
      return 1;
    }
  }
  try {
    updateReviewItem({
      pkgDir: pkg.dir,
      repoDir,
      locale,
      id: parsed.id,
      status: 'resolved',
      resolution: parsed.note.trim(),
    });
    io.log(rStrings.resolved(parsed.id));
    return 0;
  } catch (err) {
    if (err instanceof ReviewNotFoundError) {
      io.error(err.message);
      return 1;
    }
    throw err;
  }
}

/** `handover guide [topic]`: rare-path detail for agents, kept out of the skills to save tokens. */
export function runGuide(args: string[], io: CliIo): number {
  const topics = listGuideTopics();
  if (args.length === 0) {
    for (const line of formatGuideList(topics)) io.log(line);
    return 0;
  }
  const topic = findGuideTopic(args[0]);
  if (!topic) {
    io.error(`Unknown guide topic: "${args[0]}".`);
    for (const line of formatGuideList(topics)) io.error(line);
    return 1;
  }
  io.log(topic.body.trimEnd());
  return 0;
}

/** `handover stamp <document>`: writes the hashes of what the review records of a document looked at. */
export function runStamp(args: string[], io: CliIo): number {
  let dir = defaultPackageDir();
  let type: string | undefined;
  const cliEs = getStrings('es').cli;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--dir') {
      const next = args[i + 1];
      if (!next || next.startsWith('--')) throw new Error(cliEs.optionRequiresArg('--dir'));
      dir = next;
      i++;
    } else if (arg.startsWith('--dir=')) {
      dir = arg.slice('--dir='.length);
    } else if (!arg.startsWith('-') && type === undefined) {
      type = arg;
    } else {
      throw new Error(cliEs.unknownOption('stamp', arg));
    }
  }

  const configDir = path.resolve(dir);
  const pkg = loadPackage(configDir);
  warnIfLegacy(pkg, io);
  const s = getStrings(pkg.config.locale).stamp;
  if (type === undefined) {
    io.error(s.missingDocument);
    return 1;
  }
  const doc = pkg.documents.find((d) => d.type === type);
  if (!doc) {
    io.error(notInDelivery(pkg, type));
    return 1;
  }

  const records = [READING_RECORDS, COMPLETENESS_RECORDS].flatMap((names, i) => {
    const record = readRecord(doc.dir, names);
    return record ? [{ record, completeness: i === 1 }] : [];
  });
  if (records.length === 0) {
    io.error(s.noRecord(doc.type));
    return 1;
  }
  const invalid = records.filter(({ record }) => record.problem);
  if (invalid.length > 0) {
    for (const { record } of invalid) io.error(s.invalid(`${doc.relDir}/${record.name}`, record.detail ?? s.notAMap));
    return 1;
  }

  const source = loadDocumentSource(doc.dir, doc.relDir);
  if (!source) {
    io.error(getStrings(pkg.config.locale).cli.manualNotFound(doc.dir));
    return 1;
  }
  const { parsed } = prepareDocument(pkg, doc, source, loadPackageData(pkg));
  for (const { record, completeness } of records) {
    const files = completeness
      ? completenessSources(pkg.dir, doc.dir, source.files, parsed)
      : flowFigures(doc.dir, parsed).map((f) => f.source);
    const hashes = fingerprint(doc.dir, files);
    fs.writeFileSync(record.path, stampedRecord(fs.readFileSync(record.path, 'utf8'), hashes), 'utf8');
    io.log(s.recorded(`${doc.relDir}/${record.name}`, hashes.size));
    for (const key of hashes.keys()) io.log(`  - ${key}`);
  }
  return 0;
}

export function runSkills(args: string[], io: CliIo): number {
  const strings = getStrings('es');
  const s = strings.skills;
  const [sub, ...rest] = args;
  if (!sub || sub === '--help' || sub === '-h') {
    io.log(s.usage);
    return 0;
  }
  if (sub !== 'install') {
    io.error(s.unknownSubcommand(sub));
    io.log(s.usage);
    return 1;
  }

  let target: string | undefined;
  let local = false;
  let force = false;
  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i];
    if (arg === '--local') {
      local = true;
    } else if (arg === '--force') {
      force = true;
    } else if (arg === '--target') {
      const next = rest[i + 1];
      if (!next || next.startsWith('--')) throw new Error(strings.cli.optionRequiresArg('--target'));
      target = next;
      i++;
    } else if (arg.startsWith('--target=')) {
      target = arg.slice('--target='.length);
    } else if (arg === '--help' || arg === '-h') {
      io.log(s.usage);
      return 0;
    } else {
      throw new Error(strings.cli.unknownOption('skills install', arg));
    }
  }

  let result: InstallSkillsResult;
  try {
    result = installBundledSkills({ target, local, force, version: readPackageVersion() });
  } catch (err) {
    if (err instanceof UnknownSkillTargetError) throw new Error(s.unknownTarget(err.target, err.names));
    if (err instanceof MissingSkillsError) throw new Error(s.sourceMissing(err.dir));
    throw err;
  }
  if (result.installed.length > 0) {
    io.log(s.installed(result.installed.length));
    for (const dir of result.targets) io.log(`  - ${dir}`);
  }
  for (const { from, to } of result.backups) io.log(s.backedUp(from, to));
  if (result.skipped.length > 0) {
    io.warn(s.skippedHeading(result.skipped.length));
    for (const item of result.skipped) io.warn(`  - ${item.path}: ${s.reasons[item.reason]}`);
  }
  if (result.installed.length === 0) {
    io.error(s.nothingInstalled);
    return 1;
  }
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

  if (command === '--version' || command === '-v') {
    io.log(
      formatVersion(
        readPackageVersion(),
        typeof __HANDOVER_BUILD__ !== 'undefined' ? __HANDOVER_BUILD__ : undefined,
      ),
    );
    return 0;
  }

  // For `test`, anything after `--` belongs to the user's command (it may contain its own --help).
  const ownRest = command === 'test' && rest.includes('--') ? rest.slice(0, rest.indexOf('--')) : rest;
  if (ownRest.includes('--help') || ownRest.includes('-h')) {
    const own = usageForCommand(command, defaultCli.usage);
    if (own) {
      io.log(own);
      return 0;
    }
  }

  try {
    switch (command) {
      case 'init':
        return await runInit(rest, deps);
      case 'doctor':
        return await runDoctor(rest, deps);
      case 'new':
        return await runNew(rest, deps);
      case 'manual':
        return await runManual(rest, deps);
      case 'exclude':
      case 'include':
        return await runInclusion(command, rest, deps);
      case 'migrate':
        return await runMigrate(rest, deps);
      case 'lint':
        return await runLint(rest, deps);
      case 'build':
        return await runBuild(rest, deps);
      case 'recapture':
        return await runRecaptureCommand(rest, deps);
      case 'diagrams':
        return await runDiagrams(rest, deps);
      case 'results':
        return await runResults(rest, deps);
      case 'test':
        return await runTest(rest, deps);
      case 'extract':
        return await runExtract(rest, deps);
      case 'context':
        return await runContext(rest, io);
      case 'sync':
        return await runSync(rest, deps);
      case 'set-commit':
        return await runSetCommit(rest, deps);
      case 'check':
        return await runCheck(rest, deps);
      case 'status':
        return await runStatus(rest, deps);
      case 'ui':
        return await runUi(rest, deps);
      case 'review':
        return await runReview(rest, deps);
      case 'guide':
        return runGuide(rest, io);
      case 'stamp':
        return runStamp(rest, io);
      case 'skills':
        return runSkills(rest, io);
      default:
        io.error(defaultCli.unknownCommand(command));
        io.log(defaultCli.usage);
        return 1;
    }
  } catch (err) {
    io.error(err instanceof Error ? err.message : String(err));
    return 1;
  }
}

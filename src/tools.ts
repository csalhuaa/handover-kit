import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/** External tools whose location can be overridden (env var wins over handover.yaml `tools:`). */
export type ToolName = 'drawio' | 'soffice';

/** Where a located tool came from: an env override, handover.yaml, PATH or a known install location. */
export type ToolSource = 'env' | 'config' | 'path' | 'known';

export interface ToolLocation {
  /** Absolute or PATH-resolved executable, or null when not found. */
  bin: string | null;
  source: ToolSource | null;
  /** Env var name when source is 'env' (also set for an invalid env override). */
  envVar?: string;
  /** An explicit override (env or config) that does not point to an existing file. */
  invalid?: { source: 'env' | 'config'; value: string; envVar?: string };
}

export const TOOL_ENV_VARS: Record<ToolName, string> = {
  drawio: 'HANDOVER_DRAWIO',
  soffice: 'HANDOVER_SOFFICE',
};

export interface ConfiguredTools {
  drawio?: string;
  soffice?: string;
}

let configured: ConfiguredTools = {};
let configuredBase = process.cwd();

/** Records the `tools:` section of the loaded handover.yaml (relative paths resolve against `baseDir`). */
export function setConfiguredTools(tools: ConfiguredTools | undefined, baseDir: string = process.cwd()): void {
  configured = { ...(tools ?? {}) };
  configuredBase = baseDir;
}

export function getConfiguredTools(): { tools: ConfiguredTools; baseDir: string } {
  return { tools: configured, baseDir: configuredBase };
}

function clean(value: string | undefined): string | null {
  const v = value?.trim().replace(/^"(.*)"$/, '$1').replace(/^'(.*)'$/, '$1').trim();
  return v ? v : null;
}

/**
 * Resolves an explicit override. Env wins over handover.yaml. A path that does not exist is reported as invalid
 * (never silently ignored, so a typo does not hide behind an automatic detection).
 */
export function resolveToolOverride(
  tool: ToolName,
  env: NodeJS.ProcessEnv = process.env,
  exists: (p: string) => boolean = fs.existsSync,
): ToolLocation | null {
  const envVar = TOOL_ENV_VARS[tool];
  const fromEnv = clean(env[envVar]);
  if (fromEnv) {
    const bin = path.resolve(fromEnv);
    return exists(bin)
      ? { bin, source: 'env', envVar }
      : { bin: null, source: null, invalid: { source: 'env', value: fromEnv, envVar } };
  }
  const fromConfig = clean(configured[tool]);
  if (fromConfig) {
    const bin = path.resolve(configuredBase, fromConfig);
    return exists(bin)
      ? { bin, source: 'config' }
      : { bin: null, source: null, invalid: { source: 'config', value: fromConfig } };
  }
  return null;
}

export function homeDir(env: NodeJS.ProcessEnv = process.env): string {
  return env.HOME || env.USERPROFILE || os.homedir();
}

/** Install commands per OS for a missing tool (doctor never runs them). */
export function installHint(tool: ToolName, platform: NodeJS.Platform = process.platform): string {
  if (tool === 'drawio') {
    if (platform === 'win32') return 'winget install --id JGraph.Draw -e';
    if (platform === 'darwin') return 'brew install --cask drawio';
    return 'sudo snap install drawio';
  }
  if (platform === 'win32') return 'winget install --id TheDocumentFoundation.LibreOffice -e';
  if (platform === 'darwin') return 'brew install --cask libreoffice';
  return 'sudo apt install libreoffice-writer python3-uno';
}

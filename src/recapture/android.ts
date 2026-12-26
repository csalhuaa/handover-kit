import { execFile } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { PNG } from 'pngjs';
import type {
  AdbExecOptions,
  AdbExecResult,
  AdbExecutor,
  AndroidCropRect,
  AndroidDevice,
  AndroidLaunchOptions,
  AndroidMaskEntry,
  AndroidPoint,
  AndroidShotCrop,
  AndroidTapOptions,
  AndroidTypeOptions,
  RecaptureAndroidConfig,
  ResolvedAdb,
  UiBounds,
  UiNode,
} from './types.js';

export const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
export const DEFAULT_ANDROID_TIMEOUT_MS = 20_000;
export const DEFAULT_ANDROID_MASK_COLOR = '#9ca3af';
const DUMP_POLL_INTERVAL_MS = 250;
const DUMP_ATTEMPTS = 4;
const DUMP_RETRY_DELAY_MS = 400;
const WAKE_ATTEMPTS = 5;
const WAKE_RETRY_DELAY_MS = 500;
const CLEAR_MAX_DELETES = 200;
const CLEAR_FALLBACK_DELETES = 40;
const CLEAR_EXTRA_DELETES = 2;
const DEFAULT_SWIPE_DURATION_MS = 300;
const FALLBACK_SCREEN_SIZE = { width: 1080, height: 1920 };
const MAX_ADB_BUFFER = 50 * 1024 * 1024;
const BOUNDS_RE = /^\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]$/;
const INDEXED_TEXT_RE = /^(.+)#([1-9]\d*)$/;

export interface ResolveAdbOptions {
  env?: NodeJS.ProcessEnv;
  existsSync?: (p: string) => boolean;
  platform?: NodeJS.Platform;
}

export interface AdbProbeResult extends ResolvedAdb {
  devices: string[];
}

export interface AdbDeviceEntry {
  serial: string;
  state: string;
}

export function defaultAdbExecutor(
  bin: string,
  args: string[],
  options?: AdbExecOptions,
): Promise<AdbExecResult> {
  return new Promise((resolve, reject) => {
    execFile(
      bin,
      args,
      {
        encoding: 'buffer',
        maxBuffer: MAX_ADB_BUFFER,
        timeout: options?.timeoutMs ?? 30_000,
        windowsHide: true,
      },
      (err, stdout, stderr) => {
        const stderrText = Buffer.isBuffer(stderr) ? stderr.toString('utf8') : String(stderr ?? '');
        if (err) {
          if (options?.redact) {
            const detail = stderrText.trim() || 'adb command failed';
            reject(new Error(`adb command failed (redacted): ${detail}`));
            return;
          }
          const detail = stderrText.trim() || err.message;
          reject(new Error(`adb ${args.join(' ')} failed: ${detail}`));
          return;
        }
        const outBuf = Buffer.isBuffer(stdout) ? stdout : Buffer.from(stdout ?? '');
        resolve({ stdout: outBuf, stderr: stderrText });
      },
    );
  });
}

function getEnvVar(env: NodeJS.ProcessEnv, name: string, platform: NodeJS.Platform): string | undefined {
  if (env[name]) return env[name];
  if (platform === 'win32') {
    const lower = name.toLowerCase();
    for (const [k, v] of Object.entries(env)) {
      if (k.toLowerCase() === lower && v) return v;
    }
  }
  return undefined;
}

function adbExecutableName(platform: NodeJS.Platform): string {
  return platform === 'win32' ? 'adb.exe' : 'adb';
}

export function resolveAdb(configAdb?: string, opts: ResolveAdbOptions = {}): ResolvedAdb | null {
  const env = opts.env ?? process.env;
  const existsSync = opts.existsSync ?? fs.existsSync;
  const platform = opts.platform ?? process.platform;
  const exe = adbExecutableName(platform);

  if (configAdb) {
    return existsSync(configAdb) ? { path: configAdb, source: 'config' } : null;
  }

  const envAdb = getEnvVar(env, 'HANDOVER_ADB', platform);
  if (envAdb) {
    return existsSync(envAdb) ? { path: envAdb, source: 'HANDOVER_ADB' } : null;
  }

  const androidHome = getEnvVar(env, 'ANDROID_HOME', platform);
  if (androidHome) {
    const candidate = path.join(androidHome, 'platform-tools', exe);
    if (existsSync(candidate)) {
      return { path: candidate, source: 'ANDROID_HOME' };
    }
  }

  const androidSdkRoot = getEnvVar(env, 'ANDROID_SDK_ROOT', platform);
  if (androidSdkRoot) {
    const candidate = path.join(androidSdkRoot, 'platform-tools', exe);
    if (existsSync(candidate)) {
      return { path: candidate, source: 'ANDROID_SDK_ROOT' };
    }
  }

  const pathVar = getEnvVar(env, 'PATH', platform);
  if (pathVar) {
    const delimiter = platform === 'win32' ? ';' : ':';
    for (const rawDir of pathVar.split(delimiter)) {
      const dir = rawDir.trim().replace(/^"(.*)"$/, '$1');
      if (!dir) continue;
      const candidate = path.join(dir, exe);
      if (existsSync(candidate)) {
        return { path: candidate, source: 'PATH' };
      }
    }
  }

  return null;
}

export function getAdbOrThrow(configAdb?: string, opts: ResolveAdbOptions = {}): ResolvedAdb {
  const env = opts.env ?? process.env;
  const existsSync = opts.existsSync ?? fs.existsSync;
  const platform = opts.platform ?? process.platform;

  if (configAdb && !existsSync(configAdb)) {
    throw new Error(
      `Configured app.android.adb was not found at "${configAdb}". Verify the path or install Android SDK platform-tools.`,
    );
  }

  const envAdb = getEnvVar(env, 'HANDOVER_ADB', platform);
  if (!configAdb && envAdb && !existsSync(envAdb)) {
    throw new Error(
      `HANDOVER_ADB points to "${envAdb}", which does not exist. Verify the path or install Android SDK platform-tools.`,
    );
  }

  const resolved = resolveAdb(configAdb, opts);
  if (!resolved) {
    throw new Error(
      'adb was not found. Install Android SDK platform-tools, set ANDROID_HOME/ANDROID_SDK_ROOT, set HANDOVER_ADB, or configure app.android.adb in handover.yaml.',
    );
  }
  return resolved;
}

export function parseAdbDevices(output: string): AdbDeviceEntry[] {
  const lines = output.split(/\r?\n/);
  const devices: AdbDeviceEntry[] = [];
  let inList = false;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith('List of devices attached')) {
      inList = true;
      continue;
    }
    if (!inList && line.startsWith('*')) continue;
    const match = /^(\S+)\s+(\S+)(?:\s|$)/.exec(line);
    if (match) {
      devices.push({ serial: match[1], state: match[2] });
    }
  }

  return devices;
}

export async function probeAdb(
  configAdb?: string,
  opts: ResolveAdbOptions & { executor?: AdbExecutor } = {},
): Promise<AdbProbeResult | null> {
  const resolved = resolveAdb(configAdb, opts);
  if (!resolved) return null;

  const exec = opts.executor ?? defaultAdbExecutor;
  // `adb devices` starts the adb server: a diagnostic must not leave one running that was not there.
  const wasRunning = opts.executor ? true : await isAdbServerRunning(opts.env);
  try {
    const res = await exec(resolved.path, ['devices'], { timeoutMs: 5000 });
    const online = parseAdbDevices(res.stdout.toString('utf8'))
      .filter((d) => d.state === 'device')
      .map((d) => d.serial);
    if (!wasRunning) await stopAdbServer(resolved.path);
    return { ...resolved, devices: online };
  } catch {
    if (!wasRunning) await stopAdbServer(resolved.path);
    return { ...resolved, devices: [] };
  }
}

export function escapeAndroidInputText(text: string): string {
  // Control characters would end the remote shell command: refuse them instead of escaping.
  if (/[\u0000-\u001f\u007f]/.test(text)) {
    throw new Error('Android input text cannot contain line breaks, tabs or control characters.');
  }
  // Escape backslashes first, then shell metacharacters, then encode spaces as %s.
  return text
    .replace(/\\/g, '\\\\')
    .replace(/['"`$&|;()<>!?*[\]{}~#^]/g, '\\$&')
    .replace(/ /g, '%s');
}

function unescapeXmlEntities(value: string): string {
  return value.replace(/&(#x[0-9a-fA-F]+|#\d+|quot|apos|lt|gt|amp);/g, (full, entity: string) => {
    switch (entity) {
      case 'quot':
        return '"';
      case 'apos':
        return "'";
      case 'lt':
        return '<';
      case 'gt':
        return '>';
      case 'amp':
        return '&';
      default: {
        if (entity.startsWith('#x')) {
          const code = Number.parseInt(entity.slice(2), 16);
          return Number.isFinite(code) ? String.fromCodePoint(code) : full;
        }
        if (entity.startsWith('#')) {
          const code = Number.parseInt(entity.slice(1), 10);
          return Number.isFinite(code) ? String.fromCodePoint(code) : full;
        }
        return full;
      }
    }
  });
}

export function parseBounds(raw: string): UiBounds | null {
  const match = BOUNDS_RE.exec(raw.trim());
  if (!match) return null;
  const x1 = Number.parseInt(match[1], 10);
  const y1 = Number.parseInt(match[2], 10);
  const x2 = Number.parseInt(match[3], 10);
  const y2 = Number.parseInt(match[4], 10);
  if ([x1, y1, x2, y2].some((n) => !Number.isFinite(n))) return null;
  return { x1, y1, x2, y2 };
}

export function tapBounds(node: UiNode): UiBounds {
  return node.clickableAncestorBounds ?? node.bounds;
}

export function tapCenter(bounds: UiBounds): AndroidPoint {
  return {
    x: Math.round((bounds.x1 + bounds.x2) / 2),
    y: Math.round((bounds.y1 + bounds.y2) / 2),
  };
}

export class UiDumpError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UiDumpError';
  }
}

export function parseUiDumpXml(xml: string): UiNode[] {
  if (/ERROR:\s*null root node/i.test(xml)) {
    throw new UiDumpError(
      'uiautomator returned "ERROR: null root node" (the screen is off, locked or not ready).',
    );
  }
  const hierarchyStart = xml.indexOf('<hierarchy');
  const content = hierarchyStart >= 0 ? xml.slice(hierarchyStart) : xml;
  const nodes: UiNode[] = [];
  const tagRe = /<(\/?)node\b([^>]*?)(\/?)>/g;
  const attrRe = /([a-zA-Z0-9_:-]+)="([^"]*)"/g;
  // Bounds of the nearest clickable ancestor for every open <node> (undefined = none).
  const stack: Array<UiBounds | undefined> = [];

  let tagMatch: RegExpExecArray | null;
  while ((tagMatch = tagRe.exec(content)) !== null) {
    const isClose = tagMatch[1] === '/';
    const selfClosing = tagMatch[3] === '/';
    if (isClose) {
      stack.pop();
      continue;
    }
    const attrs: Record<string, string> = {};
    let attrMatch: RegExpExecArray | null;
    attrRe.lastIndex = 0;
    while ((attrMatch = attrRe.exec(tagMatch[2])) !== null) {
      attrs[attrMatch[1]] = unescapeXmlEntities(attrMatch[2]);
    }

    const bounds = attrs.bounds ? parseBounds(attrs.bounds) : null;
    const clickable = attrs.clickable === 'true';
    const inherited = [...stack].reverse().find((b) => b !== undefined);
    if (bounds) {
      const node: UiNode = {
        text: attrs.text ?? '',
        contentDesc: attrs['content-desc'] ?? '',
        resourceId: attrs['resource-id'] ?? '',
        className: attrs.class ?? '',
        clickable,
        bounds,
      };
      if (attrs.focused === 'true') node.focused = true;
      if (!clickable && inherited) node.clickableAncestorBounds = inherited;
      nodes.push(node);
    }
    if (!selfClosing) stack.push(clickable && bounds ? bounds : undefined);
  }

  return nodes;
}

function matchByPriority(nodes: UiNode[], query: string): UiNode[] {
  const exact: UiNode[] = [];
  const prefix: UiNode[] = [];
  const contains: UiNode[] = [];
  const lowerQuery = query.toLowerCase();

  for (const node of nodes) {
    const candidates = [node.text, node.contentDesc].filter((v) => v.length > 0);
    if (candidates.length === 0) continue;

    if (candidates.some((v) => v === query)) {
      exact.push(node);
    } else if (candidates.some((v) => v.startsWith(query))) {
      prefix.push(node);
    } else if (candidates.some((v) => v.toLowerCase().includes(lowerQuery))) {
      contains.push(node);
    }
  }

  if (exact.length > 0) return exact;
  if (prefix.length > 0) return prefix;
  return contains;
}

function matchByResourceId(nodes: UiNode[], id: string): UiNode[] {
  const exact = nodes.filter((n) => n.resourceId === id);
  if (exact.length > 0) return exact;
  // Short form: "id:fab" or "id:btn_save" matches "<package>:id/fab".
  return nodes.filter((n) => n.resourceId.endsWith(`:id/${id}`) || n.resourceId.endsWith(`/${id}`));
}

export function findMatchingNodes(nodes: UiNode[], target: string | RegExp): UiNode[] {
  if (target instanceof RegExp) {
    const flags = target.flags.replace(/g/g, '');
    const re = new RegExp(target.source, flags);
    return nodes.filter((node) => re.test(node.text) || re.test(node.contentDesc));
  }

  if (target.startsWith('id:') && target.length > 3) {
    const byId = matchByResourceId(nodes, target.slice(3));
    if (byId.length > 0) return byId;
  }

  const direct = matchByPriority(nodes, target);
  if (direct.length > 0) return direct;

  const indexed = INDEXED_TEXT_RE.exec(target);
  if (indexed) {
    const baseQuery = indexed[1];
    const oneBasedIndex = Number.parseInt(indexed[2], 10);
    const baseMatches = matchByPriority(nodes, baseQuery);
    const picked = baseMatches[oneBasedIndex - 1];
    return picked ? [picked] : [];
  }

  return [];
}

export function findUiNode(
  nodes: UiNode[],
  target: string | RegExp,
  index?: number,
): UiNode | undefined {
  const matches = findMatchingNodes(nodes, target);
  if (index === undefined) {
    // Several candidates: prefer a clickable one (labels often repeat in non-clickable containers).
    return matches.find((n) => n.clickable) ?? matches[0];
  }
  return index >= 0 ? matches[index] : undefined;
}

function parseHexColor(color: string): { r: number; g: number; b: number } {
  const trimmed = color.trim();
  const six = /^#?([0-9a-fA-F]{6})$/.exec(trimmed);
  if (six) {
    const hex = six[1];
    return {
      r: Number.parseInt(hex.slice(0, 2), 16),
      g: Number.parseInt(hex.slice(2, 4), 16),
      b: Number.parseInt(hex.slice(4, 6), 16),
    };
  }
  const three = /^#?([0-9a-fA-F]{3})$/.exec(trimmed);
  if (three) {
    const hex = three[1];
    return {
      r: Number.parseInt(hex[0] + hex[0], 16),
      g: Number.parseInt(hex[1] + hex[1], 16),
      b: Number.parseInt(hex[2] + hex[2], 16),
    };
  }
  return parseHexColor(DEFAULT_ANDROID_MASK_COLOR);
}

function clampRect(
  rect: AndroidCropRect,
  imgWidth: number,
  imgHeight: number,
): AndroidCropRect | null {
  const x1 = Math.max(0, Math.floor(rect.x));
  const y1 = Math.max(0, Math.floor(rect.y));
  const x2 = Math.min(imgWidth, Math.ceil(rect.x + rect.width));
  const y2 = Math.min(imgHeight, Math.ceil(rect.y + rect.height));
  if (x2 <= x1 || y2 <= y1) return null;
  return { x: x1, y: y1, width: x2 - x1, height: y2 - y1 };
}

function boundsToRect(bounds: UiBounds, padding = 0): AndroidCropRect {
  return {
    x: bounds.x1 - padding,
    y: bounds.y1 - padding,
    width: bounds.x2 - bounds.x1 + padding * 2,
    height: bounds.y2 - bounds.y1 + padding * 2,
  };
}

function fillRect(
  png: PNG,
  rect: AndroidCropRect,
  rgb: { r: number; g: number; b: number },
): void {
  const clamped = clampRect(rect, png.width, png.height);
  if (!clamped) return;
  for (let y = clamped.y; y < clamped.y + clamped.height; y++) {
    for (let x = clamped.x; x < clamped.x + clamped.width; x++) {
      const idx = (png.width * y + x) << 2;
      png.data[idx] = rgb.r;
      png.data[idx + 1] = rgb.g;
      png.data[idx + 2] = rgb.b;
      png.data[idx + 3] = 255;
    }
  }
}

export interface ProcessScreenshotOptions {
  crop?: AndroidShotCrop;
  mask?: AndroidMaskEntry[];
  maskColor?: string;
  nodes?: UiNode[];
}

export function isValidPng(buffer: Buffer): boolean {
  return buffer.length >= 8 && buffer.subarray(0, 8).equals(PNG_SIGNATURE);
}

export function processAndroidScreenshot(
  pngBuffer: Buffer,
  options: ProcessScreenshotOptions,
): Buffer {
  if (!isValidPng(pngBuffer)) {
    throw new Error('adb screencap did not return a valid PNG image.');
  }

  const hasMask = Boolean(options.mask && options.mask.length > 0);
  const hasCrop = options.crop !== undefined;
  if (!hasMask && !hasCrop) {
    return pngBuffer;
  }

  const png = PNG.sync.read(pngBuffer);
  const nodes = options.nodes ?? [];

  if (hasMask && options.mask) {
    const rgb = parseHexColor(options.maskColor ?? DEFAULT_ANDROID_MASK_COLOR);
    for (const entry of options.mask) {
      if (typeof entry === 'string') {
        const parsedBounds = parseBounds(entry);
        if (parsedBounds) {
          fillRect(png, boundsToRect(parsedBounds), rgb);
          continue;
        }
        const matched = findMatchingNodes(nodes, entry);
        if (matched.length === 0) {
          throw new Error(`Mask target "${entry}" was not found in the current Android UI dump.`);
        }
        for (const node of matched) {
          fillRect(png, boundsToRect(node.bounds), rgb);
        }
      } else {
        fillRect(png, entry, rgb);
      }
    }
  }

  if (hasCrop && options.crop) {
    let rawRect: AndroidCropRect;
    if ('text' in options.crop) {
      const node = findUiNode(nodes, options.crop.text);
      if (!node) {
        throw new Error(
          `Crop target "${options.crop.text}" was not found in the current Android UI dump.`,
        );
      }
      const base = options.crop.container ? tapBounds(node) : node.bounds;
      rawRect = boundsToRect(base, options.crop.padding ?? 0);
    } else {
      rawRect = options.crop;
    }

    const clamped = clampRect(rawRect, png.width, png.height);
    if (!clamped) {
      throw new Error('Crop rectangle lies outside the captured Android screenshot.');
    }

    const out = new PNG({ width: clamped.width, height: clamped.height });
    PNG.bitblt(png, out, clamped.x, clamped.y, clamped.width, clamped.height, 0, 0);
    return PNG.sync.write(out);
  }

  return PNG.sync.write(png);
}

/** Box of `mark` in percent of the image that `crop` leaves. */
export function androidMark(
  pngBuffer: Buffer,
  mark: AndroidMaskEntry,
  crop: AndroidShotCrop | undefined,
  nodes: UiNode[],
): { x: number; y: number; width: number; height: number } {
  const png = PNG.sync.read(pngBuffer);
  let target: AndroidCropRect;
  if (typeof mark !== 'string') target = mark;
  else {
    const bounds = parseBounds(mark) ?? findUiNode(nodes, mark)?.bounds;
    if (!bounds) throw new Error(`Mark target "${mark}" was not found in the current Android UI dump.`);
    target = boundsToRect(bounds);
  }
  let area: AndroidCropRect = { x: 0, y: 0, width: png.width, height: png.height };
  if (crop) {
    let raw: AndroidCropRect;
    if ('text' in crop) {
      const node = findUiNode(nodes, crop.text);
      if (!node) throw new Error(`Crop target "${crop.text}" was not found in the current Android UI dump.`);
      raw = boundsToRect(crop.container ? tapBounds(node) : node.bounds, crop.padding ?? 0);
    } else raw = crop;
    area = clampRect(raw, png.width, png.height) ?? area;
  }
  const inside = clampRect(target, area.x + area.width, area.y + area.height);
  const x1 = inside ? Math.max(inside.x, area.x) : 0;
  const y1 = inside ? Math.max(inside.y, area.y) : 0;
  const w = inside ? inside.x + inside.width - x1 : 0;
  const h = inside ? inside.y + inside.height - y1 : 0;
  if (w < 1 || h < 1) throw new Error('The marked place is outside the captured area.');
  return {
    x: ((x1 - area.x) / area.width) * 100,
    y: ((y1 - area.y) / area.height) * 100,
    width: (w / area.width) * 100,
    height: (h / area.height) * 100,
  };
}

export interface AndroidSession {
  device: AndroidDevice;
  /** Checks the device and wakes/unlocks the screen, without touching demo mode or ports. */
  prepare(): Promise<void>;
  setup(): Promise<void>;
  teardown(): Promise<void>;
  screenshot(): Promise<Buffer>;
  withSensitiveValues(values: string[]): AndroidDevice;
}

export interface CreateAndroidSessionOptions {
  adbPath: string;
  config: RecaptureAndroidConfig;
  executor?: AdbExecutor;
  defaultTimeoutMs?: number;
  sleep?: (ms: number) => Promise<void>;
  pollIntervalMs?: number;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseWmSize(output: string): { width: number; height: number } | null {
  const override = /Override size:\s*(\d+)x(\d+)/i.exec(output);
  if (override) {
    return {
      width: Number.parseInt(override[1], 10),
      height: Number.parseInt(override[2], 10),
    };
  }
  const physical = /Physical size:\s*(\d+)x(\d+)/i.exec(output);
  if (physical) {
    return {
      width: Number.parseInt(physical[1], 10),
      height: Number.parseInt(physical[2], 10),
    };
  }
  return null;
}

export function createAndroidSession(opts: CreateAndroidSessionOptions): AndroidSession {
  const { adbPath, config } = opts;
  const exec = opts.executor ?? defaultAdbExecutor;
  const defaultTimeout = opts.defaultTimeoutMs ?? DEFAULT_ANDROID_TIMEOUT_MS;
  const sleep = opts.sleep ?? defaultSleep;
  const pollInterval = opts.pollIntervalMs ?? DUMP_POLL_INTERVAL_MS;

  const addedReverses: number[] = [];
  let demoModeEntered = false;
  let screenSize: { width: number; height: number } | null = null;

  const run = async (args: string[], execOpts?: AdbExecOptions): Promise<AdbExecResult> => {
    const fullArgs = config.serial ? ['-s', config.serial, ...args] : args;
    return exec(adbPath, fullArgs, execOpts);
  };

  const ensureDeviceReady = async (): Promise<void> => {
    const res = await exec(adbPath, ['devices'], { timeoutMs: 5000 });
    const entries = parseAdbDevices(res.stdout.toString('utf8'));
    const online = entries.filter((e) => e.state === 'device');

    if (config.serial) {
      const target = entries.find((e) => e.serial === config.serial);
      if (!target) {
        throw new Error(
          `Android device "${config.serial}" is not connected. Start the emulator or connect the device and verify with "adb devices".`,
        );
      }
      if (target.state !== 'device') {
        throw new Error(
          `Android device "${config.serial}" is in state "${target.state}". Unlock the device or authorize USB debugging.`,
        );
      }
    } else if (online.length === 0) {
      const states = entries.map((e) => `${e.serial} (${e.state})`).join(', ');
      const detail = states ? ` Found: ${states}.` : '';
      throw new Error(
        `No ready Android device or emulator found.${detail} Start an emulator or connect a device with USB debugging enabled.`,
      );
    } else if (online.length > 1) {
      throw new Error(
        `Multiple Android devices connected (${online.map((d) => d.serial).join(', ')}). Set app.android.serial in handover.yaml.`,
      );
    }

    await run(['wait-for-device']);
  };

  const wakeScreen = async (): Promise<void> => {
    let lastState = '';
    for (let attempt = 0; attempt < WAKE_ATTEMPTS; attempt++) {
      await run(['shell', 'input', 'keyevent', '224']);
      try {
        await run(['shell', 'wm', 'dismiss-keyguard']);
      } catch {
        // Not available on every Android version; the WAKEUP key is the main step.
      }
      let state = '';
      try {
        const res = await run(['shell', 'dumpsys', 'power']);
        state = /mWakefulness=(\w+)/.exec(res.stdout.toString('utf8'))?.[1] ?? '';
      } catch {
        // Cannot verify: assume the wake key worked.
        return;
      }
      if (!state || state === 'Awake') return;
      lastState = state;
      await sleep(WAKE_RETRY_DELAY_MS);
    }
    throw new Error(
      `The Android screen did not wake up (mWakefulness=${lastState}). Unlock the device or emulator manually and retry.`,
    );
  };

  const prepare = async (): Promise<void> => {
    await ensureDeviceReady();
    await wakeScreen();
  };

  const setup = async (): Promise<void> => {
    await prepare();

    if (config.timezone) {
      try {
        await run(['shell', 'setprop', 'persist.sys.timezone', config.timezone]);
      } catch {
        // Requires root on emulators; ignore failure on non-rooted devices.
      }
    }

    if (config.reverse && config.reverse.length > 0) {
      for (const port of config.reverse) {
        await run(['reverse', `tcp:${port}`, `tcp:${port}`]);
        addedReverses.push(port);
      }
    }

    if (config.demoMode !== false) {
      try {
        await run(['shell', 'settings', 'put', 'global', 'sysui_demo_allowed', '1']);
        await run(['shell', 'am', 'broadcast', '-a', 'com.android.systemui.demo', '-e', 'command', 'enter']);
        demoModeEntered = true;
        await run([
          'shell',
          'am',
          'broadcast',
          '-a',
          'com.android.systemui.demo',
          '-e',
          'command',
          'clock',
          '-e',
          'hhmm',
          '0900',
        ]);
        await run([
          'shell',
          'am',
          'broadcast',
          '-a',
          'com.android.systemui.demo',
          '-e',
          'command',
          'notifications',
          '-e',
          'visible',
          'false',
        ]);
        await run([
          'shell',
          'am',
          'broadcast',
          '-a',
          'com.android.systemui.demo',
          '-e',
          'command',
          'battery',
          '-e',
          'level',
          '100',
          '-e',
          'plugged',
          'false',
        ]);
        await run([
          'shell',
          'am',
          'broadcast',
          '-a',
          'com.android.systemui.demo',
          '-e',
          'command',
          'network',
          '-e',
          'wifi',
          'show',
          '-e',
          'level',
          '4',
          '-e',
          'mobile',
          'show',
          '-e',
          'datatype',
          'none',
          '-e',
          'level',
          '4',
        ]);
      } catch {
        // Demo mode may be restricted on some vendor ROMs.
      }
    }
  };

  const teardown = async (): Promise<void> => {
    if (demoModeEntered) {
      demoModeEntered = false;
      try {
        await run(['shell', 'am', 'broadcast', '-a', 'com.android.systemui.demo', '-e', 'command', 'exit']);
      } catch {
        // Best-effort cleanup.
      }
    }

    while (addedReverses.length > 0) {
      const port = addedReverses.pop()!;
      try {
        await run(['reverse', '--remove', `tcp:${port}`]);
      } catch {
        // Best-effort cleanup.
      }
    }
  };

  const getScreenSize = async (): Promise<{ width: number; height: number }> => {
    if (screenSize) return screenSize;
    try {
      const res = await run(['shell', 'wm', 'size']);
      screenSize = parseWmSize(res.stdout.toString('utf8')) ?? FALLBACK_SCREEN_SIZE;
    } catch {
      screenSize = FALLBACK_SCREEN_SIZE;
    }
    return screenSize;
  };

  const dump = async (): Promise<UiNode[]> => {
    let reason = 'empty UI dump';
    for (let attempt = 0; attempt < DUMP_ATTEMPTS; attempt++) {
      const res = await run(['exec-out', 'uiautomator', 'dump', '/dev/tty']);
      try {
        const nodes = parseUiDumpXml(res.stdout.toString('utf8'));
        if (nodes.length > 0) return nodes;
        reason = 'empty UI dump';
      } catch (err) {
        if (!(err instanceof UiDumpError)) throw err;
        reason = err.message;
      }
      await sleep(Math.max(pollInterval, DUMP_RETRY_DELAY_MS));
    }
    throw new Error(
      `Could not read the Android screen after ${DUMP_ATTEMPTS} attempts: ${reason} Check that the screen is on and unlocked and that the app is in the foreground.`,
    );
  };

  const waitFor = async (target: string | RegExp, options?: AndroidTapOptions): Promise<UiNode> => {
    const timeout = options?.timeout ?? defaultTimeout;
    const deadline = Date.now() + timeout;
    const label = target instanceof RegExp ? target.toString() : `"${target}"`;

    while (true) {
      const nodes = await dump();
      const found = findUiNode(nodes, target, options?.index);
      if (found) return found;
      if (Date.now() >= deadline) {
        throw new Error(`Timed out after ${timeout}ms waiting for Android element ${label}.`);
      }
      await sleep(Math.min(pollInterval, Math.max(0, deadline - Date.now())));
    }
  };

  const tapXY = async (x: number, y: number): Promise<void> => {
    await run(['shell', 'input', 'tap', String(Math.round(x)), String(Math.round(y))]);
  };

  const tap = async (target: string | RegExp, options?: AndroidTapOptions): Promise<UiNode> => {
    const node = await waitFor(target, options);
    const center = tapCenter(tapBounds(node));
    await tapXY(center.x, center.y);
    return node;
  };

  const key = async (code: number | string): Promise<void> => {
    await run(['shell', 'input', 'keyevent', String(code)]);
  };

  const back = async (): Promise<void> => {
    await key(4);
  };

  const isKeyboardShown = async (): Promise<boolean> => {
    const res = await run(['shell', 'dumpsys', 'input_method']);
    return /mInputShown=true/.test(res.stdout.toString('utf8'));
  };

  const hideKeyboard = async (): Promise<void> => {
    if (!(await isKeyboardShown())) return;
    await key(111);
    if (!(await isKeyboardShown())) return;
    await back();
  };

  const clearText = async (): Promise<void> => {
    let count = CLEAR_FALLBACK_DELETES;
    try {
      const nodes = await dump();
      const field =
        nodes.find((n) => n.focused && /EditText|AutoComplete|TextInput/i.test(n.className)) ??
        nodes.find((n) => n.focused);
      if (field) count = field.text.length + CLEAR_EXTRA_DELETES;
    } catch {
      // Fall back to a fixed bounded number of deletions.
    }
    count = Math.min(Math.max(count, 1), CLEAR_MAX_DELETES);
    await key(123); // MOVE_END
    await run(['shell', 'input', 'keyevent', ...Array.from({ length: count }, () => '67')]);
  };

  const type = async (text: string, options?: AndroidTypeOptions): Promise<void> => {
    const sensitive = options?.sensitive === true;
    const nonAscii = [...new Set(text.match(/[^\u0000-\u007f]/gu) ?? [])];
    if (nonAscii.length > 0) {
      throw new Error(
        sensitive
          ? 'Android "input text" only supports ASCII characters, and the sensitive text contains others (not listed).'
          : `Android "input text" only supports ASCII characters; cannot type: ${nonAscii.map((c) => `"${c}"`).join(', ')}. Use an ASCII value in the recipe or enter it another way.`,
      );
    }
    const escaped = escapeAndroidInputText(text);
    if (options?.clear) await clearText();
    try {
      await run(['shell', 'input', 'text', escaped], sensitive ? { redact: true } : undefined);
    } catch (err) {
      if (sensitive) {
        throw new Error('Failed to type sensitive text into Android device (input redacted).');
      }
      throw err;
    }
  };

  const scroll = async (direction: 'down' | 'up'): Promise<void> => {
    const { width, height } = await getScreenSize();
    const x = Math.round(width / 2);
    const lowY = Math.round(height * 0.75);
    const highY = Math.round(height * 0.25);
    const startY = direction === 'down' ? lowY : highY;
    const endY = direction === 'down' ? highY : lowY;
    await run([
      'shell',
      'input',
      'swipe',
      String(x),
      String(startY),
      String(x),
      String(endY),
      String(DEFAULT_SWIPE_DURATION_MS),
    ]);
  };

  const draw = async (points: AndroidPoint[]): Promise<void> => {
    if (points.length === 0) return;
    if (points.length === 1) {
      await tapXY(points[0].x, points[0].y);
      return;
    }
    const first = points[0];
    await run([
      'shell',
      'input',
      'motionevent',
      'DOWN',
      String(Math.round(first.x)),
      String(Math.round(first.y)),
    ]);
    for (let i = 1; i < points.length - 1; i++) {
      const p = points[i];
      await run([
        'shell',
        'input',
        'motionevent',
        'MOVE',
        String(Math.round(p.x)),
        String(Math.round(p.y)),
      ]);
    }
    const last = points[points.length - 1];
    await run([
      'shell',
      'input',
      'motionevent',
      'UP',
      String(Math.round(last.x)),
      String(Math.round(last.y)),
    ]);
  };

  const launch = async (options?: AndroidLaunchOptions): Promise<void> => {
    if (options?.fresh) {
      // Stops the process but keeps data and permissions (never "pm clear").
      await run(['shell', 'am', 'force-stop', config.package]);
    }
    if (config.launchUrl) {
      await run(['shell', 'am', 'start', '-a', 'android.intent.action.VIEW', '-d', config.launchUrl]);
    } else if (config.activity) {
      const component = config.activity.includes('/')
        ? config.activity
        : `${config.package}/${config.activity}`;
      await run(['shell', 'am', 'start', '-n', component]);
    } else {
      await run(['shell', 'monkey', '-p', config.package, '1']);
    }
  };

  const resetApp = async (): Promise<void> => {
    await launch({ fresh: true });
  };

  const screenshot = async (): Promise<Buffer> => {
    const res = await run(['exec-out', 'screencap', '-p']);
    if (!isValidPng(res.stdout)) {
      throw new Error('adb screencap did not return a valid PNG image.');
    }
    return res.stdout;
  };

  const device: AndroidDevice = {
    tap,
    tapXY,
    type,
    back,
    scroll,
    waitFor,
    key,
    draw,
    launch,
    resetApp,
    hideKeyboard,
    clearText,
    dump,
  };

  const withSensitiveValues = (values: string[]): AndroidDevice => {
    const secretSet = new Set(values.filter((v) => v.length > 0));
    return {
      ...device,
      type: (text: string, options?: AndroidTypeOptions) =>
        type(text, { ...options, sensitive: options?.sensitive || secretSet.has(text) }),
    };
  };

  return { device, prepare, setup, teardown, screenshot, withSensitiveValues };
}

export function sanitizeSecrets(message: string, secrets: string[]): string {
  let out = message;
  for (const s of secrets) {
    if (s && s.length > 0) {
      out = out.split(s).join('[REDACTED]');
    }
  }
  return out;
}

export function formatUiNodes(nodes: UiNode[]): string[] {
  const q = (v: string) => JSON.stringify(v);
  return nodes
    .filter((n) => n.text || n.contentDesc || n.resourceId)
    .map((n) => {
      const b = n.bounds;
      const parts = [
        n.text ? `text=${q(n.text)}` : '',
        n.contentDesc ? `content-desc=${q(n.contentDesc)}` : '',
        n.resourceId ? `resource-id=${q(n.resourceId)}` : '',
        `clickable=${n.clickable}`,
        `bounds=[${b.x1},${b.y1}][${b.x2},${b.y2}]`,
      ];
      return parts.filter(Boolean).join(' ');
    });
}

/** True if an adb server is already listening (started by Android Studio, an emulator or the user). */
export function isAdbServerRunning(env: NodeJS.ProcessEnv = process.env): Promise<boolean> {
  const port = Number.parseInt(env.ANDROID_ADB_SERVER_PORT ?? '', 10) || 5037;
  return new Promise((resolve) => {
    const socket = net.connect({ host: '127.0.0.1', port });
    const done = (running: boolean) => {
      socket.destroy();
      resolve(running);
    };
    socket.setTimeout(1000, () => done(false));
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
  });
}

/** Stops the adb server this run started (never one that was already running before it). */
export function stopAdbServer(adbPath: string): Promise<void> {
  return new Promise((resolve) => {
    execFile(adbPath, ['kill-server'], { timeout: 10_000, windowsHide: true }, () => resolve());
  });
}

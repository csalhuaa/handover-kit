import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';
import type {
  AdbExecOptions,
  AdbExecResult,
  AdbExecutor,
  AndroidCropRect,
  AndroidDevice,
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
export const DEFAULT_ANDROID_TIMEOUT_MS = 10_000;
export const DEFAULT_ANDROID_MASK_COLOR = '#9ca3af';
const DUMP_POLL_INTERVAL_MS = 250;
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
  try {
    const res = await exec(resolved.path, ['devices'], { timeoutMs: 5000 });
    const online = parseAdbDevices(res.stdout.toString('utf8'))
      .filter((d) => d.state === 'device')
      .map((d) => d.serial);
    return { ...resolved, devices: online };
  } catch {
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

export function tapCenter(bounds: UiBounds): AndroidPoint {
  return {
    x: Math.round((bounds.x1 + bounds.x2) / 2),
    y: Math.round((bounds.y1 + bounds.y2) / 2),
  };
}

export function parseUiDumpXml(xml: string): UiNode[] {
  const hierarchyStart = xml.indexOf('<hierarchy');
  const content = hierarchyStart >= 0 ? xml.slice(hierarchyStart) : xml;
  const nodes: UiNode[] = [];
  const nodeTagRe = /<node\b([^>]*?)\/?>/g;
  const attrRe = /([a-zA-Z0-9_:-]+)="([^"]*)"/g;

  let tagMatch: RegExpExecArray | null;
  while ((tagMatch = nodeTagRe.exec(content)) !== null) {
    const attrStr = tagMatch[1];
    const attrs: Record<string, string> = {};
    let attrMatch: RegExpExecArray | null;
    attrRe.lastIndex = 0;
    while ((attrMatch = attrRe.exec(attrStr)) !== null) {
      attrs[attrMatch[1]] = unescapeXmlEntities(attrMatch[2]);
    }

    const bounds = attrs.bounds ? parseBounds(attrs.bounds) : null;
    if (!bounds) continue;

    nodes.push({
      text: attrs.text ?? '',
      contentDesc: attrs['content-desc'] ?? '',
      resourceId: attrs['resource-id'] ?? '',
      className: attrs.class ?? '',
      clickable: attrs.clickable === 'true',
      bounds,
    });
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

export function findMatchingNodes(nodes: UiNode[], target: string | RegExp): UiNode[] {
  if (target instanceof RegExp) {
    const flags = target.flags.replace(/g/g, '');
    const re = new RegExp(target.source, flags);
    return nodes.filter((node) => re.test(node.text) || re.test(node.contentDesc));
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
  const idx = index ?? 0;
  return idx >= 0 ? matches[idx] : undefined;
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
      rawRect = boundsToRect(node.bounds, options.crop.padding ?? 0);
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

export interface AndroidSession {
  device: AndroidDevice;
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

  const setup = async (): Promise<void> => {
    await ensureDeviceReady();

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
    const res = await run(['exec-out', 'uiautomator', 'dump', '/dev/tty']);
    return parseUiDumpXml(res.stdout.toString('utf8'));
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
    const center = tapCenter(node.bounds);
    await tapXY(center.x, center.y);
    return node;
  };

  const type = async (text: string, options?: AndroidTypeOptions): Promise<void> => {
    const escaped = escapeAndroidInputText(text);
    const sensitive = options?.sensitive === true;
    try {
      await run(['shell', 'input', 'text', escaped], sensitive ? { redact: true } : undefined);
    } catch (err) {
      if (sensitive) {
        throw new Error('Failed to type sensitive text into Android device (input redacted).');
      }
      throw err;
    }
  };

  const key = async (code: number | string): Promise<void> => {
    await run(['shell', 'input', 'keyevent', String(code)]);
  };

  const back = async (): Promise<void> => {
    await key(4);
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

  const launch = async (): Promise<void> => {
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

  return { device, setup, teardown, screenshot, withSensitiveValues };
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

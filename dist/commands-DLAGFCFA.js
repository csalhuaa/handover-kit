import {
  ACCEPTANCE_FILENAME,
  API_NOTES_REL_PATH,
  API_REL_PATH,
  AcceptanceError,
  CONTEXT_REL_PATH,
  CUSTOM_DOCUMENT_TYPE,
  ConfigError,
  DATA_DIRNAME,
  DEFAULT_ATTENTION_LICENSES,
  DEFAULT_MANIFEST_YAML,
  DEPENDENCIES_FILENAME,
  DEPENDENCIES_NOTES_FILENAME,
  DEPENDENCIES_NOTES_REL_PATH,
  DEPENDENCIES_REL_PATH,
  DESTINATIONS,
  DIAGRAM_DIRNAME,
  DIAGRAM_SCALE,
  DOCUMENT_CATALOG,
  DOCUMENT_TYPES,
  DependenciesError,
  FACTS_BLOCK_NAMES,
  FACTS_REL_PATH,
  FINDINGS_FILENAME,
  FINDING_STATUSES,
  FactsError,
  FileApiError,
  FindingsError,
  FlowError,
  LEGACY_CONFIG_FILENAME,
  MANIFEST_FILENAME,
  MANUAL_VIEWS,
  MAX_STORED_FAILURES,
  NOTES_DIRNAME,
  OBSERVATION_SEVERITIES,
  OBSERVATION_STATUSES,
  PART_DOCUMENTS,
  PLAN_PARTS,
  RESULTS_DIRNAME,
  REVIEW_FILENAME,
  REVISE_PREFIX,
  ResultsError,
  ReviewConflictError,
  ReviewNotFoundError,
  ReviewValidationError,
  SCHEMA_NOTES_REL_PATH,
  SCHEMA_REL_PATH,
  TOOL_ENV_VARS,
  acceptanceFileSchema,
  acceptancePath,
  addDocumentToManifest,
  addReviewItem,
  apiNotesSchema,
  applyLicenseOverrides,
  assetOwnerDir,
  buildAcceptanceView,
  buildManifestYamlFromLegacy,
  buildTraceability,
  buildVariableContext,
  columnDescription,
  completenessSources,
  countFlowSteps,
  countUncertain,
  createFindingSchema,
  createManifestSchema,
  customDocumentProblems,
  dependenciesDataSchema,
  dependenciesNotesSchema,
  diagramKind,
  diagramMetaPath,
  diagramPngPath,
  diagramState,
  dismissDecisions,
  displayTableName,
  documentKind,
  ensureProcessGone,
  extractApi,
  extractDependencies,
  extractFacts,
  extractSchema,
  flowCaptures,
  flowFigures,
  flowInputs,
  flowStrings,
  formatResultDate,
  getDocumentOutputFilename,
  getFactsStrings,
  getStrings,
  groupUnresolvedLicenses,
  handoverConfigSchema,
  hasMultipleSchemas,
  hasPackageManifest,
  hashDiagramSource,
  hashDiagramText,
  homeDir,
  imagesUsedBySiblings,
  importTestResults,
  installHint,
  isAttentionLicense,
  isDeniedSecretPath,
  isDiagramSource,
  isDocumentType,
  isFlowSource,
  isInside,
  isManualView,
  isProcessAlive,
  isSkippedOptional,
  isUserManual,
  killProcessTree,
  listDocumentMarkdownFiles,
  listRepoFiles,
  loadAcceptance,
  loadAllResults,
  loadApiData,
  loadApiNotes,
  loadConfig,
  loadDependenciesData,
  loadDependenciesNotes,
  loadDocumentSource,
  loadFactsData,
  loadFindings,
  loadFlow,
  loadPackage,
  loadReviewFile,
  loadSchemaData,
  loadSchemaNotes,
  lookupPackagePurpose,
  matchesPackagePattern,
  mostlyUnlicensed,
  newReviewRequestSchema,
  normalizeEtag,
  normalizeImagePath,
  normalizeLicense,
  onProcessExit,
  operationKey,
  operationSummary,
  parseAcceptanceText,
  parseFileQuery,
  parseFlow,
  parseManual,
  partOfBlock,
  partStatus,
  patchReviewRequestSchema,
  planWords,
  prepareDocument,
  qualifiedTableName,
  readDecisions,
  readDiagramMeta,
  readGitInfo,
  readRepoFileSnippet,
  readText,
  redactCommand,
  refreshSbomExports,
  resolveDocumentEntry,
  resolveFigureImagePath,
  resolveFigureSourcePath,
  resolveSchemaTable,
  resolveToolOverride,
  resolveVariables,
  runCommand,
  runTestCommand,
  runTracked,
  sameCodeTree,
  schemaNeedsDocker,
  schemaNotesSchema,
  sectionBlocks,
  setConfiguredTools,
  setDocumentIncluded,
  setFilePixelRatio,
  setManualFields,
  sha256Buffer,
  sha256Text,
  spawnTrackedStream,
  storedTestResultSchema,
  summarizeDependencies,
  summarizeFindings,
  supportContact,
  tableDescription,
  temporaryEnvironment,
  trackProcess,
  uncertainLines,
  undecidedDeliveryData,
  updateReviewItem,
  valueLooksSecret,
  vendorOf,
  writeMark
} from "./chunk-BKKVX57P.js";
import {
  define_HANDOVER_BUILD_default
} from "./chunk-GN25QER5.js";

// src/commands.ts
import { spawn as spawn3 } from "child_process";
import fs43 from "fs";
import path40 from "path";
import { fileURLToPath as fileURLToPath6 } from "url";

// src/check.ts
import { execFile as execFile2 } from "child_process";
import { createHash as createHash2 } from "crypto";
import fs12 from "fs";
import path10 from "path";
import { promisify } from "util";
import YAML2, { isMap as isMap2, isNode, isSeq, LineCounter } from "yaml";

// src/delivery-gaps.ts
import fs9 from "fs";
import path7 from "path";

// src/markers.ts
var BRACKETED = /\[(por confirmar|to be confirmed|por verificar|to be verified)\b([^\]\n]*)\]/gi;
var LOOSE = /\[(?:pending|todo)\]|\btodo:|\btbd\b/gi;
var LOOSE_CAPS = /\bTODO\b/g;
var MIN_QUESTION = 12;
function inlineCodeRanges(line) {
  return [...line.matchAll(/(`+)(?!`).*?[^`]\1(?!`)/g)].map((m) => [m.index, m.index + m[0].length]);
}
function findMarkers(line) {
  const found = [];
  for (const m of line.matchAll(BRACKETED)) {
    const text = m[2].replace(/^\s*:?\s*/, "").replace(/\s+/g, " ").trim();
    const verify = /verif/i.test(m[1]);
    const clear = verify ? text.length > 3 : text.includes("?") && text.length >= MIN_QUESTION;
    found.push({ kind: clear ? verify ? "verify" : "question" : "unclear", raw: m[0], text, index: m.index });
  }
  const code = inlineCodeRanges(line);
  for (const re of [LOOSE, LOOSE_CAPS]) {
    for (const m of line.matchAll(re)) {
      const end = m.index + m[0].length;
      if (found.some((f) => m.index < f.index + f.raw.length && end > f.index)) continue;
      if (!m[0].startsWith("[") && code.some(([a, b]) => m.index >= a && end <= b)) continue;
      found.push({ kind: "unclear", raw: m[0], text: "", index: m.index });
    }
  }
  return found.sort((a, b) => a.index - b.index);
}
var sameQuestion = (a, b) => a.replace(/\s+/g, " ").trim().toLowerCase() === b.replace(/\s+/g, " ").trim().toLowerCase();

// src/manual/lint.ts
import fs8 from "fs";
import path6 from "path";

// src/recapture/run.ts
import fs3 from "fs/promises";
import os from "os";
import path3 from "path";
import { pathToFileURL } from "url";
import { z } from "zod";

// src/browser.ts
import fs from "fs";
import path from "path";
function findSystemChrome(env = process.env, platform = process.platform) {
  const candidates = [];
  if (platform === "win32") {
    const roots = [env.PROGRAMFILES, env["PROGRAMFILES(X86)"], env.LOCALAPPDATA].filter((r) => !!r);
    for (const root of roots) {
      candidates.push(path.join(root, "Google", "Chrome", "Application", "chrome.exe"));
      candidates.push(path.join(root, "Microsoft", "Edge", "Application", "msedge.exe"));
    }
  } else if (platform === "darwin") {
    candidates.push("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge");
  } else {
    candidates.push("/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser", "/usr/bin/microsoft-edge");
  }
  return candidates.find((c) => fs.existsSync(c)) ?? null;
}
async function chromiumExecutable() {
  try {
    const { chromium } = await import("playwright");
    const own = chromium.executablePath();
    if (own && fs.existsSync(own)) return own;
  } catch {
  }
  return findSystemChrome();
}
async function launchChromium(options = {}) {
  const { chromium } = await import("playwright");
  const own = chromium.executablePath();
  if (own && fs.existsSync(own)) return chromium.launch(options);
  const system = findSystemChrome();
  if (!system) return chromium.launch(options);
  return chromium.launch({ ...options, executablePath: system });
}

// src/recapture/android.ts
import { execFile } from "child_process";
import fs2 from "fs";
import net from "net";
import path2 from "path";
import { PNG } from "pngjs";
var PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
var DEFAULT_ANDROID_TIMEOUT_MS = 2e4;
var DEFAULT_ANDROID_MASK_COLOR = "#9ca3af";
var DUMP_POLL_INTERVAL_MS = 250;
var DUMP_ATTEMPTS = 4;
var DUMP_RETRY_DELAY_MS = 400;
var WAKE_ATTEMPTS = 5;
var WAKE_RETRY_DELAY_MS = 500;
var CLEAR_MAX_DELETES = 200;
var CLEAR_FALLBACK_DELETES = 40;
var CLEAR_EXTRA_DELETES = 2;
var DEFAULT_SWIPE_DURATION_MS = 300;
var FALLBACK_SCREEN_SIZE = { width: 1080, height: 1920 };
var MAX_ADB_BUFFER = 50 * 1024 * 1024;
var BOUNDS_RE = /^\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]$/;
var INDEXED_TEXT_RE = /^(.+)#([1-9]\d*)$/;
function defaultAdbExecutor(bin, args, options) {
  return new Promise((resolve, reject) => {
    execFile(
      bin,
      args,
      {
        encoding: "buffer",
        maxBuffer: MAX_ADB_BUFFER,
        timeout: options?.timeoutMs ?? 3e4,
        windowsHide: true
      },
      (err, stdout, stderr) => {
        const stderrText = Buffer.isBuffer(stderr) ? stderr.toString("utf8") : String(stderr ?? "");
        if (err) {
          if (options?.redact) {
            const detail2 = stderrText.trim() || "adb command failed";
            reject(new Error(`adb command failed (redacted): ${detail2}`));
            return;
          }
          const detail = stderrText.trim() || err.message;
          reject(new Error(`adb ${args.join(" ")} failed: ${detail}`));
          return;
        }
        const outBuf = Buffer.isBuffer(stdout) ? stdout : Buffer.from(stdout ?? "");
        resolve({ stdout: outBuf, stderr: stderrText });
      }
    );
  });
}
function getEnvVar(env, name, platform) {
  if (env[name]) return env[name];
  if (platform === "win32") {
    const lower = name.toLowerCase();
    for (const [k, v] of Object.entries(env)) {
      if (k.toLowerCase() === lower && v) return v;
    }
  }
  return void 0;
}
function adbExecutableName(platform) {
  return platform === "win32" ? "adb.exe" : "adb";
}
function resolveAdb(configAdb, opts = {}) {
  const env = opts.env ?? process.env;
  const existsSync = opts.existsSync ?? fs2.existsSync;
  const platform = opts.platform ?? process.platform;
  const exe = adbExecutableName(platform);
  if (configAdb) {
    return existsSync(configAdb) ? { path: configAdb, source: "config" } : null;
  }
  const envAdb = getEnvVar(env, "HANDOVER_ADB", platform);
  if (envAdb) {
    return existsSync(envAdb) ? { path: envAdb, source: "HANDOVER_ADB" } : null;
  }
  const androidHome = getEnvVar(env, "ANDROID_HOME", platform);
  if (androidHome) {
    const candidate = path2.join(androidHome, "platform-tools", exe);
    if (existsSync(candidate)) {
      return { path: candidate, source: "ANDROID_HOME" };
    }
  }
  const androidSdkRoot = getEnvVar(env, "ANDROID_SDK_ROOT", platform);
  if (androidSdkRoot) {
    const candidate = path2.join(androidSdkRoot, "platform-tools", exe);
    if (existsSync(candidate)) {
      return { path: candidate, source: "ANDROID_SDK_ROOT" };
    }
  }
  const pathVar = getEnvVar(env, "PATH", platform);
  if (pathVar) {
    const delimiter = platform === "win32" ? ";" : ":";
    for (const rawDir of pathVar.split(delimiter)) {
      const dir = rawDir.trim().replace(/^"(.*)"$/, "$1");
      if (!dir) continue;
      const candidate = path2.join(dir, exe);
      if (existsSync(candidate)) {
        return { path: candidate, source: "PATH" };
      }
    }
  }
  return null;
}
function getAdbOrThrow(configAdb, opts = {}) {
  const env = opts.env ?? process.env;
  const existsSync = opts.existsSync ?? fs2.existsSync;
  const platform = opts.platform ?? process.platform;
  if (configAdb && !existsSync(configAdb)) {
    throw new Error(
      `Configured app.android.adb was not found at "${configAdb}". Verify the path or install Android SDK platform-tools.`
    );
  }
  const envAdb = getEnvVar(env, "HANDOVER_ADB", platform);
  if (!configAdb && envAdb && !existsSync(envAdb)) {
    throw new Error(
      `HANDOVER_ADB points to "${envAdb}", which does not exist. Verify the path or install Android SDK platform-tools.`
    );
  }
  const resolved = resolveAdb(configAdb, opts);
  if (!resolved) {
    throw new Error(
      "adb was not found. Install Android SDK platform-tools, set ANDROID_HOME/ANDROID_SDK_ROOT, set HANDOVER_ADB, or configure app.android.adb in handover.yaml."
    );
  }
  return resolved;
}
function parseAdbDevices(output) {
  const lines = output.split(/\r?\n/);
  const devices = [];
  let inList = false;
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith("List of devices attached")) {
      inList = true;
      continue;
    }
    if (!inList && line.startsWith("*")) continue;
    const match = /^(\S+)\s+(\S+)(?:\s|$)/.exec(line);
    if (match) {
      devices.push({ serial: match[1], state: match[2] });
    }
  }
  return devices;
}
async function probeAdb(configAdb, opts = {}) {
  const resolved = resolveAdb(configAdb, opts);
  if (!resolved) return null;
  const exec = opts.executor ?? defaultAdbExecutor;
  const wasRunning = opts.executor ? true : await isAdbServerRunning(opts.env);
  try {
    const res = await exec(resolved.path, ["devices"], { timeoutMs: 5e3 });
    const online = parseAdbDevices(res.stdout.toString("utf8")).filter((d) => d.state === "device").map((d) => d.serial);
    if (!wasRunning) await stopAdbServer(resolved.path);
    return { ...resolved, devices: online };
  } catch {
    if (!wasRunning) await stopAdbServer(resolved.path);
    return { ...resolved, devices: [] };
  }
}
function escapeAndroidInputText(text) {
  if (/[\u0000-\u001f\u007f]/.test(text)) {
    throw new Error("Android input text cannot contain line breaks, tabs or control characters.");
  }
  return text.replace(/\\/g, "\\\\").replace(/['"`$&|;()<>!?*[\]{}~#^]/g, "\\$&").replace(/ /g, "%s");
}
function unescapeXmlEntities(value) {
  return value.replace(/&(#x[0-9a-fA-F]+|#\d+|quot|apos|lt|gt|amp);/g, (full, entity) => {
    switch (entity) {
      case "quot":
        return '"';
      case "apos":
        return "'";
      case "lt":
        return "<";
      case "gt":
        return ">";
      case "amp":
        return "&";
      default: {
        if (entity.startsWith("#x")) {
          const code = Number.parseInt(entity.slice(2), 16);
          return Number.isFinite(code) ? String.fromCodePoint(code) : full;
        }
        if (entity.startsWith("#")) {
          const code = Number.parseInt(entity.slice(1), 10);
          return Number.isFinite(code) ? String.fromCodePoint(code) : full;
        }
        return full;
      }
    }
  });
}
function parseBounds(raw) {
  const match = BOUNDS_RE.exec(raw.trim());
  if (!match) return null;
  const x1 = Number.parseInt(match[1], 10);
  const y1 = Number.parseInt(match[2], 10);
  const x2 = Number.parseInt(match[3], 10);
  const y2 = Number.parseInt(match[4], 10);
  if ([x1, y1, x2, y2].some((n) => !Number.isFinite(n))) return null;
  return { x1, y1, x2, y2 };
}
function tapBounds(node) {
  return node.clickableAncestorBounds ?? node.bounds;
}
function tapCenter(bounds) {
  return {
    x: Math.round((bounds.x1 + bounds.x2) / 2),
    y: Math.round((bounds.y1 + bounds.y2) / 2)
  };
}
var UiDumpError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "UiDumpError";
  }
};
function parseUiDumpXml(xml) {
  if (/ERROR:\s*null root node/i.test(xml)) {
    throw new UiDumpError(
      'uiautomator returned "ERROR: null root node" (the screen is off, locked or not ready).'
    );
  }
  const hierarchyStart = xml.indexOf("<hierarchy");
  const content = hierarchyStart >= 0 ? xml.slice(hierarchyStart) : xml;
  const nodes = [];
  const tagRe = /<(\/?)node\b([^>]*?)(\/?)>/g;
  const attrRe = /([a-zA-Z0-9_:-]+)="([^"]*)"/g;
  const stack = [];
  let tagMatch;
  while ((tagMatch = tagRe.exec(content)) !== null) {
    const isClose = tagMatch[1] === "/";
    const selfClosing = tagMatch[3] === "/";
    if (isClose) {
      stack.pop();
      continue;
    }
    const attrs = {};
    let attrMatch;
    attrRe.lastIndex = 0;
    while ((attrMatch = attrRe.exec(tagMatch[2])) !== null) {
      attrs[attrMatch[1]] = unescapeXmlEntities(attrMatch[2]);
    }
    const bounds = attrs.bounds ? parseBounds(attrs.bounds) : null;
    const clickable = attrs.clickable === "true";
    const inherited = [...stack].reverse().find((b) => b !== void 0);
    if (bounds) {
      const node = {
        text: attrs.text ?? "",
        contentDesc: attrs["content-desc"] ?? "",
        resourceId: attrs["resource-id"] ?? "",
        className: attrs.class ?? "",
        clickable,
        bounds
      };
      if (attrs.focused === "true") node.focused = true;
      if (!clickable && inherited) node.clickableAncestorBounds = inherited;
      nodes.push(node);
    }
    if (!selfClosing) stack.push(clickable && bounds ? bounds : void 0);
  }
  return nodes;
}
function matchByPriority(nodes, query) {
  const exact = [];
  const prefix = [];
  const contains = [];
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
function matchByResourceId(nodes, id) {
  const exact = nodes.filter((n) => n.resourceId === id);
  if (exact.length > 0) return exact;
  return nodes.filter((n) => n.resourceId.endsWith(`:id/${id}`) || n.resourceId.endsWith(`/${id}`));
}
function findMatchingNodes(nodes, target) {
  if (target instanceof RegExp) {
    const flags = target.flags.replace(/g/g, "");
    const re = new RegExp(target.source, flags);
    return nodes.filter((node) => re.test(node.text) || re.test(node.contentDesc));
  }
  if (target.startsWith("id:") && target.length > 3) {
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
function findUiNode(nodes, target, index) {
  const matches = findMatchingNodes(nodes, target);
  if (index === void 0) {
    return matches.find((n) => n.clickable) ?? matches[0];
  }
  return index >= 0 ? matches[index] : void 0;
}
function parseHexColor(color) {
  const trimmed = color.trim();
  const six = /^#?([0-9a-fA-F]{6})$/.exec(trimmed);
  if (six) {
    const hex = six[1];
    return {
      r: Number.parseInt(hex.slice(0, 2), 16),
      g: Number.parseInt(hex.slice(2, 4), 16),
      b: Number.parseInt(hex.slice(4, 6), 16)
    };
  }
  const three = /^#?([0-9a-fA-F]{3})$/.exec(trimmed);
  if (three) {
    const hex = three[1];
    return {
      r: Number.parseInt(hex[0] + hex[0], 16),
      g: Number.parseInt(hex[1] + hex[1], 16),
      b: Number.parseInt(hex[2] + hex[2], 16)
    };
  }
  return parseHexColor(DEFAULT_ANDROID_MASK_COLOR);
}
function clampRect(rect, imgWidth, imgHeight) {
  const x1 = Math.max(0, Math.floor(rect.x));
  const y1 = Math.max(0, Math.floor(rect.y));
  const x2 = Math.min(imgWidth, Math.ceil(rect.x + rect.width));
  const y2 = Math.min(imgHeight, Math.ceil(rect.y + rect.height));
  if (x2 <= x1 || y2 <= y1) return null;
  return { x: x1, y: y1, width: x2 - x1, height: y2 - y1 };
}
function boundsToRect(bounds, padding = 0) {
  return {
    x: bounds.x1 - padding,
    y: bounds.y1 - padding,
    width: bounds.x2 - bounds.x1 + padding * 2,
    height: bounds.y2 - bounds.y1 + padding * 2
  };
}
function fillRect(png, rect, rgb) {
  const clamped = clampRect(rect, png.width, png.height);
  if (!clamped) return;
  for (let y = clamped.y; y < clamped.y + clamped.height; y++) {
    for (let x = clamped.x; x < clamped.x + clamped.width; x++) {
      const idx = png.width * y + x << 2;
      png.data[idx] = rgb.r;
      png.data[idx + 1] = rgb.g;
      png.data[idx + 2] = rgb.b;
      png.data[idx + 3] = 255;
    }
  }
}
function isValidPng(buffer) {
  return buffer.length >= 8 && buffer.subarray(0, 8).equals(PNG_SIGNATURE);
}
function processAndroidScreenshot(pngBuffer, options) {
  if (!isValidPng(pngBuffer)) {
    throw new Error("adb screencap did not return a valid PNG image.");
  }
  const hasMask = Boolean(options.mask && options.mask.length > 0);
  const hasCrop = options.crop !== void 0;
  if (!hasMask && !hasCrop) {
    return pngBuffer;
  }
  const png = PNG.sync.read(pngBuffer);
  const nodes = options.nodes ?? [];
  if (hasMask && options.mask) {
    const rgb = parseHexColor(options.maskColor ?? DEFAULT_ANDROID_MASK_COLOR);
    for (const entry of options.mask) {
      if (typeof entry === "string") {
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
    let rawRect;
    if ("text" in options.crop) {
      const node = findUiNode(nodes, options.crop.text);
      if (!node) {
        throw new Error(
          `Crop target "${options.crop.text}" was not found in the current Android UI dump.`
        );
      }
      const base = options.crop.container ? tapBounds(node) : node.bounds;
      rawRect = boundsToRect(base, options.crop.padding ?? 0);
    } else {
      rawRect = options.crop;
    }
    const clamped = clampRect(rawRect, png.width, png.height);
    if (!clamped) {
      throw new Error("Crop rectangle lies outside the captured Android screenshot.");
    }
    const out = new PNG({ width: clamped.width, height: clamped.height });
    PNG.bitblt(png, out, clamped.x, clamped.y, clamped.width, clamped.height, 0, 0);
    return PNG.sync.write(out);
  }
  return PNG.sync.write(png);
}
function androidMark(pngBuffer, mark, crop, nodes) {
  const png = PNG.sync.read(pngBuffer);
  let target;
  if (typeof mark !== "string") target = mark;
  else {
    const bounds = parseBounds(mark) ?? findUiNode(nodes, mark)?.bounds;
    if (!bounds) throw new Error(`Mark target "${mark}" was not found in the current Android UI dump.`);
    target = boundsToRect(bounds);
  }
  let area = { x: 0, y: 0, width: png.width, height: png.height };
  if (crop) {
    let raw;
    if ("text" in crop) {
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
  if (w < 1 || h < 1) throw new Error("The marked place is outside the captured area.");
  return {
    x: (x1 - area.x) / area.width * 100,
    y: (y1 - area.y) / area.height * 100,
    width: w / area.width * 100,
    height: h / area.height * 100
  };
}
function defaultSleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
function parseWmSize(output) {
  const override = /Override size:\s*(\d+)x(\d+)/i.exec(output);
  if (override) {
    return {
      width: Number.parseInt(override[1], 10),
      height: Number.parseInt(override[2], 10)
    };
  }
  const physical = /Physical size:\s*(\d+)x(\d+)/i.exec(output);
  if (physical) {
    return {
      width: Number.parseInt(physical[1], 10),
      height: Number.parseInt(physical[2], 10)
    };
  }
  return null;
}
function createAndroidSession(opts) {
  const { adbPath, config } = opts;
  const exec = opts.executor ?? defaultAdbExecutor;
  const defaultTimeout = opts.defaultTimeoutMs ?? DEFAULT_ANDROID_TIMEOUT_MS;
  const sleep = opts.sleep ?? defaultSleep;
  const pollInterval = opts.pollIntervalMs ?? DUMP_POLL_INTERVAL_MS;
  const addedReverses = [];
  let demoModeEntered = false;
  let screenSize = null;
  const run2 = async (args, execOpts) => {
    const fullArgs = config.serial ? ["-s", config.serial, ...args] : args;
    return exec(adbPath, fullArgs, execOpts);
  };
  const ensureDeviceReady = async () => {
    const res = await exec(adbPath, ["devices"], { timeoutMs: 5e3 });
    const entries = parseAdbDevices(res.stdout.toString("utf8"));
    const online = entries.filter((e) => e.state === "device");
    if (config.serial) {
      const target = entries.find((e) => e.serial === config.serial);
      if (!target) {
        throw new Error(
          `Android device "${config.serial}" is not connected. Start the emulator or connect the device and verify with "adb devices".`
        );
      }
      if (target.state !== "device") {
        throw new Error(
          `Android device "${config.serial}" is in state "${target.state}". Unlock the device or authorize USB debugging.`
        );
      }
    } else if (online.length === 0) {
      const states = entries.map((e) => `${e.serial} (${e.state})`).join(", ");
      const detail = states ? ` Found: ${states}.` : "";
      throw new Error(
        `No ready Android device or emulator found.${detail} Start an emulator or connect a device with USB debugging enabled.`
      );
    } else if (online.length > 1) {
      throw new Error(
        `Multiple Android devices connected (${online.map((d) => d.serial).join(", ")}). Set app.android.serial in handover.yaml.`
      );
    }
    await run2(["wait-for-device"]);
  };
  const wakeScreen = async () => {
    let lastState = "";
    for (let attempt = 0; attempt < WAKE_ATTEMPTS; attempt++) {
      await run2(["shell", "input", "keyevent", "224"]);
      try {
        await run2(["shell", "wm", "dismiss-keyguard"]);
      } catch {
      }
      let state = "";
      try {
        const res = await run2(["shell", "dumpsys", "power"]);
        state = /mWakefulness=(\w+)/.exec(res.stdout.toString("utf8"))?.[1] ?? "";
      } catch {
        return;
      }
      if (!state || state === "Awake") return;
      lastState = state;
      await sleep(WAKE_RETRY_DELAY_MS);
    }
    throw new Error(
      `The Android screen did not wake up (mWakefulness=${lastState}). Unlock the device or emulator manually and retry.`
    );
  };
  const prepare = async () => {
    await ensureDeviceReady();
    await wakeScreen();
  };
  const setup = async () => {
    await prepare();
    if (config.timezone) {
      try {
        await run2(["shell", "setprop", "persist.sys.timezone", config.timezone]);
      } catch {
      }
    }
    if (config.reverse && config.reverse.length > 0) {
      for (const port of config.reverse) {
        await run2(["reverse", `tcp:${port}`, `tcp:${port}`]);
        addedReverses.push(port);
      }
    }
    if (config.demoMode !== false) {
      try {
        await run2(["shell", "settings", "put", "global", "sysui_demo_allowed", "1"]);
        await run2(["shell", "am", "broadcast", "-a", "com.android.systemui.demo", "-e", "command", "enter"]);
        demoModeEntered = true;
        await run2([
          "shell",
          "am",
          "broadcast",
          "-a",
          "com.android.systemui.demo",
          "-e",
          "command",
          "clock",
          "-e",
          "hhmm",
          "0900"
        ]);
        await run2([
          "shell",
          "am",
          "broadcast",
          "-a",
          "com.android.systemui.demo",
          "-e",
          "command",
          "notifications",
          "-e",
          "visible",
          "false"
        ]);
        await run2([
          "shell",
          "am",
          "broadcast",
          "-a",
          "com.android.systemui.demo",
          "-e",
          "command",
          "battery",
          "-e",
          "level",
          "100",
          "-e",
          "plugged",
          "false"
        ]);
        await run2([
          "shell",
          "am",
          "broadcast",
          "-a",
          "com.android.systemui.demo",
          "-e",
          "command",
          "network",
          "-e",
          "wifi",
          "show",
          "-e",
          "level",
          "4",
          "-e",
          "mobile",
          "show",
          "-e",
          "datatype",
          "none",
          "-e",
          "level",
          "4"
        ]);
      } catch {
      }
    }
  };
  const teardown = async () => {
    if (demoModeEntered) {
      demoModeEntered = false;
      try {
        await run2(["shell", "am", "broadcast", "-a", "com.android.systemui.demo", "-e", "command", "exit"]);
      } catch {
      }
    }
    while (addedReverses.length > 0) {
      const port = addedReverses.pop();
      try {
        await run2(["reverse", "--remove", `tcp:${port}`]);
      } catch {
      }
    }
  };
  const getScreenSize = async () => {
    if (screenSize) return screenSize;
    try {
      const res = await run2(["shell", "wm", "size"]);
      screenSize = parseWmSize(res.stdout.toString("utf8")) ?? FALLBACK_SCREEN_SIZE;
    } catch {
      screenSize = FALLBACK_SCREEN_SIZE;
    }
    return screenSize;
  };
  const dump = async () => {
    let reason = "empty UI dump";
    for (let attempt = 0; attempt < DUMP_ATTEMPTS; attempt++) {
      const res = await run2(["exec-out", "uiautomator", "dump", "/dev/tty"]);
      try {
        const nodes = parseUiDumpXml(res.stdout.toString("utf8"));
        if (nodes.length > 0) return nodes;
        reason = "empty UI dump";
      } catch (err) {
        if (!(err instanceof UiDumpError)) throw err;
        reason = err.message;
      }
      await sleep(Math.max(pollInterval, DUMP_RETRY_DELAY_MS));
    }
    throw new Error(
      `Could not read the Android screen after ${DUMP_ATTEMPTS} attempts: ${reason} Check that the screen is on and unlocked and that the app is in the foreground.`
    );
  };
  const waitFor = async (target, options) => {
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
  const tapXY = async (x, y) => {
    await run2(["shell", "input", "tap", String(Math.round(x)), String(Math.round(y))]);
  };
  const tap = async (target, options) => {
    const node = await waitFor(target, options);
    const center = tapCenter(tapBounds(node));
    await tapXY(center.x, center.y);
    return node;
  };
  const key = async (code) => {
    await run2(["shell", "input", "keyevent", String(code)]);
  };
  const back = async () => {
    await key(4);
  };
  const isKeyboardShown = async () => {
    const res = await run2(["shell", "dumpsys", "input_method"]);
    return /mInputShown=true/.test(res.stdout.toString("utf8"));
  };
  const hideKeyboard = async () => {
    if (!await isKeyboardShown()) return;
    await key(111);
    if (!await isKeyboardShown()) return;
    await back();
  };
  const clearText = async () => {
    let count2 = CLEAR_FALLBACK_DELETES;
    try {
      const nodes = await dump();
      const field = nodes.find((n) => n.focused && /EditText|AutoComplete|TextInput/i.test(n.className)) ?? nodes.find((n) => n.focused);
      if (field) count2 = field.text.length + CLEAR_EXTRA_DELETES;
    } catch {
    }
    count2 = Math.min(Math.max(count2, 1), CLEAR_MAX_DELETES);
    await key(123);
    await run2(["shell", "input", "keyevent", ...Array.from({ length: count2 }, () => "67")]);
  };
  const type = async (text, options) => {
    const sensitive = options?.sensitive === true;
    const nonAscii = [...new Set(text.match(/[^\u0000-\u007f]/gu) ?? [])];
    if (nonAscii.length > 0) {
      throw new Error(
        sensitive ? 'Android "input text" only supports ASCII characters, and the sensitive text contains others (not listed).' : `Android "input text" only supports ASCII characters; cannot type: ${nonAscii.map((c) => `"${c}"`).join(", ")}. Use an ASCII value in the recipe or enter it another way.`
      );
    }
    const escaped = escapeAndroidInputText(text);
    if (options?.clear) await clearText();
    try {
      await run2(["shell", "input", "text", escaped], sensitive ? { redact: true } : void 0);
    } catch (err) {
      if (sensitive) {
        throw new Error("Failed to type sensitive text into Android device (input redacted).");
      }
      throw err;
    }
  };
  const scroll = async (direction) => {
    const { width, height } = await getScreenSize();
    const x = Math.round(width / 2);
    const lowY = Math.round(height * 0.75);
    const highY = Math.round(height * 0.25);
    const startY = direction === "down" ? lowY : highY;
    const endY = direction === "down" ? highY : lowY;
    await run2([
      "shell",
      "input",
      "swipe",
      String(x),
      String(startY),
      String(x),
      String(endY),
      String(DEFAULT_SWIPE_DURATION_MS)
    ]);
  };
  const draw = async (points) => {
    if (points.length === 0) return;
    if (points.length === 1) {
      await tapXY(points[0].x, points[0].y);
      return;
    }
    const first = points[0];
    await run2([
      "shell",
      "input",
      "motionevent",
      "DOWN",
      String(Math.round(first.x)),
      String(Math.round(first.y))
    ]);
    for (let i = 1; i < points.length - 1; i++) {
      const p = points[i];
      await run2([
        "shell",
        "input",
        "motionevent",
        "MOVE",
        String(Math.round(p.x)),
        String(Math.round(p.y))
      ]);
    }
    const last = points[points.length - 1];
    await run2([
      "shell",
      "input",
      "motionevent",
      "UP",
      String(Math.round(last.x)),
      String(Math.round(last.y))
    ]);
  };
  const launch = async (options) => {
    if (options?.fresh) {
      await run2(["shell", "am", "force-stop", config.package]);
    }
    if (config.launchUrl) {
      await run2(["shell", "am", "start", "-a", "android.intent.action.VIEW", "-d", config.launchUrl]);
    } else if (config.activity) {
      const component = config.activity.includes("/") ? config.activity : `${config.package}/${config.activity}`;
      await run2(["shell", "am", "start", "-n", component]);
    } else {
      await run2(["shell", "monkey", "-p", config.package, "1"]);
    }
  };
  const resetApp = async () => {
    await launch({ fresh: true });
  };
  const screenshot = async () => {
    const res = await run2(["exec-out", "screencap", "-p"]);
    if (!isValidPng(res.stdout)) {
      throw new Error("adb screencap did not return a valid PNG image.");
    }
    return res.stdout;
  };
  const device = {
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
    dump
  };
  const withSensitiveValues = (values) => {
    const secretSet = new Set(values.filter((v) => v.length > 0));
    return {
      ...device,
      type: (text, options) => type(text, { ...options, sensitive: options?.sensitive || secretSet.has(text) })
    };
  };
  return { device, prepare, setup, teardown, screenshot, withSensitiveValues };
}
function sanitizeSecrets(message, secrets) {
  let out = message;
  for (const s of secrets) {
    if (s && s.length > 0) {
      out = out.split(s).join("[REDACTED]");
    }
  }
  return out;
}
function formatUiNodes(nodes) {
  const q = (v) => JSON.stringify(v);
  return nodes.filter((n) => n.text || n.contentDesc || n.resourceId).map((n) => {
    const b = n.bounds;
    const parts = [
      n.text ? `text=${q(n.text)}` : "",
      n.contentDesc ? `content-desc=${q(n.contentDesc)}` : "",
      n.resourceId ? `resource-id=${q(n.resourceId)}` : "",
      `clickable=${n.clickable}`,
      `bounds=[${b.x1},${b.y1}][${b.x2},${b.y2}]`
    ];
    return parts.filter(Boolean).join(" ");
  });
}
function isAdbServerRunning(env = process.env) {
  const port = Number.parseInt(env.ANDROID_ADB_SERVER_PORT ?? "", 10) || 5037;
  return new Promise((resolve) => {
    const socket = net.connect({ host: "127.0.0.1", port });
    const done = (running) => {
      socket.destroy();
      resolve(running);
    };
    socket.setTimeout(1e3, () => done(false));
    socket.once("connect", () => done(true));
    socket.once("error", () => done(false));
  });
}
function stopAdbServer(adbPath) {
  return new Promise((resolve) => {
    execFile(adbPath, ["kill-server"], { timeout: 1e4, windowsHide: true }, () => resolve());
  });
}

// src/recapture/run.ts
var LOGIN_RECIPE_FILE = "_login.capture.mjs";
var ANDROID_LOGIN_RECIPE_FILE = "_login.android.mjs";
var RECIPE_SUFFIX = ".capture.mjs";
var GOTO_TIMEOUT_MS = 3e4;
var NETWORK_IDLE_TIMEOUT_MS = 5e3;
var LOCATOR_TIMEOUT_MS = 1e4;
var DEFAULT_WAIT_MS = 300;
var DEFAULT_MASK_COLOR = "#9ca3af";
var APP_SETTLE_MS = 1e3;
var PHONE_DEVICE = "Pixel 7";
var PHONE_SCALE = 2;
var DESKTOP_SCALE = 2;
var EXPECTED_RECIPE_SHAPE = '{ platform?: "web", role?: string, timeout?: number, maskColor?: string, shots: Array<{ name: string, path: string, before?: (page) => Promise<void>, clip?: { locator: string, padding?: number }, mask?: string[], mark?: string, fullPage?: boolean, waitMs?: number, device?: "movil" | "computadora" }> } (device may also go on the recipe)';
var EXPECTED_ANDROID_RECIPE_SHAPE = '{ platform: "android", role?: string, timeout?: number, maskColor?: string, fresh?: boolean, shots: Array<{ name: string, steps?: (device) => Promise<void>, waitMs?: number, crop?: { x, y, width, height } | { text, padding?, container? }, mask?: Array<string | { x, y, width, height }>, mark?: string | { x, y, width, height }, timeout?: number }> }';
var shotNameSchema = z.string().min(1, "must be a non-empty filename without path separators").refine(
  (name) => !name.includes("/") && !name.includes("\\") && !name.includes(".."),
  'must be a simple filename without path separators ("/", "\\", "..")'
);
var shotClipSchema = z.object({
  locator: z.string().min(1, "must be a non-empty Playwright locator string"),
  padding: z.number().finite().nonnegative().optional()
}).strict();
var deviceSchema = z.enum(["movil", "phone", "computadora", "computer"]).optional();
var captureShotSchema = z.object({
  name: shotNameSchema,
  device: deviceSchema,
  path: z.string().min(1, "must be a non-empty route/URL path string"),
  before: z.custom((val) => typeof val === "function", {
    message: "must be a function: async before(page) { ... }"
  }).optional(),
  clip: shotClipSchema.optional(),
  mask: z.array(z.string().min(1)).optional(),
  mark: z.string().min(1).optional(),
  fullPage: z.boolean().optional(),
  waitMs: z.number().finite().nonnegative().optional()
}).strict();
var captureRecipeSchema = z.object({
  platform: z.literal("web").optional(),
  device: deviceSchema,
  role: z.string().min(1).optional(),
  timeout: z.number().finite().positive().optional(),
  maskColor: z.string().min(1).optional(),
  shots: z.array(captureShotSchema)
}).strict();
var androidCropRectSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
  width: z.number().finite().positive(),
  height: z.number().finite().positive()
}).strict();
var androidCropTextSchema = z.object({
  text: z.string().min(1),
  padding: z.number().finite().nonnegative().optional(),
  container: z.boolean().optional()
}).strict();
var androidShotSchema = z.object({
  name: shotNameSchema,
  steps: z.custom((val) => typeof val === "function", {
    message: "must be a function: async steps(device) { ... }"
  }).optional(),
  waitMs: z.number().finite().nonnegative().optional(),
  crop: z.union([androidCropRectSchema, androidCropTextSchema]).optional(),
  mask: z.array(z.union([z.string().min(1), androidCropRectSchema])).optional(),
  mark: z.union([z.string().min(1), androidCropRectSchema]).optional(),
  timeout: z.number().finite().positive().optional()
}).strict();
var androidCaptureRecipeSchema = z.object({
  platform: z.literal("android"),
  role: z.string().min(1).optional(),
  timeout: z.number().finite().positive().optional(),
  maskColor: z.string().min(1).optional(),
  fresh: z.boolean().optional(),
  shots: z.array(androidShotSchema)
}).strict();
function defaultSleep2(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
function globToRegExp(glob) {
  let regex = "^";
  for (let i = 0; i < glob.length; i++) {
    const ch = glob[i];
    if (ch === "*") {
      regex += ".*";
    } else if (ch === "?") {
      regex += ".";
    } else if (/[.+^${}()|[\]\\]/.test(ch)) {
      regex += `\\${ch}`;
    } else {
      regex += ch;
    }
  }
  regex += "$";
  return new RegExp(regex);
}
function sanitizeFilenameSegment(value) {
  return value.replace(/[^a-zA-Z0-9_-]/g, "_");
}
function validateShotName(name) {
  if (!name || name.includes("/") || name.includes("\\") || name.includes("..")) {
    throw new Error(`Invalid shot name "${name}": must be a simple filename without path separators.`);
  }
}
function formatError(err) {
  if (err instanceof Error) {
    return err.message;
  }
  return String(err);
}
async function readRecipeFiles(capturesDir) {
  let entries;
  try {
    entries = await fs3.readdir(capturesDir);
  } catch (err) {
    if (err.code === "ENOENT") {
      return [];
    }
    throw err;
  }
  return entries.filter(
    (entry) => entry.endsWith(RECIPE_SUFFIX) && entry !== LOGIN_RECIPE_FILE && entry !== ANDROID_LOGIN_RECIPE_FILE
  ).sort().map((entry) => path3.join(capturesDir, entry));
}
function formatRecipeValidationError(filePath, raw, error, locale, isAndroid) {
  const recStrings = getStrings(locale).recapture;
  const rawShots = raw && typeof raw === "object" && "shots" in raw && Array.isArray(raw.shots) ? raw.shots : void 0;
  const lines = error.issues.map((issue) => {
    const pathParts = issue.path;
    if (pathParts[0] === "shots" && typeof pathParts[1] === "number") {
      const idx = pathParts[1];
      const rawShot = rawShots?.[idx];
      const shotName = rawShot && typeof rawShot === "object" && "name" in rawShot && typeof rawShot.name === "string" && rawShot.name.length > 0 ? rawShot.name : void 0;
      const shotLabel = shotName ? `shot "${shotName}"` : `shots[${idx}]`;
      const fieldPath = pathParts.slice(2).join(".");
      const isClipIssue = !isAndroid && pathParts[2] === "clip";
      const clipHint = isClipIssue ? ` \u2014 ${recStrings.invalidRecipeClipHint}` : "";
      const fieldSuffix = fieldPath ? ` (${fieldPath})` : "";
      return `  - ${shotLabel}${fieldSuffix}: ${issue.message}${clipHint}`;
    }
    const field = pathParts.length > 0 ? pathParts.join(".") : "<root>";
    return `  - ${field}: ${issue.message}`;
  });
  return isAndroid ? recStrings.invalidAndroidRecipe(filePath, lines.join("\n"), EXPECTED_ANDROID_RECIPE_SHAPE) : recStrings.invalidRecipe(filePath, lines.join("\n"), EXPECTED_RECIPE_SHAPE);
}
function isAndroidRecipe(recipe) {
  return recipe.platform === "android";
}
async function loadRecipes(manualDir, locale = "en") {
  const capturesDir = path3.join(manualDir, "captures");
  const files = await readRecipeFiles(capturesDir);
  const loaded = [];
  for (const filePath of files) {
    const mod = await import(pathToFileURL(await fs3.realpath(filePath)).href);
    const isAndroid = Boolean(
      mod.default && typeof mod.default === "object" && "platform" in mod.default && mod.default.platform === "android"
    );
    const schema = isAndroid ? androidCaptureRecipeSchema : captureRecipeSchema;
    const parsed = schema.safeParse(mod.default);
    if (!parsed.success) {
      throw new Error(formatRecipeValidationError(filePath, mod.default, parsed.error, locale, isAndroid));
    }
    loaded.push({ filePath, recipe: parsed.data });
  }
  return loaded;
}
async function loadLoginFn(manualDir) {
  const loginPath = path3.join(manualDir, "captures", LOGIN_RECIPE_FILE);
  try {
    await fs3.access(loginPath);
  } catch {
    throw new Error(
      `Login recipe not found at "${loginPath}". Create captures/${LOGIN_RECIPE_FILE} exporting login(page, { user, password }).`
    );
  }
  const mod = await import(pathToFileURL(await fs3.realpath(loginPath)).href);
  if (typeof mod.login !== "function") {
    throw new Error(
      `Invalid login recipe "${loginPath}": must export a "login(page, { user, password })" function.`
    );
  }
  return mod.login;
}
async function loadAndroidLoginFn(manualDir) {
  const loginPath = path3.join(manualDir, "captures", ANDROID_LOGIN_RECIPE_FILE);
  try {
    await fs3.access(loginPath);
  } catch {
    throw new Error(
      `Android login recipe not found at "${loginPath}". Create captures/${ANDROID_LOGIN_RECIPE_FILE} exporting login(device, { user, password }).`
    );
  }
  const mod = await import(pathToFileURL(await fs3.realpath(loginPath)).href);
  if (typeof mod.login !== "function") {
    throw new Error(
      `Invalid Android login recipe "${loginPath}": must export a "login(device, { user, password })" function.`
    );
  }
  return mod.login;
}
function readRoleCredentials(roleConfig) {
  const user = process.env[roleConfig.userEnv];
  if (!user) {
    throw new Error(
      `Missing environment variable "${roleConfig.userEnv}" required for role "${roleConfig.id}" (${roleConfig.name}).`
    );
  }
  const password = process.env[roleConfig.passwordEnv];
  if (!password) {
    throw new Error(
      `Missing environment variable "${roleConfig.passwordEnv}" required for role "${roleConfig.id}" (${roleConfig.name}).`
    );
  }
  return { user, password };
}
async function waitForNetworkIdleSafe(page) {
  await page.waitForLoadState("networkidle", { timeout: NETWORK_IDLE_TIMEOUT_MS }).catch(() => {
  });
}
async function addSessionInitScript(context, session) {
  const ss = session?.sessionStorage;
  if (!ss || ss.entries.length === 0) {
    return;
  }
  await context.addInitScript(
    (arg) => {
      if (window.location.origin !== arg.origin) {
        return;
      }
      for (const [key, value] of arg.entries) {
        window.sessionStorage.setItem(key, value);
      }
    },
    { origin: ss.origin, entries: ss.entries }
  );
}
async function hasVisiblePasswordField(page) {
  try {
    return await page.locator('input[type="password"]:visible').count().then((n) => n > 0);
  } catch {
    return false;
  }
}
async function captureSingleShot(context, shot, baseUrl, viewport, assetsDir, pixelRatio) {
  validateShotName(shot.name);
  const page = await context.newPage();
  try {
    if (shot.timeout !== void 0) {
      page.setDefaultTimeout(shot.timeout);
    }
    const targetUrl = new URL(shot.path, baseUrl).toString();
    await page.goto(targetUrl, { waitUntil: "domcontentloaded", timeout: GOTO_TIMEOUT_MS });
    await waitForNetworkIdleSafe(page);
    if (shot.before) {
      await shot.before(page);
      await waitForNetworkIdleSafe(page);
    }
    const waitMs = shot.waitMs ?? DEFAULT_WAIT_MS;
    if (waitMs > 0) {
      await page.waitForTimeout(waitMs);
    }
    const outputPath = path3.join(assetsDir, `${shot.name}.png`);
    const fullPage = shot.fullPage ?? false;
    const mask = shot.mask && shot.mask.length > 0 ? shot.mask.map((selector) => page.locator(selector)) : void 0;
    let clip;
    if (shot.clip) {
      const target = page.locator(shot.clip.locator).first();
      await target.waitFor({ state: "visible", timeout: LOCATOR_TIMEOUT_MS });
      const box = await target.boundingBox();
      if (!box) {
        throw new Error(`Clip locator "${shot.clip.locator}" has no visible bounding box.`);
      }
      const padding = shot.clip.padding ?? 0;
      const bounds = fullPage ? await page.evaluate(() => ({
        width: Math.max(document.documentElement.scrollWidth, window.innerWidth),
        height: Math.max(document.documentElement.scrollHeight, window.innerHeight)
      })) : page.viewportSize() ?? viewport;
      const x = Math.max(0, Math.floor(box.x - padding));
      const y = Math.max(0, Math.floor(box.y - padding));
      const right = Math.min(bounds.width, Math.ceil(box.x + box.width + padding));
      const bottom = Math.min(bounds.height, Math.ceil(box.y + box.height + padding));
      const width = Math.max(1, right - x);
      const height = Math.max(1, bottom - y);
      clip = { x, y, width, height };
    }
    let mark = null;
    if (shot.mark) {
      const target = page.locator(shot.mark).first();
      await target.waitFor({ state: "visible", timeout: LOCATOR_TIMEOUT_MS });
      const box = await target.boundingBox();
      if (!box) throw new Error(`Mark locator "${shot.mark}" has no visible bounding box.`);
      const view = await page.evaluate(() => ({
        scrollX: window.scrollX,
        scrollY: window.scrollY,
        width: Math.max(document.documentElement.scrollWidth, window.innerWidth),
        height: Math.max(document.documentElement.scrollHeight, window.innerHeight)
      }));
      const size = page.viewportSize() ?? viewport;
      const image = clip ?? { x: 0, y: 0, ...fullPage ? { width: view.width, height: view.height } : size };
      mark = relativeMark(
        { x: box.x + (fullPage ? view.scrollX : 0), y: box.y + (fullPage ? view.scrollY : 0), width: box.width, height: box.height },
        image,
        shot.mark
      );
    }
    await page.screenshot({
      path: outputPath,
      fullPage,
      mask,
      maskColor: shot.maskColor ?? DEFAULT_MASK_COLOR,
      clip,
      animations: "disabled"
    });
    if (pixelRatio !== void 0) setFilePixelRatio(outputPath, pixelRatio);
    writeMark(outputPath, mark);
  } finally {
    await page.close();
  }
}
function relativeMark(box, image, name) {
  const x1 = Math.max(box.x, image.x);
  const y1 = Math.max(box.y, image.y);
  const x2 = Math.min(box.x + box.width, image.x + image.width);
  const y2 = Math.min(box.y + box.height, image.y + image.height);
  if (x2 - x1 < 1 || y2 - y1 < 1) throw new Error(`Mark "${name}" is outside the captured area.`);
  return {
    x: (x1 - image.x) / image.width * 100,
    y: (y1 - image.y) / image.height * 100,
    width: (x2 - x1) / image.width * 100,
    height: (y2 - y1) / image.height * 100
  };
}
function shotNeedsUiDump(shot) {
  if (shot.crop && "text" in shot.crop) {
    return true;
  }
  const targets = [...shot.mask ?? [], ...shot.mark ? [shot.mark] : []];
  if (targets.length > 0) {
    for (const entry of targets) {
      if (typeof entry === "string" && !parseBounds(entry)) {
        return true;
      }
    }
  }
  return false;
}
function withDefaultTimeout(device, timeoutMs) {
  return {
    ...device,
    tap: (target, opts) => device.tap(target, { timeout: timeoutMs, ...opts }),
    waitFor: (target, opts) => device.waitFor(target, { timeout: timeoutMs, ...opts })
  };
}
function isPhoneShot(device, phoneByDefault = false) {
  return device === void 0 ? phoneByDefault : device === "movil" || device === "phone";
}
async function listWebShots(manualDir, locale = "en") {
  return (await loadRecipes(manualDir, locale)).flatMap(
    ({ recipe }) => isAndroidRecipe(recipe) ? [] : recipe.shots.map((shot) => {
      const device = shot.device ?? recipe.device;
      return { name: shot.name, phone: device === void 0 ? void 0 : isPhoneShot(device) };
    })
  );
}
async function listRecipeShots(manualDir, locale = "en") {
  const recipes = await loadRecipes(manualDir, locale);
  const names = [];
  for (const { recipe } of recipes) {
    for (const shot of recipe.shots) {
      names.push(shot.name);
    }
  }
  return names;
}
async function countRecipeShots(manualDir, locale = "en") {
  const total = { web: 0, android: 0 };
  try {
    for (const { recipe } of await loadRecipes(manualDir, locale)) {
      total[recipe.platform === "android" ? "android" : "web"] += recipe.shots.length;
    }
  } catch {
    total.web = Math.max(total.web, 1);
  }
  return total;
}
async function runRecapture(options) {
  const { manualDir, app, only, role: roleFilter, headless = true, locale = "en" } = options;
  const loadedRecipes = await loadRecipes(manualDir, locale);
  const onlyRegex = only ? globToRegExp(only) : null;
  const webGroups = /* @__PURE__ */ new Map();
  const androidShotsByRole = /* @__PURE__ */ new Map();
  for (const { recipe } of loadedRecipes) {
    if (roleFilter !== void 0 && recipe.role !== roleFilter) {
      continue;
    }
    if (isAndroidRecipe(recipe)) {
      const matchingShots = recipe.shots.filter((shot) => !onlyRegex || onlyRegex.test(shot.name));
      if (matchingShots.length === 0) {
        continue;
      }
      const existing = androidShotsByRole.get(recipe.role) ?? [];
      existing.push({
        fresh: recipe.fresh !== false,
        timeout: recipe.timeout,
        shots: matchingShots.map((shot) => ({
          ...shot,
          timeout: shot.timeout ?? recipe.timeout,
          maskColor: recipe.maskColor
        }))
      });
      androidShotsByRole.set(recipe.role, existing);
    } else {
      const matchingShots = recipe.shots.filter((shot) => !onlyRegex || onlyRegex.test(shot.name));
      if (matchingShots.length === 0) {
        continue;
      }
      for (const shot of matchingShots) {
        const phone = isPhoneShot(shot.device ?? recipe.device, options.phone);
        const key = JSON.stringify([recipe.role ?? null, phone]);
        const group = webGroups.get(key) ?? { roleId: recipe.role, phone, shots: [] };
        group.shots.push({ ...shot, timeout: recipe.timeout, maskColor: recipe.maskColor });
        webGroups.set(key, group);
      }
    }
  }
  if (webGroups.size === 0 && androidShotsByRole.size === 0) {
    return { captured: [], failed: [] };
  }
  if (webGroups.size > 0 && !app.baseUrl) {
    throw new Error(getStrings(locale).cli.recaptureMissingBaseUrl());
  }
  if (androidShotsByRole.size > 0 && !app.android) {
    throw new Error(getStrings(locale).cli.recaptureMissingAndroid());
  }
  const roleCredentials = /* @__PURE__ */ new Map();
  let webLoginFn = null;
  let androidLoginFn = null;
  const validateRoles = async (roleIds, platform) => {
    for (const roleId of roleIds) {
      if (roleId === void 0) {
        continue;
      }
      const roleConfig = app.roles.find((r) => r.id === roleId);
      if (!roleConfig) {
        throw new Error(`Role "${roleId}" referenced by capture recipe is not defined in app.roles.`);
      }
      if (!roleConfig.userEnv && !roleConfig.passwordEnv) {
        continue;
      }
      if (!roleConfig.userEnv || !roleConfig.passwordEnv) {
        const missingField = !roleConfig.userEnv ? "userEnv" : "passwordEnv";
        throw new Error(
          getStrings(locale).recapture.roleMissingCredentialPair(
            roleConfig.id,
            roleConfig.name,
            missingField
          )
        );
      }
      if (!roleCredentials.has(roleId)) {
        roleCredentials.set(
          roleId,
          readRoleCredentials({
            ...roleConfig,
            userEnv: roleConfig.userEnv,
            passwordEnv: roleConfig.passwordEnv
          })
        );
      }
      if (platform === "web" && !webLoginFn) {
        webLoginFn = await loadLoginFn(manualDir);
      }
      if (platform === "android" && !androidLoginFn) {
        androidLoginFn = await loadAndroidLoginFn(manualDir);
      }
    }
  };
  await validateRoles([...webGroups.values()].map((g) => g.roleId), "web");
  await validateRoles(androidShotsByRole.keys(), "android");
  const assetsDir = path3.join(manualDir, "assets");
  await fs3.mkdir(assetsDir, { recursive: true });
  const captured = [];
  const failed = [];
  if (webGroups.size > 0 && app.baseUrl) {
    const baseUrl = app.baseUrl;
    const tmpDir = await fs3.mkdtemp(path3.join(os.tmpdir(), "handover-recapture-"));
    const { devices } = await import("playwright");
    const { defaultBrowserType: _, ...phoneDevice } = devices[PHONE_DEVICE];
    const browser = await launchChromium({ headless });
    const desktopScale = app.viewport.scale ?? DESKTOP_SCALE;
    try {
      for (const { roleId, phone, shots } of webGroups.values()) {
        const screen = phone ? { ...phoneDevice, deviceScaleFactor: PHONE_SCALE } : { viewport: { width: app.viewport.width, height: app.viewport.height }, deviceScaleFactor: desktopScale };
        let session;
        const creds = roleId !== void 0 ? roleCredentials.get(roleId) : void 0;
        let loginError;
        if (roleId !== void 0 && creds) {
          const loginContext = await browser.newContext({
            ...screen,
            baseURL: baseUrl
          });
          try {
            const loginPage = await loginContext.newPage();
            let firstUrl;
            loginPage.on("framenavigated", (frame) => {
              if (!firstUrl && frame === loginPage.mainFrame() && frame.url() !== "about:blank") {
                firstUrl = frame.url();
              }
            });
            await webLoginFn(loginPage, creds);
            await waitForNetworkIdleSafe(loginPage);
            const origin = new URL(baseUrl).origin;
            const storagePath = path3.join(tmpDir, `storage-${sanitizeFilenameSegment(roleId)}${phone ? "-phone" : ""}.json`);
            const state = await loginContext.storageState({ path: storagePath });
            let sessionStorageData = null;
            try {
              if (new URL(loginPage.url()).origin === origin) {
                const entries = await loginPage.evaluate(
                  () => Object.entries(window.sessionStorage)
                );
                sessionStorageData = { origin, entries };
              }
            } catch {
            }
            const host = new URL(baseUrl).hostname;
            const hasCookies = state.cookies.some((c) => c.domain.replace(/^\./, "") === host || host.endsWith(c.domain.replace(/^\./, "")));
            const hasLocal = state.origins.some((o) => o.origin === origin && o.localStorage.length > 0);
            const hasSession = (sessionStorageData?.entries.length ?? 0) > 0;
            const stuckOnLogin = firstUrl !== void 0 && loginPage.url() === firstUrl && await hasVisiblePasswordField(loginPage);
            if (!hasCookies && !hasLocal && !hasSession || stuckOnLogin) {
              loginError = getStrings(locale).recapture.loginNoSession(roleId);
            } else {
              session = { storageStatePath: storagePath, sessionStorage: sessionStorageData };
            }
          } finally {
            await loginContext.close();
          }
        }
        if (loginError) {
          for (const shot of shots) {
            failed.push({ name: shot.name, error: loginError });
          }
          continue;
        }
        for (const shot of shots) {
          const context = await browser.newContext({
            ...screen,
            baseURL: baseUrl,
            storageState: session?.storageStatePath
          });
          try {
            await addSessionInitScript(context, session);
            await captureSingleShot(context, shot, baseUrl, screen.viewport, assetsDir, phone ? void 0 : desktopScale);
            captured.push(shot.name);
          } catch (err) {
            failed.push({ name: shot.name, error: formatError(err) });
          } finally {
            await context.close();
          }
        }
      }
    } finally {
      await browser.close();
      await fs3.rm(tmpDir, { recursive: true, force: true });
    }
  }
  if (androidShotsByRole.size > 0 && app.android) {
    const resolvedAdb = getAdbOrThrow(app.android.adb, { env: options.adbEnv });
    const adbWasRunning = options.adbExecutor ? true : await isAdbServerRunning();
    const sleep = options.sleep ?? defaultSleep2;
    const androidSession = createAndroidSession({
      adbPath: resolvedAdb.path,
      config: app.android,
      executor: options.adbExecutor,
      sleep
    });
    try {
      await androidSession.setup();
      for (const [roleId, batches] of androidShotsByRole.entries()) {
        const creds = roleId !== void 0 ? roleCredentials.get(roleId) : void 0;
        const secrets = creds ? [creds.password] : [];
        const allShots = batches.flatMap((b) => b.shots);
        const roleTimeout = batches.find((b) => b.timeout !== void 0)?.timeout;
        try {
          await androidSession.device.resetApp();
          await sleep(APP_SETTLE_MS);
        } catch (err) {
          const message = sanitizeSecrets(formatError(err), secrets);
          for (const shot of allShots) {
            failed.push({ name: shot.name, error: message });
          }
          continue;
        }
        if (roleId !== void 0 && creds) {
          try {
            const loginDevice = withDefaultTimeout(
              androidSession.withSensitiveValues(secrets),
              roleTimeout ?? DEFAULT_ANDROID_TIMEOUT_MS
            );
            await androidLoginFn(loginDevice, creds);
          } catch (err) {
            const message = sanitizeSecrets(formatError(err), secrets);
            for (const shot of allShots) {
              failed.push({ name: shot.name, error: message });
            }
            continue;
          }
        }
        for (const [batchIndex, batch] of batches.entries()) {
          if (batch.fresh && batchIndex > 0) {
            try {
              await androidSession.device.resetApp();
              await sleep(APP_SETTLE_MS);
            } catch (err) {
              const message = sanitizeSecrets(formatError(err), secrets);
              for (const shot of batch.shots) {
                failed.push({ name: shot.name, error: message });
              }
              continue;
            }
          }
          for (const shot of batch.shots) {
            try {
              validateShotName(shot.name);
              const timeout = shot.timeout ?? DEFAULT_ANDROID_TIMEOUT_MS;
              const shotDevice = withDefaultTimeout(
                secrets.length > 0 ? androidSession.withSensitiveValues(secrets) : androidSession.device,
                timeout
              );
              if (shot.steps) {
                await shot.steps(shotDevice);
              }
              const waitMs = shot.waitMs ?? DEFAULT_WAIT_MS;
              if (waitMs > 0) {
                await sleep(waitMs);
              }
              const nodes = shotNeedsUiDump(shot) ? await shotDevice.dump() : void 0;
              const rawPng = await androidSession.screenshot();
              const finalPng = processAndroidScreenshot(rawPng, {
                crop: shot.crop,
                mask: shot.mask,
                maskColor: shot.maskColor,
                nodes
              });
              const outputPath = path3.join(assetsDir, `${shot.name}.png`);
              const mark = shot.mark ? androidMark(rawPng, shot.mark, shot.crop, nodes ?? []) : null;
              await fs3.writeFile(outputPath, finalPng);
              writeMark(outputPath, mark);
              captured.push(shot.name);
            } catch (err) {
              failed.push({ name: shot.name, error: sanitizeSecrets(formatError(err), secrets) });
            }
          }
        }
      }
    } finally {
      await androidSession.teardown();
      if (!adbWasRunning) await stopAdbServer(resolvedAdb.path);
    }
  }
  return { captured, failed };
}
async function dumpAndroidScreen(options) {
  const android = options.app.android;
  if (!android) {
    throw new Error(getStrings("en").cli.recaptureMissingAndroid());
  }
  const resolvedAdb = getAdbOrThrow(android.adb, { env: options.adbEnv });
  const session = createAndroidSession({
    adbPath: resolvedAdb.path,
    config: android,
    executor: options.adbExecutor,
    sleep: options.sleep
  });
  const adbWasRunning = options.adbExecutor ? true : await isAdbServerRunning();
  try {
    await session.prepare();
    return await session.device.dump();
  } finally {
    if (!adbWasRunning) await stopAdbServer(resolvedAdb.path);
  }
}

// src/diagrams/index.ts
import fs7 from "fs";
import path5 from "path";

// src/diagrams/render.ts
import fs5 from "fs";
import { createRequire } from "module";
import path4 from "path";

// src/diagrams/color.ts
function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  const v = m ? m[1] : "1F3A5F";
  return [0, 2, 4].map((i) => Number.parseInt(v.slice(i, i + 2), 16));
}
function tint(hex, amount) {
  const rgb = hexToRgb(hex).map((c) => Math.round(255 - (255 - c) * amount));
  return `#${rgb.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

// src/diagrams/flow/render.ts
import fs4 from "fs";
import { PNG as PNG2 } from "pngjs";

// src/diagrams/flow/layout.ts
var CANVAS = {
  portrait: { width: 880, maxHeight: 1190, stepsPerRow: 5 },
  wide: { width: 1300, maxHeight: 810, stepsPerRow: 8 }
};
var FlowTooTallError = class extends Error {
  constructor(height, maxHeight) {
    super(`${Math.round(height)} > ${maxHeight} px`);
    this.height = height;
    this.maxHeight = maxHeight;
    this.name = "FlowTooTallError";
  }
  height;
  maxHeight;
};
function escapeHtml(value) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
var PAD = 16;
var LANE_PAD = 18;
var MIN_LANE = 64;
function rolesEdges(flow, strings) {
  const edges = [];
  const n = flow.pasos.length;
  flow.pasos.forEach((step, i) => {
    if (step.pregunta) {
      for (const a of step.pregunta.respuestas) {
        edges.push({ from: i, to: a.ir === void 0 ? null : a.ir - 1, label: a.texto, endText: a.fin ?? null });
      }
    } else if (i + 1 < n) edges.push({ from: i, to: i + 1, label: null, endText: null });
    else edges.push({ from: i, to: null, label: null, endText: flow.fin ?? strings.image.end });
  });
  return edges;
}
function splitRows(n, perRow) {
  const rows = Math.ceil(n / perRow);
  const out = [];
  let next = 0;
  for (let r = 0; r < rows; r++) {
    const size = Math.ceil((n - next) / (rows - r));
    out.push(Array.from({ length: size }, () => next++));
  }
  return out;
}
async function layoutRoles(flow, strings, variant, measure) {
  const canvas = CANVAS[variant];
  const width = canvas.width;
  const labelW = variant === "wide" ? 150 : 118;
  const edges = rolesEdges(flow, strings);
  const bands = splitRows(flow.pasos.length, canvas.stepsPerRow);
  const bandOf = (i) => bands.findIndex((b) => b.includes(i));
  const colOf = (i) => bands[bandOf(i)].indexOf(i);
  const cols = Math.max(...bands.map((b) => b.length));
  const answerSizes = await measure(edges.map((e) => ({ cls: "answer", html: escapeHtml(e.label ?? ""), maxWidth: 200 })));
  const labelSize = (e) => e.label === null ? null : answerSizes[edges.indexOf(e)];
  const adjacent = (e) => e.to === e.from + 1 && bandOf(e.to) === bandOf(e.from);
  const sameLane = (e) => adjacent(e) && flow.pasos[e.from].rol === flow.pasos[e.to].rol;
  const gaps = Array.from({ length: cols }, () => 24);
  for (const e of edges) {
    const size = labelSize(e);
    if (size && sameLane(e)) gaps[colOf(e.from)] = Math.max(gaps[colOf(e.from)], size.w + 22);
  }
  const available = width - PAD * 2 - labelW - gaps.slice(0, cols - 1).reduce((a, b) => a + b, 0) - 24;
  const boxW = Math.min(230, Math.floor(available / cols));
  const colX = [];
  for (let c = 0, x = PAD + labelW + 14; c < cols; c++) {
    colX.push(x);
    x += boxW + gaps[c];
  }
  const boxHtml = flow.pasos.map((step, i) => {
    const screen = step.pantalla ? `<div class="screen">${escapeHtml(strings.image.screen)}: <b>${escapeHtml(step.pantalla)}</b></div>` : "";
    const question = step.pregunta ? `<div class="question">${escapeHtml(step.pregunta.texto)}</div>` : "";
    return `<span class="num">${i + 1}</span><div class="action">${escapeHtml(step.accion)}</div>${screen}${question}`;
  });
  const boxSizes = await measure(boxHtml.map((html) => ({ cls: "box", html, width: boxW })));
  const ends = edges.filter((e) => e.to === null);
  const pillW = Math.floor(boxW * 0.74);
  const pillSizes = await measure(ends.map((e) => ({ cls: "pill", html: escapeHtml(e.endText), maxWidth: pillW })));
  const endSide = (e) => ends.filter((o) => o.from === e.from).indexOf(e) === 0 ? "bottom" : "top";
  const endExtent = (e) => pillSizes[ends.indexOf(e)].h + (labelSize(e) ? labelSize(e).h + 14 : 18);
  const roleSizes = await measure(flow.roles.map((r) => ({ cls: "lane-name", html: escapeHtml(r), width: labelW - 12 })));
  const [titleSize] = await measure([{ cls: "title", html: escapeHtml(flow.titulo), width: width - PAD * 2 }]);
  const lanes = bands.map(
    (band) => flow.roles.filter((role) => band.some((i) => flow.pasos[i].rol === role)).map((role) => {
      const steps = band.filter((i) => flow.pasos[i].rol === role);
      const half = Math.max(...steps.map((i) => boxSizes[i].h / 2));
      const extent = (side) => Math.max(0, ...ends.filter((e) => steps.includes(e.from) && endSide(e) === side).map(endExtent));
      let above = half + extent("top") + LANE_PAD;
      let below = half + extent("bottom") + LANE_PAD;
      const min = Math.max(MIN_LANE, roleSizes[flow.roles.indexOf(role)].h + 16);
      if (above + below < min) {
        const extra = (min - above - below) / 2;
        above += extra;
        below += extra;
      }
      return { role, above, below };
    })
  );
  const isRouted = (e) => e.to !== null && !adjacent(e);
  const routed = edges.filter(isRouted).map((e) => {
    const a = bandOf(e.from);
    const b = bandOf(e.to);
    const channel = a === b ? a + 1 : Math.max(a, b);
    const size = labelSize(e);
    return {
      edge: e,
      channel,
      fromSide: channel > a ? "bottom" : "top",
      toSide: channel > b ? "bottom" : "top",
      trackH: size ? size.h + 14 : 18,
      y: 0,
      span: Math.abs(colX[colOf(e.to)] - colX[colOf(e.from)])
    };
  });
  const channelH = (c) => {
    const tracks = routed.filter((r) => r.channel === c);
    if (tracks.length === 0) return c > 0 && c < bands.length ? 16 : 0;
    return 14 + tracks.reduce((sum, r) => sum + r.trackH, 0);
  };
  let y = PAD + titleSize.h + 12;
  const laneTop = [];
  const laneCenter = /* @__PURE__ */ new Map();
  const back = [];
  bands.forEach((band, b) => {
    laneTop[b] = [];
    lanes[b].forEach((lane, l) => {
      const h = lane.above + lane.below;
      laneTop[b].push(y);
      back.push({ x: PAD, y, w: width - PAD * 2, h, cls: l % 2 ? "lane alt" : "lane", html: "" });
      back.push({ x: PAD, y, w: labelW, h, cls: "lane-label", html: `<div class="lane-name">${escapeHtml(lane.role)}</div>` });
      for (const i of band) if (flow.pasos[i].rol === lane.role) laneCenter.set(i, y + lane.above);
      y += h;
    });
    let ty = y + 8;
    for (const r of routed.filter((t) => t.channel === b + 1).sort((p, q) => p.span - q.span)) {
      r.y = ty + r.trackH / 2;
      ty += r.trackH;
    }
    y += channelH(b + 1);
  });
  const height = Math.ceil(y + PAD);
  if (height > canvas.maxHeight) throw new FlowTooTallError(height, canvas.maxHeight);
  const rects = flow.pasos.map((_, i) => ({
    x: colX[colOf(i)],
    y: laneCenter.get(i) - boxSizes[i].h / 2,
    w: boxW,
    h: boxSizes[i].h
  }));
  const ports = /* @__PURE__ */ new Map();
  const port = (i, side, key, toward) => {
    const id = `${i}:${side}`;
    ports.set(id, [...ports.get(id) ?? [], { key, toward }]);
  };
  const elbowSide = (e) => laneCenter.get(e.to) > laneCenter.get(e.from) ? "top" : "bottom";
  edges.forEach((e, k) => {
    if (e.to === null) return;
    const r = routed.find((t) => t.edge === e);
    if (r) {
      port(e.from, r.fromSide, `${k}:from`, colX[colOf(e.to)] - colX[colOf(e.from)] || 1);
      port(e.to, r.toSide, `${k}:to`, colX[colOf(e.from)] - colX[colOf(e.to)] || -1);
    } else if (!sameLane(e)) port(e.to, elbowSide(e), `${k}:to`, -1e6);
  });
  const portX = (i, side, key) => {
    const list = [...ports.get(`${i}:${side}`)].sort((a, b) => a.toward - b.toward);
    const r = rects[i];
    const hasEnd = ends.some((e) => e.from === i && endSide(e) === side);
    const x0 = hasEnd ? r.x + pillW : r.x;
    const span = r.x + r.w - x0;
    return Math.round(x0 + span * (list.findIndex((p) => p.key === key) + 1) / (list.length + 1));
  };
  const boxes = rects.map((r, i) => ({ ...r, cls: "box", html: boxHtml[i] }));
  const arrows = [];
  const labels = [];
  const label = (e, cx, cy) => {
    const size = labelSize(e);
    if (!size) return;
    const x = Math.min(Math.max(cx - size.w / 2, PAD), width - PAD - size.w);
    labels.push({ x, y: cy - size.h / 2, w: size.w, h: size.h, cls: "answer", html: escapeHtml(e.label) });
  };
  const deferred = [];
  edges.forEach((e, k) => {
    const a = rects[e.from];
    const ay = laneCenter.get(e.from);
    if (e.to === null) {
      const side = endSide(e);
      const size = pillSizes[ends.indexOf(e)];
      const pillX = a.x + 2;
      const x = pillX + size.w / 2;
      const stem = endExtent(e) - size.h;
      const start = side === "bottom" ? a.y + a.h : a.y;
      const tip = side === "bottom" ? start + stem : start - stem;
      arrows.push({ points: [[x, start], [x, tip]] });
      boxes.push({ x: pillX, y: side === "bottom" ? tip : tip - size.h, w: size.w, h: size.h, cls: "pill", html: escapeHtml(e.endText) });
      label(e, x, (start + tip) / 2);
      return;
    }
    const b = rects[e.to];
    const by = laneCenter.get(e.to);
    const r = routed.find((t) => t.edge === e);
    if (r) {
      const x1 = portX(e.from, r.fromSide, `${k}:from`);
      const x2 = portX(e.to, r.toSide, `${k}:to`);
      const y1 = r.fromSide === "bottom" ? a.y + a.h : a.y;
      const y2 = r.toSide === "bottom" ? b.y + b.h : b.y;
      arrows.push({ points: [[x1, y1], [x1, r.y], [x2, r.y], [x2, y2]] });
      deferred.push(() => {
        const size = labelSize(e);
        if (!size) return;
        const lo = Math.min(x1, x2);
        const hi = Math.max(x1, x2);
        const crossing = arrows.flatMap(
          (arrow) => arrow.points.slice(1).flatMap((p, n) => {
            const q = arrow.points[n];
            const vertical = p[0] === q[0] && p[0] !== x1 && p[0] !== x2;
            return vertical && Math.min(p[1], q[1]) < r.y && Math.max(p[1], q[1]) > r.y ? [p[0]] : [];
          })
        );
        const mid = (lo + hi) / 2;
        const half = size.w / 2 + 3;
        const candidates = [mid, ...crossing.flatMap((c) => [c - half, c + half]), lo + half + 6, hi - half - 6];
        const free = candidates.find((c) => c - half >= lo && c + half <= hi && crossing.every((v) => Math.abs(v - c) >= half - 0.5));
        label(e, free ?? mid, r.y);
      });
    } else if (sameLane(e)) {
      arrows.push({ points: [[a.x + a.w, ay], [b.x, by]] });
      label(e, (a.x + a.w + b.x) / 2, ay);
    } else {
      const side = elbowSide(e);
      const x = portX(e.to, side, `${k}:to`);
      const edgeY = side === "top" ? b.y : b.y + b.h;
      arrows.push({ points: [[a.x + a.w, ay], [x, ay], [x, edgeY]] });
      const clear = side === "top" ? a.y + a.h : a.y;
      const from = side === "top" ? Math.max(ay, Math.min(clear, edgeY - 24)) : Math.min(ay, Math.max(clear, edgeY + 24));
      label(e, x, (from + edgeY) / 2);
    }
  });
  deferred.forEach((place2) => place2());
  boxes.push({ x: PAD, y: PAD, w: width - PAD * 2, h: titleSize.h, cls: "title", html: escapeHtml(flow.titulo) });
  return { width, height, back, arrows, boxes, labels, screens: [] };
}
function fitScreenshot(image, crop, maxW, maxH) {
  const c = crop ?? { x: 0, y: 0, ancho: 100, alto: 100 };
  const cw = image.w * c.ancho / 100;
  const ch = image.h * c.alto / 100;
  const scale = Math.min(maxW / cw, maxH / ch);
  return {
    frame: { w: cw * scale, h: ch * scale },
    image: { x: -(image.w * c.x / 100) * scale, y: -(image.h * c.y / 100) * scale, w: image.w * scale, h: image.h * scale }
  };
}
function markRect(frame, image, mark) {
  const pad = 3;
  const x = frame.x + image.x + image.w * mark.x / 100 - pad;
  const y = frame.y + image.y + image.h * mark.y / 100 - pad;
  const w = image.w * mark.ancho / 100 + pad * 2;
  const h = image.h * mark.alto / 100 + pad * 2;
  const x1 = Math.max(x, frame.x + 2);
  const y1 = Math.max(y, frame.y + 2);
  return { x: x1, y: y1, w: Math.min(x + w, frame.x + frame.w - 2) - x1, h: Math.min(y + h, frame.y + frame.h - 2) - y1 };
}
var BADGE_R = 12;
function placeBadge(mark, frame, image, naturalWidth, step, busy) {
  const inner = BADGE_R + 3;
  const outer = BADGE_R + 10;
  const midX = mark.x + mark.w / 2;
  const midY = mark.y + mark.h / 2;
  const spots = [
    [mark.x - inner, mark.y - inner, 0],
    [mark.x + mark.w + inner, mark.y - inner, 0],
    [mark.x - inner, mark.y + mark.h + inner, 0],
    [mark.x + mark.w + inner, mark.y + mark.h + inner, 0],
    [mark.x - inner, midY, 0],
    [mark.x + mark.w + inner, midY, 0],
    [midX, mark.y + mark.h + inner, 0],
    [midX, mark.y - inner, 0],
    [mark.x - outer, mark.y - outer, 0.15],
    [mark.x + mark.w + outer, mark.y - outer, 0.15],
    [mark.x - outer, mark.y + mark.h + outer, 0.15],
    [mark.x + mark.w + outer, mark.y + mark.h + outer, 0.15],
    [mark.x - outer, midY, 0.15],
    [mark.x + mark.w + outer, midY, 0.15],
    [midX, mark.y + mark.h + outer, 0.15],
    [midX, mark.y - outer, 0.15]
  ];
  const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
  const scale = image.w / naturalWidth;
  let best = null;
  for (const [sx, sy, outerPenalty] of spots) {
    const x = clamp(sx, frame.x + BADGE_R, frame.x + frame.w - BADGE_R);
    const y = clamp(sy, frame.y + BADGE_R, frame.y + frame.h - BADGE_R);
    const covered = Math.max(0, Math.min(x + BADGE_R, mark.x + mark.w) - Math.max(x - BADGE_R, mark.x)) * Math.max(0, Math.min(y + BADGE_R, mark.y + mark.h) - Math.max(y - BADGE_R, mark.y));
    const content = busy ? busy(step, (x - frame.x - image.x) / scale, (y - frame.y - image.y) / scale, BADGE_R / scale) : 0;
    const cost = content * 2.5 + covered / (BADGE_R * BADGE_R) + outerPenalty;
    if (!best || cost < best.cost - 5e-3) best = { x, y, cost };
  }
  return { x: best.x, y: best.y };
}
async function layoutScreens(flow, screens, strings, variant, measure, busy) {
  const canvas = CANVAS[variant];
  const width = canvas.width;
  const tall = (s) => s.height * (s.recorte?.alto ?? 100) / (s.width * (s.recorte?.ancho ?? 100)) > 1.2;
  const phones = screens.every(tall);
  const n = flow.pasos.length;
  const perRow = phones ? Math.min(n, 4) : variant === "wide" ? n === 4 ? 2 : 3 : 2;
  const rows = splitRows(n, perRow);
  const gap = 38;
  const cellW = Math.floor((width - PAD * 2 - gap * (perRow - 1)) / perRow);
  const maxImageH = variant === "wide" ? rows.length > 1 ? 232 : 420 : phones ? 380 : 300;
  const heading = `<div class="title">${escapeHtml(flow.titulo)}</div><div class="subtitle">${escapeHtml(strings.image.role)}: <b>${escapeHtml(flow.rol)}</b> \xB7 ${escapeHtml(strings.image.goal)}: <b>${escapeHtml(flow.objetivo)}</b></div>`;
  const headCls = variant === "wide" ? "heading inline" : "heading";
  const captions = flow.pasos.map(
    (p, i) => `<span class="num">${i + 1}</span><div class="caption-text"><div class="action">${escapeHtml(p.accion)}</div><div class="screen">${escapeHtml(strings.image.screen)}: <b>${escapeHtml(p.pantalla)}</b></div></div>`
  );
  const result = `<b>${escapeHtml(strings.image.result)}:</b> ${escapeHtml(flow.resultado)}`;
  const [headSize, resultSize] = await measure([
    { cls: headCls, html: heading, width: width - PAD * 2 },
    { cls: "result", html: result, width: width - PAD * 2 }
  ]);
  const captionSizes = await measure(captions.map((html) => ({ cls: "caption", html, width: cellW })));
  const out = [];
  const boxes = [{ x: PAD, y: PAD, w: width - PAD * 2, h: headSize.h, cls: headCls, html: heading }];
  const arrows = [];
  let y = PAD + headSize.h + 14;
  let previous = null;
  for (const row of rows) {
    const fitted = row.map((i) => fitScreenshot({ w: screens[i].width, h: screens[i].height }, screens[i].recorte, cellW - 4, maxImageH));
    const rowImageH = Math.max(...fitted.map((f) => f.frame.h));
    const rowW = row.length * cellW + (row.length - 1) * gap;
    const left = PAD + Math.floor((width - PAD * 2 - (rows.length > 1 ? perRow * cellW + (perRow - 1) * gap : rowW)) / 2);
    row.forEach((i, c) => {
      const cellX = left + c * (cellW + gap);
      const f = fitted[c];
      const frame = { x: cellX + (cellW - f.frame.w) / 2, y, w: f.frame.w, h: f.frame.h };
      const mark = screens[i].mark ? markRect(frame, f.image, screens[i].mark) : null;
      const badge = mark ? { ...placeBadge(mark, frame, f.image, screens[i].width, i, busy), n: i + 1 } : null;
      out.push({ frame, image: f.image, mark, badge, step: i, ...phones ? { phone: true } : {} });
      boxes.push({ x: cellX, y: y + rowImageH + 8, w: cellW, h: captionSizes[i].h, cls: "caption", html: captions[i] });
      if (c > 0) {
        arrows.push({ points: [[cellX - gap + 4, y + rowImageH / 2], [cellX - 4, y + rowImageH / 2]] });
      } else if (previous) {
        const lane = y - gap / 2 - 2;
        const x = cellX + cellW / 2;
        arrows.push({ points: [[previous.x, previous.bottom + 4], [previous.x, lane], [x, lane], [x, y - 4]] });
      }
      if (c === row.length - 1) {
        previous = { x: cellX + cellW / 2, bottom: y + rowImageH + 8 + captionSizes[i].h };
      }
    });
    y += rowImageH + 8 + Math.max(...row.map((i) => captionSizes[i].h)) + gap;
  }
  y += 14 - gap;
  boxes.push({ x: PAD, y, w: width - PAD * 2, h: resultSize.h, cls: "result", html: result });
  const height = Math.ceil(y + resultSize.h + PAD);
  if (height > canvas.maxHeight) throw new FlowTooTallError(height, canvas.maxHeight);
  return { width, height, back: [], arrows, boxes, labels: [], screens: out };
}

// src/diagrams/flow/render.ts
function flowCss(primaryColor, font) {
  const accent = /^#[0-9a-f]{6}$/i.test(primaryColor) ? primaryColor : "#1F3A5F";
  const family = `${font.replace(/["'<>{};\\]/g, "")}, Calibri, Carlito, "Segoe UI", Arial, Helvetica, sans-serif`;
  return `
*{box-sizing:border-box;margin:0;padding:0}
body{background:#fff;color:#1f2933;font-family:${family};font-size:17px;line-height:1.22;overflow-wrap:anywhere}
#canvas{position:relative;background:#fff;overflow:hidden}
#canvas>div,#canvas>svg{position:absolute}
.title{font-size:23px;font-weight:700}
.subtitle{font-size:17px;margin-top:3px}
.inline .title,.inline .subtitle{display:inline;margin-right:18px}
.lane{border:1px solid #b8c2ce;background:#fff}
.lane.alt{background:#f4f6f9}
.lane-label{background:${tint(accent, 0.13)};border:1px solid #b8c2ce;border-right:3px solid ${accent};display:flex;align-items:center;justify-content:center}
.lane-name{font-weight:700;text-align:center;padding:2px 4px}
.box{border:2px solid ${accent};border-radius:8px;background:#fff;padding:18px 10px 8px;text-align:center}
.box .num{position:absolute;left:-11px;top:-11px}
.num{display:inline-flex;align-items:center;justify-content:center;width:27px;height:27px;border-radius:50%;background:${accent};color:#fff;font-weight:700;border:2px solid #fff;flex:none}
.action{font-weight:700}
.screen{margin-top:3px;font-size:17px;color:#2f3b47}
.question{margin-top:6px;border-top:2px dashed #6b7785;padding-top:5px;font-style:italic;font-weight:700}
.answer{background:#fff;border:1.5px solid #52606d;border-radius:5px;padding:1px 6px;text-align:center;font-weight:700}
.pill{background:#1f2933;color:#fff;border-radius:14px;padding:4px 11px;text-align:center;font-weight:700}
.caption{display:flex;gap:8px;align-items:flex-start}
.caption-text{min-width:0;flex:1}
.result{border:2px solid ${accent};border-left-width:10px;border-radius:6px;padding:9px 14px;background:${tint(accent, 0.07)}}
.footer{font-size:14px;color:#52606d;text-align:right}
.shot{border:2px solid #7b8794;overflow:hidden;background:#fff}
.shot img{position:absolute;display:block}
.shot.phone{border-width:3px;border-radius:16px}
`;
}
var px = (n) => `${Math.round(n * 100) / 100}px`;
var place = (r) => `left:${px(r.x)};top:${px(r.y)};width:${px(r.w)}${r.h === void 0 ? "" : `;height:${px(r.h)}`}`;
function drawingHtml(drawing, images, options) {
  const accent = /^#[0-9a-f]{6}$/i.test(options.primaryColor) ? options.primaryColor : "#1F3A5F";
  const footerH = options.footer ? 26 : 0;
  const height = drawing.height + footerH;
  const piece = (p) => `<div class="${p.cls}" style="${place(p)}">${p.html}</div>`;
  const svg = (body, defs = "") => `<svg width="${drawing.width}" height="${height}" viewBox="0 0 ${drawing.width} ${height}" style="left:0;top:0">${defs}${body}</svg>`;
  const marker = '<defs><marker id="head" viewBox="0 0 10 10" refX="9.5" refY="5" markerWidth="11" markerHeight="11" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0L10 5L0 10z" fill="#1f2933"/></marker></defs>';
  const paths = drawing.arrows.map((a) => `<path d="M${a.points.map((p) => `${p[0]} ${p[1]}`).join(" L")}" fill="none" stroke="#1f2933" stroke-width="2.2" marker-end="url(#head)"/>`).join("");
  const shots = drawing.screens.map(
    (s) => `<div class="shot${s.phone ? " phone" : ""}" style="${place({ x: s.frame.x - (s.phone ? 3 : 2), y: s.frame.y - (s.phone ? 3 : 2), w: s.frame.w + (s.phone ? 6 : 4), h: s.frame.h + (s.phone ? 6 : 4) })}"><img src="${images[s.step]}" alt="" style="${place(s.image)}"></div>`
  ).join("");
  const marks = drawing.screens.map((s) => {
    if (!s.mark) return "";
    const r = `x="${s.mark.x}" y="${s.mark.y}" width="${s.mark.w}" height="${s.mark.h}" rx="5" fill="none"`;
    const badge = s.badge ? `<circle cx="${s.badge.x}" cy="${s.badge.y}" r="12" fill="${accent}" stroke="#fff" stroke-width="2"/><text x="${s.badge.x}" y="${s.badge.y}" text-anchor="middle" dominant-baseline="central" fill="#fff" font-size="16" font-weight="700">${s.badge.n}</text>` : "";
    return `<rect ${r} stroke="#fff" stroke-width="7"/><rect ${r} stroke="${accent}" stroke-width="4"/>${badge}`;
  }).join("");
  const footer = options.footer ? `<div class="footer" style="${place({ x: 16, y: drawing.height, w: drawing.width - 32 })}">${escapeHtml(options.footer)}</div>` : "";
  return `<!doctype html><html><head><meta charset="utf-8"><style>${flowCss(options.primaryColor, options.font)}</style></head><body><div id="canvas" style="width:${drawing.width}px;height:${height}px">` + drawing.back.map(piece).join("") + svg(paths, marker) + drawing.boxes.map(piece).join("") + shots + svg(marks) + drawing.labels.map(piece).join("") + footer + "</div></body></html>";
}
function dataUri(screen) {
  const mime = /\.jpe?g$/i.test(screen.file) ? "image/jpeg" : "image/png";
  return `data:${mime};base64,${fs4.readFileSync(screen.file).toString("base64")}`;
}
function busyness(screens) {
  const images = screens.map((s) => {
    try {
      return PNG2.sync.read(fs4.readFileSync(s.file));
    } catch {
      return null;
    }
  });
  return (step, cx, cy, r) => {
    const png = images[step];
    if (!png) return 0;
    let n = 0;
    let sum = 0;
    let squares = 0;
    const stride = Math.max(1, Math.floor(r / 10));
    for (let y = Math.max(0, Math.round(cy - r)); y < Math.min(png.height, cy + r); y += stride) {
      for (let x = Math.max(0, Math.round(cx - r)); x < Math.min(png.width, cx + r); x += stride) {
        const i = png.width * y + x << 2;
        const grey = (png.data[i] * 299 + png.data[i + 1] * 587 + png.data[i + 2] * 114) / 1e3;
        n++;
        sum += grey;
        squares += grey * grey;
      }
    }
    if (n === 0) return 0;
    return Math.sqrt(Math.max(0, squares / n - (sum / n) ** 2)) / 128;
  };
}
async function renderFlow(browser, sourcePath, outPng, options) {
  const loaded = loadFlow(sourcePath, options.locale);
  const strings = flowStrings(options.locale);
  const variant = options.variant ?? "portrait";
  const context = await browser.newContext({
    deviceScaleFactor: options.scale ?? 2,
    viewport: { width: 1400, height: 900 },
    javaScriptEnabled: true
  });
  try {
    await context.route("**/*", (route) => route.abort());
    const page = await context.newPage();
    const css = flowCss(options.primaryColor, options.font);
    const measure = async (items) => {
      if (items.length === 0) return [];
      const probes = items.map((item) => {
        const style = item.width !== void 0 ? `width:${item.width}px` : `display:inline-block;max-width:${item.maxWidth}px`;
        return `<div><div class="${item.cls}" style="${style}">${item.html}</div></div>`;
      }).join("");
      await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body>${probes}</body></html>`);
      return page.evaluate(() => {
        const doc = globalThis.document;
        return Array.from(doc.body.children, (wrap) => {
          const r = wrap.firstElementChild.getBoundingClientRect();
          return { w: Math.ceil(r.width), h: Math.ceil(r.height) };
        });
      });
    };
    const drawing = loaded.spec.tipo === "roles" ? await layoutRoles(loaded.spec, strings, variant, measure) : await layoutScreens(loaded.spec, loaded.screens, strings, variant, measure, busyness(loaded.screens));
    await page.setContent(drawingHtml(drawing, loaded.screens.map(dataUri), options));
    await page.locator("#canvas").screenshot({ path: outPng, type: "png" });
  } finally {
    await context.close();
  }
}

// src/diagrams/render.ts
var require2 = createRequire(import.meta.url);
var DRAWIO_TIMEOUT_MS = 12e4;
var DRAWIO_BORDER_PX = 10;
var DiagramToolMissingError = class extends Error {
  constructor(tool, message) {
    super(message);
    this.tool = tool;
    this.name = "DiagramToolMissingError";
  }
  tool;
};
function mermaidThemeVariables(opts) {
  const accent = /^#[0-9a-f]{6}$/i.test(opts.primaryColor) ? opts.primaryColor : "#1F3A5F";
  const font = `${opts.font}, Calibri, Carlito, "Segoe UI", Arial, Helvetica, sans-serif`;
  return {
    fontFamily: font,
    fontSize: "15px",
    background: "#ffffff",
    primaryColor: tint(accent, 0.14),
    primaryBorderColor: accent,
    primaryTextColor: "#1f2933",
    secondaryColor: "#f3f5f8",
    secondaryBorderColor: "#8794a3",
    secondaryTextColor: "#1f2933",
    tertiaryColor: "#f8fafc",
    tertiaryBorderColor: "#c4ccd6",
    tertiaryTextColor: "#1f2933",
    lineColor: "#52606d",
    textColor: "#1f2933",
    noteBkgColor: "#fff8e1",
    noteBorderColor: "#e0b84c",
    noteTextColor: "#1f2933",
    actorBkg: tint(accent, 0.1),
    actorBorder: accent,
    actorTextColor: "#1f2933",
    signalColor: "#52606d",
    signalTextColor: "#1f2933",
    labelBoxBkgColor: tint(accent, 0.1),
    labelBoxBorderColor: accent,
    activationBkgColor: tint(accent, 0.25),
    activationBorderColor: accent,
    attributeBackgroundColorOdd: "#ffffff",
    attributeBackgroundColorEven: "#f3f5f8",
    edgeLabelBackground: "#ffffff",
    clusterBkg: "#f8fafc",
    clusterBorder: "#c4ccd6"
  };
}
function resolveMermaidBundle() {
  try {
    return require2.resolve("mermaid/dist/mermaid.min.js");
  } catch {
    const pkgJson = require2.resolve("mermaid/package.json");
    return path4.join(path4.dirname(pkgJson), "dist", "mermaid.min.js");
  }
}
function createDefaultRenderers() {
  let browser = null;
  const getBrowser = async () => {
    if (browser) return browser;
    if (!await chromiumExecutable()) {
      throw new DiagramToolMissingError("chromium", "");
    }
    browser = await launchChromium({ headless: true });
    return browser;
  };
  return {
    async mermaid(source, outPng, options) {
      const b = await getBrowser();
      const context = await b.newContext({
        deviceScaleFactor: DIAGRAM_SCALE,
        viewport: { width: 1600, height: 1e3 }
      });
      try {
        const page = await context.newPage();
        await page.setContent(
          '<!doctype html><html><head><meta charset="utf-8"></head><body style="margin:0;background:#fff"><div id="stage" style="display:inline-block;padding:16px;background:#fff"></div></body></html>'
        );
        await page.addScriptTag({ path: resolveMermaidBundle() });
        const error = await page.evaluate(
          async ({ text, themeVariables }) => {
            const w = globalThis;
            try {
              w.mermaid.initialize({
                startOnLoad: false,
                securityLevel: "strict",
                theme: "base",
                themeVariables,
                fontFamily: themeVariables.fontFamily,
                flowchart: { useMaxWidth: false, htmlLabels: true, curve: "basis", padding: 12 },
                sequence: { useMaxWidth: false, mirrorActors: false },
                er: { useMaxWidth: false },
                state: { useMaxWidth: false },
                class: { useMaxWidth: false },
                gantt: { useMaxWidth: false }
              });
              const { svg } = await w.mermaid.render("handover-diagram", text);
              const stage = w.document.getElementById("stage");
              if (!stage) return "stage missing";
              stage.innerHTML = svg;
              const el = stage.querySelector("svg");
              if (el) el.style.maxWidth = "none";
              return null;
            } catch (err) {
              return err instanceof Error ? err.message : String(err);
            }
          },
          { text: source, themeVariables: mermaidThemeVariables(options) }
        );
        if (error) throw new Error(error);
        await page.locator("#stage").screenshot({ path: outPng, type: "png" });
      } finally {
        await context.close();
      }
    },
    async flow(sourcePath, outPng, options) {
      await renderFlow(await getBrowser(), sourcePath, outPng, options);
    },
    async drawio(sourcePath, outPng) {
      const bin = findDrawioBinary();
      if (!bin) throw new DiagramToolMissingError("drawio", "");
      const args = [
        "-x",
        "-f",
        "png",
        "--scale",
        String(DIAGRAM_SCALE),
        "--border",
        String(DRAWIO_BORDER_PX),
        "-o",
        outPng,
        sourcePath
      ];
      if (process.platform === "linux") args.unshift("--no-sandbox");
      await runTracked(bin, args, { timeoutMs: DRAWIO_TIMEOUT_MS });
      if (!fs5.existsSync(outPng)) {
        throw new Error("draw.io did not produce the output image");
      }
    },
    async close() {
      if (browser) {
        await browser.close().catch(() => void 0);
        browser = null;
      }
    }
  };
}
function locateDrawio(env = process.env, platform = process.platform, exists2 = fs5.existsSync) {
  const override = resolveToolOverride("drawio", env, exists2);
  if (override) return override;
  const names = platform === "win32" ? ["draw.io.exe", "drawio.exe"] : ["draw.io", "drawio"];
  const dirs = (env.PATH ?? env.Path ?? "").split(platform === "win32" ? ";" : ":").filter(Boolean);
  for (const dir of dirs) {
    for (const name of names) {
      const candidate = path4.join(dir, name);
      if (exists2(candidate)) return { bin: candidate, source: "path" };
    }
  }
  const home = homeDir(env);
  const known = [];
  if (platform === "win32") {
    for (const base of [env.ProgramFiles, env["ProgramFiles(x86)"], env.LOCALAPPDATA && path4.join(env.LOCALAPPDATA, "Programs")]) {
      if (base) known.push(path4.join(base, "draw.io", "draw.io.exe"));
    }
    known.push("C:\\Program Files\\draw.io\\draw.io.exe");
  } else if (platform === "darwin") {
    known.push("/Applications/draw.io.app/Contents/MacOS/draw.io", path4.join(home, "Applications", "draw.io.app", "Contents", "MacOS", "draw.io"));
  } else {
    known.push(
      "/opt/drawio/drawio",
      "/opt/draw.io/drawio",
      "/usr/bin/drawio",
      "/snap/bin/drawio",
      path4.join(home, ".local", "bin", "drawio"),
      // Flatpak export wrappers (they run `flatpak run com.jgraph.drawio.desktop`).
      "/var/lib/flatpak/exports/bin/com.jgraph.drawio.desktop",
      path4.join(home, ".local", "share", "flatpak", "exports", "bin", "com.jgraph.drawio.desktop")
    );
  }
  const hit = known.find((p) => exists2(p));
  return hit ? { bin: hit, source: "known" } : { bin: null, source: null };
}
function findDrawioBinary(env = process.env, platform = process.platform, exists2 = fs5.existsSync) {
  return locateDrawio(env, platform, exists2).bin;
}
function tempPngPath(finalPng) {
  return path4.join(path4.dirname(finalPng), `.${path4.basename(finalPng, ".png")}.${process.pid}.${Date.now()}.tmp.png`);
}

// src/diagrams/validate.ts
import fs6 from "fs";
import { PNG as PNG3 } from "pngjs";
var DiagramProblemError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "DiagramProblemError";
  }
};
var XML_MESSAGES = {
  es: {
    entity: () => 'referencia de entidad no v\xE1lida (use &amp; para "&")',
    afterRoot: () => "contenido despu\xE9s del elemento ra\xEDz",
    beforeRoot: () => "texto antes del elemento ra\xEDz",
    comment: () => "comentario sin cerrar",
    cdata: () => "CDATA sin cerrar",
    pi: () => "instrucci\xF3n de procesamiento sin cerrar",
    decl: () => "declaraci\xF3n sin cerrar",
    closeMalformed: () => "etiqueta de cierre mal formada",
    closeOrphan: (n) => `etiqueta de cierre </${n}> sin etiqueta de apertura`,
    closeMismatch: (open, where, found) => `se esperaba </${open}> (abierta en ${where}) y se encontr\xF3 </${found}>`,
    lt: () => '"<" sin nombre de etiqueta (use &lt; para un "<" literal)',
    multiRoot: () => "m\xE1s de un elemento ra\xEDz",
    unclosedTag: (n) => `la etiqueta <${n}> no se cierra`,
    attrSpace: () => "falta un espacio entre atributos o el atributo no es v\xE1lido",
    attrName: () => "nombre de atributo no v\xE1lido",
    attrDup: (a) => `atributo "${a}" repetido`,
    attrNoValue: (a) => `el atributo "${a}" no tiene valor`,
    attrQuote: (a) => `el valor del atributo "${a}" debe ir entre comillas`,
    attrUnclosed: (a) => `el valor del atributo "${a}" no se cierra`,
    attrLt: (a) => `"<" sin escapar dentro del atributo "${a}" (use &lt;; en draw.io un salto de l\xEDnea dentro de value es &lt;br&gt;)`,
    attrEntity: (a) => `referencia de entidad no v\xE1lida en el atributo "${a}" (use &amp; para "&")`,
    noRoot: () => "el documento no tiene elemento ra\xEDz"
  },
  en: {
    entity: () => 'invalid entity reference (use &amp; for "&")',
    afterRoot: () => "content after the root element",
    beforeRoot: () => "text before the root element",
    comment: () => "unterminated comment",
    cdata: () => "unterminated CDATA",
    pi: () => "unterminated processing instruction",
    decl: () => "unterminated declaration",
    closeMalformed: () => "malformed closing tag",
    closeOrphan: (n) => `closing tag </${n}> without an opening tag`,
    closeMismatch: (open, where, found) => `expected </${open}> (opened at ${where}) but found </${found}>`,
    lt: () => '"<" without a tag name (use &lt; for a literal "<")',
    multiRoot: () => "more than one root element",
    unclosedTag: (n) => `tag <${n}> is not closed`,
    attrSpace: () => "missing space between attributes or invalid attribute",
    attrName: () => "invalid attribute name",
    attrDup: (a) => `duplicate attribute "${a}"`,
    attrNoValue: (a) => `attribute "${a}" has no value`,
    attrQuote: (a) => `the value of attribute "${a}" must be quoted`,
    attrUnclosed: (a) => `the value of attribute "${a}" is not closed`,
    attrLt: (a) => `unescaped "<" inside attribute "${a}" (use &lt;; in draw.io a line break inside value is &lt;br&gt;)`,
    attrEntity: (a) => `invalid entity reference in attribute "${a}" (use &amp; for "&")`,
    noRoot: () => "the document has no root element"
  }
};
var NAME_START = /[A-Za-z_:\u00C0-\uFFFF]/;
var NAME_CHAR = /[A-Za-z0-9_:.\-\u00B7\u00C0-\uFFFF]/;
var ENTITY = /^&(?:#\d+|#x[0-9a-fA-F]+|amp|lt|gt|quot|apos);/;
function checkXmlWellFormed(text, locale = "es") {
  const src = text.replace(/^\uFEFF/, "");
  let i = 0;
  const stack = [];
  let rootClosed = false;
  const fail = (key, at = i, ...args) => {
    let l = 1;
    let c = 1;
    for (let k = 0; k < at && k < src.length; k++) {
      if (src[k] === "\n") {
        l++;
        c = 1;
      } else c++;
    }
    return { line: l, column: c, message: XML_MESSAGES[locale][key](...args) };
  };
  const readName = () => {
    const start = i;
    if (i < src.length && NAME_START.test(src[i])) {
      i++;
      while (i < src.length && NAME_CHAR.test(src[i])) i++;
    }
    return src.slice(start, i);
  };
  const skipWs = () => {
    while (i < src.length && /\s/.test(src[i])) i++;
  };
  while (i < src.length) {
    if (src[i] !== "<") {
      const amp = src[i] === "&";
      if (amp && !ENTITY.test(src.slice(i, i + 12))) return fail("entity");
      if (stack.length === 0 && !/\s/.test(src[i])) return fail(rootClosed ? "afterRoot" : "beforeRoot");
      i++;
      continue;
    }
    if (src.startsWith("<!--", i)) {
      const end = src.indexOf("-->", i + 4);
      if (end < 0) return fail("comment");
      i = end + 3;
    } else if (src.startsWith("<![CDATA[", i)) {
      const end = src.indexOf("]]>", i + 9);
      if (end < 0) return fail("cdata");
      i = end + 3;
    } else if (src.startsWith("<?", i)) {
      const end = src.indexOf("?>", i + 2);
      if (end < 0) return fail("pi");
      i = end + 2;
    } else if (src.startsWith("<!", i)) {
      const end = src.indexOf(">", i + 2);
      if (end < 0) return fail("decl");
      i = end + 1;
    } else if (src.startsWith("</", i)) {
      const at = i;
      i += 2;
      const name = readName();
      skipWs();
      if (!name || src[i] !== ">") return fail("closeMalformed", at);
      const open = stack.pop();
      if (!open) return fail("closeOrphan", at, name);
      if (open.name !== name) return fail("closeMismatch", at, open.name, `${open.line}:${open.column}`, name);
      i++;
      if (stack.length === 0) rootClosed = true;
    } else {
      const at = i;
      i++;
      const name = readName();
      if (!name) return fail("lt", at);
      if (stack.length === 0 && rootClosed) return fail("multiRoot", at);
      const seen = /* @__PURE__ */ new Set();
      let selfClosed = false;
      for (; ; ) {
        const hadWs = /\s/.test(src[i] ?? "");
        skipWs();
        if (i >= src.length) return fail("unclosedTag", at, name);
        if (src[i] === ">") {
          i++;
          break;
        }
        if (src[i] === "/" && src[i + 1] === ">") {
          selfClosed = true;
          i += 2;
          break;
        }
        if (!hadWs) return fail("attrSpace");
        const attr = readName();
        if (!attr) return fail("attrName");
        if (seen.has(attr)) return fail("attrDup", i, attr);
        seen.add(attr);
        skipWs();
        if (src[i] !== "=") return fail("attrNoValue", i, attr);
        i++;
        skipWs();
        const quote = src[i];
        if (quote !== '"' && quote !== "'") return fail("attrQuote", i, attr);
        i++;
        for (; ; ) {
          if (i >= src.length) return fail("attrUnclosed", i, attr);
          const ch = src[i];
          if (ch === quote) {
            i++;
            break;
          }
          if (ch === "<") return fail("attrLt", i, attr);
          if (ch === "&" && !ENTITY.test(src.slice(i, i + 12))) return fail("attrEntity", i, attr);
          i++;
        }
      }
      if (!selfClosed) {
        const pos = fail("beforeRoot", at);
        stack.push({ name, line: pos.line, column: pos.column });
      } else if (stack.length === 0) rootClosed = true;
    }
  }
  if (stack.length > 0) {
    const open = stack[stack.length - 1];
    return { line: open.line, column: open.column, message: XML_MESSAGES[locale].unclosedTag(open.name) };
  }
  if (!rootClosed) return { line: 1, column: 1, message: XML_MESSAGES[locale].noRoot() };
  return null;
}
function pngDominantShare(file) {
  let png;
  try {
    png = PNG3.sync.read(fs6.readFileSync(file));
  } catch {
    return null;
  }
  const { width, height, data } = png;
  const counts = /* @__PURE__ */ new Map();
  for (let p = 0; p + 3 < data.length; p += 4) {
    const key = data[p + 3] === 0 ? 0 : (data[p] << 24 | data[p + 1] << 16 | data[p + 2] << 8 | data[p + 3]) >>> 0 || 1;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  let max = 0;
  for (const n of counts.values()) if (n > max) max = n;
  const total = width * height;
  return { share: total > 0 ? max / total : 1, width, height };
}
var BLANK_MIN_PIXELS = 1600;
var BLANK_SHARE = 0.995;
function isBlankPng(file) {
  const info = pngDominantShare(file);
  if (!info || info.width * info.height < BLANK_MIN_PIXELS) return false;
  return info.share > BLANK_SHARE;
}

// src/diagrams/index.ts
function variantOf(doc) {
  return doc.landscape ? "wide" : "portrait";
}
function collectReferencedDiagrams(manualDir, parsed) {
  const out = /* @__PURE__ */ new Set();
  for (const block of parsed.blocks) {
    if (block.type !== "figure") continue;
    for (const img of block.images) {
      const source = resolveFigureSourcePath(manualDir, img.path);
      if (isDiagramSource(source) && fs7.existsSync(source)) out.add(source);
    }
  }
  return [...out];
}
function listDiagramSourcesInDir(manualDir) {
  const dir = path5.join(manualDir, DIAGRAM_DIRNAME);
  if (!fs7.existsSync(dir)) return [];
  return fs7.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isFile() && isDiagramSource(e.name)).map((e) => path5.join(dir, e.name)).sort();
}
function generatedDiagramState(manualDir, rel, content) {
  const source = path5.join(manualDir, rel);
  if (!fs7.existsSync(diagramPngPath(source))) return "missing";
  const meta = readDiagramMeta(source);
  if (!meta) return "stale";
  return meta.sourceSha256 === hashDiagramText(content) ? "fresh" : "stale";
}
async function ensureDiagrams(sources, options) {
  const d = getStrings(options.locale).diagrams;
  const own = options.renderers ? null : createDefaultRenderers();
  const renderers = options.renderers ?? own;
  const outcomes = [];
  try {
    for (const source of sources) {
      const name = options.display ? options.display(source) : path5.basename(source);
      const variant = diagramKind(source) === "flow" ? options.variant ?? "portrait" : "portrait";
      const state = diagramState(source, variant);
      if (state === "fresh" && !options.force) {
        outcomes.push({ source, status: "cached" });
        continue;
      }
      const png = diagramPngPath(source, variant);
      const tmp = tempPngPath(png);
      try {
        const kind = diagramKind(source);
        const hash = hashDiagramSource(source);
        fs7.mkdirSync(path5.dirname(png), { recursive: true });
        if (kind === "mermaid") {
          await renderers.mermaid(fs7.readFileSync(source, "utf8").replace(/\r\n?/g, "\n"), tmp, {
            primaryColor: options.primaryColor ?? "#1F3A5F",
            font: options.font ?? "Calibri"
          });
        } else if (kind === "flow") {
          await renderers.flow(source, tmp, {
            locale: options.locale,
            primaryColor: options.primaryColor ?? "#1F3A5F",
            font: options.font ?? "Calibri",
            variant
          });
        } else {
          const xml = checkXmlWellFormed(fs7.readFileSync(source, "utf8"), options.locale);
          if (xml) throw new DiagramProblemError(d.invalidXml(name, xml.line, xml.column, xml.message));
          await renderers.drawio(source, tmp);
        }
        if (isBlankPng(tmp)) throw new DiagramProblemError(d.blankImage(name));
        fs7.renameSync(tmp, png);
        fs7.writeFileSync(
          diagramMetaPath(source, variant),
          `${JSON.stringify(
            { sourceSha256: hash, renderer: kind === "mermaid" ? "mermaid" : kind === "flow" ? "handover-flow" : "drawio-desktop", scale: DIAGRAM_SCALE },
            null,
            2
          )}
`,
          "utf8"
        );
        outcomes.push({ source, status: "rendered" });
      } catch (err) {
        fs7.rmSync(tmp, { force: true });
        const detail = describeRenderError(err, name, source, options.locale);
        const keep = state === "stale" && !(err instanceof FlowError || err instanceof FlowTooTallError);
        outcomes.push({
          source,
          status: keep ? "stale-used" : "failed",
          message: keep ? d.staleUsed(name, detail) : detail
        });
      }
    }
  } finally {
    if (own) await own.close?.();
  }
  return outcomes;
}
function describeRenderError(err, name, source, locale) {
  const d = getStrings(locale).diagrams;
  const f = flowStrings(locale).errors;
  if (err instanceof FlowError) return `${f.heading(name)}
${err.message}`;
  if (err instanceof FlowTooTallError) return `${f.heading(name)}
  - ${f.tooTall(err.message)}`;
  if (err instanceof DiagramProblemError) return err.message;
  if (err instanceof DiagramToolMissingError) {
    return err.tool === "drawio" ? d.drawioMissing(name) : d.chromiumMissing(name);
  }
  const text = err instanceof Error ? err.message : String(err);
  return d.renderFailed(name, diagramKind(source) === "mermaid" ? "Mermaid" : diagramKind(source) === "flow" ? "Chromium" : "draw.io", text.trim().split("\n").slice(0, 6).join("\n"));
}
function writeGeneratedDiagrams(manualDir, generated) {
  for (const [rel, content] of Object.entries(generated)) {
    const abs = path5.join(manualDir, rel);
    const normalized = content.replace(/\r\n?/g, "\n");
    if (fs7.existsSync(abs) && fs7.readFileSync(abs, "utf8").replace(/\r\n?/g, "\n") === normalized) continue;
    fs7.mkdirSync(path5.dirname(abs), { recursive: true });
    fs7.writeFileSync(abs, normalized, "utf8");
  }
}
function findOrphanedGeneratedDiagrams(manualDir, generated, referenced) {
  const generatedAbs = Object.keys(generated);
  if (generatedAbs.length === 0) return [];
  const keep = new Set([...generatedAbs.map((rel) => path5.join(manualDir, rel)), ...referenced].map((p) => path5.resolve(p)));
  return listDiagramSourcesInDir(manualDir).filter(
    (abs) => /^er-.*\.mmd$/i.test(path5.basename(abs)) && !keep.has(path5.resolve(abs))
  );
}
function removeDiagramFiles(source) {
  for (const file of [source, diagramPngPath(source), diagramMetaPath(source)]) fs7.rmSync(file, { force: true });
}

// src/manual/lint.ts
var REQUIRED_PROCEDURE_KEYS = ["who", "before", "steps", "result", "onError"];
var MANUAL_REL_FILE = "manual-usuario/manual.md";
var CONFIG_REL_FILE = "handover.config.yaml";
function normalizeText(value) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}
function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function headingMatchesAnyRole(heading, normalizedRoleNames) {
  if (normalizedRoleNames.length === 0) {
    return false;
  }
  const normHeading = normalizeText(heading);
  return normalizedRoleNames.some((roleNorm) => {
    const re = new RegExp(`(?:^|[^\\p{L}\\p{N}])${escapeRegExp(roleNorm)}(?:$|[^\\p{L}\\p{N}])`, "u");
    return re.test(normHeading);
  });
}
function normalizeFsPath(p) {
  const resolved = path6.resolve(p);
  return process.platform === "win32" ? resolved.toLowerCase() : resolved;
}
function detectProcedureBlockKey(block, locale) {
  if (block.type !== "paragraph" || block.inlines.length === 0) {
    return void 0;
  }
  const first = block.inlines[0];
  if (first.type !== "bold") {
    return void 0;
  }
  const normalized = normalizeText(first.text).replace(/:$/, "").trim();
  const defs = getStrings(locale).lint.procedureBlocks;
  for (const key of REQUIRED_PROCEDURE_KEYS) {
    if (defs[key].keywords.includes(normalized)) {
      return key;
    }
  }
  return void 0;
}
var SHORT_PROCEDURE_STEPS = 3;
function extractProcedureSections(ast, locale, normalizedRoleNames = []) {
  const procedures = [];
  const blocks = ast.blocks;
  let currentH2;
  let currentH3;
  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    if (block.type !== "heading") {
      continue;
    }
    if (block.level === 2) {
      currentH2 = block.text;
      currentH3 = void 0;
      continue;
    }
    const ancestorHeadings = [];
    if (currentH2) {
      ancestorHeadings.push(currentH2);
    }
    if (block.level === 4 && currentH3) {
      ancestorHeadings.push(currentH3);
    }
    const found = /* @__PURE__ */ new Set();
    let stepCount = 0;
    for (let j = i + 1; j < blocks.length; j++) {
      const inner = blocks[j];
      if (inner.type === "heading") {
        break;
      }
      const key = detectProcedureBlockKey(inner, locale);
      if (key) {
        found.add(key);
      }
      if (inner.type === "list_item" && inner.ordered) {
        stepCount += 1;
      }
    }
    if (found.has("steps")) {
      procedures.push({
        heading: block.text,
        line: block.line,
        foundBlocks: found,
        lookup: block.lookup === true,
        stepCount,
        insideRoleHeading: ancestorHeadings.some((h) => headingMatchesAnyRole(h, normalizedRoleNames))
      });
    }
    if (block.level === 3) {
      currentH3 = block.text;
    }
  }
  return procedures;
}
function countProcedures(ast, locale) {
  return extractProcedureSections(ast, locale).length;
}
function analyzeMandatoryChapters(ast, config) {
  const locale = config?.locale ?? "es";
  const roleCount = config?.app.roles.length ?? 0;
  const defs = getStrings(locale).lint.mandatoryChapters;
  const required = defs.filter((def) => !def.requiresMultipleRoles || roleCount > 1);
  const chapterHeadings = ast.blocks.filter((b) => b.type === "heading" && b.level === 2).map((h) => normalizeText(h.text));
  const present = [];
  const missing = [];
  for (const def of required) {
    const matched = chapterHeadings.some(
      (heading) => def.keywords.some((kw) => heading.includes(kw))
    );
    if (matched) {
      present.push(def);
    } else {
      missing.push(def);
    }
  }
  return { required, present, missing };
}
function listFilesRecursive(rootDir, relPrefix = "") {
  if (!fs8.existsSync(rootDir)) {
    return [];
  }
  const entries = fs8.readdirSync(rootDir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if (entry.name.startsWith(".")) {
      continue;
    }
    const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
    const full = path6.join(rootDir, entry.name);
    if (entry.isDirectory()) {
      files.push(...listFilesRecursive(full, rel));
    } else if (entry.isFile()) {
      files.push(rel);
    }
  }
  return files;
}
function readStaticAllowlist(capturesDir) {
  const staticPath = path6.join(capturesDir, "static.txt");
  const allowed = /* @__PURE__ */ new Set();
  if (!fs8.existsSync(staticPath)) {
    return allowed;
  }
  const raw = fs8.readFileSync(staticPath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const withoutComment = line.replace(/#.*$/, "").trim();
    if (!withoutComment) {
      continue;
    }
    const normalized = withoutComment.replace(/\\/g, "/");
    allowed.add(normalized.toLowerCase());
    allowed.add(path6.posix.basename(normalized).toLowerCase());
  }
  return allowed;
}
function findUnresolvedMarkersOnLine(line) {
  return findMarkers(line).map((m) => m.raw);
}
var MARKER_CODES = { question: "open-question", verify: "pending-verification", unclear: "unresolved-marker" };
var MARKER_CODE_SET = new Set(Object.values(MARKER_CODES));
var isMarkerCode = (code) => MARKER_CODE_SET.has(code);
var TEMPLATE_PLACEHOLDER_RE = /<([^\s<>](?:[^<>\r\n]*[^\s<>])?)>/g;
var AUTOLINK_RE = /^(?:https?:\/\/|mailto:|[^\s@]+@[^\s@]+\.[^\s@]+$)/i;
function collectInlineCodeRanges(line) {
  const ranges = [];
  let i = 0;
  while (i < line.length) {
    if (line[i] !== "`") {
      i++;
      continue;
    }
    let tickEnd = i;
    while (tickEnd < line.length && line[tickEnd] === "`") {
      tickEnd++;
    }
    const tickCount = tickEnd - i;
    let searchFrom = tickEnd;
    let closeIdx = -1;
    while (searchFrom < line.length) {
      const nextTick = line.indexOf("`", searchFrom);
      if (nextTick === -1) break;
      let runEnd = nextTick;
      while (runEnd < line.length && line[runEnd] === "`") {
        runEnd++;
      }
      if (runEnd - nextTick === tickCount) {
        closeIdx = nextTick;
        break;
      }
      searchFrom = runEnd;
    }
    if (closeIdx === -1) {
      i = tickEnd;
      continue;
    }
    ranges.push([i, closeIdx + tickCount]);
    i = closeIdx + tickCount;
  }
  return ranges;
}
function maskInlineCode(line) {
  const ranges = collectInlineCodeRanges(line);
  if (ranges.length === 0) return line;
  let out = "";
  let pos = 0;
  for (const [start, end] of ranges) {
    out += line.slice(pos, start) + "x".repeat(end - start);
    pos = end;
  }
  return out + line.slice(pos);
}
function stripHtmlComments(line, state) {
  let out = "";
  let idx = 0;
  while (idx < line.length) {
    if (state.inComment) {
      const end = line.indexOf("-->", idx);
      if (end === -1) {
        return out;
      }
      state.inComment = false;
      idx = end + 3;
    } else {
      const start = line.indexOf("<!--", idx);
      if (start === -1) {
        out += line.slice(idx);
        break;
      }
      out += line.slice(idx, start);
      state.inComment = true;
      idx = start + 4;
    }
  }
  return out;
}
function findVariablesInInlineCodeOnLine(lineWithoutComments) {
  const found = [];
  let i = 0;
  while (i < lineWithoutComments.length) {
    if (lineWithoutComments[i] !== "`") {
      i++;
      continue;
    }
    let tickEnd = i;
    while (tickEnd < lineWithoutComments.length && lineWithoutComments[tickEnd] === "`") {
      tickEnd++;
    }
    const tickCount = tickEnd - i;
    let searchFrom = tickEnd;
    let closeIdx = -1;
    while (searchFrom < lineWithoutComments.length) {
      const nextTick = lineWithoutComments.indexOf("`", searchFrom);
      if (nextTick === -1) break;
      let runEnd = nextTick;
      while (runEnd < lineWithoutComments.length && lineWithoutComments[runEnd] === "`") {
        runEnd++;
      }
      if (runEnd - nextTick === tickCount) {
        closeIdx = nextTick;
        break;
      }
      searchFrom = runEnd;
    }
    if (closeIdx === -1) {
      i = tickEnd;
      continue;
    }
    const span = lineWithoutComments.slice(tickEnd, closeIdx);
    let j = 0;
    while (j < span.length) {
      if (span[j] === "\\" && span[j + 1] === "{" && span[j + 2] === "{") {
        j += 3;
        continue;
      }
      if (span[j] === "{" && span[j + 1] === "{") {
        const varEnd = span.indexOf("}}", j + 2);
        if (varEnd !== -1) {
          const rawPath = span.slice(j + 2, varEnd).trim();
          if (rawPath.length > 0) {
            found.push(rawPath);
          }
          j = varEnd + 2;
          continue;
        }
      }
      j++;
    }
    i = closeIdx + tickCount;
  }
  return found;
}
function findTemplatePlaceholdersOnLine(lineWithoutComments) {
  const masked = maskInlineCode(lineWithoutComments);
  const matches = [];
  TEMPLATE_PLACEHOLDER_RE.lastIndex = 0;
  let m;
  while ((m = TEMPLATE_PLACEHOLDER_RE.exec(masked)) !== null) {
    const inner = m[1];
    if (AUTOLINK_RE.test(inner)) {
      continue;
    }
    matches.push(lineWithoutComments.slice(m.index, m.index + m[0].length));
  }
  return matches;
}
var OTHER_DOC_NOUN = "(?:informe|acta|documento|reporte|gu[i\xED]a|notas|plan|manual\\s+(?:de|del|t[e\xE9]cnico)|report|document|guide|notes|manual\\s+(?:of|for))";
var OTHER_DOC_AFTER = new RegExp(`^\\s*,?\\s*(?:del|de la|de el|of the|in the)\\s+${OTHER_DOC_NOUN}`, "i");
var OTHER_DOC_BEFORE = new RegExp(`\\b(?:del|de la|en el|en la|of the|in the|from the)\\s+${OTHER_DOC_NOUN}`, "i");
var DOC_CODE = /\b[A-Z]{2,8}(?:-[A-Z0-9]{2,8})*-\d{2,}\b|\{\{\s*docs\./;
function refNamesOtherDocument(line, index, length) {
  let start = index;
  while (start > 0 && !/[.!?]\s/.test(line.slice(start - 1, start + 1))) start--;
  const tail = line.slice(index + length);
  const endRel = tail.search(/[.!?](?:\s|$)/);
  const end = endRel < 0 ? line.length : index + length + endRel;
  const sentence = line.slice(start, end);
  if (DOC_CODE.test(sentence)) return true;
  if (OTHER_DOC_AFTER.test(line.slice(index + length, end))) return true;
  return OTHER_DOC_BEFORE.test(line.slice(start, index));
}
var MAX_FLOWCHART_NODES = 8;
var MAX_ER_ENTITIES = 6;
function mermaidDensity(sourcePath) {
  let text;
  try {
    text = fs8.readFileSync(sourcePath, "utf8");
  } catch {
    return null;
  }
  const lines = text.split(/\r?\n/).map((l) => l.replace(/%%.*$/, "").trim()).filter(Boolean);
  const header = lines.findIndex((l) => /^(flowchart|graph|erDiagram)\b/.test(l));
  if (header < 0) return null;
  const body = lines.slice(header + 1);
  if (/^erDiagram/.test(lines[header])) {
    const names = /* @__PURE__ */ new Set();
    for (const l of body) {
      const rel = /^(\S+)\s+[|}o][|o]?(?:--|\.\.)[|o]?[|o{]\s+(\S+)\s*:/.exec(l);
      if (rel) {
        names.add(rel[1]);
        names.add(rel[2]);
        continue;
      }
      const ent = /^(\w+)(?:\s*\[[^\]]*\])?\s*\{/.exec(l);
      if (ent) names.add(ent[1]);
    }
    return names.size > MAX_ER_ENTITIES ? { kind: "er", count: names.size, max: MAX_ER_ENTITIES } : null;
  }
  const ids = /* @__PURE__ */ new Set();
  for (const raw of body) {
    if (/^(subgraph|end|direction|classDef|class|style|linkStyle|click|accTitle|accDescr)\b/.test(raw)) continue;
    let l = raw.replace(/"[^"]*"/g, '""').replace(/\|[^|]*\|/g, " ");
    let prev;
    do {
      prev = l;
      l = l.replace(/\([^()]*\)|\[[^\[\]]*\]|\{[^{}]*\}/g, "");
    } while (l !== prev);
    l = l.replace(/:::[\w-]+/g, "").replace(/<?[-=.]+>?[ox]?/g, " ");
    for (const m of l.matchAll(/[A-Za-z_][\w]*/g)) ids.add(m[0]);
  }
  return ids.size > MAX_FLOWCHART_NODES ? { kind: "flowchart", count: ids.size, max: MAX_FLOWCHART_NODES } : null;
}
async function lintManual(options) {
  const { dir, ast, markdownText } = options;
  const configDir = path6.resolve(dir);
  const docRelDir = (options.docRelDir ?? "manual-usuario").replace(/\\/g, "/").replace(/\/+$/, "");
  const manualDir = path6.join(configDir, docRelDir);
  const configRelFile = options.configRelFile ?? CONFIG_REL_FILE;
  const docType = options.docType ?? "manual-usuario";
  const defaultFile = options.sourceMap?.[0]?.file ?? (docRelDir === "manual-usuario" ? MANUAL_REL_FILE : `${docRelDir}/manual.md`);
  const loc = (line) => {
    if (options.sourceMap && line !== void 0) {
      const mapped = options.sourceMap[line - 1];
      if (mapped) return mapped;
    }
    return { file: defaultFile, line };
  };
  const errors = [];
  const warnings = [];
  let validConfig;
  let locale = "es";
  if (options.config !== void 0) {
    const parsed = handoverConfigSchema.safeParse(options.config);
    if (parsed.success) {
      validConfig = parsed.data;
      locale = validConfig.locale;
    } else {
      const maybeLocale = typeof options.config === "object" && options.config !== null && "locale" in options.config && options.config.locale === "en" ? "en" : "es";
      locale = maybeLocale;
      const details = parsed.error.issues.map((issue) => `${issue.path.join(".") || "<root>"}: ${issue.message}`).join("; ");
      errors.push({
        code: "invalid-config",
        file: configRelFile,
        message: getStrings(locale).lint.messages.invalidConfig(details)
      });
    }
  } else {
    try {
      validConfig = loadConfig(path6.join(configDir, CONFIG_REL_FILE));
      locale = validConfig.locale;
    } catch (err) {
      const msg = err instanceof ConfigError ? err.message : String(err);
      errors.push({
        code: "invalid-config",
        file: configRelFile,
        message: getStrings(locale).lint.messages.invalidConfig(msg)
      });
    }
  }
  const lintStrings = getStrings(locale).lint;
  for (const problem of ast.problems) {
    warnings.push({
      code: problem.code ?? "parse-warning",
      ...loc(problem.line),
      message: problem.message
    });
  }
  const referencedPaths = /* @__PURE__ */ new Set();
  if (validConfig?.brand.logo) {
    const logoResolved = path6.resolve(configDir, validConfig.brand.logo);
    referencedPaths.add(normalizeFsPath(logoResolved));
    if (!fs8.existsSync(logoResolved)) {
      errors.push({
        code: "missing-image",
        file: configRelFile,
        message: lintStrings.messages.missingLogo(validConfig.brand.logo, configRelFile)
      });
    }
  }
  const figureBlocks = ast.blocks.filter(
    (b) => b.type === "figure"
  );
  const densityChecked = /* @__PURE__ */ new Set();
  for (const fig of figureBlocks) {
    for (const img of fig.images) {
      const resolved = resolveFigureImagePath(manualDir, img.path);
      referencedPaths.add(normalizeFsPath(resolved));
      const figSource = resolveFigureSourcePath(manualDir, img.path);
      if (isFlowSource(figSource) && !fs8.existsSync(figSource)) {
        errors.push({ code: "missing-image", ...loc(fig.line), message: lintStrings.messages.missingImage(img.path) });
        continue;
      }
      if (isDiagramSource(figSource) && (fig.generated || fs8.existsSync(figSource))) {
        if (!fig.generated && figSource.toLowerCase().endsWith(".mmd") && !densityChecked.has(figSource)) {
          densityChecked.add(figSource);
          const density = mermaidDensity(figSource);
          if (density) {
            warnings.push({
              code: "diagram-too-dense",
              ...loc(fig.line),
              message: lintStrings.messages.diagramTooDense(img.path, density.kind, density.count, density.max)
            });
          }
        }
        continue;
      }
      if (fs8.existsSync(resolved) && !isInside(configDir, resolved)) {
        warnings.push({ code: "image-outside-package", ...loc(fig.line), message: lintStrings.messages.imageOutsidePackage(img.path) });
      }
      if (!fs8.existsSync(resolved)) {
        errors.push({
          code: "missing-image",
          ...loc(fig.line),
          message: lintStrings.messages.missingImage(img.path)
        });
      }
    }
  }
  const flowErrors = flowStrings(locale).errors;
  const captures = /* @__PURE__ */ new Set();
  for (const source of listDiagramSourcesInDir(manualDir).filter(isFlowSource)) flowCaptures(source).forEach((c) => captures.add(c));
  for (const figure of flowFigures(manualDir, ast)) {
    if (!fs8.existsSync(figure.source)) continue;
    flowCaptures(figure.source).forEach((c) => captures.add(c));
    if (!isInside(configDir, figure.source)) {
      errors.push({ code: "flow-invalid", ...loc(figure.line), message: flowErrors.outsidePackage(figure.path) });
      continue;
    }
    try {
      for (const screen of loadFlow(figure.source, locale).screens) {
        if (screen.markOutdated) {
          warnings.push({ code: "flow-mark-outdated", ...loc(figure.line), message: lintStrings.messages.flowMarkOutdated(screen.captura) });
        }
      }
    } catch (err) {
      if (!(err instanceof FlowError)) throw err;
      errors.push({ code: "flow-invalid", ...loc(figure.line), message: `${flowErrors.heading(figure.path)}
${err.message}` });
      continue;
    }
    const steps = countFlowSteps(figure.source, locale) ?? 0;
    const at = ast.blocks.findIndex((b) => b.type === "figure" && b.line === figure.line);
    const nearby = sectionBlocks(ast.blocks, at);
    const listed = (docType === "guia-visual" ? ast.blocks : nearby).some((b) => b.type === "table" && b.flow === figure.source);
    const written = listed || nearby.some((b) => b.type === "table" && b.rows.length >= steps) || nearby.filter((b) => b.type === "list_item" && b.ordered).length >= steps;
    if (!written) {
      warnings.push({ code: "flow-without-text", ...loc(figure.line), message: lintStrings.messages.flowWithoutText(figure.path) });
    }
  }
  for (const capture of captures) referencedPaths.add(normalizeFsPath(capture));
  for (const n of ast.notices ?? []) {
    warnings.push({ code: n.code, ...loc(n.line), message: n.message });
  }
  for (const block of ast.blocks) {
    if (block.type === "table" && (!block.caption || !block.caption.trim())) {
      errors.push({
        code: "table-missing-caption",
        ...loc(block.line),
        message: lintStrings.messages.tableMissingCaption()
      });
    }
  }
  const normalizedRoleNames = [
    ...new Set(
      (validConfig?.app.roles ?? []).flatMap((r) => [normalizeText(r.name), normalizeText(r.id)]).filter((value) => value.length > 0)
    )
  ];
  const procedures = extractProcedureSections(ast, locale, normalizedRoleNames);
  const whoOptional = validConfig?.internal === true || validConfig !== void 0 && validConfig.app.roles.length === 1;
  for (const proc of procedures) {
    const missingLabels = [];
    for (const key of REQUIRED_PROCEDURE_KEYS) {
      if (key === "who" && (proc.insideRoleHeading || whoOptional)) {
        continue;
      }
      const short2 = proc.stepCount > 0 && proc.stepCount <= SHORT_PROCEDURE_STEPS;
      if ((proc.lookup || short2) && key !== "who" && key !== "steps" && key !== "result") {
        continue;
      }
      if (proc.lookup && key === "who") {
        continue;
      }
      if (!proc.foundBlocks.has(key)) {
        missingLabels.push(lintStrings.procedureBlocks[key].label);
      }
    }
    if (missingLabels.length > 0) {
      warnings.push({
        code: "procedure-missing-block",
        ...loc(proc.line),
        message: lintStrings.messages.procedureMissingBlocks(proc.heading, missingLabels)
      });
    }
  }
  const assetsDir = path6.join(manualDir, "assets");
  const assetFiles = listFilesRecursive(assetsDir);
  const usedElsewhere = assetFiles.length > 0 ? imagesUsedBySiblings(manualDir) : /* @__PURE__ */ new Set();
  for (const relAsset of assetFiles) {
    if (relAsset.endsWith(".mark.json")) continue;
    const absAsset = path6.resolve(assetsDir, relAsset);
    if (!referencedPaths.has(normalizeFsPath(absAsset)) && !usedElsewhere.has(normalizeImagePath(absAsset))) {
      warnings.push({
        code: "orphan-image",
        file: `${docRelDir}/assets/${relAsset}`,
        message: lintStrings.messages.orphanImage(relAsset)
      });
    }
  }
  const ownAssets = path6.join(manualDir, "assets");
  const shown = [
    ...figureBlocks,
    ...flowFigures(manualDir, ast).map((figure) => ({
      line: figure.line,
      images: flowCaptures(figure.source).filter((c) => isInside(ownAssets, c)).map((c) => ({ path: path6.relative(manualDir, c).replace(/\\/g, "/") }))
    }))
  ];
  const recipesByDir = /* @__PURE__ */ new Map();
  const recipesOf = async (dir2) => {
    if (!recipesByDir.has(dir2)) {
      const capturesDir = path6.join(dir2, "captures");
      let found = null;
      if (fs8.existsSync(capturesDir) && fs8.statSync(capturesDir).isDirectory()) {
        try {
          const shots = await listRecipeShots(dir2, locale);
          found = { shots: new Set(shots.map((s) => s.toLowerCase())), allowed: readStaticAllowlist(capturesDir) };
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          if (dir2 === manualDir) {
            warnings.push({
              code: "invalid-capture-recipe",
              file: `${docRelDir}/captures`,
              message: lintStrings.messages.invalidCaptureRecipe(msg)
            });
          }
        }
      }
      recipesByDir.set(dir2, found);
    }
    return recipesByDir.get(dir2);
  };
  await recipesOf(manualDir);
  for (const fig of shown) {
    for (const img of fig.images) {
      const normalizedPath = img.path.replace(/\\/g, "/").toLowerCase();
      if (isDiagramSource(normalizedPath)) continue;
      const abs = resolveFigureImagePath(manualDir, img.path);
      const owner = isInside(manualDir, abs) || !fs8.existsSync(abs) ? manualDir : assetOwnerDir(abs) ?? manualDir;
      const recipes = await recipesOf(owner);
      if (!recipes) continue;
      const base = path6.posix.basename(normalizedPath);
      const stem = path6.posix.basename(normalizedPath, path6.posix.extname(normalizedPath));
      const hasRecipe = recipes.shots.has(stem) || recipes.shots.has(base);
      const ownerRelative = path6.relative(owner, abs).replace(/\\/g, "/").toLowerCase();
      const isStatic = recipes.allowed.has(base) || recipes.allowed.has(normalizedPath) || recipes.allowed.has(ownerRelative);
      if (!hasRecipe && !isStatic) {
        warnings.push({
          code: "image-missing-recipe",
          ...loc(fig.line),
          message: lintStrings.messages.imageMissingRecipe(img.path)
        });
      }
    }
  }
  const HEADING_NUM_RE = /^(\d+(?:\.\d+)*)\.?\s+(.*)$/;
  const headingTargets = /* @__PURE__ */ new Map();
  const seenHeadingNums = /* @__PURE__ */ new Map();
  const lastChildByParent = /* @__PURE__ */ new Map();
  let currentL2;
  let currentL3;
  for (const block of ast.blocks) {
    if (block.type !== "heading") {
      continue;
    }
    const match = HEADING_NUM_RE.exec(block.text.trim());
    if (!match) {
      if (block.level === 2) {
        currentL2 = void 0;
        currentL3 = void 0;
      } else if (block.level === 3) {
        currentL3 = void 0;
      }
      continue;
    }
    const numStr = match[1];
    const parts = numStr.split(".").map((p) => Number.parseInt(p, 10));
    if (!headingTargets.has(numStr)) {
      headingTargets.set(numStr, block.text.trim());
    }
    const firstLine = seenHeadingNums.get(numStr);
    if (firstLine !== void 0) {
      const firstLoc = options.sourceMap ? loc(firstLine) : void 0;
      const firstRef = firstLoc && firstLoc.line !== void 0 ? `${firstLoc.file}:${firstLoc.line}` : firstLine;
      warnings.push({
        code: "heading-numbering",
        ...loc(block.line),
        message: lintStrings.messages.headingNumberingDuplicate(numStr, firstRef)
      });
      continue;
    }
    seenHeadingNums.set(numStr, block.line);
    let parentMismatch = false;
    if (block.level === 3 && currentL2 !== void 0 && parts.length >= 2 && String(parts[0]) !== currentL2) {
      warnings.push({
        code: "heading-numbering",
        ...loc(block.line),
        message: lintStrings.messages.headingNumberingParentMismatch(numStr, currentL2)
      });
      parentMismatch = true;
    } else if (block.level === 4) {
      if (currentL3 !== void 0 && parts.length >= 3 && `${parts[0]}.${parts[1]}` !== currentL3) {
        warnings.push({
          code: "heading-numbering",
          ...loc(block.line),
          message: lintStrings.messages.headingNumberingParentMismatch(numStr, currentL3)
        });
        parentMismatch = true;
      } else if (currentL3 === void 0 && currentL2 !== void 0 && parts.length >= 2 && String(parts[0]) !== currentL2) {
        warnings.push({
          code: "heading-numbering",
          ...loc(block.line),
          message: lintStrings.messages.headingNumberingParentMismatch(numStr, currentL2)
        });
        parentMismatch = true;
      }
    }
    if (!parentMismatch) {
      const parentKey = parts.length === 1 ? "" : parts.slice(0, -1).join(".");
      const lastSeg = parts[parts.length - 1];
      const prevSeg = lastChildByParent.get(parentKey) ?? 0;
      const expectedSeg = prevSeg + 1;
      if (lastSeg !== expectedSeg) {
        const expectedNum = parentKey ? `${parentKey}.${expectedSeg}` : String(expectedSeg);
        warnings.push({
          code: "heading-numbering",
          ...loc(block.line),
          message: lintStrings.messages.headingNumberingSkipped(numStr, expectedNum)
        });
      }
      lastChildByParent.set(parentKey, lastSeg);
    }
    if (block.level === 2) {
      currentL2 = numStr;
      currentL3 = void 0;
    } else if (block.level === 3) {
      currentL3 = numStr;
    }
  }
  const captionedTables = ast.blocks.filter(
    (b) => b.type === "table" && Boolean(b.caption && b.caption.trim())
  );
  const lines = markdownText.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
  const crossRefRe = new RegExp(
    `\\b(${lintStrings.crossRefKeywords.join("|")})\\s+(\\d+(?:\\.\\d+)*)\\b`,
    "gi"
  );
  const references = [];
  const commentState = { inComment: false };
  const markerCommentState = { inComment: false };
  const anchors = new Set(ast.blocks.flatMap((b) => b.type === "heading" && b.anchor ? [b.anchor] : []));
  let codeFenceChar = null;
  let codeFenceLen = 0;
  for (let i = 0; i < lines.length; i++) {
    const lineNum = i + 1;
    const raw = lines[i];
    const trimmed = raw.trim();
    for (const marker of findMarkers(codeFenceChar ? raw : stripHtmlComments(raw, markerCommentState))) {
      const m2 = lintStrings.messages;
      warnings.push({
        code: MARKER_CODES[marker.kind],
        ...loc(lineNum),
        message: marker.kind === "question" ? m2.openQuestion(marker.text) : marker.kind === "verify" ? m2.pendingVerification(marker.text) : m2.unresolvedMarker(marker.raw)
      });
    }
    const fenceMatch = /^(`{3,}|~{3,})/.exec(trimmed);
    if (fenceMatch) {
      const marker = fenceMatch[1];
      if (!codeFenceChar) {
        codeFenceChar = marker[0];
        codeFenceLen = marker.length;
      } else if (marker[0] === codeFenceChar && marker.length >= codeFenceLen && new RegExp(`^${codeFenceChar}{${codeFenceLen},}\\s*$`).test(trimmed)) {
        codeFenceChar = null;
        codeFenceLen = 0;
      }
      continue;
    }
    if (codeFenceChar) {
      continue;
    }
    const withoutComments = stripHtmlComments(raw, commentState);
    if (!withoutComments.trim()) {
      continue;
    }
    for (const [, anchor] of withoutComments.replace(/`[^`]*`/g, "").matchAll(/\]\(#([^)\s]+)\)/g)) {
      if (anchors.has(anchor)) continue;
      warnings.push({
        code: "broken-anchor",
        ...loc(lineNum),
        message: lintStrings.messages.brokenAnchor(anchor)
      });
    }
    for (const varPath of findVariablesInInlineCodeOnLine(withoutComments)) {
      warnings.push({
        code: "variable-in-code",
        ...loc(lineNum),
        message: lintStrings.messages.variableInCode(varPath)
      });
    }
    for (const placeholder of findTemplatePlaceholdersOnLine(withoutComments)) {
      warnings.push({
        code: "template-placeholder",
        ...loc(lineNum),
        message: lintStrings.messages.templatePlaceholder(placeholder)
      });
    }
    if (/^#{1,6}\s/.test(trimmed)) {
      continue;
    }
    crossRefRe.lastIndex = 0;
    let m;
    while ((m = crossRefRe.exec(withoutComments)) !== null) {
      const fullRef = m[0];
      if (refNamesOtherDocument(withoutComments, m.index, fullRef.length)) continue;
      const kwNorm = normalizeText(m[1]);
      const numStr = m[2];
      let kind;
      if (kwNorm === "tabla" || kwNorm === "table") {
        kind = "table";
      } else if (kwNorm === "figura" || kwNorm === "figure") {
        kind = "figure";
      } else if (kwNorm === "capitulo" || kwNorm === "chapter") {
        kind = "chapter";
      } else {
        kind = "section";
      }
      let target;
      if (kind === "table") {
        const idx = /^\d+$/.test(numStr) ? Number.parseInt(numStr, 10) : -1;
        if (idx >= 1 && idx <= captionedTables.length) {
          target = captionedTables[idx - 1].caption;
        } else {
          warnings.push({
            code: "broken-reference",
            ...loc(lineNum),
            message: lintStrings.messages.brokenReferenceTable(fullRef, captionedTables.length)
          });
        }
      } else if (kind === "figure") {
        const idx = /^\d+$/.test(numStr) ? Number.parseInt(numStr, 10) : -1;
        if (idx >= 1 && idx <= figureBlocks.length) {
          target = figureBlocks[idx - 1].caption || figureBlocks[idx - 1].path;
        } else {
          warnings.push({
            code: "broken-reference",
            ...loc(lineNum),
            message: lintStrings.messages.brokenReferenceFigure(fullRef, figureBlocks.length)
          });
        }
      } else {
        const resolvedHeading = headingTargets.get(numStr);
        if (resolvedHeading) {
          target = resolvedHeading;
        } else {
          warnings.push({
            code: "broken-reference",
            ...loc(lineNum),
            message: lintStrings.messages.brokenReferenceSection(fullRef)
          });
        }
      }
      const refLoc = loc(lineNum);
      references.push({
        file: refLoc.file,
        line: refLoc.line ?? lineNum,
        raw: fullRef,
        kind,
        number: numStr,
        target
      });
    }
  }
  if (docType === "manual-usuario") {
    const chapterAnalysis = analyzeMandatoryChapters(ast, validConfig);
    for (const missing of chapterAnalysis.missing) {
      warnings.push({
        code: "missing-mandatory-chapter",
        file: defaultFile,
        message: lintStrings.messages.missingMandatoryChapter(missing.label)
      });
    }
  }
  return { errors, warnings, references };
}
var GROUPED_WARNING_CODES = /* @__PURE__ */ new Set(["template-placeholder", ...Object.values(MARKER_CODES)]);
function groupKeyOf(issue) {
  const file = issue.file ?? "";
  if (isMarkerCode(issue.code)) {
    const m = /^(documents\/[^/]+)\//.exec(file.replace(/\\/g, "/"));
    if (m) return `${m[1]}\0${issue.code}`;
  }
  return `${file}\0${issue.code}`;
}
function extractQuotedToken(message) {
  const match = /: "(.+)"\. (?:Reemplácelo|Replace|Complételo|Resolve)/.exec(message);
  return match ? match[1] : message;
}
function groupNoisyWarnings(issues, locale) {
  const lintMessages = getStrings(locale).lint.messages;
  const groups = /* @__PURE__ */ new Map();
  for (const issue of issues) {
    if (issue.level === "error" || !GROUPED_WARNING_CODES.has(issue.code) || !issue.file) {
      continue;
    }
    const key = groupKeyOf(issue);
    const list = groups.get(key);
    if (list) {
      list.push(issue);
    } else {
      groups.set(key, [issue]);
    }
  }
  const emitted = /* @__PURE__ */ new Set();
  const out = [];
  for (const issue of issues) {
    if (issue.level === "error" || !GROUPED_WARNING_CODES.has(issue.code) || !issue.file) {
      out.push(issue);
      continue;
    }
    const key = groupKeyOf(issue);
    const list = groups.get(key);
    if (list.length <= 1) {
      out.push(issue);
      continue;
    }
    if (emitted.has(key)) {
      continue;
    }
    emitted.add(key);
    const isMarker = isMarkerCode(issue.code);
    const base = isMarker ? 5 : 3;
    const files = [...new Set(list.map((l) => l.file))];
    const first3 = list.slice(0, list.length === base + 1 ? list.length : base).map((item) => {
      const example = lintMessages.lineExample(item.line, extractQuotedToken(item.message));
      return files.length > 1 ? `${item.file}: ${example}` : example;
    });
    const body = issue.code === "template-placeholder" ? lintMessages.groupedTemplatePlaceholders(list.length, first3) : issue.code === MARKER_CODES.question ? lintMessages.groupedOpenQuestions(list.length, first3) : issue.code === MARKER_CODES.verify ? lintMessages.groupedPendingVerifications(list.length, first3) : lintMessages.groupedUnresolvedMarkers(list.length, first3);
    const prefixMatch = /^(\[[^\]]+\]\s+)/.exec(issue.message);
    const grouped = { ...issue, message: prefixMatch ? `${prefixMatch[1]}${body}` : body };
    delete grouped.line;
    if (files.length > 1) grouped.file = [files[0], ...files.slice(1).map((f) => f.slice(f.lastIndexOf("/") + 1))].join(", ");
    out.push(grouped);
  }
  return out;
}

// src/delivery-gaps.ts
var COVER_FIELDS = ["client.organization", "provider.name", "dates.delivery", "approver.name", "approver.role", "product.name"].map((f) => `delivery.${f}`);
function sourceLine(pkgDir, at) {
  if (!at.file || at.line === void 0) return null;
  try {
    return fs9.readFileSync(path7.join(pkgDir, at.file), "utf8").split(/\r?\n/)[at.line - 1] ?? "";
  } catch {
    return null;
  }
}
var cites = (line, field) => new RegExp(String.raw`\{\{\s*${field.replace(/^delivery\./, "").replace(/[.[\]]/g, "\\$&")}\s*\}\}`).test(line);
function originOfWarning(pkg, warning, holes) {
  const locale = pkg.config.locale;
  if (warning.code === "template-placeholder") {
    const same2 = holes.filter((h) => warning.message.includes(`"${h.placeholder}"`));
    if (same2.length === 0) return null;
    const line = sourceLine(pkg.dir, warning) ?? "";
    if (same2.some((h) => line.includes(h.placeholder))) return null;
    const cited = same2.filter((h) => cites(line, h.field));
    return { kind: "delivery", fields: [...new Set((cited.length ? cited : same2).map((h) => h.field))] };
  }
  if (warning.code !== MARKER_CODES.question) return null;
  const strings = getStrings(locale);
  const printed = (question) => warning.message === strings.lint.messages.openQuestion(question) && !(sourceLine(pkg.dir, warning) ?? "").includes(question);
  const datum = undecidedDeliveryData(pkg.manifest?.delivery).find((key) => printed(strings.plan.deliveryQuestions[key]));
  if (datum) return { kind: "delivery", fields: [`delivery.${datum}`] };
  const { questions } = planWords(locale, pkg.manifest?.delivery.internal);
  const planned = Object.keys(questions).find((key) => printed(questions[key]));
  return planned ? { kind: "plan", part: planned.split(".")[0] } : null;
}
function coverGaps(pkg, cover, holes) {
  const text = [pkg.config.organization, cover.subtitle, ...cover.metadata.map((m) => m.value)].join("\n");
  const internal = pkg.manifest?.delivery.internal === true;
  const fields = internal ? COVER_FIELDS.filter((f) => !/^delivery\.(client|approver)\./.test(f)) : COVER_FIELDS;
  return [...new Set(holes.filter((h) => fields.includes(h.field) && text.includes(h.placeholder)).map((h) => h.field))];
}

// src/scaffold.ts
import fs10 from "fs";
import path8 from "path";
import { fileURLToPath } from "url";
var EXAMPLE_LOGIN_RECIPE = `// Receta especial de inicio de sesi\xF3n para handover recapture.
// Firma requerida: export async function login(page, { user, password })
// Las credenciales llegan desde las variables de entorno definidas en handover.yaml.
// Si la aplicaci\xF3n no requiere inicio de sesi\xF3n (recetas sin "role", o rol sin userEnv/passwordEnv),
// este archivo no es necesario.
//
// EJEMPLO A ADAPTAR: la ruta, las etiquetas y el bot\xF3n son inventados. C\xE1mbielos por los de la
// pantalla de acceso real y borre la l\xEDnea "throw" de abajo.
export async function login(page, { user, password }) {
  throw new Error('Adapte _login.capture.mjs a la pantalla de acceso real');
  await page.goto('/login');
  await page.getByLabel('Usuario').fill(user);
  await page.getByLabel('Contrase\xF1a').fill(password);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await page.waitForLoadState('networkidle');
}
`;
var EXAMPLE_CAPTURE_RECIPE = `// Ejemplo de receta de captura para handover recapture.
// Este archivo termina en .example, por lo que handover recapture y lint lo ignoran.
// Copie o renombre este archivo a "<modulo>.capture.mjs" para activarlo.
//
// Si usa "role" y ese rol define userEnv y passwordEnv en handover.yaml,
// handover recapture ejecuta primero login(page, { user, password }) desde _login.capture.mjs.
// Si la aplicaci\xF3n no tiene login, omita "role" (o defina un rol sin userEnv/passwordEnv).
export default {
  // Opcional: id del rol en config.app.roles. Omita esta l\xEDnea para capturas sin sesi\xF3n.
  role: 'admin',
  shots: [
    {
      // Nombre del archivo de salida: documents/manual-usuario/assets/admin-panel.png
      name: 'admin-panel',
      // Ruta relativa a app.baseUrl
      path: '/dashboard',
      // Opcional: acciones antes de la captura (abrir men\xFA, pesta\xF1a, filtro, etc.)
      async before(page) {
        await page.getByRole('button', { name: 'Mes' }).click();
      },
      // Opcional: espera adicional (ms) tras before() y networkidle (por defecto: 300)
      waitMs: 500,
    },
    {
      name: 'admin-filtro-detalle',
      path: '/dashboard',
      // Opcional: recorte por locator de Playwright (NO use { x, y, width, height } ni string)
      clip: { locator: '[role="listbox"]', padding: 16 },
      // Opcional: selectores CSS/Playwright para ocultar datos sensibles
      mask: ['.dato-sensible'],
      // Opcional: captura de p\xE1gina completa (por defecto: false)
      // fullPage: false,
      // Opcional: 'movil' emula un tel\xE9fono; 'computadora' usa app.viewport. Sin decirlo vale la vista del manual.
      // device: 'movil',
    },
  ],
};
`;
var HANDOVER_GITIGNORE = `documents/*/dist/
`;
var EXAMPLE_STATIC_TXT = `# Lista de im\xE1genes est\xE1ticas (diagramas, logos, etc.) que no tienen receta en captures/.
# Un nombre de archivo por l\xEDnea; las l\xEDneas que comienzan con # se ignoran.
# logo.png
# diagrama-flujo.png
`;
function resolveTemplateDir(type) {
  const here = path8.dirname(fileURLToPath(import.meta.url));
  return path8.resolve(here, "..", "templates", type);
}
var DEPLOYMENT_VARIANTS = ["servidor", "movil"];
function templateDirsFor(type) {
  if (type !== "manual-despliegue") return [{ dir: resolveTemplateDir(type) }];
  return [
    { variant: "servidor", dir: resolveTemplateDir(type) },
    { variant: "movil", dir: resolveTemplateDir(`${type}-movil`) }
  ];
}
function readMarkdownSet(dir) {
  const files = /* @__PURE__ */ new Map();
  try {
    for (const entry of fs10.readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.toLowerCase().endsWith(".md")) continue;
      files.set(entry.name, fs10.readFileSync(path8.join(dir, entry.name), "utf8").replace(/\r\n?/g, "\n"));
    }
  } catch {
  }
  return files;
}
function isUntouchedTemplate(docDir, type) {
  const own = readMarkdownSet(docDir);
  if (own.size === 0) return false;
  return templateDirsFor(type).some(({ dir }) => {
    const template = readMarkdownSet(dir);
    return [...own].every(([name, text]) => template.get(name) === text);
  });
}
var TEMPLATE_SHARE = 0.85;
function looksLikeTemplate(docDir, type) {
  const own = readMarkdownSet(docDir);
  if (own.size === 0) return true;
  const linesOf = (files) => [...files.values()].flatMap((text) => text.split("\n")).map((line) => line.trim()).filter((line) => line !== "");
  const lines = linesOf(own);
  return templateDirsFor(type).some(({ dir }) => {
    const template = readMarkdownSet(dir);
    const known = new Set(linesOf(template));
    const shared = lines.filter((line) => known.has(line)).length;
    if (shared < known.size * TEMPLATE_SHARE || shared < lines.length * TEMPLATE_SHARE) return false;
    const holes = placeholdersOf(template);
    return holes === 0 || placeholdersOf(own) * 2 > holes;
  });
}
function placeholdersOf(files) {
  return [...files.values()].flatMap((text) => text.replace(/<!--[\s\S]*?-->/g, "").split("\n")).reduce((n, line) => n + findTemplatePlaceholdersOnLine(line).length, 0);
}
function variantOfFiles(docDir) {
  const own = [...readMarkdownSet(docDir).keys()];
  let best = { count: 0 };
  for (const { variant, dir } of templateDirsFor("manual-despliegue")) {
    const names = readMarkdownSet(dir);
    const count2 = own.filter((name) => name !== "00-portada.md" && names.has(name)).length;
    if (count2 > best.count) best = { variant, count: count2 };
  }
  return best.variant;
}
function resolveTemplateManualPath(override) {
  if (override) {
    return path8.resolve(override);
  }
  return path8.join(resolveTemplateDir("manual-usuario"), "manual.md");
}
function copyDirNoOverwrite(srcDir, destDir, cli, io) {
  let created = 0;
  let skipped = 0;
  fs10.mkdirSync(destDir, { recursive: true });
  for (const entry of fs10.readdirSync(srcDir, { withFileTypes: true })) {
    const srcPath = path8.join(srcDir, entry.name);
    const destPath = path8.join(destDir, entry.name);
    if (entry.isDirectory()) {
      const sub = copyDirNoOverwrite(srcPath, destPath, cli, io);
      created += sub.created;
      skipped += sub.skipped;
    } else if (entry.isFile()) {
      if (fs10.existsSync(destPath)) {
        io.log(cli.initSkipped(destPath));
        skipped++;
      } else {
        fs10.copyFileSync(srcPath, destPath);
        io.log(cli.initCreated(destPath));
        created++;
      }
    }
  }
  return { created, skipped };
}
function buildMinimalSkeleton(type, locale) {
  const strings = getStrings(locale);
  const title = DOCUMENT_CATALOG[type].titles[locale];
  const { purpose, contents, references } = strings.newSkeleton;
  return `# ${title}
# {{product.name}}

[[TOC]]

## 1. ${purpose.title}

<!-- ${purpose.guide} -->

## 2. ${contents.title}

<!-- ${contents.guide} -->

## 3. ${references.title}

<!-- ${references.guide} -->

${references.block}
`;
}
function manualCaptureFiles(capturesDir) {
  return [
    { target: path8.join(capturesDir, "_login.capture.mjs"), content: EXAMPLE_LOGIN_RECIPE },
    { target: path8.join(capturesDir, "ejemplo.capture.mjs.example"), content: EXAMPLE_CAPTURE_RECIPE },
    { target: path8.join(capturesDir, "static.txt"), content: EXAMPLE_STATIC_TXT }
  ];
}
function setCoverTitle(docDir, previous, title) {
  const file = path8.join(docDir, "manual.md");
  if (previous === title || !fs10.existsSync(file)) return false;
  const text = fs10.readFileSync(file, "utf8");
  const first = /^# (.*?)(\r?)$/m.exec(text);
  if (!first || first[1].trim().toLowerCase() !== previous.toLowerCase()) return false;
  fs10.writeFileSync(file, text.slice(0, first.index) + `# ${title}${first[2]}` + text.slice(first.index + first[0].length), "utf8");
  return true;
}
function scaffoldPackage(options) {
  const { configDir, manifest, io } = options;
  const userManual = options.userManual ?? true;
  const cli = getStrings(options.locale).cli;
  const manualDir = path8.join(configDir, "documents", "manual-usuario");
  const capturesDir = path8.join(manualDir, "captures");
  const manualFiles = [];
  if (userManual) {
    fs10.mkdirSync(path8.join(manualDir, "assets"), { recursive: true });
    fs10.mkdirSync(capturesDir, { recursive: true });
    const templateContent = fs10.readFileSync(resolveTemplateManualPath(options.templatePath), "utf8");
    manualFiles.push(
      { target: path8.join(manualDir, "manual.md"), content: templateContent },
      ...manualCaptureFiles(capturesDir)
    );
  }
  const filesToWrite = [
    { target: path8.join(configDir, ".gitignore"), content: HANDOVER_GITIGNORE },
    ...manualFiles,
    { target: path8.join(configDir, MANIFEST_FILENAME), content: manifest }
  ];
  let created = 0;
  let skipped = 0;
  for (const item of filesToWrite) {
    if (fs10.existsSync(item.target)) {
      io.log(cli.initSkipped(item.target));
      skipped++;
    } else {
      fs10.mkdirSync(path8.dirname(item.target), { recursive: true });
      fs10.writeFileSync(item.target, item.content, "utf8");
      io.log(cli.initCreated(item.target));
      created++;
    }
  }
  return { created, skipped };
}
function canUseVariant(docDir, variant) {
  return readMarkdownSet(docDir).size === 0 || variantOfFiles(docDir) === variant || isUntouchedTemplate(docDir, "manual-despliegue");
}
function scaffoldDocument(options) {
  const { configDir, type, key, locale, io, variant, explicitVariant, hasUserManual } = options;
  const cli = getStrings(locale).cli;
  const docDir = path8.join(configDir, "documents", key);
  fs10.mkdirSync(path8.join(docDir, "assets"), { recursive: true });
  let templateDir = resolveTemplateDir(type);
  if (type === "manual-despliegue") {
    const existing = variantOfFiles(docDir);
    const target = explicitVariant && variant ? variant : existing ?? variant ?? "servidor";
    if (explicitVariant && existing !== target && isUntouchedTemplate(docDir, type)) {
      for (const name of readMarkdownSet(docDir).keys()) fs10.rmSync(path8.join(docDir, name));
    }
    templateDir = templateDirsFor(type).find((t) => t.variant === target).dir;
  }
  if (fs10.existsSync(templateDir) && fs10.statSync(templateDir).isDirectory()) {
    const counts = copyDirNoOverwrite(templateDir, docDir, cli, io);
    const needsStandaloneCaptures = type === "manual-usuario" && key !== type || type === "guia-visual" && !hasUserManual;
    if (needsStandaloneCaptures) {
      const capturesDir = path8.join(docDir, "captures");
      fs10.mkdirSync(capturesDir, { recursive: true });
      for (const item of manualCaptureFiles(capturesDir)) {
        if (fs10.existsSync(item.target)) continue;
        fs10.writeFileSync(item.target, item.content, "utf8");
        io.log(cli.initCreated(item.target));
        counts.created++;
      }
    }
    return counts;
  }
  io.warn(cli.newNoTemplateNotice(key));
  const existingMd = listDocumentMarkdownFiles(docDir);
  const targetMd = path8.join(docDir, "manual.md");
  if (existingMd.length > 0 || fs10.existsSync(targetMd)) {
    io.log(cli.initSkipped(targetMd));
    return { created: 0, skipped: 1 };
  }
  fs10.writeFileSync(targetMd, buildMinimalSkeleton(type, locale), "utf8");
  io.log(cli.initCreated(targetMd));
  return { created: 1, skipped: 0 };
}

// src/facts-check.ts
async function checkFacts(input) {
  const s = getFactsStrings(input.locale).check;
  const issues = [];
  const base = { area: "facts", file: FACTS_REL_PATH };
  let data;
  try {
    data = loadFactsData(input.packageDir);
  } catch (err) {
    issues.push({ ...base, code: "data-invalid", level: "error", message: s.invalid(err instanceof FactsError ? err.message : String(err)) });
    return issues;
  }
  if (!data) {
    if (input.usesFactsBlocks) issues.push({ ...base, code: "facts-missing", level: input.final ? "error" : "warning", message: s.missing });
    return issues;
  }
  if (data.dirty) issues.push({ ...base, code: "data-dirty", level: "error", message: s.dirty(data.dirtyFiles) });
  if (input.deliveredFullSha && input.deliveredShortSha) {
    const resolved = input.isGitRepo ? await input.resolveCommit(data.commit) ?? data.commit.toLowerCase() : data.commit.toLowerCase();
    if (resolved !== input.deliveredFullSha && !(input.isGitRepo && sameCodeTree(input.repoDir, resolved, input.deliveredFullSha, input.packageDir))) {
      issues.push({ ...base, code: "data-commit-mismatch", level: "error", message: s.commitMismatch(data.commit.slice(0, 7), input.deliveredShortSha) });
    }
  }
  const uncertain = countUncertain(data).total + data.source.problems.length;
  if (uncertain > 0 && input.usesFactsBlocks) issues.push({ ...base, code: "facts-uncertain", level: "warning", message: s.uncertain(uncertain) });
  return issues;
}

// src/records.ts
import { createHash } from "crypto";
import fs11 from "fs";
import path9 from "path";
import YAML, { isMap } from "yaml";
var READING_RECORDS = ["prueba-lectura.yaml", "reading-test.yaml"];
var COMPLETENESS_RECORDS = ["completitud.yaml", "completeness.yaml"];
var isPlainMap = (value) => !!value && typeof value === "object" && !Array.isArray(value);
function readRecord(docDir, names) {
  for (const name of names) {
    const file = path9.join(docDir, name);
    if (!fs11.existsSync(file)) continue;
    const text = fs11.readFileSync(file, "utf8");
    if (text.trim().length === 0) continue;
    const doc = YAML.parseDocument(text);
    if (doc.errors.length > 0) return { name, path: file, problem: "yaml", detail: doc.errors[0].message.split("\n")[0] };
    let data;
    try {
      data = doc.toJS();
    } catch (err) {
      return { name, path: file, problem: "yaml", detail: err instanceof Error ? err.message : String(err) };
    }
    if (!isPlainMap(data) || data.huella !== void 0 && !isPlainMap(data.huella)) return { name, path: file, problem: "shape" };
    return { name, path: file, data };
  }
  return void 0;
}
function contentHash(file) {
  return createHash("sha256").update(fs11.readFileSync(file, "utf8").replace(/\r\n/g, "\n"), "utf8").digest("hex");
}
function fingerprint(docDir, files) {
  const out = /* @__PURE__ */ new Map();
  for (const file of files) {
    const absolute = path9.resolve(docDir, file);
    if (fs11.existsSync(absolute)) out.set(path9.relative(docDir, absolute).replace(/\\/g, "/"), contentHash(absolute));
  }
  return out;
}
function staleSource(record, docDir, files) {
  const stamped = record.data?.huella;
  if (stamped) {
    const current = fingerprint(docDir, files);
    for (const [key, hash] of current) if (stamped[key] !== hash) return path9.posix.basename(key);
    const removed = Object.keys(stamped).find((key) => !current.has(key));
    return removed === void 0 ? void 0 : path9.posix.basename(removed);
  }
  const recordTime = fs11.statSync(record.path).mtimeMs;
  const newer = files.map((file) => path9.resolve(docDir, file)).find((file) => fs11.existsSync(file) && fs11.statSync(file).mtimeMs > recordTime + 1e3);
  return newer === void 0 ? void 0 : path9.basename(newer);
}
function stampedRecord(text, hashes) {
  const doc = YAML.parseDocument(text);
  if (doc.errors.length > 0 || !isMap(doc.contents)) throw new Error("invalid record");
  doc.set("huella", doc.createNode(Object.fromEntries(hashes)));
  const out = doc.toString({ lineWidth: 0 });
  return text.includes("\r\n") ? out.replace(/\r?\n/g, "\r\n") : out;
}
function completenessFindings(data) {
  const gaps = [];
  for (const value of [data.faltantes, data.missing]) {
    for (const entry of Array.isArray(value) ? value : [value]) {
      if (entry === null || entry === void 0) continue;
      const text = typeof entry === "string" ? entry.trim() : JSON.stringify(entry);
      if (text) gaps.push(text);
    }
  }
  const hasCoverage = [data.cubierto, data.covered].some((v) => Array.isArray(v) && v.length > 0);
  return { hasCoverage, gaps };
}

// src/check.ts
var execFileAsync = promisify(execFile2);
var GIT_TIMEOUT_MS = 1e4;
var FINDING_REF_RE = /\bH-\d{3,}\b/g;
function fixHintFor(issue, locale) {
  const { code, area, file } = issue;
  const hints = getStrings(locale).check.fixHints;
  const dataArea = area === "dependencies" || area === "schema" || area === "api" || area === "facts";
  if (dataArea && code === "data-dirty") return hints.commitOutside;
  if (code === "schema-missing") return hints.schemaMissing;
  if (code === "facts-missing") return "handover extract facts";
  if (dataArea && (code === "data-commit-mismatch" || code === "api-missing")) {
    return "handover sync";
  }
  if (dataArea && code === "data-invalid" && file?.startsWith(`${DATA_DIRNAME}/`)) {
    return "handover sync --force";
  }
  if (code === "doc-not-built" || code === "doc-stale" || code === "pdf-stale") return "handover build --all";
  if (code === "diagram-stale") return getStrings(locale).diagrams.checkFix;
  if (area === "results" && (code === "result-commit-mismatch" || code === "result-dirty")) {
    const name = file?.match(/([^/\\]+)\.json$/)?.[1];
    return code === "result-dirty" ? hints.resultCommitOutside(name) : hints.resultsImport(name);
  }
  return void 0;
}
function isSafeGitRef(ref) {
  const trimmed = ref.trim();
  return trimmed.length > 0 && !trimmed.startsWith("-") && !/\s/.test(trimmed);
}
async function runGit(repoDir, args) {
  try {
    const { stdout } = await execFileAsync("git", args, {
      cwd: repoDir,
      encoding: "utf8",
      timeout: GIT_TIMEOUT_MS,
      windowsHide: true
    });
    return { ok: true, stdout: stdout.trim() };
  } catch (err) {
    const e = err;
    return {
      ok: false,
      code: e.code,
      stderr: (e.stderr ?? e.message ?? String(err)).trim()
    };
  }
}
async function resolveCommitSha(repoDir, ref) {
  if (!isSafeGitRef(ref)) {
    return null;
  }
  const res = await runGit(repoDir, ["rev-parse", "--verify", `${ref}^{commit}`]);
  if (!res.ok || !res.stdout) {
    return null;
  }
  return res.stdout.toLowerCase();
}
function getLineForPath(doc, lineCounter, yamlPath) {
  for (let len = yamlPath.length; len >= 0; len--) {
    const subPath = yamlPath.slice(0, len);
    const node = subPath.length === 0 ? doc.contents : doc.getIn(subPath, true);
    if (isNode(node) && node.range) {
      return lineCounter.linePos(node.range[0]).line;
    }
  }
  return void 0;
}
function parseYamlWithLines(filePath) {
  try {
    const content = fs12.readFileSync(filePath, "utf8");
    const lineCounter = new LineCounter();
    const doc = YAML2.parseDocument(content, { lineCounter });
    return { doc, lineCounter };
  } catch {
    return null;
  }
}
function inspectFindings(pkgDir, locale) {
  const findingsPath = path10.join(pkgDir, FINDINGS_FILENAME);
  if (!fs12.existsSync(findingsPath)) {
    return { findings: [], loadFailed: false, lineNumbers: /* @__PURE__ */ new Map(), issues: [] };
  }
  const parsedYaml = parseYamlWithLines(findingsPath);
  const lineNumbers = /* @__PURE__ */ new Map();
  if (parsedYaml && isSeq(parsedYaml.doc.contents)) {
    parsedYaml.doc.contents.items.forEach((item, idx) => {
      if (isMap2(item)) {
        const id = item.get("id");
        if (typeof id === "string") {
          const line = getLineForPath(parsedYaml.doc, parsedYaml.lineCounter, [idx, "id"]);
          if (line !== void 0) {
            lineNumbers.set(id, line);
          }
        }
      }
    });
  }
  try {
    const findings = loadFindings(findingsPath, locale);
    return { findings, loadFailed: false, lineNumbers, issues: [] };
  } catch (err) {
    const cStrings = getStrings(locale).check;
    const vStrings = getStrings(locale).findings.validation;
    const issues = [];
    if (parsedYaml && parsedYaml.doc.errors.length === 0 && isSeq(parsedYaml.doc.contents)) {
      const rawItems = parsedYaml.doc.toJS();
      if (Array.isArray(rawItems)) {
        const findingSchema = createFindingSchema(locale);
        const validFindings = [];
        const seenIds = /* @__PURE__ */ new Map();
        rawItems.forEach((rawItem, idx) => {
          const obj = rawItem && typeof rawItem === "object" && !Array.isArray(rawItem) ? rawItem : null;
          const id = obj && typeof obj.id === "string" ? obj.id : `#${idx + 1}`;
          let reportedMissingFixCommit = false;
          if (obj && obj.status === "fixed") {
            const fix = obj.fix;
            const hasCommit = fix !== null && typeof fix === "object" && !Array.isArray(fix) && typeof fix.commit === "string" && fix.commit.trim().length > 0;
            if (!hasCommit) {
              reportedMissingFixCommit = true;
              const line = getLineForPath(parsedYaml.doc, parsedYaml.lineCounter, [idx, "fix"]);
              issues.push({
                code: "finding-fix-commit-missing",
                level: "error",
                area: "findings",
                file: FINDINGS_FILENAME,
                ...line !== void 0 ? { line } : {},
                message: cStrings.findingFixCommitMissing(id)
              });
            }
          }
          const parsed = findingSchema.safeParse(rawItem);
          if (parsed.success) {
            if (seenIds.has(parsed.data.id)) {
              const line = getLineForPath(parsedYaml.doc, parsedYaml.lineCounter, [idx, "id"]);
              issues.push({
                code: "findings-invalid",
                level: "error",
                area: "findings",
                file: FINDINGS_FILENAME,
                ...line !== void 0 ? { line } : {},
                message: vStrings.duplicateId(parsed.data.id, seenIds.get(parsed.data.id))
              });
            } else {
              seenIds.set(
                parsed.data.id,
                getLineForPath(parsedYaml.doc, parsedYaml.lineCounter, [idx, "id"])
              );
              validFindings.push(parsed.data);
            }
            return;
          }
          for (const issue of parsed.error.issues) {
            const fieldPath = issue.path.join(".");
            const isMissingFixCustom = reportedMissingFixCommit && issue.code === "custom" && (fieldPath === "fix" || fieldPath === "fix.commit");
            if (isMissingFixCustom) {
              continue;
            }
            const line = getLineForPath(parsedYaml.doc, parsedYaml.lineCounter, [
              idx,
              ...issue.path
            ]);
            const fullField = fieldPath ? `${idx}.${fieldPath}` : `${idx}`;
            issues.push({
              code: "findings-invalid",
              level: "error",
              area: "findings",
              file: FINDINGS_FILENAME,
              ...line !== void 0 ? { line } : {},
              message: `${fullField}: ${issue.message}`
            });
          }
        });
        return { findings: validFindings, loadFailed: false, lineNumbers, issues };
      }
    }
    const msg = err instanceof FindingsError ? err.message : String(err);
    issues.push({
      code: "findings-invalid",
      level: "error",
      area: "findings",
      file: FINDINGS_FILENAME,
      message: msg
    });
    return { findings: [], loadFailed: true, lineNumbers, issues };
  }
}
function inspectResults(pkgDir, locale, preloaded) {
  if (preloaded) {
    return { results: preloaded, issues: [] };
  }
  const resultsDir = path10.join(pkgDir, RESULTS_DIRNAME);
  if (!fs12.existsSync(resultsDir) || !fs12.statSync(resultsDir).isDirectory()) {
    return { results: [], issues: [] };
  }
  const cStrings = getStrings(locale).check;
  const files = fs12.readdirSync(resultsDir, { withFileTypes: true }).filter((e) => e.isFile() && e.name.toLowerCase().endsWith(".json")).map((e) => e.name).sort((a, b) => a < b ? -1 : a > b ? 1 : 0);
  const results = [];
  const issues = [];
  for (const name of files) {
    const filePath = path10.join(resultsDir, name);
    const relFile = `${RESULTS_DIRNAME}/${name}`;
    let raw;
    try {
      raw = JSON.parse(fs12.readFileSync(filePath, "utf8"));
    } catch (err) {
      issues.push({
        code: "result-invalid",
        level: "error",
        area: "results",
        file: relFile,
        message: cStrings.resultInvalid(err instanceof Error ? err.message : String(err))
      });
      continue;
    }
    const parsed = storedTestResultSchema.safeParse(raw);
    if (!parsed.success) {
      const details = parsed.error.issues.map((i) => `${i.path.join(".") || "<root>"}: ${i.message}`).join("; ");
      issues.push({
        code: "result-invalid",
        level: "error",
        area: "results",
        file: relFile,
        message: cStrings.resultInvalid(details)
      });
      continue;
    }
    results.push(parsed.data);
  }
  return { results, issues };
}
function inspectDependencies(pkgDir, locale, preloadedData, preloadedNotes) {
  const cStrings = getStrings(locale).check;
  const issues = [];
  let data = null;
  if (preloadedData !== void 0) {
    data = preloadedData;
  } else {
    const dataPath = path10.join(pkgDir, DATA_DIRNAME, DEPENDENCIES_FILENAME);
    if (fs12.existsSync(dataPath)) {
      let raw;
      try {
        raw = JSON.parse(fs12.readFileSync(dataPath, "utf8"));
        const parsed = dependenciesDataSchema.safeParse(raw);
        if (!parsed.success) {
          const details = parsed.error.issues.map((i) => `${i.path.join(".") || "<root>"}: ${i.message}`).join("; ");
          issues.push({
            code: "data-invalid",
            level: "error",
            area: "dependencies",
            file: DEPENDENCIES_REL_PATH,
            message: cStrings.dataInvalid(DEPENDENCIES_REL_PATH, details, "dependencies")
          });
        } else {
          data = parsed.data;
        }
      } catch (err) {
        issues.push({
          code: "data-invalid",
          level: "error",
          area: "dependencies",
          file: DEPENDENCIES_REL_PATH,
          message: cStrings.dataInvalid(
            DEPENDENCIES_REL_PATH,
            err instanceof Error ? err.message : String(err),
            "dependencies"
          )
        });
      }
    }
  }
  let notes = { purposes: {}, exceptions: {}, licenses: {} };
  if (preloadedNotes !== void 0) {
    notes = preloadedNotes;
  } else {
    const notesPath = path10.join(pkgDir, NOTES_DIRNAME, DEPENDENCIES_NOTES_FILENAME);
    if (fs12.existsSync(notesPath)) {
      try {
        const content = fs12.readFileSync(notesPath, "utf8");
        if (content.trim()) {
          const raw = YAML2.parse(content);
          if (raw !== null && raw !== void 0) {
            const parsed = dependenciesNotesSchema.safeParse(raw);
            if (!parsed.success) {
              const details = parsed.error.issues.map((i) => `${i.path.join(".") || "<root>"}: ${i.message}`).join("; ");
              issues.push({
                code: "deps-notes-invalid",
                level: "error",
                area: "dependencies",
                file: DEPENDENCIES_NOTES_REL_PATH,
                message: cStrings.depsNotesInvalid(details)
              });
            } else {
              notes = parsed.data;
            }
          }
        }
      } catch (err) {
        issues.push({
          code: "deps-notes-invalid",
          level: "error",
          area: "dependencies",
          file: DEPENDENCIES_NOTES_REL_PATH,
          message: cStrings.depsNotesInvalid(err instanceof Error ? err.message : String(err))
        });
      }
    }
  }
  return { data, notes, issues };
}
function listFilesRecursiveAbs(rootDir) {
  if (!fs12.existsSync(rootDir) || !fs12.statSync(rootDir).isDirectory()) {
    return [];
  }
  const out = [];
  for (const entry of fs12.readdirSync(rootDir, { withFileTypes: true })) {
    const full = path10.join(rootDir, entry.name);
    if (entry.isDirectory()) {
      out.push(...listFilesRecursiveAbs(full));
    } else if (entry.isFile()) {
      out.push(full);
    }
  }
  return out;
}
var BUILD_META_DIRNAME = ".build";
var INPUTS_MANIFEST_SUFFIX = ".inputs.json";
function getBuildInputsManifestPath(outPath) {
  return path10.join(path10.dirname(outPath), BUILD_META_DIRNAME, `${path10.basename(outPath)}${INPUTS_MANIFEST_SUFFIX}`);
}
function hashFileSha256(absPath) {
  return createHash2("sha256").update(fs12.readFileSync(absPath)).digest("hex");
}
function unusedSharedInputs(source) {
  const unused = /* @__PURE__ */ new Set();
  if (!source) return unused;
  const text = source.markdown;
  const blocks = [...text.matchAll(/\[\[\s*([A-Za-z_]+)/g)].map((m) => m[1].toUpperCase());
  if (!blocks.some((b) => FACTS_BLOCK_NAMES.has(b))) unused.add(FACTS_REL_PATH);
  if (!blocks.some((b) => b === "ACUERDOS_HALLAZGOS" || b === "FINDING_AGREEMENTS")) unused.add(REVIEW_FILENAME);
  const printsFindings = blocks.some((b) => /^(HALLAZGOS|FINDINGS|TRAZABILIDAD|TRACEABILITY|ACUERDOS_HALLAZGOS|FINDING_AGREEMENTS)$/.test(b)) || /\{\{[^}]*findings|\bH-\d/i.test(text);
  if (!printsFindings) unused.add(FINDINGS_FILENAME);
  return unused;
}
async function inspectCopiedScreenshots(pkg) {
  const all = [...pkg.documents, ...pkg.excluded];
  const docs = await Promise.all(
    all.map(async (doc) => {
      const capturesDir = path10.join(doc.dir, "captures");
      let shots = /* @__PURE__ */ new Set();
      try {
        shots = new Set((await listRecipeShots(doc.dir, pkg.config.locale)).map((s) => s.toLowerCase()));
      } catch {
      }
      const assets = listFilesRecursiveAbs(path10.join(doc.dir, "assets")).filter((f) => /\.(png|jpe?g|gif|webp)$/i.test(f));
      const hasRecipe = (file) => shots.has(path10.parse(file).name.toLowerCase()) || shots.has(path10.basename(file).toLowerCase());
      return { doc, assets, hasRecipe, allowed: readStaticAllowlist(capturesDir) };
    })
  );
  const issues = [];
  for (const mine of docs.filter((d) => pkg.documents.includes(d.doc))) {
    const copies = [];
    for (const file of mine.assets.filter((f) => !mine.hasRecipe(f))) {
      const name = path10.basename(file).toLowerCase();
      const originals = docs.filter((d) => d !== mine).flatMap((d) => d.assets.filter((f) => path10.basename(f).toLowerCase() === name && (d.hasRecipe(f) || d.allowed.has(name))));
      if (!originals.length) continue;
      const bytes = fs12.readFileSync(file);
      if (originals.some((f) => fs12.readFileSync(f).equals(bytes))) continue;
      const from = (f) => path10.relative(mine.doc.dir, f).replace(/\\/g, "/");
      copies.push(`${path10.relative(mine.doc.dir, file).replace(/\\/g, "/")} -> ${from(originals[0])}`);
    }
    if (copies.length) {
      issues.push({
        code: "copy-outdated",
        level: "warning",
        area: mine.doc.type,
        file: `${mine.doc.relDir}/assets`,
        message: getStrings(pkg.config.locale).check.copyOutdated(mine.doc.type, copies.join(", "))
      });
    }
  }
  return issues;
}
function collectDocumentInputs(pkg, doc, source, parsed) {
  const candidateSet = /* @__PURE__ */ new Set();
  const addFile = (absPath) => {
    const resolved = path10.resolve(absPath);
    if (fs12.existsSync(resolved) && fs12.statSync(resolved).isFile()) {
      candidateSet.add(resolved);
    }
  };
  if (source) {
    for (const rel of source.files) {
      addFile(path10.join(pkg.dir, rel));
    }
  }
  for (const absPath of listFilesRecursiveAbs(path10.join(doc.dir, "assets"))) {
    addFile(absPath);
  }
  if (parsed) {
    for (const block of parsed.blocks) {
      if (block.type === "figure") {
        for (const img of block.images) {
          addFile(resolveFigureImagePath(doc.dir, img.path, variantOf(doc)));
          const figSource = resolveFigureSourcePath(doc.dir, img.path);
          if (isDiagramSource(figSource)) {
            addFile(figSource);
            addFile(diagramMetaPath(figSource, variantOf(doc)));
          }
        }
      }
    }
    flowInputs(doc.dir, parsed).forEach(addFile);
  }
  addFile(pkg.configPath);
  const unused = unusedSharedInputs(source);
  if (!unused.has(FINDINGS_FILENAME)) addFile(path10.join(pkg.dir, FINDINGS_FILENAME));
  if (!unused.has(REVIEW_FILENAME)) addFile(path10.join(pkg.dir, REVIEW_FILENAME));
  addFile(path10.join(pkg.dir, DATA_DIRNAME, DEPENDENCIES_FILENAME));
  addFile(path10.join(pkg.dir, NOTES_DIRNAME, DEPENDENCIES_NOTES_FILENAME));
  addFile(path10.join(pkg.dir, SCHEMA_REL_PATH));
  addFile(path10.join(pkg.dir, SCHEMA_NOTES_REL_PATH));
  addFile(path10.join(pkg.dir, API_REL_PATH));
  addFile(path10.join(pkg.dir, API_NOTES_REL_PATH));
  if (!unused.has(FACTS_REL_PATH)) addFile(path10.join(pkg.dir, FACTS_REL_PATH));
  if (/\[\[\s*(REGISTRO_|OBSERVACIONES_|RESUMEN_|ACCEPTANCE_|TRAZABILIDAD|TRACEABILITY)/i.test(source?.markdown ?? "")) {
    addFile(path10.join(pkg.dir, ACCEPTANCE_FILENAME));
  }
  const resultsDir = path10.join(pkg.dir, RESULTS_DIRNAME);
  if (fs12.existsSync(resultsDir) && fs12.statSync(resultsDir).isDirectory()) {
    for (const entry of fs12.readdirSync(resultsDir, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.toLowerCase().endsWith(".json")) {
        addFile(path10.join(resultsDir, entry.name));
      }
    }
  }
  if (pkg.config.brand.logo) {
    addFile(path10.resolve(pkg.dir, pkg.config.brand.logo));
  }
  if (pkg.config.brand.referenceDoc) {
    addFile(path10.resolve(pkg.dir, pkg.config.brand.referenceDoc));
  }
  const inputs = {};
  const sorted = [...candidateSet].map((absPath) => ({
    absPath,
    relPath: path10.relative(pkg.dir, absPath).replace(/\\/g, "/")
  })).sort((a, b) => a.relPath < b.relPath ? -1 : a.relPath > b.relPath ? 1 : 0);
  for (const { absPath, relPath } of sorted) {
    inputs[relPath] = hashFileSha256(absPath);
  }
  const cited = new Set([...(source?.markdown ?? "").matchAll(/\{\{\s*ref:([\w-]+)#/g)].map((m) => m[1]));
  for (const type of [...cited].sort()) {
    const other = pkg.documents.find((d) => d.type === type);
    const headings = other && loadDocumentSource(other.dir, other.relDir)?.markdown.match(/^#{1,6} .*$/gm);
    if (headings) inputs[`${other.relDir} (#)`] = createHash2("sha256").update(headings.join("\n")).digest("hex");
  }
  return inputs;
}
function writeBuildInputsManifest(outPath, pkg, doc, source, parsed, kit) {
  const manifest = {
    inputs: collectDocumentInputs(pkg, doc, source, parsed),
    ...kit ? { kit } : {},
    ...pkg.manifest ? { delivery: deliveryHash(pkg) } : {}
  };
  const inputsPath = getBuildInputsManifestPath(outPath);
  fs12.mkdirSync(path10.dirname(inputsPath), { recursive: true });
  fs12.writeFileSync(inputsPath, `${JSON.stringify(manifest, null, 2)}
`, "utf8");
}
function isOutputCurrent(pkg, doc, outPath, source, parsed, kit) {
  return fs12.existsSync(outPath) && readBuildInputsManifest(outPath)?.kit === kit && detectStaleOutput(pkg, doc, outPath, source, parsed) === null;
}
function readBuildInputsManifest(outPath) {
  const newPath = getBuildInputsManifestPath(outPath);
  const legacyPath = `${outPath}${INPUTS_MANIFEST_SUFFIX}`;
  const inputsPath = fs12.existsSync(newPath) ? newPath : fs12.existsSync(legacyPath) ? legacyPath : null;
  if (!inputsPath) {
    return null;
  }
  try {
    const raw = JSON.parse(fs12.readFileSync(inputsPath, "utf8"));
    if (raw && typeof raw === "object" && !Array.isArray(raw) && "inputs" in raw && raw.inputs && typeof raw.inputs === "object" && !Array.isArray(raw.inputs)) {
      const entries = Object.entries(raw.inputs);
      if (entries.every(([, v]) => typeof v === "string")) {
        const kit = "kit" in raw && typeof raw.kit === "string" ? raw.kit : void 0;
        const delivery = "delivery" in raw && typeof raw.delivery === "string" ? raw.delivery : void 0;
        return { inputs: raw.inputs, ...kit ? { kit } : {}, ...delivery ? { delivery } : {} };
      }
    }
    return null;
  } catch {
    return null;
  }
}
function findNewestSource(pkg, sourceAbsFiles, assetsDir, figureAbsFiles = []) {
  const candidates = [
    ...sourceAbsFiles,
    ...listFilesRecursiveAbs(assetsDir),
    ...figureAbsFiles
  ];
  if (fs12.existsSync(pkg.configPath)) {
    candidates.push(pkg.configPath);
  }
  const findingsPath = path10.join(pkg.dir, FINDINGS_FILENAME);
  if (fs12.existsSync(findingsPath)) {
    candidates.push(findingsPath);
  }
  const depsDataPath = path10.join(pkg.dir, DATA_DIRNAME, DEPENDENCIES_FILENAME);
  if (fs12.existsSync(depsDataPath)) {
    candidates.push(depsDataPath);
  }
  const depsNotesPath = path10.join(pkg.dir, NOTES_DIRNAME, DEPENDENCIES_NOTES_FILENAME);
  if (fs12.existsSync(depsNotesPath)) {
    candidates.push(depsNotesPath);
  }
  for (const rel of [SCHEMA_REL_PATH, SCHEMA_NOTES_REL_PATH, API_REL_PATH, API_NOTES_REL_PATH, FACTS_REL_PATH]) {
    const p = path10.join(pkg.dir, rel);
    if (fs12.existsSync(p)) candidates.push(p);
  }
  const resultsDir = path10.join(pkg.dir, RESULTS_DIRNAME);
  if (fs12.existsSync(resultsDir) && fs12.statSync(resultsDir).isDirectory()) {
    for (const entry of fs12.readdirSync(resultsDir, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.toLowerCase().endsWith(".json")) {
        candidates.push(path10.join(resultsDir, entry.name));
      }
    }
  }
  if (pkg.config.brand.logo) {
    const logoPath = path10.resolve(pkg.dir, pkg.config.brand.logo);
    if (fs12.existsSync(logoPath)) {
      candidates.push(logoPath);
    }
  }
  if (pkg.config.brand.referenceDoc) {
    const refPath = path10.resolve(pkg.dir, pkg.config.brand.referenceDoc);
    if (fs12.existsSync(refPath)) {
      candidates.push(refPath);
    }
  }
  let newest = null;
  for (const absPath of candidates) {
    const stat = fs12.statSync(absPath);
    if (!newest || stat.mtimeMs > newest.mtimeMs) {
      const relPath = path10.relative(pkg.dir, absPath).replace(/\\/g, "/");
      newest = { relPath, mtimeMs: stat.mtimeMs };
    }
  }
  return newest;
}
function detectStaleOutput(pkg, doc, outPath, source, parsed) {
  const saved = readBuildInputsManifest(outPath);
  if (saved) {
    const current = collectDocumentInputs(pkg, doc, source, parsed);
    const unused = unusedSharedInputs(source);
    for (const [relPath, oldHash] of Object.entries(saved.inputs)) {
      if (unused.has(relPath)) continue;
      if (!(relPath in current) || current[relPath] !== oldHash) {
        return relPath;
      }
    }
    for (const relPath of Object.keys(current)) {
      if (!(relPath in saved.inputs)) {
        return relPath;
      }
    }
    return null;
  }
  const outMtime = fs12.statSync(outPath).mtimeMs;
  const sourceAbsFiles = source ? source.files.map((rel) => path10.join(pkg.dir, rel)) : [];
  const figureAbsFiles = [];
  if (parsed) {
    for (const block of parsed.blocks) {
      if (block.type === "figure") {
        for (const img of block.images) {
          for (const abs of [
            resolveFigureImagePath(doc.dir, img.path, variantOf(doc)),
            resolveFigureSourcePath(doc.dir, img.path)
          ]) {
            if (fs12.existsSync(abs) && fs12.statSync(abs).isFile()) {
              figureAbsFiles.push(abs);
            }
          }
        }
      }
    }
  }
  if (parsed) figureAbsFiles.push(...flowInputs(doc.dir, parsed).filter((abs) => fs12.existsSync(abs)));
  const newest = findNewestSource(pkg, sourceAbsFiles, path10.join(doc.dir, "assets"), figureAbsFiles);
  return newest && newest.mtimeMs > outMtime ? newest.relPath : null;
}
var deliveryHash = (pkg) => createHash2("sha256").update(JSON.stringify(pkg.manifest?.delivery ?? null)).digest("hex");
function onlyDeliveryChanged(pkg, doc, outPath, source, parsed) {
  const saved = readBuildInputsManifest(outPath);
  if (!saved?.delivery || saved.delivery === deliveryHash(pkg)) return false;
  const current = collectDocumentInputs(pkg, doc, source, parsed);
  const unused = unusedSharedInputs(source);
  return [.../* @__PURE__ */ new Set([...Object.keys(saved.inputs), ...Object.keys(current)])].every(
    (file) => unused.has(file) || file === pkg.configFile || saved.inputs[file] === current[file]
  );
}
function stripHtmlCommentsLine(line, state) {
  let out = "";
  let idx = 0;
  while (idx < line.length) {
    if (state.inComment) {
      const end = line.indexOf("-->", idx);
      if (end === -1) {
        return out;
      }
      state.inComment = false;
      idx = end + 3;
    } else {
      const start = line.indexOf("<!--", idx);
      if (start === -1) {
        out += line.slice(idx);
        break;
      }
      out += line.slice(idx, start);
      state.inComment = true;
      idx = start + 4;
    }
  }
  return out;
}
function formatFieldPath(yamlPath) {
  let out = "";
  for (const seg of yamlPath) {
    if (typeof seg === "number") {
      out += `[${seg}]`;
    } else {
      out += out ? `.${seg}` : seg;
    }
  }
  return out;
}
function collectManifestPlaceholders(pkg, level) {
  if (!pkg.manifest) {
    return [];
  }
  const cStrings = getStrings(pkg.config.locale).check;
  const parsedYaml = parseYamlWithLines(pkg.configPath);
  const issues = [];
  const internal = pkg.manifest.delivery.internal === true;
  const visit = (value, yamlPath) => {
    if (internal && yamlPath[0] === "delivery" && (yamlPath[1] === "client" || yamlPath[1] === "approver" || yamlPath[1] === "dates" && yamlPath[2] === "signature")) {
      return;
    }
    if (typeof value === "string") {
      const matches = [
        ...findTemplatePlaceholdersOnLine(value),
        ...findUnresolvedMarkersOnLine(value)
      ];
      if (matches.length > 0) {
        const line = parsedYaml ? getLineForPath(parsedYaml.doc, parsedYaml.lineCounter, yamlPath) : void 0;
        const fieldPath = formatFieldPath(yamlPath);
        for (const placeholder of matches) {
          issues.push({
            code: "manifest-placeholder",
            level,
            area: "delivery",
            file: pkg.configFile,
            ...line !== void 0 ? { line } : {},
            message: cStrings.manifestPlaceholder(fieldPath, placeholder),
            field: fieldPath,
            placeholder
          });
        }
      }
      return;
    }
    if (Array.isArray(value)) {
      value.forEach((item, idx) => visit(item, [...yamlPath, idx]));
      return;
    }
    if (value && typeof value === "object") {
      for (const [key, val] of Object.entries(value)) {
        visit(val, [...yamlPath, key]);
      }
    }
  };
  visit(pkg.manifest.delivery, ["delivery"]);
  pkg.manifest.documents.forEach((doc, idx) => {
    if (doc.included === false) return;
    if (doc.title !== void 0) {
      visit(doc.title, ["documents", idx, "title"]);
    }
    if (doc.audience !== void 0) {
      visit(doc.audience, ["documents", idx, "audience"]);
    }
  });
  return issues;
}
function inspectAcceptance(pkg, doc, cases, final, locale) {
  const c = getStrings(locale).check;
  const issues = [];
  const file = acceptancePath(pkg.dir);
  if (!fs12.existsSync(file)) return issues;
  const base = { area: doc.type, file: ACCEPTANCE_FILENAME };
  let loaded;
  try {
    loaded = loadAcceptance(pkg.dir);
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    issues.push({ ...base, code: "acceptance-invalid", level: "error", message: c.acceptanceInvalid(detail) });
    return issues;
  }
  const parsedYaml = parseYamlWithLines(file);
  const lineOf = (yamlPath) => {
    const line = parsedYaml ? getLineForPath(parsedYaml.doc, parsedYaml.lineCounter, yamlPath) : void 0;
    return line !== void 0 ? { line } : {};
  };
  const known = new Set(cases.map((x) => x.id));
  for (const id of Object.keys(loaded.data.cases)) {
    if (!known.has(id)) {
      issues.push({ ...base, code: "acceptance-unknown-case", level: "error", ...lineOf(["cases", id]), message: c.acceptanceUnknownCase(id, `cases.${id}`) });
    }
  }
  loaded.data.observations.forEach((o, idx) => {
    if (!known.has(o.case)) {
      issues.push({ ...base, code: "acceptance-unknown-case", level: "error", ...lineOf(["observations", idx, "case"]), message: c.acceptanceUnknownCase(o.case, `observations.${o.id}`) });
    }
  });
  const view = buildAcceptanceView(cases, loaded.data);
  if (view.totals.pending > 0) {
    issues.push({ ...base, code: "acceptance-pending", level: "warning", message: c.acceptancePending(view.totals.pending, view.totals.total) });
  }
  if (final) {
    const failed = view.cases.filter((x) => x.critical && x.result === "fail").map((x) => x.id);
    if (failed.length > 0) {
      issues.push({ ...base, code: "acceptance-critical-failed", level: "error", message: c.acceptanceCriticalFailed(failed) });
    }
    const open = view.observations.filter((o) => o.severity === "critical" && o.status === "open").map((o) => o.id);
    if (open.length > 0) {
      issues.push({ ...base, code: "acceptance-critical-failed", level: "error", message: c.acceptanceCriticalObservation(open) });
    }
  }
  return issues;
}
function inspectTraceability(pkg, doc, source, final, locale) {
  const matrix = buildTraceability(pkg, { sourceMarkdown: source.markdown });
  if (!matrix.hasFeatures || matrix.isTemplate) return [];
  const c = getStrings(locale).check;
  const issues = [];
  const file = source.files[0];
  const base = { area: doc.type, file };
  for (const inc of matrix.inconsistencies) {
    if (inc.kind === "case-missing" && inc.featureId && inc.caseId) {
      issues.push({
        ...base,
        code: "trace-case-missing",
        level: "error",
        message: c.traceCaseMissing(inc.featureId, inc.caseId)
      });
    } else if (inc.kind === "case-orphan" && inc.caseId) {
      issues.push({
        ...base,
        code: "trace-case-orphan",
        level: "warning",
        message: c.traceCaseOrphan(inc.caseId)
      });
    } else if (inc.kind === "inconsistent" && inc.featureId && inc.caseId) {
      issues.push({
        ...base,
        code: "trace-inconsistent",
        level: "warning",
        message: c.traceInconsistent(inc.caseId, inc.featureId)
      });
    }
  }
  for (const f of matrix.features) {
    if (f.coverage === "untested") {
      issues.push({
        ...base,
        code: "trace-feature-untested",
        level: "warning",
        message: c.traceFeatureUntested(f.id)
      });
    }
  }
  const manualsOut = pkg.excluded.filter(isUserManual).map((d) => d.type);
  const noManual = !pkg.documents.some(isUserManual);
  const cites2 = /* @__PURE__ */ new Set();
  const unexplained = matrix.missingManualRefs.filter((missing) => {
    const key = missing.ref.anchor ? missing.ref.document ?? "manual-usuario" : noManual ? manualsOut[0] : void 0;
    if (!key || !manualsOut.includes(key)) return true;
    cites2.add(key);
    return false;
  });
  for (const key of cites2) {
    issues.push({ ...base, code: "trace-manual-ref-missing", level: final ? "error" : "warning", message: c.traceManualExcluded(key) });
  }
  for (const missing of unexplained) {
    const where = [missing.featureId, missing.caseId].filter(Boolean).join(" / ") || doc.type;
    issues.push({
      ...base,
      code: "trace-manual-ref-missing",
      level: final ? "error" : "warning",
      message: c.traceManualRefMissing(missing.ref.raw, where)
    });
  }
  return issues;
}
async function checkPackage(options) {
  const { pkg, final = false } = options;
  const locale = pkg.config.locale;
  const strings = getStrings(locale);
  const cStrings = strings.check;
  const issues = [];
  const findingsState = pkg.mode === "manifest" ? options.pkgData ? {
    findings: options.pkgData.findings,
    loadFailed: false,
    lineNumbers: (() => {
      const map = /* @__PURE__ */ new Map();
      const fp = path10.join(pkg.dir, FINDINGS_FILENAME);
      const parsedYaml = fs12.existsSync(fp) ? parseYamlWithLines(fp) : null;
      if (parsedYaml && isSeq(parsedYaml.doc.contents)) {
        parsedYaml.doc.contents.items.forEach((item, idx) => {
          if (isMap2(item)) {
            const id = item.get("id");
            if (typeof id === "string") {
              const line = getLineForPath(parsedYaml.doc, parsedYaml.lineCounter, [
                idx,
                "id"
              ]);
              if (line !== void 0) map.set(id, line);
            }
          }
        });
      }
      return map;
    })(),
    issues: []
  } : inspectFindings(pkg.dir, locale) : { findings: [], loadFailed: false, lineNumbers: /* @__PURE__ */ new Map(), issues: [] };
  const resultsState = pkg.mode === "manifest" ? inspectResults(pkg.dir, locale, options.pkgData?.results) : { results: [], issues: [] };
  const depsState = pkg.mode === "manifest" ? inspectDependencies(
    pkg.dir,
    locale,
    options.pkgData?.dependencies,
    options.pkgData?.dependencyNotes
  ) : { data: null, notes: { purposes: {}, exceptions: {}, licenses: {} }, issues: [] };
  issues.push(...findingsState.issues, ...resultsState.issues, ...depsState.issues);
  let isGitRepo = false;
  let repoDir = pkg.dir;
  let deliveredFullSha = null;
  let deliveredShortSha = null;
  let schemaData = null;
  let schemaNotes = schemaNotesSchema.parse({});
  let apiData = null;
  let apiNotes = apiNotesSchema.parse({});
  const documentUsesDataBlock = (doc, names) => {
    const src = loadDocumentSource(doc.dir, doc.relDir);
    if (!src) return false;
    return parseManual(src.markdown).blocks.some((b) => b.type === "data_block" && names.has(b.name));
  };
  if (pkg.mode === "manifest" && pkg.manifest) {
    const source = pkg.manifest.delivery.source;
    if (!source?.commit) {
      issues.push({
        code: "source-commit-missing",
        level: "error",
        area: "source",
        file: pkg.configFile,
        message: cStrings.sourceCommitMissingConfig
      });
    } else {
      repoDir = path10.resolve(pkg.dir, source.repo ?? "../..");
      const dirExists = fs12.existsSync(repoDir) && fs12.statSync(repoDir).isDirectory();
      if (!dirExists) {
        issues.push({
          code: "source-repo-not-git",
          level: "error",
          area: "source",
          file: pkg.configFile,
          message: cStrings.sourceRepoNotGit(repoDir)
        });
      } else {
        const inside = await runGit(repoDir, ["rev-parse", "--is-inside-work-tree"]);
        if (!inside.ok || inside.stdout !== "true") {
          issues.push({
            code: "source-repo-not-git",
            level: "error",
            area: "source",
            file: pkg.configFile,
            message: cStrings.sourceRepoNotGit(repoDir)
          });
        } else {
          isGitRepo = true;
          const catOk = isSafeGitRef(source.commit) && (await runGit(repoDir, ["cat-file", "-e", `${source.commit}^{commit}`])).ok;
          if (!catOk) {
            issues.push({
              code: "source-commit-not-found",
              level: "error",
              area: "source",
              file: pkg.configFile,
              message: /^<.*>$/.test(source.commit) ? cStrings.sourceCommitUnset : cStrings.sourceCommitNotFound(source.commit, repoDir)
            });
          } else {
            deliveredFullSha = await resolveCommitSha(repoDir, source.commit);
            deliveredShortSha = deliveredFullSha ? deliveredFullSha.slice(0, 7) : source.commit.slice(0, 7);
            const headRes = await runGit(repoDir, ["rev-parse", "HEAD"]);
            if (headRes.ok && deliveredFullSha && headRes.stdout.toLowerCase() !== deliveredFullSha && !sameCodeTree(repoDir, headRes.stdout, deliveredFullSha, pkg.dir)) {
              issues.push({
                code: "head-differs-from-delivered",
                level: "warning",
                area: "source",
                file: pkg.configFile,
                message: cStrings.sourceHeadDiffers(headRes.stdout.slice(0, 7), deliveredShortSha)
              });
            }
          }
        }
      }
    }
    for (const r of resultsState.results) {
      const relFile = `${RESULTS_DIRNAME}/${r.name}.json`;
      if (r.dirty) {
        issues.push({
          code: "result-dirty",
          level: "error",
          area: "results",
          file: relFile,
          message: cStrings.resultDirty(r.name, r.dirtyFiles)
        });
      }
      if (final && (r.runner === void 0 || r.runner === "import")) {
        issues.push({
          code: "result-unverified-provenance",
          level: "warning",
          area: "results",
          file: relFile,
          message: cStrings.resultUnverifiedProvenance(r.name)
        });
      }
      if (deliveredFullSha && deliveredShortSha) {
        const resolvedResultSha = isGitRepo ? await resolveCommitSha(repoDir, r.commit) ?? r.commit.toLowerCase() : r.commit.toLowerCase();
        if (resolvedResultSha !== deliveredFullSha && !(isGitRepo && sameCodeTree(repoDir, resolvedResultSha, deliveredFullSha, pkg.dir))) {
          issues.push({
            code: "result-commit-mismatch",
            level: "error",
            area: "results",
            file: relFile,
            message: cStrings.resultCommitMismatch(
              r.name,
              r.commit.slice(0, 7),
              deliveredShortSha
            )
          });
        }
      }
    }
    if (depsState.data) {
      const d = depsState.data;
      if (d.dirty) {
        issues.push({
          code: "data-dirty",
          level: "error",
          area: "dependencies",
          file: DEPENDENCIES_REL_PATH,
          message: cStrings.dataDirty(DEPENDENCIES_REL_PATH, "dependencies", d.dirtyFiles)
        });
      }
      if (deliveredFullSha && deliveredShortSha) {
        const resolvedDataSha = isGitRepo ? await resolveCommitSha(repoDir, d.commit) ?? d.commit.toLowerCase() : d.commit.toLowerCase();
        if (resolvedDataSha !== deliveredFullSha && !(isGitRepo && sameCodeTree(repoDir, resolvedDataSha, deliveredFullSha, pkg.dir))) {
          issues.push({
            code: "data-commit-mismatch",
            level: "error",
            area: "dependencies",
            file: DEPENDENCIES_REL_PATH,
            message: cStrings.dataCommitMismatch(
              DEPENDENCIES_REL_PATH,
              d.commit.slice(0, 7),
              deliveredShortSha,
              "dependencies"
            )
          });
        }
      }
      if (mostlyUnlicensed(d)) {
        issues.push({
          code: "deps-licenses-unread",
          level: "warning",
          area: "dependencies",
          file: DEPENDENCIES_REL_PATH,
          message: cStrings.depsInstallHint
        });
      }
      const attentionList = pkg.manifest.dependencies?.attention ?? DEFAULT_ATTENTION_LICENSES;
      const fromSbom = (d.source.sbom?.length ?? 0) > 0 && d.source.lockfiles.length === 0;
      const noAssertionByWorkspace = /* @__PURE__ */ new Map();
      for (const dep of applyLicenseOverrides(d.packages, depsState.notes.licenses)) {
        if (dep.dev || isSkippedOptional(dep)) continue;
        if (dep.direct && !lookupPackagePurpose(depsState.notes.purposes, dep.name, dep.version)) {
          issues.push({
            code: "deps-missing-purpose",
            level: "warning",
            area: "dependencies",
            file: DEPENDENCIES_NOTES_REL_PATH,
            message: cStrings.depsMissingPurpose(dep.name, dep.version)
          });
        }
        if (isAttentionLicense(dep.license, attentionList) && !depsState.notes.exceptions[dep.name]?.trim()) {
          issues.push({
            code: "deps-attention-license",
            level: final ? "error" : "warning",
            area: "dependencies",
            file: DEPENDENCIES_NOTES_REL_PATH,
            message: cStrings.depsAttentionLicense(dep.name, dep.version, dep.license)
          });
        }
        if (dep.license === "NOASSERTION") {
          const ws = dep.workspaces[0] ?? ".";
          const list = noAssertionByWorkspace.get(ws) ?? [];
          list.push(dep);
          noAssertionByWorkspace.set(ws, list);
        }
      }
      for (const [ws, unread] of noAssertionByWorkspace) {
        issues.push({
          code: "deps-noassertion",
          level: "warning",
          area: "dependencies",
          file: DEPENDENCIES_REL_PATH,
          message: cStrings.depsNoAssertion(ws, unread.length, groupUnresolvedLicenses(unread), fromSbom)
        });
      }
    }
    {
      let schemaNotesLoaded = false;
      try {
        schemaData = loadSchemaData(pkg.dir, locale);
      } catch (err) {
        schemaData = null;
        issues.push({
          code: "data-invalid",
          level: "error",
          area: "schema",
          file: SCHEMA_REL_PATH,
          message: cStrings.dataInvalid(SCHEMA_REL_PATH, err instanceof Error ? err.message : String(err), "schema")
        });
      }
      if (!schemaData) {
        const schemaBlockNames = /* @__PURE__ */ new Set(["ESQUEMA", "SCHEMA"]);
        const usesSchema = pkg.documents.some((doc) => documentUsesDataBlock(doc, schemaBlockNames));
        if (usesSchema) {
          issues.push({
            code: "schema-missing",
            level: final ? "error" : "warning",
            area: "schema",
            file: SCHEMA_REL_PATH,
            message: cStrings.schemaMissing
          });
        }
      }
      if (schemaData) {
        try {
          schemaNotes = loadSchemaNotes(pkg.dir, locale);
          schemaNotesLoaded = true;
        } catch (err) {
          schemaNotes = schemaNotesSchema.parse({});
          issues.push({
            code: "data-invalid",
            level: "error",
            area: "schema",
            file: SCHEMA_NOTES_REL_PATH,
            message: cStrings.dataInvalid(SCHEMA_NOTES_REL_PATH, err instanceof Error ? err.message : String(err), "schema")
          });
        }
        if (schemaData.dirty) {
          issues.push({
            code: "data-dirty",
            level: "error",
            area: "schema",
            file: SCHEMA_REL_PATH,
            message: cStrings.dataDirty(SCHEMA_REL_PATH, "schema", schemaData.dirtyFiles)
          });
        }
        if (deliveredFullSha && deliveredShortSha) {
          const resolved = isGitRepo ? await resolveCommitSha(repoDir, schemaData.commit) ?? schemaData.commit.toLowerCase() : schemaData.commit.toLowerCase();
          if (resolved !== deliveredFullSha && !(isGitRepo && sameCodeTree(repoDir, resolved, deliveredFullSha, pkg.dir))) {
            issues.push({
              code: "data-commit-mismatch",
              level: "error",
              area: "schema",
              file: SCHEMA_REL_PATH,
              message: cStrings.dataCommitMismatch(SCHEMA_REL_PATH, schemaData.commit.slice(0, 7), deliveredShortSha, "schema")
            });
          }
        }
        if (schemaNotesLoaded) {
          const undocumented = new Set(schemaNotes.undocumented);
          const multiSchema = hasMultipleSchemas(schemaData);
          for (const t of schemaData.tables) {
            const qName = qualifiedTableName(t);
            const bareAmbiguous = resolveSchemaTable(schemaData.tables, t.name).ambiguous === true;
            const missing = t.columns.filter((c) => {
              if (columnDescription(t, c.name, schemaNotes)) return false;
              if (undocumented.has(`${qName}.${c.name}`)) return false;
              if (!bareAmbiguous && undocumented.has(`${t.name}.${c.name}`)) return false;
              return true;
            }).map((c) => c.name);
            if (missing.length > 0) {
              issues.push({
                code: "schema-undescribed",
                level: "warning",
                area: "schema",
                file: SCHEMA_NOTES_REL_PATH,
                message: cStrings.schemaUndescribed(displayTableName(t, multiSchema), missing.length, missing)
              });
            }
          }
          for (const g of schemaNotes.groups) {
            for (const tableRef of g.tables) {
              if (resolveSchemaTable(schemaData.tables, tableRef).ambiguous) {
                issues.push({
                  code: "schema-note-stale",
                  level: "error",
                  area: "schema",
                  file: SCHEMA_NOTES_REL_PATH,
                  message: cStrings.schemaNoteAmbiguousTable(tableRef)
                });
              }
            }
          }
          for (const [tableRef, note2] of Object.entries(schemaNotes.tables)) {
            const resolved = resolveSchemaTable(schemaData.tables, tableRef);
            if (!resolved.table) {
              issues.push({
                code: "schema-note-stale",
                level: "error",
                area: "schema",
                file: SCHEMA_NOTES_REL_PATH,
                message: resolved.ambiguous ? cStrings.schemaNoteAmbiguousTable(tableRef) : cStrings.schemaNoteUnknownTable(tableRef)
              });
              continue;
            }
            for (const col of Object.keys(note2.columns)) {
              if (!resolved.table.columns.some((c) => c.name === col)) {
                issues.push({
                  code: "schema-note-stale",
                  level: "error",
                  area: "schema",
                  file: SCHEMA_NOTES_REL_PATH,
                  message: cStrings.schemaNoteUnknownColumn(tableRef, col)
                });
              }
            }
          }
        }
      }
    }
    {
      let apiNotesLoaded = false;
      try {
        apiData = loadApiData(pkg.dir, locale);
      } catch (err) {
        apiData = null;
        issues.push({
          code: "data-invalid",
          level: "error",
          area: "api",
          file: API_REL_PATH,
          message: cStrings.dataInvalid(API_REL_PATH, err instanceof Error ? err.message : String(err), "api")
        });
      }
      if (!apiData) {
        const apiBlockNames = /* @__PURE__ */ new Set(["ENDPOINTS"]);
        const usesApi = pkg.documents.some((doc) => documentUsesDataBlock(doc, apiBlockNames));
        if (usesApi) {
          issues.push({
            code: "api-missing",
            level: final ? "error" : "warning",
            area: "api",
            file: API_REL_PATH,
            message: cStrings.apiMissing
          });
        }
      } else {
        try {
          apiNotes = loadApiNotes(pkg.dir, locale);
          apiNotesLoaded = true;
        } catch (err) {
          apiNotes = apiNotesSchema.parse({});
          issues.push({
            code: "data-invalid",
            level: "error",
            area: "api",
            file: API_NOTES_REL_PATH,
            message: cStrings.dataInvalid(API_NOTES_REL_PATH, err instanceof Error ? err.message : String(err), "api")
          });
        }
        if (apiData.dirty) {
          issues.push({
            code: "data-dirty",
            level: "error",
            area: "api",
            file: API_REL_PATH,
            message: cStrings.dataDirty(API_REL_PATH, "api", apiData.dirtyFiles)
          });
        }
        if (deliveredFullSha && deliveredShortSha) {
          const resolved = isGitRepo ? await resolveCommitSha(repoDir, apiData.commit) ?? apiData.commit.toLowerCase() : apiData.commit.toLowerCase();
          if (resolved !== deliveredFullSha && !(isGitRepo && sameCodeTree(repoDir, resolved, deliveredFullSha, pkg.dir))) {
            issues.push({
              code: "data-commit-mismatch",
              level: "error",
              area: "api",
              file: API_REL_PATH,
              message: cStrings.dataCommitMismatch(API_REL_PATH, apiData.commit.slice(0, 7), deliveredShortSha, "api")
            });
          }
        }
        if (apiNotesLoaded) {
          const missing = apiData.operations.filter((op) => !operationSummary(op, apiNotes)).map(operationKey);
          if (missing.length > 0) {
            issues.push({
              code: "api-undescribed",
              level: "warning",
              area: "api",
              file: API_NOTES_REL_PATH,
              message: cStrings.apiNoSummary(missing.length, missing)
            });
          }
          const keys = new Set(apiData.operations.map(operationKey));
          for (const key of Object.keys(apiNotes.operations)) {
            if (!keys.has(key)) {
              issues.push({
                code: "api-note-stale",
                level: "error",
                area: "api",
                file: API_NOTES_REL_PATH,
                message: cStrings.apiNoteStale(key)
              });
            }
          }
        }
      }
    }
    issues.push(
      ...await checkFacts({
        packageDir: pkg.dir,
        locale,
        usesFactsBlocks: pkg.documents.some((doc) => documentUsesDataBlock(doc, FACTS_BLOCK_NAMES)),
        final,
        repoDir,
        isGitRepo,
        deliveredFullSha,
        deliveredShortSha,
        resolveCommit: (sha) => resolveCommitSha(repoDir, sha)
      })
    );
    for (const f of findingsState.findings) {
      const line = findingsState.lineNumbers.get(f.id);
      if (f.status === "fixed") {
        if (!f.fix?.commit) {
          issues.push({
            code: "finding-fix-commit-missing",
            level: "error",
            area: "findings",
            file: FINDINGS_FILENAME,
            ...line !== void 0 ? { line } : {},
            message: cStrings.findingFixCommitMissing(f.id)
          });
        } else if (isGitRepo) {
          const fixCommit = f.fix.commit;
          const fixExists = isSafeGitRef(fixCommit) && (await runGit(repoDir, ["cat-file", "-e", `${fixCommit}^{commit}`])).ok;
          if (!fixExists) {
            issues.push({
              code: "finding-fix-commit-unknown",
              level: "error",
              area: "findings",
              file: FINDINGS_FILENAME,
              ...line !== void 0 ? { line } : {},
              message: cStrings.findingFixCommitUnknown(f.id, fixCommit, repoDir)
            });
          } else if (deliveredFullSha && deliveredShortSha) {
            const anc = await runGit(repoDir, [
              "merge-base",
              "--is-ancestor",
              fixCommit,
              deliveredFullSha
            ]);
            if (!anc.ok) {
              if (anc.code === 1) {
                issues.push({
                  code: "finding-fix-not-in-delivery",
                  level: "error",
                  area: "findings",
                  file: FINDINGS_FILENAME,
                  ...line !== void 0 ? { line } : {},
                  message: cStrings.findingFixNotInDelivery(f.id, fixCommit, deliveredShortSha)
                });
              } else {
                issues.push({
                  code: "finding-fix-commit-unknown",
                  level: "error",
                  area: "findings",
                  file: FINDINGS_FILENAME,
                  ...line !== void 0 ? { line } : {},
                  message: cStrings.findingFixCommitUnknown(f.id, fixCommit, repoDir)
                });
              }
            }
          }
        }
      }
      if (f.status === "open" && f.severity === "blocker") {
        issues.push({
          code: "blocker-finding-open",
          level: final ? "error" : "warning",
          area: "findings",
          file: FINDINGS_FILENAME,
          ...line !== void 0 ? { line } : {},
          message: cStrings.blockerFindingOpen(f.id, f.title),
          finding: { id: f.id, title: f.title }
        });
      }
    }
    const hasFinalDoc = pkg.documents.some((d) => d.status === "final");
    issues.push(...collectManifestPlaceholders(pkg, final || hasFinalDoc ? "error" : "warning"));
  }
  const knownFindingIds = new Set(findingsState.findings.map((f) => f.id));
  const manifestDelivery = pkg.manifest?.delivery;
  const plannedBy = /* @__PURE__ */ new Map();
  const askedBy = /* @__PURE__ */ new Map();
  const note = (map, key, doc) => {
    const list = map.get(key) ?? [];
    if (!list.includes(doc)) map.set(key, [...list, doc]);
  };
  const deliveryQuestions = strings.plan.deliveryQuestions;
  const undecidedData = new Set(undecidedDeliveryData(manifestDelivery));
  const generatedQuestions = new Set(Object.values(deliveryQuestions).map((q) => strings.lint.messages.openQuestion(q)));
  const holes = issues.flatMap((i) => i.code === "manifest-placeholder" ? [{ field: i.field, placeholder: i.placeholder }] : []);
  const noteHole = (field, place2, elevate) => {
    for (const hole of issues.filter((i) => i.code === "manifest-placeholder" && i.field === field)) {
      if (elevate) hole.level = "error";
      if (!hole.citedIn?.includes(place2.document)) hole.citedIn = [...hole.citedIn ?? [], place2.document];
      hole.places = [...hole.places ?? [], place2];
    }
  };
  const undecidedPlaces = /* @__PURE__ */ new Map();
  issues.push(...await inspectCopiedScreenshots(pkg));
  for (const doc of pkg.documents) {
    if (!fs12.existsSync(doc.dir) || !fs12.statSync(doc.dir).isDirectory()) {
      issues.push({
        code: "doc-dir-missing",
        level: "error",
        area: doc.type,
        file: doc.relDir,
        message: cStrings.docDirMissing(doc.type, doc.relDir)
      });
      continue;
    }
    const source = loadDocumentSource(doc.dir, doc.relDir);
    const outFileName = getDocumentOutputFilename(doc, pkg.mode);
    const outPath = path10.join(doc.dir, "dist", outFileName);
    const relOutPath = `${doc.relDir}/dist/${outFileName}`;
    const prepared = source ? prepareDocument(pkg, doc, source, {
      findings: findingsState.findings,
      results: resultsState.results,
      dependencies: depsState.data,
      dependencyNotes: depsState.notes,
      schema: schemaData,
      schemaNotes,
      api: apiData,
      apiNotes
    }) : null;
    const buildStatusLevel = final || doc.status === "final" ? "error" : "warning";
    if (!fs12.existsSync(outPath)) {
      issues.push({
        code: "doc-not-built",
        level: buildStatusLevel,
        area: doc.type,
        file: relOutPath,
        message: cStrings.docNotBuilt(doc.type, outFileName)
      });
    } else {
      if (pkg.manifest?.pdf?.engine !== "none" && /\.docx$/i.test(outFileName)) {
        const pdfName2 = outFileName.replace(/\.docx$/i, ".pdf");
        const pdfPath = path10.join(doc.dir, "dist", pdfName2);
        if (final && !fs12.existsSync(pdfPath)) {
          issues.push({
            code: "pdf-missing",
            level: "error",
            area: doc.type,
            file: `${doc.relDir}/dist/${pdfName2}`,
            message: cStrings.pdfMissing(doc.type, pdfName2)
          });
        } else if (fs12.existsSync(pdfPath) && fs12.statSync(pdfPath).mtimeMs + 1e3 < fs12.statSync(outPath).mtimeMs) {
          issues.push({
            code: "pdf-stale",
            level: buildStatusLevel,
            area: doc.type,
            file: `${doc.relDir}/dist/${pdfName2}`,
            message: cStrings.pdfStale(doc.type, pdfName2, outFileName)
          });
        }
      }
      const staleInput = detectStaleOutput(pkg, doc, outPath, source, prepared?.parsed);
      if (staleInput) {
        issues.push({
          ...onlyDeliveryChanged(pkg, doc, outPath, source, prepared?.parsed) ? { reason: "delivery" } : {},
          code: "doc-stale",
          level: buildStatusLevel,
          area: doc.type,
          file: relOutPath,
          message: cStrings.docStale(doc.type, outFileName, staleInput)
        });
      }
    }
    if (!source || !prepared) {
      issues.push({
        code: "doc-source-missing",
        level: "error",
        area: doc.type,
        file: doc.relDir,
        message: strings.cli.manualNotFound(doc.dir)
      });
      continue;
    }
    const { resolvedMarkdown, parsed, varIssues, blockIssues } = prepared;
    if (doc.type === "guia-visual" && !looksLikeTemplate(doc.dir, documentKind(doc))) {
      const record = readRecord(doc.dir, READING_RECORDS);
      const at = { level: "warning", area: doc.type, file: `${doc.relDir}/${record?.name ?? READING_RECORDS[0]}` };
      if (!record) {
        issues.push({ ...at, code: "reading-test-missing", message: cStrings.readingTestMissing(doc.type) });
      } else if (record.problem) {
        issues.push({ ...at, code: "reading-test-invalid", message: cStrings.readingTestInvalid(doc.type, record.name, record.problem) });
      } else {
        const stale = staleSource(record, doc.dir, flowFigures(doc.dir, parsed).map((f) => f.source));
        if (stale) issues.push({ ...at, code: "reading-test-stale", message: cStrings.readingTestStale(doc.type, stale) });
      }
    }
    if (!looksLikeTemplate(doc.dir, documentKind(doc))) {
      const record = readRecord(doc.dir, COMPLETENESS_RECORDS);
      const at = { level: "warning", area: doc.type, file: `${doc.relDir}/${record?.name ?? COMPLETENESS_RECORDS[0]}` };
      if (!record) {
        if (documentKind(doc) === "manual-usuario" || doc.type === "guia-visual") {
          issues.push({ ...at, code: "completeness-missing", message: cStrings.completenessMissing(doc.type) });
        }
      } else if (!record.data) {
        issues.push({ ...at, code: "completeness-invalid", message: cStrings.completenessInvalid(doc.type, record.name, record.problem) });
      } else {
        const stale = staleSource(record, doc.dir, completenessSources(pkg.dir, doc.dir, source.files, parsed));
        if (stale) issues.push({ ...at, code: "completeness-stale", message: cStrings.completenessStale(doc.type, stale) });
        const { hasCoverage, gaps } = completenessFindings(record.data);
        if (!hasCoverage) {
          issues.push({ ...at, code: "completeness-invalid", message: cStrings.completenessInvalid(doc.type, record.name, "covered") });
        }
        for (const gap of gaps) {
          issues.push({ ...at, code: "completeness-gap", message: cStrings.completenessGap(doc.type, gap) });
        }
      }
    }
    const authored = source.markdown.replace(/<!--[\s\S]*?-->/g, "");
    if (manifestDelivery) {
      for (const block of parseManual(source.markdown).blocks) {
        const part = block.type === "data_block" ? partOfBlock(block.name) : void 0;
        if (part) note(plannedBy, part, doc);
      }
      for (const [, key] of authored.matchAll(/\{\{\s*([\w.]+)\s*\}\}/g)) {
        if (undecidedData.has(key)) note(askedBy, key, doc);
      }
      const concerned = findingsState.findings.filter((f) => (f.status === "open" || f.status === "accepted") && f.affects?.includes(doc.type));
      if (concerned.length && !looksLikeTemplate(doc.dir, documentKind(doc))) {
        const text = `${authored}
${JSON.stringify(parsed.blocks)}`;
        for (const f of concerned) {
          if (new RegExp(`\\b${f.id}\\b`).test(text)) continue;
          issues.push({ code: "finding-not-cited", level: "warning", area: doc.type, file: source.files[0], message: cStrings.findingNotCited(f.id, doc.title) });
        }
      }
    }
    if (pkg.mode === "manifest" && doc.type === "pruebas-aceptacion") {
      issues.push(...inspectAcceptance(pkg, doc, prepared.acceptanceCases, final, locale));
      issues.push(...inspectTraceability(pkg, doc, source, final, locale));
    }
    const generatedAbs = new Map(
      Object.entries(prepared.generatedDiagrams).map(([rel, content]) => [path10.join(doc.dir, rel), { rel, content }])
    );
    const referenced = collectReferencedDiagrams(doc.dir, parsed).filter((s) => !generatedAbs.has(s));
    for (const [abs] of generatedAbs) referenced.push(abs);
    for (const diagramSource of referenced) {
      const gen = generatedAbs.get(diagramSource);
      const state = gen ? generatedDiagramState(doc.dir, gen.rel, gen.content) : diagramState(diagramSource, variantOf(doc));
      if (state === "fresh") continue;
      const rel = path10.relative(pkg.dir, diagramSource).replace(/\\/g, "/");
      issues.push({
        code: "diagram-stale",
        level: final ? "error" : "warning",
        area: doc.type,
        file: rel,
        message: state === "missing" ? strings.diagrams.checkMissing(path10.basename(diagramSource)) : strings.diagrams.checkStale(path10.basename(diagramSource))
      });
    }
    for (const err of varIssues) {
      issues.push({
        code: err.code,
        level: "error",
        area: doc.type,
        file: err.file,
        ...err.line !== void 0 ? { line: err.line } : {},
        message: err.message
      });
    }
    for (const err of blockIssues) {
      issues.push({
        code: err.code,
        level: "error",
        area: doc.type,
        file: err.file,
        ...err.line !== void 0 ? { line: err.line } : {},
        message: err.message
      });
    }
    const lintResult = await lintManual({
      dir: pkg.dir,
      config: pkg.config,
      ast: parsed,
      markdownText: resolvedMarkdown,
      docRelDir: doc.relDir,
      sourceMap: source.sourceMap,
      configRelFile: pkg.configFile,
      docType: documentKind(doc)
    });
    for (const err of lintResult.errors) {
      issues.push({
        code: err.code,
        level: "error",
        area: doc.type,
        file: err.file,
        ...err.line !== void 0 ? { line: err.line } : {},
        message: `[${doc.type}] ${err.message}`
      });
    }
    const elevatePlaceholders = final || doc.status === "final";
    for (const field of coverGaps(pkg, parsed.cover, holes)) noteHole(field, { document: doc.type }, elevatePlaceholders);
    for (const warn of lintResult.warnings) {
      const origin = originOfWarning(pkg, warn, holes);
      const place2 = { document: doc.type, file: warn.file, line: warn.line };
      if (warn.code === MARKER_CODES.question && generatedQuestions.has(warn.message)) {
        for (const field of origin?.kind === "delivery" ? origin.fields : []) {
          undecidedPlaces.set(field, [...undecidedPlaces.get(field) ?? [], place2]);
        }
        continue;
      }
      if (warn.code === "template-placeholder" && origin?.kind === "delivery") {
        for (const field of origin.fields) noteHole(field, place2, elevatePlaceholders);
        continue;
      }
      const isPlaceholder2 = isMarkerCode(warn.code) || warn.code === "template-placeholder";
      issues.push({
        code: warn.code,
        level: isPlaceholder2 && elevatePlaceholders ? "error" : "warning",
        area: doc.type,
        file: warn.file,
        ...warn.line !== void 0 ? { line: warn.line } : {},
        message: `[${doc.type}] ${warn.message}`
      });
    }
    const written = source.markdown.replace(/<!--[\s\S]*?-->/g, "").replace(/^(`{3,}|~{3,})[\s\S]*?^\1\s*$/gm, "");
    if (/^\s*\[\[HALLAZGOS\b/m.test(written) && !fs12.existsSync(path10.join(pkg.dir, FINDINGS_FILENAME))) {
      issues.push({
        code: "findings-missing",
        level: "warning",
        area: doc.type,
        file: doc.relDir,
        message: cStrings.findingsMissing
      });
    }
    if (!findingsState.loadFailed) {
      const lines = resolvedMarkdown.split("\n");
      const tabledFindings = /* @__PURE__ */ new Map();
      const commentState = { inComment: false };
      let codeFenceChar = null;
      let codeFenceLen = 0;
      for (let i = 0; i < lines.length; i++) {
        const raw = lines[i];
        const trimmed = raw.trim();
        const fenceMatch = /^(`{3,}|~{3,})/.exec(trimmed);
        if (fenceMatch) {
          const marker = fenceMatch[1];
          if (!codeFenceChar) {
            codeFenceChar = marker[0];
            codeFenceLen = marker.length;
          } else if (marker[0] === codeFenceChar && marker.length >= codeFenceLen && new RegExp(`^${codeFenceChar}{${codeFenceLen},}\\s*$`).test(trimmed)) {
            codeFenceChar = null;
            codeFenceLen = 0;
          }
          continue;
        }
        if (codeFenceChar) {
          continue;
        }
        const withoutComments = stripHtmlCommentsLine(raw, commentState);
        if (!withoutComments) {
          continue;
        }
        FINDING_REF_RE.lastIndex = 0;
        let m;
        while ((m = FINDING_REF_RE.exec(withoutComments)) !== null) {
          const id = m[0];
          if (trimmed.startsWith("|")) tabledFindings.set(id, i);
          if (!knownFindingIds.has(id)) {
            const loc = source.mapLine(i + 1);
            issues.push({
              code: "unknown-finding-ref",
              level: "error",
              area: doc.type,
              file: loc.file,
              ...loc.line !== void 0 ? { line: loc.line } : {},
              message: cStrings.unknownFindingRef(id)
            });
          }
        }
      }
      const unsettled = findingsState.findings.filter((f) => f.status === "open" && !tabledFindings.has(f.id)).map((f) => f.id);
      if (doc.type === "acta-entrega" && tabledFindings.size > 0 && unsettled.length > 0) {
        const loc = source.mapLine(Math.max(...tabledFindings.values()) + 1);
        issues.push({
          code: "finding-without-agreement",
          level: "warning",
          area: doc.type,
          file: loc.file,
          ...loc.line !== void 0 ? { line: loc.line } : {},
          message: cStrings.findingWithoutAgreement(unsettled)
        });
      }
    }
  }
  if (pkg.documents.length > 0 && !pkg.documents.some((d) => /\[\[(DEPENDENCIAS|DEPENDENCIES)\s[^\]]*(directas|direct)\b/.test(loadDocumentSource(d.dir, d.relDir)?.markdown ?? ""))) {
    for (let i = issues.length - 1; i >= 0; i--) if (issues[i].code === "deps-missing-purpose") issues.splice(i, 1);
  }
  if (pkg.mode === "manifest") {
    try {
      const review = loadReviewFile(pkg.dir, locale, repoDir);
      const openFindings = new Set(findingsState.findings.filter((f) => f.status === "open").map((f) => f.id));
      const outside = new Set(pkg.excluded.map((d) => d.type));
      const openCount = review.items.filter(
        (item) => item.status === "open" && !(item.target.document && outside.has(item.target.document)) && (!item.target.finding || item.decision !== "person" && openFindings.has(item.target.finding))
      ).length;
      if (openCount > 0) {
        issues.push({
          code: "review-open",
          level: final ? "error" : "warning",
          area: "review",
          file: REVIEW_FILENAME,
          message: cStrings.reviewOpen(openCount)
        });
      }
    } catch (err) {
      issues.push({
        code: "review-invalid",
        level: "error",
        area: "review",
        file: REVIEW_FILENAME,
        message: cStrings.reviewInvalid(err instanceof Error ? err.message : String(err))
      });
    }
  }
  const agreementDocs = pkg.documents.filter((d) => /^\s*\[\[(ACUERDOS_HALLAZGOS|FINDING_AGREEMENTS)\]\]/m.test((loadDocumentSource(d.dir, d.relDir)?.markdown ?? "").replace(/<!--[\s\S]*?-->/g, "")));
  if (agreementDocs.length > 0 && !findingsState.loadFailed) {
    let decisions = {};
    try {
      decisions = readDecisions(pkg.dir, locale);
    } catch {
    }
    const open = findingsState.findings.filter((f) => f.status === "open");
    const undecided = open.filter((f) => !decisions[f.id]).length;
    const undated = open.filter((f) => decisions[f.id] && !decisions[f.id].due).length;
    if (undecided + undated > 0) {
      issues.push({
        code: "agreement-pending",
        level: final || agreementDocs.some((d) => d.status === "final") ? "error" : "warning",
        area: "findings",
        file: FINDINGS_FILENAME,
        message: cStrings.agreementPending(undecided, undated, agreementDocs.map((d) => d.title).join(", "))
      });
    }
  }
  if (manifestDelivery) {
    const levelFor = (docs) => final || docs.some((d) => d.status === "final") ? "error" : "warning";
    for (const [part, docs] of plannedBy) {
      if (partStatus(part, manifestDelivery).missing.length === 0) continue;
      issues.push({
        code: "plan-undecided",
        level: levelFor(docs),
        area: "delivery",
        file: pkg.configFile,
        message: cStrings.planUndecided(planWords(locale, manifestDelivery.internal).partNames[part], docs.map((d) => d.title)),
        field: `delivery.plan.${part}`
      });
    }
    for (const [key, docs] of askedBy) {
      issues.push({
        code: "delivery-undecided",
        level: levelFor(docs),
        area: "delivery",
        file: pkg.configFile,
        message: cStrings.deliveryUndecided(strings.plan.deliveryNames[key], key),
        field: `delivery.${key}`,
        places: undecidedPlaces.get(`delivery.${key}`) ?? docs.map((d) => ({ document: d.type }))
      });
    }
  }
  let errors = 0;
  let warnings = 0;
  for (const issue of issues) {
    const fix = fixHintFor(issue, locale);
    if (fix) issue.fix = fix;
    if (issue.level === "error") {
      errors++;
    } else {
      warnings++;
    }
  }
  return { issues, errors, warnings };
}
function groupCheckIssues(result, areaOrder) {
  const byArea = /* @__PURE__ */ new Map();
  for (const issue of result.issues) {
    const list = byArea.get(issue.area);
    if (list) {
      list.push(issue);
    } else {
      byArea.set(issue.area, [issue]);
    }
  }
  const orderIndex = (area) => {
    const idx = areaOrder.indexOf(area);
    return idx === -1 ? areaOrder.length : idx;
  };
  const groups = [...byArea.entries()].map(([area, list]) => {
    const sorted = [...list].sort((a, b) => {
      if (a.level === b.level) return 0;
      return a.level === "error" ? -1 : 1;
    });
    const hasErrors = sorted.some((i) => i.level === "error");
    return { area, issues: sorted, hasErrors };
  });
  groups.sort((a, b) => {
    if (a.hasErrors !== b.hasErrors) {
      return a.hasErrors ? -1 : 1;
    }
    const diff = orderIndex(a.area) - orderIndex(b.area);
    if (diff !== 0) return diff;
    return a.area.localeCompare(b.area);
  });
  return groups.map(({ area, issues }) => ({ area, issues }));
}

// src/facts-cli.ts
import path13 from "path";

// src/set-commit.ts
import { execFileSync } from "child_process";
import fs13 from "fs";
import YAML3, { Scalar } from "yaml";
function resolveRef(repoDir, ref) {
  if (ref.startsWith("-")) return null;
  try {
    return execFileSync("git", ["rev-parse", "--verify", `${ref}^{commit}`], {
      cwd: repoDir,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"]
    }).trim();
  } catch {
    return null;
  }
}
function writeDeliveredCommit(manifestPath, commit2) {
  const content = fs13.readFileSync(manifestPath, "utf8");
  const doc = YAML3.parseDocument(content);
  if (doc.errors.length > 0) throw new Error(doc.errors[0].message);
  const previous = doc.getIn(["delivery", "source", "commit"]);
  const node = new Scalar(commit2);
  node.type = Scalar.QUOTE_DOUBLE;
  const existing = doc.getIn(["delivery", "source", "commit"], true);
  if (existing && typeof existing === "object" && "comment" in existing) node.comment = existing.comment;
  doc.setIn(["delivery", "source", "commit"], node);
  fs13.writeFileSync(manifestPath, doc.toString({ lineWidth: 0 }), "utf8");
  return typeof previous === "string" ? previous : void 0;
}
function staleArtifacts(pkg, repoDir, commit2) {
  const locale = pkg.config.locale;
  const stale = [];
  const check = (name, dataCommit, dirty) => {
    if (!dataCommit) return;
    const resolved = resolveRef(repoDir, dataCommit) ?? dataCommit;
    if (dirty || resolved !== commit2 && !sameCodeTree(repoDir, resolved, commit2, pkg.dir)) stale.push(name);
  };
  const safe = (load) => {
    try {
      return load();
    } catch {
      return null;
    }
  };
  const deps = safe(() => loadDependenciesData(pkg.dir, locale));
  check("dependencies", deps?.commit, deps?.dirty);
  const schema = safe(() => loadSchemaData(pkg.dir, locale));
  check("schema", schema?.commit, schema?.dirty);
  const api = safe(() => loadApiData(pkg.dir, locale));
  check("api", api?.commit, api?.dirty);
  for (const r of safe(() => loadAllResults(pkg.dir, locale)) ?? []) check(`results/${r.name}`, r.commit, r.dirty);
  return stale;
}

// src/facts-context.ts
import fs14 from "fs";
import path11 from "path";
var STACK_FILES = [
  [/^package\.json$/, "Node.js (package.json)"],
  [/^pnpm-workspace\.yaml$/, "pnpm workspaces (pnpm-workspace.yaml)"],
  [/^pom\.xml$/, "Maven (pom.xml)"],
  [/^(build\.gradle|build\.gradle\.kts|settings\.gradle|settings\.gradle\.kts)$/, "Gradle"],
  [/^(requirements\.txt|pyproject\.toml|Pipfile)$/, "Python"],
  [/^go\.mod$/, "Go (go.mod)"],
  [/^Cargo\.toml$/, "Rust (Cargo.toml)"],
  [/^composer\.json$/, "PHP (composer.json)"],
  [/^Gemfile$/, "Ruby (Gemfile)"],
  [/\.(csproj|sln)$/, ".NET"],
  [/^Dockerfile(\..*)?$/, "Dockerfile"],
  [/^(tsconfig\.json)$/, "TypeScript (tsconfig.json)"],
  [/^prisma\/schema\.prisma$/, "Prisma"]
];
var NODE_FRAMEWORKS = ["next", "react", "vue", "nuxt", "@angular/core", "svelte", "express", "fastify", "@nestjs/core", "koa", "hono", "vite", "electron", "prisma", "typeorm", "sequelize", "knex", "drizzle-orm", "playwright", "vitest", "jest"];
function stackHints(repoDir, packageDir) {
  const { files } = listRepoFiles(repoDir, packageDir);
  const hints = /* @__PURE__ */ new Set();
  for (const f of files) {
    if (f.split("/").length > 3) continue;
    const base = f.split("/").pop();
    for (const [re, label] of STACK_FILES) if (re.test(base) || re.test(f)) hints.add(label);
  }
  const text = readText(repoDir, "package.json");
  if (text) {
    try {
      const pkg = JSON.parse(text);
      const all = { ...pkg.dependencies, ...pkg.devDependencies };
      const found = NODE_FRAMEWORKS.filter((n) => n in all);
      if (found.length > 0) hints.add(`package.json menciona: ${found.join(", ")}`);
    } catch {
    }
  }
  return [...hints].sort();
}
function cap(items, max) {
  return { shown: items.slice(0, max), more: Math.max(0, items.length - max) };
}
function buildContext(options) {
  const { pkg, facts, repoDir } = options;
  const locale = pkg.config.locale;
  const s = getFactsStrings(locale);
  const c = s.context;
  const delivery = pkg.manifest.delivery;
  const out = [];
  out.push(`# ${c.title}`, "");
  for (const l of c.indexNote) out.push(`> ${l}`);
  if (options.factsStale) out.push("", `> ${c.stale}`);
  out.push("");
  out.push(`## ${c.product}`);
  out.push(`- ${delivery.product.name} v${delivery.product.version}${delivery.provider?.name ? ` (${delivery.provider.name})` : ""}`);
  out.push(`- ${c.delivered}: ${delivery.source?.commit ? `commit ${delivery.source.commit.slice(0, 7)}` : "-"}${facts ? `; facts: commit ${facts.commit.slice(0, 7)}${facts.dirty ? " (dirty)" : ""}` : ""}`);
  const hints = stackHints(repoDir, pkg.dir);
  if (hints.length > 0) out.push(`- ${c.stack}: ${hints.join("; ")}`);
  out.push("");
  if (!facts) {
    out.push(`## ${c.services}`, `- ${c.notExtracted}`, "");
  } else {
    const svc = cap(facts.services, 12);
    out.push(`## ${c.services} [[SERVICIOS]]`);
    if (facts.services.length === 0) out.push("- (0)");
    for (const x of svc.shown) {
      const ports = x.ports.map((p) => p.host && p.container ? `${p.host}:${p.container}${p.protocol ? `/${p.protocol}` : ""}` : p.raw).join(", ");
      const image = x.image ?? (x.build ? `build ${x.build.context ?? "."}` : "?");
      out.push(`- ${x.name}: ${image}${ports ? `; ${ports}` : ""}${x.profiles.length ? `; ${s.profile} ${x.profiles.join(",")}` : ""}${x.uncertain ? ` ${c.ambiguous(x.uncertainFields.join(", "))}` : ""} (${x.file}:${x.line})`);
    }
    if (svc.more > 0) out.push(`- ... +${svc.more}`);
    out.push("");
    const required = facts.env.filter((f) => !f.codeOnly && (f.required === "yes" || f.required === "no-default")).length;
    const codeOnly = facts.env.filter((f) => f.codeOnly).length;
    const secrets = facts.env.filter((f) => f.secret).length;
    out.push(`## ${c.env(facts.env.filter((f) => !f.codeOnly).length, required, codeOnly, secrets)} [[VARIABLES]]`, "");
    const migDirs = new Set(facts.migrations.map((m) => m.dir));
    out.push(`## ${c.migrations(facts.migrations.length, migDirs.size)} [[MIGRACIONES]]`);
    for (const d of cap([...migDirs], 5).shown) out.push(`- ${d} (${facts.migrations.filter((m) => m.dir === d).length})`);
    out.push("");
    const npm = facts.scripts.filter((x) => x.kind === "npm");
    const others = facts.scripts.filter((x) => x.kind !== "npm");
    out.push(`## ${c.scripts} [[SCRIPTS]]`);
    out.push(`- npm: ${npm.length} (${[...new Set(npm.map((x) => x.name))].slice(0, 12).join(", ")}${npm.length > 12 ? ", ..." : ""}); make/just/task: ${others.length}`);
    out.push("");
    if (facts.ci.length > 0) {
      out.push(`## ${c.ci}`);
      const files = [...new Set(facts.ci.map((j) => j.file))];
      for (const f of cap(files, 6).shown) out.push(`- ${f}: ${facts.ci.filter((j) => j.file === f).map((j) => j.id).join(", ")}`);
      out.push("");
    }
    const ch = facts.changes;
    out.push(`## ${(ch.from || ch.fromSource === "root") && ch.to ? c.changes(ch.commits.length, ch.from ? ch.from.slice(0, 7) : "root", ch.to.slice(0, 7)) : c.changesNone} [[CAMBIOS]]`);
    const byType = /* @__PURE__ */ new Map();
    for (const x of ch.commits) byType.set(x.type, (byType.get(x.type) ?? 0) + 1);
    if (byType.size > 0) out.push(`- ${[...byType.entries()].map(([t, n]) => `${t}: ${n}`).join(", ")}`);
    out.push("");
  }
  const extra = [];
  try {
    const api = loadApiData(pkg.dir, locale);
    if (api) extra.push(`- ${c.endpoints(api.operations.length)} [[ENDPOINTS]]`);
  } catch {
  }
  try {
    const schema = loadSchemaData(pkg.dir, locale);
    if (schema) extra.push(`- ${c.tables(schema.tables.length, schema.tables.reduce((n, t) => n + t.columns.length, 0))} [[ESQUEMA]]`);
  } catch {
  }
  try {
    const deps = loadDependenciesData(pkg.dir, locale);
    if (deps) extra.push(`- ${c.deps(deps.packages.length, deps.packages.filter((p) => p.direct).length)} [[DEPENDENCIAS]]`);
  } catch {
  }
  try {
    const results = loadAllResults(pkg.dir, locale);
    if (results.length > 0) extra.push(`- ${c.tests}: ${results.map((r) => `${r.name} ${r.passed}/${r.total}${r.failed ? ` (${r.failed} fail)` : ""}`).join("; ")} [[PRUEBAS]]`);
  } catch {
  }
  try {
    const sum = summarizeFindings(loadFindings(path11.join(pkg.dir, FINDINGS_FILENAME), locale));
    extra.push(`- ${c.findings(sum.open, sum.total)} [[HALLAZGOS]]`);
  } catch {
  }
  if (extra.length > 0) out.push(...extra, "");
  out.push(`## ${c.documents}`);
  for (const d of pkg.documents) {
    const manual = [d.view ? `view: ${d.view}` : "", d.application ? `application: ${d.application}` : ""].filter(Boolean).join(", ");
    out.push(`- ${d.type}: v${d.version} (${d.status})${manual ? ` [${manual}]` : ""}`);
  }
  out.push("");
  if (facts) {
    const uncertain = uncertainLines(facts);
    const total = countUncertain(facts).total + facts.source.problems.length;
    out.push(`## ${c.uncertain(total)}`);
    const shown = cap(uncertain, 25);
    out.push(...shown.shown.map((l) => l.length > 220 ? `${l.slice(0, 219)}\u2026` : l));
    if (shown.more > 0) out.push(`- ... +${shown.more} (data/facts.json)`);
    if (uncertain.length === 0) out.push("- (0)");
    out.push("");
  }
  out.push(c.blocks);
  return `${out.join("\n")}
`;
}
function writeContext(options) {
  const text = buildContext(options);
  const outPath = path11.join(options.pkg.dir, CONTEXT_REL_PATH);
  fs14.mkdirSync(path11.dirname(outPath), { recursive: true });
  fs14.writeFileSync(outPath, text, "utf8");
  return { text, outPath };
}

// src/package-dir.ts
import fs15 from "fs";
import path12 from "path";
var DEFAULT_DIR = "docs/handover";
function defaultPackageDir(startDir = process.cwd()) {
  let current = path12.resolve(startDir);
  for (; ; ) {
    const candidates = [current, path12.join(current, DEFAULT_DIR)];
    for (const candidate of candidates) {
      if (fs15.existsSync(path12.join(candidate, "handover.yaml"))) {
        return path12.relative(path12.resolve(startDir), candidate) || ".";
      }
    }
    const parent = path12.dirname(current);
    if (parent === current) return DEFAULT_DIR;
    current = parent;
  }
}

// src/facts-cli.ts
function detectLocaleFromDirSafe(dir) {
  try {
    return loadPackage(dir).config.locale;
  } catch {
    return "es";
  }
}
function runFactsExtraction(pkg) {
  const manifest = pkg.manifest;
  const repoDir = path13.resolve(pkg.dir, manifest.delivery.source?.repo ?? "../..");
  return extractFacts({
    packageDir: pkg.dir,
    repoDir,
    locale: pkg.config.locale,
    config: manifest.facts,
    sourceCommit: manifest.delivery.source?.commit,
    previousCommit: manifest.delivery.previousCommit
  });
}
function reportFacts(io, pkg, res) {
  const fs44 = getFactsStrings(pkg.config.locale);
  const { data } = res;
  const counts = countUncertain(data);
  io.log(
    fs44.cli.extracted(
      path13.relative(process.cwd(), res.outPath) || res.outPath,
      {
        env: data.env.filter((f) => !f.codeOnly).length,
        services: data.services.length,
        scripts: data.scripts.length,
        migrations: data.migrations.length,
        ci: data.ci.length,
        commits: data.changes.commits.length,
        uncertain: counts.total
      },
      data.commit.slice(0, 7),
      data.dirty
    )
  );
  const lines = uncertainLines(data);
  if (lines.length > 0) {
    io.warn(fs44.cli.uncertainHeading);
    for (const l of lines.slice(0, 30)) io.warn(l.length > 260 ? `${l.slice(0, 259)}\u2026` : l);
    if (lines.length > 30) io.warn(`... +${lines.length - 30}`);
  }
}
function parseArgs(args) {
  let dir = defaultPackageDir();
  let refresh = false;
  let help = false;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--dir") dir = args[++i] ?? dir;
    else if (a.startsWith("--dir=")) dir = a.slice(6);
    else if (a === "--refresh") refresh = true;
    else if (a === "--help" || a === "-h") help = true;
    else return { dir, refresh, help, error: a };
  }
  return { dir, refresh, help };
}
async function runContext(args, io) {
  const parsed = parseArgs(args);
  const locale = detectLocaleFromDirSafe(path13.resolve(parsed.dir));
  if (parsed.error) {
    io.error(getStrings(locale).cli.unknownOption("context", parsed.error));
    return 1;
  }
  if (parsed.help) {
    io.log("handover context [--refresh] [--dir docs/handover]");
    return 0;
  }
  const pkg = loadPackage(path13.resolve(parsed.dir));
  const fs44 = getFactsStrings(pkg.config.locale);
  if (pkg.mode !== "manifest" || !pkg.manifest) {
    io.error(fs44.cli.contextNeedsManifest);
    return 1;
  }
  const repoDir = path13.resolve(pkg.dir, pkg.manifest.delivery.source?.repo ?? "../..");
  let facts = null;
  try {
    facts = parsed.refresh ? null : loadFactsData(pkg.dir);
  } catch (err) {
    io.warn(err instanceof Error ? err.message : String(err));
  }
  if (!facts) {
    if (!parsed.refresh) io.warn(fs44.cli.contextFactsMissing);
    try {
      facts = runFactsExtraction(pkg).data;
    } catch (err) {
      io.error(err instanceof Error ? err.message : String(err));
      return 1;
    }
  }
  let stale = false;
  const delivered = pkg.manifest.delivery.source?.commit;
  if (delivered) {
    const resolved = resolveRef(repoDir, delivered);
    stale = Boolean(resolved) && facts.commit !== resolved && !sameCodeTree(repoDir, facts.commit, resolved, pkg.dir);
  }
  const { text } = writeContext({ pkg, facts, repoDir, factsStale: stale });
  io.log(text.trimEnd());
  return 0;
}

// src/layout.ts
import fs16 from "fs";
import JSZip from "jszip";
var TWIPS_PER_CM = 566.929133858;
var EMU_PER_CM = 36e4;
var DEFAULT_PAGE_WIDTH_CM = 21;
var DEFAULT_PAGE_HEIGHT_CM = 29.7;
var DEFAULT_MARGIN_LR_CM = 2.5;
var DEFAULT_MARGIN_TOP_CM = 2.2;
var DEFAULT_MARGIN_BOTTOM_CM = 2;
var WIDTH_TOLERANCE_CM = 0.05;
var MIN_IMAGE_WIDTH_CM = 3.95;
var DEFAULT_CELL_MARGIN_LR_CM = 200 / TWIPS_PER_CM;
var CHAR_WIDTH_CM = 0.18;
var MONO_CHAR_WIDTH_CM = 0.19;
var MIN_UNBREAKABLE_TOKEN_LEN = 16;
var CELL_OVERFLOW_TOLERANCE_CM = 0.2;
var SPARSE_PAGE_RATIO = 0.15;
var LONG_TABLE_MIN_PAGES = 3;
function defaultSectionMetrics() {
  return {
    pageWidthCm: DEFAULT_PAGE_WIDTH_CM,
    pageHeightCm: DEFAULT_PAGE_HEIGHT_CM,
    textWidthCm: DEFAULT_PAGE_WIDTH_CM - 2 * DEFAULT_MARGIN_LR_CM,
    textHeightCm: DEFAULT_PAGE_HEIGHT_CM - DEFAULT_MARGIN_TOP_CM - DEFAULT_MARGIN_BOTTOM_CM
  };
}
function decodeXmlEntities(text) {
  return text.replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
    const cp = Number.parseInt(hex, 16);
    return Number.isFinite(cp) ? String.fromCodePoint(cp) : "";
  }).replace(/&#(\d+);/g, (_, dec) => {
    const cp = Number.parseInt(dec, 10);
    return Number.isFinite(cp) ? String.fromCodePoint(cp) : "";
  }).replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}
function parseAttr(tag, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = tag.match(new RegExp(`(?:\\s|^)${escaped}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`));
  return match ? match[1] ?? match[2] : void 0;
}
function parseIntAttr(tag, name) {
  const raw = parseAttr(tag, name);
  if (raw === void 0) return void 0;
  const n = Number(raw);
  return Number.isFinite(n) ? Math.trunc(n) : void 0;
}
function parseSectPrMetrics(sectPrXml) {
  const base = defaultSectionMetrics();
  let widthTwips = base.pageWidthCm * TWIPS_PER_CM;
  let heightTwips = base.pageHeightCm * TWIPS_PER_CM;
  let leftTwips = DEFAULT_MARGIN_LR_CM * TWIPS_PER_CM;
  let rightTwips = DEFAULT_MARGIN_LR_CM * TWIPS_PER_CM;
  let topTwips = DEFAULT_MARGIN_TOP_CM * TWIPS_PER_CM;
  let bottomTwips = DEFAULT_MARGIN_BOTTOM_CM * TWIPS_PER_CM;
  const pgSzMatch = sectPrXml.match(/<w:pgSz\b[^>]*\/?>/);
  if (pgSzMatch) {
    const tag = pgSzMatch[0];
    const w = parseIntAttr(tag, "w:w");
    const h = parseIntAttr(tag, "w:h");
    const orient = parseAttr(tag, "w:orient");
    if (w && w > 0 && h && h > 0) {
      if (orient === "landscape" && w < h) {
        widthTwips = h;
        heightTwips = w;
      } else {
        widthTwips = w;
        heightTwips = h;
      }
    }
  }
  const pgMarMatch = sectPrXml.match(/<w:pgMar\b[^>]*\/?>/);
  if (pgMarMatch) {
    const tag = pgMarMatch[0];
    const left = parseIntAttr(tag, "w:left");
    const right = parseIntAttr(tag, "w:right");
    const top = parseIntAttr(tag, "w:top");
    const bottom = parseIntAttr(tag, "w:bottom");
    if (left !== void 0 && left >= 0) leftTwips = left;
    if (right !== void 0 && right >= 0) rightTwips = right;
    if (top !== void 0 && top >= 0) topTwips = top;
    if (bottom !== void 0 && bottom >= 0) bottomTwips = bottom;
  }
  const pageWidthCm = widthTwips / TWIPS_PER_CM;
  const pageHeightCm = heightTwips / TWIPS_PER_CM;
  const textWidthCm = Math.max(0.5, (widthTwips - leftTwips - rightTwips) / TWIPS_PER_CM);
  const textHeightCm = Math.max(0.5, (heightTwips - topTwips - bottomTwips) / TWIPS_PER_CM);
  return { pageWidthCm, pageHeightCm, textWidthCm, textHeightCm };
}
function extractDirectChildren(xml, allowedNames) {
  const out = [];
  let pos = 0;
  while (pos < xml.length) {
    const openIdx = xml.indexOf("<", pos);
    if (openIdx === -1) break;
    if (xml.startsWith("<!--", openIdx)) {
      const end = xml.indexOf("-->", openIdx + 4);
      pos = end === -1 ? xml.length : end + 3;
      continue;
    }
    const nextChar = xml[openIdx + 1];
    if (nextChar === "/" || nextChar === "?" || nextChar === "!") {
      const closeBracket = xml.indexOf(">", openIdx + 1);
      pos = closeBracket === -1 ? xml.length : closeBracket + 1;
      continue;
    }
    const nameMatch = xml.slice(openIdx + 1).match(/^([A-Za-z_][\w.:-]*)/);
    if (!nameMatch) {
      pos = openIdx + 1;
      continue;
    }
    const tagName = nameMatch[1];
    const gtIdx = xml.indexOf(">", openIdx + 1 + tagName.length);
    if (gtIdx === -1) break;
    const selfClosing = xml[gtIdx - 1] === "/";
    if (!allowedNames.has(tagName)) {
      pos = selfClosing ? gtIdx + 1 : findElementEnd(xml, tagName, gtIdx + 1);
      continue;
    }
    if (selfClosing) {
      out.push({ name: tagName, raw: xml.slice(openIdx, gtIdx + 1) });
      pos = gtIdx + 1;
    } else {
      const endIdx = findElementEnd(xml, tagName, gtIdx + 1);
      out.push({ name: tagName, raw: xml.slice(openIdx, endIdx) });
      pos = endIdx;
    }
  }
  return out;
}
function findElementEnd(xml, tagName, startPos) {
  let depth = 1;
  let pos = startPos;
  const openToken = `<${tagName}`;
  const closeToken = `</${tagName}`;
  while (pos < xml.length && depth > 0) {
    const nextOpen = xml.indexOf(openToken, pos);
    const nextClose = xml.indexOf(closeToken, pos);
    if (nextClose === -1) return xml.length;
    if (nextOpen !== -1 && nextOpen < nextClose) {
      const after = xml[nextOpen + openToken.length];
      if (after === ">" || after === "/" || /\s/.test(after ?? "")) {
        const gt = xml.indexOf(">", nextOpen + openToken.length);
        if (gt === -1) return xml.length;
        if (xml[gt - 1] !== "/") {
          depth++;
        }
        pos = gt + 1;
      } else {
        pos = nextOpen + openToken.length;
      }
    } else {
      const after = xml[nextClose + closeToken.length];
      if (after === ">" || /\s/.test(after ?? "")) {
        const gt = xml.indexOf(">", nextClose + closeToken.length);
        if (gt === -1) return xml.length;
        depth--;
        pos = gt + 1;
        if (depth === 0) return pos;
      } else {
        pos = nextClose + closeToken.length;
      }
    }
  }
  return pos;
}
function extractInnerXml(elementXml) {
  const firstGt = elementXml.indexOf(">");
  if (firstGt === -1 || elementXml[firstGt - 1] === "/") return "";
  const lastLt = elementXml.lastIndexOf("</");
  if (lastLt === -1 || lastLt <= firstGt) return "";
  return elementXml.slice(firstGt + 1, lastLt);
}
function extractParagraphText(pXml) {
  const parts = [];
  const tokenRe = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:br\b[^>]*\/?>|<w:cr\b[^>]*\/?>|<w:tab\b[^>]*\/?>/g;
  for (const m of pXml.matchAll(tokenRe)) {
    if (m[1] !== void 0) {
      parts.push(decodeXmlEntities(m[1]));
    } else if (m[0].startsWith("<w:tab")) {
      parts.push(" ");
    } else {
      parts.push("\n");
    }
  }
  return parts.join("");
}
function extractCellText(tcXml) {
  const inner = extractInnerXml(tcXml);
  const paragraphs = extractDirectChildren(inner, /* @__PURE__ */ new Set(["w:p"]));
  const text = paragraphs.map((p) => extractParagraphText(p.raw)).join("\n");
  const isMono = /<w:rFonts\b[^>]*Consolas/i.test(tcXml);
  return { text, isMono };
}
function extractHeadingInfo(pXml) {
  const pPrMatch = pXml.match(/<w:pPr\b[\s\S]*?<\/w:pPr>/);
  if (!pPrMatch) return null;
  const pPr = pPrMatch[0];
  let level;
  const styleMatch = pPr.match(/<w:pStyle\b[^>]*\/?>/);
  if (styleMatch) {
    const val = parseAttr(styleMatch[0], "w:val") ?? "";
    const hMatch = val.match(/^(?:Heading|T[íi]tulo|Overskrift)(\d)$/i);
    if (hMatch) {
      level = Number(hMatch[1]);
    }
  }
  if (level === void 0) {
    const outlineMatch = pPr.match(/<w:outlineLvl\b[^>]*\/?>/);
    if (outlineMatch) {
      const val = parseIntAttr(outlineMatch[0], "w:val");
      if (val !== void 0 && val >= 0 && val <= 5) {
        level = val + 1;
      }
    }
  }
  if (level === void 0) return null;
  const text = extractParagraphText(pXml).replace(/\u200B/g, "").replace(/\s+/g, " ").trim();
  if (!text) return null;
  return { level, text };
}
function shortSectionLabel(headingText) {
  const numMatch = headingText.match(/^(\d+(?:\.\d+)*)\b/);
  if (numMatch) return numMatch[1];
  return headingText.length > 48 ? `${headingText.slice(0, 45)}\u2026` : headingText;
}
function extractImagesFromXml(xml, sectionIndex, metrics, section) {
  const images = [];
  const drawingRe = /<wp:(?:inline|anchor)\b[^>]*>([\s\S]*?)<\/wp:(?:inline|anchor)>/g;
  for (const m of xml.matchAll(drawingRe)) {
    const body = m[1];
    const extentMatch = body.match(/<wp:extent\b[^>]*\/?>/);
    if (!extentMatch) continue;
    const cx = parseIntAttr(extentMatch[0], "cx");
    const cy = parseIntAttr(extentMatch[0], "cy");
    if (!cx || !cy || cx <= 0 || cy <= 0) continue;
    const docPrMatch = body.match(/<wp:docPr\b[^>]*\/?>/);
    const name = docPrMatch ? parseAttr(docPrMatch[0], "name") : void 0;
    const descr = docPrMatch ? parseAttr(docPrMatch[0], "descr") : void 0;
    images.push({
      widthCm: cx / EMU_PER_CM,
      heightCm: cy / EMU_PER_CM,
      ...name ? { name: decodeXmlEntities(name) } : {},
      ...descr ? { descr: decodeXmlEntities(descr) } : {},
      ...section ? { section } : {},
      sectionIndex,
      textWidthCm: metrics.textWidthCm,
      textHeightCm: metrics.textHeightCm
    });
  }
  return images;
}
function hasAllNoneBorders(tblPrXml) {
  const bordersMatch = tblPrXml.match(/<w:tblBorders\b[\s\S]*?<\/w:tblBorders>/);
  if (!bordersMatch) return false;
  const bordersXml = bordersMatch[0];
  const sides = ["top", "left", "bottom", "right", "insideH", "insideV"];
  return sides.every((side) => {
    const m = bordersXml.match(new RegExp(`<w:${side}\\b[^>]*\\/?>`));
    if (!m) return true;
    const val = parseAttr(m[0], "w:val");
    return val === "none" || val === "nil";
  });
}
function extractTableCellMarginLrCm(tblPrXml) {
  const marMatch = tblPrXml.match(/<w:tblCellMar\b[\s\S]*?<\/w:tblCellMar>/);
  if (!marMatch) return DEFAULT_CELL_MARGIN_LR_CM;
  const left = marMatch[0].match(/<w:(?:left|start)\b[^>]*\/?>/);
  const right = marMatch[0].match(/<w:(?:right|end)\b[^>]*\/?>/);
  const leftW = left ? parseIntAttr(left[0], "w:w") ?? 100 : 100;
  const rightW = right ? parseIntAttr(right[0], "w:w") ?? 100 : 100;
  return (leftW + rightW) / TWIPS_PER_CM;
}
var FULL_COMMIT_RE = /^\(?[0-9a-f]{40}[.,;:)]*$/i;
function findLongUnbreakableTokens(cellText, cellWidthCm, cellMarginLrCm, isMono) {
  const usableCm = Math.max(0.1, cellWidthCm - cellMarginLrCm);
  const charCm = isMono ? MONO_CHAR_WIDTH_CM : CHAR_WIDTH_CM;
  const tokens = cellText.split(/[\s\u200B]+|(?<=-)/).filter(Boolean);
  const overflowing = [];
  for (const token of tokens) {
    if (token.length < MIN_UNBREAKABLE_TOKEN_LEN) continue;
    if (FULL_COMMIT_RE.test(token)) continue;
    const estWidthCm = token.length * charCm;
    if (estWidthCm > usableCm + CELL_OVERFLOW_TOLERANCE_CM) {
      overflowing.push(token);
    }
  }
  return overflowing;
}
function parseTableElement(tblXml, dataTableIndex, metrics, section, caption) {
  const inner = extractInnerXml(tblXml);
  const parts = extractDirectChildren(inner, /* @__PURE__ */ new Set(["w:tblPr", "w:tblGrid", "w:tr"]));
  const tblPrXml = parts.find((p) => p.name === "w:tblPr")?.raw ?? "";
  const tblGridXml = parts.find((p) => p.name === "w:tblGrid")?.raw ?? "";
  const trSlices = parts.filter((p) => p.name === "w:tr");
  const gridColsCm = [];
  for (const m of tblGridXml.matchAll(/<w:gridCol\b[^>]*\/?>/g)) {
    const w = parseIntAttr(m[0], "w:w");
    if (w !== void 0 && w > 0) {
      gridColsCm.push(w / TWIPS_PER_CM);
    }
  }
  const gridSumCm = gridColsCm.reduce((sum, v) => sum + v, 0);
  let tblWCm = 0;
  const tblWMatch = tblPrXml.match(/<w:tblW\b[^>]*\/?>/);
  if (tblWMatch) {
    const type = parseAttr(tblWMatch[0], "w:type")?.toLowerCase();
    const w = parseIntAttr(tblWMatch[0], "w:w");
    if ((!type || type === "dxa") && w !== void 0 && w > 0) {
      tblWCm = w / TWIPS_PER_CM;
    }
  }
  const widthCm = Math.max(gridSumCm, tblWCm);
  const hasImages = /<wp:(?:inline|anchor)\b/.test(tblXml);
  const borderless = hasAllNoneBorders(tblPrXml);
  const isLayoutOnly = borderless && (hasImages || trSlices.length <= 1);
  const defaultCellMarginLrCm = extractTableCellMarginLrCm(tblPrXml);
  const headerCells = [];
  const overflowTokens = [];
  trSlices.forEach((tr, rowIdx) => {
    const trInner = extractInnerXml(tr.raw);
    const tcSlices = extractDirectChildren(trInner, /* @__PURE__ */ new Set(["w:tc"]));
    let colCursor = 0;
    tcSlices.forEach((tc) => {
      const tcInner = extractInnerXml(tc.raw);
      const tcPrMatch = tcInner.match(/<w:tcPr\b[\s\S]*?<\/w:tcPr>/);
      const tcPrXml = tcPrMatch ? tcPrMatch[0] : "";
      const spanMatch = tcPrXml.match(/<w:gridSpan\b[^>]*\/?>/);
      const span = Math.max(1, spanMatch ? parseIntAttr(spanMatch[0], "w:val") ?? 1 : 1);
      let tcWCm = 0;
      const tcWMatch = tcPrXml.match(/<w:tcW\b[^>]*\/?>/);
      if (tcWMatch) {
        const type = parseAttr(tcWMatch[0], "w:type")?.toLowerCase();
        const w = parseIntAttr(tcWMatch[0], "w:w");
        if ((!type || type === "dxa") && w !== void 0 && w > 0) {
          tcWCm = w / TWIPS_PER_CM;
        }
      }
      const gridCellWidthCm = gridColsCm.length > colCursor ? gridColsCm.slice(colCursor, colCursor + span).reduce((a, b) => a + b, 0) : 0;
      const cellWidthCm = tcWCm > 0 && gridCellWidthCm > 0 ? Math.min(tcWCm, gridCellWidthCm) : tcWCm || gridCellWidthCm;
      const cellMarMatch = tcPrXml.match(/<w:tcMar\b[\s\S]*?<\/w:tcMar>/);
      let marginLrCm = defaultCellMarginLrCm;
      if (cellMarMatch) {
        const left = cellMarMatch[0].match(/<w:(?:left|start)\b[^>]*\/?>/);
        const right = cellMarMatch[0].match(/<w:(?:right|end)\b[^>]*\/?>/);
        const leftW = left ? parseIntAttr(left[0], "w:w") ?? 100 : 100;
        const rightW = right ? parseIntAttr(right[0], "w:w") ?? 100 : 100;
        marginLrCm = (leftW + rightW) / TWIPS_PER_CM;
      }
      const { text, isMono } = extractCellText(tc.raw);
      if (rowIdx === 0) {
        headerCells.push(text.replace(/\u200B/g, "").replace(/\s+/g, " ").trim());
      }
      if (!isLayoutOnly && !hasImages && cellWidthCm > 0) {
        const badTokens = findLongUnbreakableTokens(text, cellWidthCm, marginLrCm, isMono);
        for (const token of badTokens) {
          overflowTokens.push({ token, colIndex: colCursor, colWidthCm: cellWidthCm });
        }
      }
      colCursor += span;
    });
  });
  return {
    index: dataTableIndex,
    headerCells,
    rowCount: trSlices.length,
    ...section ? { section } : {},
    widthCm,
    textWidthCm: metrics.textWidthCm,
    overflowTokens,
    ...caption ? { caption } : {},
    isLayoutOnly
  };
}
var FIGURE_CAPTION_RE = /^\s*(?:Figura|Figure)\s+\d+\s*[.:]/i;
function displayTableCaption(caption) {
  const m = /^(Tabla|Table)\s*[.:]\s*(.+)$/i.exec(caption.trim());
  return m ? `${m[1]} \xAB${m[2]}\xBB` : caption;
}
function isTableCaption(text) {
  const trimmed = text.trim();
  return /^(?:Tabla|Table)\s+\d*\s*[.:]/i.test(trimmed);
}
async function parseDocxLayout(docxPath) {
  const buf = fs16.readFileSync(docxPath);
  const zip = await JSZip.loadAsync(buf);
  const docFile = zip.file("word/document.xml");
  if (!docFile) {
    throw new Error(`Invalid .docx: missing word/document.xml (${docxPath})`);
  }
  const xml = await docFile.async("string");
  const bodyMatch = xml.match(/<w:body\b[^>]*>([\s\S]*)<\/w:body>/);
  const bodyXml = bodyMatch ? bodyMatch[1] : xml;
  const topChildren = extractDirectChildren(bodyXml, /* @__PURE__ */ new Set(["w:p", "w:tbl", "w:sectPr"]));
  const sectionBounds = [];
  let sectionStart = 0;
  topChildren.forEach((child, idx) => {
    if (child.name === "w:p") {
      const pPrMatch = child.raw.match(/<w:pPr\b[\s\S]*?<\/w:pPr>/);
      const sectMatch = pPrMatch?.[0].match(/<w:sectPr\b[\s\S]*?<\/w:sectPr>/);
      if (sectMatch) {
        sectionBounds.push({ startIdx: sectionStart, endIdx: idx, metrics: parseSectPrMetrics(sectMatch[0]) });
        sectionStart = idx + 1;
      }
    } else if (child.name === "w:sectPr") {
      sectionBounds.push({ startIdx: sectionStart, endIdx: idx, metrics: parseSectPrMetrics(child.raw) });
      sectionStart = idx + 1;
    }
  });
  if (sectionBounds.length === 0) {
    sectionBounds.push({ startIdx: 0, endIdx: topChildren.length, metrics: defaultSectionMetrics() });
  }
  const getSectionInfo = (childIdx) => {
    for (let i = 0; i < sectionBounds.length; i++) {
      if (childIdx >= sectionBounds[i].startIdx && childIdx <= sectionBounds[i].endIdx) {
        return { index: i, metrics: sectionBounds[i].metrics };
      }
    }
    const last = sectionBounds[sectionBounds.length - 1];
    return { index: sectionBounds.length - 1, metrics: last.metrics };
  };
  const tables = [];
  const images = [];
  const headings = [];
  let currentSection;
  let lastCaption;
  let dataTableCounter = 0;
  topChildren.forEach((child, idx) => {
    const sec = getSectionInfo(idx);
    if (child.name === "w:p") {
      const heading = extractHeadingInfo(child.raw);
      if (heading) {
        headings.push(heading);
        currentSection = shortSectionLabel(heading.text);
        lastCaption = void 0;
      } else {
        const text = extractParagraphText(child.raw).replace(/\u200B/g, "").trim();
        if (isTableCaption(text)) {
          lastCaption = text;
        } else if (text.length > 0) {
          lastCaption = void 0;
        }
      }
      if (/<wp:(?:inline|anchor)\b/.test(child.raw)) {
        images.push(...extractImagesFromXml(child.raw, sec.index, sec.metrics, currentSection));
      }
    } else if (child.name === "w:tbl") {
      const caption = lastCaption;
      lastCaption = void 0;
      if (/<wp:(?:inline|anchor)\b/.test(child.raw)) {
        images.push(...extractImagesFromXml(child.raw, sec.index, sec.metrics, currentSection));
      }
      const tbl = parseTableElement(child.raw, dataTableCounter + 1, sec.metrics, currentSection, caption);
      if (!tbl.isLayoutOnly) {
        dataTableCounter++;
      }
      tables.push(tbl);
    }
  });
  return {
    sections: sectionBounds.map((s) => s.metrics),
    tables,
    images,
    headings
  };
}
async function defaultIsPdftotextAvailable() {
  try {
    await runTracked("pdftotext", ["-v"], { timeoutMs: 5e3 });
    return true;
  } catch (err) {
    const code = err?.code;
    return code !== "ENOENT";
  }
}
var defaultExtractPdfText = async (pdfPath) => {
  try {
    const { stdout } = await runTracked("pdftotext", ["-layout", "-enc", "UTF-8", pdfPath, "-"], {
      timeoutMs: 3e4,
      maxStdoutBytes: 50 * 1024 * 1024
    });
    return stdout;
  } catch {
    return null;
  }
};
async function defaultListPdfImagePages(pdfPath) {
  try {
    const { stdout } = await runTracked("pdfimages", ["-list", pdfPath], { timeoutMs: 3e4 });
    const pages = /* @__PURE__ */ new Set();
    for (const line of stdout.split(/\r?\n/)) {
      const m = /^\s*(\d+)\s+\d+\s+(?:image|smask|mask|stencil)\b/.exec(line);
      if (m) pages.add(Number(m[1]));
    }
    return pages;
  } catch {
    return null;
  }
}
function normalizeText2(s) {
  return s.replace(/[\u200B\u00A0]/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
}
function normalizeForRepeatCheck(s) {
  return normalizeText2(s).replace(/\d+/g, "#");
}
function isStandaloneFooterLine(line) {
  const trimmed = line.trim();
  if (!trimmed) return false;
  if (/^\d+$/.test(trimmed)) return true;
  if (/^(?:p[áa]gina|page)\s+\d+(?:\s+(?:de|of|\/)\s+\d+)?$/i.test(trimmed)) return true;
  if (/\s(?:p[áa]gina|page)\s+\d+\s+(?:de|of)\s+\d+$/i.test(trimmed) && trimmed.length < 160) return true;
  if (/^\d+\s*(?:\/|de|of)\s*\d+$/i.test(trimmed)) return true;
  return false;
}
function splitPdfPages(rawText) {
  const chunks = rawText.split("\f");
  while (chunks.length > 0 && chunks[chunks.length - 1].trim() === "") {
    chunks.pop();
  }
  return chunks.map((chunk) => chunk.split(/\r?\n/));
}
function classifyPdfPages(rawText) {
  const rawPages = splitPdfPages(rawText);
  if (rawPages.length === 0) return [];
  const firstLineCounts = /* @__PURE__ */ new Map();
  const lastLineCounts = /* @__PURE__ */ new Map();
  for (const lines of rawPages) {
    const nonEmpty = lines.map((l) => l.trim()).filter(Boolean);
    if (nonEmpty.length === 0) continue;
    const firstKey = normalizeForRepeatCheck(nonEmpty[0]);
    const lastKey = normalizeForRepeatCheck(nonEmpty[nonEmpty.length - 1]);
    firstLineCounts.set(firstKey, (firstLineCounts.get(firstKey) ?? 0) + 1);
    lastLineCounts.set(lastKey, (lastLineCounts.get(lastKey) ?? 0) + 1);
  }
  const repeatThreshold = Math.max(3, Math.ceil(rawPages.length * 0.4));
  const runningHeaders = new Set(
    [...firstLineCounts.entries()].filter(([, n]) => n >= repeatThreshold).map(([k]) => k)
  );
  const runningFooters = new Set(
    [...lastLineCounts.entries()].filter(([, n]) => n >= repeatThreshold).map(([k]) => k)
  );
  return rawPages.map((rawLines, idx) => {
    const nonEmpty = rawLines.map((l) => l.trim()).filter(Boolean);
    const bodyLines = [...nonEmpty];
    while (bodyLines.length > 0 && runningHeaders.has(normalizeForRepeatCheck(bodyLines[0]))) {
      bodyLines.shift();
    }
    while (bodyLines.length > 0 && (runningFooters.has(normalizeForRepeatCheck(bodyLines[bodyLines.length - 1])) || isStandaloneFooterLine(bodyLines[bodyLines.length - 1]))) {
      bodyLines.pop();
    }
    const joinedNorm = bodyLines.map(normalizeText2).join("\n");
    const dottedEntries = bodyLines.filter((l) => /\.{3,}\s*\d+\s*$/.test(l)).length;
    const hasTocHeading = idx <= 4 && bodyLines.some(
      (l) => /^(?:contenido|contents|[íi]ndice de figuras|list of figures|[íi]ndice de tablas|list of tables)$/i.test(
        l.trim()
      )
    );
    const isTocLike = dottedEntries >= 2 || hasTocHeading || idx <= 4 && /\b(?:contenido|contents)\b/.test(joinedNorm) && bodyLines.some((l) => /\s{3,}\d+\s*$/.test(l));
    return {
      number: idx + 1,
      rawLines,
      bodyLines,
      isTocLike
    };
  });
}
function findPdfPageForNeedle(pages, needle) {
  if (!needle) return void 0;
  const norm = normalizeText2(needle);
  if (norm.length < 4) return void 0;
  for (const page of pages) {
    if (page.isTocLike) continue;
    for (const line of page.bodyLines) {
      if (normalizeText2(line).includes(norm)) {
        return page.number;
      }
    }
  }
  return void 0;
}
function headerMatchesLine(headerCells, line) {
  const tokens = headerCells.map(normalizeText2).filter((t) => t.length >= 2);
  if (tokens.length === 0) return false;
  const normLine = normalizeText2(line);
  if (!normLine) return false;
  if (tokens.length === 1) {
    return normLine === tokens[0];
  }
  const probe = tokens.slice(0, Math.min(3, tokens.length));
  return probe.every((t) => normLine.includes(t));
}
function findTablePageRange(pages, table) {
  if (table.isLayoutOnly || table.headerCells.length === 0) return null;
  const captionPage = table.caption ? findPdfPageForNeedle(pages, table.caption) : void 0;
  const startSearchIdx = captionPage ? Math.max(0, captionPage - 1) : 0;
  let firstMatchIdx = -1;
  for (let i = startSearchIdx; i < pages.length; i++) {
    const p = pages[i];
    if (p.isTocLike) continue;
    if (p.bodyLines.some((l) => headerMatchesLine(table.headerCells, l))) {
      firstMatchIdx = i;
      break;
    }
  }
  if (firstMatchIdx === -1) return null;
  let lastMatchIdx = firstMatchIdx;
  for (let i = firstMatchIdx + 1; i < pages.length; i++) {
    const p = pages[i];
    if (p.isTocLike) break;
    if (p.bodyLines.some((l) => headerMatchesLine(table.headerCells, l))) {
      lastMatchIdx = i;
    } else {
      break;
    }
  }
  return { start: pages[firstMatchIdx].number, end: pages[lastMatchIdx].number };
}
function round1(n) {
  return Math.round(n * 10) / 10;
}
function truncateToken(token, maxLen = 40) {
  return token.length <= maxLen ? token : `${token.slice(0, maxLen - 1)}\u2026`;
}
function analyzePdfText(rawPdfText, headings, docxTables, docName, pdfRelPath, locale, imagePages) {
  const s = getStrings(locale).layout;
  const pages = classifyPdfPages(rawPdfText);
  const issues = [];
  if (pages.length === 0) return { issues, pages };
  const allHeadingsNorm = new Set(headings.map((h) => normalizeText2(h.text)).filter(Boolean));
  const chapterHeadingsNorm = new Set(
    headings.filter((h) => h.level === 1).map((h) => normalizeText2(h.text)).filter(Boolean)
  );
  for (const page of pages) {
    if (page.number === 1 || page.isTocLike) continue;
    if (page.bodyLines.length === 0) continue;
    const lastLine = page.bodyLines[page.bodyLines.length - 1];
    const lastNorm = normalizeText2(lastLine);
    let matchedHeading;
    if (allHeadingsNorm.has(lastNorm)) {
      matchedHeading = lastLine.trim();
    } else if (page.bodyLines.length >= 2) {
      const pair = `${page.bodyLines[page.bodyLines.length - 2]} ${lastLine}`;
      if (allHeadingsNorm.has(normalizeText2(pair))) {
        matchedHeading = pair.replace(/\s+/g, " ").trim();
      }
    }
    if (matchedHeading) {
      issues.push({
        rule: "layout-orphan-heading",
        severity: "warning",
        document: docName,
        file: pdfRelPath,
        page: page.number,
        section: shortSectionLabel(matchedHeading),
        message: s.orphanHeading,
        detail: truncateToken(matchedHeading, 60)
      });
    }
  }
  const counts = pages.filter((p) => p.number > 1 && !p.isTocLike).map((p) => p.bodyLines.length);
  if (counts.length > 0) {
    const sortedCounts = [...counts].sort((a, b) => a - b);
    const p90Idx = Math.min(sortedCounts.length - 1, Math.floor(sortedCounts.length * 0.9));
    const referenceLines = Math.max(10, sortedCounts[p90Idx]);
    for (let i = 0; i < pages.length; i++) {
      const page = pages[i];
      if (page.number === 1 || page.isTocLike) continue;
      if (!pages.slice(i + 1).some((p) => p.bodyLines.length > 0)) continue;
      const lineCount = page.bodyLines.length;
      const ratio = lineCount / referenceLines;
      if (ratio >= SPARSE_PAGE_RATIO) continue;
      if (imagePages?.has(page.number)) continue;
      if (page.bodyLines.some((line) => FIGURE_CAPTION_RE.test(line))) continue;
      const nextPage = pages[i + 1];
      const nextFirstNorm = nextPage?.bodyLines[0] ? normalizeText2(nextPage.bodyLines[0]) : "";
      const beforeChapter = lineCount > 0 && nextPage !== void 0 && chapterHeadingsNorm.has(nextFirstNorm);
      if (beforeChapter) continue;
      const pct = Math.round(ratio * 100);
      issues.push({
        rule: "layout-sparse-page",
        severity: "warning",
        document: docName,
        file: pdfRelPath,
        page: page.number,
        message: s.sparsePage,
        detail: s.sparsePageDetail(lineCount, referenceLines, pct)
      });
    }
  }
  for (const table of docxTables) {
    if (table.isLayoutOnly || table.rowCount < 4) continue;
    const range = findTablePageRange(pages, table);
    if (!range) continue;
    const span = range.end - range.start + 1;
    if (span >= LONG_TABLE_MIN_PAGES) {
      issues.push({
        rule: "layout-long-table",
        severity: "info",
        document: docName,
        file: pdfRelPath,
        page: range.start,
        ...table.section ? { section: table.section } : {},
        message: s.longTable,
        detail: s.longTableDetail(
          table.caption ? displayTableCaption(table.caption) : `${s.tableWord} ${table.index}`,
          range.start,
          range.end,
          span
        )
      });
    }
  }
  return { issues, pages };
}
async function analyzeDocumentLayout(options) {
  const { document: docName, docxPath, docxRelPath, pdfPath, pdfRelPath, locale } = options;
  const s = getStrings(locale).layout;
  const issues = [];
  const skipped = [];
  if (!fs16.existsSync(docxPath)) {
    skipped.push(s.skippedNoDocx);
    return { document: docName, docx: null, pdf: null, issues, skipped };
  }
  const parsedDocx = await parseDocxLayout(docxPath);
  const hasMultiSectionCover = parsedDocx.sections.length >= 2;
  const headingMap = /* @__PURE__ */ new Map();
  for (const h of parsedDocx.headings) {
    headingMap.set(normalizeText2(h.text), h);
  }
  if (options.headings) {
    for (const h of options.headings) {
      const key = normalizeText2(h.text);
      if (!headingMap.has(key)) {
        headingMap.set(key, { level: h.level - 1, text: h.text });
      }
    }
  }
  const headings = [...headingMap.values()];
  let pdfPages = [];
  let effectivePdfRel = null;
  if (!pdfPath || !fs16.existsSync(pdfPath)) {
    skipped.push(s.skippedNoPdf);
  } else {
    effectivePdfRel = pdfRelPath ?? pdfPath;
    const isAvailable = options.isPdftotextAvailable ?? defaultIsPdftotextAvailable;
    const available = await isAvailable();
    if (!available) {
      skipped.push(s.skippedNoPdftotext);
    } else {
      const extract = options.extractPdfText ?? defaultExtractPdfText;
      const pdfText = await extract(pdfPath);
      if (pdfText === null || pdfText.trim().length === 0) {
        skipped.push(s.skippedPdfExtractFailed);
      } else {
        const listImages = options.listPdfImagePages ?? defaultListPdfImagePages;
        const imagePages = await listImages(pdfPath);
        const pdfRes = analyzePdfText(pdfText, headings, parsedDocx.tables, docName, effectivePdfRel, locale, imagePages);
        pdfPages = pdfRes.pages;
        issues.push(...pdfRes.issues);
      }
    }
  }
  for (const tbl of parsedDocx.tables) {
    const matchedPage = pdfPages.length > 0 ? findPdfPageForNeedle(pdfPages, tbl.caption) ?? findPdfPageForNeedle(pdfPages, tbl.headerCells.slice(0, 2).join(" ")) : void 0;
    const tableLabel = tbl.caption ? displayTableCaption(tbl.caption) : `${s.tableWord} ${tbl.index}`;
    if (tbl.widthCm > tbl.textWidthCm + WIDTH_TOLERANCE_CM) {
      issues.push({
        rule: "layout-table-wide",
        severity: "warning",
        document: docName,
        file: docxRelPath,
        ...matchedPage !== void 0 ? { page: matchedPage } : {},
        ...tbl.section ? { section: tbl.section } : {},
        message: s.wideTable,
        detail: s.wideTableDetail(tableLabel, round1(tbl.widthCm), round1(tbl.textWidthCm))
      });
    }
    if (tbl.overflowTokens.length > 0) {
      const worst = tbl.overflowTokens.reduce((a, b) => b.token.length > a.token.length ? b : a);
      issues.push({
        rule: "layout-cell-overflow",
        severity: "warning",
        document: docName,
        file: docxRelPath,
        ...matchedPage !== void 0 ? { page: matchedPage } : {},
        ...tbl.section ? { section: tbl.section } : {},
        message: s.cellOverflow,
        detail: s.cellOverflowDetail(
          tableLabel,
          truncateToken(worst.token),
          round1(worst.colWidthCm),
          tbl.overflowTokens.length
        )
      });
    }
  }
  for (const img of parsedDocx.images) {
    if (hasMultiSectionCover && img.sectionIndex === 0) continue;
    const matchedPage = pdfPages.length > 0 ? findPdfPageForNeedle(pdfPages, img.descr) : void 0;
    const imgLabel = img.name || img.descr || s.imageWord;
    if (img.widthCm > img.textWidthCm + WIDTH_TOLERANCE_CM || img.heightCm > img.textHeightCm + WIDTH_TOLERANCE_CM) {
      issues.push({
        rule: "layout-image-overflow",
        severity: "warning",
        document: docName,
        file: docxRelPath,
        ...matchedPage !== void 0 ? { page: matchedPage } : {},
        ...img.section ? { section: img.section } : {},
        message: s.imageOverflow,
        detail: s.imageOverflowDetail(
          imgLabel,
          round1(img.widthCm),
          round1(img.heightCm),
          round1(img.textWidthCm),
          round1(img.textHeightCm)
        )
      });
    } else if (img.widthCm < MIN_IMAGE_WIDTH_CM) {
      issues.push({
        rule: "layout-image-small",
        severity: "warning",
        document: docName,
        file: docxRelPath,
        ...matchedPage !== void 0 ? { page: matchedPage } : {},
        ...img.section ? { section: img.section } : {},
        message: s.imageSmall,
        detail: s.imageSmallDetail(imgLabel, round1(img.widthCm))
      });
    }
  }
  issues.sort((a, b) => {
    const pa = a.page ?? Number.MAX_SAFE_INTEGER;
    const pb = b.page ?? Number.MAX_SAFE_INTEGER;
    if (pa !== pb) return pa - pb;
    if (a.severity === b.severity) return 0;
    return a.severity === "warning" ? -1 : 1;
  });
  return {
    document: docName,
    docx: docxRelPath,
    pdf: effectivePdfRel,
    issues,
    skipped
  };
}

// src/guide.ts
import fs17 from "fs";
import path14 from "path";
import { fileURLToPath as fileURLToPath2 } from "url";
function resolveGuideDir() {
  const here = path14.dirname(fileURLToPath2(import.meta.url));
  return path14.resolve(here, "..", "guide");
}
function parseTopic(id, raw) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(raw);
  let description = "";
  let body = raw;
  if (match) {
    const line = /^description:\s*(.+)$/m.exec(match[1]);
    description = line ? line[1].trim().replace(/^["']|["']$/g, "") : "";
    body = raw.slice(match[0].length);
  }
  return { id, description, body: body.replace(/^\s+/, "") };
}
function listGuideTopics(dir = resolveGuideDir()) {
  if (!fs17.existsSync(dir)) return [];
  return fs17.readdirSync(dir).filter((f) => f.endsWith(".md")).sort().map((f) => parseTopic(f.slice(0, -3), fs17.readFileSync(path14.join(dir, f), "utf8")));
}
function findGuideTopic(id, dir = resolveGuideDir()) {
  if (!/^[a-z0-9-]+$/.test(id)) return void 0;
  return listGuideTopics(dir).find((t) => t.id === id);
}
function formatGuideList(topics) {
  const width = Math.max(0, ...topics.map((t) => t.id.length));
  return [
    "Topics (run `handover guide <topic>` to print one):",
    ...topics.map((t) => `  ${t.id.padEnd(width)}  ${t.description}`)
  ];
}

// src/skills-install.ts
import fs18 from "fs";
import os2 from "os";
import path15 from "path";
import { fileURLToPath as fileURLToPath3 } from "url";
var SKILL_TARGETS = {
  agents: { parent: ".agents", subdir: "skills" },
  claude: { parent: ".claude", subdir: "skills" },
  codex: { parent: ".codex", subdir: "skills" },
  antigravity: { parent: ".gemini", subdir: "skills" }
};
var SKILL_MARKER = ".handover-docs.json";
var UnknownSkillTargetError = class extends Error {
  constructor(target, names) {
    super(`Unknown skills target "${target}" (${names.join(", ")})`);
    this.target = target;
    this.names = names;
  }
  target;
  names;
};
var MissingSkillsError = class extends Error {
  constructor(dir) {
    super(`Skills folder not found: ${dir}`);
    this.dir = dir;
  }
  dir;
};
function bundledSkillsDir() {
  const here = path15.dirname(fileURLToPath3(import.meta.url));
  return path15.resolve(here, "..", "skills");
}
function resolveTargets(options) {
  const cwd = path15.resolve(options.cwd ?? process.cwd());
  const home = path15.resolve(options.home ?? os2.homedir());
  const rootOf = (key) => path15.join(home, SKILL_TARGETS[key].parent, SKILL_TARGETS[key].subdir);
  const keys = Object.keys(SKILL_TARGETS);
  if (options.local) {
    return [path15.join(cwd, ".agents", "skills")];
  }
  const target = options.target?.trim();
  if (target) {
    if (target === "all") return keys.map(rootOf);
    if (keys.includes(target)) return [rootOf(target)];
    if (target === "~" || /^~[\\/]/.test(target)) return [path15.join(home, target.slice(1))];
    if (target !== "." && target !== ".." && !/[\\/]/.test(target)) throw new UnknownSkillTargetError(target, [...keys, "all"]);
    return [path15.resolve(cwd, target)];
  }
  const out = [rootOf("agents")];
  for (const key of ["claude", "codex", "antigravity"]) {
    if (fs18.existsSync(path15.join(home, SKILL_TARGETS[key].parent))) out.push(rootOf(key));
  }
  return out;
}
var lstat = (file) => fs18.lstatSync(file, { throwIfNoEntry: false });
function isKitSkill(dir) {
  if (fs18.existsSync(path15.join(dir, SKILL_MARKER))) return true;
  const skill = path15.join(dir, "SKILL.md");
  return fs18.existsSync(skill) && fs18.statSync(skill).isFile() && fs18.readFileSync(skill, "utf8").includes("handover");
}
function freeBackupPath(dir) {
  const base = path15.join(`${path15.dirname(dir)}.anterior`, path15.basename(dir));
  let candidate = base;
  for (let n = 2; lstat(candidate); n++) candidate = `${base}-${n}`;
  return candidate;
}
function realRoot(destRoot) {
  try {
    if (!lstat(destRoot)) fs18.mkdirSync(destRoot, { recursive: true });
    return fs18.statSync(destRoot).isDirectory() ? fs18.realpathSync(destRoot) : null;
  } catch {
    return null;
  }
}
function installBundledSkills(options = {}) {
  const sourceDir = path15.resolve(options.sourceDir ?? bundledSkillsDir());
  if (!fs18.existsSync(sourceDir)) throw new MissingSkillsError(sourceDir);
  const skillNames = fs18.readdirSync(sourceDir, { withFileTypes: true }).filter((entry) => entry.isDirectory() && fs18.existsSync(path15.join(sourceDir, entry.name, "SKILL.md"))).map((entry) => entry.name).sort();
  const installed = /* @__PURE__ */ new Set();
  const targets = [];
  const skipped = [];
  const backups = [];
  const seen = /* @__PURE__ */ new Set();
  const marker = `${JSON.stringify({ version: options.version ?? "" })}
`;
  for (const destRoot of resolveTargets(options)) {
    const real = realRoot(destRoot);
    if (real === null) {
      skipped.push({ path: destRoot, reason: "not-folder" });
      continue;
    }
    if (seen.has(real)) continue;
    seen.add(real);
    let wrote = false;
    for (const name of skillNames) {
      const dest = path15.join(destRoot, name);
      const stat = lstat(dest);
      if (stat?.isSymbolicLink()) {
        skipped.push({ path: dest, reason: "link" });
        continue;
      }
      if (stat && !(stat.isDirectory() && isKitSkill(dest))) {
        if (!stat.isDirectory() || !options.force) {
          skipped.push({ path: dest, reason: stat.isDirectory() ? "foreign" : "not-folder" });
          continue;
        }
        const backup = freeBackupPath(path15.join(real, name));
        fs18.mkdirSync(path15.dirname(backup), { recursive: true });
        fs18.renameSync(dest, backup);
        backups.push({ from: dest, to: backup });
      }
      fs18.cpSync(path15.join(sourceDir, name), dest, { recursive: true, force: true });
      fs18.rmSync(path15.join(dest, SKILL_MARKER), { force: true });
      fs18.writeFileSync(path15.join(dest, SKILL_MARKER), marker, "utf8");
      installed.add(name);
      wrote = true;
    }
    if (wrote) targets.push(destRoot);
  }
  return { installed: [...installed].sort(), targets, skipped, backups };
}

// src/sync.ts
import { execFileSync as execFileSync2, spawnSync } from "child_process";
import fs20 from "fs";
import path17 from "path";

// src/sbom-hints.ts
import fs19 from "fs";
import path16 from "path";
import { fileURLToPath as fileURLToPath4 } from "url";
var SKIP_DIRS = /* @__PURE__ */ new Set(["node_modules", "build", "dist", "target", "vendor", "venv", "env", "bin", "obj"]);
function exists(p) {
  try {
    return fs19.existsSync(p);
  } catch {
    return false;
  }
}
function kitRoot() {
  let dir = path16.dirname(fileURLToPath4(import.meta.url));
  for (let i = 0; i < 4; i += 1) {
    if (exists(path16.join(dir, "package.json")) && exists(path16.join(dir, "scripts"))) return dir;
    dir = path16.dirname(dir);
  }
  return path16.resolve(path16.dirname(fileURLToPath4(import.meta.url)), "..");
}
function resolveSbomCommand(command, cwd, platform = process.platform, kit = kitRoot()) {
  const kitPath = kit.replace(/\\/g, "/");
  const out = command.map((a) => a.split("{kit}").join(kitPath));
  if (out.length > 1 && /^(\.[\\/])?gradlew(\.bat)?$/i.test(out[0])) {
    out[0] = platform === "win32" ? path16.join(cwd, "gradlew.bat") : "./gradlew";
  }
  return out;
}
function listCandidateFiles(repoDir) {
  const out = [];
  let top = [];
  try {
    top = fs19.readdirSync(repoDir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of top) {
    if (e.isFile()) out.push(e.name);
    else if (e.isDirectory() && !e.name.startsWith(".") && !SKIP_DIRS.has(e.name.toLowerCase())) {
      try {
        for (const f of fs19.readdirSync(path16.join(repoDir, e.name), { withFileTypes: true })) {
          if (f.isFile()) out.push(`${e.name}/${f.name}`);
        }
      } catch {
      }
    }
  }
  return out.sort();
}
function detectSbomRecommendations(repoDir) {
  const files = listCandidateFiles(repoDir);
  const find = (re) => files.filter((f) => re.test(f)).slice(0, 5);
  const recs = [];
  const gradle = find(/(^|\/)(build|settings)\.gradle(\.kts)?$/);
  if (gradle.length > 0) {
    const hasWrapper = exists(path16.join(repoDir, "gradlew")) || exists(path16.join(repoDir, "gradlew.bat"));
    const initScript = `${kitRoot().replace(/\\/g, "/")}/scripts/cyclonedx-init.gradle`;
    const wrapper = hasWrapper ? process.platform === "win32" ? ".\\gradlew.bat" : "./gradlew" : "gradle";
    recs.push({
      ecosystem: "Gradle (Kotlin/Java/Android)",
      detected: gradle,
      // --no-daemon: a one-off SBOM run must not leave a Gradle daemon (a JVM of several hundred MB) running for hours.
      commands: [`${wrapper} --no-daemon --init-script "${initScript}" cyclonedxBom`],
      sbomCommand: [hasWrapper ? "gradlew" : "gradle", "--no-daemon", "--init-script", "{kit}/scripts/cyclonedx-init.gradle", "cyclonedxBom"],
      output: "build/reports/cyclonedx/bom.json"
    });
  }
  const pom = find(/(^|\/)pom\.xml$/);
  if (pom.length > 0) {
    recs.push({
      ecosystem: "Maven",
      detected: pom,
      commands: ["mvn org.cyclonedx:cyclonedx-maven-plugin:makeAggregateBom"],
      output: "target/bom.json"
    });
  }
  const py = find(/(^|\/)(pyproject\.toml|requirements[^/]*\.txt|poetry\.lock|uv\.lock|Pipfile\.lock)$/);
  if (py.length > 0) {
    const poetry = py.some((f) => /poetry\.lock$/.test(f));
    recs.push({
      ecosystem: "Python",
      detected: py,
      commands: [
        "python -m pip install cyclonedx-bom",
        poetry ? "cyclonedx-py poetry -o sbom.json" : py.some((f) => /requirements[^/]*\.txt$/.test(f)) ? "cyclonedx-py requirements requirements.txt -o sbom.json" : "cyclonedx-py environment -o sbom.json   # desde el entorno virtual del proyecto activado"
      ],
      output: "sbom.json"
    });
  }
  const gomod = find(/(^|\/)go\.mod$/);
  if (gomod.length > 0) {
    recs.push({
      ecosystem: "Go",
      detected: gomod,
      commands: [
        "go install github.com/CycloneDX/cyclonedx-gomod/cmd/cyclonedx-gomod@latest",
        "cyclonedx-gomod mod -json -licenses -output sbom.json"
      ],
      output: "sbom.json"
    });
  }
  const dotnet = find(/\.(csproj|fsproj|vbproj|sln)$/);
  if (dotnet.length > 0) {
    recs.push({
      ecosystem: ".NET",
      detected: dotnet,
      commands: [
        "dotnet tool install --global CycloneDX",
        `dotnet-CycloneDX ${dotnet.find((f) => f.endsWith(".sln")) ?? dotnet[0]} -o . -F Json -fn sbom.json`
      ],
      output: "sbom.json"
    });
  }
  const cargo = find(/(^|\/)Cargo\.toml$/);
  if (cargo.length > 0) {
    recs.push({
      ecosystem: "Rust",
      detected: cargo,
      commands: ["cargo install cargo-cyclonedx", "cargo cyclonedx --format json"],
      output: "junto a cada Cargo.toml (consulte la documentaci\xF3n de cargo-cyclonedx para el nombre exacto)"
    });
  }
  return recs;
}
var GENERIC = ["cdxgen -o sbom.json", "syft ./ -o cyclonedx-json=./sbom.json"];
function formatSbomRecommendations(recs, locale = "es") {
  if (recs.length === 0) return [];
  const es = locale !== "en";
  const lines = [];
  lines.push(
    es ? "Dependencias de otros ecosistemas: handover las lee de un SBOM (CycloneDX o SPDX en JSON)." : "Dependencies from other ecosystems: handover reads them from an SBOM (CycloneDX or SPDX JSON)."
  );
  for (const r of recs) {
    lines.push(`- ${r.ecosystem} (${r.detected.join(", ")})`);
    for (const c of r.commands) lines.push(`    ${c}`);
    if (r.sbomCommand) {
      lines.push(`    sbomCommand (handover.yaml, portable): ${JSON.stringify(r.sbomCommand)}`);
    }
    lines.push(`    ${es ? "salida" : "output"}: ${r.output}`);
  }
  lines.push(
    es ? `Alternativa gen\xE9rica: ${GENERIC.join("   o   ")}` : `Generic alternative: ${GENERIC.join("   or   ")}`
  );
  lines.push(
    es ? 'Luego en handover.yaml: dependencies.sbom: <ruta del archivo> (y opcional sbomCommand: "<comando>" o lista argv; admite el marcador {kit} = carpeta del paquete instalado, y `gradlew` elige gradlew.bat o ./gradlew seg\xFAn el sistema, para que `handover sync` lo regenere), o una sola vez: handover extract dependencies --from <archivo>.' : 'Then in handover.yaml: dependencies.sbom: <file path> (and optionally sbomCommand: "<command>" or an argv list; {kit} = installed package folder, and `gradlew` picks gradlew.bat or ./gradlew by platform, so `handover sync` regenerates it), or once: handover extract dependencies --from <file>.'
  );
  return lines;
}

// src/sync.ts
var SYNC_EXTRACTORS = ["dependencies", "schema", "api", "facts"];
function defaultDockerAvailable() {
  const r = spawnSync("docker", ["version", "--format", "{{.Server.Version}}"], { timeout: 2e4, stdio: "ignore" });
  return r.status === 0;
}
function sameState(data, git, repoDir, packageDir) {
  return (data.commit === git.commit || sameCodeTree(repoDir, data.commit, git.commit, packageDir)) && data.dirty === git.dirty && (data.dirtyFiles ?? []).join("\n") === (git.dirtyFiles ?? []).join("\n");
}
function existingFile(repoDir, candidates) {
  return candidates.find((c) => {
    try {
      return fs20.statSync(path17.join(repoDir, c)).isFile();
    } catch {
      return false;
    }
  });
}
var SCAN_SKIP = /* @__PURE__ */ new Set(["node_modules", ".git", "dist", "build", "coverage"]);
var SCAN_MAX_DEPTH = 3;
function scanRepo(repoDir, packageDir) {
  const dirs = [];
  const files = [];
  const pkgAbs = path17.resolve(packageDir);
  const walk2 = (rel, depth) => {
    let entries;
    try {
      entries = fs20.readdirSync(path17.join(repoDir, rel), { withFileTypes: true });
    } catch {
      return;
    }
    entries.sort((x, y) => x.name.localeCompare(y.name));
    for (const e of entries) {
      const childRel = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) {
        if (SCAN_SKIP.has(e.name) || path17.resolve(repoDir, childRel) === pkgAbs) continue;
        if (childRel === "docs/handover") continue;
        dirs.push(childRel);
        if (depth + 1 < SCAN_MAX_DEPTH) walk2(childRel, depth + 1);
      } else if (e.isFile()) {
        files.push(childRel);
      }
    }
  };
  walk2("", 0);
  return { dirs, files };
}
var byDepth = (a, b) => a.split("/").length - b.split("/").length || a.localeCompare(b);
function schemaHints(repoDir, packageDir) {
  const hints = [];
  const { dirs, files } = scanRepo(repoDir, packageDir);
  const prismaFiles = files.filter((f) => /(^|\/)prisma\/schema\.prisma$/.test(f)).sort(byDepth);
  const extra = existingFile(repoDir, ["prisma/schema.prisma"]);
  if (extra && !prismaFiles.includes(extra)) prismaFiles.unshift(extra);
  hints.push(...prismaFiles);
  const migDirs = dirs.filter((d) => /(^|\/)migrations$/.test(d)).sort(byDepth);
  hints.push(...migDirs.map((d) => `${d}/`));
  const cfg = files.filter(
    (f) => /(^|\/)(knexfile\.(js|ts|cjs|mjs)|drizzle\.config\.(ts|js|mjs)|ormconfig\.(json|js|ts)|\.sequelizerc|data-source\.ts)$/.test(f)
  ).sort(byDepth)[0];
  if (cfg) hints.push(cfg);
  return hints;
}
function detectMigrateCommand(repoDir) {
  let scripts;
  try {
    const raw = JSON.parse(fs20.readFileSync(path17.join(repoDir, "package.json"), "utf8"));
    const found = raw && typeof raw === "object" ? raw.scripts : void 0;
    if (!found || typeof found !== "object" || Array.isArray(found)) return null;
    scripts = found;
  } catch {
    return null;
  }
  const names = Object.keys(scripts).filter((n) => typeof scripts[n] === "string");
  const preferred = ["db:migrate", "migrate", "db:migrate:deploy", "migrate:deploy", "migrations:run", "db:deploy"];
  const skip = /create|generate|new|dev|rollback|down|undo|reset|status|revert|seed/i;
  const name = preferred.find((n) => names.includes(n)) ?? names.find((n) => /migrat/i.test(n) && !skip.test(n));
  if (!name) return null;
  if (fs20.existsSync(path17.join(repoDir, "pnpm-lock.yaml"))) return `pnpm ${name}`;
  if (fs20.existsSync(path17.join(repoDir, "yarn.lock"))) return `yarn ${name}`;
  return `npm run ${name}`;
}
function schemaSnippet(hints, repoDir, locale) {
  const env = '  env:\n    DATABASE_URL: "{url}"';
  const detected = detectMigrateCommand(repoDir);
  if (detected) return `schema:
  migrate: "${detected}"
${env}`;
  const prisma = hints.find((h) => h.endsWith("prisma/schema.prisma"));
  if (prisma) {
    const flag = prisma === "prisma/schema.prisma" ? "" : ` --schema ${prisma}`;
    return `schema:
  migrate: "npx prisma migrate deploy${flag}"
${env}`;
  }
  const placeholder = locale === "en" ? "<your migration command>" : "<su comando de migraci\xF3n>";
  return `schema:
  migrate: "${placeholder}"
${env}`;
}
function apiCandidate(repoDir, packageDir) {
  const { files } = scanRepo(repoDir, packageDir);
  return files.filter((f) => /(^|\/)(openapi|swagger)\.(json|ya?ml)$/i.test(f)).sort(byDepth)[0];
}
function resolveCommit(repoDir, ref) {
  try {
    return execFileSync2("git", ["rev-parse", "--verify", `${ref}^{commit}`], {
      cwd: repoDir,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"]
    }).trim();
  } catch {
    return null;
  }
}
async function runSync(options) {
  const { pkg } = options;
  const manifest = pkg.manifest;
  const locale = pkg.config.locale;
  const t = getStrings(locale).sync;
  const packageDir = pkg.dir;
  const repoDir = path17.resolve(packageDir, manifest.delivery.source?.repo ?? "../..");
  const only = options.only && options.only.length > 0 ? new Set(options.only) : null;
  const skip = new Set(options.skip ?? []);
  const dockerOk = options.deps?.dockerAvailable ?? defaultDockerAvailable;
  const schemaExtractor = options.deps?.extractSchema ?? extractSchema;
  const counts = {
    "up-to-date": 0,
    extracted: 0,
    skipped: 0,
    suggestion: 0,
    failed: 0,
    "would-run": 0
  };
  const report = (status, name, detail) => {
    counts[status]++;
    const line = t.line[status](name, detail);
    if (status === "failed") options.error(line);
    else options.log(line);
  };
  let git = null;
  try {
    git = readGitInfo(repoDir, locale, packageDir);
  } catch {
    git = null;
  }
  const deliveredRef = manifest.delivery.source?.commit;
  const delivered = deliveredRef ? resolveCommit(repoDir, deliveredRef) : null;
  if (git && delivered && git.commit !== delivered && !sameCodeTree(repoDir, git.commit, delivered, packageDir)) {
    options.warn(t.headNotDelivered(git.commit.slice(0, 7), delivered.slice(0, 7)));
  }
  const staleReason = (load) => {
    if (options.force) return t.reason.forced;
    let data;
    try {
      data = load();
    } catch (err) {
      return t.reason.invalid(err instanceof Error ? err.message : String(err));
    }
    if (!data) return t.reason.missing;
    if (!git) return t.reason.unknownRepoState;
    if (!sameState(data, git, repoDir, packageDir)) {
      const from = `${data.commit.slice(0, 7)}${data.dirty ? "+dirty" : ""}`;
      const to = `${git.commit.slice(0, 7)}${git.dirty ? "+dirty" : ""}`;
      return t.reason.changed(from, to);
    }
    return null;
  };
  const handle = async (name, reason, run2) => {
    if (reason === null) return report("up-to-date", name, "");
    if (options.dryRun) return report("would-run", name, reason);
    try {
      report("extracted", name, `${reason}; ${await run2()}`);
    } catch (err) {
      report("failed", name, err instanceof Error ? err.message : String(err));
    }
  };
  const selected = (name) => {
    if (only && !only.has(name)) return false;
    if (skip.has(name)) {
      report("skipped", name, t.reason.byFlag);
      return false;
    }
    return true;
  };
  const dependenciesSelected = selected("dependencies");
  if (dependenciesSelected) {
    const hasData = fs20.existsSync(path17.join(packageDir, DEPENDENCIES_REL_PATH));
    const lock = existingFile(repoDir, ["pnpm-lock.yaml", "package-lock.json", "yarn.lock"]);
    const sbomCfg = manifest.dependencies?.sbom;
    const sbomFiles = sbomCfg === void 0 ? [] : Array.isArray(sbomCfg) ? sbomCfg : [sbomCfg];
    const sbomCmdCfg = manifest.dependencies?.sbomCommand;
    const sbomCmd = sbomCmdCfg === void 0 ? void 0 : Array.isArray(sbomCmdCfg) ? sbomCmdCfg : [sbomCmdCfg];
    const dStrings = getStrings(locale).dependencies;
    const recs = !lock && sbomFiles.length === 0 && !hasData ? detectSbomRecommendations(repoDir) : [];
    if (!lock && sbomFiles.length === 0 && !hasData && recs.length > 0) {
      report("suggestion", "dependencies", t.suggestSbom(formatSbomRecommendations(recs, locale)));
    } else if (!manifest.dependencies && !hasData && !lock) {
      report("skipped", "dependencies", t.reason.noLockfile);
    } else {
      await handle(
        "dependencies",
        staleReason(() => loadDependenciesData(packageDir, locale)),
        async () => {
          if (sbomCmd && sbomFiles.length === 0) {
            throw new DependenciesError("dependencies.sbomCommand requires dependencies.sbom (the path of the file it writes).");
          }
          if (sbomCmd) {
            const shown = sbomCmd.length === 1 ? sbomCmd[0] : sbomCmd.join(" ");
            options.log(`dependencies: ${shown}`);
            const run2 = await runCommand(resolveSbomCommand(sbomCmd, repoDir), repoDir);
            if (run2.error || run2.exitCode !== 0) {
              throw new DependenciesError(
                dStrings.sbomCommandFailed(shown, run2.error ? run2.error.message : `exit ${run2.exitCode}`)
              );
            }
          }
          for (const f of sbomFiles) {
            if (!fs20.existsSync(path17.resolve(repoDir, f))) throw new DependenciesError(dStrings.sbomFileMissing(f));
          }
          const res = extractDependencies({
            packageDir,
            repoDir,
            locale,
            productName: manifest.delivery.product.name,
            productVersion: manifest.delivery.product.version,
            excludeWorkspaces: manifest.dependencies?.exclude,
            sbomFiles,
            spdxPath: path17.join(packageDir, "data", "sbom.spdx.json"),
            cyclonedxPath: path17.join(packageDir, "data", "sbom.cdx.json")
          });
          if (res.sbomWithoutGraph.length > 0) options.warn(dStrings.sbomNoGraphNotice(res.sbomWithoutGraph));
          if (res.summary.nodeModulesMissing && mostlyUnlicensed(res.data)) {
            options.warn(getStrings(locale).check.depsInstallHint);
          }
          return t.detail(res.data.commit, res.data.dirty);
        }
      );
    }
  }
  if (dependenciesSelected) {
    try {
      refreshSbomExports(packageDir, manifest.delivery.product, locale);
    } catch {
    }
  }
  if (selected("schema")) {
    const cfg = manifest.schema;
    if (!cfg) {
      const hints = schemaHints(repoDir, packageDir);
      if (hints.length > 0 && !fs20.existsSync(path17.join(packageDir, SCHEMA_REL_PATH))) {
        report("suggestion", "schema", t.suggestSchema(hints, schemaSnippet(hints, repoDir, locale)));
      } else if (hints.length === 0) {
        options.log(t.noSchemaDetected);
      }
    } else {
      const reason = staleReason(() => loadSchemaData(packageDir, locale));
      if (reason !== null && schemaNeedsDocker(cfg) && !dockerOk()) {
        report("skipped", "schema", t.reason.dockerUnavailable);
      } else {
        await handle("schema", reason, async () => {
          const { data } = await schemaExtractor({
            packageDir,
            repoDir,
            config: cfg,
            locale,
            log: (m) => options.log(m)
          });
          return t.detail(data.commit, data.dirty);
        });
      }
    }
  }
  if (selected("api")) {
    const cfg = manifest.api;
    if (!cfg) {
      const found = apiCandidate(repoDir, packageDir);
      if (found && !fs20.existsSync(path17.join(packageDir, API_REL_PATH))) {
        report("suggestion", "api", t.suggestApi(found, `api:
  openapi: ${found}`));
      } else if (!found) {
        options.log(t.noApiDetected);
      }
    } else {
      await handle("api", staleReason(() => loadApiData(packageDir, locale)), async () => {
        const res = await extractApi({ packageDir, repoDir, config: cfg, locale });
        for (const ref of res.skippedRefs) options.warn(t.skippedRef(ref));
        return t.detail(res.data.commit, res.data.dirty);
      });
    }
  }
  if (selected("facts")) {
    await handle("facts", staleReason(() => loadFactsData(packageDir)), () => {
      const res = extractFacts({
        packageDir,
        repoDir,
        locale,
        config: manifest.facts,
        sourceCommit: deliveredRef,
        previousCommit: manifest.delivery.previousCommit
      });
      const uncertain = countUncertain(res.data).total;
      if (uncertain > 0) options.warn(`facts: ${uncertain} hecho(s) ambiguo(s) se mostraran como [por confirmar] (vea ${FACTS_REL_PATH}; "handover extract facts" los lista).`);
      return t.detail(res.data.commit, res.data.dirty);
    });
  }
  if (deliveredRef) {
    let results = [];
    try {
      results = loadAllResults(packageDir, locale);
    } catch {
      results = [];
    }
    for (const r of results) {
      const resolved = resolveCommit(repoDir, r.commit) ?? r.commit.toLowerCase();
      if (delivered && resolved !== delivered && !sameCodeTree(repoDir, resolved, delivered, packageDir)) {
        options.warn(
          t.staleResult(r.name, r.commit.slice(0, 7), delivered.slice(0, 7), `handover results import ${r.name} <archivo>`)
        );
      }
    }
  }
  options.log(t.summary(counts.extracted, counts["up-to-date"], counts.skipped, counts.suggestion, counts.failed, counts["would-run"]));
  return counts.failed > 0 ? 1 : 0;
}

// src/doctor.ts
import { execFile as execFile4 } from "child_process";
import fs22 from "fs";
import path19 from "path";
import { promisify as promisify3 } from "util";

// src/pdf/convert.ts
import { execFile as execFile3, spawn, spawnSync as spawnSync2 } from "child_process";
import { fileURLToPath as fileURLToPath5, pathToFileURL as pathToFileURL2 } from "url";
import fsSync from "fs";
import fs21 from "fs/promises";
import os3 from "os";
import path18 from "path";
import crypto from "crypto";
import { promisify as promisify2 } from "util";
var execFileAsync2 = promisify2(execFile3);
var DEFAULT_TIMEOUT_MS = 12e4;
var DETECT_TIMEOUT_MS = 1e4;
var WORD_COM_SCRIPT = [
  "$ErrorActionPreference = 'Stop'",
  "$docxPath = $env:HANDOVER_DOCX_PATH",
  "$pdfPath = $env:HANDOVER_PDF_PATH",
  "$word = $null",
  "$doc = $null",
  "$before = @(Get-Process WINWORD -ErrorAction SilentlyContinue | ForEach-Object { $_.Id })",
  "try {",
  "  $word = New-Object -ComObject Word.Application",
  "  # Report the PID of this Word instance first, so the CLI can close it even if this script is killed.",
  "  $wordPid = @(Get-Process WINWORD -ErrorAction SilentlyContinue | Where-Object { $before -notcontains $_.Id } | ForEach-Object { $_.Id })",
  '  if ($wordPid.Count -eq 1) { [Console]::Out.WriteLine("HANDOVER_WORD_PID=$($wordPid[0])"); [Console]::Out.Flush() }',
  "  $word.Visible = $false",
  "  $word.DisplayAlerts = 0",
  "  $doc = $word.Documents.Open($docxPath, $false, $true)",
  "  $doc.Fields.Update() | Out-Null",
  "  foreach ($toc in $doc.TablesOfContents) { $toc.Update() | Out-Null }",
  "  foreach ($tof in $doc.TablesOfFigures) { $tof.Update() | Out-Null }",
  "  $doc.Fields.Update() | Out-Null",
  "  foreach ($toc in $doc.TablesOfContents) { $toc.Update() | Out-Null }",
  "  foreach ($tof in $doc.TablesOfFigures) { $tof.Update() | Out-Null }",
  "  # 17 = wdExportFormatPDF; 1 = wdExportCreateHeadingBookmarks; $true = DocStructureTags (accessibility)",
  "  $doc.ExportAsFixedFormat($pdfPath, 17, $false, 0, 0, 1, 1, 0, $true, $true, 1, $true)",
  "} finally {",
  "  if ($doc -ne $null) {",
  "    try { $doc.Close($false) } catch {}",
  "    [System.Runtime.InteropServices.Marshal]::ReleaseComObject($doc) | Out-Null",
  "  }",
  "  if ($word -ne $null) {",
  "    # Word can reject Quit while it is still busy after the export (RPC_E_CALL_REJECTED): retry.",
  "    # No arguments: Quit takes them by reference, and Quit($false) always throws (the document is already closed).",
  "    for ($i = 0; $i -lt 10; $i++) { try { $word.Quit(); break } catch { Start-Sleep -Milliseconds 500 } }",
  "    [System.Runtime.InteropServices.Marshal]::ReleaseComObject($word) | Out-Null",
  "  }",
  "  [GC]::Collect()",
  "  [GC]::WaitForPendingFinalizers()",
  "}"
].join("\n");
async function fileExists(filePath) {
  try {
    await fs21.access(filePath);
    return true;
  } catch {
    return false;
  }
}
async function detectWordAvailable() {
  if (process.platform !== "win32") {
    return false;
  }
  try {
    await execFileAsync2(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        "if (Test-Path 'Registry::HKEY_CLASSES_ROOT\\Word.Application\\CLSID') { exit 0 } else { exit 1 }"
      ],
      { timeout: DETECT_TIMEOUT_MS, windowsHide: true }
    );
    return true;
  } catch {
    return false;
  }
}
async function runWordComConversion(docxPath, pdfPath, timeoutMs = DEFAULT_TIMEOUT_MS) {
  const child = spawn(
    "powershell.exe",
    // -EncodedCommand (UTF-16LE base64): Windows command-line quoting would otherwise mangle the script's quotes.
    ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", Buffer.from(WORD_COM_SCRIPT, "utf16le").toString("base64")],
    {
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, HANDOVER_DOCX_PATH: docxPath, HANDOVER_PDF_PATH: pdfPath }
    }
  );
  const untrackShell = trackProcess(child.pid);
  let wordPid;
  let untrackWord = () => void 0;
  let stdout = "";
  let stderr = "";
  child.stdout?.on("data", (chunk) => {
    stdout += chunk.toString("utf8");
    const match = /HANDOVER_WORD_PID=(\d+)/.exec(stdout);
    if (match && wordPid === void 0) {
      wordPid = Number(match[1]);
      untrackWord = trackProcess(wordPid);
    }
  });
  child.stderr?.on("data", (chunk) => {
    stderr += chunk.toString("utf8");
  });
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (child.pid) killProcessTree(child.pid);
        reject(new Error(`Microsoft Word did not finish the conversion within ${Math.round(timeoutMs / 1e3)} s.`));
      }, timeoutMs);
      child.on("error", (err) => {
        clearTimeout(timer);
        reject(err);
      });
      child.on("close", (code) => {
        clearTimeout(timer);
        if (code === 0) resolve();
        else {
          const tail = stderr.trim().split(/\r?\n/).slice(-3).join(" ");
          reject(new Error(`Microsoft Word conversion failed (exit ${code})${tail ? `: ${tail}` : ""}`));
        }
      });
    });
  } finally {
    untrackShell();
    if (wordPid !== void 0) await ensureProcessGone(wordPid);
    untrackWord();
  }
}
async function locateSoffice(platform = process.platform, env = process.env) {
  const override = resolveToolOverride("soffice", env);
  if (override) return override;
  const pathEnv = env.PATH ?? env.Path ?? "";
  const pathEntries = pathEnv.split(path18.delimiter).filter(Boolean);
  const names = platform === "win32" ? ["soffice.exe", "soffice.com", "soffice"] : ["soffice"];
  for (const dir of pathEntries) {
    for (const name of names) {
      const candidate = path18.join(dir, name);
      if (await fileExists(candidate)) {
        return { bin: candidate, source: "path" };
      }
    }
  }
  const home = homeDir(env);
  const usualPaths = platform === "win32" ? [
    "C:\\Program Files\\LibreOffice\\program\\soffice.exe",
    "C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe",
    ...env.LOCALAPPDATA ? [path18.join(env.LOCALAPPDATA, "Programs", "LibreOffice", "program", "soffice.exe")] : []
  ] : platform === "darwin" ? [
    "/Applications/LibreOffice.app/Contents/MacOS/soffice",
    path18.join(home, "Applications", "LibreOffice.app", "Contents", "MacOS", "soffice")
  ] : ["/usr/bin/soffice", "/usr/local/bin/soffice", "/snap/bin/libreoffice", "/opt/libreoffice/program/soffice"];
  for (const candidate of usualPaths) {
    if (await fileExists(candidate)) {
      return { bin: candidate, source: "known" };
    }
  }
  return { bin: null, source: null };
}
async function findSofficeBinary(platform = process.platform) {
  return (await locateSoffice(platform)).bin;
}
async function runLibreOfficeConversion(sofficePath, docxPath, pdfPath, timeoutMs = DEFAULT_TIMEOUT_MS) {
  const tmpOutDir = await fs21.mkdtemp(path18.join(os3.tmpdir(), "handover-pdf-"));
  try {
    await runTracked(sofficePath, ["--headless", "--convert-to", "pdf", "--outdir", tmpOutDir, docxPath], {
      timeoutMs
    });
    const expectedName = `${path18.basename(docxPath, path18.extname(docxPath))}.pdf`;
    const generatedPdf = path18.join(tmpOutDir, expectedName);
    if (!await fileExists(generatedPdf)) {
      throw new Error(`LibreOffice completed without producing expected PDF at "${generatedPdf}".`);
    }
    await fs21.copyFile(generatedPdf, pdfPath);
  } finally {
    await fs21.rm(tmpOutDir, { recursive: true, force: true });
  }
}
var UPDATE_SCRIPT_NAME = "lo_update_export.py";
function locateUpdateScript() {
  let dir = path18.dirname(fileURLToPath5(import.meta.url));
  for (let i = 0; i < 4; i += 1) {
    const candidate = path18.join(dir, "scripts", UPDATE_SCRIPT_NAME);
    if (fsSync.existsSync(candidate)) {
      return candidate;
    }
    dir = path18.dirname(dir);
  }
  return null;
}
async function pythonHasUno(python) {
  try {
    await execFileAsync2(python, ["-c", "import uno"], { timeout: DETECT_TIMEOUT_MS, windowsHide: true });
    return true;
  } catch {
    return false;
  }
}
async function findLibreOfficePython(sofficePath) {
  if (!locateUpdateScript()) {
    return null;
  }
  let programDir = path18.dirname(sofficePath);
  try {
    programDir = path18.dirname(await fs21.realpath(sofficePath));
  } catch {
  }
  const candidates = [
    path18.join(programDir, process.platform === "win32" ? "python.exe" : "python"),
    path18.join(programDir, "python3")
  ];
  for (const candidate of candidates) {
    if (await fileExists(candidate) && await pythonHasUno(candidate)) {
      return candidate;
    }
  }
  for (const name of process.platform === "win32" ? [] : ["python3", "python"]) {
    if (await pythonHasUno(name)) {
      return name;
    }
  }
  return null;
}
var defaultLoUnoIo = {
  spawnSoffice(sofficePath, args) {
    const child = spawn(sofficePath, args, {
      stdio: "ignore",
      windowsHide: true,
      detached: process.platform !== "win32"
    });
    child.on("error", () => void 0);
    const untrack = trackProcess(child.pid);
    return {
      async kill() {
        untrack();
        const pid = child.pid;
        if (!pid) return;
        if (process.platform === "win32") {
          await execFileAsync2("taskkill", ["/PID", String(pid), "/T", "/F"], {
            timeout: DETECT_TIMEOUT_MS,
            windowsHide: true
          }).catch(() => void 0);
        } else {
          try {
            process.kill(-pid, "SIGKILL");
          } catch {
          }
        }
      }
    };
  },
  async runPython(python, args, timeoutMs) {
    await runTracked(python, args, { timeoutMs });
  }
};
async function runLibreOfficeUnoConversion(sofficePath, pythonPath, docxPath, pdfPath, timeoutMs = DEFAULT_TIMEOUT_MS, io = defaultLoUnoIo, scriptPath = locateUpdateScript()) {
  if (!scriptPath) {
    throw new Error(`Missing ${UPDATE_SCRIPT_NAME} in the package.`);
  }
  const workDir = await fs21.mkdtemp(path18.join(os3.tmpdir(), "handover-lo-"));
  const pipeName = `handover_${crypto.randomBytes(6).toString("hex")}`;
  const tmpPdf = path18.join(workDir, "out.pdf");
  const soffice = io.spawnSoffice(sofficePath, [
    "--headless",
    "--invisible",
    "--norestore",
    "--nologo",
    "--nodefault",
    `--accept=pipe,name=${pipeName};urp;StarOffice.ComponentContext`,
    `-env:UserInstallation=${pathToFileURL2(path18.join(workDir, "profile")).href}`
  ]);
  try {
    await io.runPython(pythonPath, [scriptPath, pipeName, docxPath, tmpPdf], timeoutMs);
    if (!await fileExists(tmpPdf)) {
      throw new Error(`LibreOffice (UNO) completed without producing expected PDF at "${tmpPdf}".`);
    }
    await fs21.copyFile(tmpPdf, pdfPath);
  } finally {
    await soffice.kill();
    await fs21.rm(workDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}
async function detectDockerAvailable() {
  try {
    await execFileAsync2("docker", ["version", "--format", "{{.Server.Version}}"], {
      timeout: DETECT_TIMEOUT_MS,
      windowsHide: true
    });
    return true;
  } catch {
    return false;
  }
}
var defaultDockerExec = async (file, args, options) => {
  const { stdout, stderr } = await execFileAsync2(file, args, options);
  return { stdout: String(stdout ?? ""), stderr: String(stderr ?? "") };
};
var DOCKER_PDF_SCRIPT = [
  'if [ -f /handover-scripts/lo_update_export.py ] && command -v python3 >/dev/null 2>&1 && python3 -c "import uno" >/dev/null 2>&1; then',
  "  echo HANDOVER_PDF_MODE=uno",
  '  soffice --headless --invisible --norestore --nologo --nodefault "--accept=pipe,name=$1;urp;StarOffice.ComponentContext" -env:UserInstallation=file:///tmp/lo-profile &',
  "  SOFFICE_PID=$!",
  '  python3 /handover-scripts/lo_update_export.py "$1" /data/input.docx /data/input.pdf',
  "  RC=$?",
  '  kill "$SOFFICE_PID" 2>/dev/null || true',
  '  wait "$SOFFICE_PID" 2>/dev/null || true',
  '  exit "$RC"',
  "fi",
  "echo HANDOVER_PDF_MODE=plain",
  "exec soffice --headless --convert-to pdf --outdir /data /data/input.docx"
].join("\n");
function parseDockerPdfMode(stdout) {
  const match = /^HANDOVER_PDF_MODE=(uno|plain)\r?$/m.exec(stdout);
  return match?.[1] === "uno" ? "uno" : "plain";
}
async function runDockerConversion(image, docxPath, pdfPath, timeoutMs = DEFAULT_TIMEOUT_MS, exec = defaultDockerExec, scriptPath = locateUpdateScript()) {
  const workDir = await fs21.mkdtemp(path18.join(os3.tmpdir(), "handover-pdf-docker-"));
  const containerName = `handover-pdf-${crypto.randomBytes(6).toString("hex")}`;
  const pipeName = `handover_${crypto.randomBytes(6).toString("hex")}`;
  const unhookContainer = onProcessExit(() => {
    spawnSync2("docker", ["rm", "-f", containerName], { stdio: "ignore", windowsHide: true, timeout: 2e4 });
  });
  try {
    await fs21.copyFile(docxPath, path18.join(workDir, "input.docx"));
    let stdout = "";
    try {
      const result = await exec(
        "docker",
        [
          "run",
          "--rm",
          "--name",
          containerName,
          "-v",
          `${workDir}:/data`,
          ...scriptPath ? ["-v", `${path18.dirname(scriptPath)}:/handover-scripts:ro`] : [],
          "-e",
          "HOME=/tmp",
          "--entrypoint",
          "sh",
          image,
          "-c",
          DOCKER_PDF_SCRIPT,
          "handover",
          pipeName
        ],
        { timeout: timeoutMs, windowsHide: true }
      );
      stdout = String(result?.stdout ?? "");
    } catch (err) {
      await exec("docker", ["rm", "-f", containerName], {
        timeout: DETECT_TIMEOUT_MS,
        windowsHide: true
      }).catch(() => void 0);
      throw err;
    }
    const generated = path18.join(workDir, "input.pdf");
    if (!await fileExists(generated)) {
      throw new Error(`Docker conversion completed without producing expected PDF at "${generated}".`);
    }
    await fs21.copyFile(generated, pdfPath);
    return { fieldsUpdated: parseDockerPdfMode(stdout) === "uno" };
  } finally {
    unhookContainer();
    await fs21.rm(workDir, { recursive: true, force: true });
  }
}
async function convertDocxToPdf(docxPath, pdfPath, deps = {}) {
  const platform = deps.platform ?? process.platform;
  const timeoutMs = deps.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const detectWord = deps.detectWord ?? detectWordAvailable;
  const runWordCom = deps.runWordCom ?? runWordComConversion;
  const findSoffice = deps.findSoffice ?? (() => findSofficeBinary(platform));
  const runLibreOffice = deps.runLibreOffice ?? runLibreOfficeConversion;
  const findLoPython = deps.findLoPython ?? findLibreOfficePython;
  const runLibreOfficeUno = deps.runLibreOfficeUno ?? runLibreOfficeUnoConversion;
  const engine = deps.engine ?? "auto";
  const detectDocker = deps.detectDocker ?? detectDockerAvailable;
  const runDocker = deps.runDocker ?? runDockerConversion;
  const dockerImage = deps.dockerImage;
  const resolvedDocx = path18.resolve(docxPath);
  const resolvedPdf = path18.resolve(pdfPath);
  const none = () => ({
    method: "none",
    fieldsUpdated: false,
    message: NO_ENGINE_MESSAGE
  });
  if (engine === "none") {
    return none();
  }
  await fs21.mkdir(path18.dirname(resolvedPdf), { recursive: true });
  if ((engine === "auto" || engine === "word") && platform === "win32" && await detectWord()) {
    await runWordCom(resolvedDocx, resolvedPdf, timeoutMs);
    return {
      method: "word",
      fieldsUpdated: true,
      message: "PDF generated with Microsoft Word (fields and indexes updated)."
    };
  }
  if (engine === "auto" || engine === "libreoffice") {
    const sofficePath = await findSoffice();
    if (sofficePath) {
      const loPython = await findLoPython(sofficePath);
      let unoWarning = "";
      if (loPython) {
        try {
          await runLibreOfficeUno(sofficePath, loPython, resolvedDocx, resolvedPdf, timeoutMs);
          return {
            method: "libreoffice",
            fieldsUpdated: true,
            message: "PDF generated with LibreOffice (fields and indexes updated)."
          };
        } catch (err) {
          const stderrTail = String(err?.stderr ?? "").trim().split(/\r?\n/).filter(Boolean).slice(-1)[0];
          unoWarning = ` The index-updating path failed (${err instanceof Error ? err.message.split("\n")[0] : String(err)}${stderrTail ? `: ${stderrTail}` : ""}); plain conversion was used.`;
        }
      } else {
        unoWarning = " The index-updating path is unavailable (needs LibreOffice Python with UNO; on Linux install python3-uno).";
      }
      await runLibreOffice(sofficePath, resolvedDocx, resolvedPdf, timeoutMs);
      return {
        method: "libreoffice",
        fieldsUpdated: false,
        message: `PDF generated with LibreOffice. Warning: tables of contents, figures, and Word fields may not be updated (page numbers missing); open the .docx in Microsoft Word to refresh fields if needed.${unoWarning}`
      };
    }
  }
  if (engine === "docker" && !dockerImage) {
    return {
      method: "none",
      fieldsUpdated: false,
      message: "pdf.engine: docker requires pdf.image in handover.yaml (a LibreOffice image your organization trusts, with soffice on PATH). Only the .docx was generated."
    };
  }
  if (engine === "docker" && dockerImage && await detectDocker()) {
    const dockerResult = await runDocker(dockerImage, resolvedDocx, resolvedPdf, timeoutMs);
    const fieldsUpdated = dockerResult?.fieldsUpdated ?? false;
    if (fieldsUpdated) {
      return {
        method: "docker",
        fieldsUpdated: true,
        message: `PDF generated with LibreOffice in Docker (${dockerImage}) (fields and indexes updated).`
      };
    }
    return {
      method: "docker",
      fieldsUpdated: false,
      message: `PDF generated with LibreOffice in Docker (${dockerImage}). Warning: Word fields and indexes may not be updated; the image lacks python3-uno.`
    };
  }
  return none();
}
var NO_ENGINE_MESSAGE = "No PDF engine available (Microsoft Word, LibreOffice or Docker). Only the .docx was generated. To get PDFs: install LibreOffice or Word, or set pdf.engine: docker in handover.yaml.";

// src/doctor.ts
var execFileAsync3 = promisify3(execFile4);
var defaultDoctorProbes = {
  nodeVersion: () => process.versions.node,
  detectWord: detectWordAvailable,
  findSoffice: async () => (await locateSoffice()).bin,
  locateSoffice: () => locateSoffice(),
  chromiumInstalled: async () => {
    return await chromiumExecutable() !== null;
  },
  findAdb: () => probeAdb(),
  dockerVersion: async () => {
    try {
      const { stdout } = await execFileAsync3("docker", ["info", "--format", "{{.ServerVersion}}"], {
        timeout: 5e3,
        windowsHide: true
      });
      return stdout.trim() || "docker";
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
  locateDrawio: () => locateDrawio()
};
async function runDoctorChecks(packageDir, locale, probes = defaultDoctorProbes) {
  const d = getStrings(locale).cli.doctor;
  const checks = [];
  const platform = probes.platform ?? process.platform;
  let pkgResult = null;
  if (fs22.existsSync(path19.join(packageDir, MANIFEST_FILENAME))) {
    try {
      pkgResult = { ok: true, documents: loadPackage(packageDir).documents.length };
    } catch (err) {
      setConfiguredTools(void 0);
      pkgResult = { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  } else {
    setConfiguredTools(void 0);
  }
  const origin = (loc) => loc.source ? d.toolSource(loc.source, loc.envVar) : void 0;
  const invalid = (tool, loc) => loc.invalid ? d.toolInvalid(loc.invalid.source === "env" ? loc.invalid.envVar ?? TOOL_ENV_VARS[tool] : `tools.${tool}`, loc.invalid.value) : null;
  const nodeV = probes.nodeVersion();
  const major = Number.parseInt(nodeV.split(".")[0] ?? "0", 10);
  checks.push(
    major >= 22 ? { id: "node", status: "ok", message: d.nodeOk(nodeV), version: nodeV } : { id: "node", status: "missing", message: d.nodeFail(nodeV) }
  );
  if (await probes.detectWord()) {
    checks.push({ id: "pdf", status: "ok", message: d.pdfWord, engine: "word" });
  } else {
    const loc = probes.locateSoffice ? await probes.locateSoffice() : { bin: await probes.findSoffice(), source: null };
    const bad = invalid("soffice", loc);
    checks.push(
      loc.bin ? { id: "pdf", status: "ok", message: d.pdfLibre(loc.bin, origin(loc)), engine: "libreoffice", location: loc.bin } : {
        id: "pdf",
        status: "warning",
        message: `${bad ? `${bad}. ` : ""}${d.pdfNone}. ${d.installWith(installHint("soffice", platform), TOOL_ENV_VARS.soffice, "tools.soffice")}`
      }
    );
  }
  checks.push(
    await probes.chromiumInstalled() ? { id: "chromium", status: "ok", message: d.chromiumOk } : { id: "chromium", status: "warning", message: d.chromiumMissing }
  );
  const adb = await probes.findAdb?.() ?? null;
  checks.push(
    adb ? { id: "adb", status: "ok", message: d.adbOk(adb.path, adb.source, adb.devices), location: adb.path } : { id: "adb", status: "warning", message: d.adbMissing }
  );
  const docker = await probes.dockerVersion();
  checks.push(
    docker ? { id: "docker", status: "ok", message: d.dockerOk(docker), version: docker } : { id: "docker", status: "warning", message: d.dockerMissing }
  );
  const drawioLoc = probes.locateDrawio ? probes.locateDrawio() : { bin: probes.findDrawio?.() ?? null, source: null };
  const dg = getStrings(locale).diagrams;
  const drawioBad = invalid("drawio", drawioLoc);
  checks.push(
    drawioLoc.bin ? { id: "drawio", status: "ok", message: dg.doctorOk(drawioLoc.bin, origin(drawioLoc)), location: drawioLoc.bin } : {
      id: "drawio",
      status: "warning",
      message: `${drawioBad ? `${drawioBad}. ` : ""}${dg.doctorMissing}. ${d.installWith(installHint("drawio", platform), TOOL_ENV_VARS.drawio, "tools.drawio")}`
    }
  );
  const repoDir = fs22.existsSync(packageDir) ? path19.resolve(packageDir, "..", "..") : process.cwd();
  const git = await probes.gitInfo(fs22.existsSync(repoDir) ? repoDir : process.cwd());
  checks.push(
    git ? { id: "git", status: git.dirty ? "warning" : "ok", message: d.gitOk(git.commit.slice(0, 12), git.dirty), found: true } : { id: "git", status: "warning", message: d.gitNone }
  );
  if (pkgResult) {
    checks.push(
      pkgResult.ok ? { id: "package", status: "ok", message: d.packageOk(pkgResult.documents) } : { id: "package", status: "missing", message: d.packageBroken(pkgResult.error) }
    );
  }
  const hardFail = checks.some(
    (c) => (c.id === "node" || c.id === "package") && c.status === "missing"
  );
  return { checks, ok: !hardFail };
}
function formatDoctorReport(report, locale) {
  const d = getStrings(locale).cli.doctor;
  const tag = (s) => s === "ok" ? d.okTag : s === "missing" ? d.missingTag : d.warnTag;
  const lines = [d.title, ""];
  for (const c of report.checks) lines.push(`[${tag(c.status)}] ${c.message}`);
  lines.push("", report.ok ? d.summaryOk : d.summaryFail);
  return lines;
}

// src/ui/api/setup.ts
import fs24 from "fs";
import path21 from "path";
import YAML5, { isSeq as isSeq2 } from "yaml";
import { z as z2 } from "zod";

// src/init-detect.ts
import { execFileSync as execFileSync3 } from "child_process";
import fs23 from "fs";
import path20 from "path";
import YAML4 from "yaml";
var defaultGitProbe = (args, cwd) => {
  try {
    return execFileSync3("git", args, {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      timeout: 5e3
    }).trim();
  } catch {
    return null;
  }
};
function stripUrlCredentials(url) {
  const trimmed = url.trim();
  const m = /^([a-z][a-z0-9+.-]*:\/\/)([^/?#]*)@(.*)$/i.exec(trimmed);
  if (!m) return trimmed;
  const scheme = m[1].toLowerCase();
  const userinfo = m[2];
  if (scheme === "ssh://" || scheme === "git+ssh://") {
    if (userinfo.includes(":")) {
      return `${m[1]}${userinfo.slice(0, userinfo.indexOf(":"))}@${m[3]}`;
    }
    return trimmed;
  }
  return `${m[1]}${m[3]}`;
}
function humanizeProductName(raw) {
  const base = raw.includes("/") ? raw.slice(raw.lastIndexOf("/") + 1) : raw;
  return base.split(/[-_.\s]+/).filter(Boolean).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}
function readText2(file) {
  try {
    return fs23.readFileSync(file, "utf8");
  } catch {
    return null;
  }
}
function readJson(file) {
  const text = readText2(file);
  if (text === null) return null;
  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}
function str(v) {
  return typeof v === "string" && v.trim() ? v.trim() : void 0;
}
function detectProduct(repoDir) {
  const pkg = readJson(path20.join(repoDir, "package.json"));
  if (pkg && (str(pkg.name) || str(pkg.version))) {
    return { name: str(pkg.name), version: str(pkg.version), source: "package.json" };
  }
  const composer = readJson(path20.join(repoDir, "composer.json"));
  if (composer && (str(composer.name) || str(composer.version))) {
    return { name: str(composer.name), version: str(composer.version), source: "composer.json" };
  }
  const pyproject = readText2(path20.join(repoDir, "pyproject.toml"));
  if (pyproject !== null) {
    const section = /^\[(project|tool\.poetry)\]\s*$([\s\S]*?)(?=^\[|(?![\s\S]))/m.exec(pyproject);
    const body = section ? section[2] : "";
    const name = /^name\s*=\s*["']([^"']+)["']/m.exec(body)?.[1];
    const version = /^version\s*=\s*["']([^"']+)["']/m.exec(body)?.[1];
    if (name || version) return { name, version, source: "pyproject.toml" };
  }
  const pom = readText2(path20.join(repoDir, "pom.xml"));
  if (pom !== null) {
    const noParent = pom.replace(/<parent>[\s\S]*?<\/parent>/, "");
    const head = noParent.replace(/<(dependencies|build|profiles|dependencyManagement)>[\s\S]*?<\/\1>/g, "");
    const name = /<artifactId>\s*([^<\s]+)\s*<\/artifactId>/.exec(head)?.[1];
    const version = /<version>\s*([^<\s]+)\s*<\/version>/.exec(head)?.[1];
    if (name || version) return { name, version, source: "pom.xml" };
  }
  return {};
}
function detectHints(repoDir) {
  const hints = [];
  const has = (rel) => fs23.existsSync(path20.join(repoDir, rel));
  const compose = ["docker-compose.yml", "docker-compose.yaml", "compose.yml", "compose.yaml"].find(has);
  if (compose) hints.push(`${compose} presente (entorno con contenedores; \xFAtil para extract schema)`);
  const lock = [
    ["pnpm-lock.yaml", "pnpm"],
    ["package-lock.json", "npm"],
    ["yarn.lock", "yarn"],
    ["poetry.lock", "poetry"],
    ["composer.lock", "composer"]
  ].find(([f]) => has(f));
  if (lock) hints.push(`${lock[0]} presente (gestor ${lock[1]}; extract dependencies)`);
  if (!["pnpm-lock.yaml", "package-lock.json", "yarn.lock"].some(has)) {
    for (const rec of detectSbomRecommendations(repoDir)) {
      const gen = rec.commands[rec.commands.length - 1].replace(/\s+#.*$/, "");
      const how = rec.sbomCommand ? `configure dependencies.sbomCommand: ${JSON.stringify(rec.sbomCommand)} y dependencies.sbom: ${rec.output}` : `ejecute \`${gen}\` y configure dependencies.sbom: ${rec.output}`;
      hints.push(`${rec.detected[0]} presente (${rec.ecosystem}; dependencias v\xEDa SBOM: ${how})`);
    }
  }
  for (const mod of ["app", "."]) {
    for (const file of ["build.gradle.kts", "build.gradle"]) {
      const p = path20.join(repoDir, mod, file);
      if (fs23.existsSync(p) && /androidx\.room/.test(fs23.readFileSync(p, "utf8"))) {
        hints.push(`Room en ${path20.posix.join(mod === "." ? "" : mod, file)} (diccionario de datos: schema: { engine: sqlite, room: ${mod} }; requiere exportSchema o una compilaci\xF3n previa)`);
      }
    }
  }
  const openapi = [
    "openapi.yaml",
    "openapi.yml",
    "openapi.json",
    "swagger.yaml",
    "swagger.yml",
    "swagger.json",
    "docs/openapi.yaml",
    "docs/openapi.json"
  ].find(has);
  if (openapi) hints.push(`${openapi} presente (extract api)`);
  const migrations = ["migrations", "db/migrations", "supabase/migrations", "prisma/migrations", "drizzle"].find(
    (d) => {
      try {
        return fs23.statSync(path20.join(repoDir, d)).isDirectory();
      } catch {
        return false;
      }
    }
  );
  if (migrations) hints.push(`${migrations}/ presente (extract schema)`);
  const pnpmWsText = readText2(path20.join(repoDir, "pnpm-workspace.yaml"));
  if (pnpmWsText !== null) {
    try {
      const parsed = YAML4.parse(pnpmWsText);
      const pkgs = parsed && typeof parsed === "object" && Array.isArray(parsed.packages) ? parsed.packages.filter((p) => typeof p === "string" && p.trim().length > 0) : [];
      if (pkgs.length > 0) {
        hints.push(`pnpm-workspace.yaml presente (monorepo; workspaces: ${pkgs.join(", ")})`);
      }
    } catch {
    }
  }
  const pkg = readJson(path20.join(repoDir, "package.json"));
  if (pkg) {
    const rawWs = pkg.workspaces;
    const wsGlobs = Array.isArray(rawWs) ? rawWs.filter((p) => typeof p === "string" && p.trim().length > 0) : rawWs && typeof rawWs === "object" && Array.isArray(rawWs.packages) ? rawWs.packages.filter((p) => typeof p === "string" && p.trim().length > 0) : [];
    if (wsGlobs.length > 0) {
      hints.push(`package.json workspaces presente (monorepo; workspaces: ${wsGlobs.join(", ")})`);
    }
    if (pkg.scripts && typeof pkg.scripts === "object" && !Array.isArray(pkg.scripts)) {
      const migrateScripts = Object.keys(pkg.scripts).filter((name) => {
        const lower = name.toLowerCase();
        return lower.includes("migrat") || lower.includes("db:");
      });
      if (migrateScripts.length > 0) {
        hints.push(
          `scripts en package.json posibles para schema.migrate: ${migrateScripts.join(", ")}`
        );
      }
    }
  }
  return hints;
}
var WEB_PACKAGES = ["next", "nuxt", "@angular/core", "@sveltejs/kit", "svelte", "@remix-run/react", "astro", "react-dom", "vue", "solid-js", "preact"];
function appFiles(dir) {
  return repoFiles(dir, "", 0, 3);
}
function detectApps(repoDir) {
  const files = appFiles(repoDir);
  const apps = { web: [], mobile: [] };
  const read3 = (rel) => readText2(path20.join(repoDir, rel)) ?? "";
  const dirOf = (file) => file.includes("/") ? file.slice(0, file.lastIndexOf("/")) : ".";
  const under = (dir, parent) => parent === "." || dir === parent || dir.startsWith(`${parent}/`);
  const add = (list, dir, tech) => {
    if (!list.some((a) => a.dir === dir)) list.push({ dir, tech });
  };
  const crossPlatform = [];
  for (const file of files.filter((f) => /(^|\/)package\.json$/.test(f))) {
    const pkg = readJson(path20.join(repoDir, file));
    if (!pkg) continue;
    const deps = pkg.dependencies ?? {};
    const dev = pkg.devDependencies ?? {};
    const peers = pkg.peerDependencies ?? {};
    const dir = dirOf(file);
    if ("react-native" in peers || "react" in peers || "vue" in peers) continue;
    const native = "expo" in deps || "react-native" in deps;
    const hasNativeProject = files.some((f) => under(dirOf(f), dir) && /(^|\/)(android|ios)\//.test(f.slice(dir === "." ? 0 : dir.length + 1)));
    const hasAppJson = files.includes(dir === "." ? "app.json" : `${dir}/app.json`);
    if (native && ("expo" in deps || hasNativeProject || hasAppJson || !WEB_PACKAGES.some((p) => p in deps))) {
      add(apps.mobile, dir, "expo" in deps ? "Expo" : "React Native");
      crossPlatform.push(dir);
      continue;
    }
    const all = { ...dev, ...deps };
    const web = WEB_PACKAGES.find((p) => p in all);
    const scripts = Object.keys(pkg.scripts ?? {});
    if (web && scripts.some((s) => /^(dev|start|serve|build)/.test(s))) add(apps.web, dir, web);
  }
  for (const file of files.filter((f) => /(^|\/)pubspec\.yaml$/.test(f))) {
    const dir = dirOf(file);
    const at = (rel) => dir === "." ? rel : `${dir}/${rel}`;
    if (/^\s+sdk:\s*flutter\s*$/m.test(read3(file)) && files.includes(at("lib/main.dart"))) {
      add(apps.mobile, dir, "Flutter");
      crossPlatform.push(dir);
    }
  }
  for (const file of files.filter((f) => /(^|\/)build\.gradle(\.kts)?$/.test(f))) {
    if (!/com\.android\.application|android\.application\b/.test(read3(file).replace(/^.*\bapply\s+false\b.*$/gm, ""))) continue;
    const dir = dirOf(file).replace(/(^|\/)app$/, "") || ".";
    if (!crossPlatform.some((c) => under(dir, c))) add(apps.mobile, dir, "Android");
  }
  for (const file of files.filter((f) => /\.xcodeproj\/project\.pbxproj$/.test(f))) {
    const dir = dirOf(dirOf(file));
    if (!crossPlatform.some((c) => under(dir, c)) && !apps.mobile.some((a) => a.tech === "Android" && a.dir !== "." && under(dir, a.dir))) add(apps.mobile, dir, "iOS");
  }
  for (const file of files) {
    const dir = dirOf(file);
    const name = file.slice(file.lastIndexOf("/") + 1);
    const views = (folder) => files.some((f) => f.startsWith(dir === "." ? folder : `${dir}/${folder}`));
    if (name === "manage.py" && views("templates/")) add(apps.web, dir, "Django");
    if (name === "composer.json" && /"(laravel\/framework|symfony\/framework-bundle)"/.test(read3(file)) && (views("resources/views/") || views("templates/"))) add(apps.web, dir, "PHP");
    if (name === "Gemfile" && /gem ['"]rails['"]/.test(read3(file)) && views("app/views/")) add(apps.web, dir, "Rails");
  }
  return apps;
}
function detectRepoFacts(repoDir, git = defaultGitProbe) {
  const product = detectProduct(repoDir);
  const facts = { hints: detectHints(repoDir) };
  const apps = detectApps(repoDir);
  if (apps.web.length > 0 && apps.mobile.length > 0) {
    const list = (all) => all.map((a) => `${a.dir} (${a.tech})`).join(", ");
    facts.hints.push(
      `aplicaci\xF3n web en ${list(apps.web)} y m\xF3vil en ${list(apps.mobile)}: pregunte si las usan las mismas personas para las mismas tareas (handover guide manual-devices)`
    );
  }
  if (product.name) {
    facts.productName = humanizeProductName(product.name);
    facts.productNameSource = `${product.source}: ${product.name}`;
  }
  if (product.version) facts.version = product.version;
  const remote = git(["config", "--get", "remote.origin.url"], repoDir);
  if (remote) facts.remote = stripUrlCredentials(remote);
  const commit2 = git(["rev-parse", "HEAD"], repoDir);
  if (commit2 && /^[0-9a-f]{7,64}$/i.test(commit2)) facts.commit = commit2;
  const branch = git(["symbolic-ref", "--short", "-q", "HEAD"], repoDir);
  if (branch) facts.branch = branch;
  return facts;
}
function yamlQuote(value) {
  return JSON.stringify(value.replace(/[\r\n]+/g, " "));
}
function oneLine(value) {
  return value.replace(/[\r\n]+/g, " ");
}
function buildInitManifest(template, facts) {
  let out = template;
  if (facts.productName) {
    const note = facts.productNameSource ? `   # detectado en ${oneLine(facts.productNameSource)}; confirme el nombre oficial` : "";
    const quotedName = yamlQuote(facts.productName);
    out = out.replace(
      /^(\s*)name: "<Nombre del sistema>"\s*$/m,
      (_m, indent) => `${indent}name: ${quotedName}${note}`
    );
  }
  if (facts.version) {
    const quotedVersion = yamlQuote(facts.version);
    out = out.replace(
      /^(\s*)version: "<1\.0>"\s*$/m,
      (_m, indent) => `${indent}version: ${quotedVersion}   # detectado en el repositorio; confirme la versi\xF3n entregada`
    );
  }
  const sourceLines = [];
  if (facts.remote) sourceLines.push(`    # remoto: ${oneLine(facts.remote)}`);
  out = out.replace(/^(\s*)commit: "<commit>"\s*$/m, (_m, indent) => {
    const lines = [...sourceLines.map((l) => l.replace(/^ {4}/, () => indent))];
    if (facts.commit) lines.push(`${indent}# sugerido: ${facts.commit}   (confirme el commit entregado al final)`);
    lines.push(`${indent}commit: "<commit>"`);
    return lines.join("\n");
  });
  if (facts.branch) {
    const branch = /^[\w./-]+$/.test(facts.branch) ? facts.branch : yamlQuote(facts.branch);
    out = out.replace(/^(\s*)branch: main\s*$/m, (_m, indent) => `${indent}branch: ${branch}`);
  }
  const header = [];
  if (facts.hints.length > 0) {
    header.push("# Detectado en el repositorio (pistas para el agente):");
    for (const h of facts.hints) header.push(`#   - ${oneLine(h)}`);
  }
  header.push("# Siguiente paso: handover sync");
  const headerText = header.join("\n");
  out = out.replace(
    /^(# Manifiesto de entrega de handover-kit)\n/,
    (_m, line) => `${line}
${headerText}
`
  );
  return out;
}
var SERVER_PACKAGES = ["express", "fastify", "koa", "hono", "@nestjs/core", "@hapi/hapi", "next", "nuxt", "@sveltejs/kit", "@remix-run/node"];
var SKIPPED_DIRS = /* @__PURE__ */ new Set(["node_modules", "build", "dist", "target", "out", "vendor", "docs", "test", "tests", "examples"]);
function repoFiles(dir, prefix = "", depth = 0, maxDepth = 2) {
  let entries;
  try {
    entries = fs23.readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  return entries.flatMap((e) => {
    if (e.isFile()) return [`${prefix}${e.name}`];
    if (!e.isDirectory() || depth >= maxDepth || e.name.startsWith(".") || SKIPPED_DIRS.has(e.name)) return [];
    return repoFiles(path20.join(dir, e.name), `${prefix}${e.name}/`, depth + 1, maxDepth);
  });
}
function detectDeploymentVariant(repoDir, androidConfigured = false) {
  const files = repoFiles(repoDir);
  const read3 = (rel) => readText2(path20.join(repoDir, rel)) ?? "";
  const android = androidConfigured || files.some((f) => /(^|\/)build\.gradle(\.kts)?$/.test(f) && /com\.android\.application|android\.application\b/.test(read3(f).replace(/^.*\bapply\s+false\b.*$/gm, "")));
  if (!android) return "servidor";
  const server = files.some((f) => {
    const name = f.slice(f.lastIndexOf("/") + 1);
    if (/^((docker-)?compose(\.[\w-]+)?\.ya?ml|Dockerfile|manage\.py)$/.test(name)) return true;
    if (name !== "package.json") return false;
    try {
      const deps = JSON.parse(read3(f)).dependencies ?? {};
      return SERVER_PACKAGES.some((p) => p in deps);
    } catch {
      return false;
    }
  });
  return server ? "servidor" : "movil";
}

// src/ui/api/setup.ts
var RECOMMENDED = /* @__PURE__ */ new Set([
  "manual-usuario",
  "manual-tecnico",
  "manual-despliegue",
  "notas-version",
  "pruebas-aceptacion",
  "acta-entrega"
]);
var oneLine2 = (max) => z2.string().trim().max(max).regex(/^[^\u0000-\u001f\u007f]*$/);
var setupSchema = z2.object({
  name: oneLine2(200).pipe(z2.string().min(1)),
  version: oneLine2(50).pipe(z2.string().min(1)),
  client: oneLine2(200).nullable(),
  prefix: z2.string().regex(/^[A-Z0-9]{2,6}$/),
  /** «¿Para quién es?» «Mi propio equipo». */
  internal: z2.boolean().optional(),
  documents: z2.array(z2.enum(DOCUMENT_TYPES)).min(1),
  view: z2.enum(MANUAL_VIEWS).optional(),
  manuals: z2.array(z2.object({ app: z2.enum(["web", "mobile"]), title: oneLine2(120).pipe(z2.string().min(1)) }).strict()).min(1).max(2).refine((list) => new Set(list.map((m) => m.app)).size === list.length).optional()
});
var SECOND_MANUAL = { id: "manual-movil", code: "MUM" };
var APPLICATION_NAMES = { web: "aplicaci\xF3n web", mobile: "aplicaci\xF3n m\xF3vil" };
function manualEntries(view, manuals) {
  const shown = (v) => v === "computer" ? void 0 : v;
  if (!manuals) return [{ view: shown(view) }];
  return [...manuals].sort((a) => a.app === "web" ? -1 : 1).map((m) => ({ title: m.title, application: APPLICATION_NAMES[m.app], view: m.app === "mobile" ? "phone" : shown(view) }));
}
function setupRepoDir(packageDir, cwd = process.cwd()) {
  const resolved = path21.resolve(packageDir);
  for (let current = resolved; ; current = path21.dirname(current)) {
    if (fs24.existsSync(path21.join(current, ".git"))) return current;
    if (path21.dirname(current) === current) break;
  }
  const isDefault = path21.basename(resolved) === "handover" && path21.basename(path21.dirname(resolved)) === "docs";
  return isDefault ? path21.resolve(resolved, "..", "..") : path21.resolve(cwd);
}
function relativePosix(from, to) {
  return path21.relative(from, to).replace(/\\/g, "/");
}
function suggestPrefix(name) {
  const words = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean);
  const prefix = words.length > 1 ? words.map((w) => w[0]).join("").slice(0, 6) : (words[0] ?? "").slice(0, 3);
  return prefix.length >= 2 ? prefix : "APP";
}
function repoInfo(packageDir, repoDir) {
  const git = (...args) => defaultGitProbe(args, repoDir);
  const isGit = git("rev-parse", "--is-inside-work-tree") === "true";
  const rel = relativePosix(repoDir, packageDir);
  const exclude = rel && !rel.startsWith("..") && !path21.isAbsolute(rel) ? [`:(exclude)${rel}`] : [];
  return {
    name: path21.basename(repoDir),
    isGit,
    branch: isGit ? git("symbolic-ref", "--short", "-q", "HEAD") || null : null,
    commit: isGit ? git("rev-parse", "--verify", "-q", "HEAD") || null : null,
    dirty: isGit && Boolean(git("status", "--porcelain", "--", ".", ...exclude))
  };
}
function existingTypes(packageDir) {
  try {
    return new Set(loadPackage(packageDir).documents.map((d) => d.type));
  } catch {
    return /* @__PURE__ */ new Set();
  }
}
function getSetupResponse(packageDir, repoDir, kit, agent = false) {
  const hasPackage = hasPackageManifest(packageDir);
  const facts = detectRepoFacts(repoDir);
  const name = facts.productName ?? path21.basename(repoDir);
  const existing = hasPackage ? existingTypes(packageDir) : /* @__PURE__ */ new Set();
  const apps = hasPackage ? void 0 : detectApps(repoDir);
  return {
    hasPackage,
    ...apps && apps.web.length > 0 && apps.mobile.length > 0 ? { apps } : {},
    packageDir: relativePosix(repoDir, packageDir),
    repo: repoInfo(packageDir, repoDir),
    suggested: { name, version: facts.version ?? "1.0", prefix: suggestPrefix(name) },
    documents: DOCUMENT_TYPES.map((type) => ({
      type,
      title: DOCUMENT_CATALOG[type].titles.es,
      code: DOCUMENT_CATALOG[type].sigla,
      recommended: RECOMMENDED.has(type),
      exists: existing.has(type)
    })),
    kit,
    agent
  };
}
function buildManifest(types, packageDir, repoDir, identity, gitProbe, manuals = [{}]) {
  const facts = { ...detectRepoFacts(repoDir, gitProbe) };
  if (identity) {
    delete facts.productName;
    delete facts.version;
  }
  const doc = YAML5.parseDocument(buildInitManifest(DEFAULT_MANIFEST_YAML, facts));
  if (identity) {
    doc.setIn(["delivery", "codePrefix"], identity.prefix);
    doc.setIn(["delivery", "product", "name"], identity.name);
    doc.setIn(["delivery", "product", "version"], identity.version);
    if (identity.client && !identity.internal) doc.setIn(["delivery", "client", "organization"], identity.client);
  }
  const repo = relativePosix(packageDir, repoDir) || ".";
  if (repo !== "../..") doc.setIn(["delivery", "source", "repo"], repo);
  const documents = doc.get("documents", true);
  if (!isSeq2(documents)) throw new Error("DEFAULT_MANIFEST_YAML has no documents list");
  documents.items = types.flatMap((type) => {
    const own = type === "manual-usuario" ? manuals : [{}];
    return own.map(({ view, title, application }, i) => {
      const item = doc.createNode({
        type,
        ...i > 0 ? SECOND_MANUAL : {},
        ...title ? { title } : {},
        ...application ? { application } : {},
        ...view ? { view } : {},
        version: "1.0",
        status: "draft"
      });
      item.flow = true;
      item.get("version", true).type = "QUOTE_DOUBLE";
      return item;
    });
  });
  const text = doc.toString({ lineWidth: 0 });
  createManifestSchema("es").parse(YAML5.parse(text));
  return text;
}
function internalManifest(text) {
  const doc = YAML5.parseDocument(text.replace(/^  # internal: true.*$/m, "  internal: true"));
  if (doc.getIn(["delivery", "internal"]) !== true) doc.setIn(["delivery", "internal"], true);
  for (const path41 of [["client"], ["approver"], ["dates", "signature"]]) doc.deleteIn(["delivery", ...path41]);
  return doc.toString({ lineWidth: 0 });
}
function blockedFolder(packageDir, types, manuals) {
  const keys = [...types, ...types.includes("manual-usuario") && manuals.length > 1 ? [SECOND_MANUAL.id] : []];
  const folders = keys.flatMap((key) => {
    const docDir = path21.join(packageDir, "documents", key);
    const own = [path21.join(docDir, "assets")];
    return key === "manual-usuario" || key === SECOND_MANUAL.id ? [...own, path21.join(docDir, "captures")] : own;
  });
  for (const folder of folders) {
    for (let current = folder; path21.dirname(current) !== current; current = path21.dirname(current)) {
      if (fs24.existsSync(current) && !fs24.statSync(current).isDirectory()) return current;
    }
  }
  return null;
}
function createPackage(options) {
  const { packageDir, repoDir, identity, gitProbe, templatePath } = options;
  const io = options.io ?? { log: () => {
  }, warn: () => {
  } };
  const types = DOCUMENT_TYPES.filter((type) => options.types.includes(type));
  const manuals = manualEntries(options.view, options.manuals);
  const blocked = blockedFolder(packageDir, types, manuals);
  if (blocked) return { blocked: relativePosix(repoDir, blocked) };
  const built = buildManifest(types, packageDir, repoDir, identity, gitProbe, manuals);
  const manifest = options.internal ? internalManifest(built) : built;
  let created = 0;
  let skipped = 0;
  for (const type of types) {
    if (type !== "manual-usuario") {
      const variant = type === "manual-despliegue" ? detectDeploymentVariant(repoDir) : void 0;
      const counts2 = scaffoldDocument({ configDir: packageDir, type, key: type, locale: "es", io, variant, hasUserManual: types.includes("manual-usuario") });
      created += counts2.created;
      skipped += counts2.skipped;
    }
  }
  const defaultTitle = DOCUMENT_CATALOG["manual-usuario"].titles.es;
  if (types.includes("manual-usuario") && manuals.length > 1) {
    const counts2 = scaffoldDocument({ configDir: packageDir, type: "manual-usuario", key: SECOND_MANUAL.id, locale: "es", io });
    setCoverTitle(path21.join(packageDir, "documents", SECOND_MANUAL.id), defaultTitle, manuals[1].title);
    created += counts2.created;
    skipped += counts2.skipped;
  }
  const counts = scaffoldPackage({ configDir: packageDir, manifest, userManual: types.includes("manual-usuario"), templatePath, locale: "es", io });
  if (types.includes("manual-usuario") && manuals[0].title) {
    setCoverTitle(path21.join(packageDir, "documents", "manual-usuario"), defaultTitle, manuals[0].title);
  }
  return { created: created + counts.created, skipped: skipped + counts.skipped };
}
function postSetupResponse(options) {
  const { packageDir, repoDir, locale, payload, kit, agent } = options;
  const ui = getStrings(locale).ui;
  if (hasPackageManifest(packageDir)) return { status: 409, body: { error: ui.setupExists } };
  const parsed = setupSchema.safeParse(payload);
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path.join(".") || "body";
    return { status: 400, body: { error: ui.setupInvalid(field) } };
  }
  const created = createPackage({ packageDir, repoDir, types: parsed.data.documents, identity: parsed.data, view: parsed.data.view, manuals: parsed.data.manuals, internal: parsed.data.internal });
  if (created.blocked) return { status: 409, body: { error: ui.setupBlocked(created.blocked) } };
  return { status: 201, body: getSetupResponse(packageDir, repoDir, kit, agent) };
}

// src/ui/session.ts
import { execFile as execFile5, spawn as spawn2 } from "child_process";
import { createHash as createHash3, createHmac, randomBytes, timingSafeEqual } from "crypto";
import fs25 from "fs";
import http from "http";
import os4 from "os";
import path22 from "path";
var PROOF_HEADER = "x-handover-proof";
var PROBE_TIMEOUT_MS = 8e3;
function stateDir(env = process.env, platform = process.platform) {
  if (env.HANDOVER_STATE_DIR) return path22.resolve(env.HANDOVER_STATE_DIR);
  const base = platform === "win32" ? env.LOCALAPPDATA ?? path22.join(os4.homedir(), "AppData", "Local") : platform === "darwin" ? path22.join(os4.homedir(), "Library", "Application Support") : env.XDG_STATE_HOME ?? path22.join(os4.homedir(), ".local", "state");
  return path22.join(base, "handover-kit", "ui");
}
function packageKey(packageDir) {
  const rest = [];
  let current = path22.resolve(packageDir);
  for (; ; ) {
    try {
      const full = path22.join(fs25.realpathSync.native(current), ...rest);
      return process.platform === "win32" ? full.toLowerCase() : full;
    } catch {
      const parent = path22.dirname(current);
      if (parent === current) return path22.resolve(packageDir);
      rest.unshift(path22.basename(current));
      current = parent;
    }
  }
}
function fileFor(key, extension) {
  return path22.join(stateDir(), `${createHash3("sha256").update(key).digest("hex").slice(0, 32)}.${extension}`);
}
function readRecord2(key) {
  try {
    const record = JSON.parse(fs25.readFileSync(fileFor(key, "json"), "utf8"));
    const valid = record.packageDir === key && Number.isInteger(record.port) && record.port > 0 && record.port <= 65535 && typeof record.token === "string";
    return valid ? record : null;
  } catch {
    return null;
  }
}
function writeRecord(record) {
  fs25.mkdirSync(stateDir(), { recursive: true, mode: 448 });
  const file = fileFor(record.packageDir, "json");
  const temp = `${file}.${process.pid}.tmp`;
  fs25.writeFileSync(temp, JSON.stringify(record), { encoding: "utf8", mode: 384 });
  fs25.renameSync(temp, file);
}
function removeRecord(key, token) {
  if (readRecord2(key)?.token === token) fs25.rmSync(fileFor(key, "json"), { force: true });
}
var sessionUrl = (record) => `http://127.0.0.1:${record.port}/?t=${record.token}`;
var prove = (token, ...parts) => createHmac("sha256", token).update(parts.join("\n")).digest("base64url");
function same(a, b) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
function handleSessionRequest(req, res, url, token, session) {
  const stop = url.pathname === "/api/session/stop";
  if (!(stop ? req.method === "POST" : url.pathname === "/api/session" && req.method === "GET")) return false;
  const nonce = url.searchParams.get("nonce") ?? "";
  const given = String(req.headers[PROOF_HEADER] ?? "");
  const headers = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
  if (!nonce || !same(given, prove(token, stop ? "stop" : "ask", nonce, session.key))) {
    res.writeHead(401, headers);
    res.end("{}");
    return true;
  }
  res.writeHead(200, headers);
  if (stop) {
    res.end("{}", () => session.onStop());
    return true;
  }
  const { version, agent } = session;
  res.end(JSON.stringify({ version, agent, proof: prove(token, "server", nonce, session.key, version, String(agent)) }));
  return true;
}
function call(record, stop, nonce) {
  return new Promise((resolve) => {
    const req = http.request(
      {
        host: "127.0.0.1",
        port: record.port,
        method: stop ? "POST" : "GET",
        path: `/api/session${stop ? "/stop" : ""}?nonce=${nonce}`,
        agent: false,
        headers: {
          [PROOF_HEADER]: prove(record.token, stop ? "stop" : "ask", nonce, record.packageDir),
          ...stop ? { Origin: `http://127.0.0.1:${record.port}`, "Content-Length": "0" } : {}
        }
      },
      (res) => {
        const chunks = [];
        let size = 0;
        res.on("data", (chunk) => {
          size += chunk.length;
          if (size > 4096) req.destroy();
          else chunks.push(chunk);
        });
        res.on("end", () => resolve({ status: res.statusCode ?? 0, body: Buffer.concat(chunks).toString("utf8") }));
        res.on("error", () => resolve(null));
      }
    );
    const timer = setTimeout(() => req.destroy(), PROBE_TIMEOUT_MS);
    req.on("error", () => resolve(null));
    req.on("close", () => {
      clearTimeout(timer);
      resolve(null);
    });
    req.end();
  });
}
async function findLive(key) {
  const record = readRecord2(key);
  if (!record) return null;
  const nonce = randomBytes(16).toString("base64url");
  const answer2 = await call(record, false, nonce);
  if (answer2?.status === 200) {
    try {
      const { version, agent, proof } = JSON.parse(answer2.body);
      if (same(String(proof), prove(record.token, "server", nonce, key, version, String(agent)))) {
        return { ...record, version, agent };
      }
    } catch {
    }
  }
  removeRecord(key, record.token);
  return null;
}
async function stopSession(record) {
  const answer2 = await call(record, true, randomBytes(16).toString("base64url"));
  if (answer2?.status !== 200) return false;
  for (let i = 0; i < 100; i += 1) {
    if (readRecord2(record.packageDir)?.token !== record.token) return true;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  return false;
}
function launchWindows(args) {
  const root = process.env.SystemRoot ?? "C:\\Windows";
  const script = [
    "$file = $env:HANDOVER_LAUNCH_FILE; $line = $env:HANDOVER_LAUNCH_ARGS",
    "Remove-Item Env:HANDOVER_LAUNCH_FILE, Env:HANDOVER_LAUNCH_ARGS",
    "(Start-Process -FilePath $file -ArgumentList $line -WindowStyle Hidden -PassThru -ErrorAction Stop).Id"
  ].join("; ");
  return new Promise((resolve, reject) => {
    execFile5(
      path22.join(root, "System32", "WindowsPowerShell", "v1.0", "powershell.exe"),
      ["-NoProfile", "-NonInteractive", "-Command", script],
      {
        env: { ...process.env, HANDOVER_LAUNCH_FILE: process.execPath, HANDOVER_LAUNCH_ARGS: args.map(quoteWindowsArg).join(" ") },
        windowsHide: true,
        timeout: 3e4
      },
      (error, stdout, stderr) => {
        const pid = Number(stdout.trim());
        if (error || !pid) reject(new Error(stderr.trim() || error?.message || "Start-Process"));
        else resolve(pid);
      }
    );
  });
}
function quoteWindowsArg(arg) {
  return `"${arg.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\+)$/, "$1$1")}"`;
}
function launchPosix(args) {
  return new Promise((resolve, reject) => {
    const child = spawn2(process.execPath, args, { detached: true, stdio: "ignore" });
    child.once("error", reject);
    child.once("spawn", () => {
      child.unref();
      resolve(child.pid);
    });
  });
}
function logFailure(key, message) {
  try {
    fs25.appendFileSync(fileFor(key, "log"), `${message}
`, { mode: 384 });
  } catch {
  }
}
async function startDetached(key, args, timeoutMs = 15e3) {
  fs25.mkdirSync(stateDir(), { recursive: true, mode: 448 });
  const logFile = fileFor(key, "log");
  fs25.writeFileSync(logFile, "", { mode: 384 });
  const launch = randomBytes(12).toString("base64url");
  const command = [...process.execArgv, process.argv[1], ...args(launch)];
  const pid = await (process.platform === "win32" ? launchWindows(command) : launchPosix(command));
  const deadline = Date.now() + timeoutMs;
  let alive = true;
  for (; ; ) {
    const record = readRecord2(key);
    if (record?.launch === launch) return record;
    if (!alive || Date.now() > deadline) break;
    alive = isProcessAlive(pid);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  if (alive) killProcessTree(pid);
  let output = "";
  try {
    output = fs25.readFileSync(logFile, "utf8").trim().slice(-2e3);
  } catch {
  }
  throw new Error(output || (alive ? `timeout (${Math.round(timeoutMs / 1e3)} s)` : "exit"));
}

// src/manual-view.ts
async function viewChange(docDir, from, to, locale) {
  const s = getStrings(locale).manualView;
  if (from === to) return { retake: [], message: s.same };
  let shots;
  try {
    shots = await listWebShots(docDir, locale);
  } catch {
    return { retake: [], message: s.unreadable };
  }
  const follow = from === "phone" !== (to === "phone") ? shots.filter((x) => x.phone === void 0).map((x) => x.name) : [];
  const drop = shots.filter((x) => to === "computer" && x.phone === true || to === "phone" && x.phone === false).map((x) => x.name);
  const lines = [];
  if (follow.length) lines.push(s.retake(follow, to === "phone"));
  if (drop.length) lines.push(s.drop(drop, to === "phone"));
  if (to === "computer-phone") lines.push(s.addPhone);
  if (to === "computer" && from !== "computer") lines.push(s.removeSection);
  if (lines.length === 0) lines.push(s.nothing);
  return { retake: [...follow, ...drop], message: lines.join(" ") };
}

// src/diagrams/flow/export.ts
import fs26 from "fs";
import path23 from "path";
var FLOW_IMAGES_DIR = "imagenes";
var IMAGE_NAME = /^\d{2}-[a-z0-9-]+\.png$/;
var PRINT_SCALE = 3;
function listFlowImages(distDir) {
  const dir = path23.join(distDir, FLOW_IMAGES_DIR);
  if (!fs26.existsSync(dir)) return [];
  return fs26.readdirSync(dir).filter((name) => IMAGE_NAME.test(name)).sort();
}
function removeFlowImages(distDir) {
  for (const name of listFlowImages(distDir)) fs26.rmSync(path23.join(distDir, FLOW_IMAGES_DIR, name), { force: true });
}
function slug(text) {
  const out = text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 60).replace(/^-+|-+$/g, "");
  return out || "flujo";
}
async function exportFlowImages(distDir, sources, options) {
  removeFlowImages(distDir);
  const dir = path23.join(distDir, FLOW_IMAGES_DIR);
  const names = [];
  for (const [i, source] of sources.entries()) {
    const title = parseFlow(fs26.readFileSync(source, "utf8"), options.locale).titulo;
    const name = `${String(i + 1).padStart(2, "0")}-${slug(title)}.png`;
    fs26.mkdirSync(dir, { recursive: true });
    await options.renderers.flow(source, path23.join(dir, name), {
      locale: options.locale,
      primaryColor: options.primaryColor,
      font: options.font,
      footer: options.footer,
      variant: "wide",
      scale: PRINT_SCALE
    });
    names.push(name);
  }
  return names;
}

// src/ui/server.ts
import { randomBytes as randomBytes8, timingSafeEqual as timingSafeEqual2 } from "crypto";
import fs42 from "fs";
import http2 from "http";
import path39 from "path";

// src/ui/api/actions.ts
import { randomBytes as randomBytes2 } from "crypto";
import fs27 from "fs";
import path24 from "path";
var ALLOWED_ACTION_NAMES = /* @__PURE__ */ new Set([
  "sync",
  "build",
  "check",
  "lint",
  "diagrams",
  "extract-facts",
  "new"
]);
var MAX_RETAINED_RUNS = 20;
var ACTION_TIMEOUT_MS = 10 * 60 * 1e3;
var ActionApiError = class extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
    this.name = "ActionApiError";
  }
  status;
};
function isCleanArg(value) {
  return typeof value === "string" && value.length > 0 && !value.includes("\0") && !/[\r\n]/.test(value);
}
function validateAndBuildArgv(pkg, payload) {
  const ui = getStrings(pkg.config.locale).ui;
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new ActionApiError(400, ui.actionInvalid("body"));
  }
  const obj = payload;
  const name = obj.name;
  if (typeof name !== "string" || !ALLOWED_ACTION_NAMES.has(name)) {
    throw new ActionApiError(400, ui.actionInvalid(String(name ?? "")));
  }
  const actionName = name;
  const rawArgs = obj.args === void 0 ? [] : obj.args;
  if (!Array.isArray(rawArgs) || !rawArgs.every(isCleanArg)) {
    throw new ActionApiError(400, ui.actionInvalid("args"));
  }
  const args = rawArgs;
  const docTypes = new Set(pkg.documents.map((d) => d.type));
  const dirArgs = ["--dir", pkg.dir];
  switch (actionName) {
    case "sync": {
      const allowed = /* @__PURE__ */ new Set(["--force", "--dry-run"]);
      if (args.length > 2 || args.some((a) => !allowed.has(a))) {
        throw new ActionApiError(400, ui.actionInvalid(`sync ${args.join(" ")}`));
      }
      return { name: actionName, cliArgs: ["sync", ...args, ...dirArgs] };
    }
    case "build": {
      if (args.length !== 1 || args[0] !== "--all" && !docTypes.has(args[0])) {
        throw new ActionApiError(400, ui.actionInvalid(`build ${args.join(" ")}`));
      }
      return { name: actionName, cliArgs: ["build", args[0], ...dirArgs] };
    }
    case "check": {
      const allowed = /* @__PURE__ */ new Set(["--final", "--brief"]);
      if (args.length > 2 || args.some((a) => !allowed.has(a))) {
        throw new ActionApiError(400, ui.actionInvalid(`check ${args.join(" ")}`));
      }
      return { name: actionName, cliArgs: ["check", ...args, ...dirArgs] };
    }
    case "lint": {
      if (args.length > 1 || args.length === 1 && !docTypes.has(args[0])) {
        throw new ActionApiError(400, ui.actionInvalid(`lint ${args.join(" ")}`));
      }
      return { name: actionName, cliArgs: ["lint", ...args, ...dirArgs] };
    }
    case "diagrams": {
      if (args.length > 1 || args.length === 1 && args[0] !== "--force") {
        throw new ActionApiError(400, ui.actionInvalid(`diagrams ${args.join(" ")}`));
      }
      return { name: actionName, cliArgs: ["diagrams", ...args, ...dirArgs] };
    }
    case "extract-facts": {
      if (args.length > 0) {
        throw new ActionApiError(400, ui.actionInvalid(`extract-facts ${args.join(" ")}`));
      }
      return { name: actionName, cliArgs: ["extract", "facts", ...dirArgs] };
    }
    case "new": {
      if (args.length !== 1 || pkg.mode !== "manifest" || !isDocumentType(args[0]) || docTypes.has(args[0])) {
        throw new ActionApiError(400, ui.actionInvalid(`new ${args.join(" ")}`));
      }
      return { name: actionName, cliArgs: ["new", args[0], ...dirArgs] };
    }
  }
}
function createActionRunner(options) {
  const { repoDir, onActionState } = options;
  const cliEntry = options.cliEntry ?? path24.join(kitRoot(), "dist", "cli.js");
  const runs = /* @__PURE__ */ new Map();
  const runOrder = [];
  let activeHandle = null;
  let activeRunId = null;
  const pushEvent = (record, event) => {
    record.events.push(event);
    for (const listener of [...record.listeners]) {
      listener(event);
    }
  };
  const pruneRuns = () => {
    while (runOrder.length > MAX_RETAINED_RUNS) {
      const oldest = runOrder[0];
      const rec = runs.get(oldest);
      if (rec && !rec.done) break;
      runOrder.shift();
      runs.delete(oldest);
    }
  };
  const start = (pkg, payload) => {
    const ui = getStrings(pkg.config.locale).ui;
    const { name, cliArgs } = validateAndBuildArgv(pkg, payload);
    if (activeHandle !== null) {
      throw new ActionApiError(409, ui.actionBusy);
    }
    if (!fs27.existsSync(cliEntry)) {
      throw new ActionApiError(500, ui.actionMissingCli);
    }
    const runId = randomBytes2(12).toString("base64url");
    const record = {
      runId,
      name,
      events: [],
      done: false,
      listeners: /* @__PURE__ */ new Set()
    };
    runs.set(runId, record);
    runOrder.push(runId);
    pruneRuns();
    const handle = spawnTrackedStream(process.execPath, [cliEntry, ...cliArgs], {
      cwd: repoDir,
      timeoutMs: ACTION_TIMEOUT_MS,
      onOutput: (stream2, text) => {
        pushEvent(record, { type: "output", stream: stream2, text: redactCommand(text) });
      }
    });
    activeHandle = handle;
    activeRunId = runId;
    onActionState?.({ runId, name, state: "started" });
    void handle.done.then(({ code, error }) => {
      if (error) {
        pushEvent(record, { type: "output", stream: "stderr", text: redactCommand(error.message) });
      }
      record.done = true;
      if (activeRunId === runId) {
        activeHandle = null;
        activeRunId = null;
      }
      pushEvent(record, { type: "exit", code });
      record.listeners.clear();
      onActionState?.({ runId, name, state: "finished" });
    });
    return { runId };
  };
  const stream = (runId, req, res) => {
    const record = runs.get(runId);
    if (!record) return false;
    const sendEvent = (event) => {
      if (res.writableEnded || res.destroyed) return;
      res.write(`data: ${JSON.stringify(event)}

`);
    };
    for (const ev of record.events) {
      sendEvent(ev);
    }
    if (record.done) {
      res.end();
      return true;
    }
    const listener = (event) => {
      sendEvent(event);
      if (event.type === "exit" && !res.writableEnded) {
        record.listeners.delete(listener);
        res.end();
      }
    };
    record.listeners.add(listener);
    req.on("close", () => {
      record.listeners.delete(listener);
    });
    return true;
  };
  const stopAll = () => {
    if (activeHandle) {
      activeHandle.stop();
      activeHandle = null;
      activeRunId = null;
    }
    for (const rec of runs.values()) {
      rec.listeners.clear();
    }
  };
  const hasRun = (runId) => runs.has(runId);
  return { start, hasRun, stream, stopAll };
}

// src/ui/api/activity.ts
import fs28 from "fs";
import path25 from "path";
var ACTIVITY_WINDOW_MS = 10 * 6e4;
var SKEW_MS = 100;
function walk(root) {
  const found = [];
  const visit = (dir) => {
    let entries;
    try {
      entries = fs28.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.name.endsWith(".tmp") || entry.name === ".build" || entry.name === "node_modules") continue;
      const full = path25.join(dir, entry.name);
      if (entry.isDirectory()) visit(full);
      else if (entry.isFile()) {
        try {
          const stat = fs28.statSync(full);
          found.push({ rel: path25.relative(root, full).replace(/\\/g, "/"), mtimeMs: stat.mtimeMs, signature: `${stat.mtimeMs}:${stat.size}` });
        } catch {
        }
      }
    }
  };
  visit(root);
  return found;
}
function labelOf(pkg, rel) {
  const s = getStrings(pkg.config.locale).ui.activity;
  const doc = /^documents\/([^/]+)\//.exec(rel);
  if (doc) return [...pkg.documents, ...pkg.excluded].find((d) => d.type === doc[1])?.title ?? doc[1];
  if (rel === "findings.yaml") return s.findings;
  if (rel === pkg.configFile) return s.delivery;
  if (rel === "review.yaml") return s.notes;
  if (rel === "acceptance.yaml") return s.acceptance;
  if (rel.startsWith("results/")) return s.results;
  if (rel.startsWith("data/") || rel.startsWith("notes/")) return s.data;
  return s.other;
}
function createActivity(packageDir, now = Date.now) {
  const own = /* @__PURE__ */ new Map();
  return {
    /** Marks every file written since `since` as written by the interface. */
    claim(since) {
      for (const file of walk(packageDir)) if (file.mtimeMs >= since - SKEW_MS) own.set(file.rel, file.signature);
    },
    read(pkg) {
      const from = now() - ACTIVITY_WINDOW_MS;
      const recent = walk(packageDir).filter((f) => f.mtimeMs > from && own.get(f.rel) !== f.signature).sort((a, b) => b.mtimeMs - a.mtimeMs);
      return {
        at: recent.length ? new Date(recent[0].mtimeMs).toISOString() : null,
        changes: [...new Set(recent.map((f) => labelOf(pkg, f.rel)))],
        windowMs: ACTIVITY_WINDOW_MS
      };
    }
  };
}

// src/ui/api/delivery.ts
import { createHash as createHash5, randomBytes as randomBytes4 } from "crypto";
import fs30 from "fs";
import YAML8, { isMap as isMap4, isScalar as isScalar2 } from "yaml";
import { z as z4 } from "zod";

// src/yaml-edit.ts
import YAML6, { isMap as isMap3, isPair, isScalar, isSeq as isSeq3 } from "yaml";
function lastOffset(node) {
  if (isPair(node)) return Math.max(lastOffset(node.key), lastOffset(node.value));
  if ((isMap3(node) || isSeq3(node)) && !node.flow && node.items.length) return Math.max(...node.items.map(lastOffset));
  return node?.range?.[1] ?? 0;
}
var lineStart = (content, offset) => content.lastIndexOf("\n", offset) + 1;
var lineEnd = (content, offset) => {
  const trimmed = content.slice(0, offset).trimEnd().length;
  const newline = content.indexOf("\n", trimmed);
  return newline < 0 ? content.length : newline + 1;
};
function render(value, indent, eol) {
  const text = new YAML6.Document(value).toString({ lineWidth: 0, defaultStringType: "QUOTE_DOUBLE", defaultKeyType: "PLAIN" });
  return text.replace(/\n$/, "").split("\n").map((l) => `${" ".repeat(indent)}${l}`).join(eol) + eol;
}
function splice(content, start, end, block, eol) {
  const first = content.slice(start, end).split("\n")[0];
  const comment = /\s(#[^"']*?)\r?$/.exec(first)?.[1];
  const next = comment ? block.replace(eol, `  ${comment}${eol}`) : block;
  const head = content.slice(0, start);
  return `${head}${head && !head.endsWith("\n") ? eol : ""}${next}${content.slice(end)}`;
}
function viaDocument(content, path41, value) {
  const doc = YAML6.parseDocument(content);
  if (value === void 0) doc.deleteIn(path41);
  else doc.setIn(path41, doc.createNode(value));
  const text = doc.toString({ lineWidth: 0 });
  return content.includes("\r\n") ? text.replace(/\r?\n/g, "\r\n") : text;
}
function setYaml(content, path41, value) {
  const eol = content.includes("\r\n") ? "\r\n" : "\n";
  const doc = YAML6.parseDocument(content);
  const parentPath = path41.slice(0, -1);
  const key = path41[path41.length - 1];
  const parent = parentPath.length ? doc.getIn(parentPath, true) : doc.contents;
  if (value === void 0 && parentPath.length > 1 && (isMap3(parent) || isSeq3(parent)) && parent.items.length === 1) {
    return setYaml(content, parentPath, isSeq3(parent) ? [] : void 0);
  }
  if (isMap3(parent) && !parent.flow) {
    const pair = parent.items.find((i) => isScalar(i.key) && i.key.value === key);
    if (pair && isScalar(pair.key) && pair.key.range) {
      const keyAt = pair.key.range[0];
      const start = lineStart(content, keyAt);
      const indent2 = keyAt - start;
      if (content.slice(start, keyAt).trim()) return viaDocument(content, path41, value);
      const end = lineEnd(content, lastOffset(pair));
      return splice(content, start, end, value === void 0 ? "" : render({ [key]: value }, indent2, eol), eol);
    }
    if (value === void 0) return content;
    const firstKey = parent.items[0]?.key;
    const indent = isScalar(firstKey) && firstKey.range ? firstKey.range[0] - lineStart(content, firstKey.range[0]) : 0;
    const at = lineEnd(content, lastOffset(parent));
    return splice(content, at, at, render({ [key]: value }, indent, eol), eol);
  }
  if (isSeq3(parent) && !parent.flow && typeof key === "number" && parent.items.length) {
    const item = parent.items[Math.min(key, parent.items.length - 1)];
    const start = lineStart(content, item.range[0]);
    const indent = content.slice(start).search(/\S/);
    const block = value === void 0 ? "" : render([value], indent, eol);
    if (key >= parent.items.length) {
      const at = lineEnd(content, lastOffset(parent));
      return splice(content, at, at, block, eol);
    }
    return splice(content, start, lineEnd(content, lastOffset(item)), block, eol);
  }
  if (!parentPath.length) return viaDocument(content, path41, value);
  if (value === void 0) return content;
  if (isSeq3(parent)) {
    const items = parent.toJSON().slice();
    items[key] = value;
    return setYaml(content, parentPath, items);
  }
  if (isMap3(parent)) return setYaml(content, parentPath, { ...parent.toJSON(), [key]: value });
  return setYaml(content, parentPath, typeof key === "number" ? [value] : { [key]: value });
}

// src/ui/api/plan.ts
import { createHash as createHash4, randomBytes as randomBytes3 } from "crypto";
import fs29 from "fs";
import path26 from "path";
import YAML7 from "yaml";
import { z as z3 } from "zod";
var CREDENTIAL = /\b(contrase(?:ñ|n)a|password|passwd|clave|token|secret|api[ _-]?key|pwd)\b\s*[:=]\s*(?=\S*[\d!@#$%^&*_])\S{4,}/i;
var looksLikeCredential = (value) => CREDENTIAL.test(value) || value.split(/\s+/).some(valueLooksSecret);
var SERVICE_HINTS = [
  [/^(SMTP|MAIL|SENDGRID|RESEND|MAILGUN|POSTMARK)/i, "Correo saliente"],
  [/(OPENAI|ANTHROPIC|GEMINI|GROQ|MISTRAL|OPENROUTER|ELEVENLABS|DEEPGRAM)/i, "Proveedor de inteligencia artificial"],
  [/(MAPBOX|GOOGLE_MAPS|MAPS_API|MAPTILER)/i, "Mapas"],
  [/(^S3_|^R2_|CLOUDINARY|AWS_BUCKET|_BUCKET$)/i, "Almacenamiento de archivos"],
  [/(STRIPE|PAYPAL|MERCADOPAGO|CULQI|NIUBIZ)/i, "Pasarela de pagos"],
  [/(TWILIO|WHATSAPP|SMS_)/i, "Mensajer\xEDa (SMS o WhatsApp)"],
  [/(FIREBASE|^FCM_)/i, "Firebase (notificaciones o autenticaci\xF3n)"],
  [/SENTRY/i, "Monitoreo de errores"]
];
var SKIP = /* @__PURE__ */ new Set(["node_modules", ".git", "dist", "build", "docs", ".gradle", "vendor", "target"]);
function repoHints(repoDir) {
  const found = { docker: false, mobile: false };
  const walk2 = (dir, depth) => {
    let entries;
    try {
      entries = fs29.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (e.isDirectory()) {
        if (depth < 3 && !SKIP.has(e.name)) walk2(path26.join(dir, e.name), depth + 1);
      } else if (/^(docker-)?compose[\w.-]*\.ya?ml$|^Dockerfile/i.test(e.name)) found.docker = true;
      else if (e.name === "AndroidManifest.xml") found.mobile = true;
    }
  };
  walk2(repoDir, 0);
  return found;
}
var sourceOf = (pkg) => {
  const d = pkg.manifest?.delivery;
  return { internal: d?.internal, plan: d?.plan, contacts: d?.contacts, environments: d?.environments };
};
function read(configPath) {
  const buf = fs29.readFileSync(configPath);
  return { content: buf.toString("utf8"), etag: createHash4("sha256").update(buf).digest("hex") };
}
var writtenDocs = (pkg) => new Set(pkg.documents.filter((d) => !looksLikeTemplate(d.dir, documentKind(d))).map((d) => d.type));
function responseOf(pkg, etag) {
  const source = sourceOf(pkg);
  const written = writtenDocs(pkg);
  const repoDir = path26.resolve(pkg.dir, pkg.manifest?.delivery.source?.repo ?? "../..");
  let env = [];
  try {
    env = loadFactsData(pkg.dir)?.env.map((e) => e.name) ?? [];
  } catch {
  }
  const contact = supportContact(source.contacts);
  const temporary = temporaryEnvironment(source.environments);
  return {
    etag,
    plan: source.plan ?? {},
    parts: Object.fromEntries(
      PLAN_PARTS.map((part) => {
        const documents = pkg.documents.filter((d) => PART_DOCUMENTS[part].includes(documentKind(d))).map((d) => ({ type: d.type, title: d.title, written: written.has(d.type) }));
        const skipped = source.internal && (part === "temporary" || part === "handover" || part === "acceptance" && !pkg.documents.some((d) => d.type === "pruebas-aceptacion"));
        return [part, skipped ? { state: "decided", missing: [], documents, skipped: true } : { ...partStatus(part, source), documents }];
      })
    ),
    supportContact: contact ? { name: contact.name, phone: contact.phone ?? "", email: contact.email ?? "" } : null,
    temporaryUrl: temporary?.url ?? null,
    hints: repoHints(repoDir),
    suggestedAccounts: [...new Set(SERVICE_HINTS.filter(([re]) => env.some((name) => re.test(name))).map(([, label]) => label))],
    roles: (pkg.manifest?.app.roles ?? []).map((r) => r.name ?? r.id)
  };
}
function getPlanResponse(pkg) {
  const { etag } = read(pkg.configPath);
  return { status: 200, etag, body: responseOf(pkg, etag) };
}
var short = z3.string().max(200).optional();
var long = z3.string().max(600).optional();
var answer = (shape) => z3.union([z3.literal("unknown"), shape]);
var VALUES = {
  destination: answer(z3.object({ type: z3.enum(DESTINATIONS), service: short, system: short, domain: short, https: short, operator: short, distribution: short }).strict()),
  temporary: answer(z3.union([z3.literal("none"), z3.object({ platform: short, url: short, until: short, moveData: z3.enum(["yes", "no", ""]).optional() }).strict()])),
  handover: answer(z3.enum(["source", "running", "both"])),
  accounts: answer(z3.union([z3.literal("none"), z3.array(z3.object({ service: z3.string().max(200), owner: short, payer: short }).strict()).max(40)])),
  support: answer(
    z3.object({ duration: short, start: short, covered: long, excluded: long, hours: short, response: short, contact: z3.object({ name: short, phone: short, email: short }).strict().optional() }).strict()
  ),
  acceptance: answer(z3.object({ testers: z3.array(z3.object({ name: z3.string().max(200), role: short }).strict()).max(40).optional(), where: short, from: short, to: short }).strict())
};
var updateSchema = z3.object({ part: z3.enum(PLAN_PARTS), value: z3.unknown() }).strict();
function clean(value) {
  if (typeof value === "string") return value.trim() || void 0;
  if (Array.isArray(value)) return value.map(clean).filter((v) => typeof v === "object" && v !== null && ("service" in v || "name" in v));
  if (value && typeof value === "object") {
    const entries = Object.entries(value).map(([k, v]) => [k, clean(v)]).filter(([, v]) => v !== void 0);
    return entries.length ? Object.fromEntries(entries) : void 0;
  }
  return value;
}
function textsOf(value) {
  if (typeof value === "string") return [value];
  return value && typeof value === "object" ? Object.values(value).flatMap(textsOf) : [];
}
var isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && (/* @__PURE__ */ new Date(`${v}T00:00:00Z`)).toISOString().startsWith(v);
function putEntry(content, list, index, current, value) {
  const doc = YAML7.parseDocument(content);
  const length = (doc.toJS()?.delivery?.[list] ?? []).length;
  if (value === void 0) return index < 0 ? content : setYaml(content, ["delivery", list, index], void 0);
  const next = { ...current, ...value };
  for (const [k, v] of Object.entries(next)) if (v === void 0) delete next[k];
  return setYaml(content, ["delivery", list, index < 0 ? length : index], next);
}
function patchPlanResponse(options) {
  const { pkg, repoDir, payload, ifMatchHeader } = options;
  const s = getStrings(pkg.config.locale).ui.plan;
  const fail = (message) => ({ status: 400, body: { error: message } });
  const { content, etag } = read(pkg.configPath);
  if (normalizeEtag(ifMatchHeader) !== etag) {
    return { status: 409, etag, body: { error: s.conflict, current: responseOf(pkg, etag), etag } };
  }
  const request = updateSchema.safeParse(payload);
  if (!request.success) return fail(s.invalid("part, value"));
  const { part } = request.data;
  if (request.data.value === null) return save(pkg, content, setYaml(content, ["delivery", "plan", part], void 0), () => []);
  const parsed = VALUES[part].safeParse(request.data.value);
  if (!parsed.success) return fail(s.invalid(part));
  const value = clean(parsed.data) ?? {};
  if (textsOf(value).some((t) => looksLikeCredential(t))) return fail(s.secret);
  if (textsOf(value).some((t) => /[\r\n]|<[^<>]*>|\[(?:por |TBD|TODO)|\{\{/i.test(t))) return fail(s.badText);
  const source = sourceOf(pkg);
  const contacts = source.contacts ?? [];
  const environments = source.environments ?? [];
  let next = content;
  let planValue = value;
  if (part === "temporary") {
    const current = temporaryEnvironment(environments);
    const index = current ? environments.indexOf(current) : -1;
    if (value === "none") {
      next = putEntry(next, "environments", index, current, void 0);
    } else if (value !== "unknown") {
      const { url, ...rest } = value ?? {};
      if (rest.until && !isDate(rest.until)) return fail(s.badDate(rest.until));
      planValue = rest;
      const same2 = url ? environments.find((e) => e.url === url) : void 0;
      const target = current ?? same2;
      const at = target ? environments.indexOf(target) : -1;
      if (url) next = putEntry(next, "environments", at, target, { name: target?.name ?? s.temporaryName, url, temporary: true });
      else next = putEntry(next, "environments", index, current, void 0);
    }
  }
  if (part === "support" && value !== "unknown") {
    const { contact, ...rest } = value ?? {};
    planValue = rest;
    const current = supportContact(contacts);
    if (contact) {
      if (!contact.name) return fail(s.contactName);
      const entry = { role: current?.role ?? s.supportRole, name: contact.name, phone: contact.phone, email: contact.email, support: true };
      next = putEntry(next, "contacts", current ? contacts.indexOf(current) : -1, current, entry);
    }
  }
  if (part === "acceptance" && value && value !== "unknown") {
    for (const date of [value.from, value.to]) if (date && !isDate(date)) return fail(s.badDate(date));
  }
  if (part === "accounts" && Array.isArray(value) && value.length === 0) planValue = void 0;
  next = setYaml(next, ["delivery", "plan", part], planValue);
  return save(pkg, content, next, (fresh) => part === "destination" ? askRevision(fresh, repoDir, source.plan?.destination, planValue) : []);
}
function save(pkg, content, next, revision) {
  const s = getStrings(pkg.config.locale).ui.plan;
  const fail = (message) => ({ status: 400, body: { error: message } });
  const valid = createManifestSchema(pkg.config.locale).safeParse(YAML7.parse(next));
  if (!valid.success) return fail(s.invalid(valid.error.issues.map((i) => i.path.join(".")).join(", ")));
  if (next !== content) {
    const tmp = `${pkg.configPath}.${process.pid}.${randomBytes3(6).toString("hex")}.tmp`;
    fs29.writeFileSync(tmp, next, "utf8");
    fs29.renameSync(tmp, pkg.configPath);
  }
  const written = read(pkg.configPath).etag;
  const fresh = loadPackage(pkg.dir);
  const revise = revision(fresh);
  return { status: 200, etag: written, body: { ...responseOf(fresh, written), revise } };
}
function askRevision(pkg, repoDir, before, after) {
  const typeOf = (d) => d && d !== "unknown" ? d.type : null;
  const to = typeOf(after);
  if (!to || typeOf(before) === to) return [];
  const locale = pkg.config.locale;
  const names = planWords(locale, pkg.manifest?.delivery.internal).destinations;
  const written = writtenDocs(pkg);
  const docs = pkg.documents.filter((d) => PART_DOCUMENTS.destination.includes(documentKind(d)) && written.has(d.type));
  const from = typeOf(before);
  const prompt = `${REVISE_PREFIX}: ${from ? names[from] : "sin decidir"} \u2192 ${names[to]}. Revisa este documento.`;
  for (const doc of docs) {
    for (const item of loadReviewFile(pkg.dir, locale, repoDir).items) {
      if (item.status === "open" && item.target.document === doc.type && item.prompt.startsWith(REVISE_PREFIX)) {
        updateReviewItem({ pkgDir: pkg.dir, id: item.id, status: "dismissed", locale, repoDir });
      }
    }
    addReviewItem({ pkgDir: pkg.dir, locale, repoDir, request: { kind: "edit-request", target: { document: doc.type, file: null, line: null, sha256: null }, prompt } });
  }
  return docs.map((d) => d.title);
}

// src/ui/api/delivery.ts
var PLACEHOLDERS = {
  codePrefix: "<PREFIJO>",
  "product.name": "<Nombre del sistema>",
  "product.version": "<1.0>",
  "client.organization": "<Nombre de la organizaci\xF3n>",
  "client.taxId": "<Identificador fiscal>",
  "client.address": "<Domicilio legal>",
  "client.representative.name": "<Nombre del representante>",
  "client.representative.role": "<Cargo>",
  "approver.name": "<Nombre de quien aprueba>",
  "approver.role": "<Cargo>",
  "provider.name": "<Equipo de entrega>",
  "dates.delivery": "<AAAA-MM-DD>",
  "dates.signature": "<AAAA-MM-DD>"
};
var DELIVERY_KEYS = Object.keys(PLACEHOLDERS);
var OPTIONAL = /* @__PURE__ */ new Set([
  "client.taxId",
  "client.address",
  "client.representative.name",
  "client.representative.role",
  "approver.name",
  "approver.role",
  "dates.signature"
]);
var CLIENT_ONLY = /^(client\.|approver\.|dates\.signature$)/;
var formField = (field) => {
  const key = field.replace(/^delivery\./, "");
  return Object.hasOwn(PLACEHOLDERS, key) ? key : field;
};
var pathOf = (key) => ["delivery", ...key.split(".")];
var isPlaceholder = (value) => /<[^<>]*>|\[(?:por |TBD|TODO)/i.test(value);
function read2(configPath) {
  const buf = fs30.readFileSync(configPath);
  return { content: buf.toString("utf8"), etag: createHash5("sha256").update(buf).digest("hex") };
}
var declaredAbsent = (doc) => doc.toJS()?.delivery?.notApplicable ?? [];
function responseOf2(content, etag) {
  const doc = YAML8.parseDocument(content);
  const notApplicable = declaredAbsent(doc);
  const internal = doc.getIn(["delivery", "internal"]) === true;
  return {
    etag,
    fields: DELIVERY_KEYS.filter((key) => !internal || !CLIENT_ONLY.test(key)).map((key) => {
      const raw = doc.getIn(pathOf(key));
      const text = raw === void 0 || raw === null ? "" : String(raw);
      const no = !text && notApplicable.includes(key);
      const missing = isPlaceholder(text) || !text && !no && OPTIONAL.has(key) && key !== "dates.signature";
      return { key, value: isPlaceholder(text) || !text ? null : text, missing, ...no ? { notApplicable: true } : {} };
    })
  };
}
function getDeliveryResponse(pkg) {
  const { content, etag } = read2(pkg.configPath);
  return { status: 200, etag, body: responseOf2(content, etag) };
}
var updateSchema2 = z4.object({ values: z4.partialRecord(z4.enum(DELIVERY_KEYS), z4.string().max(200).nullable()).default({}), notApplicable: z4.array(z4.enum(DELIVERY_KEYS)).optional() }).strict();
function isDate2(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = /* @__PURE__ */ new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}
function writeValues(content, values) {
  const doc = YAML8.parseDocument(content);
  const spans = [];
  const added = [];
  for (const [key, value] of values) {
    const node = doc.getIn(pathOf(key), true);
    if (isScalar2(node) && node.range && node.range[1] > node.range[0]) {
      spans.push({ start: node.range[0], end: node.range[1], text: JSON.stringify(value) });
    } else {
      added.push([key, value]);
    }
  }
  let next = content;
  for (const span of spans.sort((a, b) => b.start - a.start)) {
    next = next.slice(0, span.start) + span.text + next.slice(span.end);
  }
  if (added.length === 0) return next;
  const extended = YAML8.parseDocument(next);
  for (const [key, value] of added) {
    const scalar = extended.createNode(value);
    scalar.type = "QUOTE_DOUBLE";
    extended.setIn(pathOf(key), scalar);
    const name = [...pathOf(key).slice(0, -1), "name"];
    if (key.endsWith(".role") && !extended.hasIn(name)) extended.setIn(name, PLACEHOLDERS[key.replace(/role$/, "name")]);
  }
  const text = extended.toString({ lineWidth: 0 });
  return content.includes("\r\n") ? text.replace(/\r?\n/g, "\r\n") : text;
}
function removeKey(content, path41) {
  const doc = YAML8.parseDocument(content);
  const parent = doc.getIn(path41.slice(0, -1), true);
  if (!isMap4(parent)) return content;
  const pair = parent.items.find((i) => isScalar2(i.key) && i.key.value === path41[path41.length - 1]);
  if (!pair || !isScalar2(pair.key) || !pair.key.range) return content;
  const start = content.lastIndexOf("\n", pair.key.range[0]) + 1;
  if (parent.flow || content.slice(start, pair.key.range[0]).trim()) {
    doc.deleteIn(path41);
    const text = doc.toString({ lineWidth: 0 });
    return content.includes("\r\n") ? text.replace(/\r?\n/g, "\r\n") : text;
  }
  const value = pair.value;
  const last = content.slice(0, value?.range?.[1] ?? pair.key.range[1]).trimEnd().length;
  const newline = content.indexOf("\n", last);
  return content.slice(0, start) + (newline < 0 ? "" : content.slice(newline + 1));
}
function patchDeliveryResponse(options) {
  const { pkg, payload, ifMatchHeader } = options;
  const s = getStrings(pkg.config.locale).ui.deliveryData;
  const fail = (details) => ({ status: 400, body: { error: s.invalid(details) } });
  const { content, etag } = read2(pkg.configPath);
  if (normalizeEtag(ifMatchHeader) !== etag) {
    return { status: 409, etag, body: { error: s.conflict, current: responseOf2(content, etag), etag } };
  }
  const parsed = updateSchema2.safeParse(payload);
  if (!parsed.success) return fail(parsed.error.issues.map((i) => `${i.path.join(".") || "<root>"}: ${i.message}`).join("; "));
  const doc = YAML8.parseDocument(content);
  const values = [];
  for (const [key, raw] of Object.entries(parsed.data.values)) {
    if (raw === void 0) continue;
    const value = (raw ?? "").trim();
    if (!value) {
      if (doc.hasIn(pathOf(key))) values.push([key, PLACEHOLDERS[key]]);
      continue;
    }
    if (/[\r\n]/.test(value) || isPlaceholder(value)) return fail(s.badText);
    if (looksLikeCredential(value)) return fail(getStrings(pkg.config.locale).ui.plan.secret);
    if (key.startsWith("dates.") && !isDate2(value)) return fail(s.badDate(value));
    if (key === "codePrefix" && !/^[A-Z0-9]{2,6}$/.test(value)) return fail(s.badPrefix);
    values.push([key, value]);
  }
  let trimmed = content;
  for (const key of parsed.data.notApplicable ?? []) {
    if (!OPTIONAL.has(key)) return fail(s.required(key));
    const path41 = pathOf(key);
    trimmed = removeKey(trimmed, key.endsWith(".name") ? path41.slice(0, -1) : path41);
  }
  const before = declaredAbsent(doc);
  const written = new Set(values.filter(([key, v]) => v !== PLACEHOLDERS[key]).map(([key]) => key));
  const declared = [.../* @__PURE__ */ new Set([...before, ...parsed.data.notApplicable ?? []])].filter((k) => !written.has(k));
  let next = writeValues(trimmed, values);
  if (declared.join() !== before.join()) next = setYaml(next, ["delivery", "notApplicable"], declared.length ? declared : void 0);
  if (next === content) return { status: 200, etag, body: responseOf2(content, etag) };
  const valid = createManifestSchema(pkg.config.locale).safeParse(YAML8.parse(next));
  if (!valid.success) return fail(valid.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
  const tmp = `${pkg.configPath}.${process.pid}.${randomBytes4(6).toString("hex")}.tmp`;
  fs30.writeFileSync(tmp, next, "utf8");
  fs30.renameSync(tmp, pkg.configPath);
  const saved = read2(pkg.configPath).etag;
  return { status: 200, etag: saved, body: responseOf2(next, saved) };
}

// src/ui/api/acceptance.ts
import { randomBytes as randomBytes6 } from "crypto";
import fs32 from "fs";
import path28 from "path";
import YAML10, { isMap as isMap6, isSeq as isSeq5, YAMLMap as YAMLMap2, YAMLSeq } from "yaml";
import { z as z6 } from "zod";

// src/ui/api/findings.ts
import { execFile as execFile6 } from "child_process";
import { createHash as createHash6, randomBytes as randomBytes5 } from "crypto";
import fs31 from "fs";
import path27 from "path";
import { promisify as promisify4 } from "util";
import YAML9, { isMap as isMap5, isNode as isNode2, isSeq as isSeq4, LineCounter as LineCounter2, Scalar as Scalar2, YAMLMap } from "yaml";
import { z as z5 } from "zod";
var execFileAsync4 = promisify4(execFile6);
var GIT_TIMEOUT_MS2 = 1e4;
function isSafeGitRef2(ref) {
  const trimmed = ref.trim();
  return trimmed.length > 0 && !trimmed.startsWith("-") && !/\s/.test(trimmed);
}
async function runGit2(repoDir, args) {
  try {
    const { stdout } = await execFileAsync4("git", args, {
      cwd: repoDir,
      encoding: "utf8",
      timeout: GIT_TIMEOUT_MS2,
      windowsHide: true
    });
    return { ok: true, stdout: stdout.trim() };
  } catch (err) {
    const e = err;
    return { ok: false, code: e.code };
  }
}
async function resolveDeliveryGit(repoDir, deliveredCommit) {
  if (!deliveredCommit || !isSafeGitRef2(deliveredCommit)) {
    return { isGitRepo: false, deliveredFullSha: null };
  }
  if (!fs31.existsSync(repoDir) || !fs31.statSync(repoDir).isDirectory()) {
    return { isGitRepo: false, deliveredFullSha: null };
  }
  const inside = await runGit2(repoDir, ["rev-parse", "--is-inside-work-tree"]);
  if (!inside.ok || inside.stdout !== "true") {
    return { isGitRepo: false, deliveredFullSha: null };
  }
  const resolved = await runGit2(repoDir, ["rev-parse", "--verify", `${deliveredCommit}^{commit}`]);
  if (!resolved.ok || !resolved.stdout) {
    return { isGitRepo: true, deliveredFullSha: null };
  }
  return { isGitRepo: true, deliveredFullSha: resolved.stdout.toLowerCase() };
}
async function isFixCommitIncluded(repoDir, git, fixCommit) {
  if (!fixCommit || !git.isGitRepo || !git.deliveredFullSha) {
    return null;
  }
  if (!isSafeGitRef2(fixCommit)) {
    return false;
  }
  const exists2 = await runGit2(repoDir, ["cat-file", "-e", `${fixCommit}^{commit}`]);
  if (!exists2.ok) {
    return false;
  }
  const anc = await runGit2(repoDir, ["merge-base", "--is-ancestor", fixCommit, git.deliveredFullSha]);
  if (anc.ok) {
    return true;
  }
  return false;
}
function getLineForPath2(doc, lineCounter, yamlPath) {
  for (let len = yamlPath.length; len >= 0; len--) {
    const subPath = yamlPath.slice(0, len);
    const node = subPath.length === 0 ? doc.contents : doc.getIn(subPath, true);
    if (isNode2(node) && node.range) {
      return lineCounter.linePos(node.range[0]).line;
    }
  }
  return void 0;
}
function extractFindingIdLines(content) {
  const map = /* @__PURE__ */ new Map();
  try {
    const lineCounter = new LineCounter2();
    const doc = YAML9.parseDocument(content, { lineCounter });
    if (isSeq4(doc.contents)) {
      doc.contents.items.forEach((item, idx) => {
        if (isMap5(item)) {
          const id = item.get("id");
          if (typeof id === "string") {
            const line = getLineForPath2(doc, lineCounter, [idx, "id"]);
            if (line !== void 0) {
              map.set(id, line);
            }
          }
        }
      });
    }
  } catch {
  }
  return map;
}
async function toFindingView(f, lineNumbers, repoDir, git) {
  const fixCommit = f.fix?.commit ?? null;
  const fixIncluded = await isFixCommitIncluded(repoDir, git, fixCommit);
  return {
    id: f.id,
    title: f.title,
    severity: f.severity,
    status: f.status,
    area: f.where ?? null,
    description: null,
    fixCommit,
    fixIncluded,
    verified: f.verified ? { date: f.verified.date, method: f.verified.method } : null,
    note: f.note ?? null,
    line: lineNumbers.get(f.id) ?? null
  };
}
function writeFindingsAtomic(filePath, content) {
  const dir = path27.dirname(filePath);
  const tmpPath = path27.join(dir, `.findings.${process.pid}.${randomBytes5(6).toString("hex")}.tmp`);
  try {
    fs31.writeFileSync(tmpPath, content, "utf8");
    fs31.renameSync(tmpPath, filePath);
  } catch (err) {
    try {
      if (fs31.existsSync(tmpPath)) fs31.unlinkSync(tmpPath);
    } catch {
    }
    throw err;
  }
  return sha256Text(content);
}
function createFindingUpdateSchema(locale) {
  const v = getStrings(locale).findings.validation;
  return z5.object({
    status: z5.enum(FINDING_STATUSES).optional(),
    note: z5.string().nullable().optional(),
    fixCommit: z5.string({
      error: (issue) => issue.input === void 0 ? void 0 : v.commitMustBeQuoted
    }).nullable().optional()
  }).strict();
}
async function getFindingsResponse(pkg, repoDir) {
  const locale = pkg.config.locale;
  const findingsPath = path27.join(pkg.dir, FINDINGS_FILENAME);
  if (!fs31.existsSync(findingsPath)) {
    const body2 = { findings: [], etag: null };
    return { status: 200, body: body2 };
  }
  const buf = fs31.readFileSync(findingsPath);
  const etag = createHash6("sha256").update(buf).digest("hex");
  const content = buf.toString("utf8");
  let findings;
  try {
    findings = loadFindings(findingsPath, locale);
  } catch (err) {
    if (err instanceof FindingsError) {
      return { status: 400, body: { error: err.message } };
    }
    throw err;
  }
  const lineNumbers = extractFindingIdLines(content);
  const deliveredCommit = pkg.manifest?.delivery.source?.commit ?? null;
  const git = await resolveDeliveryGit(repoDir, deliveredCommit);
  const views = await Promise.all(
    findings.map((f) => toFindingView(f, lineNumbers, repoDir, git))
  );
  const body = { findings: views, etag };
  return { status: 200, etag, body };
}
async function patchFindingResponse(options) {
  const { pkg, repoDir, id, payload, ifMatchHeader } = options;
  const locale = pkg.config.locale;
  const ui = getStrings(locale).ui;
  const v = getStrings(locale).findings.validation;
  const findingsPath = path27.join(pkg.dir, FINDINGS_FILENAME);
  if (!fs31.existsSync(findingsPath)) {
    return { status: 404, body: { error: ui.findingsNotFound(id) } };
  }
  const buf = fs31.readFileSync(findingsPath);
  const currentEtag = createHash6("sha256").update(buf).digest("hex");
  const content = buf.toString("utf8");
  const deliveredCommit = pkg.manifest?.delivery.source?.commit ?? null;
  const git = await resolveDeliveryGit(repoDir, deliveredCommit);
  const normalizedIfMatch = normalizeEtag(ifMatchHeader);
  if (!normalizedIfMatch || normalizedIfMatch !== currentEtag) {
    let currentViews = [];
    try {
      const currentFindings = loadFindings(findingsPath, locale);
      const lineNumbers = extractFindingIdLines(content);
      currentViews = await Promise.all(
        currentFindings.map((f) => toFindingView(f, lineNumbers, repoDir, git))
      );
    } catch {
      currentViews = [];
    }
    const body = {
      error: ui.findingsConflict,
      current: currentViews,
      etag: currentEtag
    };
    return { status: 409, etag: currentEtag, body };
  }
  const parsedUpdate = createFindingUpdateSchema(locale).safeParse(payload);
  if (!parsedUpdate.success) {
    const details = parsedUpdate.error.issues.map((i) => `${i.path.join(".") || "<root>"}: ${i.message}`).join("; ");
    return { status: 400, body: { error: ui.findingsInvalidBody(details) } };
  }
  const update = parsedUpdate.data;
  const lineCounter = new LineCounter2();
  const doc = YAML9.parseDocument(content, { lineCounter });
  if (doc.errors.length > 0) {
    const first = doc.errors[0];
    const line = first.linePos?.[0]?.line;
    return {
      status: 400,
      body: { error: v.yamlParseError(first.message, line) }
    };
  }
  if (doc.contents === null) {
    return { status: 404, body: { error: ui.findingsNotFound(id) } };
  }
  if (!isSeq4(doc.contents)) {
    return { status: 400, body: { error: v.mustBeSequence } };
  }
  const idx = doc.contents.items.findIndex((_, i) => doc.getIn([i, "id"]) === id);
  if (idx === -1) {
    return { status: 404, body: { error: ui.findingsNotFound(id) } };
  }
  if (update.status !== void 0) {
    doc.setIn([idx, "status"], update.status);
  }
  if (update.note !== void 0) {
    if (update.note === null) {
      doc.deleteIn([idx, "note"]);
    } else {
      doc.setIn([idx, "note"], update.note);
    }
  }
  if (update.fixCommit !== void 0) {
    if (update.fixCommit === null) {
      if (doc.hasIn([idx, "fix"])) {
        doc.deleteIn([idx, "fix", "commit"]);
        const fixNode = doc.getIn([idx, "fix"], true);
        if (isMap5(fixNode) && fixNode.items.length === 0) {
          doc.deleteIn([idx, "fix"]);
        }
      }
    } else {
      const existingFix = doc.getIn([idx, "fix"], true);
      if (!isMap5(existingFix)) {
        doc.setIn([idx, "fix"], new YAMLMap());
      }
      const existingCommit = doc.getIn([idx, "fix", "commit"], true);
      const commitScalar = new Scalar2(update.fixCommit);
      commitScalar.type = Scalar2.QUOTE_DOUBLE;
      if (isNode2(existingCommit) && existingCommit.comment) {
        commitScalar.comment = existingCommit.comment;
      }
      doc.setIn([idx, "fix", "commit"], commitScalar);
    }
  }
  const updatedListRaw = doc.toJS();
  if (!Array.isArray(updatedListRaw)) {
    return { status: 400, body: { error: v.mustBeSequence } };
  }
  const validated = createFindingSchema(locale).safeParse(updatedListRaw[idx]);
  if (!validated.success) {
    const details = validated.error.issues.map((i) => `${i.path.join(".") || "<root>"}: ${i.message}`).join("; ");
    return { status: 400, body: { error: ui.findingsInvalidBody(details) } };
  }
  const nextContent = doc.toString({ lineWidth: 0 });
  const newEtag = writeFindingsAtomic(findingsPath, nextContent);
  const newLines = extractFindingIdLines(nextContent);
  const view = await toFindingView(validated.data, newLines, repoDir, git);
  return { status: 200, etag: newEtag, body: view };
}
var FindingAppendError = class extends Error {
};
function appendFinding(pkg, input) {
  const locale = pkg.config.locale;
  const v = getStrings(locale).findings.validation;
  const findingsPath = path27.join(pkg.dir, FINDINGS_FILENAME);
  let existing = [];
  let doc;
  if (fs31.existsSync(findingsPath)) {
    try {
      existing = loadFindings(findingsPath, locale);
    } catch (err) {
      throw new FindingAppendError(err instanceof Error ? err.message : String(err));
    }
    doc = YAML9.parseDocument(fs31.readFileSync(findingsPath, "utf8"));
  } else {
    doc = YAML9.parseDocument("");
  }
  let max = 0;
  for (const f of existing) {
    const m = /^H-(\d+)$/.exec(f.id);
    if (m) max = Math.max(max, Number(m[1]));
  }
  const id = `H-${String(max + 1).padStart(3, "0")}`;
  const finding = {
    id,
    title: input.title,
    severity: input.severity,
    where: input.where,
    found: { date: input.date, ...input.by ? { by: input.by } : {} },
    status: "open",
    ...input.note ? { note: input.note } : {}
  };
  const validated = createFindingSchema(locale).safeParse(finding);
  if (!validated.success) {
    throw new FindingAppendError(validated.error.issues.map((i) => `${i.path.join(".") || "<root>"}: ${i.message}`).join("; "));
  }
  if (!isSeq4(doc.contents)) {
    if (doc.contents !== null && doc.contents !== void 0) throw new FindingAppendError(v.mustBeSequence);
    doc.contents = new YAML9.YAMLSeq();
  } else if (doc.contents.items.length === 0) {
    doc.contents.flow = false;
  }
  doc.contents.add(doc.createNode(finding));
  const etag = writeFindingsAtomic(findingsPath, doc.toString({ lineWidth: 0 }));
  return { id, etag };
}

// src/ui/api/acceptance.ts
var ACCEPTANCE_DOC_TYPE = "pruebas-aceptacion";
function loadAcceptanceCases(pkg) {
  const doc = pkg.documents.find((d) => d.type === ACCEPTANCE_DOC_TYPE);
  if (!doc || pkg.mode !== "manifest") return [];
  const source = loadDocumentSource(doc.dir, doc.relDir);
  if (!source) return [];
  const locale = pkg.config.locale;
  const safe = (fn, fallback) => {
    try {
      return fn();
    } catch {
      return fallback;
    }
  };
  return prepareDocument(pkg, doc, source, {
    findings: safe(() => loadFindings(path28.join(pkg.dir, FINDINGS_FILENAME), locale), []),
    results: safe(() => loadAllResults(pkg.dir, locale), []),
    dependencies: null,
    schema: null,
    api: null,
    facts: null
  }).acceptanceCases;
}
function acceptanceCriterionMet(pkg) {
  try {
    const loaded = loadAcceptance(pkg.dir);
    return loaded.exists && buildAcceptanceView(loadAcceptanceCases(pkg), loaded.data).criterionMet;
  } catch {
    return false;
  }
}
function toResponse(defs, loaded, finalCheck) {
  const view = buildAcceptanceView(defs, loaded.data);
  return {
    available: defs.length > 0,
    cases: view.cases,
    observations: view.observations,
    totals: view.totals,
    criterionMet: view.criterionMet,
    etag: loaded.etag,
    finalCheck
  };
}
var errorBody = (error) => ({ error });
function getAcceptanceResponse(pkg, finalCheck) {
  let loaded;
  try {
    loaded = loadAcceptance(pkg.dir);
  } catch (err) {
    if (err instanceof AcceptanceError) return { status: 400, body: errorBody(err.message) };
    throw err;
  }
  const body = toResponse(loadAcceptanceCases(pkg), loaded, finalCheck);
  return { status: 200, ...loaded.etag ? { etag: loaded.etag } : {}, body };
}
function getTraceabilityResponse(pkg) {
  const matrix = buildTraceability(pkg);
  const available = matrix.hasFeatures && !matrix.isTemplate;
  const c = getStrings(pkg.config.locale).check;
  const isEs = pkg.config.locale === "es";
  const body = {
    available,
    features: available ? matrix.features.map((f) => ({
      id: f.id,
      feature: f.name,
      role: f.role,
      coverage: f.coverage,
      cases: f.cases.map((x) => ({ id: x.id, critical: x.critical, result: x.result })),
      manual: (f.manualRefs ?? []).map((r) => ({ anchor: r.anchor, heading: r.heading, missing: r.missing, ...r.document ? { document: r.document } : {} })),
      findings: f.findingIds
    })) : [],
    inconsistencies: available ? matrix.inconsistencies.map((inc) => {
      const fid = inc.featureId ?? "";
      const cid = inc.caseId ?? "";
      if (inc.kind === "case-missing") {
        return {
          kind: inc.kind,
          message: c.traceCaseMissing(fid, cid),
          fix: isEs ? `Agrega ${cid} a la secci\xF3n 5 de pruebas-aceptacion o qu\xEDtalo de ${fid}.` : `Add ${cid} to section 5 of pruebas-aceptacion or remove it from ${fid}.`
        };
      }
      if (inc.kind === "case-orphan") {
        return {
          kind: inc.kind,
          message: c.traceCaseOrphan(cid),
          fix: isEs ? `Lista ${cid} en una caracter\xEDstica CP-xx de la secci\xF3n 4.` : `List ${cid} under a CP-xx feature in section 4.`
        };
      }
      return {
        kind: inc.kind,
        message: c.traceInconsistent(cid, fid),
        fix: isEs ? `Alinea la columna Casos de ${fid} y la Trazabilidad de ${cid}.` : `Align the Cases column of ${fid} and the Traceability cell of ${cid}.`
      };
    }) : []
  };
  return { status: 200, body };
}
function writeAtomic(file, content) {
  const dir = path28.dirname(file);
  const tmp = path28.join(dir, `.acceptance.${process.pid}.${randomBytes6(6).toString("hex")}.tmp`);
  try {
    fs32.writeFileSync(tmp, content, "utf8");
    fs32.renameSync(tmp, file);
  } catch (err) {
    try {
      if (fs32.existsSync(tmp)) fs32.unlinkSync(tmp);
    } catch {
    }
    throw err;
  }
  return sha256Buffer(Buffer.from(content, "utf8"));
}
function ensureContainers(doc) {
  if (!isMap6(doc.contents)) doc.contents = new YAMLMap2();
  const cases = doc.get("cases", true);
  if (!isMap6(cases)) doc.set("cases", new YAMLMap2());
  else if (cases.items.length === 0) cases.flow = false;
  const observations = doc.get("observations", true);
  if (!isSeq5(observations)) doc.set("observations", new YAMLSeq());
  else if (observations.items.length === 0) observations.flow = false;
}
function prepareWrite(pkg, finalCheck, ifMatchHeader) {
  const ui = getStrings(pkg.config.locale).ui;
  let loaded;
  try {
    loaded = loadAcceptance(pkg.dir);
  } catch (err) {
    if (err instanceof AcceptanceError) return { ok: false, result: { status: 400, body: errorBody(err.message) } };
    throw err;
  }
  const defs = loadAcceptanceCases(pkg);
  if (loaded.exists) {
    const sent = normalizeEtag(ifMatchHeader);
    if (!sent || sent !== loaded.etag) {
      const body = { error: ui.acceptanceConflict, current: toResponse(defs, loaded, finalCheck), etag: loaded.etag ?? void 0 };
      return { ok: false, result: { status: 409, ...loaded.etag ? { etag: loaded.etag } : {}, body } };
    }
  }
  const doc = loaded.exists ? parseAcceptanceText(loaded.raw, acceptancePath(pkg.dir)).doc : YAML10.parseDocument("");
  ensureContainers(doc);
  return { ok: true, value: { pkg, defs, loaded, doc } };
}
function commit(w, finalCheck, status, changed = ["acceptance"]) {
  const ui = getStrings(w.pkg.config.locale).ui;
  const parsed = acceptanceFileSchema.safeParse(w.doc.toJS());
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join(".") || "<root>"}: ${i.message}`).join("; ");
    return { status: 400, body: errorBody(ui.acceptanceInvalidBody(details)) };
  }
  const content = w.doc.toString({ lineWidth: 0 });
  const etag = writeAtomic(acceptancePath(w.pkg.dir), content);
  const loaded = { exists: true, etag, raw: content, data: parsed.data };
  return { status, etag, body: toResponse(w.defs, loaded, finalCheck), changed };
}
var invalidBody = (pkg, error) => ({
  status: 400,
  body: errorBody(
    getStrings(pkg.config.locale).ui.acceptanceInvalidBody(error.issues.map((i) => `${i.path.join(".") || "<root>"}: ${i.message}`).join("; "))
  )
});
var optionalText = z6.string().nullable().optional();
var caseUpdateSchema = z6.object({
  result: z6.enum(["pending", "pass", "fail", "na"]).optional(),
  actual: optionalText,
  tester: optionalText,
  date: z6.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  evidence: optionalText
}).strict();
function setOrDelete(doc, yamlPath, value) {
  if (value === void 0) return;
  if (value === null || value.trim() === "") doc.deleteIn(yamlPath);
  else doc.setIn(yamlPath, value);
}
function patchCaseResponse(options) {
  const { pkg, id, payload, ifMatchHeader, finalCheck } = options;
  const ui = getStrings(pkg.config.locale).ui;
  const prep = prepareWrite(pkg, finalCheck, ifMatchHeader);
  if (!prep.ok) return prep.result;
  const w = prep.value;
  if (!w.defs.some((d) => d.id === id)) return { status: 404, body: errorBody(ui.acceptanceCaseNotFound(id)) };
  const parsed = caseUpdateSchema.safeParse(payload);
  if (!parsed.success) return invalidBody(pkg, parsed.error);
  const update = parsed.data;
  const at = (key) => ["cases", id, key];
  if (!isMap6(w.doc.getIn(["cases", id], true))) w.doc.setIn(["cases", id], new YAMLMap2());
  if (update.result !== void 0) {
    if (update.result === "pending") w.doc.deleteIn(at("result"));
    else w.doc.setIn(at("result"), update.result);
  }
  setOrDelete(w.doc, at("actual"), update.actual);
  setOrDelete(w.doc, at("tester"), update.tester);
  setOrDelete(w.doc, at("date"), update.date);
  setOrDelete(w.doc, at("evidence"), update.evidence);
  const record = w.doc.getIn(["cases", id], true);
  if (isMap6(record) && record.items.length === 0) w.doc.deleteIn(["cases", id]);
  return commit(w, finalCheck, 200);
}
var newObservationSchema = z6.object({
  caseId: z6.string().regex(/^PA-\d{3,}$/),
  description: z6.string().trim().min(1),
  severity: z6.enum(OBSERVATION_SEVERITIES),
  action: optionalText
}).strict();
var observationUpdateSchema = z6.object({
  status: z6.enum(OBSERVATION_STATUSES).optional(),
  action: optionalText,
  promote: z6.boolean().optional()
}).strict();
function postObservationResponse(options) {
  const { pkg, payload, ifMatchHeader, finalCheck } = options;
  const ui = getStrings(pkg.config.locale).ui;
  const prep = prepareWrite(pkg, finalCheck, ifMatchHeader);
  if (!prep.ok) return prep.result;
  const w = prep.value;
  const parsed = newObservationSchema.safeParse(payload);
  if (!parsed.success) return invalidBody(pkg, parsed.error);
  const input = parsed.data;
  if (!w.defs.some((d) => d.id === input.caseId)) return { status: 404, body: errorBody(ui.acceptanceCaseNotFound(input.caseId)) };
  let max = 0;
  for (const o of w.loaded.data.observations) max = Math.max(max, Number(/^OBS-(\d+)$/.exec(o.id)?.[1] ?? 0));
  const id = `OBS-${String(max + 1).padStart(3, "0")}`;
  const action = input.action?.trim();
  w.doc.addIn(
    ["observations"],
    w.doc.createNode({
      id,
      case: input.caseId,
      description: input.description,
      severity: input.severity,
      ...action ? { action } : {},
      status: "open"
    })
  );
  return commit(w, finalCheck, 201);
}
var localDate = (d = /* @__PURE__ */ new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
var FINDING_SEVERITY = { critical: "high", medium: "medium", low: "low" };
function patchObservationResponse(options) {
  const { pkg, id, payload, ifMatchHeader, finalCheck } = options;
  const ui = getStrings(pkg.config.locale).ui;
  const prep = prepareWrite(pkg, finalCheck, ifMatchHeader);
  if (!prep.ok) return prep.result;
  const w = prep.value;
  const idx = w.loaded.data.observations.findIndex((o) => o.id === id);
  if (idx === -1) return { status: 404, body: errorBody(ui.acceptanceObservationNotFound(id)) };
  const parsed = observationUpdateSchema.safeParse(payload);
  if (!parsed.success) return invalidBody(pkg, parsed.error);
  const update = parsed.data;
  const obs = w.loaded.data.observations[idx];
  let changed = ["acceptance"];
  if (update.promote) {
    if (obs.finding) return { status: 400, body: errorBody(ui.acceptanceAlreadyPromoted(id, obs.finding)) };
    const def = w.defs.find((d) => d.id === obs.case);
    const record = w.loaded.data.cases[obs.case];
    const action = update.action !== void 0 ? update.action?.trim() ?? null : obs.action ?? null;
    try {
      const appended = appendFinding(pkg, {
        title: obs.description.split(/\r?\n/)[0].slice(0, 120),
        severity: FINDING_SEVERITY[obs.severity],
        where: `${ACCEPTANCE_DOC_TYPE} ${obs.case}${def ? ` (${def.group})` : ""}`,
        date: localDate(),
        ...record?.tester ? { by: record.tester } : {},
        note: ui.acceptancePromotedNote(obs.id, obs.case, action || null)
      });
      w.doc.setIn(["observations", idx, "finding"], appended.id);
      changed = ["acceptance", "findings"];
    } catch (err) {
      if (err instanceof FindingAppendError) return { status: 400, body: errorBody(ui.acceptanceInvalidBody(err.message)) };
      throw err;
    }
  }
  if (update.status !== void 0) w.doc.setIn(["observations", idx, "status"], update.status);
  setOrDelete(w.doc, ["observations", idx, "action"], update.action);
  return commit(w, finalCheck, 200, changed);
}

// src/ui/api/asset.ts
import fs33 from "fs";
import path29 from "path";
var ASSET_MIME_TYPES = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".pdf": "application/pdf",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
};
var SVG_CSP_VALUE = "default-src 'none'; style-src 'unsafe-inline'";
function assetUrl(relPath) {
  return `/api/asset?path=${encodeURIComponent(relPath)}`;
}
function builtDocumentFiles(doc, mode) {
  const docxName = getDocumentOutputFilename(doc, mode);
  const pdfName2 = docxName.replace(/\.docx$/i, ".pdf");
  const urlOf = (name) => fs33.existsSync(path29.join(doc.dir, "dist", name)) ? assetUrl(`${doc.relDir}/dist/${name}`) : null;
  const images = listFlowImages(path29.join(doc.dir, "dist")).map((name) => ({
    name,
    url: assetUrl(`${doc.relDir}/dist/${FLOW_IMAGES_DIR}/${name}`)
  }));
  return {
    docxPath: path29.join(doc.dir, "dist", docxName),
    docxUrl: urlOf(docxName),
    pdfUrl: urlOf(pdfName2),
    ...images.length > 0 ? { images } : {}
  };
}
function attachmentDisposition(filePath) {
  const name = Buffer.from(path29.basename(filePath), "utf8").toString("utf8");
  const encoded = encodeURIComponent(name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return `attachment; filename*=UTF-8''${encoded}`;
}
function normalizeForCompare(p) {
  const resolved = path29.resolve(p);
  return process.platform === "win32" ? resolved.toLowerCase() : resolved;
}
function isInsideDir(rootDir, candidatePath) {
  const normRoot = normalizeForCompare(rootDir);
  const normCandidate = normalizeForCompare(candidatePath);
  if (normCandidate === normRoot) return true;
  const prefix = normRoot.endsWith(path29.sep) ? normRoot : `${normRoot}${path29.sep}`;
  return normCandidate.startsWith(prefix);
}
function isAbsoluteLike(rawPath) {
  return path29.isAbsolute(rawPath) || rawPath.startsWith("/") || rawPath.startsWith("\\") || /^[A-Za-z]:/.test(rawPath);
}
function resolvePackageAsset(packageDir, reqPath) {
  if (!reqPath || reqPath.includes("\0") || isAbsoluteLike(reqPath)) {
    return null;
  }
  const reqExt = path29.extname(reqPath).toLowerCase();
  if (!Object.prototype.hasOwnProperty.call(ASSET_MIME_TYPES, reqExt)) {
    return null;
  }
  let realPkg;
  try {
    realPkg = fs33.realpathSync.native(path29.resolve(packageDir));
  } catch {
    return null;
  }
  const candidate = path29.resolve(realPkg, reqPath);
  if (!isInsideDir(realPkg, candidate) || isDeniedSecretPath(reqPath)) {
    return null;
  }
  let realTarget;
  try {
    realTarget = fs33.realpathSync.native(candidate);
  } catch {
    return null;
  }
  if (!isInsideDir(realPkg, realTarget) || isDeniedSecretPath(realTarget)) {
    return null;
  }
  const targetExt = path29.extname(realTarget).toLowerCase();
  const contentType = ASSET_MIME_TYPES[targetExt];
  if (!contentType) {
    return null;
  }
  let stat;
  try {
    stat = fs33.statSync(realTarget);
  } catch {
    return null;
  }
  if (!stat.isFile()) {
    return null;
  }
  return {
    realPath: realTarget,
    contentType,
    isSvg: targetExt === ".svg",
    downloadOnly: targetExt === ".docx",
    size: stat.size
  };
}

// src/ui/api/data.ts
import { createHash as createHash7, randomBytes as randomBytes7 } from "crypto";
import fs34 from "fs";
import path30 from "path";
import YAML11, { isMap as isMap7, YAMLMap as YAMLMap3 } from "yaml";
import { z as z7 } from "zod";
var DEFAULT_PAGE_SIZE = 100;
var MAX_PAGE_SIZE = 500;
var VALID_KINDS = /* @__PURE__ */ new Set(["dependencies", "schema", "api"]);
var FIELD_BY_KIND = {
  dependencies: "purpose",
  schema: "description",
  api: "summary"
};
var NOTES_REL_BY_KIND = {
  dependencies: DEPENDENCIES_NOTES_REL_PATH,
  schema: SCHEMA_NOTES_REL_PATH,
  api: API_NOTES_REL_PATH
};
var notesUpdateSchema = z7.object({
  key: z7.string().min(1),
  field: z7.enum(["purpose", "description", "summary"]),
  value: z7.string().nullable()
}).strict();
var licenseUpdateSchema = z7.object({
  key: z7.string().min(1),
  license: z7.string().trim().min(1).max(500),
  source: z7.string().trim().min(1).max(2e3)
}).strict();
function parseNotesKind(raw) {
  return VALID_KINDS.has(raw) ? raw : null;
}
function readRawNotes(pkgDir, kind) {
  const filePath = path30.join(pkgDir, NOTES_REL_BY_KIND[kind]);
  if (!fs34.existsSync(filePath)) {
    return { filePath, exists: false, raw: "", etag: null };
  }
  const buf = fs34.readFileSync(filePath);
  return {
    filePath,
    exists: true,
    raw: buf.toString("utf8"),
    etag: createHash7("sha256").update(buf).digest("hex")
  };
}
function writeYamlAtomic(filePath, content) {
  const dir = path30.dirname(filePath);
  fs34.mkdirSync(dir, { recursive: true });
  const base = path30.basename(filePath, ".yaml");
  const tmpPath = path30.join(dir, `.${base}.${process.pid}.${randomBytes7(6).toString("hex")}.tmp`);
  try {
    fs34.writeFileSync(tmpPath, content, "utf8");
    fs34.renameSync(tmpPath, filePath);
  } catch (err) {
    try {
      if (fs34.existsSync(tmpPath)) fs34.unlinkSync(tmpPath);
    } catch {
    }
    throw err;
  }
  return sha256Text(content);
}
function buildDependencyRows(pkgDir, locale) {
  const data = loadDependenciesData(pkgDir, locale);
  if (!data) return [];
  const notes = loadDependenciesNotes(pkgDir, locale);
  const packages = applyLicenseOverrides(data.packages, notes.licenses);
  const rows = packages.map((p) => {
    const versionedKey = `${p.name}@${p.version}`;
    const key = Object.prototype.hasOwnProperty.call(notes.purposes, versionedKey) ? versionedKey : p.name;
    const purpose = lookupPackagePurpose(notes.purposes, p.name, p.version) ?? null;
    const license = p.license ?? null;
    return {
      key,
      name: p.name,
      version: p.version,
      ecosystem: p.ecosystem ?? null,
      scope: p.dev ? "dev" : "prod",
      direct: p.direct,
      license,
      noassertion: license === "NOASSERTION",
      purpose
    };
  });
  rows.sort((a, b) => {
    if (a.name !== b.name) return a.name.localeCompare(b.name);
    return a.version.localeCompare(b.version);
  });
  return rows;
}
function dependencyAttention(pkgDir, locale, q) {
  const data = loadDependenciesData(pkgDir, locale);
  if (!data) return { groups: [], needsPurpose: () => false };
  const packages = applyLicenseOverrides(data.packages, loadDependenciesNotes(pkgDir, locale).licenses);
  const skipped = new Set(
    packages.filter((p) => p.optional === true && p.installed === false).map((p) => `${p.name}@${p.version}`)
  );
  const groups = groupUnresolvedLicenses(packages).filter(
    (g) => !q || g.vendor.toLowerCase().includes(q) || g.packages.some((p) => p.toLowerCase().includes(q))
  );
  return {
    groups,
    // The license is handled by vendor above, so a row stays only for its missing purpose (as `check` counts it).
    needsPurpose: (r) => r.scope === "prod" && r.direct && !r.purpose && !skipped.has(`${r.name}@${r.version}`)
  };
}
function buildTableRows(pkgDir, locale) {
  const data = loadSchemaData(pkgDir, locale);
  if (!data) return [];
  const notes = loadSchemaNotes(pkgDir, locale);
  const multiSchema = hasMultipleSchemas(data);
  const rows = data.tables.map((t) => {
    const qName = qualifiedTableName(t);
    const bareAmbiguous = resolveSchemaTable(data.tables, t.name).ambiguous === true;
    const key = Object.prototype.hasOwnProperty.call(notes.tables, qName) ? qName : !bareAmbiguous && Object.prototype.hasOwnProperty.call(notes.tables, t.name) ? t.name : multiSchema ? qName : t.name;
    const groupEntry = notes.groups.find(
      (g) => g.tables.some((ref) => ref === qName || !bareAmbiguous && ref === t.name)
    );
    const description = tableDescription(t, notes);
    return {
      key,
      name: displayTableName(t, multiSchema),
      group: groupEntry?.title ?? null,
      columns: t.columns.length,
      description,
      undocumented: !description
    };
  });
  rows.sort((a, b) => a.name.localeCompare(b.name));
  return rows;
}
function buildEndpointRows(pkgDir, locale) {
  const data = loadApiData(pkgDir, locale);
  if (!data) return [];
  const notes = loadApiNotes(pkgDir, locale);
  return data.operations.map((op) => ({
    key: operationKey(op),
    method: op.method,
    path: op.path,
    tag: op.tags[0] ?? null,
    summary: operationSummary(op, notes)
  }));
}
function parsePositiveIntParam(raw, fallback, paramName, locale) {
  if (raw === null || raw === "") {
    return { ok: true, value: fallback };
  }
  if (!/^\d+$/.test(raw) || Number(raw) < 1) {
    return { ok: false, error: getStrings(locale).ui.invalidQuery(paramName) };
  }
  return { ok: true, value: Number(raw) };
}
function getDataResponse(pkg, kindRaw, searchParams) {
  const locale = pkg.config.locale;
  const kind = parseNotesKind(kindRaw);
  if (!kind) {
    return { status: 404, body: { error: getStrings(locale).ui.notFound } };
  }
  const pageParsed = parsePositiveIntParam(searchParams.get("page"), 1, "page", locale);
  if (!pageParsed.ok) {
    return { status: 400, body: { error: pageParsed.error } };
  }
  const sizeParsed = parsePositiveIntParam(
    searchParams.get("pageSize"),
    DEFAULT_PAGE_SIZE,
    "pageSize",
    locale
  );
  if (!sizeParsed.ok) {
    return { status: 400, body: { error: sizeParsed.error } };
  }
  const page = pageParsed.value;
  const pageSize = Math.min(MAX_PAGE_SIZE, sizeParsed.value);
  const q = (searchParams.get("q") ?? "").trim().toLowerCase();
  const attentionRaw = searchParams.get("attention");
  const attentionOnly = attentionRaw === "1" || attentionRaw === "true";
  const { etag: notesEtag } = readRawNotes(pkg.dir, kind);
  try {
    let rows;
    let licenseGroups;
    if (kind === "dependencies") {
      const attention = dependencyAttention(pkg.dir, locale, q);
      licenseGroups = attention.groups;
      let depRows = buildDependencyRows(pkg.dir, locale);
      if (q) depRows = depRows.filter((r) => r.name.toLowerCase().includes(q));
      if (attentionOnly) {
        depRows = depRows.filter(attention.needsPurpose);
      }
      rows = depRows;
    } else if (kind === "schema") {
      let tableRows = buildTableRows(pkg.dir, locale);
      if (q) tableRows = tableRows.filter((r) => r.name.toLowerCase().includes(q));
      if (attentionOnly) {
        tableRows = tableRows.filter((r) => r.undocumented || !r.description);
      }
      rows = tableRows;
    } else {
      let endpointRows = buildEndpointRows(pkg.dir, locale);
      if (q) {
        endpointRows = endpointRows.filter(
          (r) => r.path.toLowerCase().includes(q) || r.key.toLowerCase().includes(q)
        );
      }
      if (attentionOnly) {
        endpointRows = endpointRows.filter((r) => !r.summary);
      }
      rows = endpointRows;
    }
    const total = rows.length;
    const start = (page - 1) * pageSize;
    const pageRows = rows.slice(start, start + pageSize);
    const body = {
      total,
      page,
      pageSize,
      rows: pageRows,
      notesEtag,
      ...licenseGroups ? { licenseGroups } : {}
    };
    return { status: 200, ...notesEtag ? { etag: notesEtag } : {}, body };
  } catch (err) {
    return {
      status: 400,
      body: { error: err instanceof Error ? err.message : String(err) }
    };
  }
}
function keyExistsInData(pkgDir, kind, key, locale) {
  if (kind === "dependencies") {
    const data2 = loadDependenciesData(pkgDir, locale);
    if (!data2) return false;
    return data2.packages.some((p) => p.name === key || `${p.name}@${p.version}` === key);
  }
  if (kind === "schema") {
    const data2 = loadSchemaData(pkgDir, locale);
    if (!data2) return false;
    const resolved = resolveSchemaTable(data2.tables, key);
    return resolved.table !== null;
  }
  const data = loadApiData(pkgDir, locale);
  if (!data) return false;
  return data.operations.some((op) => operationKey(op) === key);
}
function licenseKeyMatches(pkgDir, key, locale) {
  const data = loadDependenciesData(pkgDir, locale);
  if (!data) return false;
  return data.packages.some(
    (p) => p.name === key || `${p.name}@${p.version}` === key || vendorOf(p).pattern === key && matchesPackagePattern(key, p.name)
  );
}
function ensureMapAt(doc, pathSegments) {
  if (!isMap7(doc.contents)) {
    doc.contents = new YAMLMap3();
  }
  for (let len = 1; len <= pathSegments.length; len++) {
    const sub = pathSegments.slice(0, len);
    const existing = doc.getIn(sub, true);
    if (!isMap7(existing)) {
      doc.setIn(sub, new YAMLMap3());
    }
  }
}
function deleteIfEmptyMap(doc, pathSegments) {
  const node = doc.getIn(pathSegments, true);
  if (isMap7(node) && node.items.length === 0) {
    doc.deleteIn(pathSegments);
  }
}
function patchNotesResponse(options) {
  const { pkg, kindRaw, payload, ifMatchHeader } = options;
  const locale = pkg.config.locale;
  const ui = getStrings(locale).ui;
  const kind = parseNotesKind(kindRaw);
  if (!kind) {
    return { status: 404, body: { error: ui.notFound } };
  }
  const isLicense = kind === "dependencies" && typeof payload === "object" && payload !== null && "license" in payload;
  const parsed = isLicense ? licenseUpdateSchema.safeParse(payload) : notesUpdateSchema.safeParse(payload);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join(".") || "<root>"}: ${i.message}`).join("; ");
    return { status: 400, body: { error: ui.notesInvalidBody(details) } };
  }
  const { key } = parsed.data;
  const license = "license" in parsed.data ? parsed.data : null;
  const { field, value } = "field" in parsed.data ? parsed.data : { field: null, value: null };
  if (!license && field !== FIELD_BY_KIND[kind]) {
    return {
      status: 400,
      body: {
        error: ui.notesInvalidBody(`field "${field}" is not valid for "${kind}"`)
      }
    };
  }
  const notesRel = NOTES_REL_BY_KIND[kind];
  const { filePath, exists: exists2, raw, etag: currentEtag } = readRawNotes(pkg.dir, kind);
  const normalizedIfMatch = normalizeEtag(ifMatchHeader);
  if (exists2) {
    if (!normalizedIfMatch || normalizedIfMatch !== currentEtag) {
      let current = void 0;
      try {
        current = kind === "dependencies" ? loadDependenciesNotes(pkg.dir, locale) : kind === "schema" ? loadSchemaNotes(pkg.dir, locale) : loadApiNotes(pkg.dir, locale);
      } catch {
        current = void 0;
      }
      const body = {
        error: ui.notesConflict(notesRel),
        current,
        etag: currentEtag ?? void 0
      };
      return { status: 409, ...currentEtag ? { etag: currentEtag } : {}, body };
    }
  } else if (normalizedIfMatch !== null && normalizedIfMatch !== "null" && normalizedIfMatch !== "*") {
    const body = {
      error: ui.notesConflict(notesRel),
      current: null
    };
    return { status: 409, body };
  }
  let keyValid = false;
  try {
    keyValid = license ? licenseKeyMatches(pkg.dir, key, locale) : keyExistsInData(pkg.dir, kind, key, locale);
  } catch (err) {
    return {
      status: 400,
      body: { error: err instanceof Error ? err.message : String(err) }
    };
  }
  if (!keyValid) {
    return { status: 400, body: { error: ui.notesUnknownKey(key) } };
  }
  const doc = raw.trim() ? YAML11.parseDocument(raw) : new YAML11.Document(new YAMLMap3());
  if (doc.errors.length > 0) {
    return {
      status: 400,
      body: {
        error: ui.notesInvalidBody(doc.errors.map((e) => e.message).join("; "))
      }
    };
  }
  if (doc.contents === null) {
    doc.contents = new YAMLMap3();
  }
  if (!isMap7(doc.contents)) {
    return {
      status: 400,
      body: { error: ui.notesInvalidBody("root must be a YAML mapping") }
    };
  }
  const shouldRemove = !license && (value === null || value.trim() === "");
  if (license) {
    ensureMapAt(doc, ["licenses"]);
    doc.setIn(["licenses", key], doc.createNode({ license: normalizeLicense(license.license), source: license.source }));
  } else if (kind === "dependencies") {
    if (shouldRemove) {
      if (isMap7(doc.get("purposes", true))) {
        doc.deleteIn(["purposes", key]);
      }
    } else {
      ensureMapAt(doc, ["purposes"]);
      doc.setIn(["purposes", key], value);
    }
  } else if (kind === "schema") {
    if (shouldRemove) {
      if (isMap7(doc.getIn(["tables", key], true))) {
        doc.deleteIn(["tables", key, "description"]);
        deleteIfEmptyMap(doc, ["tables", key]);
      }
    } else {
      ensureMapAt(doc, ["tables", key]);
      doc.setIn(["tables", key, "description"], value);
    }
  } else {
    if (shouldRemove) {
      if (isMap7(doc.getIn(["operations", key], true))) {
        doc.deleteIn(["operations", key, "summary"]);
        deleteIfEmptyMap(doc, ["operations", key]);
      }
    } else {
      ensureMapAt(doc, ["operations", key]);
      doc.setIn(["operations", key, "summary"], value);
    }
  }
  const js = doc.toJS() ?? {};
  const validated = kind === "dependencies" ? dependenciesNotesSchema.safeParse(js) : kind === "schema" ? schemaNotesSchema.safeParse(js) : apiNotesSchema.safeParse(js);
  if (!validated.success) {
    const details = validated.error.issues.map((i) => `${i.path.join(".") || "<root>"}: ${i.message}`).join("; ");
    return { status: 400, body: { error: ui.notesInvalidBody(details) } };
  }
  const newEtag = writeYamlAtomic(filePath, doc.toString({ lineWidth: 0 }));
  if (license) {
    try {
      if (pkg.manifest) refreshSbomExports(pkg.dir, pkg.manifest.delivery.product, locale);
    } catch {
    }
    return {
      status: 200,
      etag: newEtag,
      body: { key, license: normalizeLicense(license.license), source: license.source }
    };
  }
  let updatedRow = null;
  if (kind === "dependencies") {
    updatedRow = buildDependencyRows(pkg.dir, locale).find((r) => r.key === key) ?? null;
  } else if (kind === "schema") {
    updatedRow = buildTableRows(pkg.dir, locale).find((r) => r.key === key) ?? null;
  } else {
    updatedRow = buildEndpointRows(pkg.dir, locale).find((r) => r.key === key) ?? null;
  }
  return {
    status: 200,
    etag: newEtag,
    body: updatedRow ?? { key, field, value: shouldRemove ? null : value }
  };
}

// src/ui/api/document.ts
import fs36 from "fs";
import path32 from "path";

// src/ui/api/evidence.ts
import fs35 from "fs";
import path31 from "path";
import { imageSize } from "image-size";
var MAX_SOURCE_CHARS = 2e4;
var IMAGE_EXTENSIONS = /* @__PURE__ */ new Set([".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg"]);
function normalizeFsPath2(p) {
  const resolved = path31.resolve(p);
  return process.platform === "win32" ? resolved.toLowerCase() : resolved;
}
function listImageFilesRecursive(rootDir, relPrefix = "") {
  if (!fs35.existsSync(rootDir)) {
    return [];
  }
  let entries;
  try {
    entries = fs35.readdirSync(rootDir, { withFileTypes: true });
  } catch {
    return [];
  }
  const files = [];
  for (const entry of entries) {
    if (entry.name.startsWith(".")) continue;
    const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
    const full = path31.join(rootDir, entry.name);
    if (entry.isDirectory()) {
      files.push(...listImageFilesRecursive(full, rel));
    } else if (entry.isFile() && IMAGE_EXTENSIONS.has(path31.extname(entry.name).toLowerCase())) {
      files.push(rel);
    }
  }
  return files;
}
function readStaticAllowlist2(capturesDir) {
  const staticPath = path31.join(capturesDir, "static.txt");
  const allowed = /* @__PURE__ */ new Set();
  if (!fs35.existsSync(staticPath)) {
    return allowed;
  }
  const raw = fs35.readFileSync(staticPath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const withoutComment = line.replace(/#.*$/, "").trim();
    if (!withoutComment) continue;
    const normalized = withoutComment.replace(/\\/g, "/");
    allowed.add(normalized.toLowerCase());
    allowed.add(path31.posix.basename(normalized).toLowerCase());
  }
  return allowed;
}
function readImageDimensions(absPath) {
  try {
    const buf = fs35.readFileSync(absPath);
    const dims = imageSize(buf);
    return {
      width: typeof dims.width === "number" && Number.isFinite(dims.width) ? dims.width : null,
      height: typeof dims.height === "number" && Number.isFinite(dims.height) ? dims.height : null
    };
  } catch {
    return { width: null, height: null };
  }
}
function readDiagramText(pkgDir, absSource) {
  try {
    const realPkg = fs35.realpathSync.native(pkgDir);
    const real = fs35.realpathSync.native(absSource);
    const rel = path31.relative(realPkg, real);
    if (!rel || rel.startsWith("..") || path31.isAbsolute(rel) || isDeniedSecretPath(real)) return null;
    return fs35.readFileSync(real, "utf8").slice(0, MAX_SOURCE_CHARS);
  } catch {
    return null;
  }
}
function readMarkdown(pkg, doc, source) {
  if (!source.markdown.includes("{{")) return source.markdown;
  try {
    const findings = loadFindings(path31.join(pkg.dir, FINDINGS_FILENAME), pkg.config.locale);
    const results = loadAllResults(pkg.dir, pkg.config.locale);
    return resolveVariables(source, buildVariableContext(pkg, doc, findings, results), pkg.config.locale).markdown;
  } catch {
    return source.markdown;
  }
}
async function buildEvidenceResponse(pkg) {
  const locale = pkg.config.locale;
  const referencedPaths = /* @__PURE__ */ new Set();
  const usages = /* @__PURE__ */ new Map();
  const addUsage = (absPath, usage) => {
    const key = normalizeFsPath2(absPath);
    usages.set(key, [...usages.get(key) ?? [], usage]);
  };
  const usedIn = (...absPaths) => {
    const found = /* @__PURE__ */ new Map();
    for (const abs of absPaths) {
      for (const u of usages.get(normalizeFsPath2(abs)) ?? []) found.set(`${u.document}\0${u.file}\0${u.line}`, u);
    }
    return [...found.values()];
  };
  if (pkg.config.brand.logo) {
    referencedPaths.add(normalizeFsPath2(path31.resolve(pkg.dir, pkg.config.brand.logo)));
  }
  for (const doc of pkg.documents) {
    const source = loadDocumentSource(doc.dir, doc.relDir);
    if (!source) continue;
    const parsed = parseManual(readMarkdown(pkg, doc, source));
    for (const block of parsed.blocks) {
      if (block.type !== "figure") continue;
      for (const img of block.images) {
        const resolvedImg = resolveFigureImagePath(doc.dir, img.path);
        referencedPaths.add(normalizeFsPath2(resolvedImg));
        const resolvedSrc = resolveFigureSourcePath(doc.dir, img.path);
        referencedPaths.add(normalizeFsPath2(resolvedSrc));
        const loc = source.mapLine(block.line);
        const caption = block.inlines.map((n) => n.text).join("").trim() || block.caption.trim() || null;
        const usage = { document: doc.type, file: loc.file, line: loc.line ?? block.line ?? 1, caption };
        addUsage(resolvedImg, usage);
        if (normalizeFsPath2(resolvedSrc) !== normalizeFsPath2(resolvedImg)) addUsage(resolvedSrc, usage);
        for (const capture of flowCaptures(resolvedSrc)) {
          referencedPaths.add(normalizeFsPath2(capture));
          addUsage(capture, usage);
        }
      }
    }
  }
  const items = [];
  for (const doc of [...pkg.documents, ...pkg.excluded]) {
    const assetsDir = path31.join(doc.dir, "assets");
    const capturesDir = path31.join(doc.dir, "captures");
    const hasCapturesDir = fs35.existsSync(capturesDir) && fs35.statSync(capturesDir).isDirectory();
    let recipeShotByLower = null;
    const staticAllowlist = hasCapturesDir ? readStaticAllowlist2(capturesDir) : /* @__PURE__ */ new Set();
    if (hasCapturesDir) {
      try {
        const shots = await listRecipeShots(doc.dir, locale);
        recipeShotByLower = /* @__PURE__ */ new Map();
        for (const shotName of shots) {
          recipeShotByLower.set(shotName.toLowerCase(), shotName);
        }
      } catch {
        recipeShotByLower = null;
      }
    }
    const matchedShots = /* @__PURE__ */ new Set();
    const docItems = [];
    for (const relAsset of listImageFilesRecursive(assetsDir).sort()) {
      const absAsset = path31.resolve(assetsDir, relAsset);
      const pkgRel = path31.relative(pkg.dir, absAsset).replace(/\\/g, "/");
      const normalizedRel = relAsset.replace(/\\/g, "/").toLowerCase();
      const base = path31.posix.basename(normalizedRel);
      const stem = path31.posix.basename(normalizedRel, path31.posix.extname(normalizedRel));
      const assetRelForStatic = `assets/${normalizedRel}`;
      const recipeMatch = recipeShotByLower ? recipeShotByLower.get(stem) ?? recipeShotByLower.get(base) ?? null : null;
      if (recipeMatch) {
        matchedShots.add(recipeMatch.toLowerCase());
      }
      const isStatic = staticAllowlist.has(base) || staticAllowlist.has(normalizedRel) || staticAllowlist.has(assetRelForStatic);
      const orphan = !referencedPaths.has(normalizeFsPath2(absAsset));
      const missingRecipe = hasCapturesDir && recipeShotByLower !== null && !orphan && !isDiagramSource(normalizedRel) && recipeMatch === null && !isStatic;
      const dims = readImageDimensions(absAsset);
      docItems.push({
        kind: "capture",
        document: doc.type,
        file: pkgRel,
        url: assetUrl(pkgRel),
        state: "fresh",
        source: recipeMatch,
        orphan,
        missingRecipe,
        width: dims.width,
        height: dims.height,
        usedIn: usedIn(absAsset),
        sourceFile: null,
        sourceText: null
      });
    }
    if (hasCapturesDir) {
      for (const relCap of listImageFilesRecursive(capturesDir).sort()) {
        const absCap = path31.resolve(capturesDir, relCap);
        const pkgRel = path31.relative(pkg.dir, absCap).replace(/\\/g, "/");
        const normalizedRel = relCap.replace(/\\/g, "/").toLowerCase();
        const base = path31.posix.basename(normalizedRel);
        const stem = path31.posix.basename(normalizedRel, path31.posix.extname(normalizedRel));
        const recipeMatch = recipeShotByLower ? recipeShotByLower.get(stem) ?? recipeShotByLower.get(base) ?? null : null;
        if (recipeMatch) {
          matchedShots.add(recipeMatch.toLowerCase());
        }
        const isStatic = staticAllowlist.has(base) || staticAllowlist.has(normalizedRel);
        const orphan = !referencedPaths.has(normalizeFsPath2(absCap));
        const missingRecipe = recipeShotByLower !== null && !orphan && !isDiagramSource(normalizedRel) && recipeMatch === null && !isStatic;
        const dims = readImageDimensions(absCap);
        docItems.push({
          kind: "capture",
          document: doc.type,
          file: pkgRel,
          url: assetUrl(pkgRel),
          state: "fresh",
          source: recipeMatch,
          orphan,
          missingRecipe,
          width: dims.width,
          height: dims.height,
          usedIn: usedIn(absCap),
          sourceFile: null,
          sourceText: null
        });
      }
    }
    if (recipeShotByLower) {
      for (const [lower, shotName] of recipeShotByLower) {
        if (matchedShots.has(lower)) continue;
        const expectedAbs = path31.resolve(assetsDir, `${shotName}.png`);
        const pkgRel = path31.relative(pkg.dir, expectedAbs).replace(/\\/g, "/");
        const orphan = !referencedPaths.has(normalizeFsPath2(expectedAbs));
        docItems.push({
          kind: "capture",
          document: doc.type,
          file: pkgRel,
          url: assetUrl(pkgRel),
          state: "missing",
          source: shotName,
          orphan,
          missingRecipe: false,
          width: null,
          height: null,
          usedIn: usedIn(expectedAbs),
          sourceFile: null,
          sourceText: null
        });
      }
    }
    for (const absSource of listDiagramSourcesInDir(doc.dir)) {
      const pngAbs = diagramPngPath(absSource, variantOf(doc));
      const state = diagramState(absSource, variantOf(doc));
      const pkgRel = path31.relative(pkg.dir, pngAbs).replace(/\\/g, "/");
      const sourceRel = path31.relative(pkg.dir, absSource).replace(/\\/g, "/");
      const orphan = !referencedPaths.has(normalizeFsPath2(absSource)) && !referencedPaths.has(normalizeFsPath2(pngAbs));
      const dims = state === "missing" ? { width: null, height: null } : readImageDimensions(pngAbs);
      const sourceText = readDiagramText(pkg.dir, absSource);
      docItems.push({
        kind: "diagram",
        document: doc.type,
        file: pkgRel,
        url: assetUrl(pkgRel),
        state,
        source: sourceRel,
        orphan,
        missingRecipe: false,
        width: dims.width,
        height: dims.height,
        usedIn: usedIn(absSource, pngAbs),
        sourceFile: sourceText === null ? null : sourceRel,
        sourceText
      });
    }
    docItems.sort((a, b) => {
      if (a.kind !== b.kind) return a.kind < b.kind ? -1 : 1;
      return a.file < b.file ? -1 : a.file > b.file ? 1 : 0;
    });
    items.push(...pkg.documents.includes(doc) ? docItems : docItems.filter((item) => item.usedIn.length > 0));
  }
  return { items };
}

// src/ui/contract.ts
var SOURCE_ATTR = "data-src";

// src/ui/api/document.ts
function escapeHtml2(value) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function safeHref(rawUrl) {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("#")) return trimmed;
  const schemeMatch = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(trimmed);
  if (schemeMatch) {
    const scheme = schemeMatch[1].toLowerCase();
    if (scheme === "http" || scheme === "https" || scheme === "mailto") {
      return trimmed;
    }
    return null;
  }
  if (trimmed.startsWith("//")) return null;
  return trimmed;
}
function renderInlines(inlines) {
  return inlines.map((node) => {
    switch (node.type) {
      case "text":
        return escapeHtml2(node.text);
      case "bold":
        return `<strong>${escapeHtml2(node.text)}</strong>`;
      case "italic":
        return `<em>${escapeHtml2(node.text)}</em>`;
      case "code": {
        let html = `<code>${escapeHtml2(node.text)}</code>`;
        if (node.italic) html = `<em>${html}</em>`;
        if (node.bold) html = `<strong>${html}</strong>`;
        return html;
      }
      case "link": {
        const href = safeHref(node.url);
        if (!href) return escapeHtml2(node.text);
        const isExternal = /^https?:\/\//i.test(href);
        const rel = isExternal ? ' rel="noopener noreferrer"' : "";
        return `<a href="${escapeHtml2(href)}"${rel}>${escapeHtml2(node.text)}</a>`;
      }
    }
  }).join("");
}
function slugifyAnchor(text) {
  const slug2 = text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return slug2 || "section";
}
function isInsidePkg(pkgDir, absPath) {
  const normPkg = process.platform === "win32" ? path32.resolve(pkgDir).toLowerCase() : path32.resolve(pkgDir);
  const normAbs = process.platform === "win32" ? path32.resolve(absPath).toLowerCase() : path32.resolve(absPath);
  const prefix = normPkg.endsWith(path32.sep) ? normPkg : `${normPkg}${path32.sep}`;
  return normAbs === normPkg || normAbs.startsWith(prefix);
}
function figureAssetUrl(pkg, doc, imgPath) {
  const abs = resolveFigureImagePath(doc.dir, imgPath, variantOf(doc));
  if (!isInsidePkg(pkg.dir, abs)) return null;
  const rel = path32.relative(pkg.dir, abs).replace(/\\/g, "/");
  if (!rel || rel.startsWith("..") || path32.isAbsolute(rel)) return null;
  return assetUrl(rel);
}
var MAX_FIGURE_HEIGHT = 620;
function sizeAttrs(abs) {
  const { width, height } = readImageDimensions(abs);
  if (!width || !height) return "";
  const scale = Math.min(1, MAX_FIGURE_HEIGHT / height);
  return ` width="${Math.round(width * scale)}" height="${Math.round(height * scale)}"`;
}
function srcAttr(source, line) {
  if (line === void 0 || line < 1) return "";
  const loc = source.mapLine(line);
  const file = loc.file.replace(/\\/g, "/");
  const lineNum = loc.line ?? line;
  if (!file || lineNum < 1) return "";
  return ` ${SOURCE_ATTR}="${escapeHtml2(`${file}:${lineNum}`)}"`;
}
function renderFigureInner(pkg, doc, source, block) {
  const imgs = block.images.map((img) => {
    const url = figureAssetUrl(pkg, doc, img.path);
    if (!url) return "";
    return `<img src="${escapeHtml2(url)}" alt="${escapeHtml2(block.caption)}"${sizeAttrs(resolveFigureImagePath(doc.dir, img.path, variantOf(doc)))} loading="lazy" />`;
  }).filter(Boolean).join("");
  const captionHtml = block.inlines.length > 0 ? `<figcaption>${renderInlines(block.inlines)}</figcaption>` : "";
  return `<figure${srcAttr(source, block.line)}>${imgs}${captionHtml}</figure>`;
}
function renderBlocksToHtml(blocks, pkg, doc, source) {
  const outline = [];
  const usedAnchors = /* @__PURE__ */ new Set();
  const parts = [];
  const uniqueAnchor = (preferred) => {
    const base = preferred || "section";
    if (!usedAnchors.has(base)) {
      usedAnchors.add(base);
      return base;
    }
    let n = 2;
    while (usedAnchors.has(`${base}-${n}`)) n++;
    const next = `${base}-${n}`;
    usedAnchors.add(next);
    return next;
  };
  let i = 0;
  while (i < blocks.length) {
    const block = blocks[i];
    if (block.type === "heading") {
      const anchor = uniqueAnchor(block.anchor || slugifyAnchor(block.text));
      outline.push({ level: block.level, text: block.text, anchor });
      parts.push(
        `<h${block.level} id="${escapeHtml2(anchor)}"${srcAttr(source, block.line)}>${escapeHtml2(block.text)}</h${block.level}>`
      );
      i++;
      continue;
    }
    if (block.type === "paragraph") {
      parts.push(`<p${srcAttr(source, block.line)}>${renderInlines(block.inlines)}</p>`);
      i++;
      continue;
    }
    if (block.type === "list_item") {
      const listBlocks = [];
      while (i < blocks.length && blocks[i].type === "list_item") {
        listBlocks.push(blocks[i]);
        i++;
      }
      let out = "";
      let rootTag = null;
      let subTag = null;
      let hasOpenRootLi = false;
      const closeSub = () => {
        if (subTag) {
          out += `</${subTag}>`;
          subTag = null;
        }
      };
      const closeRootLi = () => {
        closeSub();
        if (hasOpenRootLi) {
          out += "</li>";
          hasOpenRootLi = false;
        }
      };
      const closeRoot = () => {
        closeRootLi();
        if (rootTag) {
          out += `</${rootTag}>`;
          rootTag = null;
        }
      };
      for (const item of listBlocks) {
        const tag = item.ordered ? "ol" : "ul";
        if (item.level === 0) {
          if (rootTag !== tag) {
            closeRoot();
            rootTag = tag;
            out += `<${rootTag}>`;
          } else {
            closeRootLi();
          }
          out += `<li${srcAttr(source, item.line)}>${renderInlines(item.inlines)}`;
          hasOpenRootLi = true;
        } else {
          if (!rootTag) {
            rootTag = tag;
            out += `<${rootTag}><li>`;
            hasOpenRootLi = true;
          }
          if (subTag !== tag) {
            closeSub();
            subTag = tag;
            out += `<${subTag}>`;
          }
          out += `<li${srcAttr(source, item.line)}>${renderInlines(item.inlines)}</li>`;
        }
      }
      closeRoot();
      parts.push(out);
      continue;
    }
    if (block.type === "code_block") {
      const safeLang = block.language?.replace(/[^A-Za-z0-9_+-]/g, "") ?? "";
      const langAttr = safeLang ? ` class="language-${escapeHtml2(safeLang)}"` : "";
      parts.push(
        `<pre${srcAttr(source, block.line)}><code${langAttr}>${escapeHtml2(block.lines.join("\n"))}</code></pre>`
      );
      i++;
      continue;
    }
    if (block.type === "table") {
      const captionHtml = block.captionInlines && block.captionInlines.length > 0 ? `<figcaption>${renderInlines(block.captionInlines)}</figcaption>` : block.caption ? `<figcaption>${escapeHtml2(block.caption)}</figcaption>` : "";
      const tableSrc = srcAttr(source, block.line);
      const headHtml = block.headers.map((cell) => `<th>${renderInlines(cell.inlines)}</th>`).join("");
      const bodyHtml = block.rows.map(
        (row, rIdx) => `<tr${srcAttr(source, block.rowLines?.[rIdx] ?? block.line)}>${row.map((cell) => `<td>${renderInlines(cell.inlines)}</td>`).join("")}</tr>`
      ).join("");
      parts.push(
        `<figure class="table-block"${tableSrc}>${captionHtml}<table><thead><tr${tableSrc}>${headHtml}</tr></thead><tbody>${bodyHtml}</tbody></table></figure>`
      );
      i++;
      continue;
    }
    if (block.type === "callout") {
      parts.push(
        `<aside class="callout callout-${escapeHtml2(block.kind)}"${srcAttr(source, block.line)}>${renderInlines(block.inlines)}</aside>`
      );
      i++;
      continue;
    }
    if (block.type === "figure") {
      if (block.rowId !== void 0) {
        const rowFigures = [];
        const rowId = block.rowId;
        while (i < blocks.length && blocks[i].type === "figure" && blocks[i].rowId === rowId) {
          rowFigures.push(blocks[i]);
          i++;
        }
        parts.push(
          `<div class="figure-row">${rowFigures.map((f) => renderFigureInner(pkg, doc, source, f)).join("")}</div>`
        );
        continue;
      }
      parts.push(renderFigureInner(pkg, doc, source, block));
      i++;
      continue;
    }
    if (block.type === "page_break") {
      parts.push('<hr class="page-break" />');
      i++;
      continue;
    }
    if (block.type === "list_of_figures" || block.type === "list_of_tables") {
      parts.push(
        `<p class="indice-generado"${srcAttr(source, block.line)}>Word genera este \xEDndice al compilar.</p>`
      );
      i++;
      continue;
    }
    i++;
  }
  return { html: parts.join("\n"), outline };
}
function safeLoad(fn, fallback) {
  try {
    return fn();
  } catch {
    return fallback;
  }
}
async function getDocumentResponse(pkg, docType, knownBuild) {
  const locale = pkg.config.locale;
  const ui = getStrings(locale).ui;
  const doc = pkg.documents.find((d) => d.type === docType);
  if (!doc) {
    return { status: 404, body: { error: ui.documentNotFound(docType) } };
  }
  const { docxPath: outPath, docxUrl, pdfUrl, images } = builtDocumentFiles(doc, pkg.mode);
  const source = loadDocumentSource(doc.dir, doc.relDir);
  if (!source) {
    const view2 = {
      type: doc.type,
      code: doc.code || null,
      title: doc.title,
      version: doc.version,
      status: doc.status,
      outline: [],
      html: "",
      lint: [],
      build: fs36.existsSync(outPath) ? "stale" : "missing",
      pdfUrl,
      docxUrl,
      ...images ? { images } : {}
    };
    return { status: 200, body: view2 };
  }
  const findings = pkg.mode === "manifest" ? safeLoad(() => loadFindings(path32.join(pkg.dir, FINDINGS_FILENAME), locale), []) : [];
  const results = pkg.mode === "manifest" ? safeLoad(() => loadAllResults(pkg.dir, locale), []) : [];
  const dependencies = pkg.mode === "manifest" ? safeLoad(() => loadDependenciesData(pkg.dir, locale), null) : null;
  const dependencyNotes = pkg.mode === "manifest" ? safeLoad(() => loadDependenciesNotes(pkg.dir, locale), void 0) : void 0;
  const schema = pkg.mode === "manifest" ? safeLoad(() => loadSchemaData(pkg.dir, locale), null) : null;
  const schemaNotes = pkg.mode === "manifest" ? safeLoad(() => loadSchemaNotes(pkg.dir, locale), void 0) : void 0;
  const api = pkg.mode === "manifest" ? safeLoad(() => loadApiData(pkg.dir, locale), null) : null;
  const apiNotes = pkg.mode === "manifest" ? safeLoad(() => loadApiNotes(pkg.dir, locale), void 0) : void 0;
  const prepared = prepareDocument(pkg, doc, source, {
    findings,
    results,
    dependencies,
    dependencyNotes,
    schema,
    schemaNotes,
    api,
    apiNotes
  });
  const lintResult = await lintManual({
    dir: pkg.dir,
    config: pkg.config,
    ast: prepared.parsed,
    markdownText: prepared.resolvedMarkdown,
    docRelDir: doc.relDir,
    sourceMap: source.sourceMap,
    configRelFile: pkg.configFile,
    docType: documentKind(doc)
  });
  const holes = collectManifestPlaceholders(pkg, "warning").map((i) => ({ field: i.field, placeholder: i.placeholder }));
  const forPerson = (origin) => origin ? { origin: origin.kind === "delivery" ? { ...origin, fields: origin.fields.map(formField) } : origin } : {};
  const lint = [
    ...coverGaps(pkg, prepared.parsed.cover, holes).map((field) => ({
      line: null,
      file: null,
      rule: "template-placeholder",
      severity: "warning",
      message: field,
      origin: { kind: "delivery", fields: [formField(field)], cover: true }
    })),
    ...prepared.varIssues.map((i) => ({
      line: i.line ?? null,
      file: i.file ?? null,
      rule: i.code,
      severity: "error",
      message: i.message
    })),
    ...prepared.blockIssues.map((i) => ({
      line: i.line ?? null,
      file: i.file ?? null,
      rule: i.code,
      severity: "error",
      message: i.message
    })),
    ...lintResult.errors.map((i) => ({
      line: i.line ?? null,
      file: i.file ?? null,
      rule: i.code,
      severity: "error",
      message: i.message
    })),
    ...lintResult.warnings.map((i) => ({
      line: i.line ?? null,
      file: i.file ?? null,
      rule: i.code,
      severity: "warning",
      message: i.message,
      ...forPerson(originOfWarning(pkg, i, holes))
    }))
  ];
  let build = "missing";
  let staleByData = false;
  const known = fs36.existsSync(outPath) ? await knownBuild?.() : void 0;
  if (known) {
    ({ build, staleByData = false } = known);
  } else if (fs36.existsSync(outPath)) {
    const normalCheck = await checkPackage({
      pkg,
      final: false,
      pkgData: {
        findings,
        results,
        dependencies,
        ...dependencyNotes ? { dependencyNotes } : {}
      }
    });
    const stale = normalCheck.issues.find((i) => i.area === doc.type && i.code === "doc-stale");
    build = stale ? "stale" : "fresh";
    staleByData = stale?.reason === "delivery";
  }
  const { html, outline } = renderBlocksToHtml(prepared.parsed.blocks, pkg, doc, source);
  const view = {
    type: doc.type,
    code: doc.code || null,
    title: doc.title,
    version: doc.version,
    status: doc.status,
    outline,
    html,
    lint,
    build,
    ...staleByData ? { staleByData } : {},
    pdfUrl,
    docxUrl,
    ...images ? { images } : {}
  };
  return { status: 200, body: view };
}

// src/ui/api/inclusion.ts
import { createHash as createHash8 } from "crypto";
import fs37 from "fs";
import { z as z8 } from "zod";
var etagOf = (file) => createHash8("sha256").update(fs37.readFileSync(file)).digest("hex");
function citations(doc) {
  const text = loadDocumentSource(doc.dir, doc.relDir)?.markdown.replace(/<!--[\s\S]*?-->/g, "") ?? "";
  return new Set([...text.matchAll(/\{\{\s*(?:docs\.|ref:)([\w-]+)[.#]/g)].map((m) => m[1]));
}
function listOf(pkg) {
  const cited = pkg.documents.map((d) => ({ title: d.title, types: citations(d), type: d.type }));
  const entry = (included) => (d) => ({
    type: d.type,
    title: d.title,
    code: d.code || null,
    included,
    citedBy: cited.filter((c) => c.type !== d.type && c.types.has(d.type)).map((c) => c.title),
    ...isUserManual(d) ? { view: d.view ?? "computer" } : {}
  });
  return { etag: etagOf(pkg.configPath), documents: [...pkg.documents.map(entry(true)), ...pkg.excluded.map(entry(false))] };
}
function getDocumentListResponse(pkg) {
  const body = listOf(pkg);
  return { status: 200, etag: body.etag, body };
}
async function patchDocumentResponse(options) {
  const { pkg, id, payload, ifMatchHeader } = options;
  const ui = getStrings(pkg.config.locale).ui;
  const etag = etagOf(pkg.configPath);
  if (normalizeEtag(ifMatchHeader) !== etag) {
    return { status: 409, etag, body: { error: ui.deliveryData.conflict, current: listOf(pkg), etag } };
  }
  if (payload && typeof payload === "object" && "view" in payload) return patchView(pkg, id, payload);
  const parsed = z8.object({ included: z8.boolean() }).strict().safeParse(payload);
  if (!parsed.success) return { status: 400, body: { error: ui.deliveryData.invalid("included") } };
  if (pkg.mode !== "manifest" || setDocumentIncluded(pkg.configPath, id, parsed.data.included) === "unknown") {
    return { status: 404, body: { error: ui.notFound } };
  }
  const body = listOf(loadPackage(pkg.dir));
  return { status: 200, etag: body.etag, body };
}
async function patchView(pkg, id, payload) {
  const ui = getStrings(pkg.config.locale).ui;
  const parsed = z8.object({ view: z8.enum(MANUAL_VIEWS) }).strict().safeParse(payload);
  if (!parsed.success) return { status: 400, body: { error: ui.deliveryData.invalid("view") } };
  const doc = [...pkg.documents, ...pkg.excluded].find((d) => d.type === id && isUserManual(d));
  if (pkg.mode !== "manifest" || !doc) return { status: 404, body: { error: ui.notFound } };
  const change = await viewChange(doc.dir, doc.view ?? "computer", parsed.data.view, pkg.config.locale);
  if (setManualFields(pkg.configPath, id, { view: parsed.data.view }) === "unknown") {
    return { status: 404, body: { error: ui.notFound } };
  }
  const body = { ...listOf(loadPackage(pkg.dir)), change };
  return { status: 200, etag: body.etag, body };
}

// src/ui/api/events.ts
import fs38 from "fs";
import path33 from "path";
var DEBOUNCE_MS = 300;
var POLL_INTERVAL_MS = 2e3;
var HEARTBEAT_MS = 25e3;
function mapPathToAreas(relPath) {
  const norm = relPath.replace(/\\/g, "/").replace(/^\.\//, "");
  if (!norm || norm.endsWith(".tmp") || /(?:^|\/)\.build(?:\/|$)/.test(norm)) {
    return [];
  }
  const lower = norm.toLowerCase();
  if (lower === "review.yaml") return ["review", "inbox"];
  if (lower === "findings.yaml") return ["findings", "state"];
  if (lower === "acceptance.yaml") return ["acceptance", "state", "inbox"];
  if (lower === "handover.yaml") return ["state", "inbox"];
  if (lower.startsWith("notes/")) return ["data", "state", "inbox"];
  if (lower.startsWith("documents/")) {
    if (/^documents\/[^/]+\/(?:assets|diagramas|captures)(?:\/|$)/.test(lower)) {
      return ["evidence", "state", "inbox"];
    }
    return ["state", "inbox"];
  }
  if (lower.startsWith("results/")) return ["results", "state"];
  if (lower.startsWith("data/")) return ["data", "state"];
  return ["state"];
}
function resolveGitDir(repoDir) {
  const dotGit = path33.join(repoDir, ".git");
  if (!fs38.existsSync(dotGit)) return null;
  try {
    const stat = fs38.statSync(dotGit);
    if (stat.isDirectory()) return dotGit;
    if (stat.isFile()) {
      const text = fs38.readFileSync(dotGit, "utf8");
      const match = /^gitdir:\s*(.+)$/m.exec(text);
      if (match) {
        const resolved = path33.resolve(repoDir, match[1].trim());
        if (fs38.existsSync(resolved) && fs38.statSync(resolved).isDirectory()) {
          return resolved;
        }
      }
    }
  } catch {
    return null;
  }
  return null;
}
function snapshotDir(rootDir) {
  const map = /* @__PURE__ */ new Map();
  const walk2 = (dir) => {
    let entries;
    try {
      entries = fs38.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.name.endsWith(".tmp") || entry.name === ".build") continue;
      const full = path33.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk2(full);
      } else if (entry.isFile()) {
        try {
          const stat = fs38.statSync(full);
          const rel = path33.relative(rootDir, full).replace(/\\/g, "/");
          map.set(rel, `${stat.mtimeMs}:${stat.size}`);
        } catch {
        }
      }
    }
  };
  walk2(rootDir);
  return map;
}
function createEventHub(packageDir, repoDir, options = {}) {
  const clients = /* @__PURE__ */ new Set();
  const watchers = [];
  let pollTimer = null;
  let packageWatcher = null;
  let debounceTimer = null;
  const pendingAreas = /* @__PURE__ */ new Set();
  let closed = false;
  const broadcast = (event) => {
    if (closed) return;
    const frame = `data: ${JSON.stringify(event)}

`;
    for (const res of [...clients]) {
      if (res.writableEnded || res.destroyed) {
        clients.delete(res);
        continue;
      }
      res.write(frame);
    }
  };
  const scheduleAreas = (areas) => {
    if (closed || areas.length === 0) return;
    for (const area of areas) pendingAreas.add(area);
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      if (pendingAreas.size === 0) return;
      const list = [...pendingAreas];
      pendingAreas.clear();
      options.onChanged?.(list);
      broadcast({ type: "changed", areas: list });
    }, DEBOUNCE_MS);
    debounceTimer.unref?.();
  };
  const startPollingPackage = () => {
    if (pollTimer || closed) return;
    let prev = snapshotDir(packageDir);
    pollTimer = setInterval(() => {
      if (closed) return;
      const next = snapshotDir(packageDir);
      const areas = /* @__PURE__ */ new Set();
      for (const [rel, sig] of next) {
        if (prev.get(rel) !== sig) {
          for (const a of mapPathToAreas(rel)) areas.add(a);
        }
      }
      for (const rel of prev.keys()) {
        if (!next.has(rel)) {
          for (const a of mapPathToAreas(rel)) areas.add(a);
        }
      }
      prev = next;
      if (areas.size > 0) scheduleAreas([...areas]);
    }, POLL_INTERVAL_MS);
    pollTimer.unref?.();
  };
  const watchPackage = () => {
    if (!fs38.existsSync(packageDir)) {
      startPollingPackage();
      return;
    }
    try {
      const watcher = fs38.watch(packageDir, { recursive: true }, (_event, filename) => {
        if (!filename) {
          scheduleAreas(["state", "inbox"]);
          return;
        }
        scheduleAreas(mapPathToAreas(String(filename)));
      });
      watcher.on("error", () => {
        watcher.close();
        startPollingPackage();
      });
      packageWatcher = watcher;
    } catch {
      startPollingPackage();
    }
  };
  const unwatchPackage = () => {
    try {
      packageWatcher?.close();
    } catch {
    }
    packageWatcher = null;
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  };
  const rewatchPackage = () => {
    if (closed) return;
    unwatchPackage();
    watchPackage();
  };
  watchPackage();
  const gitDir = resolveGitDir(repoDir);
  if (gitDir) {
    const headPath = path33.join(gitDir, "HEAD");
    if (fs38.existsSync(headPath)) {
      try {
        const w = fs38.watch(headPath, () => scheduleAreas(["state"]));
        w.on("error", () => w.close());
        watchers.push(w);
      } catch {
      }
    }
    const refsDir = path33.join(gitDir, "refs");
    if (fs38.existsSync(refsDir)) {
      try {
        const w = fs38.watch(refsDir, { recursive: true }, () => scheduleAreas(["state"]));
        w.on("error", () => w.close());
        watchers.push(w);
      } catch {
        try {
          const w = fs38.watch(refsDir, () => scheduleAreas(["state"]));
          w.on("error", () => w.close());
          watchers.push(w);
        } catch {
        }
      }
    }
  }
  const heartbeatTimer = setInterval(() => {
    if (closed) return;
    for (const res of [...clients]) {
      if (res.writableEnded || res.destroyed) {
        clients.delete(res);
        continue;
      }
      res.write(": heartbeat\n\n");
    }
  }, HEARTBEAT_MS);
  heartbeatTimer.unref?.();
  const subscribe = (req, res) => {
    if (closed) {
      res.end();
      return;
    }
    clients.add(res);
    res.write(": connected\n\n");
    const cleanup = () => {
      clients.delete(res);
    };
    req.on("close", cleanup);
    res.on("close", cleanup);
  };
  const emitChanged = (areas) => scheduleAreas(areas);
  const announce = (areas) => broadcast({ type: "changed", areas });
  const emitAction = (runId, name, state) => {
    broadcast({ type: "action", runId, name, state });
  };
  const close = () => {
    if (closed) return;
    closed = true;
    if (debounceTimer) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    unwatchPackage();
    clearInterval(heartbeatTimer);
    for (const w of watchers) {
      try {
        w.close();
      } catch {
      }
    }
    watchers.length = 0;
    for (const res of [...clients]) {
      try {
        if (!res.writableEnded) res.end();
      } catch {
      }
    }
    clients.clear();
  };
  return { subscribe, emitChanged, announce, emitAction, rewatchPackage, close };
}

// src/ui/api/results.ts
function getResultsResponse(pkg, repoDir) {
  const locale = pkg.config.locale;
  let results;
  try {
    results = loadAllResults(pkg.dir, locale);
  } catch (err) {
    if (err instanceof ResultsError) {
      return { status: 400, body: { error: err.message } };
    }
    throw err;
  }
  const deliveredCommit = pkg.manifest?.delivery.source?.commit ?? null;
  const suites = results.map((r) => {
    const matchesDelivery = deliveredCommit && r.commit ? sameCodeTree(repoDir, r.commit, deliveredCommit, pkg.dir) : null;
    return {
      name: r.name,
      runner: r.runner ?? null,
      commit: r.commit || null,
      dirty: r.dirty,
      matchesDelivery,
      command: r.command ?? null,
      total: r.total,
      passed: r.passed,
      failed: r.failed,
      skipped: r.skipped,
      errors: r.suiteErrors ?? 0,
      durationMs: r.durationMs ?? r.runDurationMs ?? null,
      recordedAt: r.importedAt || r.startedAt || null,
      failures: (r.failures ?? []).slice(0, MAX_STORED_FAILURES)
    };
  });
  const body = { suites };
  return { status: 200, body };
}

// src/ui/api/review.ts
import path34 from "path";
function getReviewResponse(pkgDir, locale, repoDir, document2) {
  try {
    const loaded = loadReviewFile(pkgDir, locale, repoDir);
    const filterDoc = document2?.trim();
    const items = filterDoc ? loaded.items.filter((i) => i.target.document === filterDoc) : loaded.items;
    return {
      status: 200,
      etag: loaded.etag,
      body: { items, etag: loaded.etag }
    };
  } catch (err) {
    if (err instanceof ReviewValidationError) {
      return { status: 400, body: { error: err.message } };
    }
    throw err;
  }
}
function postReviewResponse(options) {
  const { pkgDir, repoDir, locale, payload } = options;
  const ui = getStrings(locale).ui;
  const parsed = newReviewRequestSchema.safeParse(payload);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join(".") || "<root>"}: ${i.message}`).join("; ");
    return { status: 400, body: { error: ui.reviewInvalidBody(details) } };
  }
  const { decision, target } = parsed.data;
  if (decision || target.finding) {
    let open = false;
    try {
      open = loadFindings(path34.join(pkgDir, FINDINGS_FILENAME), locale).some((f) => f.id === target.finding && f.status === "open");
    } catch {
      open = false;
    }
    if (!decision || !open) return { status: 400, body: { error: ui.decisionNeedsOpenFinding } };
  }
  try {
    const result = addReviewItem({ pkgDir, request: parsed.data, locale, repoDir });
    return { status: 201, etag: result.etag, body: result.item };
  } catch (err) {
    if (err instanceof ReviewValidationError) {
      return { status: 400, body: { error: err.message } };
    }
    throw err;
  }
}
function patchReviewResponse(options) {
  const { pkgDir, repoDir, locale, id, payload, ifMatchHeader } = options;
  const ui = getStrings(locale).ui;
  const parsed = patchReviewRequestSchema.safeParse(payload);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join(".") || "<root>"}: ${i.message}`).join("; ");
    return { status: 400, body: { error: ui.reviewInvalidBody(details) } };
  }
  try {
    const result = updateReviewItem({
      pkgDir,
      repoDir,
      locale,
      id,
      status: parsed.data.status,
      ...parsed.data.resolution !== void 0 ? { resolution: parsed.data.resolution } : {},
      expectedEtag: ifMatchHeader ?? null,
      requireEtag: true
    });
    return { status: 200, etag: result.etag, body: result.item };
  } catch (err) {
    if (err instanceof ReviewConflictError) {
      const body = {
        error: err.message,
        current: err.current,
        etag: err.etag
      };
      return { status: 409, etag: err.etag, body };
    }
    if (err instanceof ReviewNotFoundError) {
      return { status: 404, body: { error: err.message } };
    }
    if (err instanceof ReviewValidationError) {
      return { status: 400, body: { error: err.message } };
    }
    throw err;
  }
}

// src/ui/api/inbox.ts
import { createHash as createHash9 } from "crypto";
import fs39 from "fs";
import path35 from "path";

// src/plan-questions.ts
var acceptance = (source) => source.plan?.acceptance && source.plan.acceptance !== "unknown" ? source.plan.acceptance : {};
var PHRASES = {
  "\xBFa qui\xE9n se contacta para pedir soporte? nombre, correo y tel\xE9fono": {
    part: "support",
    data: ["support.contact"],
    also: (s) => !!supportContact(s.contacts)?.email && !!supportContact(s.contacts)?.phone
  },
  "\xBFcu\xE1l es el horario de soporte y el plazo de respuesta?": { part: "support", data: ["support.hours", "support.response"] },
  "\xBFcu\xE1nto dura la garant\xEDa y desde qu\xE9 fecha se cuenta?": { part: "support", data: ["support.duration", "support.start"] },
  "\xBFqu\xE9 cubre la garant\xEDa y qu\xE9 queda fuera?": { part: "support", data: ["support.covered", "support.excluded"] },
  "\xBFen qu\xE9 fechas se ejecutar\xE1n las pruebas de aceptaci\xF3n? inicio y cierre": { part: "acceptance", data: ["acceptance.from"], also: (s) => !!acceptance(s).to },
  "\xBFen qu\xE9 equipo y direcci\xF3n web se har\xE1n las pruebas de aceptaci\xF3n?": { part: "acceptance", data: ["acceptance.where"] },
  // The destination does not record the memory of the server: offered, never taken as answered.
  "\xBFen qu\xE9 servidor se instalar\xE1 la aplicaci\xF3n en producci\xF3n? sistema operativo, memoria y direcci\xF3n web": { part: "destination", data: ["destination.type"], full: false }
};
var TESTER = /^¿quién probará la aplicación (?:como (.+)|sin iniciar sesión)\? nombre y cargo$/;
var normalize = (text) => text.replace(/^\[(?:por confirmar|to be confirmed):\s*/i, "").replace(/\]$/, "").replace(/\s+/g, " ").trim().toLowerCase();
function planQuestion(question, source) {
  const text = normalize(question);
  const tester = TESTER.exec(text);
  if (tester) {
    const role = tester[1] ?? "sin iniciar sesi\xF3n";
    return { part: "acceptance", full: true, answered: !!acceptance(source).testers?.some((t) => normalize(t.role ?? "").includes(role)) };
  }
  let entry = PHRASES[text];
  if (!entry) {
    for (const locale of ["es", "en"]) {
      const found = [getStrings(locale).plan.questions, planWords(locale, true).questions].flatMap((questions) => Object.entries(questions)).find(([, q]) => normalize(q) === text);
      if (found) entry = { part: found[0].split(".")[0], data: [found[0]] };
    }
  }
  if (!entry) return null;
  const { state, missing } = partStatus(entry.part, source);
  const full = entry.full !== false;
  const decided = (state === "decided" || state === "partial") && !entry.data.some((d) => missing.includes(d)) && (entry.also?.(source) ?? true);
  return { part: entry.part, full, answered: full && decided };
}

// src/ui/api/inbox.ts
var MAX_TITLE_LEN = 90;
var MAX_DETAIL_LEN = 200;
var HUMAN_CODES = /* @__PURE__ */ new Set([
  "open-question",
  "delivery-undecided",
  "plan-undecided",
  "manifest-placeholder",
  "deps-attention-license",
  "head-differs-from-delivered",
  "source-commit-missing",
  "blocker-finding-open",
  "acceptance-pending",
  "acceptance-critical-failed"
]);
var AGENT_CODES = /* @__PURE__ */ new Set([
  "unresolved-marker",
  "pending-verification",
  "template-placeholder",
  "deps-noassertion",
  "deps-missing-purpose",
  "deps-licenses-unread",
  "deps-notes-invalid",
  "schema-undescribed",
  "api-undescribed",
  "facts-uncertain",
  "data-dirty",
  "result-dirty",
  "result-commit-mismatch",
  "result-unverified-provenance",
  "result-invalid",
  "source-repo-not-git",
  "source-commit-not-found",
  "finding-fix-commit-missing",
  "finding-fix-commit-unknown",
  "finding-fix-not-in-delivery",
  "findings-invalid",
  "acceptance-invalid",
  "procedure-missing-block",
  "image-missing-recipe",
  "invalid-capture-recipe",
  "orphan-image",
  "missing-image",
  "broken-reference",
  "table-missing-caption",
  "heading-numbering",
  "variable-in-code",
  "missing-mandatory-chapter",
  "parse-warning",
  "unknown-finding-ref",
  "schema-note-stale",
  "api-note-stale",
  "review-open",
  "review-invalid"
]);
function stableId(owner, rule, file, groupedText) {
  return createHash9("sha256").update(`${owner}\0${rule}\0${file ?? ""}\0${groupedText}`, "utf8").digest("hex").slice(0, 12);
}
function parseKitAction(issue, locale, docTypes) {
  const labels = getStrings(locale).ui.actions;
  const fix = issue.fix?.trim();
  const isDoc = docTypes.has(issue.area);
  if (fix === "handover sync" || fix && fix.startsWith("handover sync (")) {
    return { name: "sync", args: [], label: labels.sync };
  }
  if (fix === "handover sync --force") {
    return { name: "sync", args: ["--force"], label: labels.syncForce };
  }
  if (fix === "handover build --all") {
    return isDoc ? { name: "build", args: [issue.area], label: labels.buildDoc(issue.area) } : { name: "build", args: ["--all"], label: labels.buildAll };
  }
  if (fix === "handover diagrams") {
    return { name: "diagrams", args: [], label: labels.diagrams };
  }
  if (fix === "handover check") {
    return { name: "check", args: [], label: labels.check };
  }
  if (fix === "handover lint") {
    return { name: "lint", args: isDoc ? [issue.area] : [], label: labels.lint };
  }
  if (fix === "handover extract facts") {
    return { name: "extract-facts", args: [], label: labels.extractFacts };
  }
  if (issue.code === "pdf-missing") {
    return isDoc ? { name: "build", args: [issue.area], label: labels.buildDoc(issue.area) } : { name: "build", args: ["--all"], label: labels.buildAll };
  }
  return void 0;
}
function isDeliveryKey(field) {
  return !!field && DELIVERY_KEYS.some((key) => `delivery.${key}` === field);
}
function classifyOwner(issue, action) {
  if (action) return "kit";
  if (HUMAN_CODES.has(issue.code)) return "human";
  if (AGENT_CODES.has(issue.code)) return "agent";
  return "agent";
}
function stripDocPrefix(message, docType) {
  const prefix = `[${docType}] `;
  return message.startsWith(prefix) ? message.slice(prefix.length) : message;
}
function extractMarkerToken(message) {
  const match = /: "(.+)"\. (?:Reemplácelo|Replace|Complételo|Resolve)/.exec(message);
  return match ? match[1] : null;
}
function truncateText(text, maxLen) {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, Math.max(1, maxLen - 1)).trimEnd()}\u2026`;
}
function truncateAroundMarker(text, marker, maxLen) {
  if (text.length <= maxLen) return text;
  if (!marker) return truncateText(text, maxLen);
  const idx = text.toLowerCase().indexOf(marker.toLowerCase());
  if (idx === -1 || idx + marker.length <= maxLen - 1) {
    return truncateText(text, maxLen);
  }
  const before = text.slice(0, idx);
  const boundary = Math.max(before.lastIndexOf(". "), before.lastIndexOf("; "), before.lastIndexOf(", "));
  const sentenceStart = boundary >= 0 ? boundary + 2 : 0;
  if (idx + marker.length - sentenceStart <= maxLen - 2) {
    const clause = text.slice(sentenceStart);
    const prefixDots = sentenceStart > 0 ? "\u2026" : "";
    return clause.length <= maxLen - prefixDots.length ? `${prefixDots}${clause}` : `${prefixDots}${clause.slice(0, maxLen - prefixDots.length - 1).trimEnd()}\u2026`;
  }
  const budget = Math.max(1, maxLen - 2);
  let start = Math.max(0, Math.min(text.length - budget, Math.floor(idx - (budget - marker.length) / 2)));
  if (start > 0) {
    const space = text.indexOf(" ", start);
    if (space !== -1 && space < idx) start = space + 1;
  }
  let end = Math.min(text.length, start + budget);
  if (end < text.length) {
    const space = text.lastIndexOf(" ", end);
    if (space > idx + marker.length) end = space;
  }
  const prefix = start > 0 ? "\u2026" : "";
  const suffix = end < text.length ? "\u2026" : "";
  return `${prefix}${text.slice(start, end).trim()}${suffix}`;
}
function cleanMarkerTitle(rawLine, marker) {
  let text = rawLine.replace(/\r?\n/g, " ").trim();
  if (text.startsWith("|")) {
    const inner = text.replace(/^\|+/, "").replace(/\|+$/, "");
    const cells = inner.split("|").map((cell) => cell.trim()).filter((cell) => cell.length > 0 && !/^:?-{3,}:?$/.test(cell));
    text = cells.join(", ");
  } else {
    text = text.replace(/^(?:\s*(?:>+\s*|[-*+]\s+|\d+[.)]\s+))+/, "");
  }
  text = text.replace(/\*\*/g, "").replace(/__/g, "").replace(/`/g, "").replace(/\s+/g, " ").trim();
  return truncateAroundMarker(text, marker, MAX_TITLE_LEN);
}
function splitLongMessage(issue, cleanMessage, locale) {
  if (issue.code === "deps-noassertion") {
    const periodIdx = cleanMessage.indexOf(". ");
    const title2 = truncateText(periodIdx >= 0 ? cleanMessage.slice(0, periodIdx) : cleanMessage, MAX_TITLE_LEN);
    const rest2 = periodIdx >= 0 ? cleanMessage.slice(periodIdx + 2).trim() : cleanMessage;
    return { title: title2, detail: rest2 ? truncateText(rest2.replace(/\s+/g, " "), MAX_DETAIL_LEN) : null };
  }
  const singleLine = cleanMessage.replace(/\r?\n+/g, " ").replace(/\s+/g, " ").trim();
  const hasNewline = /\r?\n/.test(cleanMessage);
  if (singleLine.length <= MAX_TITLE_LEN && !hasNewline) {
    return {
      title: singleLine,
      detail: issue.fix ? truncateText(redactCommand(issue.fix), MAX_DETAIL_LEN) : null
    };
  }
  const firstLine = cleanMessage.split(/\r?\n/)[0].trim();
  const sentenceMatch = /^(.+?[.!?])(?:\s+|$)/.exec(firstLine);
  const rawTitle = sentenceMatch ? sentenceMatch[1].trim() : firstLine;
  const title = truncateText(rawTitle.replace(/\s+/g, " "), MAX_TITLE_LEN);
  let rest = "";
  if (hasNewline) {
    const nlIdx = cleanMessage.search(/\r?\n/);
    const afterFirstLine = cleanMessage.slice(nlIdx).replace(/\s+/g, " ").trim();
    const afterSentence = sentenceMatch && firstLine.length > sentenceMatch[1].length ? firstLine.slice(sentenceMatch[1].length).trim() : "";
    rest = [afterSentence, afterFirstLine].filter(Boolean).join(" ");
  } else if (sentenceMatch) {
    rest = singleLine.slice(sentenceMatch[0].length).trim();
  } else {
    rest = singleLine;
  }
  if (!rest && issue.fix) {
    rest = redactCommand(issue.fix);
  }
  return {
    title,
    detail: rest ? truncateText(rest, MAX_DETAIL_LEN) : null
  };
}
function isInsidePkgDir(pkgDir, absPath) {
  const normRoot = process.platform === "win32" ? path35.resolve(pkgDir).toLowerCase() : path35.resolve(pkgDir);
  const normTarget = process.platform === "win32" ? path35.resolve(absPath).toLowerCase() : path35.resolve(absPath);
  const prefix = normRoot.endsWith(path35.sep) ? normRoot : `${normRoot}${path35.sep}`;
  return normTarget === normRoot || normTarget.startsWith(prefix);
}
function readPackageFileLines(pkgDir, relFile, cache) {
  if (!relFile) return null;
  if (cache.has(relFile)) return cache.get(relFile) ?? null;
  if (isDeniedSecretPath(relFile)) {
    cache.set(relFile, null);
    return null;
  }
  const candidate = path35.resolve(pkgDir, relFile);
  if (!isInsidePkgDir(pkgDir, candidate)) {
    cache.set(relFile, null);
    return null;
  }
  try {
    const realRoot2 = fs39.realpathSync.native(path35.resolve(pkgDir));
    const realTarget = fs39.realpathSync.native(candidate);
    if (!isInsidePkgDir(realRoot2, realTarget) || isDeniedSecretPath(realTarget)) {
      cache.set(relFile, null);
      return null;
    }
    const lines = fs39.readFileSync(realTarget, "utf8").split(/\r?\n/);
    cache.set(relFile, lines);
    return lines;
  } catch {
    cache.set(relFile, null);
    return null;
  }
}
function readExcerpt(pkgDir, relFile, line, cache) {
  if (!relFile || line === null || line < 1) return null;
  const cached2 = readPackageFileLines(pkgDir, relFile, cache);
  if (!cached2 || line > cached2.length) return null;
  return redactCommand(cached2[line - 1]);
}
function findOpenReviewId(item, openReviews) {
  for (const rev of openReviews) {
    if (rev.status !== "open") continue;
    if (item.rule === MARKER_CODES.question) {
      if (sameQuestion(rev.prompt, item.title)) return rev.id;
      continue;
    }
    if (item.excerpt && findMarkers(item.excerpt).some((m) => m.text && sameQuestion(m.text, rev.prompt))) continue;
    const sameFile = (rev.target.file ?? null) === (item.file ?? null);
    const sameLine = (rev.target.line ?? null) === (item.line ?? null);
    const sameDoc = (rev.target.document ?? null) === (item.document ?? null);
    if (item.file && item.line !== null && sameFile && sameLine && sameDoc) {
      return rev.id;
    }
    if (!item.file && sameDoc && rev.prompt === item.title) {
      return rev.id;
    }
  }
  return void 0;
}
function buildInboxFromCheck(pkg, checkResult, openReviews = []) {
  const locale = pkg.config.locale;
  const uiStrings = getStrings(locale).ui;
  const docTypes = new Set(pkg.documents.map((d) => d.type));
  const docTitles = new Map(pkg.documents.map((d) => [d.type, d.title]));
  const fileCache = /* @__PURE__ */ new Map();
  const items = [];
  const groupedMarkers = /* @__PURE__ */ new Map();
  const usedIds = /* @__PURE__ */ new Set();
  const reserveUniqueId = (baseId, disambiguator) => {
    if (!usedIds.has(baseId)) {
      usedIds.add(baseId);
      return baseId;
    }
    const alt = createHash9("sha256").update(`${baseId}\0${disambiguator}`, "utf8").digest("hex").slice(0, 12);
    if (!usedIds.has(alt)) {
      usedIds.add(alt);
      return alt;
    }
    let counter = 2;
    while (usedIds.has(`${baseId}-${counter}`)) counter += 1;
    const finalId = `${baseId}-${counter}`;
    usedIds.add(finalId);
    return finalId;
  };
  const isDeliveryData = (i) => (i.code === "manifest-placeholder" || i.code === "delivery-undecided") && isDeliveryKey(i.field);
  const deliveryData = checkResult.issues.filter(isDeliveryData);
  if (deliveryData.length > 0) {
    items.push({
      id: reserveUniqueId(stableId("human", "delivery-data", pkg.configFile, ""), ""),
      owner: "human",
      rule: "delivery-data",
      document: null,
      title: uiStrings.deliveryData.title,
      detail: uiStrings.deliveryData.missing(deliveryData.length),
      file: pkg.configFile,
      line: null,
      excerpt: null,
      occurrences: deliveryData.length
    });
  }
  const planParts = checkResult.issues.filter((i) => i.code === "plan-undecided").map((i) => i.field.slice("delivery.plan.".length));
  if (planParts.length > 0) {
    const names = planWords(locale, pkg.manifest?.delivery.internal).partNames;
    items.push({
      id: reserveUniqueId(stableId("human", "delivery-plan", pkg.configFile, ""), ""),
      owner: "human",
      rule: "delivery-plan",
      document: null,
      title: uiStrings.plan.title,
      detail: uiStrings.plan.missing(planParts.map((p) => names[p])),
      file: pkg.configFile,
      line: null,
      excerpt: null,
      occurrences: planParts.length
    });
  }
  let graves = 0;
  try {
    const decided = new Set(openReviews.filter((r) => r.decision).map((r) => r.target.finding));
    graves = loadFindings(path35.join(pkg.dir, FINDINGS_FILENAME), locale).filter((f) => f.status === "open" && f.severity === "high" && !decided.has(f.id)).length;
  } catch {
  }
  if (graves > 0) {
    items.push({
      id: reserveUniqueId(stableId("human", "high-findings", FINDINGS_FILENAME, ""), ""),
      owner: "human",
      rule: "high-findings",
      document: null,
      title: uiStrings.highFindings.title(graves),
      detail: uiStrings.highFindings.detail,
      file: FINDINGS_FILENAME,
      line: null,
      excerpt: null,
      occurrences: graves
    });
  }
  if (checkResult.issues.some((i) => i.code === "agreement-pending")) {
    let pending = 0;
    try {
      const decisions = new Map(openReviews.filter((r) => r.decision && r.target.finding).map((r) => [r.target.finding, r]));
      pending = loadFindings(path35.join(pkg.dir, FINDINGS_FILENAME), locale).filter((f) => {
        const d = decisions.get(f.id);
        return f.status === "open" && (d ? !d.due : f.severity !== "blocker" && f.severity !== "high");
      }).length;
    } catch {
      pending = 0;
    }
    if (pending > 0) {
      items.push({
        id: reserveUniqueId(stableId("human", "agreement-pending", FINDINGS_FILENAME, ""), ""),
        owner: "human",
        rule: "agreement-pending",
        document: null,
        title: uiStrings.agreements.title(pending),
        detail: uiStrings.agreements.detail,
        file: FINDINGS_FILENAME,
        line: null,
        excerpt: null,
        occurrences: pending
      });
    }
  }
  const delivery = pkg.manifest?.delivery;
  const planSource = { internal: delivery?.internal, plan: delivery?.plan, contacts: delivery?.contacts, environments: delivery?.environments };
  const purposes = checkResult.issues.filter((i) => i.code === "deps-missing-purpose");
  if (purposes.length > 1) {
    const file = purposes[0].file ?? null;
    items.push({
      id: reserveUniqueId(stableId("agent", "deps-missing-purpose", file, ""), ""),
      owner: "agent",
      rule: "deps-missing-purpose",
      document: null,
      title: uiStrings.depsWithoutPurpose(purposes.length),
      detail: null,
      file,
      line: null,
      excerpt: null,
      occurrences: purposes.length
    });
  }
  const commitReported = checkResult.issues.some((i) => i.code === "source-commit-not-found" || i.code === "source-commit-missing");
  for (const issue of checkResult.issues) {
    if (isDeliveryData(issue) || issue.code === "plan-undecided" || issue.code === "agreement-pending" || issue.code === "deps-missing-purpose" && purposes.length > 1 || commitReported && issue.field === "delivery.source.commit") continue;
    if (issue.code === "manifest-placeholder") {
      const commit2 = issue.field === "delivery.source.commit";
      const placeholder = extractMarkerToken(issue.message)?.replace(/^<|>$/g, "") ?? "";
      const title2 = commit2 ? uiStrings.deliveryData.commit : uiStrings.deliveryData.other(placeholder);
      const relFile2 = issue.file ?? pkg.configFile;
      items.push({
        id: reserveUniqueId(stableId(commit2 ? "agent" : "human", issue.code, relFile2, issue.field ?? title2), `${issue.line ?? ""}`),
        owner: commit2 ? "agent" : "human",
        rule: issue.code,
        document: null,
        title: title2,
        detail: null,
        file: relFile2,
        line: issue.line ?? null,
        excerpt: readExcerpt(pkg.dir, relFile2, issue.line ?? null, fileCache),
        occurrences: 1
      });
      continue;
    }
    if (issue.finding) {
      const relFile2 = issue.file ?? null;
      const title2 = `${issue.finding.id}: ${issue.finding.title}`;
      items.push({
        id: reserveUniqueId(stableId("human", issue.code, relFile2, issue.finding.id), ""),
        owner: "human",
        rule: issue.code,
        document: null,
        title: title2,
        detail: null,
        file: relFile2,
        line: issue.line ?? null,
        excerpt: null,
        occurrences: 1,
        finding: issue.finding.id
      });
      continue;
    }
    const action = parseKitAction(issue, locale, docTypes);
    const owner = classifyOwner(issue, action);
    const relFile = issue.file ? issue.file.replace(/\\/g, "/") : null;
    const line = issue.line ?? null;
    const document2 = docTypes.has(issue.area) ? issue.area : null;
    const cleanMessage = redactCommand(stripDocPrefix(issue.message, issue.area));
    const excerpt = readExcerpt(pkg.dir, relFile, line, fileCache);
    if (isMarkerCode(issue.code)) {
      const markerText = extractMarkerToken(cleanMessage);
      const isQuestion = issue.code === MARKER_CODES.question;
      const title2 = issue.code === MARKER_CODES.unclear || !markerText ? cleanMarkerTitle(excerpt ?? cleanMessage, markerText) : markerText;
      const docLabel = document2 ? docTitles.get(document2) ?? document2 : relFile;
      const detail2 = docLabel && line !== null ? uiStrings.docLine(docLabel, line) : docLabel ? docLabel : line !== null ? uiStrings.lineOnly(line) : null;
      const groupKey = `${owner}\0${issue.code}\0${isQuestion ? "" : document2 ?? ""}\0${title2.toLowerCase()}`;
      const existing = groupedMarkers.get(groupKey);
      if (existing) {
        existing.occurrences += 1;
        existing.places ??= [{ document: existing.document, file: existing.file, line: existing.line }];
        existing.places.push({ document: document2, file: relFile, line });
        continue;
      }
      const id2 = reserveUniqueId(stableId(owner, issue.code, isQuestion ? null : relFile, title2), `${line ?? ""}`);
      const item2 = {
        id: id2,
        owner,
        rule: issue.code,
        document: document2,
        title: title2,
        detail: detail2,
        file: relFile,
        line,
        excerpt,
        occurrences: 1
      };
      const reviewId2 = findOpenReviewId(item2, openReviews);
      if (reviewId2) item2.reviewId = reviewId2;
      const match = isQuestion && !reviewId2 ? planQuestion(title2, planSource) : null;
      if (match) {
        item2.plan = { part: match.part, done: match.answered };
        if (match.answered) item2.owner = "agent";
      }
      groupedMarkers.set(groupKey, item2);
      items.push(item2);
      continue;
    }
    const split = splitLongMessage(issue, cleanMessage, locale);
    const { title, detail } = issue.code === "source-commit-missing" ? { title: uiStrings.deliveryData.commit, detail: null } : split;
    const id = reserveUniqueId(stableId(owner, issue.code, relFile, title), `${line ?? ""}`);
    const item = {
      id,
      owner,
      rule: issue.code,
      document: document2,
      title,
      detail,
      file: relFile,
      line,
      excerpt,
      occurrences: 1,
      ...action ? { action } : {}
    };
    const reviewId = findOpenReviewId(item, openReviews);
    if (reviewId) item.reviewId = reviewId;
    items.push(item);
  }
  return { items };
}

// src/ui/api/state.ts
import fs40 from "fs";
import path36 from "path";
var documentContent = (doc) => looksLikeTemplate(doc.dir, documentKind(doc)) ? "template" : "written";
function documentSources(doc) {
  const lines = /* @__PURE__ */ new Map();
  try {
    for (const loc of loadDocumentSource(doc.dir, doc.relDir)?.sourceMap ?? []) lines.set(loc.file, Math.max(lines.get(loc.file) ?? 0, loc.line));
  } catch {
  }
  return [...lines].map(([file, n]) => ({ file, lines: n }));
}
function safeCountFindings(pkg) {
  if (pkg.mode !== "manifest") return { total: 0, open: 0 };
  try {
    const findings = loadFindings(path36.join(pkg.dir, FINDINGS_FILENAME), pkg.config.locale);
    return {
      total: findings.length,
      open: findings.filter((f) => f.status === "open").length
    };
  } catch {
    return { total: 0, open: 0 };
  }
}
function safeCountResults(pkg) {
  if (pkg.mode !== "manifest") return 0;
  try {
    return loadAllResults(pkg.dir, pkg.config.locale).length;
  } catch {
    return 0;
  }
}
function safeCountDependencies(pkg) {
  if (pkg.mode !== "manifest") return 0;
  try {
    return loadDependenciesData(pkg.dir, pkg.config.locale)?.packages.length ?? 0;
  } catch {
    return 0;
  }
}
async function safeCountEvidence(pkg) {
  let count2 = 0;
  for (const doc of pkg.documents) {
    try {
      count2 += listDiagramSourcesInDir(doc.dir).length;
    } catch {
    }
    const capturesDir = path36.join(doc.dir, "captures");
    if (fs40.existsSync(capturesDir)) {
      try {
        const shots = await listRecipeShots(doc.dir, pkg.config.locale);
        count2 += shots.length;
      } catch {
      }
    }
  }
  return count2;
}
async function buildStateResponse(options) {
  const { pkg, repoDir, normalCheck, finalCheck, inbox, readyToSign = false } = options;
  const locale = pkg.config.locale;
  const deliveredCommit = pkg.manifest?.delivery.source?.commit ?? null;
  let head = null;
  let dirty = false;
  try {
    const gitInfo = readGitInfo(repoDir, locale, pkg.dir);
    head = gitInfo.commit;
    dirty = gitInfo.dirty;
  } catch {
    head = null;
    dirty = false;
  }
  let sameTree = null;
  if (deliveredCommit && head) {
    sameTree = sameCodeTree(repoDir, head, deliveredCommit, pkg.dir);
  }
  const sealState = normalCheck.errors > 0 ? "blocked" : normalCheck.warnings > 0 ? "observations" : "ready";
  const issuesByArea = /* @__PURE__ */ new Map();
  for (const issue of normalCheck.issues) {
    const list = issuesByArea.get(issue.area);
    if (list) list.push(issue);
    else issuesByArea.set(issue.area, [issue]);
  }
  const pendingByDoc = /* @__PURE__ */ new Map();
  for (const item of inbox.items) {
    for (const document2 of new Set((item.places ?? [item]).map((p) => p.document))) {
      if (document2) pendingByDoc.set(document2, (pendingByDoc.get(document2) ?? 0) + 1);
    }
  }
  const gaps = normalCheck.issues.filter((i) => i.code === "manifest-placeholder" || i.code === "delivery-undecided");
  const dataMissing = (type) => gaps.flatMap((i) => {
    const places = (i.places ?? []).filter((p) => p.document === type).map((p) => ({ file: p.file ?? null, line: p.line ?? null }));
    return places.length ? [{ field: formField(i.field), places }] : [];
  });
  const folios = pkg.documents.map((doc, idx) => {
    const { docxPath: outPath, docxUrl, pdfUrl, images } = builtDocumentFiles(doc, pkg.mode);
    const docIssues = issuesByArea.get(doc.type) ?? [];
    let lastBuildAt = null;
    let build = "missing";
    if (fs40.existsSync(outPath)) {
      try {
        lastBuildAt = fs40.statSync(outPath).mtime.toISOString();
      } catch {
        lastBuildAt = null;
      }
      build = docIssues.some((i) => i.code === "doc-stale") ? "stale" : "fresh";
    }
    let lintWarnings = 0;
    let lintErrors = 0;
    for (const issue of docIssues) {
      if (issue.level === "error") lintErrors += 1;
      else lintWarnings += 1;
    }
    return {
      order: idx + 1,
      type: doc.type,
      code: doc.code || null,
      title: doc.title,
      version: doc.version,
      status: doc.status,
      lastBuildAt,
      build,
      pending: pendingByDoc.get(doc.type) ?? 0,
      dataMissing: dataMissing(doc.type),
      ...docIssues.some((i) => i.code === "doc-stale" && i.reason === "delivery") ? { staleByData: true } : {},
      lintWarnings,
      lintErrors,
      content: documentContent(doc),
      sources: documentSources(doc),
      pdfUrl,
      docxUrl,
      ...images ? { images } : {}
    };
  });
  const findings = safeCountFindings(pkg);
  const evidence = await safeCountEvidence(pkg);
  const internal = pkg.manifest?.delivery.internal === true;
  return {
    ...internal ? { internal: true } : {},
    product: {
      name: pkg.manifest?.delivery.product.name ?? pkg.documents[0]?.title ?? pkg.config.organization,
      version: pkg.manifest?.delivery.product.version ?? pkg.documents[0]?.version ?? "1.0",
      client: internal ? null : pkg.manifest?.delivery.client.organization ?? null,
      prefix: pkg.manifest?.delivery.codePrefix ?? null
    },
    seal: {
      state: sealState,
      errors: normalCheck.errors,
      warnings: normalCheck.warnings,
      blocking: finalCheck.errors,
      deliveredCommit,
      head,
      sameCodeTree: sameTree,
      dirty,
      readyToSign,
      checkedAt: (/* @__PURE__ */ new Date()).toISOString()
    },
    folios,
    counts: {
      inbox: inbox.items.length,
      findingsOpen: findings.open,
      findings: findings.total,
      results: safeCountResults(pkg),
      dependencies: safeCountDependencies(pkg),
      evidence
    }
  };
}

// src/ui/api/state-cache.ts
function safeLoadOpenReviews(pkgDir, locale, repoDir) {
  try {
    return loadReviewFile(pkgDir, locale, repoDir).items.filter((i) => i.status === "open");
  } catch {
    return [];
  }
}
function finalIssuesOf(pkg, issues) {
  const docTypes = new Set(pkg.documents.map((d) => d.type));
  return issues.filter((i) => i.level === "error").map((i) => ({
    rule: i.code,
    document: docTypes.has(i.area) ? i.area : null,
    message: docTypes.has(i.area) ? i.message.replace(`[${i.area}] `, "") : i.message,
    hint: i.fix ?? null
  }));
}
async function computeCheckBundle(packageDir, repoDir) {
  const pkg = loadPackage(packageDir);
  const [normalCheck, finalCheck] = await Promise.all([
    checkPackage({ pkg, final: false }),
    checkPackage({ pkg, final: true })
  ]);
  const openReviews = safeLoadOpenReviews(pkg.dir, pkg.config.locale, repoDir);
  const inbox = buildInboxFromCheck(pkg, normalCheck, openReviews);
  const finalIssues = finalIssuesOf(pkg, finalCheck.issues);
  const untested = pkg.manifest?.delivery.internal === true && !pkg.documents.some((d) => d.type === "pruebas-aceptacion");
  const readyToSign = finalIssues.length === 0 && (untested || acceptanceCriterionMet(pkg));
  const state = await buildStateResponse({ pkg, repoDir, normalCheck, finalCheck, inbox, readyToSign });
  return { state, inbox, finalIssues };
}
var signature = (b) => JSON.stringify({ ...b, state: { ...b.state, seal: { ...b.state.seal, checkedAt: "" } } });
function createBundleCache(compute, options = {}) {
  const maxAgeMs = options.maxAgeMs ?? 3e4;
  const now = options.now ?? Date.now;
  let value = null;
  let computedAt = 0;
  let dirty = false;
  let inflight = null;
  let closed = false;
  const run2 = () => {
    if (inflight) return inflight;
    dirty = false;
    const previous = value;
    const promise = compute().then((next) => {
      value = next;
      computedAt = now();
      return next;
    });
    inflight = promise;
    const finish = () => {
      if (inflight === promise) inflight = null;
      if (closed) return;
      if (dirty) {
        void run2().catch(() => {
        });
      } else if (previous && value && signature(previous) !== signature(value)) {
        options.onRefreshed?.();
      }
    };
    promise.then(finish, finish);
    return promise;
  };
  return {
    get() {
      if (value) {
        if ((dirty || now() - computedAt > maxAgeMs) && !inflight) void run2().catch(() => {
        });
        return Promise.resolve(value);
      }
      return run2();
    },
    invalidate() {
      dirty = true;
    },
    warm() {
      if (!value && !inflight) void run2().catch(() => {
      });
    },
    async close() {
      closed = true;
      if (inflight) await inflight.then(() => void 0, () => void 0);
    }
  };
}

// src/ui/api/kit.ts
import { execFile as execFile7 } from "child_process";
import fs41 from "fs";
import path37 from "path";
var posix = (p) => p.replace(/\\/g, "/");
function isFile(file) {
  try {
    return fs41.statSync(file).isFile();
  } catch {
    return false;
  }
}
function findOnPath(env, platform, repoDir) {
  const names = platform === "win32" ? ["handover.exe", "handover.cmd", "handover.bat"] : ["handover"];
  const repo = repoDir ? `${posix(path37.resolve(repoDir)).toLowerCase()}/` : null;
  for (const raw of (env.PATH ?? env.Path ?? "").split(platform === "win32" ? ";" : ":")) {
    const dir = raw.trim().replace(/^"(.*)"$/, "$1");
    if (!dir || !path37.isAbsolute(dir)) continue;
    const normal = `${posix(path37.resolve(dir)).toLowerCase()}/`;
    if (normal.includes("/node_modules/") || repo && normal.startsWith(repo)) continue;
    const hit = names.map((name) => path37.join(dir, name)).find(isFile);
    if (hit) return hit;
  }
  return null;
}
function versionOf(file, env, platform, timeoutMs) {
  return new Promise((resolve) => {
    const shim = platform === "win32" && /\.(cmd|bat)$/i.test(file);
    const child = execFile7(
      // The full path of cmd.exe: the PATH given to the lookup need not include System32.
      shim ? env.ComSpec ?? env.COMSPEC ?? path37.join(env.SystemRoot ?? "C:\\Windows", "System32", "cmd.exe") : file,
      shim ? ["/d", "/s", "/c", `""${file}" --version"`] : ["--version"],
      { env, windowsHide: true, windowsVerbatimArguments: shim },
      (err, stdout) => {
        clearTimeout(timer);
        resolve(err ? null : /\d+\.\d+\.\d+(?:-[\w.]+)?/.exec(String(stdout))?.[0] ?? null);
      }
    );
    const timer = setTimeout(() => {
      if (child.pid) killProcessTree(child.pid);
      resolve(null);
    }, timeoutMs);
  });
}
async function detectKit(options = {}) {
  const env = options.env ?? process.env;
  const platform = options.platform ?? process.platform;
  const root = options.root ?? kitRoot();
  let version = "0.0.0";
  try {
    version = JSON.parse(fs41.readFileSync(path37.join(root, "package.json"), "utf8")).version ?? version;
  } catch {
  }
  const found = findOnPath(env, platform, options.repoDir);
  const onPath = found !== null && await versionOf(found, env, platform, options.timeoutMs ?? 5e3) === version;
  const skills = path37.join(root, "skills");
  return {
    version,
    onPath,
    command: onPath ? "handover" : `node "${posix(path37.join(root, "dist", "cli.js"))}"`,
    skillsDir: fs41.existsSync(skills) ? posix(skills) : null
  };
}
function cached(load, ttlMs = 6e4) {
  let last = null;
  return {
    get: (refresh = false) => {
      if (refresh || !last || Date.now() - last.at > ttlMs) {
        const value = load();
        last = { at: Date.now(), value };
        value.catch(() => {
          last = null;
        });
      }
      return last.value;
    }
  };
}

// src/ui/api/tools.ts
import { execFile as execFile8 } from "child_process";
import path38 from "path";
var count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
var join = (parts) => parts.filter(Boolean).join(" y ");
function toolNeed(id, f) {
  const need = (n, reason) => ({ need: n, reason });
  switch (id) {
    case "node":
      return need("required", "El kit funciona con Node.js.");
    case "git":
      return need("required", "La entrega se identifica con el commit del repositorio.");
    case "pdf":
      if (f.pdfEngine === "none") return need("unused", "El paquete est\xE1 configurado para entregar solo en Word (pdf.engine: none).");
      if (f.pdfEngine === "docker") return need("unused", "El PDF se genera con Docker (pdf.engine: docker).");
      return f.documents ? need("required", `${count(f.documents, "documento se entrega", "documentos se entregan")} tambi\xE9n en PDF.`) : need("unused", "El paquete todav\xEDa no tiene documentos.");
    case "chromium": {
      const parts = join([
        f.mermaid ? count(f.mermaid, "diagrama Mermaid", "diagramas Mermaid") : "",
        f.flows ? count(f.flows, "flujo visual", "flujos visuales") : "",
        f.webShots ? count(f.webShots, "captura", "capturas") : ""
      ]);
      return parts ? need("required", `La entrega tiene ${parts}.`) : need("unused", "No hay diagramas Mermaid ni capturas web que generar.");
    }
    case "drawio":
      if (f.drawio) return need("used", `La entrega tiene ${count(f.drawio, "diagrama de draw.io", "diagramas de draw.io")}.`);
      return f.architectureDocs.length ? need("recommended", `Los diagramas de arquitectura y despliegue de ${join(f.architectureDocs)} se ven mejor hechos con draw.io.`.replace(/\bde el\b/g, "del")) : need("unused", "No hay diagramas de draw.io ni manuales que los pidan.");
    case "adb":
      if (f.androidShots) return need("required", `La entrega tiene ${count(f.androidShots, "captura de Android", "capturas de Android")}.`);
      return f.androidApp ? need("required", "El paquete configura una app Android (app.android).") : need("unused", "No hay una app Android configurada.");
    case "docker":
      if (f.pdfEngine === "docker") return need("required", "El PDF se genera con Docker (pdf.engine: docker).");
      return f.schemaDocker ? need("required", "El esquema de la base de datos se extrae con Docker.") : need("unused", "Ning\xFAn paso de esta entrega usa Docker.");
  }
}
async function collectToolFacts(pkg) {
  let mermaid = 0;
  let drawio = 0;
  let flows = 0;
  let webShots = 0;
  let androidShots = 0;
  for (const doc of pkg.documents) {
    for (const source of listDiagramSourcesInDir(doc.dir)) {
      const kind = diagramKind(source);
      if (kind === "drawio") drawio++;
      else if (kind === "flow") flows++;
      else mermaid++;
    }
    const shots = await countRecipeShots(doc.dir, pkg.config.locale);
    webShots += shots.web;
    androidShots += shots.android;
  }
  const manifest = pkg.manifest;
  return {
    pdfEngine: manifest?.pdf?.engine ?? "auto",
    documents: pkg.documents.length,
    mermaid,
    drawio,
    flows,
    webShots,
    androidShots,
    androidApp: Boolean(pkg.config.app?.android),
    schemaDocker: manifest?.schema ? schemaNeedsDocker(manifest.schema) : false,
    architectureDocs: pkg.documents.filter((d) => d.type === "manual-tecnico" || d.type === "manual-despliegue").map((d) => d.type === "manual-tecnico" ? "el manual t\xE9cnico" : "el manual de despliegue")
  };
}
var run = (file, args, cwd) => new Promise((resolve) => {
  execFile8(file, args, { cwd, timeout: 5e3, windowsHide: true }, (err, stdout) => resolve(err ? null : String(stdout).trim()));
});
function probesFor(base, pkg, repoDir) {
  const engine = pkg.manifest?.pdf?.engine;
  const adb = pkg.config.app?.android?.adb;
  return {
    ...base,
    // With engine: libreoffice, an installed Word says nothing.
    ...engine === "libreoffice" ? { detectWord: async () => false } : {},
    ...base === defaultDoctorProbes ? {
      ...adb ? { findAdb: () => probeAdb(adb) } : {},
      gitInfo: async () => {
        const commit2 = await run("git", ["rev-parse", "HEAD"], repoDir);
        return commit2 ? { commit: commit2, dirty: false } : null;
      }
    } : {}
  };
}
var NAMES = {
  node: ["Node.js", "Ejecuta el kit."],
  git: ["Git", "Dice qu\xE9 versi\xF3n del c\xF3digo se entrega."],
  chromium: ["Chromium (Playwright)", "Dibuja los diagramas Mermaid y toma las capturas de las pantallas web."],
  drawio: ["draw.io", "Convierte en imagen los diagramas de arquitectura y despliegue."],
  adb: ["adb (Android)", "Toma las capturas de la app Android desde un tel\xE9fono o emulador."],
  docker: ["Docker", "Levanta una base de datos o un LibreOffice desechable cuando el paquete lo pide."]
};
function installCommands(check, engine) {
  const terminal = (command) => [{ where: "En la terminal", command }];
  if (check.id === "chromium") return terminal("npx playwright install chromium");
  if (check.id === "drawio") return terminal(installHint("drawio"));
  if (check.id === "pdf" && engine !== "word") return terminal(installHint("soffice"));
  return [];
}
var HINTS = {
  node: "Instala Node.js 22 o posterior desde https://nodejs.org.",
  git: "Instala Git desde https://git-scm.com y confirma que la carpeta sea un repositorio con al menos un commit.",
  adb: "Instala las platform-tools del SDK de Android, o indica la ruta en app.android.adb.",
  docker: "Instala Docker Desktop (o el servicio docker) y d\xE9jalo abierto."
};
function pdfName(check, engine) {
  if (engine === "word") return "Microsoft Word";
  if (engine === "libreoffice") return "LibreOffice";
  if (check?.engine === "word") return "Microsoft Word";
  return check?.engine === "libreoffice" ? "LibreOffice" : "Word o LibreOffice";
}
function kitStatus(kit) {
  return {
    id: "kit",
    name: "Comando y skills del kit",
    ready: kit.onPath,
    purpose: "Las \xF3rdenes `handover` y las gu\xEDas que usa el agente.",
    need: "recommended",
    reason: kit.onPath ? "El agente puede usar `handover` directamente." : "El encargo ya funciona sin instalar nada: usa este kit desde su carpeta. Instalarlo solo lo hace m\xE1s c\xF3modo.",
    location: kit.skillsDir,
    version: kit.version,
    install: kit.onPath ? [] : [
      { where: "En la terminal", command: "npm i -g handover-docs" },
      {
        where: "En Claude Code, para tener las skills",
        command: "/plugin marketplace add csalhuaa/handover-kit\n/plugin install handover-docs@csalhuaa-handover"
      }
    ],
    hint: kit.onPath ? null : 'Es opcional. Instala el CLI desde npm y las skills con "handover skills install".'
  };
}
function createToolsService(options) {
  const base = options.probes ?? defaultDoctorProbes;
  const packageDir = path38.resolve(options.packageDir);
  const checks = cached(async () => {
    const report = await runDoctorChecks(packageDir, "es", probesFor(base, loadPackage(packageDir), options.repoDir));
    return { at: (/* @__PURE__ */ new Date()).toISOString(), checks: report.checks };
  });
  return {
    get: async (refresh = false) => {
      const pkg = loadPackage(packageDir);
      const [probed, kit, facts] = await Promise.all([checks.get(refresh), options.kit.get(refresh), collectToolFacts(pkg)]);
      const byId = new Map(probed.checks.map((c) => [c.id, c]));
      const tool = (id) => {
        const check = byId.get(id);
        const [name, purpose] = id === "pdf" ? [pdfName(check, facts.pdfEngine), "Genera el PDF de cada documento y actualiza su \xEDndice."] : NAMES[id];
        const ready = id === "git" ? check?.found === true : check?.status === "ok" && (facts.pdfEngine !== "word" || check.engine !== "libreoffice");
        return {
          id,
          name,
          ready: Boolean(ready),
          purpose,
          ...toolNeed(id, facts),
          location: ready ? check?.location ?? null : null,
          version: ready ? check?.version ?? null : null,
          install: ready || !check ? [] : installCommands(check, facts.pdfEngine),
          hint: ready ? null : id === "pdf" && facts.pdfEngine === "word" ? "Instala Microsoft Word, o cambia pdf.engine en handover.yaml." : HINTS[id] ?? null
        };
      };
      return {
        checkedAt: probed.at,
        tools: [...["pdf", "chromium", "drawio", "adb", "docker", "git", "node"].map(tool), kitStatus(kit)]
      };
    }
  };
}

// src/ui/server.ts
var COOKIE_NAME = "handover_ui";
var MUTATING_METHODS = /* @__PURE__ */ new Set(["POST", "PUT", "PATCH", "DELETE"]);
var MAX_JSON_BODY_BYTES = 1024 * 1024;
var ALL_AREAS = ["state", "inbox", "review", "findings", "results", "evidence", "data", "acceptance"];
var CSP_VALUE = "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'";
var MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".map": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8"
};
function tokensEqual(a, b) {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual2(bufA, bufB);
}
function parseCookie(header, name) {
  if (!header) return void 0;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    if (key === name) {
      return part.slice(eq + 1).trim();
    }
  }
  return void 0;
}
function setSecurityHeaders(res, noStore = false) {
  res.setHeader("Content-Security-Policy", CSP_VALUE);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  if (noStore) {
    res.setHeader("Cache-Control", "no-store");
  }
}
function sendJson(res, status, body, extraHeaders) {
  setSecurityHeaders(res, true);
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(payload),
    ...extraHeaders ?? {}
  });
  res.end(payload);
}
function sendError(res, status, error) {
  const body = { error };
  sendJson(res, status, body);
}
var BodyError = class extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
  status;
};
function readJsonBody(req, locale) {
  const ui = getStrings(locale).ui;
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;
    let failed = false;
    req.on("data", (chunk) => {
      if (failed) return;
      totalBytes += chunk.length;
      if (totalBytes > MAX_JSON_BODY_BYTES) {
        failed = true;
        reject(new BodyError(413, ui.bodyTooLarge));
        return;
      }
      chunks.push(chunk);
    });
    req.on("error", (err) => {
      if (failed) return;
      failed = true;
      reject(err);
    });
    req.on("end", () => {
      if (failed) return;
      const raw = Buffer.concat(chunks).toString("utf8");
      if (!raw.trim()) {
        reject(new BodyError(400, ui.invalidJson));
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new BodyError(400, ui.invalidJson));
      }
    });
  });
}
function beginSse(res) {
  setSecurityHeaders(res, true);
  res.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-store",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no"
  });
  res.flushHeaders?.();
}
function isAllowedHost(hostHeader, port) {
  if (!hostHeader) return false;
  const lower = hostHeader.trim().toLowerCase();
  return lower === `127.0.0.1:${port}` || lower === `localhost:${port}`;
}
function isAllowedOrigin(originHeader, port) {
  if (!originHeader) return false;
  const lower = originHeader.trim().toLowerCase();
  return lower === `http://127.0.0.1:${port}` || lower === `http://localhost:${port}`;
}
function escapeHtml3(value) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function renderNotBuiltHtml(locale) {
  const s = getStrings(locale).ui;
  return `<!doctype html>
<html lang="${locale}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml3(s.notBuiltTitle)}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; max-width: 40rem; margin: 4rem auto; padding: 0 1.5rem; color: #1c1917; background: #fafaf9; line-height: 1.5; }
    h1 { font-size: 1.5rem; margin-bottom: 0.5rem; }
    p { color: #57534e; }
  </style>
</head>
<body>
  <h1>${escapeHtml3(s.notBuiltTitle)}</h1>
  <p>${escapeHtml3(s.notBuiltBody)}</p>
</body>
</html>
`;
}
function isPathInside(rootDir, targetPath) {
  const normRoot = process.platform === "win32" ? path39.resolve(rootDir).toLowerCase() : path39.resolve(rootDir);
  const normTarget = process.platform === "win32" ? path39.resolve(targetPath).toLowerCase() : path39.resolve(targetPath);
  const prefix = normRoot.endsWith(path39.sep) ? normRoot : `${normRoot}${path39.sep}`;
  return normTarget === normRoot || normTarget.startsWith(prefix);
}
function tryServeStatic(res, req, distUiDir, pathname, locale) {
  const indexPath = path39.join(distUiDir, "index.html");
  if (!fs42.existsSync(distUiDir) || !fs42.existsSync(indexPath)) {
    const html = renderNotBuiltHtml(locale);
    setSecurityHeaders(res, true);
    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Length": Buffer.byteLength(html)
    });
    res.end(req.method === "HEAD" ? void 0 : html);
    return;
  }
  let realRoot2;
  try {
    realRoot2 = fs42.realpathSync.native(distUiDir);
  } catch {
    const html = renderNotBuiltHtml(locale);
    setSecurityHeaders(res, true);
    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Length": Buffer.byteLength(html)
    });
    res.end(req.method === "HEAD" ? void 0 : html);
    return;
  }
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    sendError(res, 400, getStrings(locale).ui.invalidQuery("path"));
    return;
  }
  if (decoded.includes("\0")) {
    sendError(res, 400, getStrings(locale).ui.invalidQuery("path"));
    return;
  }
  const rel = decoded.replace(/^\/+/, "");
  const candidate = rel ? path39.resolve(realRoot2, rel) : path39.resolve(realRoot2, "index.html");
  let targetPath = null;
  if (isPathInside(realRoot2, candidate) && fs42.existsSync(candidate)) {
    try {
      const realCandidate = fs42.realpathSync.native(candidate);
      if (isPathInside(realRoot2, realCandidate) && fs42.statSync(realCandidate).isFile()) {
        targetPath = realCandidate;
      }
    } catch {
      targetPath = null;
    }
  }
  if (!targetPath) {
    try {
      const realIndex = fs42.realpathSync.native(indexPath);
      if (isPathInside(realRoot2, realIndex) && fs42.statSync(realIndex).isFile()) {
        targetPath = realIndex;
      }
    } catch {
      targetPath = null;
    }
  }
  if (!targetPath) {
    const html = renderNotBuiltHtml(locale);
    setSecurityHeaders(res, true);
    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Length": Buffer.byteLength(html)
    });
    res.end(req.method === "HEAD" ? void 0 : html);
    return;
  }
  const ext = path39.extname(targetPath).toLowerCase();
  const contentType = MIME_TYPES[ext] ?? "application/octet-stream";
  const stat = fs42.statSync(targetPath);
  setSecurityHeaders(res, false);
  res.writeHead(200, {
    "Content-Type": contentType,
    "Content-Length": stat.size
  });
  if (req.method === "HEAD") {
    res.end();
    return;
  }
  fs42.createReadStream(targetPath).pipe(res);
}
function loadFreshPackage(packageDir) {
  return loadPackage(packageDir);
}
async function startUiServer(options) {
  const packageDir = path39.resolve(options.packageDir);
  const repoDir = path39.resolve(options.repoDir);
  const requestedPort = options.port ?? 0;
  const distUiDir = options.uiDir ?? path39.join(kitRoot(), "dist", "ui");
  let defaultLocale = options.locale ?? "es";
  if (!options.locale) {
    try {
      defaultLocale = loadFreshPackage(packageDir).config.locale;
    } catch {
      defaultLocale = "es";
    }
  }
  const kit = cached(() => detectKit({ repoDir, ...options.kit }));
  const tools = createToolsService({ packageDir, repoDir, kit, probes: options.doctorProbes });
  if (options.warmChecks) void kit.get();
  const token = randomBytes8(24).toString("base64url");
  let boundPort = requestedPort;
  const bundleCache = createBundleCache(() => computeCheckBundle(packageDir, repoDir), {
    onRefreshed: () => eventsHub.announce(["state", "inbox", "acceptance"])
  });
  const eventsHub = createEventHub(packageDir, repoDir, {
    onChanged: (areas) => {
      if (areas.some((a) => a === "state" || a === "inbox")) bundleCache.invalidate();
    }
  });
  if (options.warmChecks && hasPackageManifest(packageDir)) bundleCache.warm();
  const activity = createActivity(packageDir);
  const actionStarts = /* @__PURE__ */ new Map();
  const actionRunner = createActionRunner({
    packageDir,
    repoDir,
    ...options.cliEntry ? { cliEntry: options.cliEntry } : {},
    onActionState: ({ runId, name, state }) => {
      if (state === "started") actionStarts.set(runId, Date.now());
      else activity.claim(actionStarts.get(runId) ?? Date.now());
      eventsHub.emitAction(runId, name, state);
    }
  });
  const now = options.idle?.now ?? Date.now;
  let openRequests = 0;
  let lastRequest = now();
  let idleTimer;
  const server = http2.createServer((req, res) => {
    openRequests += 1;
    lastRequest = now();
    res.once("close", () => {
      openRequests -= 1;
      lastRequest = now();
    });
    void (async () => {
      const uiStrings = getStrings(defaultLocale).ui;
      const method = (req.method ?? "GET").toUpperCase();
      if (!isAllowedHost(req.headers.host, boundPort)) {
        sendError(res, 421, uiStrings.invalidHost);
        return;
      }
      if (MUTATING_METHODS.has(method) && !isAllowedOrigin(req.headers.origin, boundPort)) {
        sendError(res, 403, uiStrings.invalidOrigin);
        return;
      }
      let parsedUrl;
      try {
        parsedUrl = new URL(req.url ?? "/", `http://127.0.0.1:${boundPort}`);
      } catch {
        sendError(res, 400, uiStrings.invalidQuery("url"));
        return;
      }
      const { pathname, searchParams } = parsedUrl;
      if (MUTATING_METHODS.has(method) && pathname !== "/api/actions") {
        const since = pathname === "/api/setup" ? 0 : Date.now();
        const end = res.end.bind(res);
        res.end = ((...args) => {
          if (res.statusCode < 300) activity.claim(since);
          return end(...args);
        });
      }
      if (method === "GET" && pathname === "/" && searchParams.has("t")) {
        const provided = searchParams.get("t") ?? "";
        if (!tokensEqual(provided, token)) {
          sendError(res, 401, uiStrings.unauthorized);
          return;
        }
        setSecurityHeaders(res, true);
        res.setHeader("Set-Cookie", `${COOKIE_NAME}=${token}; HttpOnly; SameSite=Strict; Path=/`);
        res.writeHead(302, { Location: "/" });
        res.end();
        return;
      }
      if (options.session && handleSessionRequest(req, res, parsedUrl, token, options.session)) return;
      if (pathname === "/api" || pathname.startsWith("/api/")) {
        const cookieToken = parseCookie(req.headers.cookie, COOKIE_NAME);
        if (!cookieToken || !tokensEqual(cookieToken, token)) {
          sendError(res, 401, uiStrings.unauthorized);
          return;
        }
        if (pathname === "/api/setup" && method === "GET") {
          sendJson(res, 200, getSetupResponse(packageDir, repoDir, await kit.get(), options.session?.agent));
          return;
        }
        if (pathname === "/api/setup" && method === "POST") {
          let payload;
          try {
            payload = await readJsonBody(req, defaultLocale);
          } catch (err) {
            if (err instanceof BodyError) {
              sendError(res, err.status, err.message);
              return;
            }
            throw err;
          }
          const result = postSetupResponse({ packageDir, repoDir, locale: defaultLocale, payload, kit: await kit.get(), agent: options.session?.agent });
          if (result.status === 201) {
            bundleCache.invalidate();
            eventsHub.rewatchPackage();
            eventsHub.emitChanged(ALL_AREAS);
          }
          sendJson(res, result.status, result.body);
          return;
        }
        if (pathname === "/api/events" && method === "GET") {
          beginSse(res);
          eventsHub.subscribe(req, res);
          return;
        }
        if (!hasPackageManifest(packageDir)) {
          sendError(res, 409, uiStrings.setupRequired);
          return;
        }
        if (method === "GET" && pathname === "/api/tools") {
          try {
            sendJson(res, 200, await tools.get(searchParams.get("refresh") === "1"));
          } catch (err) {
            sendError(res, 400, err instanceof Error ? err.message : String(err));
          }
          return;
        }
        if (method === "GET" && pathname === "/api/activity") {
          sendJson(res, 200, activity.read(loadFreshPackage(packageDir)));
          return;
        }
        const inclusionMatch = /^\/api\/documents\/([^/]+)$/.exec(pathname);
        if (pathname === "/api/documents" && method === "GET" || inclusionMatch && method === "PATCH") {
          const pkg = loadFreshPackage(packageDir);
          if (!inclusionMatch) {
            const list = getDocumentListResponse(pkg);
            sendJson(res, list.status, list.body, { ETag: `"${list.etag}"` });
            return;
          }
          let id;
          try {
            id = decodeURIComponent(inclusionMatch[1]);
          } catch {
            sendError(res, 400, getStrings(pkg.config.locale).ui.invalidQuery("type"));
            return;
          }
          let payload;
          try {
            payload = await readJsonBody(req, pkg.config.locale);
          } catch (err) {
            if (err instanceof BodyError) {
              sendError(res, err.status, err.message);
              return;
            }
            throw err;
          }
          const ifMatch = req.headers["if-match"];
          const result = await patchDocumentResponse({ pkg, id, payload, ifMatchHeader: Array.isArray(ifMatch) ? ifMatch[0] : ifMatch });
          if (result.status === 200) eventsHub.emitChanged(["state", "inbox", "acceptance"]);
          sendJson(res, result.status, result.body, result.etag ? { ETag: `"${result.etag}"` } : void 0);
          return;
        }
        if (pathname === "/api/delivery" && method === "GET") {
          const result = getDeliveryResponse(loadFreshPackage(packageDir));
          sendJson(res, result.status, result.body, result.etag ? { ETag: `"${result.etag}"` } : void 0);
          return;
        }
        if (pathname === "/api/delivery" && method === "PATCH") {
          const pkg = loadFreshPackage(packageDir);
          let payload;
          try {
            payload = await readJsonBody(req, pkg.config.locale);
          } catch (err) {
            if (err instanceof BodyError) {
              sendError(res, err.status, err.message);
              return;
            }
            throw err;
          }
          const ifMatch = req.headers["if-match"];
          const result = patchDeliveryResponse({ pkg, payload, ifMatchHeader: Array.isArray(ifMatch) ? ifMatch[0] : ifMatch });
          if (result.status === 200) eventsHub.emitChanged(["state", "inbox"]);
          sendJson(res, result.status, result.body, result.etag ? { ETag: `"${result.etag}"` } : void 0);
          return;
        }
        if (pathname === "/api/plan" && method === "GET") {
          const result = getPlanResponse(loadFreshPackage(packageDir));
          sendJson(res, result.status, result.body, result.etag ? { ETag: `"${result.etag}"` } : void 0);
          return;
        }
        if (pathname === "/api/plan" && method === "PATCH") {
          const pkg = loadFreshPackage(packageDir);
          let payload;
          try {
            payload = await readJsonBody(req, pkg.config.locale);
          } catch (err) {
            if (err instanceof BodyError) {
              sendError(res, err.status, err.message);
              return;
            }
            throw err;
          }
          const ifMatch = req.headers["if-match"];
          const result = patchPlanResponse({ pkg, repoDir, payload, ifMatchHeader: Array.isArray(ifMatch) ? ifMatch[0] : ifMatch });
          if (result.status === 200) eventsHub.emitChanged(["state", "inbox", "review"]);
          sendJson(res, result.status, result.body, result.etag ? { ETag: `"${result.etag}"` } : void 0);
          return;
        }
        if (method === "GET" && pathname === "/api/state") {
          sendJson(res, 200, (await bundleCache.get()).state);
          return;
        }
        if (method === "GET" && pathname === "/api/inbox") {
          sendJson(res, 200, (await bundleCache.get()).inbox);
          return;
        }
        const sendAcceptance = (result) => {
          if (result.changed && result.status < 300) eventsHub.emitChanged([...result.changed, "state", "inbox"]);
          sendJson(res, result.status, result.body, result.etag ? { ETag: `"${result.etag}"` } : void 0);
        };
        if (pathname === "/api/acceptance" && method === "GET") {
          const pkg = loadFreshPackage(packageDir);
          sendAcceptance(getAcceptanceResponse(pkg, (await bundleCache.get()).finalIssues));
          return;
        }
        if (pathname === "/api/acceptance/traceability" && method === "GET") {
          const pkg = loadFreshPackage(packageDir);
          sendAcceptance(getTraceabilityResponse(pkg));
          return;
        }
        const acceptanceCaseMatch = /^\/api\/acceptance\/cases\/([^/]+)$/.exec(pathname);
        const acceptanceObsMatch = /^\/api\/acceptance\/observations(?:\/([^/]+))?$/.exec(pathname);
        if (acceptanceCaseMatch && method === "PATCH" || acceptanceObsMatch && (acceptanceObsMatch[1] ? method === "PATCH" : method === "POST")) {
          const pkg = loadFreshPackage(packageDir);
          let id = "";
          try {
            id = decodeURIComponent((acceptanceCaseMatch ?? acceptanceObsMatch)[1] ?? "");
          } catch {
            sendError(res, 400, getStrings(pkg.config.locale).ui.invalidQuery("id"));
            return;
          }
          let payload;
          try {
            payload = await readJsonBody(req, pkg.config.locale);
          } catch (err) {
            if (err instanceof BodyError) {
              sendError(res, err.status, err.message);
              return;
            }
            throw err;
          }
          const ifMatch = req.headers["if-match"];
          const common = {
            pkg,
            payload,
            ifMatchHeader: Array.isArray(ifMatch) ? ifMatch[0] : ifMatch,
            finalCheck: (await bundleCache.get()).finalIssues
          };
          sendAcceptance(
            acceptanceCaseMatch ? patchCaseResponse({ ...common, id }) : id ? patchObservationResponse({ ...common, id }) : postObservationResponse(common)
          );
          return;
        }
        if (method === "GET" && pathname === "/api/file") {
          let activeLocale = defaultLocale;
          try {
            activeLocale = loadFreshPackage(packageDir).config.locale;
          } catch {
          }
          try {
            const { reqPath, line, context } = parseFileQuery(searchParams, activeLocale);
            const snippet = readRepoFileSnippet({
              repoDir,
              packageDir,
              reqPath,
              line,
              context,
              locale: activeLocale
            });
            sendJson(res, 200, snippet);
          } catch (err) {
            if (err instanceof FileApiError) {
              sendError(res, err.status, err.message);
            } else {
              sendError(res, 500, err instanceof Error ? err.message : String(err));
            }
          }
          return;
        }
        if (pathname === "/api/review" && method === "GET") {
          const activeLocale = (() => {
            try {
              return loadFreshPackage(packageDir).config.locale;
            } catch {
              return defaultLocale;
            }
          })();
          const result = getReviewResponse(
            packageDir,
            activeLocale,
            repoDir,
            searchParams.get("document")
          );
          sendJson(
            res,
            result.status,
            result.body,
            result.etag ? { ETag: `"${result.etag}"` } : void 0
          );
          return;
        }
        if (pathname === "/api/review" && method === "POST") {
          const activeLocale = (() => {
            try {
              return loadFreshPackage(packageDir).config.locale;
            } catch {
              return defaultLocale;
            }
          })();
          let payload;
          try {
            payload = await readJsonBody(req, activeLocale);
          } catch (err) {
            if (err instanceof BodyError) {
              sendError(res, err.status, err.message);
              return;
            }
            throw err;
          }
          const result = postReviewResponse({ pkgDir: packageDir, repoDir, locale: activeLocale, payload });
          if (result.status === 201) {
            eventsHub.emitChanged(["review", "inbox"]);
          }
          sendJson(
            res,
            result.status,
            result.body,
            result.etag ? { ETag: `"${result.etag}"` } : void 0
          );
          return;
        }
        const reviewPatchMatch = /^\/api\/review\/([^/]+)$/.exec(pathname);
        if (reviewPatchMatch && method === "PATCH") {
          const activeLocale = (() => {
            try {
              return loadFreshPackage(packageDir).config.locale;
            } catch {
              return defaultLocale;
            }
          })();
          let id;
          try {
            id = decodeURIComponent(reviewPatchMatch[1]);
          } catch {
            sendError(res, 400, getStrings(activeLocale).ui.invalidQuery("id"));
            return;
          }
          let payload;
          try {
            payload = await readJsonBody(req, activeLocale);
          } catch (err) {
            if (err instanceof BodyError) {
              sendError(res, err.status, err.message);
              return;
            }
            throw err;
          }
          const ifMatch = req.headers["if-match"];
          const result = patchReviewResponse({
            pkgDir: packageDir,
            repoDir,
            locale: activeLocale,
            id,
            payload,
            ifMatchHeader: Array.isArray(ifMatch) ? ifMatch[0] : ifMatch
          });
          if (result.status === 200) {
            eventsHub.emitChanged(["review", "inbox"]);
          }
          sendJson(
            res,
            result.status,
            result.body,
            result.etag ? { ETag: `"${result.etag}"` } : void 0
          );
          return;
        }
        if (pathname === "/api/findings" && method === "GET") {
          const pkg = loadFreshPackage(packageDir);
          const result = await getFindingsResponse(pkg, repoDir);
          sendJson(
            res,
            result.status,
            result.body,
            result.etag ? { ETag: `"${result.etag}"` } : void 0
          );
          return;
        }
        const findingPatchMatch = /^\/api\/findings\/([^/]+)$/.exec(pathname);
        if (findingPatchMatch && method === "PATCH") {
          const pkg = loadFreshPackage(packageDir);
          let id;
          try {
            id = decodeURIComponent(findingPatchMatch[1]);
          } catch {
            sendError(res, 400, getStrings(pkg.config.locale).ui.invalidQuery("id"));
            return;
          }
          let payload;
          try {
            payload = await readJsonBody(req, pkg.config.locale);
          } catch (err) {
            if (err instanceof BodyError) {
              sendError(res, err.status, err.message);
              return;
            }
            throw err;
          }
          const ifMatch = req.headers["if-match"];
          const result = await patchFindingResponse({
            pkg,
            repoDir,
            id,
            payload,
            ifMatchHeader: Array.isArray(ifMatch) ? ifMatch[0] : ifMatch
          });
          if (result.status === 200) {
            const view = result.body;
            if (view.status !== "open") {
              try {
                dismissDecisions(packageDir, view.id, pkg.config.locale);
              } catch {
              }
            }
            eventsHub.emitChanged(["findings", "review", "state", "inbox"]);
          }
          sendJson(
            res,
            result.status,
            result.body,
            result.etag ? { ETag: `"${result.etag}"` } : void 0
          );
          return;
        }
        if (pathname === "/api/results" && method === "GET") {
          const pkg = loadFreshPackage(packageDir);
          const result = getResultsResponse(pkg, repoDir);
          sendJson(res, result.status, result.body);
          return;
        }
        if (pathname === "/api/asset" && method === "GET") {
          const asset = resolvePackageAsset(packageDir, searchParams.get("path"));
          if (!asset) {
            sendError(res, 404, uiStrings.notFound);
            return;
          }
          const download = asset.downloadOnly || searchParams.get("download") === "1";
          setSecurityHeaders(res, true);
          if (asset.isSvg) {
            res.setHeader("Content-Security-Policy", SVG_CSP_VALUE);
          }
          res.writeHead(200, {
            "Content-Type": asset.contentType,
            "Content-Disposition": download ? attachmentDisposition(asset.realPath) : "inline",
            "Content-Length": asset.size
          });
          fs42.createReadStream(asset.realPath).pipe(res);
          return;
        }
        if (pathname === "/api/evidence" && method === "GET") {
          const pkg = loadFreshPackage(packageDir);
          const evidence = await buildEvidenceResponse(pkg);
          sendJson(res, 200, evidence);
          return;
        }
        const dataMatch = /^\/api\/data\/([^/]+)$/.exec(pathname);
        if (dataMatch && method === "GET") {
          const pkg = loadFreshPackage(packageDir);
          let kind;
          try {
            kind = decodeURIComponent(dataMatch[1]);
          } catch {
            sendError(res, 400, getStrings(pkg.config.locale).ui.invalidQuery("kind"));
            return;
          }
          const result = getDataResponse(pkg, kind, searchParams);
          sendJson(
            res,
            result.status,
            result.body,
            result.etag ? { ETag: `"${result.etag}"` } : void 0
          );
          return;
        }
        const notesPatchMatch = /^\/api\/notes\/([^/]+)$/.exec(pathname);
        if (notesPatchMatch && method === "PATCH") {
          const pkg = loadFreshPackage(packageDir);
          let kind;
          try {
            kind = decodeURIComponent(notesPatchMatch[1]);
          } catch {
            sendError(res, 400, getStrings(pkg.config.locale).ui.invalidQuery("kind"));
            return;
          }
          let payload;
          try {
            payload = await readJsonBody(req, pkg.config.locale);
          } catch (err) {
            if (err instanceof BodyError) {
              sendError(res, err.status, err.message);
              return;
            }
            throw err;
          }
          const ifMatch = req.headers["if-match"];
          const result = patchNotesResponse({
            pkg,
            kindRaw: kind,
            payload,
            ifMatchHeader: Array.isArray(ifMatch) ? ifMatch[0] : ifMatch
          });
          if (result.status === 200) {
            eventsHub.emitChanged(["data", "state", "inbox"]);
          }
          sendJson(
            res,
            result.status,
            result.body,
            result.etag ? { ETag: `"${result.etag}"` } : void 0
          );
          return;
        }
        const docMatch = /^\/api\/documents\/([^/]+)$/.exec(pathname);
        if (docMatch && method === "GET") {
          const pkg = loadFreshPackage(packageDir);
          let docType;
          try {
            docType = decodeURIComponent(docMatch[1]);
          } catch {
            sendError(res, 400, getStrings(pkg.config.locale).ui.invalidQuery("type"));
            return;
          }
          const result = await getDocumentResponse(
            pkg,
            docType,
            async () => (
              // The cached check already knows it; when it is stale, the `state` event makes the page ask again.
              (await bundleCache.get()).state.folios.find((f) => f.type === docType)
            )
          );
          sendJson(res, result.status, result.body);
          return;
        }
        if (pathname === "/api/actions" && method === "POST") {
          const pkg = loadFreshPackage(packageDir);
          let payload;
          try {
            payload = await readJsonBody(req, pkg.config.locale);
          } catch (err) {
            if (err instanceof BodyError) {
              sendError(res, err.status, err.message);
              return;
            }
            throw err;
          }
          try {
            const started = actionRunner.start(pkg, payload);
            sendJson(res, 202, started);
          } catch (err) {
            if (err instanceof ActionApiError) {
              sendError(res, err.status, err.message);
            } else {
              sendError(res, 500, err instanceof Error ? err.message : String(err));
            }
          }
          return;
        }
        const actionStreamMatch = /^\/api\/actions\/([^/]+)\/stream$/.exec(pathname);
        if (actionStreamMatch && method === "GET") {
          let runId;
          try {
            runId = decodeURIComponent(actionStreamMatch[1]);
          } catch {
            sendError(res, 400, uiStrings.invalidQuery("runId"));
            return;
          }
          if (!actionRunner.hasRun(runId)) {
            sendError(res, 404, uiStrings.actionNotFound);
            return;
          }
          beginSse(res);
          actionRunner.stream(runId, req, res, defaultLocale);
          return;
        }
        sendError(res, 404, uiStrings.notFound);
        return;
      }
      if (method !== "GET" && method !== "HEAD") {
        sendError(res, 405, uiStrings.methodNotAllowed);
        return;
      }
      tryServeStatic(res, req, distUiDir, pathname, defaultLocale);
    })().catch((err) => {
      if (!res.headersSent) {
        sendError(res, 500, err instanceof Error ? err.message : String(err));
      } else {
        res.end();
      }
    });
  });
  await new Promise((resolve, reject) => {
    const onError = (err) => {
      server.off("listening", onListening);
      reject(err);
    };
    const onListening = () => {
      server.off("error", onError);
      resolve();
    };
    server.once("error", onError);
    server.once("listening", onListening);
    server.listen(requestedPort, "127.0.0.1");
  });
  const addr = server.address();
  if (!addr || typeof addr === "string") {
    eventsHub.close();
    actionRunner.stopAll();
    server.close();
    throw new Error("Failed to determine bound port for UI server");
  }
  boundPort = addr.port;
  const url = `http://127.0.0.1:${boundPort}/?t=${token}`;
  const idle = options.idle;
  if (idle) {
    lastRequest = now();
    idleTimer = setInterval(() => {
      if (openRequests > 0 || now() - lastRequest < idle.ms) return;
      clearInterval(idleTimer);
      idle.onIdle();
    }, idle.everyMs ?? 6e4);
  }
  const close = async () => {
    clearInterval(idleTimer);
    actionRunner.stopAll();
    const settled = bundleCache.close();
    eventsHub.close();
    if (typeof server.closeAllConnections === "function") {
      server.closeAllConnections();
    }
    await new Promise((resolve, reject) => {
      server.close((err) => err ? reject(err) : resolve());
    });
    await settled;
  };
  return { url, port: boundPort, token, server, close };
}

// src/commands.ts
var VISUAL_GUIDE_TYPE = "guia-visual";
var DEFAULT_IO = {
  log: (msg) => console.log(msg),
  warn: (msg) => console.warn(msg),
  error: (msg) => console.error(msg)
};
function formatVersion(version, build) {
  const parts = [build?.commit, build?.date].filter((p) => Boolean(p));
  return parts.length > 0 ? `${version} (${parts.join(", ")})` : version;
}
function setAsideOutputs(docxPath, stuck = []) {
  const moved = [];
  const pdf = /\.docx$/i.test(docxPath) ? docxPath.replace(/\.docx$/i, ".pdf") : `${docxPath}.pdf`;
  for (const file of [docxPath, pdf]) {
    if (!fs43.existsSync(file)) continue;
    const target = previousOutputPath(file);
    try {
      fs43.rmSync(target, { force: true });
      fs43.renameSync(file, target);
      moved.push(target);
    } catch {
      stuck.push(file);
    }
  }
  return moved;
}
var previousOutputPath = (file) => file.replace(/(\.[^.\\/]+)$/, ".ANTERIOR$1");
function readPackageVersion() {
  const here = path40.dirname(fileURLToPath6(import.meta.url));
  const pkgPath = path40.resolve(here, "..", "package.json");
  const pkg = JSON.parse(fs43.readFileSync(pkgPath, "utf8"));
  return pkg.version ?? "0.0.0";
}
function formatIssue(issue) {
  const loc = issue.line !== void 0 ? `${issue.file}:${issue.line}` : issue.file;
  return `  ${loc} [${issue.code}] ${issue.message}`;
}
function printGroupedIssues(errors, warnings, locale, io, document2) {
  const cli = getStrings(locale).cli;
  const of = document2 ? `${document2} \xB7 ` : "";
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
function parseDirOnlyArgs(command, args, locale) {
  const cli = getStrings(locale).cli;
  let dir = command === "init" ? DEFAULT_DIR : defaultPackageDir();
  let help = false;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--dir") {
      const next = args[i + 1];
      if (!next || next.startsWith("--")) {
        throw new Error(cli.optionRequiresArg("--dir"));
      }
      dir = next;
      i++;
    } else if (arg.startsWith("--dir=")) {
      dir = arg.slice("--dir=".length);
    } else if (arg === "--help" || arg === "-h") {
      help = true;
    } else {
      throw new Error(cli.unknownOption(command, arg));
    }
  }
  return { dir, help };
}
function parseNewArgs(args, locale) {
  const cli = getStrings(locale).cli;
  let dir = defaultPackageDir();
  let type;
  let help = false;
  const custom = {};
  let variant;
  const customFlags = {
    "--id": "id",
    "--title": "title",
    "--code": "code",
    "--view": "view",
    "--app": "application",
    "--chapter-page-break": "chapterPageBreak"
  };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--dir") {
      const next = args[i + 1];
      if (!next || next.startsWith("--")) {
        throw new Error(cli.optionRequiresArg("--dir"));
      }
      dir = next;
      i++;
    } else if (arg.startsWith("--dir=")) {
      dir = arg.slice("--dir=".length);
    } else if (arg === "--help" || arg === "-h") {
      help = true;
    } else if (arg === "--variant") {
      const next = args[i + 1];
      if (!next || next.startsWith("--")) {
        throw new Error(cli.optionRequiresArg("--variant"));
      }
      variant = next;
      i++;
    } else if (arg.startsWith("--variant=")) {
      variant = arg.slice("--variant=".length);
    } else if (arg.startsWith("--")) {
      const eqIdx = arg.indexOf("=");
      const flag = eqIdx >= 0 ? arg.slice(0, eqIdx) : arg;
      if (!(flag in customFlags)) {
        throw new Error(cli.unknownOption("new", arg));
      }
      const value = eqIdx >= 0 ? arg.slice(eqIdx + 1) : args[i + 1];
      if (eqIdx < 0) {
        if (value === void 0 || value.startsWith("--")) {
          throw new Error(cli.optionRequiresArg(flag));
        }
        i++;
      }
      const field = customFlags[flag];
      if (field === "chapterPageBreak") {
        custom.chapterPageBreak = value !== "false";
      } else {
        custom[field] = value;
      }
    } else if (arg.startsWith("-")) {
      throw new Error(cli.unknownOption("new", arg));
    } else if (!type) {
      type = arg;
    } else {
      throw new Error(cli.unknownOption("new", arg));
    }
  }
  return { type, dir, help, variant, ...custom };
}
function parseBuildArgs(args, locale) {
  const cli = getStrings(locale).cli;
  let type;
  let all = false;
  let force = false;
  let dir = defaultPackageDir();
  let out;
  let noPdf = false;
  let help = false;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--dir") {
      const next = args[i + 1];
      if (!next || next.startsWith("--")) {
        throw new Error(cli.optionRequiresArg("--dir"));
      }
      dir = next;
      i++;
    } else if (arg.startsWith("--dir=")) {
      dir = arg.slice("--dir=".length);
    } else if (arg === "--out") {
      const next = args[i + 1];
      if (!next || next.startsWith("--")) {
        throw new Error(cli.optionRequiresArg("--out"));
      }
      out = next;
      i++;
    } else if (arg.startsWith("--out=")) {
      out = arg.slice("--out=".length);
    } else if (arg === "--all") {
      all = true;
    } else if (arg === "--force") {
      force = true;
    } else if (arg === "--no-pdf") {
      noPdf = true;
    } else if (arg === "--help" || arg === "-h") {
      help = true;
    } else if (arg.startsWith("-")) {
      throw new Error(cli.unknownOption("build", arg));
    } else if (!type) {
      type = arg;
    } else {
      throw new Error(cli.unknownOption("build", arg));
    }
  }
  return { type, all, force, dir, out, noPdf, help };
}
function parseLintArgs(args, locale) {
  const cli = getStrings(locale).cli;
  let type;
  let dir = defaultPackageDir();
  let refs = false;
  let verbose = false;
  let help = false;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--dir") {
      const next = args[i + 1];
      if (!next || next.startsWith("--")) {
        throw new Error(cli.optionRequiresArg("--dir"));
      }
      dir = next;
      i++;
    } else if (arg.startsWith("--dir=")) {
      dir = arg.slice("--dir=".length);
    } else if (arg === "--refs") {
      refs = true;
    } else if (arg === "--verbose") {
      verbose = true;
    } else if (arg === "--help" || arg === "-h") {
      help = true;
    } else if (arg.startsWith("-")) {
      throw new Error(cli.unknownOption("lint", arg));
    } else if (!type) {
      type = arg;
    } else {
      throw new Error(cli.unknownOption("lint", arg));
    }
  }
  return { type, dir, refs, verbose, help };
}
function parseRecaptureArgs(args, locale) {
  const cli = getStrings(locale).cli;
  let type;
  let dir = defaultPackageDir();
  let only;
  let role;
  let headed = false;
  let dump = false;
  let help = false;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--dir") {
      const next = args[i + 1];
      if (!next || next.startsWith("--")) {
        throw new Error(cli.optionRequiresArg("--dir"));
      }
      dir = next;
      i++;
    } else if (arg.startsWith("--dir=")) {
      dir = arg.slice("--dir=".length);
    } else if (arg === "--only") {
      const next = args[i + 1];
      if (!next || next.startsWith("--")) {
        throw new Error(cli.optionRequiresArg("--only"));
      }
      only = next;
      i++;
    } else if (arg.startsWith("--only=")) {
      only = arg.slice("--only=".length);
    } else if (arg === "--role") {
      const next = args[i + 1];
      if (!next || next.startsWith("--")) {
        throw new Error(cli.optionRequiresArg("--role"));
      }
      role = next;
      i++;
    } else if (arg.startsWith("--role=")) {
      role = arg.slice("--role=".length);
    } else if (arg === "--headed") {
      headed = true;
    } else if (arg === "--dump") {
      dump = true;
    } else if (arg === "--help" || arg === "-h") {
      help = true;
    } else if (arg.startsWith("-")) {
      throw new Error(cli.unknownOption("recapture", arg));
    } else if (!type) {
      type = arg;
    } else {
      throw new Error(cli.unknownOption("recapture", arg));
    }
  }
  return { type, dir, only, role, headed, dump, help };
}
function parseResultsArgs(args, locale) {
  const cli = getStrings(locale).cli;
  let dir = defaultPackageDir();
  let commit2;
  let help = false;
  const positional = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--dir") {
      const next = args[i + 1];
      if (!next || next.startsWith("--")) {
        throw new Error(cli.optionRequiresArg("--dir"));
      }
      dir = next;
      i++;
    } else if (arg.startsWith("--dir=")) {
      dir = arg.slice("--dir=".length);
    } else if (arg === "--commit") {
      const next = args[i + 1];
      if (!next || next.startsWith("--")) {
        throw new Error(cli.optionRequiresArg("--commit"));
      }
      commit2 = next;
      i++;
    } else if (arg.startsWith("--commit=")) {
      commit2 = arg.slice("--commit=".length);
    } else if (arg === "--help" || arg === "-h") {
      help = true;
    } else if (arg.startsWith("-")) {
      throw new Error(cli.unknownOption("results", arg));
    } else {
      positional.push(arg);
    }
  }
  if (positional.length > 3) {
    throw new Error(cli.unknownOption("results", positional[3]));
  }
  return {
    subcommand: positional[0],
    name: positional[1],
    file: positional[2],
    dir,
    ...commit2 ? { commit: commit2 } : {},
    help
  };
}
function parseExtractArgs(args, locale) {
  const cli = getStrings(locale).cli;
  let dir = defaultPackageDir();
  let spdx;
  let cyclonedx;
  let from;
  let help = false;
  const positional = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--dir") {
      const next = args[i + 1];
      if (!next || next.startsWith("--")) {
        throw new Error(cli.optionRequiresArg("--dir"));
      }
      dir = next;
      i++;
    } else if (arg.startsWith("--dir=")) {
      dir = arg.slice("--dir=".length);
    } else if (arg === "--spdx") {
      const next = args[i + 1];
      if (!next || next.startsWith("--")) {
        throw new Error(cli.optionRequiresArg("--spdx"));
      }
      spdx = next;
      i++;
    } else if (arg.startsWith("--spdx=")) {
      spdx = arg.slice("--spdx=".length);
    } else if (arg === "--cyclonedx") {
      const next = args[i + 1];
      if (!next || next.startsWith("--")) {
        throw new Error(cli.optionRequiresArg("--cyclonedx"));
      }
      cyclonedx = next;
      i++;
    } else if (arg.startsWith("--cyclonedx=")) {
      cyclonedx = arg.slice("--cyclonedx=".length);
    } else if (arg === "--from") {
      const next = args[i + 1];
      if (!next || next.startsWith("--")) {
        throw new Error(cli.optionRequiresArg("--from"));
      }
      from = next;
      i++;
    } else if (arg.startsWith("--from=")) {
      from = arg.slice("--from=".length);
    } else if (arg === "--help" || arg === "-h") {
      help = true;
    } else if (arg.startsWith("-")) {
      throw new Error(cli.unknownOption("extract", arg));
    } else {
      positional.push(arg);
    }
  }
  if (positional.length > 1) {
    throw new Error(cli.unknownOption("extract", positional[1]));
  }
  return {
    subcommand: positional[0],
    dir,
    spdx,
    cyclonedx,
    from,
    help
  };
}
function parseSyncArgs(args, locale) {
  const cli = getStrings(locale).cli;
  let dir = defaultPackageDir();
  let only = [];
  let skip = [];
  let force = false;
  let dryRun = false;
  let help = false;
  const valueOf = (opt, i) => {
    const next = args[i + 1];
    if (!next || next.startsWith("--")) throw new Error(cli.optionRequiresArg(opt));
    return next;
  };
  const list = (v) => v.split(",").map((x) => x.trim()).filter(Boolean);
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--dir") {
      dir = valueOf("--dir", i);
      i++;
    } else if (arg.startsWith("--dir=")) {
      dir = arg.slice("--dir=".length);
    } else if (arg === "--only") {
      only = list(valueOf("--only", i));
      i++;
    } else if (arg.startsWith("--only=")) {
      only = list(arg.slice("--only=".length));
    } else if (arg === "--skip") {
      skip = list(valueOf("--skip", i));
      i++;
    } else if (arg.startsWith("--skip=")) {
      skip = list(arg.slice("--skip=".length));
    } else if (arg === "--force") {
      force = true;
    } else if (arg === "--dry-run") {
      dryRun = true;
    } else if (arg === "--help" || arg === "-h") {
      help = true;
    } else {
      throw new Error(cli.unknownOption("sync", arg));
    }
  }
  return { dir, only, skip, force, dryRun, help };
}
function parseCheckArgs(args, locale) {
  const cli = getStrings(locale).cli;
  let dir = defaultPackageDir();
  let final = false;
  let json = false;
  let brief = false;
  let layout = false;
  let type;
  let verbose = false;
  let help = false;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--dir") {
      const next = args[i + 1];
      if (!next || next.startsWith("--")) {
        throw new Error(cli.optionRequiresArg("--dir"));
      }
      dir = next;
      i++;
    } else if (arg.startsWith("--dir=")) {
      dir = arg.slice("--dir=".length);
    } else if (arg === "--final") {
      final = true;
    } else if (arg === "--json") {
      json = true;
    } else if (arg === "--brief") {
      brief = true;
    } else if (arg === "--layout") {
      layout = true;
    } else if (arg === "--verbose") {
      verbose = true;
    } else if (arg === "--help" || arg === "-h") {
      help = true;
    } else if (!arg.startsWith("-") && !type) {
      type = arg;
    } else {
      throw new Error(cli.unknownOption("check", arg));
    }
  }
  if (type && !layout) {
    throw new Error(cli.unknownOption("check", type));
  }
  return { dir, final, json, brief, layout, ...type ? { type } : {}, verbose, help };
}
function detectLocaleFromDir(configDir) {
  try {
    return loadPackage(configDir).config.locale;
  } catch {
    return "es";
  }
}
function warnIfLegacy(pkg, io) {
  if (pkg.mode === "legacy") {
    io.warn(getStrings(pkg.config.locale).cli.legacyDeprecationNotice);
  }
}
function takeDocs(args, locale) {
  const cli = getStrings(locale).cli;
  const rest = [];
  let raw;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--docs") {
      const next = args[i + 1];
      if (!next || next.startsWith("--")) throw new Error(cli.optionRequiresArg("--docs"));
      raw = raw ? `${raw},${next}` : next;
      i++;
    } else if (arg.startsWith("--docs=")) {
      raw = raw ? `${raw},${arg.slice("--docs=".length)}` : arg.slice("--docs=".length);
    } else {
      rest.push(arg);
    }
  }
  if (raw === void 0) return { rest };
  const names = raw.split(",").map((n) => n.trim()).filter(Boolean);
  const unknown = names.filter((n) => !DOCUMENT_TYPES.includes(n));
  if (names.length === 0 || unknown.length > 0) {
    throw new Error(cli.initBadDocs(unknown, [...DOCUMENT_TYPES]));
  }
  return { rest, docs: names };
}
async function runInit(args, deps = {}) {
  const io = deps.io ?? DEFAULT_IO;
  const { rest: afterDocs, docs } = takeDocs(args, "es");
  const { rest: afterView, view } = takeView(afterDocs, "es");
  const internal = afterView.includes("--internal");
  const rest = afterView.filter((a) => a !== "--internal");
  const { dir, help } = parseDirOnlyArgs("init", rest, "es");
  if (help) {
    io.log(getStrings("es").cli.usage);
    return 0;
  }
  const configDir = path40.resolve(dir);
  const locale = detectLocaleFromDir(configDir);
  const cli = getStrings(locale).cli;
  if (view && docs && !docs.includes("manual-usuario")) throw new Error(cli.viewOnlyManual);
  let created;
  let skipped;
  if (docs) {
    if (hasPackageManifest(configDir)) throw new Error(cli.initExists(configDir));
    const result = createPackage({
      packageDir: configDir,
      repoDir: setupRepoDir(configDir),
      types: docs,
      gitProbe: deps.gitProbe,
      templatePath: deps.templatePath,
      io,
      internal
    });
    if (result.blocked !== void 0) throw new Error(getStrings(locale).ui.setupBlocked(result.blocked));
    ({ created, skipped } = result);
  } else {
    const manifest = buildInitManifest(DEFAULT_MANIFEST_YAML, detectRepoFacts(path40.resolve(configDir, "..", ".."), deps.gitProbe));
    ({ created, skipped } = scaffoldPackage({
      configDir,
      manifest: internal ? internalManifest(manifest) : manifest,
      templatePath: deps.templatePath,
      locale,
      io
    }));
  }
  if (view && setManualFields(path40.join(configDir, MANIFEST_FILENAME), "manual-usuario", { view }) === "unknown") {
    throw new Error(cli.manualNotFoundKey("manual-usuario", []));
  }
  io.log(cli.initDone(created, skipped));
  if (created > 0) {
    io.log("");
    io.log(cli.initChecklistTitle);
    for (const item of internal ? cli.initChecklistInternal : cli.initChecklist) io.log(`  - ${item}`);
  }
  return 0;
}
async function runDoctor(args, deps = {}) {
  const io = deps.io ?? DEFAULT_IO;
  const json = args.includes("--json");
  const { dir, help } = parseDirOnlyArgs("doctor", args.filter((a) => a !== "--json"), "es");
  if (help) {
    io.log(getStrings("es").cli.usage);
    return 0;
  }
  const configDir = path40.resolve(dir);
  const locale = detectLocaleFromDir(configDir);
  const report = await runDoctorChecks(configDir, locale, deps.doctorProbes ?? defaultDoctorProbes);
  if (json) {
    io.log(JSON.stringify(report, null, 2));
  } else {
    for (const line of formatDoctorReport(report, locale)) io.log(line);
  }
  return report.ok ? 0 : 1;
}
async function runNew(args, deps = {}) {
  const io = deps.io ?? DEFAULT_IO;
  const { type, dir, help, variant, view: rawView, application, ...customFields } = parseNewArgs(args, "es");
  if (help) {
    io.log(getStrings("es").cli.usage);
    return 0;
  }
  const configDir = path40.resolve(dir);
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
  const isManual = type === "manual-usuario";
  if (!isManual && (rawView !== void 0 || application !== void 0)) {
    io.error(cli.viewOnlyManual);
    return 1;
  }
  const view = parseView(rawView, locale);
  const isExtraManual = isManual && (customFields.id !== void 0 || customFields.code !== void 0);
  const plainFields = isManual && !isExtraManual && (view || application || customFields.title) ? { view, application, title: customFields.title } : null;
  if (isCustom || isExtraManual) {
    const problems = customDocumentProblems(locale, customFields);
    if (problems.length > 0) {
      io.error(cli.newCustomProblems(problems));
      return 1;
    }
  }
  const pkg = loadPackage(configDir);
  if (pkg.mode !== "manifest") {
    io.error(getStrings(pkg.config.locale).cli.newRequiresManifest);
    return 1;
  }
  const pkgCli = getStrings(pkg.config.locale).cli;
  const key = isCustom || isExtraManual ? customFields.id : type;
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
      (d) => resolveDocumentEntry(d, pkg.config.locale).sigla === customFields.code
    );
    if (clash) {
      io.error(pkgCli.newCustomProblems([getStrings(pkg.config.locale).manifest.customCodeDuplicate(customFields.code)]));
      return 1;
    }
  }
  if (variant !== void 0) {
    if (type !== "manual-despliegue") {
      io.error(pkgCli.newVariantOnlyDeployment);
      return 1;
    }
    if (!DEPLOYMENT_VARIANTS.includes(variant)) {
      io.error(pkgCli.newVariantInvalid(variant, [...DEPLOYMENT_VARIANTS]));
      return 1;
    }
    const docDir = path40.join(configDir, "documents", key);
    if (!canUseVariant(docDir, variant)) {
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
    ...type === "manual-despliegue" ? {
      variant: variant ?? detectDeploymentVariant(path40.resolve(pkg.dir, pkg.manifest?.delivery.source?.repo ?? "../.."), Boolean(pkg.config.app?.android)),
      explicitVariant: variant !== void 0
    } : {}
  });
  if (isExtraManual) {
    setCoverTitle(path40.join(configDir, "documents", key), DOCUMENT_CATALOG["manual-usuario"].titles.es, customFields.title);
  }
  const added = addDocumentToManifest(pkg.configPath, {
    type,
    ...isCustom || isExtraManual ? {
      id: key,
      title: customFields.title,
      code: customFields.code,
      ...customFields.chapterPageBreak === false ? { chapterPageBreak: false } : {}
    } : {},
    ...isExtraManual ? { view: view === "computer" ? void 0 : view, application } : {},
    version: "1.0",
    status: "draft"
  });
  if (added) {
    io.log(pkgCli.newManifestAdded(key, pkg.configPath));
  } else {
    io.log(pkgCli.newManifestExists(key, pkg.configPath));
  }
  io.log(pkgCli.newDone(key, created, skipped));
  return plainFields ? applyManualFields(configDir, key, plainFields, io) : 0;
}
function parseView(value, locale) {
  if (value === void 0) return void 0;
  if (!isManualView(value)) throw new Error(getStrings(locale).cli.viewInvalid(value, [...MANUAL_VIEWS]));
  return value;
}
function takeView(args, locale) {
  const rest = [];
  let raw;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--view") {
      const next = args[++i];
      if (!next || next.startsWith("--")) throw new Error(getStrings(locale).cli.optionRequiresArg("--view"));
      raw = next;
    } else if (arg.startsWith("--view=")) {
      raw = arg.slice("--view=".length);
    } else {
      rest.push(arg);
    }
  }
  return { rest, view: parseView(raw, locale) };
}
async function applyManualFields(configDir, key, fields, io) {
  const pkg = loadPackage(configDir);
  const cli = getStrings(pkg.config.locale).cli;
  const manuals = [...pkg.documents, ...pkg.excluded].filter(isUserManual);
  const doc = manuals.find((d) => d.type === key);
  if (!doc || pkg.mode !== "manifest") {
    io.error(cli.manualNotFoundKey(key, manuals.map((d) => d.type)));
    return 1;
  }
  const change = fields.view ? await viewChange(doc.dir, doc.view ?? "computer", fields.view, pkg.config.locale) : null;
  if (setManualFields(pkg.configPath, key, fields) === "unknown") {
    io.error(cli.manualNotFoundKey(key, manuals.map((d) => d.type)));
    return 1;
  }
  if (fields.title) setCoverTitle(doc.dir, doc.title, fields.title);
  io.log(cli.manualUpdated(key));
  if (change) io.log(change.message);
  return 0;
}
async function runManual(args, deps = {}) {
  const io = deps.io ?? DEFAULT_IO;
  const flags = { "--view": "view", "--title": "title", "--app": "application", "--dir": "dir" };
  const values = {};
  const names = [];
  for (let i = 0; i < args.length; i++) {
    const eq = args[i].indexOf("=");
    const flag = args[i].startsWith("--") && eq >= 0 ? args[i].slice(0, eq) : args[i];
    if (flag in flags) {
      const value = eq >= 0 ? args[i].slice(eq + 1) : args[++i];
      if (!value || value.startsWith("--")) throw new Error(getStrings("es").cli.optionRequiresArg(flag));
      values[flags[flag]] = value;
    } else names.push(args[i]);
  }
  const [key, ...extra] = names;
  const { dir = defaultPackageDir(), title, application } = values;
  if (!key || extra.length > 0 || key.startsWith("-") || !values.view && !title && !application) {
    io.error(getStrings("es").cli.usage);
    return 1;
  }
  const configDir = path40.resolve(dir);
  const view = parseView(values.view, detectLocaleFromDir(configDir));
  return applyManualFields(configDir, key, { view, title, application }, io);
}
function notInDelivery(pkg, type) {
  const cli = getStrings(pkg.config.locale).cli;
  if (pkg.excluded.some((d) => d.type === type)) return `${cli.documentAlready(type, false)} \u2192 handover include ${type}`;
  return cli.docNotInManifest(type, pkg.documents.map((d) => d.type));
}
async function runInclusion(command, args, deps = {}) {
  const io = deps.io ?? DEFAULT_IO;
  const rest = [...args];
  const at = rest.indexOf("--dir");
  const dir = at >= 0 ? rest.splice(at, 2)[1] : defaultPackageDir();
  const [key, ...extra] = rest;
  if (!key || !dir || extra.length > 0 || key.startsWith("-")) {
    io.error(getStrings("es").cli.usage);
    return 1;
  }
  const pkg = loadPackage(path40.resolve(dir));
  const cli = getStrings(pkg.config.locale).cli;
  const include = command === "include";
  const result = pkg.mode === "manifest" ? setDocumentIncluded(pkg.configPath, key, include) : "unknown";
  if (result === "unknown") {
    io.error(cli.documentUnknown(key, [...pkg.documents, ...pkg.excluded].map((d) => d.type)));
    return 1;
  }
  io.log(result === "unchanged" ? cli.documentAlready(key, include) : include ? cli.documentIncluded(key) : cli.documentExcluded(key));
  return 0;
}
function rewriteMigratedLogoPath(logo, configDir, legacyManualDir) {
  if (!logo) {
    return logo;
  }
  const resolvedLogo = path40.resolve(configDir, logo);
  const relToLegacy = path40.relative(legacyManualDir, resolvedLogo);
  if (relToLegacy !== "" && !relToLegacy.startsWith("..") && !path40.isAbsolute(relToLegacy)) {
    return path40.posix.join("documents/manual-usuario", relToLegacy.replace(/\\/g, "/"));
  }
  return logo;
}
async function runMigrate(args, deps = {}) {
  const io = deps.io ?? DEFAULT_IO;
  const { dir, help } = parseDirOnlyArgs("migrate", args, "es");
  if (help) {
    io.log(getStrings("es").cli.usage);
    return 0;
  }
  const configDir = path40.resolve(dir);
  const legacyConfigPath = path40.join(configDir, LEGACY_CONFIG_FILENAME);
  const legacyManualDir = path40.join(configDir, "manual-usuario");
  const manifestPath = path40.join(configDir, MANIFEST_FILENAME);
  const targetDocumentsDir = path40.join(configDir, "documents");
  const targetManualDir = path40.join(targetDocumentsDir, "manual-usuario");
  if (!fs43.existsSync(legacyConfigPath)) {
    io.error(getStrings("es").cli.migrateNoLegacyConfig(legacyConfigPath));
    return 1;
  }
  const config = loadConfig(legacyConfigPath);
  const cli = getStrings(config.locale).cli;
  if (fs43.existsSync(manifestPath)) {
    io.error(cli.migrateTargetExists(manifestPath));
    return 1;
  }
  const hasLegacyManual = fs43.existsSync(legacyManualDir);
  if (hasLegacyManual && fs43.existsSync(targetManualDir)) {
    io.error(cli.migrateTargetExists(targetManualDir));
    return 1;
  }
  const createdDocumentsDir = hasLegacyManual && !fs43.existsSync(targetDocumentsDir);
  const rewrittenLogo = hasLegacyManual ? rewriteMigratedLogoPath(config.brand.logo, configDir, legacyManualDir) : config.brand.logo;
  const migratedConfig = rewrittenLogo !== config.brand.logo ? { ...config, brand: { ...config.brand, logo: rewrittenLogo } } : config;
  const manifestYaml = buildManifestYamlFromLegacy(migratedConfig);
  let movedManual = false;
  let wroteManifest = false;
  try {
    if (hasLegacyManual) {
      fs43.mkdirSync(targetDocumentsDir, { recursive: true });
      fs43.renameSync(legacyManualDir, targetManualDir);
      movedManual = true;
    }
    fs43.writeFileSync(manifestPath, manifestYaml, "utf8");
    wroteManifest = true;
    fs43.unlinkSync(legacyConfigPath);
  } catch (err) {
    if (wroteManifest) {
      try {
        fs43.unlinkSync(manifestPath);
      } catch {
      }
    }
    if (movedManual) {
      try {
        fs43.renameSync(targetManualDir, legacyManualDir);
        if (createdDocumentsDir) {
          fs43.rmdirSync(targetDocumentsDir);
        }
      } catch {
      }
    } else if (createdDocumentsDir) {
      try {
        fs43.rmdirSync(targetDocumentsDir);
      } catch {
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
function selectDocumentsForBuild(pkg, type, all, out, io) {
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
function loadPackageData(pkg) {
  if (pkg.mode !== "manifest") {
    return {
      findings: [],
      results: [],
      dependencies: null,
      dependencyNotes: { purposes: {}, exceptions: {}, licenses: {} }
    };
  }
  const findings = loadFindings(path40.join(pkg.dir, FINDINGS_FILENAME), pkg.config.locale);
  const results = loadAllResults(pkg.dir, pkg.config.locale);
  const dependencies = loadDependenciesData(pkg.dir, pkg.config.locale);
  const dependencyNotes = loadDependenciesNotes(pkg.dir, pkg.config.locale);
  return { findings, results, dependencies, dependencyNotes };
}
async function runLint(args, deps = {}) {
  const io = deps.io ?? DEFAULT_IO;
  const { type, dir, refs, verbose, help } = parseLintArgs(args, "es");
  if (help) {
    io.log(getStrings("es").cli.usage);
    return 0;
  }
  const configDir = path40.resolve(dir);
  let pkg;
  let config;
  let locale = "es";
  try {
    pkg = loadPackage(configDir);
    config = pkg.config;
    locale = config.locale;
    warnIfLegacy(pkg, io);
  } catch (err) {
    if (fs43.existsSync(path40.join(configDir, MANIFEST_FILENAME)) || fs43.existsSync(path40.join(configDir, LEGACY_CONFIG_FILENAME))) {
      io.error(err instanceof Error ? err.message : String(err));
      return 1;
    }
    pkg = void 0;
    config = void 0;
  }
  const cli = getStrings(locale).cli;
  if (!pkg) {
    const manualDir = path40.join(configDir, "manual-usuario");
    const source = loadDocumentSource(manualDir, "manual-usuario");
    if (!source) {
      io.error(cli.manualNotFound(manualDir));
      return 1;
    }
    const parsed = parseManual(source.markdown);
    const result = await lintManual({
      dir: configDir,
      config: void 0,
      ast: parsed,
      markdownText: source.markdown,
      docRelDir: "manual-usuario",
      sourceMap: source.sourceMap,
      configRelFile: fs43.existsSync(path40.join(configDir, MANIFEST_FILENAME)) ? MANIFEST_FILENAME : LEGACY_CONFIG_FILENAME
    });
    const displayedWarnings = verbose ? result.warnings : groupNoisyWarnings(result.warnings, locale);
    printGroupedIssues(result.errors, displayedWarnings, locale, io);
    io.log(cli.lintSummary(result.errors.length, result.warnings.length));
    return result.errors.length > 0 ? 1 : 0;
  }
  let targets;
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
      docType: documentKind(doc)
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
    io.log("");
    io.log(cli.lintTotal(targets.length, totalErrors, totalWarnings));
  }
  return totalErrors > 0 ? 1 : 0;
}
async function runBuild(args, deps = {}) {
  const io = deps.io ?? DEFAULT_IO;
  const { type, all, force, dir, out, noPdf, help } = parseBuildArgs(args, "es");
  if (help) {
    io.log(getStrings("es").cli.usage);
    return 0;
  }
  const configDir = path40.resolve(dir);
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
  }
  const pkgData = loadPackageData(pkg);
  const kitBuild = formatVersion(readPackageVersion(), typeof define_HANDOVER_BUILD_default !== "undefined" ? define_HANDOVER_BUILD_default : void 0);
  const setAsidePrevious = (doc) => {
    if (out) return true;
    const docx = path40.join(doc.dir, "dist", getDocumentOutputFilename(doc, pkg.mode));
    const stuck = [];
    const moved = setAsideOutputs(docx, stuck);
    const shown = (files) => files.map((f) => path40.relative(configDir, f).replace(/\\/g, "/"));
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
      docType: documentKind(doc)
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
    const outPath = out ? path40.resolve(out) : path40.join(doc.dir, "dist", getDocumentOutputFilename(doc, pkg.mode));
    const pdfSettings = pkg.manifest?.pdf;
    const wantsPdf = !noPdf && pdfSettings?.engine !== "none";
    const pdfPath = /\.docx$/i.test(outPath) ? outPath.replace(/\.docx$/i, ".pdf") : `${outPath}.pdf`;
    const looseImages = doc.type === VISUAL_GUIDE_TYPE ? [...new Set(flowFigures(doc.dir, parsed).map((f) => f.source))] : null;
    const distDir = path40.dirname(outPath);
    if (all && !force && (looseImages === null || listFlowImages(distDir).length === looseImages.length) && (!wantsPdf || fs43.existsSync(pdfPath)) && isOutputCurrent(pkg, doc, outPath, source, parsed, kitBuild)) {
      io.log(cli.buildSkipped(path40.basename(outPath)));
      continue;
    }
    writeGeneratedDiagrams(doc.dir, prepared.generatedDiagrams);
    const diagramSources = collectReferencedDiagrams(doc.dir, parsed);
    if (diagramSources.length > 0) {
      const outcomes = await ensureDiagrams(diagramSources, {
        locale: pkg.config.locale,
        primaryColor: pkg.config.brand.primaryColor,
        font: pkg.config.brand.font,
        display: (abs) => path40.relative(pkg.dir, abs).replace(/\\/g, "/"),
        variant: variantOf(doc),
        renderers: deps.diagrams
      });
      for (const o of outcomes) if (o.status === "stale-used" && o.message) io.warn(o.message);
      const failedDiagrams = outcomes.filter((o) => o.status === "failed");
      if (failedDiagrams.length > 0) {
        for (const o of failedDiagrams) if (o.message) io.error(o.message);
        io.error(getStrings(pkg.config.locale).diagrams.buildFailed(failedDiagrams.length));
        failed = setAsidePrevious(doc);
        continue;
      }
    }
    const { renderDocx } = await import("./render-docx-2USD54YB.js");
    const buffer = await renderDocx({
      manual: parsed,
      config: pkg.config,
      manualDir: doc.dir,
      configDir,
      chapterPageBreak: doc.chapterPageBreak,
      landscape: doc.landscape
    });
    fs43.mkdirSync(path40.dirname(outPath), { recursive: true });
    fs43.writeFileSync(outPath, buffer);
    for (const file of [outPath, pdfPath]) {
      try {
        fs43.rmSync(previousOutputPath(file), { force: true });
      } catch {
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
          footer: product ? `${product.name} v${product.version}` : "",
          renderers
        });
        if (written.length > 0) io.log(cli.flowImages(written.length, path40.join(distDir, FLOW_IMAGES_DIR)));
      } finally {
        if (!deps.diagrams) await renderers.close?.();
      }
    }
    writeBuildInputsManifest(outPath, pkg, doc, source, parsed, kitBuild);
    io.log(cli.buildSuccess(outPath, parsed.counts));
    if (wantsPdf) {
      try {
        fs43.rmSync(pdfPath, { force: true });
      } catch {
      }
      const convertPdf = deps.convertPdf ?? ((d, p) => convertDocxToPdf(d, p, {
        ...pdfSettings ? { engine: pdfSettings.engine } : {},
        ...pdfSettings?.image ? { dockerImage: pdfSettings.image } : {}
      }));
      const pdfResult = await convertPdf(outPath, pdfPath);
      io.log(cli.pdfResult(pdfResult.method, pdfResult.fieldsUpdated));
      if ((pdfResult.method === "none" || pdfResult.method === "libreoffice" && !pdfResult.fieldsUpdated) && pdfResult.message) io.warn(pdfResult.message);
    }
  }
  return failed ? 1 : 0;
}
async function runDiagrams(args, deps = {}) {
  const io = deps.io ?? DEFAULT_IO;
  let dir = defaultPackageDir();
  let force = false;
  let prune = false;
  let checkOnly = false;
  let onlyType;
  let onlyFile;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    const cliEs = getStrings("es").cli;
    if (!arg.startsWith("-") && onlyType === void 0 && onlyFile === void 0) {
      if (isFlowSource(arg) || /[\\/]/.test(arg)) {
        onlyFile = arg;
      } else {
        onlyType = arg;
      }
    } else if (arg === "--check") {
      checkOnly = true;
    } else if (arg === "--prune") {
      prune = true;
    } else if (arg === "--dir") {
      const next = args[i + 1];
      if (!next || next.startsWith("--")) throw new Error(cliEs.optionRequiresArg("--dir"));
      dir = next;
      i++;
    } else if (arg.startsWith("--dir=")) {
      dir = arg.slice("--dir=".length);
    } else if (arg === "--force") {
      force = true;
    } else if (arg === "--help" || arg === "-h") {
      io.log(cliEs.usage);
      return 0;
    } else {
      throw new Error(cliEs.unknownOption("diagrams", arg));
    }
  }
  const configDir = path40.resolve(dir);
  const pkg = loadPackage(configDir);
  warnIfLegacy(pkg, io);
  const d = getStrings(pkg.config.locale).diagrams;
  const pkgData = loadPackageData(pkg);
  const display = (abs) => path40.relative(pkg.dir, abs).replace(/\\/g, "/");
  if (onlyFile !== void 0) {
    const resolvedFile = path40.resolve(onlyFile);
    if (!fs43.existsSync(resolvedFile)) {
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
          io.error(`${display(resolvedFile)}:
${err.message}`);
        } else {
          io.error(err instanceof Error ? err.message : String(err));
        }
        io.log(d.summary(0, 0, 1));
        return 1;
      }
    }
  }
  if (onlyType !== void 0 && !pkg.documents.some((x) => x.type === onlyType)) {
    io.error(notInDelivery(pkg, onlyType));
    return 1;
  }
  const sources = /* @__PURE__ */ new Set();
  const wide = /* @__PURE__ */ new Set();
  const portrait = /* @__PURE__ */ new Set();
  const collect = (doc, source) => {
    sources.add(source);
    (variantOf(doc) === "wide" ? wide : portrait).add(source);
  };
  const orphans = [];
  if (onlyFile !== void 0) {
    const resolvedFile = path40.resolve(onlyFile);
    sources.add(resolvedFile);
    portrait.add(resolvedFile);
  } else {
    for (const doc of pkg.documents) {
      if (onlyType !== void 0 && doc.type !== onlyType) continue;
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
    let problems2 = 0;
    for (const flowFile of flows) {
      try {
        loadFlow(flowFile, pkg.config.locale);
        valid++;
      } catch (err) {
        problems2++;
        if (err instanceof FlowError) {
          io.error(`${display(flowFile)}:
${err.message}`);
        } else {
          io.error(err instanceof Error ? err.message : String(err));
        }
      }
    }
    io.log(d.summary(0, valid, problems2));
    return problems2 > 0 ? 1 : 0;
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
  const outcomes = [];
  const ordered = [...sources].sort();
  for (const variant of ["portrait", "wide"]) {
    const wanted = ordered.filter(
      (s) => variant === "wide" ? wide.has(s) && isFlowSource(s) : portrait.has(s) || !isFlowSource(s)
    );
    if (wanted.length === 0) continue;
    outcomes.push(
      ...await ensureDiagrams(wanted, {
        locale: pkg.config.locale,
        primaryColor: pkg.config.brand.primaryColor,
        font: pkg.config.brand.font,
        force,
        display,
        variant,
        renderers: deps.diagrams
      })
    );
  }
  let rendered = 0;
  let cached2 = 0;
  let problems = 0;
  for (const o of outcomes) {
    if (o.status === "rendered") {
      rendered++;
      io.log(d.rendered(display(o.source)));
    } else if (o.status === "cached") {
      cached2++;
      io.log(d.cached(display(o.source)));
    } else {
      problems++;
      if (o.message) io.error(o.message);
    }
  }
  io.log(d.summary(rendered, cached2, problems));
  return problems > 0 ? 1 : 0;
}
async function runRecaptureCommand(args, deps = {}) {
  const io = deps.io ?? DEFAULT_IO;
  const { type, dir, only, role, headed, dump, help } = parseRecaptureArgs(args, "es");
  if (help) {
    io.log(getStrings("es").cli.usage);
    return 0;
  }
  const configDir = path40.resolve(dir);
  const pkg = loadPackage(configDir);
  warnIfLegacy(pkg, io);
  const cli = getStrings(pkg.config.locale).cli;
  const docType = type ?? "manual-usuario";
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
        android: pkg.config.app.android
      }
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
  let docDir;
  let foundDoc;
  if (pkg.mode === "legacy") {
    docDir = path40.join(configDir, "manual-usuario");
  } else {
    const allDocs = [...pkg.documents, ...pkg.excluded];
    if (type !== void 0) {
      foundDoc = allDocs.find((d) => d.type === type);
    } else {
      const activeManual = pkg.documents.find((d) => d.type === "manual-usuario");
      const activeGuide = pkg.documents.find((d) => d.type === "guia-visual");
      const excludedManual = pkg.excluded.find((d) => d.type === "manual-usuario");
      if (activeManual) {
        foundDoc = activeManual;
      } else if (activeGuide && fs43.existsSync(path40.join(activeGuide.dir, "captures"))) {
        foundDoc = activeGuide;
      } else if (excludedManual && fs43.existsSync(path40.join(excludedManual.dir, "captures"))) {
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
      ...pkg.config.app.baseUrl ? { baseUrl: pkg.config.app.baseUrl } : {},
      viewport: pkg.config.app.viewport,
      roles: pkg.config.app.roles,
      ...pkg.config.app.android ? { android: pkg.config.app.android } : {}
    },
    only,
    role,
    headless: !headed,
    locale: pkg.config.locale,
    ...foundDoc?.view === "phone" ? { phone: true } : {}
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
async function runStatus(args, deps = {}) {
  const io = deps.io ?? DEFAULT_IO;
  const { dir, help } = parseDirOnlyArgs("status", args, "es");
  if (help) {
    io.log(getStrings("es").cli.usage);
    return 0;
  }
  const configDir = path40.resolve(dir);
  const pkg = loadPackage(configDir);
  warnIfLegacy(pkg, io);
  const strings = getStrings(pkg.config.locale);
  const cli = strings.cli;
  if (pkg.mode === "legacy") {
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
      docType: documentKind(doc)
    });
    const chapters = analyzeMandatoryChapters(parsed, pkg.config);
    const proceduresCount = countProcedures(parsed, pkg.config.locale);
    let recipesCount = 0;
    const capturesDir = path40.join(doc.dir, "captures");
    if (fs43.existsSync(capturesDir) && fs43.statSync(capturesDir).isDirectory()) {
      try {
        const shots = await listRecipeShots(doc.dir, pkg.config.locale);
        recipesCount = shots.length;
      } catch {
        recipesCount = 0;
      }
    }
    const outFileName = getDocumentOutputFilename(doc, pkg.mode);
    const docxPath = path40.join(doc.dir, "dist", outFileName);
    let lastBuildDate = null;
    if (fs43.existsSync(docxPath)) {
      lastBuildDate = fs43.statSync(docxPath).mtime.toISOString();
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
  const manifest = pkg.manifest;
  const pkgData = loadPackageData(pkg);
  const checkResult = await checkPackage({ pkg, pkgData, final: false });
  io.log(
    cli.statusPackageTitle(
      manifest.delivery.product.name,
      manifest.delivery.product.version,
      manifest.delivery.codePrefix
    )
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
      `  ${cli.statusFindingsSummary(findingsSummary.total, findingsSummary.open, findingsSummary.openBySeverity)}`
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
          r.dirty
        )}`
      );
    }
  }
  let schemaData = null;
  let schemaNotes = schemaNotesSchema.parse({});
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
  let apiData = null;
  let apiNotes = apiNotesSchema.parse({});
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
        { operations: apiData.operations.length, tags: new Set(apiData.operations.map((o) => o.tags[0] ?? "")).size },
        apiData.commit.slice(0, 7),
        formatResultDate(apiData.extractedAt, pkg.config.locale),
        apiData.dirty
      )}`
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
        schemaData.dirty
      )}`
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
        pkgData.dependencies.dirty
      )}`
    );
  }
  for (const doc of pkg.documents) {
    const statusLabel = strings.documentStatuses[doc.status];
    io.log("");
    io.log(cli.statusDocHeader(doc.type, doc.code, doc.version, statusLabel));
    const outFileName = getDocumentOutputFilename(doc, pkg.mode);
    const docxPath = path40.join(doc.dir, "dist", outFileName);
    const lastBuildDate = fs43.existsSync(docxPath) ? fs43.statSync(docxPath).mtime.toISOString() : null;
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
        apiNotes
      }
    );
    const lintResult = await lintManual({
      dir: configDir,
      config: pkg.config,
      ast: parsed,
      markdownText: resolvedMarkdown,
      docRelDir: doc.relDir,
      sourceMap: source.sourceMap,
      configRelFile: pkg.configFile,
      docType: documentKind(doc)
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
      `  ${cli.statusLint(varIssues.length + blockIssues.length + lintResult.errors.length, lintResult.warnings.length)}`
    );
    let recipesCount = 0;
    const capturesDir = path40.join(doc.dir, "captures");
    if (fs43.existsSync(capturesDir) && fs43.statSync(capturesDir).isDirectory()) {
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
async function runResults(args, deps = {}) {
  const io = deps.io ?? DEFAULT_IO;
  const { subcommand, name, file, dir, commit: commit2, help } = parseResultsArgs(args, "es");
  if (help) {
    io.log(getStrings("es").cli.usage);
    return 0;
  }
  const configDir = path40.resolve(dir);
  const locale = detectLocaleFromDir(configDir);
  const cli = getStrings(locale).cli;
  if (subcommand !== "import" || !name || !file) {
    io.error(cli.resultsMissingSubcommand);
    return 1;
  }
  const pkg = loadPackage(configDir);
  if (pkg.mode !== "manifest" || !pkg.manifest) {
    io.error(getStrings(pkg.config.locale).cli.resultsRequiresManifest);
    return 1;
  }
  const repoRel = pkg.manifest.delivery.source?.repo ?? "../..";
  const repoDir = path40.resolve(configDir, repoRel);
  const { outPath, result } = importTestResults({
    packageDir: configDir,
    name,
    filePath: file,
    repoDir,
    locale: pkg.config.locale,
    ...commit2 ? { commit: commit2 } : {}
  });
  io.log(
    getStrings(pkg.config.locale).results.imported(
      result.name,
      result.format,
      outPath,
      result,
      result.commit.slice(0, 7),
      result.dirty
    )
  );
  if (result.suiteErrors) {
    io.warn(getStrings(pkg.config.locale).results.suiteErrorsWarning(result.suiteErrors));
  }
  if (commit2) {
    io.warn(getStrings(pkg.config.locale).results.explicitCommitNotice(result.commit.slice(0, 7)));
  }
  return 0;
}
function parseTestArgs(args, locale) {
  const cli = getStrings(locale).cli;
  const sep = args.indexOf("--");
  const own = sep === -1 ? args : args.slice(0, sep);
  const command = sep === -1 ? [] : args.slice(sep + 1);
  let dir = defaultPackageDir();
  let report;
  let cwd;
  let allowDirty = false;
  let help = false;
  const positional = [];
  const valueOf = (flag, i) => {
    const next = own[i + 1];
    if (!next || next.startsWith("--")) throw new Error(cli.optionRequiresArg(flag));
    return next;
  };
  for (let i = 0; i < own.length; i++) {
    const arg = own[i];
    if (arg === "--dir") {
      dir = valueOf("--dir", i);
      i++;
    } else if (arg.startsWith("--dir=")) {
      dir = arg.slice("--dir=".length);
    } else if (arg === "--report") {
      report = valueOf("--report", i);
      i++;
    } else if (arg.startsWith("--report=")) {
      report = arg.slice("--report=".length);
    } else if (arg === "--cwd") {
      cwd = valueOf("--cwd", i);
      i++;
    } else if (arg.startsWith("--cwd=")) {
      cwd = arg.slice("--cwd=".length);
    } else if (arg === "--allow-dirty") {
      allowDirty = true;
    } else if (arg === "--help" || arg === "-h") {
      help = true;
    } else if (arg.startsWith("-")) {
      throw new Error(cli.unknownOption("test", arg));
    } else {
      positional.push(arg);
    }
  }
  if (positional.length > 1) throw new Error(cli.unknownOption("test", positional[1]));
  return {
    name: positional[0],
    ...report ? { report } : {},
    ...cwd ? { cwd } : {},
    dir,
    allowDirty,
    command,
    help
  };
}
async function runTest(args, deps = {}) {
  const io = deps.io ?? DEFAULT_IO;
  const { name, report, cwd, dir, allowDirty, command, help } = parseTestArgs(args, "es");
  if (help) {
    io.log(getStrings("es").cli.usage);
    return 0;
  }
  const configDir = path40.resolve(dir);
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
  if (pkg.mode !== "manifest" || !pkg.manifest) {
    io.error(getStrings(pkg.config.locale).cli.resultsRequiresManifest);
    return 1;
  }
  const repoDir = path40.resolve(configDir, pkg.manifest.delivery.source?.repo ?? "../..");
  const strings = getStrings(pkg.config.locale).results;
  const { outPath, result, exitCode } = await runTestCommand({
    packageDir: configDir,
    name,
    command,
    report,
    repoDir,
    ...cwd ? { cwd: path40.resolve(cwd) } : {},
    allowDirty,
    locale: pkg.config.locale,
    onStart: (line, where) => io.log(strings.testStarting(line, where)),
    onWarn: (m) => io.warn(m)
  });
  io.log(
    strings.imported(
      result.name,
      result.format,
      outPath,
      result,
      result.commit.slice(0, 7),
      result.dirty
    )
  );
  if (result.suiteErrors) io.warn(strings.suiteErrorsWarning(result.suiteErrors));
  if (exitCode !== 0) {
    io.warn(strings.testNonZeroExit(exitCode ?? -1));
    return 1;
  }
  return 0;
}
async function runExtract(args, deps = {}) {
  const io = deps.io ?? DEFAULT_IO;
  const { subcommand, dir, spdx, cyclonedx, from, help } = parseExtractArgs(args, "es");
  if (help) {
    io.log(getStrings("es").cli.usage);
    return 0;
  }
  const configDir = path40.resolve(dir);
  const locale = detectLocaleFromDir(configDir);
  const cli = getStrings(locale).cli;
  if (subcommand !== "dependencies" && subcommand !== "schema" && subcommand !== "api" && subcommand !== "facts") {
    io.error(cli.extractMissingSubcommand);
    return 1;
  }
  const pkg = loadPackage(configDir);
  if (pkg.mode !== "manifest" || !pkg.manifest) {
    io.error(getStrings(pkg.config.locale).cli.extractRequiresManifest);
    return 1;
  }
  if (subcommand === "facts") {
    try {
      reportFacts(io, pkg, runFactsExtraction(pkg));
      return 0;
    } catch (err) {
      io.error(err instanceof Error ? err.message : String(err));
      return 1;
    }
  }
  if (subcommand === "api") {
    const aStrings = getStrings(pkg.config.locale).api;
    if (!pkg.manifest.api && !from) {
      io.error(aStrings.configMissing);
      return 1;
    }
    const repoDir2 = path40.resolve(configDir, pkg.manifest.delivery.source?.repo ?? "../..");
    try {
      const { outPath, data, skippedRefs } = await extractApi({
        packageDir: configDir,
        repoDir: repoDir2,
        config: pkg.manifest.api ?? { openapi: from, rolesExtension: "x-roles" },
        from,
        locale: pkg.config.locale
      });
      if (skippedRefs.length > 0) {
        io.warn(aStrings.skippedExternalRefs(skippedRefs));
      }
      const tags = new Set(data.operations.map((o) => o.tags[0] ?? "")).size;
      io.log(aStrings.extracted(outPath, data.operations.length, tags, data.commit.slice(0, 7), data.dirty));
      return 0;
    } catch (err) {
      io.error(err instanceof Error ? err.message : String(err));
      return 1;
    }
  }
  if (subcommand === "schema") {
    const sStrings = getStrings(pkg.config.locale).schema;
    if (!pkg.manifest.schema) {
      io.error(sStrings.configMissing);
      return 1;
    }
    const repoDir2 = path40.resolve(configDir, pkg.manifest.delivery.source?.repo ?? "../..");
    try {
      const { outPath, data } = await extractSchema({
        packageDir: configDir,
        repoDir: repoDir2,
        config: pkg.manifest.schema,
        locale: pkg.config.locale,
        log: (m) => io.log(m)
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
  const repoRel = pkg.manifest.delivery.source?.repo ?? "../..";
  const repoDir = path40.resolve(configDir, repoRel);
  const cfgSbom = pkg.manifest.dependencies?.sbom;
  const cfgSbomList = cfgSbom === void 0 ? [] : Array.isArray(cfgSbom) ? cfgSbom : [cfgSbom];
  const sbomFiles = from ? [path40.resolve(from)] : cfgSbomList.map((f) => path40.resolve(repoDir, f));
  const missingSbom = sbomFiles.find((f) => !fs43.existsSync(f));
  if (missingSbom) {
    io.error(
      from ? getStrings(pkg.config.locale).dependencies.sbomFileMissing(from).replace(" (dependencies.sbom)", "") : getStrings(pkg.config.locale).dependencies.sbomFileMissing(path40.relative(repoDir, missingSbom))
    );
    return 1;
  }
  let res;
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
      sbomFiles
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
        res.data.source.sbom.map((s) => s.tool).filter((x) => !!x)
      )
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
      res.data.dirty
    )
  );
  if (res.spdxOutPath) {
    io.log(dStrings.exportedSpdx(res.spdxOutPath));
  }
  if (res.cyclonedxOutPath) {
    io.log(dStrings.exportedCycloneDx(res.cyclonedxOutPath));
  }
  return 0;
}
async function runSetCommit(args, deps = {}) {
  const io = deps.io ?? DEFAULT_IO;
  const cli0 = getStrings("es").cli;
  let dir = defaultPackageDir();
  let ref;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--help" || arg === "-h") {
      io.log(cli0.usage);
      return 0;
    } else if (arg === "--dir") {
      const next = args[i + 1];
      if (!next || next.startsWith("--")) throw new Error(cli0.optionRequiresArg("--dir"));
      dir = next;
      i++;
    } else if (arg.startsWith("--dir=")) {
      dir = arg.slice("--dir=".length);
    } else if (arg.startsWith("-") || ref !== void 0) {
      throw new Error(cli0.unknownOption("set-commit", arg));
    } else {
      ref = arg;
    }
  }
  const pkg = loadPackage(path40.resolve(dir));
  const cli = getStrings(pkg.config.locale).cli;
  if (pkg.mode !== "manifest" || !pkg.manifest) {
    io.error(cli.setCommitRequiresManifest);
    return 1;
  }
  const source = pkg.manifest.delivery.source;
  if (!source) {
    io.error(cli.setCommitNoSource);
    return 1;
  }
  const repoDir = path40.resolve(pkg.dir, source.repo ?? "../..");
  const target = ref ?? "HEAD";
  const commit2 = resolveRef(repoDir, target);
  if (!commit2) {
    io.error(cli.setCommitRefNotFound(target));
    return 1;
  }
  const git = readGitInfo(repoDir, pkg.config.locale, pkg.dir);
  if (git.dirty) {
    io.error(cli.setCommitDirty(git.dirtyFiles ?? []));
    return 1;
  }
  if (source.commit && resolveRef(repoDir, source.commit) === commit2) {
    io.log(cli.setCommitUnchanged(commit2.slice(0, 7)));
  } else {
    const previous = writeDeliveredCommit(pkg.configPath, commit2);
    io.log(cli.setCommitDone(previous ? previous.slice(0, 7) : "-", commit2.slice(0, 7)));
  }
  const stale = staleArtifacts(pkg, repoDir, commit2);
  if (stale.length > 0) io.warn(cli.setCommitStale(stale));
  else io.log(cli.setCommitNothingStale);
  return 0;
}
async function runSync2(args, deps = {}) {
  const io = deps.io ?? DEFAULT_IO;
  const { dir, only, skip, force, dryRun, help } = parseSyncArgs(args, "es");
  if (help) {
    io.log(getStrings("es").cli.usage);
    return 0;
  }
  const configDir = path40.resolve(dir);
  const pkg = loadPackage(configDir);
  const t = getStrings(pkg.config.locale);
  if (pkg.mode !== "manifest" || !pkg.manifest) {
    io.error(t.cli.extractRequiresManifest);
    return 1;
  }
  for (const name of [...only, ...skip]) {
    if (!SYNC_EXTRACTORS.includes(name)) {
      io.error(t.sync.unknownExtractor(name, [...SYNC_EXTRACTORS]));
      return 1;
    }
  }
  return runSync({ pkg, only, skip, force, dryRun, ...io, deps: deps.sync });
}
function formatCheckIssueLine(issue) {
  const loc = issue.file !== void 0 ? issue.line !== void 0 ? `${issue.file}:${issue.line} ` : `${issue.file} ` : "";
  const hint = issue.fix ? `
      \u2192 ${issue.fix}` : "";
  return `  [${issue.level}] ${loc}[${issue.code}] ${issue.message}${hint}`;
}
var REPEATED_ISSUE_LIMIT = 5;
var REPEATED_ISSUE_SHOWN = 3;
function collapseRepeatedIssues(issues, moreIssues) {
  const counts = /* @__PURE__ */ new Map();
  const keyOf = (i) => `${i.area}\0${i.file ?? ""}\0${i.code}`;
  for (const i of issues) counts.set(keyOf(i), (counts.get(keyOf(i)) ?? 0) + 1);
  const seen = /* @__PURE__ */ new Map();
  const out = [];
  for (const i of issues) {
    const key = keyOf(i);
    const total = counts.get(key);
    if (total <= REPEATED_ISSUE_LIMIT) {
      out.push(i);
      continue;
    }
    const n = (seen.get(key) ?? 0) + 1;
    seen.set(key, n);
    if (n <= REPEATED_ISSUE_SHOWN) out.push(i);
    else if (n === REPEATED_ISSUE_SHOWN + 1) {
      out.push({ ...i, line: void 0, fix: void 0, message: moreIssues(total - REPEATED_ISSUE_SHOWN) });
    }
  }
  return out;
}
function formatCheckBriefLine(area, issues, locale) {
  const cStrings = getStrings(locale).check;
  let errors = 0;
  let warnings = 0;
  const counts = /* @__PURE__ */ new Map();
  for (const issue of issues) {
    if (issue.level === "error") errors++;
    else warnings++;
    counts.set(issue.code, (counts.get(issue.code) ?? 0) + 1);
  }
  const top3 = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 3).map(([code, n]) => `${code} (${n})`).join(", ");
  const base = `${area}: ${cStrings.summary(errors, warnings)}`;
  return top3 ? `  ${base} [${top3}]` : `  ${base}`;
}
async function runCheck(args, deps = {}) {
  const io = deps.io ?? DEFAULT_IO;
  const { dir, final, json, brief, layout, type, verbose, help } = parseCheckArgs(args, "es");
  if (help) {
    io.log(getStrings("es").cli.usage);
    return 0;
  }
  const configDir = path40.resolve(dir);
  const pkg = loadPackage(configDir);
  if (!json) {
    warnIfLegacy(pkg, io);
  }
  if (layout) {
    const locale = pkg.config.locale;
    const cli = getStrings(locale).cli;
    const lStrings = getStrings(locale).layout;
    let targets;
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
    const reports = [];
    for (const doc of targets) {
      const outFileName = getDocumentOutputFilename(doc, pkg.mode);
      const docxPath = path40.join(doc.dir, "dist", outFileName);
      const docxRelPath = `${doc.relDir}/dist/${outFileName}`;
      const pdfName2 = outFileName.replace(/\.docx$/i, ".pdf");
      const pdfPath = /\.docx$/i.test(outFileName) ? path40.join(doc.dir, "dist", pdfName2) : void 0;
      const pdfRelPath = pdfPath ? `${doc.relDir}/dist/${pdfName2}` : void 0;
      const source = loadDocumentSource(doc.dir, doc.relDir);
      const headings = source ? parseManual(source.markdown).blocks.filter((b) => b.type === "heading").map((b) => ({ level: b.level, text: b.text })) : void 0;
      const report = await analyzeDocumentLayout({
        document: doc.type,
        docxPath,
        docxRelPath,
        ...pdfPath ? { pdfPath, pdfRelPath } : {},
        ...headings ? { headings } : {},
        locale,
        ...deps.layout?.extractPdfText ? { extractPdfText: deps.layout.extractPdfText } : {},
        ...deps.layout?.isPdftotextAvailable ? { isPdftotextAvailable: deps.layout.isPdftotextAvailable } : {}
      });
      reports.push(report);
    }
    if (json) {
      io.log(JSON.stringify({ documents: reports, note: lStrings.reminder }, null, 2));
      return 0;
    }
    for (const report of reports) {
      const header = report.docx ? `${report.document} (${path40.basename(report.docx)})` : report.document;
      io.log(`${header}:`);
      for (const issue of report.issues) {
        const loc = issue.page !== void 0 ? lStrings.pageLabel(issue.page) : issue.section ? lStrings.sectionLabel(issue.section) : lStrings.docLabel;
        const line = `  [${issue.severity}] ${loc}: ${issue.message} (${issue.detail})`;
        if (issue.severity === "warning") io.warn(line);
        else io.log(line);
      }
      for (const reason of report.skipped) {
        io.log(`  [info] ${lStrings.skippedPrefix(reason)}`);
      }
      if (report.issues.length === 0 && report.skipped.length === 0) {
        io.log(`  ${lStrings.noAlerts}`);
      }
    }
    io.log("");
    io.log(lStrings.reminder);
    return 0;
  }
  const result = await checkPackage({ pkg, final });
  if (json) {
    const payload = result.issues.map((issue) => ({
      rule: issue.code,
      severity: issue.level,
      document: issue.area,
      ...issue.file !== void 0 ? { file: issue.file } : {},
      ...issue.line !== void 0 ? { line: issue.line } : {},
      message: issue.message,
      ...issue.fix !== void 0 ? { hint: issue.fix } : {},
      // Keep legacy field names for existing consumers and tests.
      code: issue.code,
      level: issue.level,
      area: issue.area,
      ...issue.fix !== void 0 ? { fix: issue.fix } : {}
    }));
    io.log(JSON.stringify(payload, null, 2));
    return result.errors > 0 ? 1 : 0;
  }
  const cStrings = getStrings(pkg.config.locale).check;
  if (brief) {
    const byArea = /* @__PURE__ */ new Map();
    for (const issue of result.issues) {
      const list = byArea.get(issue.area);
      if (list) list.push(issue);
      else byArea.set(issue.area, [issue]);
    }
    const pkgAreas = ["source", "delivery", "findings", "results", "dependencies", "schema", "api"];
    const docTypes = pkg.documents.map((d) => d.type);
    const seen = /* @__PURE__ */ new Set();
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
  const unwritten = new Map(
    pkg.documents.filter((d) => looksLikeTemplate(d.dir, documentKind(d))).map((d) => [d.type, d.relDir])
  );
  const isHole = (i) => i.code === "template-placeholder" && i.level === "warning" && unwritten.has(i.area);
  const holes = /* @__PURE__ */ new Map();
  for (const issue of result.issues.filter(isHole)) holes.set(issue.area, (holes.get(issue.area) ?? 0) + 1);
  const listed = [];
  const summarized = /* @__PURE__ */ new Set();
  for (const issue of result.issues) {
    if (!isHole(issue)) listed.push(issue);
    else if (!summarized.has(issue.area)) {
      summarized.add(issue.area);
      listed.push({
        code: issue.code,
        level: "warning",
        area: issue.area,
        file: unwritten.get(issue.area),
        message: cStrings.unwritten(holes.get(issue.area))
      });
    }
  }
  const data = listed.filter((i) => i.code === "manifest-placeholder" && i.area === "delivery");
  if (!verbose && data.length > 1) {
    listed.splice(listed.indexOf(data[0]), 0, {
      code: "manifest-placeholder",
      level: data.some((i) => i.level === "error") ? "error" : "warning",
      area: "delivery",
      file: data[0].file,
      message: cStrings.deliveryMissing(data.length, new Set(data.flatMap((i) => i.citedIn ?? [])).size)
    });
    for (const issue of data) listed.splice(listed.indexOf(issue), 1);
  }
  const areaOrder = [
    "source",
    "delivery",
    "findings",
    "results",
    "dependencies",
    "schema",
    "api",
    "facts",
    ...pkg.documents.map((d) => d.type)
  ];
  const displayedResult = {
    ...result,
    issues: verbose ? listed : collapseRepeatedIssues(groupNoisyWarnings(listed, pkg.config.locale), cStrings.moreIssues)
  };
  const groups = groupCheckIssues(displayedResult, areaOrder);
  io.log(cStrings.summary(result.errors, result.warnings));
  const perCode = /* @__PURE__ */ new Map();
  for (const issue of result.issues) perCode.set(issue.code, (perCode.get(issue.code) ?? 0) + 1);
  const codeCounts = [...perCode.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([code, n]) => `${code} ${n}`).join(", ");
  if (result.issues.length > 0) io.log(cStrings.codeCounts(codeCounts));
  if (unwritten.size > 0) io.log(cStrings.unwrittenDocs(unwritten.size));
  for (const group of groups) {
    const hasErrors = group.issues.some((i) => i.level === "error");
    const write = hasErrors ? io.error : io.warn;
    write(`${group.area}:`);
    for (const issue of group.issues) {
      const line = formatCheckIssueLine(issue);
      if (issue.level === "error") {
        io.error(line);
      } else {
        io.warn(line);
      }
    }
  }
  if (result.issues.length > 0) {
    io.log(cStrings.summary(result.errors, result.warnings));
    io.log(cStrings.codeCounts(codeCounts));
  }
  return result.errors > 0 ? 1 : 0;
}
function usageForCommand(command, usage) {
  const lines = usage.split("\n");
  const out = [];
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
  if (out.length === 0) return void 0;
  const head = lines[0].replace(/<comando>|<command>/, command).replace(/\s*\[opciones\]|\s*\[options\]/, "");
  return `${head}

${out.join("\n")}`;
}
function parseUiArgs(args, locale) {
  const strings = getStrings(locale);
  const cli = strings.cli;
  let dir = defaultPackageDir();
  let port = 0;
  let noOpen = false;
  let agent = false;
  let stop = false;
  let serve;
  let help = false;
  const parsePort = (raw) => {
    if (!/^\d+$/.test(raw)) throw new Error(strings.ui.invalidPort(raw));
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 0 || n > 65535) {
      throw new Error(strings.ui.invalidPort(raw));
    }
    return n;
  };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--dir") {
      const next = args[i + 1];
      if (!next || next.startsWith("--")) throw new Error(cli.optionRequiresArg("--dir"));
      dir = next;
      i++;
    } else if (arg.startsWith("--dir=")) {
      dir = arg.slice("--dir=".length);
    } else if (arg === "--port") {
      const next = args[i + 1];
      if (!next || next.startsWith("--")) throw new Error(cli.optionRequiresArg("--port"));
      port = parsePort(next);
      i++;
    } else if (arg.startsWith("--port=")) {
      port = parsePort(arg.slice("--port=".length));
    } else if (arg === "--no-open") {
      noOpen = true;
    } else if (arg === "--agent") {
      agent = true;
    } else if (arg === "--stop") {
      stop = true;
    } else if (arg.startsWith("--serve=")) {
      serve = arg.slice("--serve=".length);
    } else if (arg === "--help" || arg === "-h") {
      help = true;
    } else {
      throw new Error(cli.unknownOption("ui", arg));
    }
  }
  return { dir, port, noOpen, agent, stop, serve, help };
}
function openBrowser(url) {
  try {
    const child = process.platform === "win32" ? spawn3("cmd", ["/c", "start", "", url], {
      detached: true,
      stdio: "ignore",
      windowsHide: true
    }) : process.platform === "darwin" ? spawn3("open", [url], { detached: true, stdio: "ignore" }) : spawn3("xdg-open", [url], { detached: true, stdio: "ignore" });
    child.on("error", () => {
    });
    child.unref();
  } catch {
  }
}
async function runUi(args, deps = {}) {
  const io = deps.io ?? DEFAULT_IO;
  const { dir, port, noOpen, agent, stop, serve, help } = parseUiArgs(args, "es");
  if (help) {
    const own = usageForCommand("ui", getStrings("es").cli.usage);
    io.log(own ?? getStrings("es").cli.usage);
    return 0;
  }
  const pkgDir = path40.resolve(dir);
  const key = packageKey(pkgDir);
  if (stop) {
    const strings = getStrings(detectLocaleFromDir(pkgDir)).ui;
    const live = await findLive(key);
    if (!live) {
      io.log(strings.notRunning);
      return 0;
    }
    if (!await stopSession(live)) {
      io.error(strings.stopFailed);
      return 1;
    }
    io.log(strings.stopped);
    return 0;
  }
  const pkg = hasPackageManifest(pkgDir) ? loadPackage(pkgDir) : null;
  const locale = pkg?.config.locale ?? "es";
  const uiStrings = getStrings(locale).ui;
  const sourceRepo = pkg?.manifest?.delivery.source?.repo;
  const repoDir = !pkg ? setupRepoDir(pkgDir) : sourceRepo ? path40.resolve(pkg.dir, sourceRepo) : fs43.existsSync(path40.join(pkg.dir, "..", "..", ".git")) ? path40.resolve(pkg.dir, "..", "..") : pkg.dir;
  const version = readPackageVersion();
  const open = (url) => {
    if (!noOpen) openBrowser(url);
  };
  if (serve === void 0) {
    const live = await findLive(key);
    if (live) {
      if (live.version === version && (port === 0 || port === live.port)) {
        io.log(uiStrings.reused(sessionUrl(live)));
        open(sessionUrl(live));
        return 0;
      }
      if (live.agent) await stopSession(live);
    }
    if (agent) {
      let record;
      try {
        record = await startDetached(key, (launch) => ["ui", `--dir=${pkgDir}`, `--port=${port}`, `--serve=${launch}`]);
      } catch (err) {
        throw new Error(uiStrings.startFailed(err instanceof Error ? err.message : String(err)));
      }
      io.log(uiStrings.background(sessionUrl(record)));
      open(sessionUrl(record));
      return 0;
    }
  }
  let finish = () => {
  };
  const finished = new Promise((resolve) => {
    finish = resolve;
  });
  const background = serve !== void 0;
  const uiServer = await startUiServer({
    packageDir: pkgDir,
    repoDir,
    port,
    locale,
    warmChecks: true,
    session: { key, version, agent: background, onStop: () => finish() },
    ...background ? { idle: { ms: idleMs(), everyMs: Math.min(6e4, idleMs()), onIdle: () => finish() } } : {}
  }).catch((err) => {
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
    ...serve ? { launch: serve } : {}
  });
  if (!background) {
    io.log(uiStrings.started(uiServer.url));
    io.log(uiStrings.stopHint);
    open(uiServer.url);
  }
  process.once("SIGINT", finish);
  process.once("SIGTERM", finish);
  await finished;
  process.off("SIGINT", finish);
  process.off("SIGTERM", finish);
  removeRecord(key, uiServer.token);
  await uiServer.close();
  return 0;
}
function idleMs() {
  return Number(process.env.HANDOVER_UI_IDLE_MS) || 4 * 60 * 60 * 1e3;
}
function parseReviewArgs(args) {
  let dir = defaultPackageDir();
  let open = false;
  let json = false;
  let help = false;
  let id;
  let note;
  let sub;
  let i = 0;
  if (args[0] === "list" || args[0] === "resolve") {
    sub = args[0];
    i = 1;
  }
  for (; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--dir") {
      const next = args[i + 1];
      if (!next || next.startsWith("--")) throw new Error(getStrings("es").cli.optionRequiresArg("--dir"));
      dir = next;
      i++;
    } else if (arg.startsWith("--dir=")) {
      dir = arg.slice("--dir=".length);
    } else if (arg === "--open") {
      open = true;
    } else if (arg === "--json") {
      json = true;
    } else if (arg === "--note") {
      const next = args[i + 1];
      if (next === void 0 || next.startsWith("--")) {
        throw new Error(getStrings("es").cli.optionRequiresArg("--note"));
      }
      note = next;
      i++;
    } else if (arg.startsWith("--note=")) {
      note = arg.slice("--note=".length);
    } else if (arg === "--help" || arg === "-h") {
      help = true;
    } else if (sub === "resolve" && !arg.startsWith("-") && !id) {
      id = arg;
    } else {
      return { sub, dir, open, json, id, note, help, unknown: arg };
    }
  }
  return { sub, dir, open, json, id, note, help };
}
async function runReview(args, deps = {}) {
  const io = deps.io ?? DEFAULT_IO;
  const parsed = parseReviewArgs(args);
  if (parsed.help || !parsed.sub) {
    io.log(getStrings("es").ui.reviewCli.usage);
    return parsed.help ? 0 : 1;
  }
  if (parsed.unknown) {
    io.error(getStrings("es").cli.unknownOption("review", parsed.unknown));
    return 1;
  }
  const pkgDir = path40.resolve(parsed.dir);
  const pkg = loadPackage(pkgDir);
  const locale = pkg.config.locale;
  const rStrings = getStrings(locale).ui.reviewCli;
  const sourceRepo = pkg.manifest?.delivery.source?.repo;
  const repoDir = sourceRepo ? path40.resolve(pkg.dir, sourceRepo) : pkg.dir;
  if (parsed.sub === "list") {
    const loaded = loadReviewFile(pkg.dir, locale, repoDir);
    const outside = new Set(pkg.excluded.map((d) => d.type));
    const items = parsed.open ? loaded.items.filter((i) => i.status === "open" && !(i.target.document && outside.has(i.target.document))) : loaded.items;
    if (parsed.json) {
      io.log(JSON.stringify({ items, etag: loaded.etag }, null, 2));
      return 0;
    }
    if (items.length === 0) {
      io.log(parsed.open ? rStrings.emptyOpen : rStrings.empty);
      return 0;
    }
    for (const item of items) {
      const lineRange = item.target.line !== null ? item.target.lineEnd && item.target.lineEnd > item.target.line ? `:${item.target.line}-${item.target.lineEnd}` : `:${item.target.line}` : "";
      const loc = item.target.file ? `${item.target.file}${lineRange}${item.target.finding ? ` ${item.target.finding}` : ""}` : item.target.document ?? "-";
      const outdatedTag = item.outdated ? ` [${rStrings.outdated}]` : "";
      io.log(`${item.id} [${item.status}] (${item.kind}) ${loc}${outdatedTag}`);
      if (item.target.quote?.trim()) {
        const oneLine3 = item.target.quote.replace(/\s+/g, " ").trim();
        const shown = oneLine3.length > 120 ? `${oneLine3.slice(0, 119)}\u2026` : oneLine3;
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
  if (answered?.kind === "answer") {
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
      status: "resolved",
      resolution: parsed.note.trim()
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
function runGuide(args, io) {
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
function runStamp(args, io) {
  let dir = defaultPackageDir();
  let type;
  const cliEs = getStrings("es").cli;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--dir") {
      const next = args[i + 1];
      if (!next || next.startsWith("--")) throw new Error(cliEs.optionRequiresArg("--dir"));
      dir = next;
      i++;
    } else if (arg.startsWith("--dir=")) {
      dir = arg.slice("--dir=".length);
    } else if (!arg.startsWith("-") && type === void 0) {
      type = arg;
    } else {
      throw new Error(cliEs.unknownOption("stamp", arg));
    }
  }
  const configDir = path40.resolve(dir);
  const pkg = loadPackage(configDir);
  warnIfLegacy(pkg, io);
  const s = getStrings(pkg.config.locale).stamp;
  if (type === void 0) {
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
    const files = completeness ? completenessSources(pkg.dir, doc.dir, source.files, parsed) : flowFigures(doc.dir, parsed).map((f) => f.source);
    const hashes = fingerprint(doc.dir, files);
    fs43.writeFileSync(record.path, stampedRecord(fs43.readFileSync(record.path, "utf8"), hashes), "utf8");
    io.log(s.recorded(`${doc.relDir}/${record.name}`, hashes.size));
    for (const key of hashes.keys()) io.log(`  - ${key}`);
  }
  return 0;
}
function runSkills(args, io) {
  const strings = getStrings("es");
  const s = strings.skills;
  const [sub, ...rest] = args;
  if (!sub || sub === "--help" || sub === "-h") {
    io.log(s.usage);
    return 0;
  }
  if (sub !== "install") {
    io.error(s.unknownSubcommand(sub));
    io.log(s.usage);
    return 1;
  }
  let target;
  let local = false;
  let force = false;
  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i];
    if (arg === "--local") {
      local = true;
    } else if (arg === "--force") {
      force = true;
    } else if (arg === "--target") {
      const next = rest[i + 1];
      if (!next || next.startsWith("--")) throw new Error(strings.cli.optionRequiresArg("--target"));
      target = next;
      i++;
    } else if (arg.startsWith("--target=")) {
      target = arg.slice("--target=".length);
    } else if (arg === "--help" || arg === "-h") {
      io.log(s.usage);
      return 0;
    } else {
      throw new Error(strings.cli.unknownOption("skills install", arg));
    }
  }
  let result;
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
async function runCli(argv, deps = {}) {
  const io = deps.io ?? DEFAULT_IO;
  const [command, ...rest] = argv;
  const defaultCli = getStrings("es").cli;
  if (!command || command === "--help" || command === "-h") {
    io.log(defaultCli.usage);
    return 0;
  }
  if (command === "--version" || command === "-v") {
    io.log(
      formatVersion(
        readPackageVersion(),
        typeof define_HANDOVER_BUILD_default !== "undefined" ? define_HANDOVER_BUILD_default : void 0
      )
    );
    return 0;
  }
  const ownRest = command === "test" && rest.includes("--") ? rest.slice(0, rest.indexOf("--")) : rest;
  if (ownRest.includes("--help") || ownRest.includes("-h")) {
    const own = usageForCommand(command, defaultCli.usage);
    if (own) {
      io.log(own);
      return 0;
    }
  }
  try {
    switch (command) {
      case "init":
        return await runInit(rest, deps);
      case "doctor":
        return await runDoctor(rest, deps);
      case "new":
        return await runNew(rest, deps);
      case "manual":
        return await runManual(rest, deps);
      case "exclude":
      case "include":
        return await runInclusion(command, rest, deps);
      case "migrate":
        return await runMigrate(rest, deps);
      case "lint":
        return await runLint(rest, deps);
      case "build":
        return await runBuild(rest, deps);
      case "recapture":
        return await runRecaptureCommand(rest, deps);
      case "diagrams":
        return await runDiagrams(rest, deps);
      case "results":
        return await runResults(rest, deps);
      case "test":
        return await runTest(rest, deps);
      case "extract":
        return await runExtract(rest, deps);
      case "context":
        return await runContext(rest, io);
      case "sync":
        return await runSync2(rest, deps);
      case "set-commit":
        return await runSetCommit(rest, deps);
      case "check":
        return await runCheck(rest, deps);
      case "status":
        return await runStatus(rest, deps);
      case "ui":
        return await runUi(rest, deps);
      case "review":
        return await runReview(rest, deps);
      case "guide":
        return runGuide(rest, io);
      case "stamp":
        return runStamp(rest, io);
      case "skills":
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
export {
  collapseRepeatedIssues,
  defaultPackageDir,
  formatVersion,
  runBuild,
  runCheck,
  runCli,
  runDiagrams,
  runDoctor,
  runExtract,
  runGuide,
  runInclusion,
  runInit,
  runLint,
  runManual,
  runMigrate,
  runNew,
  runRecaptureCommand,
  runResults,
  runReview,
  runSetCommit,
  runSkills,
  runStamp,
  runStatus,
  runSync2 as runSync,
  runTest,
  runUi,
  setAsideOutputs,
  usageForCommand
};

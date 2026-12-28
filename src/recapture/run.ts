import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { BrowserContext, Page } from 'playwright';
import { z } from 'zod';
import type { Locale } from '../config.js';
import { writeMark, type MarkBox } from '../diagrams/flow/sources.js';
import { launchChromium } from '../browser.js';
import { setFilePixelRatio } from '../png-density.js';
import { getStrings } from '../i18n.js';
import {
  createAndroidSession,
  isAdbServerRunning,
  stopAdbServer,
  DEFAULT_ANDROID_TIMEOUT_MS,
  getAdbOrThrow,
  parseBounds,
  processAndroidScreenshot,
  androidMark,
  sanitizeSecrets,
} from './android.js';
import type {
  AndroidCaptureRecipe,
  AndroidCaptureShot,
  AndroidDevice,
  AndroidLoginFn,
  AnyCaptureRecipe,
  CaptureRecipe,
  CaptureShot,
  LoginFn,
  RecaptureOptions,
  RecaptureResult,
  RecaptureRoleConfig,
  ShotDevice,
  UiNode,
} from './types.js';

const LOGIN_RECIPE_FILE = '_login.capture.mjs';
const ANDROID_LOGIN_RECIPE_FILE = '_login.android.mjs';
const RECIPE_SUFFIX = '.capture.mjs';
const GOTO_TIMEOUT_MS = 30_000;
const NETWORK_IDLE_TIMEOUT_MS = 5_000;
const LOCATOR_TIMEOUT_MS = 10_000;
const DEFAULT_WAIT_MS = 300;
const DEFAULT_MASK_COLOR = '#9ca3af';
const APP_SETTLE_MS = 1000;
/** Playwright device used to emulate a phone (Chromium), at 2 pixels per CSS pixel: sharp and light enough for print. */
const PHONE_DEVICE = 'Pixel 7';
const PHONE_SCALE = 2;
/** Computer screenshots: twice the pixels, printed at the same size (the PNG says 192 dpi). */
const DESKTOP_SCALE = 2;
const EXPECTED_RECIPE_SHAPE =
  '{ platform?: "web", role?: string, timeout?: number, maskColor?: string, shots: Array<{ name: string, path: string, before?: (page) => Promise<void>, clip?: { locator: string, padding?: number }, mask?: string[], mark?: string, fullPage?: boolean, waitMs?: number, device?: "movil" | "computadora" }> } (device may also go on the recipe)';
const EXPECTED_ANDROID_RECIPE_SHAPE =
  '{ platform: "android", role?: string, timeout?: number, maskColor?: string, fresh?: boolean, shots: Array<{ name: string, steps?: (device) => Promise<void>, waitMs?: number, crop?: { x, y, width, height } | { text, padding?, container? }, mask?: Array<string | { x, y, width, height }>, mark?: string | { x, y, width, height }, timeout?: number }> }';

const shotNameSchema = z
  .string()
  .min(1, 'must be a non-empty filename without path separators')
  .refine(
    (name) => !name.includes('/') && !name.includes('\\') && !name.includes('..'),
    'must be a simple filename without path separators ("/", "\\", "..")',
  );

const shotClipSchema = z
  .object({
    locator: z.string().min(1, 'must be a non-empty Playwright locator string'),
    padding: z.number().finite().nonnegative().optional(),
  })
  .strict();

const deviceSchema = z.enum(['movil', 'phone', 'computadora', 'computer']).optional();

const captureShotSchema = z
  .object({
    name: shotNameSchema,
    device: deviceSchema,
    path: z.string().min(1, 'must be a non-empty route/URL path string'),
    before: z
      .custom<(page: Page) => Promise<void> | void>((val) => typeof val === 'function', {
        message: 'must be a function: async before(page) { ... }',
      })
      .optional(),
    clip: shotClipSchema.optional(),
    mask: z.array(z.string().min(1)).optional(),
    mark: z.string().min(1).optional(),
    fullPage: z.boolean().optional(),
    waitMs: z.number().finite().nonnegative().optional(),
  })
  .strict();

const captureRecipeSchema = z
  .object({
    platform: z.literal('web').optional(),
    device: deviceSchema,
    role: z.string().min(1).optional(),
    timeout: z.number().finite().positive().optional(),
    maskColor: z.string().min(1).optional(),
    shots: z.array(captureShotSchema),
  })
  .strict();

const androidCropRectSchema = z
  .object({
    x: z.number().finite(),
    y: z.number().finite(),
    width: z.number().finite().positive(),
    height: z.number().finite().positive(),
  })
  .strict();

const androidCropTextSchema = z
  .object({
    text: z.string().min(1),
    padding: z.number().finite().nonnegative().optional(),
    container: z.boolean().optional(),
  })
  .strict();

const androidShotSchema = z
  .object({
    name: shotNameSchema,
    steps: z
      .custom<(device: AndroidDevice) => Promise<void> | void>((val) => typeof val === 'function', {
        message: 'must be a function: async steps(device) { ... }',
      })
      .optional(),
    waitMs: z.number().finite().nonnegative().optional(),
    crop: z.union([androidCropRectSchema, androidCropTextSchema]).optional(),
    mask: z.array(z.union([z.string().min(1), androidCropRectSchema])).optional(),
    mark: z.union([z.string().min(1), androidCropRectSchema]).optional(),
    timeout: z.number().finite().positive().optional(),
  })
  .strict();

const androidCaptureRecipeSchema = z
  .object({
    platform: z.literal('android'),
    role: z.string().min(1).optional(),
    timeout: z.number().finite().positive().optional(),
    maskColor: z.string().min(1).optional(),
    fresh: z.boolean().optional(),
    shots: z.array(androidShotSchema),
  })
  .strict();

type RunnableShot = CaptureShot & { timeout?: number; maskColor?: string };
type RunnableAndroidShot = AndroidCaptureShot & { timeout?: number; maskColor?: string };

/** Shots of one recipe file: the app is restarted before them unless fresh is false. */
interface AndroidBatch {
  fresh: boolean;
  timeout?: number;
  shots: RunnableAndroidShot[];
}

type SessionEntries = Array<[string, string]>;

interface RoleSession {
  storageStatePath: string;
  sessionStorage: { origin: string; entries: SessionEntries } | null;
}

interface LoadedRecipe {
  filePath: string;
  recipe: AnyCaptureRecipe;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function globToRegExp(glob: string): RegExp {
  let regex = '^';
  for (let i = 0; i < glob.length; i++) {
    const ch = glob[i];
    if (ch === '*') {
      regex += '.*';
    } else if (ch === '?') {
      regex += '.';
    } else if (/[.+^${}()|[\]\\]/.test(ch)) {
      regex += `\\${ch}`;
    } else {
      regex += ch;
    }
  }
  regex += '$';
  return new RegExp(regex);
}

function sanitizeFilenameSegment(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, '_');
}

function validateShotName(name: string): void {
  if (!name || name.includes('/') || name.includes('\\') || name.includes('..')) {
    throw new Error(`Invalid shot name "${name}": must be a simple filename without path separators.`);
  }
}

function formatError(err: unknown): string {
  if (err instanceof Error) {
    return err.message;
  }
  return String(err);
}

async function readRecipeFiles(capturesDir: string): Promise<string[]> {
  let entries: string[];
  try {
    entries = await fs.readdir(capturesDir);
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
      return [];
    }
    throw err;
  }

  return entries
    .filter(
      (entry) =>
        entry.endsWith(RECIPE_SUFFIX) &&
        entry !== LOGIN_RECIPE_FILE &&
        entry !== ANDROID_LOGIN_RECIPE_FILE,
    )
    .sort()
    .map((entry) => path.join(capturesDir, entry));
}

function formatRecipeValidationError(
  filePath: string,
  raw: unknown,
  error: z.ZodError,
  locale: Locale,
  isAndroid: boolean,
): string {
  const recStrings = getStrings(locale).recapture;
  const rawShots =
    raw && typeof raw === 'object' && 'shots' in raw && Array.isArray((raw as { shots?: unknown }).shots)
      ? (raw as { shots: unknown[] }).shots
      : undefined;

  const lines = error.issues.map((issue) => {
    const pathParts = issue.path;
    if (pathParts[0] === 'shots' && typeof pathParts[1] === 'number') {
      const idx = pathParts[1];
      const rawShot = rawShots?.[idx];
      const shotName =
        rawShot &&
        typeof rawShot === 'object' &&
        'name' in rawShot &&
        typeof (rawShot as { name?: unknown }).name === 'string' &&
        (rawShot as { name: string }).name.length > 0
          ? (rawShot as { name: string }).name
          : undefined;
      const shotLabel = shotName ? `shot "${shotName}"` : `shots[${idx}]`;
      const fieldPath = pathParts.slice(2).join('.');
      const isClipIssue = !isAndroid && pathParts[2] === 'clip';
      const clipHint = isClipIssue ? ` — ${recStrings.invalidRecipeClipHint}` : '';
      const fieldSuffix = fieldPath ? ` (${fieldPath})` : '';
      return `  - ${shotLabel}${fieldSuffix}: ${issue.message}${clipHint}`;
    }

    const field = pathParts.length > 0 ? pathParts.join('.') : '<root>';
    return `  - ${field}: ${issue.message}`;
  });

  return isAndroid
    ? recStrings.invalidAndroidRecipe(filePath, lines.join('\n'), EXPECTED_ANDROID_RECIPE_SHAPE)
    : recStrings.invalidRecipe(filePath, lines.join('\n'), EXPECTED_RECIPE_SHAPE);
}

function isAndroidRecipe(recipe: AnyCaptureRecipe): recipe is AndroidCaptureRecipe {
  return recipe.platform === 'android';
}

async function loadRecipes(manualDir: string, locale: Locale = 'en'): Promise<LoadedRecipe[]> {
  const capturesDir = path.join(manualDir, 'captures');
  const files = await readRecipeFiles(capturesDir);
  const loaded: LoadedRecipe[] = [];

  for (const filePath of files) {
    const mod = (await import(pathToFileURL(await fs.realpath(filePath)).href)) as { default?: unknown };
    const isAndroid = Boolean(
      mod.default &&
        typeof mod.default === 'object' &&
        'platform' in mod.default &&
        (mod.default as { platform?: unknown }).platform === 'android',
    );
    const schema = isAndroid ? androidCaptureRecipeSchema : captureRecipeSchema;
    const parsed = schema.safeParse(mod.default);
    if (!parsed.success) {
      throw new Error(formatRecipeValidationError(filePath, mod.default, parsed.error, locale, isAndroid));
    }
    loaded.push({ filePath, recipe: parsed.data as AnyCaptureRecipe });
  }

  return loaded;
}

async function loadLoginFn(manualDir: string): Promise<LoginFn> {
  const loginPath = path.join(manualDir, 'captures', LOGIN_RECIPE_FILE);
  try {
    await fs.access(loginPath);
  } catch {
    throw new Error(
      `Login recipe not found at "${loginPath}". Create captures/${LOGIN_RECIPE_FILE} exporting login(page, { user, password }).`,
    );
  }

  const mod = (await import(pathToFileURL(await fs.realpath(loginPath)).href)) as { login?: LoginFn };
  if (typeof mod.login !== 'function') {
    throw new Error(
      `Invalid login recipe "${loginPath}": must export a "login(page, { user, password })" function.`,
    );
  }

  return mod.login;
}

async function loadAndroidLoginFn(manualDir: string): Promise<AndroidLoginFn> {
  const loginPath = path.join(manualDir, 'captures', ANDROID_LOGIN_RECIPE_FILE);
  try {
    await fs.access(loginPath);
  } catch {
    throw new Error(
      `Android login recipe not found at "${loginPath}". Create captures/${ANDROID_LOGIN_RECIPE_FILE} exporting login(device, { user, password }).`,
    );
  }

  const mod = (await import(pathToFileURL(await fs.realpath(loginPath)).href)) as {
    login?: AndroidLoginFn;
  };
  if (typeof mod.login !== 'function') {
    throw new Error(
      `Invalid Android login recipe "${loginPath}": must export a "login(device, { user, password })" function.`,
    );
  }

  return mod.login;
}

function readRoleCredentials(
  roleConfig: RecaptureRoleConfig & { userEnv: string; passwordEnv: string },
): { user: string; password: string } {
  const user = process.env[roleConfig.userEnv];
  if (!user) {
    throw new Error(
      `Missing environment variable "${roleConfig.userEnv}" required for role "${roleConfig.id}" (${roleConfig.name}).`,
    );
  }

  const password = process.env[roleConfig.passwordEnv];
  if (!password) {
    throw new Error(
      `Missing environment variable "${roleConfig.passwordEnv}" required for role "${roleConfig.id}" (${roleConfig.name}).`,
    );
  }

  return { user, password };
}

async function waitForNetworkIdleSafe(page: Page): Promise<void> {
  await page.waitForLoadState('networkidle', { timeout: NETWORK_IDLE_TIMEOUT_MS }).catch(() => {
    // Some pages maintain long-lived connections; proceed after timeout.
  });
}

async function addSessionInitScript(
  context: BrowserContext,
  session: RoleSession | undefined,
): Promise<void> {
  const ss = session?.sessionStorage;
  if (!ss || ss.entries.length === 0) {
    return;
  }
  await context.addInitScript(
    (arg: { origin: string; entries: Array<[string, string]> }) => {
      if (window.location.origin !== arg.origin) {
        return;
      }
      for (const [key, value] of arg.entries) {
        window.sessionStorage.setItem(key, value);
      }
    },
    { origin: ss.origin, entries: ss.entries },
  );
}

async function hasVisiblePasswordField(page: Page): Promise<boolean> {
  try {
    return await page.locator('input[type="password"]:visible').count().then((n) => n > 0);
  } catch {
    return false;
  }
}

async function captureSingleShot(
  context: BrowserContext,
  shot: RunnableShot,
  baseUrl: string,
  viewport: { width: number; height: number },
  assetsDir: string,
  pixelRatio?: number,
): Promise<void> {
  validateShotName(shot.name);

  const page = await context.newPage();
  try {
    if (shot.timeout !== undefined) {
      page.setDefaultTimeout(shot.timeout);
    }
    const targetUrl = new URL(shot.path, baseUrl).toString();
    await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: GOTO_TIMEOUT_MS });
    await waitForNetworkIdleSafe(page);

    if (shot.before) {
      await shot.before(page);
      await waitForNetworkIdleSafe(page);
    }

    const waitMs = shot.waitMs ?? DEFAULT_WAIT_MS;
    if (waitMs > 0) {
      await page.waitForTimeout(waitMs);
    }

    const outputPath = path.join(assetsDir, `${shot.name}.png`);
    const fullPage = shot.fullPage ?? false;
    const mask = shot.mask && shot.mask.length > 0
      ? shot.mask.map((selector) => page.locator(selector))
      : undefined;

    let clip: { x: number; y: number; width: number; height: number } | undefined;
    if (shot.clip) {
      const target = page.locator(shot.clip.locator).first();
      await target.waitFor({ state: 'visible', timeout: LOCATOR_TIMEOUT_MS });
      const box = await target.boundingBox();
      if (!box) {
        throw new Error(`Clip locator "${shot.clip.locator}" has no visible bounding box.`);
      }

      const padding = shot.clip.padding ?? 0;
      const bounds = fullPage
        ? await page.evaluate(() => ({
            width: Math.max(document.documentElement.scrollWidth, window.innerWidth),
            height: Math.max(document.documentElement.scrollHeight, window.innerHeight),
          }))
        : (page.viewportSize() ?? viewport);

      const x = Math.max(0, Math.floor(box.x - padding));
      const y = Math.max(0, Math.floor(box.y - padding));
      const right = Math.min(bounds.width, Math.ceil(box.x + box.width + padding));
      const bottom = Math.min(bounds.height, Math.ceil(box.y + box.height + padding));
      const width = Math.max(1, right - x);
      const height = Math.max(1, bottom - y);

      clip = { x, y, width, height };
    }

    // Measured before the shot, in the same coordinates the image will have.
    let mark: MarkBox | null = null;
    if (shot.mark) {
      const target = page.locator(shot.mark).first();
      await target.waitFor({ state: 'visible', timeout: LOCATOR_TIMEOUT_MS });
      const box = await target.boundingBox();
      if (!box) throw new Error(`Mark locator "${shot.mark}" has no visible bounding box.`);
      const view = await page.evaluate(() => ({
        scrollX: window.scrollX,
        scrollY: window.scrollY,
        width: Math.max(document.documentElement.scrollWidth, window.innerWidth),
        height: Math.max(document.documentElement.scrollHeight, window.innerHeight),
      }));
      const size = page.viewportSize() ?? viewport;
      const image = clip ?? { x: 0, y: 0, ...(fullPage ? { width: view.width, height: view.height } : size) };
      mark = relativeMark(
        { x: box.x + (fullPage ? view.scrollX : 0), y: box.y + (fullPage ? view.scrollY : 0), width: box.width, height: box.height },
        image,
        shot.mark,
      );
    }

    await page.screenshot({
      path: outputPath,
      fullPage,
      mask,
      maskColor: shot.maskColor ?? DEFAULT_MASK_COLOR,
      clip,
      animations: 'disabled',
    });
    // Desktop shots tell their density so the documents print them at screen size; phones keep their old size.
    if (pixelRatio !== undefined) setFilePixelRatio(outputPath, pixelRatio);
    writeMark(outputPath, mark);
  } finally {
    await page.close();
  }
}

/** `box` as percentages of the screenshot that covers `image`; fails when it is not in the picture. */
export function relativeMark(
  box: { x: number; y: number; width: number; height: number },
  image: { x: number; y: number; width: number; height: number },
  name: string,
): MarkBox {
  const x1 = Math.max(box.x, image.x);
  const y1 = Math.max(box.y, image.y);
  const x2 = Math.min(box.x + box.width, image.x + image.width);
  const y2 = Math.min(box.y + box.height, image.y + image.height);
  if (x2 - x1 < 1 || y2 - y1 < 1) throw new Error(`Mark "${name}" is outside the captured area.`);
  return {
    x: ((x1 - image.x) / image.width) * 100,
    y: ((y1 - image.y) / image.height) * 100,
    width: ((x2 - x1) / image.width) * 100,
    height: ((y2 - y1) / image.height) * 100,
  };
}

function shotNeedsUiDump(shot: RunnableAndroidShot): boolean {
  if (shot.crop && 'text' in shot.crop) {
    return true;
  }
  const targets = [...(shot.mask ?? []), ...(shot.mark ? [shot.mark] : [])];
  if (targets.length > 0) {
    for (const entry of targets) {
      if (typeof entry === 'string' && !parseBounds(entry)) {
        return true;
      }
    }
  }
  return false;
}

function withDefaultTimeout(device: AndroidDevice, timeoutMs: number): AndroidDevice {
  return {
    ...device,
    tap: (target, opts) => device.tap(target, { timeout: timeoutMs, ...opts }),
    waitFor: (target, opts) => device.waitFor(target, { timeout: timeoutMs, ...opts }),
  };
}

function isPhoneShot(device: ShotDevice | undefined, phoneByDefault = false): boolean {
  return device === undefined ? phoneByDefault : device === 'movil' || device === 'phone';
}

/** Web shots of a document with the screen their recipe asks for (undefined: the one of the manual). */
export async function listWebShots(manualDir: string, locale: Locale = 'en'): Promise<Array<{ name: string; phone: boolean | undefined }>> {
  return (await loadRecipes(manualDir, locale)).flatMap(({ recipe }) =>
    isAndroidRecipe(recipe)
      ? []
      : recipe.shots.map((shot) => {
          const device = shot.device ?? recipe.device;
          return { name: shot.name, phone: device === undefined ? undefined : isPhoneShot(device) };
        }),
  );
}

export async function listRecipeShots(manualDir: string, locale: Locale = 'en'): Promise<string[]> {
  const recipes = await loadRecipes(manualDir, locale);
  const names: string[] = [];
  for (const { recipe } of recipes) {
    for (const shot of recipe.shots) {
      names.push(shot.name);
    }
  }
  return names;
}

/** Shots of the recipes of a document by platform; an unreadable recipe counts as one web shot. */
export async function countRecipeShots(manualDir: string, locale: Locale = 'en'): Promise<{ web: number; android: number }> {
  const total = { web: 0, android: 0 };
  try {
    for (const { recipe } of await loadRecipes(manualDir, locale)) {
      total[recipe.platform === 'android' ? 'android' : 'web'] += recipe.shots.length;
    }
  } catch {
    total.web = Math.max(total.web, 1);
  }
  return total;
}

export async function runRecapture(options: RecaptureOptions): Promise<RecaptureResult> {
  const { manualDir, app, only, role: roleFilter, headless = true, locale = 'en' } = options;
  const loadedRecipes = await loadRecipes(manualDir, locale);
  const onlyRegex = only ? globToRegExp(only) : null;

  // Group filtered shots by platform and role id (undefined = unauthenticated); web ones also by screen.
  const webGroups = new Map<string, { roleId: string | undefined; phone: boolean; shots: RunnableShot[] }>();
  const androidShotsByRole = new Map<string | undefined, AndroidBatch[]>();

  for (const { recipe } of loadedRecipes) {
    if (roleFilter !== undefined && recipe.role !== roleFilter) {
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
          maskColor: recipe.maskColor,
        })),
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

  // Validate role configs and credentials before launching browser or adb.
  const roleCredentials = new Map<string, { user: string; password: string }>();
  let webLoginFn: LoginFn | null = null;
  let androidLoginFn: AndroidLoginFn | null = null;

  const validateRoles = async (
    roleIds: Iterable<string | undefined>,
    platform: 'web' | 'android',
  ): Promise<void> => {
    for (const roleId of roleIds) {
      if (roleId === undefined) {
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
        const missingField = !roleConfig.userEnv ? 'userEnv' : 'passwordEnv';
        throw new Error(
          getStrings(locale).recapture.roleMissingCredentialPair(
            roleConfig.id,
            roleConfig.name,
            missingField,
          ),
        );
      }
      if (!roleCredentials.has(roleId)) {
        roleCredentials.set(
          roleId,
          readRoleCredentials({
            ...roleConfig,
            userEnv: roleConfig.userEnv,
            passwordEnv: roleConfig.passwordEnv,
          }),
        );
      }
      if (platform === 'web' && !webLoginFn) {
        webLoginFn = await loadLoginFn(manualDir);
      }
      if (platform === 'android' && !androidLoginFn) {
        androidLoginFn = await loadAndroidLoginFn(manualDir);
      }
    }
  };

  await validateRoles([...webGroups.values()].map((g) => g.roleId), 'web');
  await validateRoles(androidShotsByRole.keys(), 'android');

  const assetsDir = path.join(manualDir, 'assets');
  await fs.mkdir(assetsDir, { recursive: true });

  const captured: string[] = [];
  const failed: Array<{ name: string; error: string }> = [];

  if (webGroups.size > 0 && app.baseUrl) {
    const baseUrl = app.baseUrl;
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'handover-recapture-'));
    const { devices } = await import('playwright');
    const { defaultBrowserType: _, ...phoneDevice } = devices[PHONE_DEVICE];
    const browser = await launchChromium({ headless });
    const desktopScale = app.viewport.scale ?? DESKTOP_SCALE;

    try {
      for (const { roleId, phone, shots } of webGroups.values()) {
        // Desktop shots are taken at 2x by default and tagged so the documents print them at screen size.
        const screen = phone
          ? { ...phoneDevice, deviceScaleFactor: PHONE_SCALE }
          : { viewport: { width: app.viewport.width, height: app.viewport.height }, deviceScaleFactor: desktopScale };
        let session: RoleSession | undefined;
        const creds = roleId !== undefined ? roleCredentials.get(roleId) : undefined;
        let loginError: string | undefined;

        if (roleId !== undefined && creds) {
          const loginContext = await browser.newContext({
            ...screen,
            baseURL: baseUrl,
          });
          try {
            const loginPage = await loginContext.newPage();
            let firstUrl: string | undefined;
            loginPage.on('framenavigated', (frame) => {
              if (!firstUrl && frame === loginPage.mainFrame() && frame.url() !== 'about:blank') {
                firstUrl = frame.url();
              }
            });
            await webLoginFn!(loginPage, creds);
            await waitForNetworkIdleSafe(loginPage);

            const origin = new URL(baseUrl).origin;
            const storagePath = path.join(tmpDir, `storage-${sanitizeFilenameSegment(roleId)}${phone ? '-phone' : ''}.json`);
            const state = await loginContext.storageState({ path: storagePath });
            let sessionStorageData: RoleSession['sessionStorage'] = null;
            try {
              if (new URL(loginPage.url()).origin === origin) {
                const entries = await loginPage.evaluate(() =>
                  Object.entries(window.sessionStorage) as Array<[string, string]>,
                );
                sessionStorageData = { origin, entries };
              }
            } catch {
              // Page without accessible sessionStorage (about:blank, closed page).
            }

            const host = new URL(baseUrl).hostname;
            const hasCookies = state.cookies.some((c) => c.domain.replace(/^\./, '') === host || host.endsWith(c.domain.replace(/^\./, '')));
            const hasLocal = state.origins.some((o) => o.origin === origin && o.localStorage.length > 0);
            const hasSession = (sessionStorageData?.entries.length ?? 0) > 0;
            const stuckOnLogin =
              firstUrl !== undefined && loginPage.url() === firstUrl && (await hasVisiblePasswordField(loginPage));

            if ((!hasCookies && !hasLocal && !hasSession) || stuckOnLogin) {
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
            storageState: session?.storageStatePath,
          });
          try {
            await addSessionInitScript(context, session);
            await captureSingleShot(context, shot, baseUrl, screen.viewport, assetsDir, phone ? undefined : desktopScale);
            captured.push(shot.name);
          } catch (err: unknown) {
            failed.push({ name: shot.name, error: formatError(err) });
          } finally {
            await context.close();
          }
        }
      }
    } finally {
      await browser.close();
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  }

  if (androidShotsByRole.size > 0 && app.android) {
    const resolvedAdb = getAdbOrThrow(app.android.adb, { env: options.adbEnv });
    // adb starts a background server on first use; stop it afterwards only if this run started it.
    const adbWasRunning = options.adbExecutor ? true : await isAdbServerRunning();
    const sleep = options.sleep ?? defaultSleep;
    const androidSession = createAndroidSession({
      adbPath: resolvedAdb.path,
      config: app.android,
      executor: options.adbExecutor,
      sleep,
    });

    try {
      await androidSession.setup();

      for (const [roleId, batches] of androidShotsByRole.entries()) {
        const creds = roleId !== undefined ? roleCredentials.get(roleId) : undefined;
        const secrets = creds ? [creds.password] : [];
        const allShots = batches.flatMap((b) => b.shots);
        const roleTimeout = batches.find((b) => b.timeout !== undefined)?.timeout;

        try {
          // Every role starts from a freshly started app (data and session are kept).
          await androidSession.device.resetApp();
          await sleep(APP_SETTLE_MS);
        } catch (err: unknown) {
          const message = sanitizeSecrets(formatError(err), secrets);
          for (const shot of allShots) {
            failed.push({ name: shot.name, error: message });
          }
          continue;
        }

        if (roleId !== undefined && creds) {
          try {
            const loginDevice = withDefaultTimeout(
              androidSession.withSensitiveValues(secrets),
              roleTimeout ?? DEFAULT_ANDROID_TIMEOUT_MS,
            );
            await androidLoginFn!(loginDevice, creds);
          } catch (err: unknown) {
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
            } catch (err: unknown) {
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
                timeout,
              );
              if (shot.steps) {
                await shot.steps(shotDevice);
              }

              const waitMs = shot.waitMs ?? DEFAULT_WAIT_MS;
              if (waitMs > 0) {
                await sleep(waitMs);
              }

              const nodes: UiNode[] | undefined = shotNeedsUiDump(shot)
                ? await shotDevice.dump()
                : undefined;
              const rawPng = await androidSession.screenshot();
              const finalPng = processAndroidScreenshot(rawPng, {
                crop: shot.crop,
                mask: shot.mask,
                maskColor: shot.maskColor,
                nodes,
              });
              const outputPath = path.join(assetsDir, `${shot.name}.png`);
              const mark = shot.mark ? androidMark(rawPng, shot.mark, shot.crop, nodes ?? []) : null;
              await fs.writeFile(outputPath, finalPng);
              writeMark(outputPath, mark);
              captured.push(shot.name);
            } catch (err: unknown) {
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

export interface DumpAndroidOptions {
  app: RecaptureOptions['app'];
  adbExecutor?: RecaptureOptions['adbExecutor'];
  adbEnv?: RecaptureOptions['adbEnv'];
  sleep?: RecaptureOptions['sleep'];
}

/** Reads the nodes of the screen currently shown on the device (for `recapture --dump`). */
export async function dumpAndroidScreen(options: DumpAndroidOptions): Promise<UiNode[]> {
  const android = options.app.android;
  if (!android) {
    throw new Error(getStrings('en').cli.recaptureMissingAndroid());
  }
  const resolvedAdb = getAdbOrThrow(android.adb, { env: options.adbEnv });
  const session = createAndroidSession({
    adbPath: resolvedAdb.path,
    config: android,
    executor: options.adbExecutor,
    sleep: options.sleep,
  });
  const adbWasRunning = options.adbExecutor ? true : await isAdbServerRunning();
  try {
    await session.prepare();
    return await session.device.dump();
  } finally {
    if (!adbWasRunning) await stopAdbServer(resolvedAdb.path);
  }
}

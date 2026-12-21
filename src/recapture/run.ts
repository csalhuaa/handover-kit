import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, type BrowserContext, type Page } from 'playwright';
import { z } from 'zod';
import type { Locale } from '../config.js';
import { getStrings } from '../i18n.js';
import type {
  CaptureRecipe,
  CaptureShot,
  LoginFn,
  RecaptureOptions,
  RecaptureResult,
  RecaptureRoleConfig,
} from './types.js';

const LOGIN_RECIPE_FILE = '_login.capture.mjs';
const RECIPE_SUFFIX = '.capture.mjs';
const GOTO_TIMEOUT_MS = 30_000;
const NETWORK_IDLE_TIMEOUT_MS = 5_000;
const LOCATOR_TIMEOUT_MS = 10_000;
const DEFAULT_WAIT_MS = 300;
const DEFAULT_MASK_COLOR = '#9ca3af';
const EXPECTED_RECIPE_SHAPE =
  '{ role?: string, timeout?: number, maskColor?: string, shots: Array<{ name: string, path: string, before?: (page) => Promise<void>, clip?: { locator: string, padding?: number }, mask?: string[], fullPage?: boolean, waitMs?: number }> }';

const shotClipSchema = z
  .object({
    locator: z.string().min(1, 'must be a non-empty Playwright locator string'),
    padding: z.number().finite().nonnegative().optional(),
  })
  .strict();

const captureShotSchema = z
  .object({
    name: z
      .string()
      .min(1, 'must be a non-empty filename without path separators')
      .refine(
        (name) => !name.includes('/') && !name.includes('\\') && !name.includes('..'),
        'must be a simple filename without path separators ("/", "\\", "..")',
      ),
    path: z.string().min(1, 'must be a non-empty route/URL path string'),
    before: z
      .custom<(page: Page) => Promise<void> | void>((val) => typeof val === 'function', {
        message: 'must be a function: async before(page) { ... }',
      })
      .optional(),
    clip: shotClipSchema.optional(),
    mask: z.array(z.string().min(1)).optional(),
    fullPage: z.boolean().optional(),
    waitMs: z.number().finite().nonnegative().optional(),
  })
  .strict();

const captureRecipeSchema = z
  .object({
    role: z.string().min(1).optional(),
    timeout: z.number().finite().positive().optional(),
    maskColor: z.string().min(1).optional(),
    shots: z.array(captureShotSchema),
  })
  .strict();

type RunnableShot = CaptureShot & { timeout?: number; maskColor?: string };

type SessionEntries = Array<[string, string]>;

interface RoleSession {
  storageStatePath: string;
  sessionStorage: { origin: string; entries: SessionEntries } | null;
}

interface LoadedRecipe {
  filePath: string;
  recipe: CaptureRecipe;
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
    .filter((entry) => entry.endsWith(RECIPE_SUFFIX) && entry !== LOGIN_RECIPE_FILE)
    .sort()
    .map((entry) => path.join(capturesDir, entry));
}

function formatRecipeValidationError(
  filePath: string,
  raw: unknown,
  error: z.ZodError,
  locale: Locale,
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
      const isClipIssue = pathParts[2] === 'clip';
      const clipHint = isClipIssue ? ` — ${recStrings.invalidRecipeClipHint}` : '';
      const fieldSuffix = fieldPath ? ` (${fieldPath})` : '';
      return `  - ${shotLabel}${fieldSuffix}: ${issue.message}${clipHint}`;
    }

    const field = pathParts.length > 0 ? pathParts.join('.') : '<root>';
    return `  - ${field}: ${issue.message}`;
  });

  return recStrings.invalidRecipe(filePath, lines.join('\n'), EXPECTED_RECIPE_SHAPE);
}

async function loadRecipes(manualDir: string, locale: Locale = 'en'): Promise<LoadedRecipe[]> {
  const capturesDir = path.join(manualDir, 'captures');
  const files = await readRecipeFiles(capturesDir);
  const loaded: LoadedRecipe[] = [];

  for (const filePath of files) {
    const mod = (await import(pathToFileURL(await fs.realpath(filePath)).href)) as { default?: unknown };
    const parsed = captureRecipeSchema.safeParse(mod.default);
    if (!parsed.success) {
      throw new Error(formatRecipeValidationError(filePath, mod.default, parsed.error, locale));
    }
    loaded.push({ filePath, recipe: parsed.data });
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

    await page.screenshot({
      path: outputPath,
      fullPage,
      mask,
      maskColor: shot.maskColor ?? DEFAULT_MASK_COLOR,
      clip,
      animations: 'disabled',
    });
  } finally {
    await page.close();
  }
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

export async function runRecapture(options: RecaptureOptions): Promise<RecaptureResult> {
  const { manualDir, app, only, role: roleFilter, headless = true, locale = 'en' } = options;
  const loadedRecipes = await loadRecipes(manualDir, locale);
  const onlyRegex = only ? globToRegExp(only) : null;

  // Group filtered shots by role id (undefined = unauthenticated).
  const shotsByRole = new Map<string | undefined, RunnableShot[]>();
  for (const { recipe } of loadedRecipes) {
    if (roleFilter !== undefined && recipe.role !== roleFilter) {
      continue;
    }

    const matchingShots = recipe.shots.filter((shot) => !onlyRegex || onlyRegex.test(shot.name));
    if (matchingShots.length === 0) {
      continue;
    }

    const existing = shotsByRole.get(recipe.role) ?? [];
    existing.push(
      ...matchingShots.map((shot) => ({ ...shot, timeout: recipe.timeout, maskColor: recipe.maskColor })),
    );
    shotsByRole.set(recipe.role, existing);
  }

  if (shotsByRole.size === 0) {
    return { captured: [], failed: [] };
  }

  // Validate role configs and credentials before launching the browser.
  const roleCredentials = new Map<string, { user: string; password: string }>();
  let loginFn: LoginFn | null = null;
  for (const roleId of shotsByRole.keys()) {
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
    roleCredentials.set(
      roleId,
      readRoleCredentials({
        ...roleConfig,
        userEnv: roleConfig.userEnv,
        passwordEnv: roleConfig.passwordEnv,
      }),
    );
    if (!loginFn) {
      loginFn = await loadLoginFn(manualDir);
    }
  }

  const assetsDir = path.join(manualDir, 'assets');
  await fs.mkdir(assetsDir, { recursive: true });

  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'handover-recapture-'));
  const browser = await chromium.launch({ headless });
  const captured: string[] = [];
  const failed: Array<{ name: string; error: string }> = [];

  try {
    for (const [roleId, shots] of shotsByRole.entries()) {
      let session: RoleSession | undefined;
      const creds = roleId !== undefined ? roleCredentials.get(roleId) : undefined;
      let loginError: string | undefined;

      if (roleId !== undefined && creds) {
        const loginContext = await browser.newContext({
          viewport: app.viewport,
          baseURL: app.baseUrl,
        });
        try {
          const loginPage = await loginContext.newPage();
          let firstUrl: string | undefined;
          loginPage.on('framenavigated', (frame) => {
            if (!firstUrl && frame === loginPage.mainFrame() && frame.url() !== 'about:blank') {
              firstUrl = frame.url();
            }
          });
          await loginFn!(loginPage, creds);
          await waitForNetworkIdleSafe(loginPage);

          const origin = new URL(app.baseUrl).origin;
          const storagePath = path.join(tmpDir, `storage-${sanitizeFilenameSegment(roleId)}.json`);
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

          const host = new URL(app.baseUrl).hostname;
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
          viewport: app.viewport,
          baseURL: app.baseUrl,
          storageState: session?.storageStatePath,
        });
        try {
          await addSessionInitScript(context, session);
          await captureSingleShot(context, shot, app.baseUrl, app.viewport, assetsDir);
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

  return { captured, failed };
}

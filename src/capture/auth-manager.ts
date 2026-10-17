import { chromium, Browser, BrowserContext, Page } from 'playwright';
import path from 'node:path';
import fs from 'node:fs/promises';
import { HandoverStorage } from '../state/storage.js';

export interface ViewportConfig {
  width: number;
  height: number;
  deviceScaleFactor: number;
}

export async function getAuthenticatedContext(
  storage: HandoverStorage,
  roleId: string,
  baseUrl: string,
  viewport: ViewportConfig
): Promise<{ browser: Browser; context: BrowserContext; page: Page }> {
  await storage.ensureDirectories();
  const authStatePath = path.join(storage.paths.authDir, `${roleId}.json`);

  const browser = await chromium.launch({
    headless: false,
    args: ['--disable-web-security']
  });

  let context: BrowserContext;

  try {
    const stateContent = await fs.readFile(authStatePath, 'utf-8');
    context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      deviceScaleFactor: viewport.deviceScaleFactor,
      storageState: JSON.parse(stateContent),
      bypassCSP: true
    });
  } catch {
    context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      deviceScaleFactor: viewport.deviceScaleFactor,
      bypassCSP: true
    });
  }

  const page = await context.newPage();
  return { browser, context, page };
}

export async function saveRoleSession(
  context: BrowserContext,
  storage: HandoverStorage,
  roleId: string
): Promise<void> {
  const authStatePath = path.join(storage.paths.authDir, `${roleId}.json`);
  await context.storageState({ path: authStatePath });
}

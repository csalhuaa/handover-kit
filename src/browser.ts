import fs from 'node:fs';
import path from 'node:path';
import type { Browser, LaunchOptions } from 'playwright';

/** Chrome or Edge already installed on the machine, used when Playwright's Chromium was not downloaded. */
export function findSystemChrome(env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform): string | null {
  const candidates: string[] = [];
  if (platform === 'win32') {
    const roots = [env.PROGRAMFILES, env['PROGRAMFILES(X86)'], env.LOCALAPPDATA].filter((r): r is string => !!r);
    for (const root of roots) {
      candidates.push(path.join(root, 'Google', 'Chrome', 'Application', 'chrome.exe'));
      candidates.push(path.join(root, 'Microsoft', 'Edge', 'Application', 'msedge.exe'));
    }
  } else if (platform === 'darwin') {
    candidates.push('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge');
  } else {
    candidates.push('/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge');
  }
  return candidates.find((c) => fs.existsSync(c)) ?? null;
}

/** Path of the browser the kit will use: Playwright's Chromium, else the system Chrome or Edge; null when none. */
export async function chromiumExecutable(): Promise<string | null> {
  try {
    const { chromium } = await import('playwright');
    const own = chromium.executablePath();
    if (own && fs.existsSync(own)) return own;
  } catch {
    // Playwright not loadable: fall through to the system browser.
  }
  return findSystemChrome();
}

/** Launches Playwright's Chromium, or the installed Chrome/Edge when Chromium was never downloaded. */
export async function launchChromium(options: LaunchOptions = {}): Promise<Browser> {
  const { chromium } = await import('playwright');
  const own = chromium.executablePath();
  if (own && fs.existsSync(own)) return chromium.launch(options);
  const system = findSystemChrome();
  if (!system) return chromium.launch(options); // Playwright's own error says how to install it.
  return chromium.launch({ ...options, executablePath: system });
}

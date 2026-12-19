import fs from 'node:fs/promises';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { listRecipeShots, runRecapture } from '../src/recapture/run.js';

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function readPngDimensions(buffer: Buffer): { width: number; height: number } {
  expect(buffer.subarray(0, 8).equals(PNG_SIGNATURE)).toBe(true);
  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  return { width, height };
}

async function listFilesRecursive(dir: string): Promise<string[]> {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const results: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...(await listFilesRecursive(full)));
    } else {
      results.push(full);
    }
  }
  return results;
}

describe('recapture runner', () => {
  let server: http.Server;
  let baseUrl: string;
  let manualDir: string;
  const userEnv = 'HANDOVER_TEST_ADMIN_USER';
  const passEnv = 'HANDOVER_TEST_ADMIN_PASS';

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1');

      if (url.pathname === '/login' && req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(`<!doctype html>
<html>
  <body>
    <h1>Login</h1>
    <form method="POST" action="/login">
      <input name="user" aria-label="Usuario" />
      <input name="password" type="password" aria-label="Clave" />
      <button type="submit">Entrar</button>
    </form>
  </body>
</html>`);
        return;
      }

      if (url.pathname === '/login' && req.method === 'POST') {
        let body = '';
        req.on('data', (chunk) => {
          body += chunk;
        });
        req.on('end', () => {
          const params = new URLSearchParams(body);
          if (params.get('user') === 'admin-demo' && params.get('password') === 's3cr3t-pass') {
            res.writeHead(302, {
              'Set-Cookie': 'session=valid-admin; Path=/; HttpOnly',
              Location: '/dashboard',
            });
            res.end();
          } else {
            res.writeHead(401, { 'Content-Type': 'text/plain' });
            res.end('Unauthorized');
          }
        });
        return;
      }

      if (url.pathname === '/dashboard') {
        const cookie = req.headers.cookie ?? '';
        if (!cookie.includes('session=valid-admin')) {
          res.writeHead(302, { Location: '/login' });
          res.end();
          return;
        }
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(`<!doctype html>
<html>
  <head>
    <style>
      body { margin: 24px; font-family: sans-serif; }
      [role="listbox"] { width: 280px; height: 140px; border: 2px solid #333; padding: 8px; }
      .sensitive-token { display: inline-block; padding: 4px 8px; background: #fee; }
    </style>
  </head>
  <body>
    <h1>Panel principal</h1>
    <p>Token activo: <span class="sensitive-token">TOK-9999-SECRET</span></p>
    <button id="toggle-highlight" onclick="document.querySelector('[role=listbox]').style.background='#eef'">Resaltar</button>
    <ul role="listbox">
      <li role="option">Registro A</li>
      <li role="option">Registro B</li>
      <li role="option">Registro C</li>
    </ul>
  </body>
</html>`);
        return;
      }

      res.writeHead(404);
      res.end('Not found');
    });

    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;

    manualDir = await fs.mkdtemp(path.join(os.tmpdir(), 'handover-recapture-test-'));
    const capturesDir = path.join(manualDir, 'captures');
    await fs.mkdir(capturesDir, { recursive: true });

    await fs.writeFile(
      path.join(capturesDir, '_login.capture.mjs'),
      `export async function login(page, { user, password }) {
  await page.goto('/login');
  await page.getByLabel('Usuario').fill(user);
  await page.getByLabel('Clave').fill(password);
  await Promise.all([
    page.waitForURL('**/dashboard'),
    page.getByRole('button', { name: 'Entrar' }).click(),
  ]);
}
`,
      'utf8',
    );

    await fs.writeFile(
      path.join(capturesDir, 'admin.capture.mjs'),
      `export default {
  role: 'admin',
  shots: [
    {
      name: 'admin-list-clipped',
      path: '/dashboard',
      async before(page) {
        await page.locator('#toggle-highlight').click();
      },
      clip: { locator: '[role="listbox"]', padding: 12 },
    },
    {
      name: 'admin-dashboard-masked',
      path: '/dashboard',
      mask: ['.sensitive-token'],
    },
    {
      name: 'admin-broken-shot',
      path: '/dashboard',
      async before() {
        throw new Error('Simulated shot failure');
      },
    },
  ],
};
`,
      'utf8',
    );
  });

  afterAll(async () => {
    delete process.env[userEnv];
    delete process.env[passEnv];
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await fs.rm(manualDir, { recursive: true, force: true });
  });

  it('lists all declared recipe shot names excluding _login', async () => {
    const shots = await listRecipeShots(manualDir);
    expect(shots).toEqual([
      'admin-list-clipped',
      'admin-dashboard-masked',
      'admin-broken-shot',
    ]);
  });

  it('fails with a clear error naming the missing env var', async () => {
    delete process.env[userEnv];
    delete process.env[passEnv];

    await expect(
      runRecapture({
        manualDir,
        app: {
          baseUrl,
          viewport: { width: 1280, height: 720 },
          roles: [{ id: 'admin', name: 'Administrador', userEnv, passwordEnv: passEnv }],
        },
      }),
    ).rejects.toThrow(userEnv);
  });

  it('captures clipped and masked PNGs, records failures without stopping, and keeps storageState outside manualDir', async () => {
    process.env[userEnv] = 'admin-demo';
    process.env[passEnv] = 's3cr3t-pass';

    const viewport = { width: 1280, height: 720 };
    const result = await runRecapture({
      manualDir,
      app: {
        baseUrl,
        viewport,
        roles: [{ id: 'admin', name: 'Administrador', userEnv, passwordEnv: passEnv }],
      },
      headless: true,
    });

    expect(result.captured).toEqual(['admin-list-clipped', 'admin-dashboard-masked']);
    expect(result.failed).toHaveLength(1);
    expect(result.failed[0].name).toBe('admin-broken-shot');
    expect(result.failed[0].error).toContain('Simulated shot failure');

    const clippedBuf = await fs.readFile(path.join(manualDir, 'assets', 'admin-list-clipped.png'));
    const maskedBuf = await fs.readFile(path.join(manualDir, 'assets', 'admin-dashboard-masked.png'));

    const clippedDims = readPngDimensions(clippedBuf);
    const maskedDims = readPngDimensions(maskedBuf);

    expect(clippedDims.width).toBeGreaterThan(0);
    expect(clippedDims.height).toBeGreaterThan(0);
    expect(clippedDims.width).toBeLessThan(viewport.width);
    expect(clippedDims.height).toBeLessThan(viewport.height);

    expect(maskedDims.width).toBe(viewport.width);
    expect(maskedDims.height).toBe(viewport.height);

    const allFilesInManualDir = await listFilesRecursive(manualDir);
    const jsonFiles = allFilesInManualDir.filter((f) => f.endsWith('.json'));
    expect(jsonFiles).toEqual([]);
  }, 60_000);

  it('filters shots by glob with only option', async () => {
    process.env[userEnv] = 'admin-demo';
    process.env[passEnv] = 's3cr3t-pass';

    const result = await runRecapture({
      manualDir,
      only: '*-masked',
      app: {
        baseUrl,
        viewport: { width: 1280, height: 720 },
        roles: [{ id: 'admin', name: 'Administrador', userEnv, passwordEnv: passEnv }],
      },
      headless: true,
    });

    expect(result.captured).toEqual(['admin-dashboard-masked']);
    expect(result.failed).toEqual([]);
  }, 60_000);
});

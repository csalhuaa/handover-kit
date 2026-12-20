import fs from 'node:fs/promises';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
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

      if (url.pathname === '/public') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(`<!doctype html>
<html>
  <head>
    <style>
      .fade-box { width: 200px; height: 60px; background: #cde; transition: opacity 2s linear; opacity: 1; }
    </style>
  </head>
  <body>
    <h1>Página pública</h1>
    <div id="status" class="fade-box">inicial</div>
    <script>
      setTimeout(() => { document.getElementById('status').textContent = 'listo'; }, 80);
    </script>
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
  }, 120_000);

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
  }, 120_000);

  it('rejects invalid recipe shapes before launching the browser with file, shot name, and expected shape', async () => {
    const cases: Array<{ label: string; content: string; matchers: Array<string | RegExp> }> = [
      {
        label: 'clip with { x, y, width, height }',
        content: `export default {
  shots: [{ name: 'bad-rect', path: '/public', clip: { x: 0, y: 0, width: 100, height: 50 } }],
};`,
        matchers: ['bad-rect', /clip/i, /locator/i, /padding/i],
      },
      {
        label: 'clip as string',
        content: `export default {
  shots: [{ name: 'bad-str', path: '/public', clip: 'header' }],
};`,
        matchers: ['bad-str', /clip/i, /locator/i, /string/i],
      },
      {
        label: 'clip with { selector }',
        content: `export default {
  shots: [{ name: 'bad-sel', path: '/public', clip: { selector: '#box' } }],
};`,
        matchers: ['bad-sel', /clip/i, /selector/i, /locator/i],
      },
      {
        label: 'missing shots array',
        content: `export default { role: 'admin' };`,
        matchers: [/shots/i, /Expected recipe shape/i],
      },
      {
        label: 'invalid shot name with path separator',
        content: `export default { shots: [{ name: '../escape', path: '/public' }] };`,
        matchers: ['../escape', /path separators/i],
      },
      {
        label: 'negative waitMs',
        content: `export default { shots: [{ name: 'bad-wait', path: '/public', waitMs: -50 }] };`,
        matchers: ['bad-wait', /waitMs/i],
      },
      {
        label: 'non-function before',
        content: `export default { shots: [{ name: 'bad-before', path: '/public', before: 'click' }] };`,
        matchers: ['bad-before', /before/i, /function/i],
      },
    ];

    for (const tc of cases) {
      const tmpManual = await fs.mkdtemp(path.join(os.tmpdir(), 'handover-bad-recipe-'));
      const capturesDir = path.join(tmpManual, 'captures');
      await fs.mkdir(capturesDir, { recursive: true });
      const recipeFile = path.join(capturesDir, 'invalid.capture.mjs');
      await fs.writeFile(recipeFile, tc.content, 'utf8');

      const launchSpy = vi.spyOn(chromium, 'launch');
      try {
        let caught: Error | undefined;
        try {
          await runRecapture({
            manualDir: tmpManual,
            app: {
              baseUrl,
              viewport: { width: 1280, height: 720 },
              roles: [],
            },
          });
        } catch (err) {
          caught = err as Error;
        }
        expect(caught, tc.label).toBeDefined();
        expect(caught!.message, tc.label).toContain(recipeFile);
        for (const m of tc.matchers) {
          if (typeof m === 'string') {
            expect(caught!.message, tc.label).toContain(m);
          } else {
            expect(caught!.message, tc.label).toMatch(m);
          }
        }
        expect(launchSpy, tc.label).not.toHaveBeenCalled();
      } finally {
        launchSpy.mockRestore();
        await fs.rm(tmpManual, { recursive: true, force: true });
      }
    }
  });

  it('localizes recipe validation error in Spanish when locale is es', async () => {
    const tmpManual = await fs.mkdtemp(path.join(os.tmpdir(), 'handover-bad-recipe-es-'));
    const capturesDir = path.join(tmpManual, 'captures');
    await fs.mkdir(capturesDir, { recursive: true });
    await fs.writeFile(
      path.join(capturesDir, 'invalid.capture.mjs'),
      `export default { shots: [{ name: 'recorte-malo', path: '/public', clip: 'header' }] };`,
      'utf8',
    );
    const launchSpy = vi.spyOn(chromium, 'launch');
    try {
      await expect(
        runRecapture({
          manualDir: tmpManual,
          locale: 'es',
          app: { baseUrl, viewport: { width: 1280, height: 720 }, roles: [] },
        }),
      ).rejects.toThrow(/Receta de captura inválida.*recorte-malo.*se esperaba clip: \{ locator: string, padding\?: number \}/s);
      expect(launchSpy).not.toHaveBeenCalled();
    } finally {
      launchSpy.mockRestore();
      await fs.rm(tmpManual, { recursive: true, force: true });
    }
  });

  it('runs a recipe without role or with a credential-less role without requiring _login.capture.mjs, ignores .example files, and disables animations', async () => {
    const tmpManual = await fs.mkdtemp(path.join(os.tmpdir(), 'handover-nologin-'));
    const capturesDir = path.join(tmpManual, 'captures');
    await fs.mkdir(capturesDir, { recursive: true });

    await fs.writeFile(
      path.join(capturesDir, 'public.capture.mjs'),
      `export default {
  shots: [
    { name: 'public-home', path: '/public', waitMs: 150 },
  ],
};
`,
      'utf8',
    );
    await fs.writeFile(
      path.join(capturesDir, 'visitor.capture.mjs'),
      `export default {
  role: 'visitor',
  shots: [
    { name: 'visitor-home', path: '/public', waitMs: 0 },
  ],
};
`,
      'utf8',
    );
    await fs.writeFile(
      path.join(capturesDir, 'ejemplo.capture.mjs.example'),
      `export default { invalid: true };\n`,
      'utf8',
    );

    try {
      const shots = await listRecipeShots(tmpManual);
      expect(shots).toEqual(['public-home', 'visitor-home']);

      const result = await runRecapture({
        manualDir: tmpManual,
        app: {
          baseUrl,
          viewport: { width: 1024, height: 600 },
          roles: [{ id: 'visitor', name: 'Visitante' }],
        },
        headless: true,
      });

      expect(result.captured).toEqual(['public-home', 'visitor-home']);
      expect(result.failed).toEqual([]);

      const pubBuf = await fs.readFile(path.join(tmpManual, 'assets', 'public-home.png'));
      expect(readPngDimensions(pubBuf)).toEqual({ width: 1024, height: 600 });
    } finally {
      await fs.rm(tmpManual, { recursive: true, force: true });
    }
  }, 120_000);

  it('throws clear error before launching browser when only one of userEnv/passwordEnv is set', async () => {
    const tmpManual = await fs.mkdtemp(path.join(os.tmpdir(), 'handover-partial-env-'));
    const capturesDir = path.join(tmpManual, 'captures');
    await fs.mkdir(capturesDir, { recursive: true });
    await fs.writeFile(
      path.join(capturesDir, 'partial.capture.mjs'),
      `export default { role: 'half', shots: [{ name: 's1', path: '/public' }] };`,
      'utf8',
    );

    const launchSpy = vi.spyOn(chromium, 'launch');
    try {
      await expect(
        runRecapture({
          manualDir: tmpManual,
          app: {
            baseUrl,
            viewport: { width: 1024, height: 600 },
            roles: [{ id: 'half', name: 'Half Auth', userEnv: 'ONLY_USER' }],
          },
        }),
      ).rejects.toThrow(/passwordEnv/);
      expect(launchSpy).not.toHaveBeenCalled();
    } finally {
      launchSpy.mockRestore();
      await fs.rm(tmpManual, { recursive: true, force: true });
    }
  });
});

import { randomBytes, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { checkPackage } from '../check.js';
import type { Locale } from '../config.js';
import { getStrings } from '../i18n.js';
import { loadPackage, type LoadedPackage } from '../manifest.js';
import { kitRoot } from '../sbom-hints.js';
import type { ApiError } from './contract.js';
import { FileApiError, parseFileQuery, readRepoFileSnippet } from './api/file.js';
import { buildInboxFromCheck } from './api/inbox.js';
import { buildStateResponse } from './api/state.js';

const COOKIE_NAME = 'handover_ui';
const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

const CSP_VALUE =
  "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'";

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

export interface UiServerOptions {
  packageDir: string;
  repoDir: string;
  port?: number;
  locale?: Locale;
  /** Built web app directory (default: <kit>/dist/ui). */
  uiDir?: string;
}

export interface UiServerHandle {
  url: string;
  port: number;
  token: string;
  server: http.Server;
  close: () => Promise<void>;
}

function tokensEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

function parseCookie(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    if (key === name) {
      return part.slice(eq + 1).trim();
    }
  }
  return undefined;
}

function setSecurityHeaders(res: http.ServerResponse, noStore = false): void {
  res.setHeader('Content-Security-Policy', CSP_VALUE);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  if (noStore) {
    res.setHeader('Cache-Control', 'no-store');
  }
}

function sendJson(res: http.ServerResponse, status: number, body: unknown): void {
  setSecurityHeaders(res, true);
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
  });
  res.end(payload);
}

function sendError(res: http.ServerResponse, status: number, error: string): void {
  const body: ApiError = { error };
  sendJson(res, status, body);
}

function isAllowedHost(hostHeader: string | undefined, port: number): boolean {
  if (!hostHeader) return false;
  const lower = hostHeader.trim().toLowerCase();
  return lower === `127.0.0.1:${port}` || lower === `localhost:${port}`;
}

function isAllowedOrigin(originHeader: string | undefined, port: number): boolean {
  if (!originHeader) return false;
  const lower = originHeader.trim().toLowerCase();
  return lower === `http://127.0.0.1:${port}` || lower === `http://localhost:${port}`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderNotBuiltHtml(locale: Locale): string {
  const s = getStrings(locale).ui;
  return `<!doctype html>
<html lang="${locale}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(s.notBuiltTitle)}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; max-width: 40rem; margin: 4rem auto; padding: 0 1.5rem; color: #1c1917; background: #fafaf9; line-height: 1.5; }
    h1 { font-size: 1.5rem; margin-bottom: 0.5rem; }
    p { color: #57534e; }
  </style>
</head>
<body>
  <h1>${escapeHtml(s.notBuiltTitle)}</h1>
  <p>${escapeHtml(s.notBuiltBody)}</p>
</body>
</html>
`;
}

function isPathInside(rootDir: string, targetPath: string): boolean {
  const normRoot = process.platform === 'win32' ? path.resolve(rootDir).toLowerCase() : path.resolve(rootDir);
  const normTarget = process.platform === 'win32' ? path.resolve(targetPath).toLowerCase() : path.resolve(targetPath);
  const prefix = normRoot.endsWith(path.sep) ? normRoot : `${normRoot}${path.sep}`;
  return normTarget === normRoot || normTarget.startsWith(prefix);
}

function tryServeStatic(
  res: http.ServerResponse,
  req: http.IncomingMessage,
  distUiDir: string,
  pathname: string,
  locale: Locale,
): void {
  const indexPath = path.join(distUiDir, 'index.html');
  if (!fs.existsSync(distUiDir) || !fs.existsSync(indexPath)) {
    const html = renderNotBuiltHtml(locale);
    setSecurityHeaders(res, true);
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Length': Buffer.byteLength(html),
    });
    res.end(req.method === 'HEAD' ? undefined : html);
    return;
  }

  let realRoot: string;
  try {
    realRoot = fs.realpathSync.native(distUiDir);
  } catch {
    const html = renderNotBuiltHtml(locale);
    setSecurityHeaders(res, true);
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Length': Buffer.byteLength(html),
    });
    res.end(req.method === 'HEAD' ? undefined : html);
    return;
  }

  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    sendError(res, 400, getStrings(locale).ui.invalidQuery('path'));
    return;
  }

  if (decoded.includes('\0')) {
    sendError(res, 400, getStrings(locale).ui.invalidQuery('path'));
    return;
  }

  const rel = decoded.replace(/^\/+/, '');
  const candidate = rel ? path.resolve(realRoot, rel) : path.resolve(realRoot, 'index.html');
  let targetPath: string | null = null;

  if (isPathInside(realRoot, candidate) && fs.existsSync(candidate)) {
    try {
      const realCandidate = fs.realpathSync.native(candidate);
      if (isPathInside(realRoot, realCandidate) && fs.statSync(realCandidate).isFile()) {
        targetPath = realCandidate;
      }
    } catch {
      targetPath = null;
    }
  }

  if (!targetPath) {
    // Unknown non-/api routes fall back to SPA index.html
    try {
      const realIndex = fs.realpathSync.native(indexPath);
      if (isPathInside(realRoot, realIndex) && fs.statSync(realIndex).isFile()) {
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
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Length': Buffer.byteLength(html),
    });
    res.end(req.method === 'HEAD' ? undefined : html);
    return;
  }

  const ext = path.extname(targetPath).toLowerCase();
  const contentType = MIME_TYPES[ext] ?? 'application/octet-stream';
  const stat = fs.statSync(targetPath);
  setSecurityHeaders(res, false);
  res.writeHead(200, {
    'Content-Type': contentType,
    'Content-Length': stat.size,
  });
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  fs.createReadStream(targetPath).pipe(res);
}

function loadFreshPackage(packageDir: string): LoadedPackage {
  return loadPackage(packageDir);
}

export async function startUiServer(options: UiServerOptions): Promise<UiServerHandle> {
  const packageDir = path.resolve(options.packageDir);
  const repoDir = path.resolve(options.repoDir);
  const requestedPort = options.port ?? 0;
  const distUiDir = options.uiDir ?? path.join(kitRoot(), 'dist', 'ui');

  let defaultLocale: Locale = options.locale ?? 'es';
  if (!options.locale) {
    try {
      defaultLocale = loadFreshPackage(packageDir).config.locale;
    } catch {
      defaultLocale = 'es';
    }
  }

  const token = randomBytes(24).toString('base64url');
  let boundPort = requestedPort;

  const server = http.createServer((req, res) => {
    void (async () => {
      const uiStrings = getStrings(defaultLocale).ui;
      const method = (req.method ?? 'GET').toUpperCase();

      if (!isAllowedHost(req.headers.host, boundPort)) {
        sendError(res, 421, uiStrings.invalidHost);
        return;
      }

      if (MUTATING_METHODS.has(method) && !isAllowedOrigin(req.headers.origin, boundPort)) {
        sendError(res, 403, uiStrings.invalidOrigin);
        return;
      }

      let parsedUrl: URL;
      try {
        parsedUrl = new URL(req.url ?? '/', `http://127.0.0.1:${boundPort}`);
      } catch {
        sendError(res, 400, uiStrings.invalidQuery('url'));
        return;
      }

      const { pathname, searchParams } = parsedUrl;

      // Token exchange: GET /?t=<token> -> set HttpOnly SameSite=Strict cookie & redirect to /
      if (method === 'GET' && pathname === '/' && searchParams.has('t')) {
        const provided = searchParams.get('t') ?? '';
        if (!tokensEqual(provided, token)) {
          sendError(res, 401, uiStrings.unauthorized);
          return;
        }
        setSecurityHeaders(res, true);
        res.setHeader('Set-Cookie', `${COOKIE_NAME}=${token}; HttpOnly; SameSite=Strict; Path=/`);
        res.writeHead(302, { Location: '/' });
        res.end();
        return;
      }

      // API routes
      if (pathname === '/api' || pathname.startsWith('/api/')) {
        const cookieToken = parseCookie(req.headers.cookie, COOKIE_NAME);
        if (!cookieToken || !tokensEqual(cookieToken, token)) {
          sendError(res, 401, uiStrings.unauthorized);
          return;
        }

        if (method !== 'GET') {
          sendError(res, 404, uiStrings.notFound);
          return;
        }

        if (pathname === '/api/state') {
          const pkg = loadFreshPackage(packageDir);
          const normalCheck = await checkPackage({ pkg, final: false });
          const finalCheck = await checkPackage({ pkg, final: true });
          const inbox = buildInboxFromCheck(pkg, normalCheck);
          const state = await buildStateResponse({
            pkg,
            repoDir,
            normalCheck,
            finalCheck,
            inbox,
          });
          sendJson(res, 200, state);
          return;
        }

        if (pathname === '/api/inbox') {
          const pkg = loadFreshPackage(packageDir);
          const normalCheck = await checkPackage({ pkg, final: false });
          const inbox = buildInboxFromCheck(pkg, normalCheck);
          sendJson(res, 200, inbox);
          return;
        }

        if (pathname === '/api/file') {
          let activeLocale = defaultLocale;
          try {
            activeLocale = loadFreshPackage(packageDir).config.locale;
          } catch {
            // Fall back to defaultLocale
          }
          try {
            const { reqPath, line, context } = parseFileQuery(searchParams, activeLocale);
            const snippet = readRepoFileSnippet({
              repoDir,
              reqPath,
              line,
              context,
              locale: activeLocale,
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

        sendError(res, 404, uiStrings.notFound);
        return;
      }

      if (method !== 'GET' && method !== 'HEAD') {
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

  await new Promise<void>((resolve, reject) => {
    const onError = (err: Error) => {
      server.off('listening', onListening);
      reject(err);
    };
    const onListening = () => {
      server.off('error', onError);
      resolve();
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(requestedPort, '127.0.0.1');
  });

  const addr = server.address();
  if (!addr || typeof addr === 'string') {
    server.close();
    throw new Error('Failed to determine bound port for UI server');
  }
  boundPort = addr.port;
  const url = `http://127.0.0.1:${boundPort}/?t=${token}`;

  const close = async (): Promise<void> => {
    if (typeof server.closeAllConnections === 'function') {
      server.closeAllConnections();
    }
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  };

  return { url, port: boundPort, token, server, close };
}

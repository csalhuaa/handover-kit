import { randomBytes, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import type { Locale } from '../config.js';
import { getStrings } from '../i18n.js';
import { hasPackageManifest, loadPackage, type LoadedPackage } from '../manifest.js';
import { kitRoot } from '../sbom-hints.js';
import { dismissDecisions } from '../review.js';
import type { ApiError } from './contract.js';
import { ActionApiError, createActionRunner } from './api/actions.js';
import { createActivity } from './api/activity.js';
import { getDeliveryResponse, patchDeliveryResponse } from './api/delivery.js';
import { getPlanResponse, patchPlanResponse } from './api/plan.js';
import { getAcceptanceResponse, getTraceabilityResponse, patchCaseResponse, patchObservationResponse, postObservationResponse, type AcceptanceHttpResult } from './api/acceptance.js';
import { attachmentDisposition, resolvePackageAsset, SVG_CSP_VALUE } from './api/asset.js';
import { getDataResponse, patchNotesResponse } from './api/data.js';
import { getDocumentResponse } from './api/document.js';
import { getDocumentListResponse, patchDocumentResponse } from './api/inclusion.js';
import { createEventHub, type ChangeArea } from './api/events.js';
import { buildEvidenceResponse } from './api/evidence.js';
import { FileApiError, parseFileQuery, readRepoFileSnippet } from './api/file.js';
import { getFindingsResponse, patchFindingResponse } from './api/findings.js';
import { getResultsResponse } from './api/results.js';
import { getReviewResponse, patchReviewResponse, postReviewResponse } from './api/review.js';
import { getSetupResponse, postSetupResponse } from './api/setup.js';
import { computeCheckBundle, createBundleCache } from './api/state-cache.js';
import { cached, detectKit, type DetectKitOptions } from './api/kit.js';
import { createToolsService } from './api/tools.js';
import { handleSessionRequest, type SessionIdentity } from './session.js';
import type { DoctorProbes } from '../doctor.js';

const COOKIE_NAME = 'handover_ui';
const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const MAX_JSON_BODY_BYTES = 1024 * 1024;
const ALL_AREAS: ChangeArea[] = ['state', 'inbox', 'review', 'findings', 'results', 'evidence', 'data', 'acceptance'];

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
  /** CLI entrypoint invoked by POST /api/actions (default: <kit>/dist/cli.js). */
  cliEntry?: string;
  /** Start computing the checks behind the seal right away (the CLI does; tests compute on the first request). */
  warmChecks?: boolean;
  /** Probes of the tools screen (default: those of `handover doctor`). */
  doctorProbes?: DoctorProbes;
  /** How `handover` is looked up for the agent brief (default: this process and its PATH). */
  kit?: DetectKitOptions;
  /** Lets the CLI recognize and stop this server (see session.ts). */
  session?: SessionIdentity;
  /** Calls `onIdle` once after `ms` without an open request (a connected browser holds one: SSE). */
  idle?: { ms: number; onIdle: () => void; now?: () => number; everyMs?: number };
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

function sendJson(
  res: http.ServerResponse,
  status: number,
  body: unknown,
  extraHeaders?: Record<string, string>,
): void {
  setSecurityHeaders(res, true);
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
    ...(extraHeaders ?? {}),
  });
  res.end(payload);
}

function sendError(res: http.ServerResponse, status: number, error: string): void {
  const body: ApiError = { error };
  sendJson(res, status, body);
}

class BodyError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

function readJsonBody(req: http.IncomingMessage, locale: Locale): Promise<unknown> {
  const ui = getStrings(locale).ui;
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    let failed = false;

    req.on('data', (chunk: Buffer) => {
      if (failed) return;
      totalBytes += chunk.length;
      if (totalBytes > MAX_JSON_BODY_BYTES) {
        failed = true;
        reject(new BodyError(413, ui.bodyTooLarge));
        return;
      }
      chunks.push(chunk);
    });
    req.on('error', (err) => {
      if (failed) return;
      failed = true;
      reject(err);
    });
    req.on('end', () => {
      if (failed) return;
      const raw = Buffer.concat(chunks).toString('utf8');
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

function beginSse(res: http.ServerResponse): void {
  setSecurityHeaders(res, true);
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-store',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.flushHeaders?.();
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

  const kit = cached(() => detectKit({ repoDir, ...options.kit }));
  const tools = createToolsService({ packageDir, repoDir, kit, probes: options.doctorProbes });
  if (options.warmChecks) void kit.get();

  const token = randomBytes(24).toString('base64url');
  let boundPort = requestedPort;

  // The checks behind the seal take seconds: the last result is served at once and recomputed when files change.
  const bundleCache = createBundleCache(() => computeCheckBundle(packageDir, repoDir), {
    onRefreshed: () => eventsHub.announce(['state', 'inbox', 'acceptance']),
  });
  const eventsHub = createEventHub(packageDir, repoDir, {
    onChanged: (areas) => {
      if (areas.some((a) => a === 'state' || a === 'inbox')) bundleCache.invalidate();
    },
  });
  if (options.warmChecks && hasPackageManifest(packageDir)) bundleCache.warm();
  const activity = createActivity(packageDir);
  const actionStarts = new Map<string, number>();
  const actionRunner = createActionRunner({
    packageDir,
    repoDir,
    ...(options.cliEntry ? { cliEntry: options.cliEntry } : {}),
    onActionState: ({ runId, name, state }) => {
      // What a build or sync of the interface writes is not somebody else working.
      if (state === 'started') actionStarts.set(runId, Date.now());
      else activity.claim(actionStarts.get(runId) ?? Date.now());
      eventsHub.emitAction(runId, name, state);
    },
  });

  const now = options.idle?.now ?? Date.now;
  let openRequests = 0;
  let lastRequest = now();
  let idleTimer: NodeJS.Timeout | undefined;

  const server = http.createServer((req, res) => {
    openRequests += 1;
    lastRequest = now();
    res.once('close', () => {
      openRequests -= 1;
      lastRequest = now();
    });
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

      // What the interface saves is claimed as its own, so it does not count as activity.
      if (MUTATING_METHODS.has(method) && pathname !== '/api/actions') {
        // Creating the package copies templates with their old file times: everything there is the interface's.
        const since = pathname === '/api/setup' ? 0 : Date.now();
        const end = res.end.bind(res);
        res.end = ((...args: Parameters<typeof end>) => {
          if (res.statusCode < 300) activity.claim(since);
          return end(...args);
        }) as typeof res.end;
      }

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

      // The CLI proves with the token that it may ask; a browser never calls this.
      if (options.session && handleSessionRequest(req, res, parsedUrl, token, options.session)) return;

      // API routes
      if (pathname === '/api' || pathname.startsWith('/api/')) {
        const cookieToken = parseCookie(req.headers.cookie, COOKIE_NAME);
        if (!cookieToken || !tokensEqual(cookieToken, token)) {
          sendError(res, 401, uiStrings.unauthorized);
          return;
        }

        if (pathname === '/api/setup' && method === 'GET') {
          sendJson(res, 200, getSetupResponse(packageDir, repoDir, await kit.get(), options.session?.agent));
          return;
        }

        if (pathname === '/api/setup' && method === 'POST') {
          let payload: unknown;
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

        if (pathname === '/api/events' && method === 'GET') {
          beginSse(res);
          eventsHub.subscribe(req, res);
          return;
        }

        // Without a package there is nothing else to serve.
        if (!hasPackageManifest(packageDir)) {
          sendError(res, 409, uiStrings.setupRequired);
          return;
        }

        if (method === 'GET' && pathname === '/api/tools') {
          try {
            sendJson(res, 200, await tools.get(searchParams.get('refresh') === '1'));
          } catch (err) {
            sendError(res, 400, err instanceof Error ? err.message : String(err));
          }
          return;
        }

        if (method === 'GET' && pathname === '/api/activity') {
          sendJson(res, 200, activity.read(loadFreshPackage(packageDir)));
          return;
        }

        const inclusionMatch = /^\/api\/documents\/([^/]+)$/.exec(pathname);
        if ((pathname === '/api/documents' && method === 'GET') || (inclusionMatch && method === 'PATCH')) {
          const pkg = loadFreshPackage(packageDir);
          if (!inclusionMatch) {
            const list = getDocumentListResponse(pkg);
            sendJson(res, list.status, list.body, { ETag: `"${list.etag}"` });
            return;
          }
          let id: string;
          try {
            id = decodeURIComponent(inclusionMatch[1]);
          } catch {
            sendError(res, 400, getStrings(pkg.config.locale).ui.invalidQuery('type'));
            return;
          }
          let payload: unknown;
          try {
            payload = await readJsonBody(req, pkg.config.locale);
          } catch (err) {
            if (err instanceof BodyError) {
              sendError(res, err.status, err.message);
              return;
            }
            throw err;
          }
          const ifMatch = req.headers['if-match'];
          const result = await patchDocumentResponse({ pkg, id, payload, ifMatchHeader: Array.isArray(ifMatch) ? ifMatch[0] : ifMatch });
          if (result.status === 200) eventsHub.emitChanged(['state', 'inbox', 'acceptance']);
          sendJson(res, result.status, result.body, result.etag ? { ETag: `"${result.etag}"` } : undefined);
          return;
        }

        if (pathname === '/api/delivery' && method === 'GET') {
          const result = getDeliveryResponse(loadFreshPackage(packageDir));
          sendJson(res, result.status, result.body, result.etag ? { ETag: `"${result.etag}"` } : undefined);
          return;
        }

        if (pathname === '/api/delivery' && method === 'PATCH') {
          const pkg = loadFreshPackage(packageDir);
          let payload: unknown;
          try {
            payload = await readJsonBody(req, pkg.config.locale);
          } catch (err) {
            if (err instanceof BodyError) {
              sendError(res, err.status, err.message);
              return;
            }
            throw err;
          }
          const ifMatch = req.headers['if-match'];
          const result = patchDeliveryResponse({ pkg, payload, ifMatchHeader: Array.isArray(ifMatch) ? ifMatch[0] : ifMatch });
          if (result.status === 200) eventsHub.emitChanged(['state', 'inbox']);
          sendJson(res, result.status, result.body, result.etag ? { ETag: `"${result.etag}"` } : undefined);
          return;
        }

        if (pathname === '/api/plan' && method === 'GET') {
          const result = getPlanResponse(loadFreshPackage(packageDir));
          sendJson(res, result.status, result.body, result.etag ? { ETag: `"${result.etag}"` } : undefined);
          return;
        }

        if (pathname === '/api/plan' && method === 'PATCH') {
          const pkg = loadFreshPackage(packageDir);
          let payload: unknown;
          try {
            payload = await readJsonBody(req, pkg.config.locale);
          } catch (err) {
            if (err instanceof BodyError) {
              sendError(res, err.status, err.message);
              return;
            }
            throw err;
          }
          const ifMatch = req.headers['if-match'];
          const result = patchPlanResponse({ pkg, repoDir, payload, ifMatchHeader: Array.isArray(ifMatch) ? ifMatch[0] : ifMatch });
          if (result.status === 200) eventsHub.emitChanged(['state', 'inbox', 'review']);
          sendJson(res, result.status, result.body, result.etag ? { ETag: `"${result.etag}"` } : undefined);
          return;
        }

        if (method === 'GET' && pathname === '/api/state') {
          sendJson(res, 200, (await bundleCache.get()).state);
          return;
        }

        if (method === 'GET' && pathname === '/api/inbox') {
          sendJson(res, 200, (await bundleCache.get()).inbox);
          return;
        }

        const sendAcceptance = (result: AcceptanceHttpResult): void => {
          if (result.changed && result.status < 300) eventsHub.emitChanged([...result.changed, 'state', 'inbox']);
          sendJson(res, result.status, result.body, result.etag ? { ETag: `"${result.etag}"` } : undefined);
        };

        if (pathname === '/api/acceptance' && method === 'GET') {
          const pkg = loadFreshPackage(packageDir);
          sendAcceptance(getAcceptanceResponse(pkg, (await bundleCache.get()).finalIssues));
          return;
        }

        if (pathname === '/api/acceptance/traceability' && method === 'GET') {
          const pkg = loadFreshPackage(packageDir);
          sendAcceptance(getTraceabilityResponse(pkg));
          return;
        }

        const acceptanceCaseMatch = /^\/api\/acceptance\/cases\/([^/]+)$/.exec(pathname);
        const acceptanceObsMatch = /^\/api\/acceptance\/observations(?:\/([^/]+))?$/.exec(pathname);
        if ((acceptanceCaseMatch && method === 'PATCH') || (acceptanceObsMatch && (acceptanceObsMatch[1] ? method === 'PATCH' : method === 'POST'))) {
          const pkg = loadFreshPackage(packageDir);
          let id = '';
          try {
            id = decodeURIComponent((acceptanceCaseMatch ?? acceptanceObsMatch)![1] ?? '');
          } catch {
            sendError(res, 400, getStrings(pkg.config.locale).ui.invalidQuery('id'));
            return;
          }
          let payload: unknown;
          try {
            payload = await readJsonBody(req, pkg.config.locale);
          } catch (err) {
            if (err instanceof BodyError) {
              sendError(res, err.status, err.message);
              return;
            }
            throw err;
          }
          const ifMatch = req.headers['if-match'];
          const common = {
            pkg,
            payload,
            ifMatchHeader: Array.isArray(ifMatch) ? ifMatch[0] : ifMatch,
            finalCheck: (await bundleCache.get()).finalIssues,
          };
          sendAcceptance(
            acceptanceCaseMatch
              ? patchCaseResponse({ ...common, id })
              : id
                ? patchObservationResponse({ ...common, id })
                : postObservationResponse(common),
          );
          return;
        }

        if (method === 'GET' && pathname === '/api/file') {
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
              packageDir,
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

        if (pathname === '/api/review' && method === 'GET') {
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
            searchParams.get('document'),
          );
          sendJson(
            res,
            result.status,
            result.body,
            result.etag ? { ETag: `"${result.etag}"` } : undefined,
          );
          return;
        }

        if (pathname === '/api/review' && method === 'POST') {
          const activeLocale = (() => {
            try {
              return loadFreshPackage(packageDir).config.locale;
            } catch {
              return defaultLocale;
            }
          })();
          let payload: unknown;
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
            eventsHub.emitChanged(['review', 'inbox']);
          }
          sendJson(
            res,
            result.status,
            result.body,
            result.etag ? { ETag: `"${result.etag}"` } : undefined,
          );
          return;
        }

        const reviewPatchMatch = /^\/api\/review\/([^/]+)$/.exec(pathname);
        if (reviewPatchMatch && method === 'PATCH') {
          const activeLocale = (() => {
            try {
              return loadFreshPackage(packageDir).config.locale;
            } catch {
              return defaultLocale;
            }
          })();
          let id: string;
          try {
            id = decodeURIComponent(reviewPatchMatch[1]);
          } catch {
            sendError(res, 400, getStrings(activeLocale).ui.invalidQuery('id'));
            return;
          }
          let payload: unknown;
          try {
            payload = await readJsonBody(req, activeLocale);
          } catch (err) {
            if (err instanceof BodyError) {
              sendError(res, err.status, err.message);
              return;
            }
            throw err;
          }
          const ifMatch = req.headers['if-match'];
          const result = patchReviewResponse({
            pkgDir: packageDir,
            repoDir,
            locale: activeLocale,
            id,
            payload,
            ifMatchHeader: Array.isArray(ifMatch) ? ifMatch[0] : ifMatch,
          });
          if (result.status === 200) {
            eventsHub.emitChanged(['review', 'inbox']);
          }
          sendJson(
            res,
            result.status,
            result.body,
            result.etag ? { ETag: `"${result.etag}"` } : undefined,
          );
          return;
        }

        if (pathname === '/api/findings' && method === 'GET') {
          const pkg = loadFreshPackage(packageDir);
          const result = await getFindingsResponse(pkg, repoDir);
          sendJson(
            res,
            result.status,
            result.body,
            result.etag ? { ETag: `"${result.etag}"` } : undefined,
          );
          return;
        }

        const findingPatchMatch = /^\/api\/findings\/([^/]+)$/.exec(pathname);
        if (findingPatchMatch && method === 'PATCH') {
          const pkg = loadFreshPackage(packageDir);
          let id: string;
          try {
            id = decodeURIComponent(findingPatchMatch[1]);
          } catch {
            sendError(res, 400, getStrings(pkg.config.locale).ui.invalidQuery('id'));
            return;
          }
          let payload: unknown;
          try {
            payload = await readJsonBody(req, pkg.config.locale);
          } catch (err) {
            if (err instanceof BodyError) {
              sendError(res, err.status, err.message);
              return;
            }
            throw err;
          }
          const ifMatch = req.headers['if-match'];
          const result = await patchFindingResponse({
            pkg,
            repoDir,
            id,
            payload,
            ifMatchHeader: Array.isArray(ifMatch) ? ifMatch[0] : ifMatch,
          });
          if (result.status === 200) {
            const view = result.body as { id: string; status: string };
            if (view.status !== 'open') {
              try {
                dismissDecisions(packageDir, view.id, pkg.config.locale);
              } catch {
                // An invalid review.yaml is reported by check; the finding was saved.
              }
            }
            eventsHub.emitChanged(['findings', 'review', 'state', 'inbox']);
          }
          sendJson(
            res,
            result.status,
            result.body,
            result.etag ? { ETag: `"${result.etag}"` } : undefined,
          );
          return;
        }

        if (pathname === '/api/results' && method === 'GET') {
          const pkg = loadFreshPackage(packageDir);
          const result = getResultsResponse(pkg, repoDir);
          sendJson(res, result.status, result.body);
          return;
        }

        if (pathname === '/api/asset' && method === 'GET') {
          const asset = resolvePackageAsset(packageDir, searchParams.get('path'));
          if (!asset) {
            sendError(res, 404, uiStrings.notFound);
            return;
          }
          const download = asset.downloadOnly || searchParams.get('download') === '1';
          setSecurityHeaders(res, true);
          if (asset.isSvg) {
            res.setHeader('Content-Security-Policy', SVG_CSP_VALUE);
          }
          res.writeHead(200, {
            'Content-Type': asset.contentType,
            'Content-Disposition': download ? attachmentDisposition(asset.realPath) : 'inline',
            'Content-Length': asset.size,
          });
          fs.createReadStream(asset.realPath).pipe(res);
          return;
        }

        if (pathname === '/api/evidence' && method === 'GET') {
          const pkg = loadFreshPackage(packageDir);
          const evidence = await buildEvidenceResponse(pkg);
          sendJson(res, 200, evidence);
          return;
        }

        const dataMatch = /^\/api\/data\/([^/]+)$/.exec(pathname);
        if (dataMatch && method === 'GET') {
          const pkg = loadFreshPackage(packageDir);
          let kind: string;
          try {
            kind = decodeURIComponent(dataMatch[1]);
          } catch {
            sendError(res, 400, getStrings(pkg.config.locale).ui.invalidQuery('kind'));
            return;
          }
          const result = getDataResponse(pkg, kind, searchParams);
          sendJson(
            res,
            result.status,
            result.body,
            result.etag ? { ETag: `"${result.etag}"` } : undefined,
          );
          return;
        }

        const notesPatchMatch = /^\/api\/notes\/([^/]+)$/.exec(pathname);
        if (notesPatchMatch && method === 'PATCH') {
          const pkg = loadFreshPackage(packageDir);
          let kind: string;
          try {
            kind = decodeURIComponent(notesPatchMatch[1]);
          } catch {
            sendError(res, 400, getStrings(pkg.config.locale).ui.invalidQuery('kind'));
            return;
          }
          let payload: unknown;
          try {
            payload = await readJsonBody(req, pkg.config.locale);
          } catch (err) {
            if (err instanceof BodyError) {
              sendError(res, err.status, err.message);
              return;
            }
            throw err;
          }
          const ifMatch = req.headers['if-match'];
          const result = patchNotesResponse({
            pkg,
            kindRaw: kind,
            payload,
            ifMatchHeader: Array.isArray(ifMatch) ? ifMatch[0] : ifMatch,
          });
          if (result.status === 200) {
            eventsHub.emitChanged(['data', 'state', 'inbox']);
          }
          sendJson(
            res,
            result.status,
            result.body,
            result.etag ? { ETag: `"${result.etag}"` } : undefined,
          );
          return;
        }

        const docMatch = /^\/api\/documents\/([^/]+)$/.exec(pathname);
        if (docMatch && method === 'GET') {
          const pkg = loadFreshPackage(packageDir);
          let docType: string;
          try {
            docType = decodeURIComponent(docMatch[1]);
          } catch {
            sendError(res, 400, getStrings(pkg.config.locale).ui.invalidQuery('type'));
            return;
          }
          const result = await getDocumentResponse(pkg, docType, async () =>
            // The cached check already knows it; when it is stale, the `state` event makes the page ask again.
            (await bundleCache.get()).state.folios.find((f) => f.type === docType),
          );
          sendJson(res, result.status, result.body);
          return;
        }

        if (pathname === '/api/actions' && method === 'POST') {
          const pkg = loadFreshPackage(packageDir);
          let payload: unknown;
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
        if (actionStreamMatch && method === 'GET') {
          let runId: string;
          try {
            runId = decodeURIComponent(actionStreamMatch[1]);
          } catch {
            sendError(res, 400, uiStrings.invalidQuery('runId'));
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
    eventsHub.close();
    actionRunner.stopAll();
    server.close();
    throw new Error('Failed to determine bound port for UI server');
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
    }, idle.everyMs ?? 60_000);
  }

  const close = async (): Promise<void> => {
    clearInterval(idleTimer);
    actionRunner.stopAll();
    const settled = bundleCache.close();
    eventsHub.close();
    if (typeof server.closeAllConnections === 'function') {
      server.closeAllConnections();
    }
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
    await settled;
  };

  return { url, port: boundPort, token, server, close };
}

import { createHash } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import type { ActionEvent, ActionStart, ApiError, NewReviewRequest, ReviewItem } from '../src/ui/contract';
import { freshState, inbox, snippet } from './fixtures/index';

type Next = () => void;

function json(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (c) => (data += c));
    req.on('end', () => resolve(data));
  });
}

function sse(res: ServerResponse): (msg: unknown) => void {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
  res.write(': listo\n\n');
  return (msg) => res.write(`data: ${JSON.stringify(msg)}\n\n`);
}

let reviews = 0;
const runs = new Map<string, string>();

async function handle(req: IncomingMessage, res: ServerResponse, next: Next): Promise<void> {
  const url = new URL(req.url ?? '/', 'http://localhost');
  if (!url.pathname.startsWith('/api/')) return next();
  const p = url.pathname;
  const method = req.method ?? 'GET';

  if (method === 'GET' && p === '/api/state') return json(res, 200, freshState());
  if (method === 'GET' && p === '/api/inbox') return json(res, 200, inbox);
  if (method === 'GET' && p === '/api/file') {
    const path = url.searchParams.get('path') ?? '';
    const line = Number(url.searchParams.get('line') ?? '1');
    const context = Number(url.searchParams.get('context') ?? '3');
    const s = snippet(path, line, context, (t) => createHash('sha256').update(t).digest('hex'));
    return s ? json(res, 200, s) : json(res, 404, { error: `No se encontró ${path}` } satisfies ApiError);
  }
  if (method === 'POST' && p === '/api/review') {
    const body = JSON.parse((await readBody(req)) || '{}') as NewReviewRequest;
    const item: ReviewItem = {
      id: `R-${String(++reviews + 100).padStart(4, '0')}`,
      kind: body.kind,
      status: 'open',
      target: body.target,
      prompt: body.prompt,
      reply: body.reply ?? null,
      createdAt: new Date().toISOString(),
      resolvedAt: null,
      resolution: null,
    };
    return json(res, 201, item);
  }
  if (method === 'POST' && p === '/api/actions') {
    const body = JSON.parse((await readBody(req)) || '{}') as { name: string; args: string[] };
    const runId = `run-${runs.size + 1}`;
    runs.set(runId, [body.name, ...(body.args ?? [])].join(' '));
    return json(res, 202, { runId } satisfies ActionStart);
  }
  const stream = /^\/api\/actions\/([^/]+)\/stream$/.exec(p);
  if (method === 'GET' && stream) {
    const send = sse(res);
    const lines = [`$ handover ${runs.get(stream[1]) ?? ''}`, 'Leyendo el paquete…', 'Documento generado.'];
    let i = 0;
    const timer = setInterval(() => {
      if (i < lines.length) send({ type: 'output', stream: 'stdout', text: lines[i++] + '\n' } satisfies ActionEvent);
      else {
        send({ type: 'exit', code: 0 } satisfies ActionEvent);
        clearInterval(timer);
        res.end();
      }
    }, 120);
    req.on('close', () => clearInterval(timer));
    return;
  }
  if (method === 'GET' && p === '/api/events') {
    sse(res);
    const beat = setInterval(() => res.write(': latido\n\n'), 15_000);
    req.on('close', () => clearInterval(beat));
    return;
  }
  json(res, 404, { error: `No existe ${method} ${p}` } satisfies ApiError);
}

/** Responde /api con datos de ui/fixtures cuando no hay servidor de handover (desarrollo y pruebas de la interfaz). */
export function fixturesPlugin(): Plugin {
  const middleware = (req: IncomingMessage, res: ServerResponse, next: Next): void => {
    handle(req, res, next).catch((e: unknown) => json(res, 500, { error: String(e) } satisfies ApiError));
  };
  return {
    name: 'handover-ui-fixtures',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      // Misma política que el servidor real, para detectar recursos que la CSP bloquearía.
      server.middlewares.use((_req, res, next) => {
        res.setHeader('Content-Security-Policy', "default-src 'self'");
        next();
      });
      server.middlewares.use(middleware);
    },
  };
}

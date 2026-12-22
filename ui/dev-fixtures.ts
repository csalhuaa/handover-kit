import { createHash } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import type { AcceptanceCase, AcceptanceObservation, AcceptanceResponse, ActionEvent, ActionStart, ApiError, DocumentListResponse, FindingUpdate, FindingView, FindingsResponse, LicenseUpdate, NewReviewRequest, NotesKind, NotesUpdate, ReviewItem } from '../src/ui/contract';
import { casosIniciales, finalCheckInicial, observacionesIniciales, trazabilidadInicial } from './fixtures/aceptacion';
import { notasIniciales, pagina } from './fixtures/datos';
import { planInicial, respuestaPlan } from './fixtures/decisiones';
import { herramientas } from './fixtures/herramientas';
import { recontar } from './src/aceptacion';
import { comentariosIniciales } from './fixtures/comentarios';
import { arranque, pdfDeEjemplo } from './fixtures/arranque';
import { documento, imagenDeEjemplo } from './fixtures/documentos';
import { evidence } from './fixtures/evidencia';
import { findings, results } from './fixtures/hallazgos';
import { freshState, inbox, snippet } from './fixtures/index';

type Next = () => void;

function json(res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}): void {
  res.statusCode = status;
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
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
const revisiones: ReviewItem[] = comentariosIniciales();
let hallazgos: FindingView[] = structuredClone(findings.findings);
let etagHallazgos = findings.etag ?? 'e0';
let version = 0;
let creado = false;
let casos: AcceptanceCase[] = casosIniciales();
let observaciones: AcceptanceObservation[] = observacionesIniciales();
let etagActa: string | null = null;

function actaRespuesta(): AcceptanceResponse {
  const totals = recontar(casos);
  const criticos = casos.filter((c) => c.critical);
  const abiertaCritica = observaciones.some((o) => o.severity === 'critical' && o.status === 'open');
  return {
    available: true,
    cases: casos,
    observations: observaciones,
    totals,
    criterionMet: criticos.every((c) => c.result === 'pass' || c.result === 'na') && !abiertaCritica,
    etag: etagActa,
    finalCheck: casos.some((c) => c.critical && c.result === 'fail') ? finalCheckInicial : finalCheckInicial.filter((f) => f.rule !== 'acceptance-critical-failed'),
  };
}
let notas = notasIniciales();
let plan = planInicial();
let etagPlan = 'p0';
const fueraDeEntrega = new Set<string>();
const tipos: NotesKind[] = ['dependencies', 'schema', 'api'];

const sinComillas = (v: string | string[] | undefined): string => String(Array.isArray(v) ? v[0] : v ?? '').replace(/^"|"$/g, '');
const runs = new Map<string, string>();
/** Pendientes de la bandeja ya respondidos: id del pendiente y la nota que lo responde. */
const respondidos = new Map<string, string>();

/** Vuelve los datos de ejemplo a su estado inicial, para que cada prueba de la interfaz parta de cero. */
function reiniciar(): void {
  plan = planInicial();
  etagPlan = 'p0';
  reviews = 0;
  revisiones.splice(0, revisiones.length, ...comentariosIniciales());
  hallazgos = structuredClone(findings.findings);
  etagHallazgos = findings.etag ?? 'e0';
  version = 0;
  creado = false;
  casos = casosIniciales();
  observaciones = observacionesIniciales();
  etagActa = null;
  notas = notasIniciales();
  runs.clear();
  respondidos.clear();
  fueraDeEntrega.clear();
}

async function handle(req: IncomingMessage, res: ServerResponse, next: Next): Promise<void> {
  const url = new URL(req.url ?? '/', 'http://localhost');
  if (!url.pathname.startsWith('/api/')) return next();
  const p = url.pathname;
  const method = req.method ?? 'GET';

  if (method === 'POST' && p === '/api/_reiniciar') {
    reiniciar();
    return json(res, 200, {});
  }
  if (p === '/api/setup') {
    // `?vacio` en la dirección de la página muestra la primera vista, sin paquete.
    const vacio = (req.headers.referer ?? '').includes('vacio') && !creado;
    if (method === 'POST') {
      if (!vacio) return json(res, 409, { error: 'El paquete ya existe.' } satisfies ApiError);
      creado = true;
      return json(res, 201, arranque(true));
    }
    return json(res, 200, arranque(!vacio));
  }
  if (method === 'GET' && p === '/api/state') return json(res, 200, freshState());
  if (p === '/api/plan') {
    if (method === 'GET') return json(res, 200, respuestaPlan(plan, etagPlan), { ETag: `"${etagPlan}"` });
    const { part, value } = JSON.parse((await readBody(req)) || '{}') as { part: keyof typeof plan; value: unknown };
    const antes = plan.destination;
    plan = { ...plan, [part]: value ?? undefined };
    etagPlan = `p${Number(etagPlan.slice(1)) + 1}`;
    const cambio = part === 'destination' && value !== 'unknown' && JSON.stringify(antes) !== JSON.stringify(value);
    return json(res, 200, { ...respuestaPlan(plan, etagPlan), revise: cambio ? ['Manual de despliegue y operación'] : [] }, { ETag: `"${etagPlan}"` });
  }
  if (method === 'GET' && p === '/api/inbox') return json(res, 200, { items: inbox.items.map((i) => (respondidos.has(i.id) ? { ...i, reviewId: respondidos.get(i.id) } : i)) });
  if (method === 'GET' && p === '/api/file') {
    const path = url.searchParams.get('path') ?? '';
    const line = Number(url.searchParams.get('line') ?? '1');
    const context = Number(url.searchParams.get('context') ?? '3');
    const s = snippet(path, line, context, (t) => createHash('sha256').update(t).digest('hex'));
    return s ? json(res, 200, s) : json(res, 404, { error: `No se encontró ${path}` } satisfies ApiError);
  }
  if (method === 'GET' && p === '/api/acceptance') return json(res, 200, actaRespuesta(), etagActa ? { ETag: `"${etagActa}"` } : {});
  if (method === 'GET' && p === '/api/acceptance/traceability') return json(res, 200, trazabilidadInicial(casos, observaciones));
  const acta = /^\/api\/acceptance\/(cases|observations)(?:\/([^/]+))?$/.exec(p);
  if (acta && (method === 'PATCH' || method === 'POST')) {
    const cuerpo = JSON.parse((await readBody(req)) || '{}') as Record<string, unknown>;
    if (etagActa && sinComillas(req.headers['if-match']) !== etagActa) {
      return json(res, 409, { error: 'acceptance.yaml cambió desde que lo leíste.', current: actaRespuesta(), etag: etagActa } satisfies ApiError, { ETag: `"${etagActa}"` });
    }
    await new Promise((r) => setTimeout(r, 150));
    if (acta[1] === 'cases') {
      const c = casos.find((x) => x.id === acta[2]);
      if (!c) return json(res, 404, { error: 'No existe el caso.' } satisfies ApiError);
      if (cuerpo.result === 'pending' && c.critical === false && c.id === 'PA-404') return json(res, 400, { error: 'no' } satisfies ApiError);
      Object.assign(c, cuerpo);
    } else if (method === 'POST') {
      const id = `OBS-${String(observaciones.length + 1).padStart(3, '0')}`;
      const o = { id, caseId: String(cuerpo.caseId), description: String(cuerpo.description), severity: cuerpo.severity as AcceptanceObservation['severity'], action: (cuerpo.action as string | undefined) ?? null, status: 'open' as const, finding: null };
      observaciones = [...observaciones, o];
      const c = casos.find((x) => x.id === o.caseId);
      if (c) c.observations = [...c.observations, id];
    } else {
      const o = observaciones.find((x) => x.id === acta[2]);
      if (!o) return json(res, 404, { error: 'No existe la observación.' } satisfies ApiError);
      if (cuerpo.status) o.status = cuerpo.status as 'open' | 'resolved';
      if (cuerpo.promote) o.finding = 'H-007';
    }
    etagActa = `acta${++version}`;
    return json(res, method === 'POST' ? 201 : 200, actaRespuesta(), { ETag: `"${etagActa}"` });
  }
  if (method === 'GET' && p === '/api/findings') {
    return json(res, 200, { findings: hallazgos, etag: etagHallazgos } satisfies FindingsResponse, { ETag: `"${etagHallazgos}"` });
  }
  const hallazgo = /^\/api\/findings\/([^/]+)$/.exec(p);
  if (method === 'PATCH' && hallazgo) {
    const id = decodeURIComponent(hallazgo[1]);
    const idx = hallazgos.findIndex((f) => f.id === id);
    if (idx < 0) return json(res, 404, { error: `No existe el hallazgo ${id}.` } satisfies ApiError);
    const cambios = JSON.parse((await readBody(req)) || '{}') as FindingUpdate;
    if (sinComillas(req.headers['if-match']) !== etagHallazgos) {
      return json(res, 409, { error: 'findings.yaml cambió desde que lo abriste.', current: hallazgos, etag: etagHallazgos } satisfies ApiError, { ETag: `"${etagHallazgos}"` });
    }
    if (cambios.fixCommit && !/^[0-9a-f]{7,40}$/i.test(cambios.fixCommit)) {
      return json(res, 400, { error: `fix.commit "${cambios.fixCommit}" no es un hash de commit válido. Usa entre 7 y 40 caracteres hexadecimales.` } satisfies ApiError);
    }
    const actual = hallazgos[idx];
    const nuevo: FindingView = {
      ...actual,
      ...(cambios.status !== undefined ? { status: cambios.status } : {}),
      ...(cambios.note !== undefined ? { note: cambios.note } : {}),
      ...(cambios.fixCommit !== undefined ? { fixCommit: cambios.fixCommit, fixIncluded: cambios.fixCommit ? true : null } : {}),
    };
    hallazgos = hallazgos.map((f, i) => (i === idx ? nuevo : f));
    etagHallazgos = `e${++version}`;
    return json(res, 200, nuevo, { ETag: `"${etagHallazgos}"` });
  }
  if (method === 'GET' && p === '/api/activity') return json(res, 200, { at: null, changes: [], windowMs: 600_000 });
  if (method === 'GET' && p === '/api/results') return json(res, 200, results);
  if (method === 'GET' && p === '/api/tools') return json(res, 200, herramientas());
  if (method === 'GET' && p === '/api/evidence') return json(res, 200, evidence);
  if (method === 'GET' && p === '/api/asset') {
    const ruta = url.searchParams.get('path') ?? '';
    if (ruta.endsWith('.pdf')) {
      res.writeHead(200, { 'Content-Type': 'application/pdf' });
      return void res.end(pdfDeEjemplo());
    }
    const img = imagenDeEjemplo(ruta);
    res.writeHead(200, { 'Content-Type': img.tipo });
    return void res.end(img.cuerpo);
  }
  const dato = /^\/api\/data\/([^/]+)$/.exec(p);
  if (method === 'GET' && dato) {
    const kind = dato[1] as NotesKind;
    if (!tipos.includes(kind)) return json(res, 404, { error: 'No encontrado.' } satisfies ApiError);
    const q = url.searchParams.get('q') ?? '';
    const atencion = ['1', 'true'].includes(url.searchParams.get('attention') ?? '');
    return json(res, 200, pagina(kind, q, atencion, Number(url.searchParams.get('page') ?? '1'), notas));
  }
  const nota = /^\/api\/notes\/([^/]+)$/.exec(p);
  if (method === 'PATCH' && nota) {
    const kind = nota[1] as NotesKind;
    if (!tipos.includes(kind)) return json(res, 404, { error: 'No encontrado.' } satisfies ApiError);
    const cuerpo = JSON.parse((await readBody(req)) || '{}') as NotesUpdate | LicenseUpdate;
    if (sinComillas(req.headers['if-match']) !== notas.etag) {
      return json(res, 409, { error: `notes/${kind}.yaml cambió desde que lo abriste.`, etag: notas.etag } satisfies ApiError);
    }
    if ('license' in cuerpo) {
      notas.licencias[cuerpo.key] = cuerpo.license;
      notas.etag = `n${++version}`;
      return json(res, 200, cuerpo, { ETag: `"${notas.etag}"` });
    }
    const cambio = cuerpo;
    notas.textos[kind][cambio.key] = cambio.value?.trim() ? cambio.value : null;
    notas.etag = `n${++version}`;
    return json(res, 200, { key: cambio.key, field: cambio.field, value: cambio.value }, { ETag: `"${notas.etag}"` });
  }
  const listaDocumentos = (): DocumentListResponse => ({
    etag: `d${fueraDeEntrega.size}`,
    documents: freshState().folios.map((f) => ({ type: f.type, title: f.title, code: f.code, included: !fueraDeEntrega.has(f.type), citedBy: f.type === 'manual-usuario' ? ['Manual técnico'] : [] })),
  });
  if (method === 'GET' && p === '/api/documents') return json(res, 200, listaDocumentos());
  const doc = /^\/api\/documents\/([^/]+)$/.exec(p);
  if (method === 'PATCH' && doc) {
    const { included } = JSON.parse((await readBody(req)) || '{}') as { included: boolean };
    const tipo = decodeURIComponent(doc[1]);
    if (included) fueraDeEntrega.delete(tipo);
    else fueraDeEntrega.add(tipo);
    return json(res, 200, listaDocumentos(), { ETag: `"${listaDocumentos().etag}"` });
  }
  if (method === 'GET' && doc) {
    const d = documento(decodeURIComponent(doc[1]), freshState());
    return d ? json(res, 200, d) : json(res, 404, { error: `No existe el documento ${doc[1]}.` } satisfies ApiError);
  }
  if (method === 'GET' && p === '/api/review') {
    const documentoPedido = url.searchParams.get('document');
    const items = documentoPedido ? revisiones.filter((r) => r.target.document === documentoPedido) : revisiones;
    return json(res, 200, { items, etag: `r${revisiones.length}` });
  }
  const revision = /^\/api\/review\/([^/]+)$/.exec(p);
  if (method === 'PATCH' && revision) {
    const r = revisiones.find((x) => x.id === revision[1]);
    if (!r) return json(res, 404, { error: 'No existe la nota.' } satisfies ApiError);
    r.status = (JSON.parse((await readBody(req)) || '{}') as { status: ReviewItem['status'] }).status;
    return json(res, 200, r);
  }
  if (method === 'POST' && p === '/api/review') {
    const body = JSON.parse((await readBody(req)) || '{}') as NewReviewRequest;
    const item: ReviewItem = {
      id: `R-${String(++reviews + 200).padStart(4, '0')}`,
      kind: body.kind,
      status: 'open',
      target: body.target,
      prompt: body.prompt,
      reply: body.reply ?? null,
      createdAt: new Date().toISOString(),
      resolvedAt: null,
      resolution: null,
      ...(body.decision ? { decision: body.decision } : {}),
      ...(body.due ? { due: body.due } : {}),
    };
    if (body.target.finding) for (const r of revisiones) if (r.target.finding === body.target.finding) r.status = 'dismissed';
    revisiones.push(item);
    if (body.inboxId) respondidos.set(body.inboxId, item.id);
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
        res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'");
        next();
      });
      server.middlewares.use(middleware);
    },
  };
}

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { checkPackage } from '../src/check.js';
import { runCli } from '../src/commands.js';
import { loadDocumentSource, prepareDocument } from '../src/document.js';
import { loadFindings } from '../src/findings.js';
import { loadPackage } from '../src/manifest.js';
import { partStatus } from '../src/plan.js';
import { planQuestion } from '../src/plan-questions.js';
import { loadReviewFile } from '../src/review.js';
import { looksLikeTemplate } from '../src/scaffold.js';
import type { ApiError, InboxResponse, PlanResponse } from '../src/ui/contract.js';
import { startUiServer, type UiServerHandle } from '../src/ui/server.js';
import { setYaml } from '../src/yaml-edit.js';

const dirs: string[] = [];
const servers: UiServerHandle[] = [];

afterEach(async () => {
  for (const s of servers.splice(0)) await s.close();
  for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

const MANIFEST = `# cabecera
locale: es
delivery:
  codePrefix: DEMO
  product: { name: "Sistema Demo", version: "1.0" }   # nombre oficial
  client:
    organization: "<Nombre de la organización>"
    representative: { name: "Rosa Díaz", role: "Gerente" }
  provider:
    name: "Equipo Demo"
    members: []
  contacts: []
  environments: []
  dates:
    delivery: "2026-12-22"

documents:
  - { type: acta-entrega, version: "1.0", status: draft }
  - { type: manual-despliegue, version: "1.0", status: draft }
  - { type: manual-usuario, version: "1.0", status: draft }
`;

const FINDINGS = `- id: H-001
  title: No arranca en un servidor
  severity: blocker
  where: web
  found: { date: "2026-12-22" }
  status: open
  workaround: Usar el equipo donde se instala
  affects: [manual-despliegue, manual-usuario]
- id: H-002
  title: El audio no se reproduce
  severity: high
  where: Pantalla
  found: { date: "2026-12-22" }
  status: open
- id: H-003
  title: La exportación falla
  severity: high
  where: Reportes
  found: { date: "2026-12-22" }
  status: open
- id: H-004
  title: Texto cortado
  severity: low
  where: Inicio
  found: { date: "2026-12-22" }
  status: accepted
  note: No se imprime
`;

/** Tres documentos escritos a mano, con lo que cada uno cita. */
const DOCS: Record<string, string> = {
  'acta-entrega': '# Acta\n\n## 1. Partes\n\nPara {{client.organization}}, con RUC {{client.taxId}}.\n\n[[ALCANCE_ENTREGA]]\n\n[[SOPORTE]]\n\n## 2. Observaciones\n\n[[ACUERDOS_HALLAZGOS]]\n',
  'manual-despliegue': '# Despliegue\n\n## 1. Destino\n\nEntrega para {{client.organization}}.\n\n[[DESTINO]]\n\n[[ENTORNO_TEMPORAL]]\n\n[[CUENTAS]]\n\nVer H-001: {{findings.H-001.workaround}}.\n',
  'manual-usuario': '# Manual\n\n## 1. Soporte\n\n[[SOPORTE canales]]\n\nEscriba <Nombre del área>.\n',
};

function fixture(eol = '\n'): string {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'handover-plan-'));
  dirs.push(repo);
  execFileSync('git', ['init', '-q'], { cwd: repo });
  const pkg = path.join(repo, 'docs', 'handover');
  for (const [type, text] of Object.entries(DOCS)) {
    fs.mkdirSync(path.join(pkg, 'documents', type), { recursive: true });
    fs.writeFileSync(path.join(pkg, 'documents', type, 'manual.md'), text);
  }
  fs.writeFileSync(path.join(pkg, 'handover.yaml'), MANIFEST.replace(/\n/g, eol));
  fs.writeFileSync(path.join(pkg, 'findings.yaml'), FINDINGS);
  return pkg;
}

async function boot(pkg: string) {
  const server = await startUiServer({ packageDir: pkg, repoDir: path.resolve(pkg, '..', '..'), locale: 'es' });
  servers.push(server);
  return <T>(method: string, url: string, body?: unknown, etag?: string): Promise<{ status: number; etag: string; body: T }> =>
    new Promise((resolve, reject) => {
      const data = body === undefined ? undefined : JSON.stringify(body);
      const req = http.request(
        {
          host: '127.0.0.1',
          port: server.port,
          method,
          path: url,
          headers: {
            Cookie: `handover_ui=${server.token}`,
            Origin: `http://127.0.0.1:${server.port}`,
            ...(data ? { 'Content-Type': 'application/json', 'Content-Length': String(Buffer.byteLength(data)) } : {}),
            ...(etag ? { 'If-Match': etag } : {}),
          },
        },
        (res) => {
          const chunks: Buffer[] = [];
          res.on('data', (c) => chunks.push(c));
          res.on('end', () => {
            const json = JSON.parse(Buffer.concat(chunks).toString('utf8') || 'null') as T & { etag?: string };
            resolve({ status: res.statusCode ?? 0, etag: json?.etag ?? '', body: json });
          });
        },
      );
      req.on('error', reject);
      req.end(data);
    });
}

async function check(pkg: string, final = false) {
  return (await checkPackage({ pkg: loadPackage(pkg), repoDir: path.resolve(pkg, '..', '..'), final })).issues;
}

function render(pkgDir: string, type: string): string {
  const pkg = loadPackage(pkgDir);
  const doc = pkg.documents.find((d) => d.type === type)!;
  const out = prepareDocument(pkg, doc, loadDocumentSource(doc.dir, doc.relDir)!, { findings: loadFindings(path.join(pkg.dir, 'findings.yaml'), 'es'), results: [] });
  return JSON.stringify(out.parsed.blocks);
}

describe('decisiones de la entrega: escritura', () => {
  it('guarda por partes conservando comentarios y CRLF, rechaza credenciales y versiones viejas', async () => {
    const pkg = fixture('\r\n');
    const file = path.join(pkg, 'handover.yaml');
    const call = await boot(pkg);
    let r = await call<PlanResponse>('GET', '/api/plan');
    expect(r.body.parts.destination.state).toBe('pending');
    expect(r.body.parts.destination.documents.map((d) => d.type)).toEqual(['acta-entrega', 'manual-despliegue']);

    const stale = r.etag;
    r = await call<PlanResponse>('PATCH', '/api/plan', { part: 'handover', value: 'both' }, stale);
    expect(r.status).toBe(200);
    expect((await call('PATCH', '/api/plan', { part: 'handover', value: 'source' }, stale)).status).toBe(409);

    for (const value of [
      { duration: '3 meses', covered: 'clave: Sup3rSecreta!2026' },
      { duration: '3 meses', contact: { name: 'Mesa', phone: 'password=abc12345' } },
    ]) {
      expect((await call<ApiError>('PATCH', '/api/plan', { part: 'support', value }, r.etag)).status).toBe(400);
    }
    r = await call<PlanResponse>('PATCH', '/api/plan', { part: 'support', value: { duration: '3 meses', contact: { name: 'Mesa de ayuda', email: 'soporte@example.org' } } }, r.etag);
    expect(r.body.parts.support.state).toBe('partial');
    expect(r.body.supportContact?.name).toBe('Mesa de ayuda');
    r = await call<PlanResponse>('PATCH', '/api/plan', { part: 'accounts', value: 'unknown' }, r.etag);
    expect(r.body.parts.accounts.state).toBe('unknown');

    const text = fs.readFileSync(file, 'utf8');
    expect(text).toContain('# cabecera\r\n');
    expect(text).toContain('# nombre oficial\r\n');
    expect(text.replace(/\r\n/g, '')).not.toContain('\n');
    expect(text).not.toContain('Sup3rSecreta');
    expect(loadPackage(pkg).manifest!.delivery.plan?.handover).toBe('both');
  });

  it('al cambiar el destino anota qué documentos escritos revisar, sin duplicar el aviso', async () => {
    const pkg = fixture();
    const call = await boot(pkg);
    let r = await call<PlanResponse>('GET', '/api/plan');
    r = await call<PlanResponse>('PATCH', '/api/plan', { part: 'destination', value: { type: 'local' } }, r.etag);
    r = await call<PlanResponse>('PATCH', '/api/plan', { part: 'destination', value: { type: 'server' } }, r.etag);
    expect(r.body.revise).toEqual(expect.arrayContaining(['Acta de entrega y conformidad']));
    const open = loadReviewFile(pkg, 'es').items.filter((i) => i.status === 'open');
    expect(open.map((i) => i.target.document).sort()).toEqual(['acta-entrega', 'manual-despliegue']);
    expect(open[0].prompt).toContain('Cambió el destino de la entrega');
  });

  it('setYaml cambia solo lo pedido', () => {
    const src = 'a: 1 # uno\nb:\n  c: x\n# fin\n';
    const next = setYaml(src, ['b', 'd'], 'z');
    expect(next).toContain('a: 1 # uno\n');
    expect(next).toContain('  c: x\n  d: "z"\n');
    expect(setYaml(next, ['b', 'd'], undefined)).toBe(src);
    expect(partStatus('destination', { plan: { destination: 'unknown' }, contacts: [], environments: [] }).state).toBe('unknown');
  });
});

describe('decisiones de la entrega: documentos y avisos', () => {
  it('sin decidir, cada dato sale como pregunta y se avisa una vez; error al finalizar', async () => {
    const pkg = fixture();
    expect(render(pkg, 'manual-despliegue')).toContain('[por confirmar:');
    const draft = await check(pkg);
    const plan = draft.filter((i) => i.code === 'plan-undecided');
    expect(plan.map((i) => i.field).sort()).toEqual(['delivery.plan.accounts', 'delivery.plan.destination', 'delivery.plan.handover', 'delivery.plan.support', 'delivery.plan.temporary']);
    expect(plan.every((i) => i.level === 'warning')).toBe(true);
    expect(draft.filter((i) => i.code === 'delivery-undecided').map((i) => i.field)).toEqual(['delivery.client.taxId']);
    expect((await check(pkg, true)).filter((i) => i.code === 'plan-undecided').every((i) => i.level === 'error')).toBe(true);
    expect(render(pkg, 'acta-entrega')).not.toContain('No aplica');
  });

  it('decidido, el documento lo imprime sin trabajo del agente y declarar «No aplica» es explícito', async () => {
    const pkg = fixture();
    const file = path.join(pkg, 'handover.yaml');
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('  codePrefix: DEMO\n', `  codePrefix: DEMO
  notApplicable: [client.taxId]
  plan:
    destination: { type: server, system: Ubuntu 24.04, domain: app.example.org, https: automático, operator: TI }
    temporary: none
    handover: both
    accounts: [{ service: Dominio, owner: Cliente, payer: Cliente }]
    support: { duration: 3 meses, start: la firma, covered: defectos, excluded: cambios, hours: 9 a 18, response: 1 día }
`).replace('  contacts: []', '  contacts: [{ role: Soporte, name: Mesa de ayuda, email: soporte@example.org, support: true }]'));
    const deploy = render(pkg, 'manual-despliegue');
    expect(deploy).toContain('app.example.org');
    expect(deploy).toContain('Dominio');
    expect(deploy).toContain('Usar el equipo donde se instala');
    expect(render(pkg, 'acta-entrega')).toContain('Mesa de ayuda');
    expect(render(pkg, 'acta-entrega')).toContain('No aplica');
    const issues = await check(pkg);
    expect(issues.filter((i) => i.code === 'plan-undecided' || i.code === 'delivery-undecided')).toEqual([]);
  });

  it('avisa del documento afectado que no cita el hallazgo', async () => {
    const issues = (await check(fixture())).filter((i) => i.code === 'finding-not-cited');
    expect(issues.map((i) => i.area)).toEqual(['manual-usuario']);
  });

  it('el acta toma el manejo acordado de las decisiones y solo pregunta lo que falta', async () => {
    const pkg = fixture();
    let acta = render(pkg, 'acta-entrega');
    expect(acta).toContain('Se entrega así, como limitación conocida');
    expect(acta).toContain('¿Qué hallazgos abiertos se corregirán');
    expect(acta).not.toContain('No se imprime');
    const call = await boot(pkg);
    for (const finding of ['H-001', 'H-002', 'H-003']) {
      const res = await call('POST', '/api/review', { kind: 'edit-request', decision: 'agent', target: { document: null, file: 'findings.yaml', line: null, sha256: null, finding }, prompt: finding });
      expect(res.status).toBe(201);
    }
    acta = render(pkg, 'acta-entrega');
    expect(acta).toContain('Se corregirá');
    expect(acta).not.toContain('¿Qué hallazgos abiertos se corregirán');
  });
});

describe('pendientes de la persona y del agente', () => {
  it('un dato del manifiesto citado en varios documentos no es trabajo del agente y check lo agrupa', async () => {
    const pkg = fixture();
    const issues = await check(pkg);
    const hole = issues.filter((i) => i.code === 'manifest-placeholder');
    expect(hole).toHaveLength(1);
    // La portada de cada documento también imprime el dato.
    expect(hole[0].citedIn).toEqual(['acta-entrega', 'manual-despliegue', 'manual-usuario']);
    // Lo escrito en el propio documento sigue siendo del documento.
    expect(issues.filter((i) => i.code === 'template-placeholder').map((i) => i.area)).toEqual(['manual-usuario']);
    expect((await check(pkg, true)).find((i) => i.code === 'manifest-placeholder')!.level).toBe('error');

    fs.writeFileSync(path.join(pkg, 'handover.yaml'), fs.readFileSync(path.join(pkg, 'handover.yaml'), 'utf8').replace('"Equipo Demo"', '"<Equipo de entrega>"'));
    const out: string[] = [];
    const push = (m: string): void => void out.push(m);
    await runCli(['check', '--dir', pkg], { io: { log: push, warn: push, error: push } });
    expect(out.join('\n')).toContain('2 datos de la entrega sin completar, citados en 3 documentos');
  });

  it('los hallazgos graves sin decidir son un solo pendiente, con su número, hasta decidirlos', async () => {
    const pkg = fixture();
    const call = await boot(pkg);
    let inbox = (await call<InboxResponse>('GET', '/api/inbox')).body.items;
    const graves = inbox.filter((i) => i.rule === 'high-findings');
    expect(graves).toHaveLength(1);
    expect(graves[0]).toMatchObject({ owner: 'human', occurrences: 2, title: '2 hallazgos graves sin decidir' });
    for (const finding of ['H-002', 'H-003']) {
      await call('POST', '/api/review', { kind: 'edit-request', decision: 'person', target: { document: null, file: 'findings.yaml', line: null, sha256: null, finding }, prompt: finding });
    }
    // Un servidor nuevo calcula la bandeja al pedirla; el que guardó sirve la anterior mientras recalcula.
    inbox = (await (await boot(pkg))<InboxResponse>('GET', '/api/inbox')).body.items;
    expect(inbox.some((i) => i.rule === 'high-findings')).toBe(false);
  });

  it('el propósito de las dependencias solo cuenta si un documento lo imprime, y como un solo pendiente', async () => {
    const pkg = fixture();
    fs.mkdirSync(path.join(pkg, 'data'), { recursive: true });
    const dep = (name: string) => ({ name, version: '1.0.0', license: 'MIT', licenseSource: 'package.json', direct: true, dev: false, workspaces: [] });
    fs.writeFileSync(path.join(pkg, 'data', 'dependencies.json'), JSON.stringify({ extractor: 'dependencies', source: { lockfiles: ['pnpm-lock.yaml'] }, commit: 'abc1234', dirty: false, extractedAt: '2026-12-22T00:00:00.000Z', packages: [dep('uno'), dep('dos')] }));
    expect((await check(pkg)).filter((i) => i.code === 'deps-missing-purpose')).toEqual([]);
    fs.appendFileSync(path.join(pkg, 'documents', 'manual-despliegue', 'manual.md'), '\n[[DEPENDENCIAS directas]]\n');
    expect((await check(pkg)).filter((i) => i.code === 'deps-missing-purpose')).toHaveLength(2);
    const call = await boot(pkg);
    const items = (await call<InboxResponse>('GET', '/api/inbox')).body.items.filter((i) => i.rule === 'deps-missing-purpose');
    expect(items).toHaveLength(1);
    expect(items[0].occurrences).toBe(2);
  });
});

describe('cierre de 2.14.0', () => {
  const decide = (call: Awaited<ReturnType<typeof boot>>, finding: string, due?: string) =>
    call('POST', '/api/review', { kind: 'edit-request', decision: 'agent', ...(due ? { due } : {}), target: { document: null, file: 'findings.yaml', line: null, sha256: null, finding }, prompt: finding });

  it('un acta de texto fijo y bloques con los huecos llenos cuenta como escrita; la plantilla intacta no', () => {
    const dir = path.join(fixture(), 'documents', 'acta-entrega');
    fs.cpSync(path.resolve('templates', 'acta-entrega'), dir, { recursive: true });
    expect(looksLikeTemplate(dir, 'acta-entrega')).toBe(true);
    const file = path.join(dir, 'manual.md');
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').split(/(<!--[\s\S]*?-->)/).map((p, i) => (i % 2 ? p : p.replace(/<[^<>\r\n]+>/g, 'Dato completado'))).join(''));
    expect(looksLikeTemplate(dir, 'acta-entrega')).toBe(false);
  });

  it('la fecha prevista sale en el acta; vacía a propósito dice «Por acordar»; sin decirlo se pregunta una sola vez', async () => {
    const pkg = fixture();
    const call = await boot(pkg);
    expect((await decide(call, 'H-001', '2027-01-15')).status).toBe(201);
    await decide(call, 'H-002', 'open');
    await decide(call, 'H-003');
    expect((await decide(call, 'H-003', 'mañana')).status).toBe(400);
    const acta = render(pkg, 'acta-entrega');
    expect(acta).toContain('2027-01-15');
    expect(acta).toContain('Por acordar');
    expect(acta.split('[por confirmar: ¿En qué plazo se corregirán').length - 1).toBeGreaterThan(0);
    const pending = (await check(pkg)).filter((i) => i.code === 'agreement-pending');
    expect(pending).toHaveLength(1);
    expect(pending[0].message).toContain('sin fecha prevista: 1');
    await decide(call, 'H-003', 'open');
    expect((await check(pkg)).filter((i) => i.code === 'agreement-pending')).toEqual([]);
  });

  it('solo reconoce preguntas exactas, y decidida la parte pasan al agente', async () => {
    const soporte = '¿Cuál es el horario de soporte y el plazo de respuesta?';
    expect(planQuestion(`[por confirmar: ${soporte}]`, {})).toEqual({ part: 'support', full: true, answered: false });
    expect(planQuestion('¿Cuál es el horario de atención de la municipalidad?', {})).toBeNull();
    expect(planQuestion('¿En qué servidor se instalará la aplicación en producción? Sistema operativo, memoria y dirección web', { plan: { destination: { type: 'server' } } })).toMatchObject({ full: false, answered: false });

    const pkg = fixture();
    fs.appendFileSync(path.join(pkg, 'documents', 'manual-usuario', 'manual.md'), `\nHorario: [por confirmar: ${soporte}]\n\nCopias: [por confirmar: ¿Cada cuánto se harán las copias?]\n`);
    const call = await boot(pkg);
    const items = async (server = call) => (await server<InboxResponse>('GET', '/api/inbox')).body.items.filter((i) => i.rule === 'open-question');
    expect((await items()).map((i) => [i.owner, i.plan ?? null])).toEqual([['human', { part: 'support', done: false }], ['human', null]]);
    const plan = await call<PlanResponse>('GET', '/api/plan');
    const r = await call('PATCH', '/api/plan', { part: 'support', value: { hours: '9 a 18', response: '1 día' } }, plan.etag);
    expect(r.status).toBe(200);
    expect((await items(await boot(pkg))).map((i) => i.owner)).toEqual(['agent', 'human']);
  });

  it('deshacer «Todavía no lo sé» quita solo esa decisión', async () => {
    const pkg = fixture('\r\n');
    const file = path.join(pkg, 'handover.yaml');
    const before = fs.readFileSync(file, 'utf8');
    const call = await boot(pkg);
    let r = await call<PlanResponse>('GET', '/api/plan');
    r = await call<PlanResponse>('PATCH', '/api/plan', { part: 'handover', value: 'unknown' }, r.etag);
    r = await call<PlanResponse>('PATCH', '/api/plan', { part: 'handover', value: null }, r.etag);
    expect(r.body.parts.handover.state).toBe('pending');
    expect(fs.readFileSync(file, 'utf8')).toBe(before);
  });
});

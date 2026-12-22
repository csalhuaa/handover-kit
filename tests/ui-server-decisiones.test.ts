import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { checkPackage } from '../src/check.js';
import { runCli, runReview } from '../src/commands.js';
import { loadPackage } from '../src/manifest.js';
import { prepareDocument, loadDocumentSource } from '../src/document.js';
import { loadReviewFile } from '../src/review.js';
import { ACTIVITY_WINDOW_MS, createActivity } from '../src/ui/api/activity.js';
import type { ActivityResponse, ApiError, DeliveryResponse, DocumentListResponse, FindingsResponse, InboxResponse, ReviewItem } from '../src/ui/contract.js';
import { startUiServer, type UiServerHandle } from '../src/ui/server.js';

const dirs: string[] = [];
const servers: UiServerHandle[] = [];

afterEach(async () => {
  for (const s of servers.splice(0)) await s.close();
  for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

const MANIFEST = `# Comentario de cabecera
locale: es
delivery:
  codePrefix: DEMO
  product:
    name: "Sistema Demo"   # nombre oficial
    version: "1.0"
  client:
    organization: "<Nombre de la organización>"
    taxId: "<Identificador fiscal>"      # opcional; lo usa el acta
  provider:
    name: "<Equipo de entrega>"
    members: []
  contacts:
    - role: Soporte
      name: "<Nombre de contacto>"
  dates:
    delivery: "<AAAA-MM-DD>"

documents:                    # el orden es el del acta
  - { type: manual-usuario, version: "1.0", status: draft }
`;

const FINDINGS = `# Hallazgos
- id: H-001
  title: "El código confirmado no compila porque falta el módulo de almacenamiento que el servidor importa al arrancar la aplicación"
  severity: blocker
  where: api/src/storage
  found: { date: "2026-12-22" }
  status: open
  note: "Nota previa"
- id: H-002
  title: El audio no se reproduce
  severity: high
  where: Pantalla
  found: { date: "2026-12-22" }
  status: open
`;

function fixture(eol = '\n'): string {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'handover-dec-'));
  dirs.push(repo);
  execFileSync('git', ['init', '-q'], { cwd: repo });
  const pkg = path.join(repo, 'docs', 'handover');
  fs.mkdirSync(path.join(pkg, 'documents', 'manual-usuario'), { recursive: true });
  fs.writeFileSync(path.join(pkg, 'handover.yaml'), MANIFEST.replace(/\n/g, eol));
  fs.writeFileSync(path.join(pkg, 'findings.yaml'), FINDINGS);
  fs.writeFileSync(path.join(pkg, 'documents', 'manual-usuario', 'manual.md'), '# Manual\n\n## 1. Uso\n\nTexto.\n');
  return pkg;
}

async function boot(pkg: string) {
  const server = await startUiServer({ packageDir: pkg, repoDir: path.resolve(pkg, '..', '..'), locale: 'es' });
  servers.push(server);
  const call = <T>(method: string, url: string, body?: unknown, headers: Record<string, string> = {}): Promise<{ status: number; etag: string; body: T }> =>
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
            ...headers,
          },
        },
        (res) => {
          const chunks: Buffer[] = [];
          res.on('data', (c: Buffer) => chunks.push(c));
          res.on('end', () => resolve({ status: res.statusCode ?? 0, etag: String(res.headers.etag ?? ''), body: JSON.parse(Buffer.concat(chunks).toString('utf8')) as T }));
        },
      );
      req.on('error', reject);
      req.end(data);
    });
  return { server, call };
}

const read = (pkg: string, file: string): string => fs.readFileSync(path.join(pkg, file), 'utf8');
const decision = (finding: string, value: 'agent' | 'person', reply?: string) => ({
  kind: 'edit-request',
  decision: value,
  target: { document: null, file: 'findings.yaml', line: null, sha256: null, finding },
  prompt: 'título',
  ...(reply ? { reply } : {}),
});

describe('delivery data', () => {
  it('groups the unfilled fields the form covers into one item and gives the rest readable titles', async () => {
    const { call } = await boot(fixture());
    const { items } = (await call<InboxResponse>('GET', '/api/inbox')).body;
    const data = items.filter((i) => i.rule === 'delivery-data');
    expect(data).toHaveLength(1);
    expect(data[0]).toMatchObject({ owner: 'human', title: 'Datos de la entrega', detail: 'Faltan 4 datos', occurrences: 4 });
    const rest = items.filter((i) => i.rule === 'manifest-placeholder');
    expect(rest.map((i) => i.title)).toEqual(['Falta un dato de la entrega: Nombre de contacto']);
    expect(items.map((i) => i.title).join(' ')).not.toContain('delivery.');
  });

  it('writes only the given values and keeps comments, alignment and line endings', async () => {
    for (const eol of ['\n', '\r\n']) {
      const pkg = fixture(eol);
      const { call } = await boot(pkg);
      const first = await call<DeliveryResponse>('GET', '/api/delivery');
      const saved = await call<DeliveryResponse>('PATCH', '/api/delivery', { values: { 'client.organization': 'Cliente "Uno" S.A.', 'dates.delivery': '2026-12-30' } }, { 'If-Match': first.etag });
      expect(saved.status).toBe(200);
      expect(read(pkg, 'handover.yaml')).toBe(
        MANIFEST.replace('"<Nombre de la organización>"', '"Cliente \\"Uno\\" S.A."').replace('"<AAAA-MM-DD>"', '"2026-12-30"').replace(/\n/g, eol),
      );
      // Emptying a saved value puts the placeholder back; a field that never existed stays out.
      await call('PATCH', '/api/delivery', { values: { 'client.organization': '', 'approver.name': null } }, { 'If-Match': saved.etag });
      expect(read(pkg, 'handover.yaml')).toBe(MANIFEST.replace('"<AAAA-MM-DD>"', '"2026-12-30"').replace(/\n/g, eol));
    }
  });

  it('adds a missing block with its comments kept and the manifest still valid', async () => {
    const pkg = fixture();
    const { call } = await boot(pkg);
    const first = await call<DeliveryResponse>('GET', '/api/delivery');
    const saved = await call<DeliveryResponse>('PATCH', '/api/delivery', { values: { 'approver.role': 'Directora' } }, { 'If-Match': first.etag });
    expect(saved.status).toBe(200);
    expect(loadPackage(pkg).manifest?.delivery.approver).toEqual({ name: '<Nombre de quien aprueba>', role: 'Directora' });
    expect(read(pkg, 'handover.yaml')).toContain('# Comentario de cabecera');
    expect(read(pkg, 'handover.yaml')).toContain('# opcional; lo usa el acta');
  });

  it('rejects fields outside the list, bad dates and markers, and answers 409 on a stale etag', async () => {
    const pkg = fixture();
    const { call } = await boot(pkg);
    const { etag } = await call<DeliveryResponse>('GET', '/api/delivery');
    for (const values of [{ 'source.commit': 'abc1234' }, { 'contacts.0.name': 'x' }, { 'dates.delivery': '2026-02-30' }, { 'client.organization': '<otro>' }, { codePrefix: 'abc' }]) {
      expect((await call('PATCH', '/api/delivery', { values }, { 'If-Match': etag })).status, JSON.stringify(values)).toBe(400);
    }
    expect((await call('PATCH', '/api/delivery', { values: {}, path: 'brand' }, { 'If-Match': etag })).status).toBe(400);
    expect(read(pkg, 'handover.yaml')).toBe(MANIFEST);

    fs.appendFileSync(path.join(pkg, 'handover.yaml'), '# cambio del agente\n');
    const conflict = await call<ApiError>('PATCH', '/api/delivery', { values: { 'client.organization': 'Uno' } }, { 'If-Match': etag });
    expect(conflict.status).toBe(409);
    expect((conflict.body.current as DeliveryResponse).etag).toBe(conflict.body.etag);
    expect(read(pkg, 'handover.yaml')).not.toContain('"Uno"');
  });
});

describe('decisions about findings', () => {
  it('stores the decision for the finding, replaces the earlier one and shows it in review list', async () => {
    const pkg = fixture();
    const { call } = await boot(pkg);
    const { items } = (await call<InboxResponse>('GET', '/api/inbox')).body;
    const blocker = items.find((i) => i.finding === 'H-001')!;
    expect(blocker.title).toBe('H-001: El código confirmado no compila porque falta el módulo de almacenamiento que el servidor importa al arrancar la aplicación');

    expect((await call('POST', '/api/review', decision('H-001', 'person'))).status).toBe(201);
    const second = await call<ReviewItem>('POST', '/api/review', decision('H-001', 'agent', 'Con pruebas'));
    expect(second.body).toMatchObject({ decision: 'agent', reply: 'Con pruebas', target: { finding: 'H-001' } });
    expect(loadReviewFile(pkg, 'es').items.map((i) => [i.decision, i.status])).toEqual([['person', 'dismissed'], ['agent', 'open']]);

    const logs: string[] = [];
    await runReview(['list', '--open', '--dir', pkg], { io: { log: (t: string) => void logs.push(t), warn: () => {}, error: () => {} } });
    expect(logs.join('\n')).toContain('findings.yaml H-001');
    expect(logs.join('\n')).toContain('aprobó que el agente lo corrija');
  });

  it('needs an open finding, and a settled finding closes its decisions', async () => {
    const pkg = fixture();
    const { call } = await boot(pkg);
    expect((await call('POST', '/api/review', decision('H-009', 'agent'))).status).toBe(400);
    await call('POST', '/api/review', decision('H-001', 'agent'));
    const findings = await call<FindingsResponse>('GET', '/api/findings');
    const saved = await call('PATCH', '/api/findings/H-001', { status: 'accepted', note: 'Nota previa\nNo se usa' }, { 'If-Match': findings.etag });
    expect(saved.status).toBe(200);
    expect(read(pkg, 'findings.yaml')).toContain('# Hallazgos');
    expect(loadReviewFile(pkg, 'es').items[0].status).toBe('dismissed');
    expect((await call('POST', '/api/review', decision('H-001', 'agent'))).status).toBe(400);
  });

  it('counts only the decisions the agent has to apply as open notes', async () => {
    const reviewOpen = async (value: 'agent' | 'person'): Promise<boolean> => {
      const pkg = fixture();
      const { call } = await boot(pkg);
      await call('POST', '/api/review', decision('H-001', value));
      return (await call<InboxResponse>('GET', '/api/inbox')).body.items.some((i) => i.rule === 'review-open');
    };
    expect(await reviewOpen('agent')).toBe(true);
    expect(await reviewOpen('person')).toBe(false);
  });

  it('still reads a review.yaml written without finding or decision', () => {
    const pkg = fixture();
    fs.writeFileSync(path.join(pkg, 'review.yaml'), 'items:\n  - id: R-0001\n    kind: answer\n    status: open\n    target: { document: null, file: null, line: null, sha256: null }\n    prompt: x\n    reply: y\n    createdAt: "2026-12-22"\n    resolvedAt: null\n    resolution: null\n');
    expect(loadReviewFile(pkg, 'es').items).toHaveLength(1);
  });
});

describe('activity', () => {
  it('reports recent changes that the interface did not write, in words', () => {
    const pkg = fixture();
    let now = Date.now();
    const activity = createActivity(pkg, () => now);
    const loaded = loadPackage(pkg);
    const old = new Date(now - 2 * ACTIVITY_WINDOW_MS);
    for (const f of ['handover.yaml', 'findings.yaml', 'documents/manual-usuario/manual.md']) fs.utimesSync(path.join(pkg, f), old, old);
    expect(activity.read(loaded)).toMatchObject({ at: null, changes: [] });

    fs.appendFileSync(path.join(pkg, 'findings.yaml'), '# x\n');
    fs.appendFileSync(path.join(pkg, 'documents', 'manual-usuario', 'manual.md'), 'x\n');
    now = Date.now() + 1000;
    expect(activity.read(loaded).changes.sort()).toEqual(['Manual de usuario', 'hallazgos']);
    now += ACTIVITY_WINDOW_MS;
    expect(activity.read(loaded).at).toBeNull();
  });

  it('does not count what the interface saves', async () => {
    const pkg = fixture();
    const old = new Date(Date.now() - 2 * ACTIVITY_WINDOW_MS);
    for (const f of ['handover.yaml', 'findings.yaml', 'documents/manual-usuario/manual.md']) fs.utimesSync(path.join(pkg, f), old, old);
    const { call } = await boot(pkg);
    const { etag } = await call<DeliveryResponse>('GET', '/api/delivery');
    await call('PATCH', '/api/delivery', { values: { 'client.organization': 'Uno' } }, { 'If-Match': etag });
    await call('POST', '/api/review', decision('H-001', 'agent'));
    expect((await call<ActivityResponse>('GET', '/api/activity')).body).toMatchObject({ at: null, changes: [] });
    fs.appendFileSync(path.join(pkg, 'findings.yaml'), '# agente\n');
    expect((await call<ActivityResponse>('GET', '/api/activity')).body.changes).toEqual(['hallazgos']);
  });
});

describe('dejar un documento fuera de la entrega', () => {
  const CITAS = '# Manual técnico\n\n## 1. Uso\n\nVea {{docs.manual-usuario.code}} y {{ref:manual-usuario#uso}}.\n';

  function conTecnico(eol = '\n'): string {
    const pkg = fixture(eol);
    const manifest = path.join(pkg, 'handover.yaml');
    fs.appendFileSync(manifest, `  # técnico, para quien mantiene${eol}  - type: manual-tecnico${eol}    version: "2.0"   # revisada${eol}    status: review${eol}`);
    fs.mkdirSync(path.join(pkg, 'documents', 'manual-tecnico'), { recursive: true });
    fs.writeFileSync(path.join(pkg, 'documents', 'manual-tecnico', 'manual.md'), CITAS);
    return pkg;
  }
  const quiet = { io: { log: () => {}, error: () => {} } };

  it('exclude e include editan solo su entrada, conservan CRLF y no renumeran', async () => {
    const pkg = conTecnico('\r\n');
    const manifest = path.join(pkg, 'handover.yaml');
    const original = fs.readFileSync(manifest, 'utf8');
    const code = loadPackage(pkg).documents[1].code;

    for (const key of ['manual-usuario', 'manual-tecnico']) expect(await runCli(['exclude', key, '--dir', pkg], quiet)).toBe(0);
    const out = loadPackage(pkg);
    expect(out.documents).toEqual([]);
    expect(out.excluded.map((d) => [d.type, d.code, d.version])).toEqual([['manual-usuario', 'DEMO-MU-001', '1.0'], ['manual-tecnico', code, '2.0']]);
    const text = fs.readFileSync(manifest, 'utf8');
    expect(text).toContain('status: draft, included: false }');
    expect(text).toContain('status: review\r\n    included: false\r\n');
    expect(text).toContain('# Comentario de cabecera');
    expect(text.replace(/\r\n/g, '')).not.toContain('\n');

    expect(await runCli(['include', 'manual-usuario', '--dir', pkg], quiet)).toBe(0);
    // `new` on an excluded document brings it back with its text.
    expect(await runCli(['new', 'manual-tecnico', '--dir', pkg], quiet)).toBe(0);
    expect(fs.readFileSync(manifest, 'utf8')).toBe(original);
    expect(fs.readFileSync(path.join(pkg, 'documents', 'manual-tecnico', 'manual.md'), 'utf8')).toBe(CITAS);
    expect(await runCli(['exclude', 'no-existe', '--dir', pkg], quiet)).toBe(1);
  });

  it('check ignora el excluido y explica la cita a un documento fuera de la entrega', async () => {
    const pkg = conTecnico();
    await runCli(['exclude', 'manual-usuario', '--dir', pkg], quiet);
    const result = await checkPackage({ pkg: loadPackage(pkg) });
    expect(result.issues.filter((i) => i.area === 'manual-usuario')).toEqual([]);
    const messages = result.issues.map((i) => i.message).join('\n');
    expect(messages).toContain('cita el documento manual-usuario, que está fuera de la entrega');
    expect(messages).toContain('handover include manual-usuario');
    const errors: string[] = [];
    expect(await runCli(['build', 'manual-usuario', '--dir', pkg], { io: { log: () => {}, error: (m) => errors.push(m) } })).toBe(1);
    expect(errors.join()).toContain('fuera de la entrega');
  });

  it('la API los lista, exige el etag y cambia la inclusión', async () => {
    const pkg = conTecnico();
    const { call } = await boot(pkg);
    const list = await call<DocumentListResponse>('GET', '/api/documents');
    expect(list.body.documents.map((d) => [d.type, d.included, d.citedBy.length])).toEqual([['manual-usuario', true, 1], ['manual-tecnico', true, 0]]);

    const stale = await call<ApiError>('PATCH', '/api/documents/manual-usuario', { included: false }, { 'If-Match': '"viejo"' });
    expect(stale.status).toBe(409);
    expect((await call('PATCH', '/api/documents/manual-usuario', { included: 'no' }, { 'If-Match': list.etag })).status).toBe(400);
    expect((await call('PATCH', '/api/documents/otro', { included: false }, { 'If-Match': list.etag })).status).toBe(404);

    const done = await call<DocumentListResponse>('PATCH', '/api/documents/manual-usuario', { included: false }, { 'If-Match': list.etag });
    expect(done.status).toBe(200);
    expect(done.body.documents.map((d) => [d.type, d.included])).toEqual([['manual-tecnico', true], ['manual-usuario', false]]);
    const inbox = await call<InboxResponse>('GET', '/api/inbox');
    expect(inbox.body.items.filter((i) => i.document === 'manual-usuario')).toEqual([]);
  });
});

describe('datos opcionales que no aplican', () => {
  const DATOS = `# cabecera
locale: es
delivery:
  codePrefix: DEMO
  product: { name: "Sistema Demo", version: "1.0" }
  source: { repo: ../.., commit: "abc1234", branch: main }
  client:
    organization: "Cliente Demo"
    taxId: "<Identificador fiscal>"      # lo usa el acta
    address: "<Domicilio legal>"
    representative:
      name: "<Nombre del representante>"
      role: "<Cargo>"
  approver:
    name: "<Nombre de quien aprueba>"
    role: "<Cargo>"
  provider:
    name: "Equipo Demo"   # se queda
    members: []
  dates:
    delivery: "2026-12-22"
    signature: "<AAAA-MM-DD>"

documents:
  - { type: acta-entrega, version: "1.0", status: draft }
`;
  const OPCIONALES = ['client.taxId', 'client.address', 'client.representative.name', 'client.representative.role', 'approver.name', 'approver.role', 'dates.signature'];

  it('quita la clave sin tocar el resto, deja de contarla, se deshace y el acta queda sin restos', async () => {
    const pkg = fixture('\r\n');
    const manifest = path.join(pkg, 'handover.yaml');
    fs.writeFileSync(manifest, DATOS.replace(/\n/g, '\r\n'));
    expect(await runCli(['new', 'acta-entrega', '--dir', pkg], { io: { log: () => {}, error: () => {} } })).toBe(0);
    fs.rmSync(path.join(pkg, 'documents', 'acta-entrega'), { recursive: true });
    fs.cpSync(path.resolve('templates', 'acta-entrega'), path.join(pkg, 'documents', 'acta-entrega'), { recursive: true });
    const { call } = await boot(pkg);
    const before = await call<DeliveryResponse>('GET', '/api/delivery');

    const required = await call<ApiError>('PATCH', '/api/delivery', { notApplicable: ['provider.name'] }, { 'If-Match': before.etag });
    expect(required.status).toBe(400);
    const done = await call<DeliveryResponse>('PATCH', '/api/delivery', { notApplicable: OPCIONALES }, { 'If-Match': before.etag });
    expect(done.status).toBe(200);
    expect(done.body.fields.filter((f) => f.missing)).toEqual([]);
    const text = fs.readFileSync(manifest, 'utf8');
    // Las claves se quitan y queda anotado que se decidió que no aplican.
    expect(text).not.toMatch(/taxId:|representative:|approver:|signature:|<Cargo>/);
    expect(text).toContain('notApplicable:');
    expect(text).toContain('name: "Equipo Demo"   # se queda\r\n');
    expect(text.replace(/\r\n/g, '')).not.toContain('\n');

    const loaded = loadPackage(pkg);
    const doc = loaded.documents[0];
    const { resolvedMarkdown, varIssues } = prepareDocument(loaded, doc, loadDocumentSource(doc.dir, doc.relDir)!, { findings: [], results: [] });
    // Only the citation of the report, which this package does not have, stays unresolved.
    expect(varIssues.filter((i) => !i.message.includes('informe-verificacion'))).toEqual([]);
    expect(resolvedMarkdown).toContain('| Lugar y fecha de firma | <Ciudad, país> — ' + '…'.repeat(10) + ' |');
    expect(resolvedMarkdown).toContain('| Cliente | **Cliente Demo**. |');
    expect(resolvedMarkdown).toContain('| Aprobador designado | No aplica |');
    expect(resolvedMarkdown).not.toContain('Representante:');

    const undone = await call<DeliveryResponse>('PATCH', '/api/delivery', { values: { 'client.taxId': '20123456789' } }, { 'If-Match': done.etag });
    expect(undone.body.fields.find((f) => f.key === 'client.taxId')).toEqual({ key: 'client.taxId', value: '20123456789', missing: false });
  });
});

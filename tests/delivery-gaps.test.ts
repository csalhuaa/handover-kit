import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { checkPackage } from '../src/check.js';
import { runCli } from '../src/commands.js';
import { originOfWarning } from '../src/delivery-gaps.js';
import { getStrings } from '../src/i18n.js';
import { loadPackage } from '../src/manifest.js';
import type { DeliveryResponse, DocumentView, InboxResponse, StateResponse } from '../src/ui/contract.js';
import { startUiServer, type UiServerHandle } from '../src/ui/server.js';

const dirs: string[] = [];
const servers: UiServerHandle[] = [];

afterEach(async () => {
  for (const s of servers.splice(0)) await s.close();
  for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

const MANIFEST = `locale: es
pdf: { engine: none }
delivery:
  codePrefix: DEMO
  product: { name: "Sistema Demo", version: "1.0" }
  client:
    organization: "<Nombre de la organización>"
    representative: { name: "Ana Pérez", role: "<Cargo>" }
  approver: { name: "Luis Díaz", role: "<Cargo>" }
  provider: { name: "Equipo Uno", members: [] }
  dates:
    delivery: "<AAAA-MM-DD>"
    signature: "<AAAA-MM-DD>"

documents:
  - { type: manual-usuario, version: "1.0", status: draft }
  - { type: manual-tecnico, version: "1.0", status: draft }
`;

// The same placeholder as a datum (line 5), as a variable that picks one of two fields (line 7) and as literal text (line 9).
const USUARIO = `# Manual de usuario

## 1. Datos

Entregado a {{client.organization}}.

Firma el {{dates.signature}} {{client.representative.role}}.

Escriba aquí: <Nombre de la organización>.
`;

const TECNICO = `# Manual técnico

## 1. Alcance

Texto sin datos de la entrega.
`;

function fixture(): string {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'handover-gaps-'));
  dirs.push(repo);
  execFileSync('git', ['init', '-q'], { cwd: repo });
  const pkg = path.join(repo, 'docs', 'handover');
  for (const [type, text] of [['manual-usuario', USUARIO], ['manual-tecnico', TECNICO]]) {
    fs.mkdirSync(path.join(pkg, 'documents', type), { recursive: true });
    fs.writeFileSync(path.join(pkg, 'documents', type, 'manual.md'), text);
  }
  fs.writeFileSync(path.join(pkg, 'handover.yaml'), MANIFEST);
  return pkg;
}

async function boot(pkg: string) {
  const server = await startUiServer({ packageDir: pkg, repoDir: path.resolve(pkg, '..', '..'), locale: 'es' });
  servers.push(server);
  return <T>(method: string, url: string, body?: unknown, headers: Record<string, string> = {}): Promise<{ etag: string; body: T }> =>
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
          res.on('end', () => resolve({ etag: String(res.headers.etag ?? ''), body: JSON.parse(Buffer.concat(chunks).toString('utf8')) as T }));
        },
      );
      req.on('error', reject);
      req.end(data);
    });
}

describe('origen de un hueco', () => {
  const holes = [
    { field: 'delivery.client.organization', placeholder: '<Nombre de la organización>' },
    { field: 'delivery.dates.delivery', placeholder: '<AAAA-MM-DD>' },
    { field: 'delivery.dates.signature', placeholder: '<AAAA-MM-DD>' },
  ];
  const at = (pkg: string, line: number, placeholder: string) =>
    originOfWarning(loadPackage(pkg), { code: 'template-placeholder', message: `Marcador: "${placeholder}".`, file: 'documents/manual-usuario/manual.md', line }, holes);

  it('distingue el dato del texto escrito en el documento y elige el campo por la variable citada', () => {
    const pkg = fixture();
    expect(at(pkg, 5, '<Nombre de la organización>')).toEqual({ kind: 'delivery', fields: ['delivery.client.organization'] });
    expect(at(pkg, 9, '<Nombre de la organización>')).toBeNull();
    expect(at(pkg, 7, '<AAAA-MM-DD>')).toEqual({ kind: 'delivery', fields: ['delivery.dates.signature'] });
    // Without a variable to tell them apart, both are named.
    expect(at(pkg, 5, '<AAAA-MM-DD>')).toEqual({ kind: 'delivery', fields: ['delivery.dates.delivery', 'delivery.dates.signature'] });
  });
});

describe('origen de una pregunta que imprime el kit', () => {
  it('manda a la ficha o a Decisiones, salvo que la pregunta esté escrita en el documento', () => {
    const pkg = loadPackage(fixture());
    const strings = getStrings('es');
    const ask = (question: string, line: number) =>
      originOfWarning(pkg, { code: 'open-question', message: strings.lint.messages.openQuestion(question), file: 'documents/manual-usuario/manual.md', line }, []);
    expect(ask(strings.plan.deliveryQuestions['client.taxId'], 5)).toEqual({ kind: 'delivery', fields: ['delivery.client.taxId'] });
    expect(ask(strings.plan.questions['support.hours'], 5)).toEqual({ kind: 'plan', part: 'support' });
    fs.appendFileSync(path.join(pkg.dir, 'documents', 'manual-usuario', 'manual.md'), `[por confirmar: ${strings.plan.questions['support.hours']}]\n`);
    expect(ask(strings.plan.questions['support.hours'], 10)).toBeNull();
  });
});

describe('datos de la entrega que faltan', () => {
  it('la portada y el texto los cuentan igual en check, en el estado y en la vista del documento', async () => {
    const pkg = fixture();
    const call = await boot(pkg);
    const state = (await call<StateResponse>('GET', '/api/state')).body;
    const fields = (type: string) => state.folios.find((f) => f.type === type)!.dataMissing.map((d) => d.field).sort();
    const cover = ['approver.role', 'client.organization', 'dates.delivery'];
    expect(fields('manual-tecnico')).toEqual(cover);
    expect(fields('manual-usuario')).toEqual([...cover, 'client.representative.role', 'dates.signature'].sort());

    for (const type of ['manual-usuario', 'manual-tecnico']) {
      const view = (await call<DocumentView>('GET', `/api/documents/${type}`)).body;
      const inView = view.lint.flatMap((i) => (i.origin?.kind === 'delivery' ? i.origin.fields : []));
      expect([...new Set(inView)].sort()).toEqual(fields(type));
    }
    const view = (await call<DocumentView>('GET', '/api/documents/manual-usuario')).body;
    // The literal one is still a defect of the text, for the agent.
    expect(view.lint.filter((i) => i.rule === 'template-placeholder' && !i.origin).map((i) => i.line)).toEqual([9]);
    const issues = (await checkPackage({ pkg: loadPackage(pkg), final: false })).issues;
    expect(issues.filter((i) => i.code === 'template-placeholder').map((i) => i.line)).toEqual([9]);

    // One task for the person, not one per document.
    const inbox = (await call<InboxResponse>('GET', '/api/inbox')).body;
    expect(inbox.items.filter((i) => i.rule === 'delivery-data')).toHaveLength(1);
  });

  it('al guardar el formulario el documento compilado queda desactualizado por un dato', async () => {
    const pkg = fixture();
    const said: string[] = [];
    expect(await runCli(['build', '--all', '--dir', pkg], { io: { log: (m: string) => said.push(m), warn: (m: string) => said.push(m), error: (m: string) => said.push(m) } }), said.join('\n')).toBe(0);
    const call = await boot(pkg);
    const before = (await call<StateResponse>('GET', '/api/state')).body;
    expect(before.folios.map((f) => f.build)).toEqual(['fresh', 'fresh']);

    const { etag } = await call<DeliveryResponse>('GET', '/api/delivery');
    await call('PATCH', '/api/delivery', { values: { 'client.organization': 'Municipalidad' } }, { 'If-Match': etag });
    await expect
      .poll(async () => (await call<StateResponse>('GET', '/api/state')).body.folios.map((f) => [f.build, f.staleByData ?? false]), { timeout: 20_000 })
      .toEqual([['stale', true], ['stale', true]]);
    const view = (await call<DocumentView>('GET', '/api/documents/manual-tecnico')).body;
    expect([view.build, view.staleByData]).toEqual(['stale', true]);

    // With the text changed too, the reason is not only the datum.
    fs.appendFileSync(path.join(pkg, 'documents', 'manual-tecnico', 'manual.md'), '\nOtra línea.\n');
    const tecnico = (await checkPackage({ pkg: loadPackage(pkg), final: false })).issues.find((i) => i.code === 'doc-stale' && i.area === 'manual-tecnico');
    expect(tecnico?.reason).toBeUndefined();
  }, 60_000);
});

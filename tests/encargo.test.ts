import { describe, expect, it } from 'vitest';
import type { FindingsResponse, InboxItem, KitInfo, PlanResponse, ReviewItem, SetupResponse, StateResponse } from '../src/ui/contract.js';
import { modoPorDefecto, sinAplicar, textoAviso, textoEncargo } from '../ui/src/encargo';

const state = { product: { name: 'Demo', version: '1.0' }, folios: [] } as unknown as StateResponse;
const item = (rule: string, title: string): InboxItem => ({ id: rule, rule, title, owner: 'agent', file: null, line: null }) as unknown as InboxItem;
const setup = (kit: KitInfo) => ({ packageDir: 'docs/handover', kit }) as SetupResponse;

const installed: KitInfo = { version: '2.12.0', command: 'handover', onPath: true, skillsDir: 'C:/Mis cosas/kit/skills' };
const missing: KitInfo = { ...installed, onPath: false, command: 'node "C:/Mis cosas/kit/dist/cli.js"' };

const items = [
  item('deps-noassertion', '27 dependencias de com.acme: no se pudo leer su licencia'),
  item('review-open', 'Nota abierta R-1'),
  item('data-dirty', 'Vuelva a extraer con "handover extract schema" en docs/handover'),
];
const notas = [{ id: 'R-1', status: 'open' }] as ReviewItem[];

describe('agent brief', () => {
  it('starts with doctor, gives the licenses their own step and lists nothing twice', () => {
    const text = textoEncargo({ state, items, notas, setup: setup(installed) });
    expect(text).toContain('1. Ejecuta `handover doctor`');
    expect(text).toContain('no lo instales sin mi aprobación');
    expect(text).toContain('`handover guide sbom`');
    expect(text).not.toContain('27 dependencias de com.acme');
    expect(text).not.toContain('Nota abierta R-1');
    expect(text).toContain('con la skill `entrega`');
    expect(text).toContain('C:/Mis cosas/kit/skills/entrega/SKILL.md');
    expect(text).not.toContain('no está instalado');
  });

  it('says that items starting with "Comprobar:" are checks, not text to reword', () => {
    const text = textoEncargo({ state, items: [item('pending-verification', 'requiere un teléfono')], notas: [], setup: setup(installed) });
    expect(text).toContain('Comprobar: requiere un teléfono');
    expect(text).toContain('no la quites reescribiendo el texto');
    expect(textoEncargo({ state, items, notas, setup: setup(installed) })).not.toContain('es una comprobación');
  });

  it('uses the node command everywhere when handover is not on PATH', () => {
    const text = textoEncargo({ state, items, notas, setup: setup(missing) });
    const command = 'node "C:/Mis cosas/kit/dist/cli.js"';
    expect(text).toContain(`\`${command} doctor\``);
    expect(text).toContain(`\`${command} review list --open\``);
    expect(text).toContain(`"${command} extract schema" en docs/handover`);
    expect(text).toContain(`donde las skills o las guías escriban \`handover\`, ejecuta \`${command}\``);
    expect(text).not.toMatch(/`handover (doctor|review|build|check|guide)/);
  });
});

describe('agent brief and decisions about findings', () => {
  const finding = (id: string, status = 'open') => ({ id, title: `Título de ${id}`, status, severity: 'blocker' });
  const note = (id: string, about: string, decision: 'agent' | 'person', reply: string | null = null) =>
    ({ id, status: 'open', decision, reply, target: { finding: about } }) as unknown as ReviewItem;
  const hallazgos = { etag: 'x', findings: [finding('H-001'), finding('H-002'), finding('H-003'), finding('H-004', 'fixed')] } as unknown as FindingsResponse;
  const decisions = [note('R-0001', 'H-001', 'agent', 'Con pruebas'), note('R-0002', 'H-002', 'person'), note('R-0004', 'H-004', 'agent')];

  it('lists only the open findings the person approved, with the steps to fix them', () => {
    const text = textoEncargo({ state, items: [item('review-open', '1 respuesta abierta')], notas: decisions, hallazgos, setup: setup(installed) });
    expect(text).toContain('H-001 (R-0001): Título de H-001. Mi comentario: Con pruebas');
    for (const id of ['H-002', 'H-003', 'H-004']) expect(text).not.toContain(id);
    expect(text).toContain('sin hacer push');
    expect(text).toContain('`handover set-commit`');
    expect(text).not.toContain('nota abierta');
    expect(text).not.toContain('1 respuesta abierta');
  });

  it('always says that the person may only be looking at the interface', () => {
    const text = textoEncargo({ state, items: [], notas: [], setup: setup(installed) });
    expect(text).toContain('Puede que solo esté mirando la interfaz');
    expect(text).not.toContain('Corrige en el código del producto');
  });
});

describe('notice of what the agent has not applied', () => {
  const hallazgos = { etag: 'x', findings: [{ id: 'H-001', title: 'Título', status: 'open', severity: 'blocker' }] } as unknown as FindingsResponse;
  const nota = (kind: string, extra: object = {}) => ({ id: `R-${kind}`, kind, status: 'open', target: {}, reply: null, ...extra }) as unknown as ReviewItem;
  const decision = (who: 'agent' | 'person') => nota('edit-request', { decision: who, target: { finding: 'H-001' } });
  const frase = (...notas: ReviewItem[]) => sinAplicar({ notas, hallazgos })?.frase;

  it('counts answers, comments and approved corrections, not what the person fixes or what is closed', () => {
    expect(frase(nota('answer'), nota('answer'), nota('answer'))).toBe('3 respuestas guardadas. El agente todavía no las ha aplicado.');
    expect(frase(nota('comment'))).toBe('1 comentario guardado. El agente todavía no lo ha aplicado.');
    expect(frase(nota('answer'), nota('comment'), decision('agent'))).toBe('1 respuesta, 1 comentario y 1 corrección aprobada guardados. El agente todavía no los ha aplicado.');
    expect(frase(decision('person'), nota('answer', { status: 'resolved' }))).toBeUndefined();
  });

  it('gives a self-sufficient text for the open conversation, with the product-code rules', () => {
    const text = textoAviso({ state, items: [], notas: [nota('answer'), decision('agent')], hallazgos, setup: setup(missing) });
    const command = 'node "C:/Mis cosas/kit/dist/cli.js"';
    for (const part of [`${command} review list --open`, `${command} review resolve`, `${command} build --all`, `${command} check`, 'H-001', 'sin hacer push', 'docs/handover']) expect(text).toContain(part);
    expect(textoAviso({ state, items: [], notas: [decision('person')], hallazgos, setup: setup(installed) })).toBe('');
  });
});

describe('order of work in the brief', () => {
  const folio = (content: string) => ({ type: 'manual-usuario', content });
  const nuevo = { ...state, folios: [folio('template')] } as unknown as StateResponse;
  const plan = {
    plan: { destination: { type: 'server', domain: 'app.example.org' } },
    parts: Object.fromEntries(['destination', 'temporary', 'handover', 'accounts', 'support', 'acceptance'].map((p) => [p, { state: p === 'destination' ? 'decided' : 'pending', missing: p === 'destination' ? [] : ['x'], documents: [] }])),
  } as unknown as PlanResponse;

  it('with nothing written it asks to review the system, mark destination blockers and stop', () => {
    const d = { state: nuevo, items: [], notas: [], setup: setup(installed), plan };
    expect(modoPorDefecto(d)).toBe('revisar');
    const text = textoEncargo(d);
    for (const part of ['copia desechable', 'es `blocker`', 'Detente ahí', 'Servidor propio del cliente con Docker (app.example.org)', 'Todavía no está decidido', 'No lo inventes']) expect(text).toContain(part);
    expect(text).not.toContain('Compila con');
  });

  it('writing directly keeps the undecided statement and ends with the cross-review; a written package writes by default', () => {
    const text = textoEncargo({ state: nuevo, items: [], notas: [], setup: setup(installed), plan }, 'escribir');
    expect(text).toContain('Todavía no está decidido');
    expect(text.indexOf('revisión cruzada')).toBeGreaterThan(0);
    expect(text.indexOf('revisión cruzada')).toBeLessThan(text.indexOf('Compila con'));
    expect(modoPorDefecto({ state: { ...state, folios: [folio('written')] } as unknown as StateResponse, items: [], notas: [], setup: setup(installed) })).toBe('escribir');
  });
});

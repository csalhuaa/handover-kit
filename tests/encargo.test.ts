import { describe, expect, it } from 'vitest';
import type { InboxItem, KitInfo, ReviewItem, SetupResponse, StateResponse } from '../src/ui/contract.js';
import { textoEncargo } from '../ui/src/encargo';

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

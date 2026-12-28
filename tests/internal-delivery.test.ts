import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { checkPackage } from '../src/check.js';
import { runCli } from '../src/commands.js';
import { loadPackage } from '../src/manifest.js';
import { planTables } from '../src/plan-blocks.js';
import { partStatus } from '../src/plan.js';
import { getDeliveryResponse, patchDeliveryResponse } from '../src/ui/api/delivery.js';
import { getPlanResponse } from '../src/ui/api/plan.js';
import { computeCheckBundle } from '../src/ui/api/state-cache.js';
import { postSetupResponse } from '../src/ui/api/setup.js';
import type { DeliveryResponse, PlanResponse } from '../src/ui/contract.js';

const temps: string[] = [];
const tmp = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'handover-internal-'));
  temps.push(dir);
  return dir;
};
afterEach(() => {
  while (temps.length > 0) fs.rmSync(temps.pop()!, { recursive: true, force: true });
});

const io = { log: () => {}, warn: () => {}, error: () => {} };

describe('entrega interna', () => {
  it('handover init --internal writes internal: true with no client, approver or signature', async () => {
    for (const docs of [[], ['--docs', 'manual-usuario,guia-visual']]) {
      const dir = tmp();
      expect(await runCli(['init', '--internal', ...docs, '--dir', dir], { io })).toBe(0);
      const text = fs.readFileSync(path.join(dir, 'handover.yaml'), 'utf8');
      expect(text).toMatch(/^ {2}internal: true/m);
      expect(text).not.toMatch(/# internal: true|^ {2}client:|^ {2}approver:|signature:/m);
      expect(loadPackage(dir).manifest?.delivery.internal).toBe(true);
    }
  });

  it('the setup form creates it too, ignoring a client', () => {
    const repoDir = tmp();
    const packageDir = path.join(repoDir, 'docs', 'handover');
    const res = postSetupResponse({
      packageDir, repoDir, locale: 'es', kit: { version: '1' } as never,
      payload: { name: 'Pedidos', version: '1.0', client: 'Nadie', prefix: 'PD', documents: ['guia-visual'], internal: true },
    });
    expect(res.status).toBe(201);
    const delivery = loadPackage(packageDir).manifest!.delivery;
    expect(delivery.internal).toBe(true);
    expect(fs.readFileSync(path.join(packageDir, 'handover.yaml'), 'utf8')).not.toContain('Nadie');
  });

  it('asks and counts only what has sense without a client', async () => {
    const dir = tmp();
    await runCli(['init', '--internal', '--docs', 'manual-despliegue', '--dir', dir], { io });
    const pkg = loadPackage(dir);
    const plan = getPlanResponse(pkg).body as PlanResponse;
    expect(Object.entries(plan.parts).filter(([, p]) => !p.skipped).map(([k]) => k)).toEqual(['destination', 'accounts', 'support']);
    expect(plan.parts.support.missing).toEqual(['support.contact']);
    const issues = (await checkPackage({ pkg, final: true })).issues;
    const undecided = issues.filter((i) => i.code === 'plan-undecided');
    expect(undecided.map((i) => i.field)).not.toContain('delivery.plan.temporary');
    expect(undecided.map((i) => i.field)).not.toContain('delivery.plan.handover');
    expect(undecided.map((i) => i.message).join(' ')).not.toMatch(/cliente|Garantía/i);
    expect(issues.map((i) => i.message).join(' ')).not.toMatch(/¿[^?]*cliente[^?]*\?/);

    const delivery = pkg.config.internal ? pkg.manifest!.delivery : undefined;
    const tables = (name: string) => JSON.stringify(planTables(name, undefined, delivery!, 'es', (v) => v));
    expect(tables('ALCANCE_ENTREGA')).toContain('No aplica');
    expect(tables('ENTORNO_TEMPORAL')).toContain('No aplica');
    expect(tables('DESTINO')).not.toContain('cliente');
    expect(tables('SOPORTE')).not.toContain('garantía');
  });

  it('a client delivery asks everything as before', () => {
    expect(partStatus('temporary', {}).state).toBe('pending');
    expect(partStatus('handover', {}).missing).toEqual(['handover']);
    expect(partStatus('support', {}).missing).toHaveLength(7);
  });

  it('the data form leaves client, approver and signature out and keeps what the file says', async () => {
    const dir = tmp();
    await runCli(['init', '--internal', '--docs', 'guia-visual', '--dir', dir], { io });
    const file = path.join(dir, 'handover.yaml');
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('  internal: true', '  internal: true\n  approver: { name: Ana }'));
    const before = getDeliveryResponse(loadPackage(dir));
    const keys = (before.body as DeliveryResponse).fields.map((f) => f.key);
    expect(keys).toContain('provider.name');
    expect(keys.filter((k) => /^(client|approver)\.|signature/.test(k))).toEqual([]);
    const saved = patchDeliveryResponse({ pkg: loadPackage(dir), payload: { values: { 'provider.name': 'Equipo' } }, ifMatchHeader: before.etag });
    expect(saved.status).toBe(200);
    expect(fs.readFileSync(file, 'utf8')).toContain('approver: { name: Ana }');

    const { state } = await computeCheckBundle(dir, dir);
    expect(state.internal).toBe(true);
    expect(state.product.client).toBeNull();
  });
});

import type { AcceptanceCase, AcceptanceResponse, AcceptanceTotals } from '../../src/ui/contract';
import { plural } from './format';

export function recontar(cases: AcceptanceCase[]): AcceptanceTotals {
  const n = (f: (c: AcceptanceCase) => boolean): number => cases.filter(f).length;
  return {
    total: cases.length,
    critical: n((c) => c.critical),
    pass: n((c) => c.result === 'pass'),
    fail: n((c) => c.result === 'fail'),
    na: n((c) => c.result === 'na'),
    pending: n((c) => c.result === 'pending'),
    criticalPass: n((c) => c.critical && c.result === 'pass'),
    criticalFail: n((c) => c.critical && c.result === 'fail'),
  };
}

/** Aplica un cambio local a un caso, sin esperar al servidor. */
export function conCambio(r: AcceptanceResponse, id: string, parte: Partial<AcceptanceCase>): AcceptanceResponse {
  const cases = r.cases.map((c) => (c.id === id ? { ...c, ...parte } : c));
  return { ...r, cases, totals: recontar(cases) };
}

/** Texto del criterio de aceptación: se cumple o no, y por qué. */
export function criterio(r: AcceptanceResponse): { cumple: boolean; texto: string } {
  const criticos = r.cases.filter((c) => c.critical);
  const sinEjecutar = criticos.filter((c) => c.result === 'pending').length;
  const fallan = criticos.filter((c) => c.result === 'fail').length;
  const obs = r.observations.filter((o) => o.severity === 'critical' && o.status === 'open').length;
  if (r.criterionMet) {
    return { cumple: true, texto: `Se cumple el criterio de aceptación: ${plural(criticos.length, 'caso crítico está conforme o no aplica', 'casos críticos están conformes o no aplican')} y no hay observaciones críticas abiertas.` };
  }
  const motivos = [
    fallan ? `${plural(fallan, 'caso crítico no conforme', 'casos críticos no conformes')}` : '',
    sinEjecutar ? `${plural(sinEjecutar, 'caso crítico sin ejecutar', 'casos críticos sin ejecutar')}` : '',
    obs ? `${plural(obs, 'observación crítica abierta', 'observaciones críticas abiertas')}` : '',
  ].filter(Boolean);
  return { cumple: false, texto: `No se cumple el criterio de aceptación: ${motivos.join(', ') || 'no hay casos críticos ejecutados'}. Todos los casos críticos deben quedar conformes y sin observaciones críticas abiertas.` };
}

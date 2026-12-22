import type { PlanResponse } from '../../src/ui/contract';
import { PLAN_PARTS, partStatus, PART_DOCUMENTS, type Plan, type PlanContact, type PlanEnvironment } from '../../src/plan';

const DOCS = [
  { type: 'manual-usuario', title: 'Manual de usuario', written: true },
  { type: 'manual-despliegue', title: 'Manual de despliegue y operación', written: true },
  { type: 'acta-entrega', title: 'Acta de entrega y conformidad', written: true },
  { type: 'pruebas-aceptacion', title: 'Pruebas de aceptación', written: false },
];

export const contactos: PlanContact[] = [{ role: 'Soporte', name: 'Mesa de ayuda', email: 'soporte@example.org', support: true }];
export const entornos: PlanEnvironment[] = [];

/** Un paquete con todo decidido: la portada no tiene nada que pedir antes de escribir. */
export const planInicial = (): Plan => ({
  destination: { type: 'server', domain: 'turismo.example.org', operator: 'TI de la municipalidad' },
  temporary: 'none',
  handover: 'both',
  accounts: [{ service: 'Dominio', owner: 'Municipalidad', payer: 'Municipalidad' }],
  support: { duration: '3 meses', start: 'La firma del acta', covered: 'Defectos', excluded: 'Cambios nuevos', hours: '9 a 18', response: '1 día' },
  acceptance: { testers: [{ name: 'Ana Pérez' }], where: 'Servidor de pruebas', from: '2026-12-01' },
});

export function respuestaPlan(plan: Plan, etag: string): PlanResponse {
  const fuente = { plan, contacts: contactos, environments: entornos };
  return {
    etag,
    plan,
    parts: Object.fromEntries(PLAN_PARTS.map((p) => [p, { ...partStatus(p, fuente), documents: DOCS.filter((d) => PART_DOCUMENTS[p].includes(d.type)) }])) as PlanResponse['parts'],
    supportContact: { name: 'Mesa de ayuda', phone: '', email: 'soporte@example.org' },
    temporaryUrl: null,
    hints: { docker: true, mobile: false },
    suggestedAccounts: ['Correo saliente'],
    roles: ['Administrador', 'Operador'],
  };
}

/** Nombres y estado de las decisiones de la entrega, para la pantalla, la portada y el encargo. */
import type { PlanPartInfo, PlanResponse } from '../../src/ui/contract';
import { PLAN_PARTS, type DestinationType, type PlanPart } from '../../src/plan';

export const NOMBRE_PARTE: Record<PlanPart, string> = {
  destination: 'Destino',
  temporary: 'Entorno temporal',
  handover: 'Qué se entrega',
  accounts: 'Cuentas y costos',
  support: 'Garantía y soporte',
  acceptance: 'Pruebas de aceptación',
};

export const NOMBRE_DESTINO: Record<DestinationType, string> = {
  server: 'Servidor propio del cliente con Docker',
  cloud: 'Servicio en la nube en la cuenta del cliente',
  provider: 'Lo opera el proveedor para el cliente',
  local: 'Solo un equipo local',
  mobile: 'Aplicación móvil (tienda o APK)',
};

export const estadoParte = (p: PlanPartInfo): string =>
  p.state === 'unknown' ? 'Todavía no lo sé' : p.state === 'pending' ? 'Sin responder' : p.state === 'partial' ? 'Incompleta' : 'Decidida';

/** Las partes a las que les falta algo, con su nombre. */
export const porDecidir = (plan: PlanResponse | null | undefined): PlanPart[] => (plan ? PLAN_PARTS.filter((p) => plan.parts[p].missing.length > 0) : []);

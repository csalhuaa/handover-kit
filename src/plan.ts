/**
 * Decisions of the delivery (`delivery.plan`), taken before the documents are written. Browser-safe: the web UI uses
 * this file too. Data that already has a field is not duplicated: the support contact lives in `delivery.contacts` and
 * the temporary environment in `delivery.environments`.
 */

export const PLAN_PARTS = ['destination', 'temporary', 'handover', 'accounts', 'support', 'acceptance'] as const;
export type PlanPart = (typeof PLAN_PARTS)[number];

export const DESTINATIONS = ['server', 'cloud', 'provider', 'local', 'mobile'] as const;
export type DestinationType = (typeof DESTINATIONS)[number];
/** Destinations where the product runs on a server somebody has to reach and operate. */
export const HOSTED: readonly DestinationType[] = ['server', 'cloud', 'provider'];

export interface Destination {
  type: DestinationType;
  /** Managed cloud: which service, in the client's account. */
  service?: string;
  system?: string;
  domain?: string;
  https?: string;
  operator?: string;
  /** How the mobile app reaches its users, when the destination itself is a server. */
  distribution?: string;
}
export interface TemporaryEnv {
  platform?: string;
  until?: string;
  moveData?: 'yes' | 'no';
}
export type HandoverScope = 'source' | 'running' | 'both';
export interface Account {
  service: string;
  owner?: string;
  payer?: string;
}
export interface Support {
  duration?: string;
  start?: string;
  covered?: string;
  excluded?: string;
  hours?: string;
  response?: string;
}
export interface Tester {
  name: string;
  role?: string;
}
export interface Acceptance {
  testers?: Tester[];
  where?: string;
  from?: string;
  to?: string;
}
/** Each part is absent (not asked yet), 'unknown' («todavía no lo sé») or answered. */
export interface Plan {
  destination?: 'unknown' | Destination;
  temporary?: 'unknown' | 'none' | TemporaryEnv;
  handover?: 'unknown' | HandoverScope;
  accounts?: 'unknown' | 'none' | Account[];
  support?: 'unknown' | Support;
  acceptance?: 'unknown' | Acceptance;
}

export interface PlanContact {
  role: string;
  name: string;
  phone?: string;
  email?: string;
  support?: boolean;
}
export interface PlanEnvironment {
  name: string;
  url: string;
  note?: string;
  temporary?: boolean;
}
export interface PlanSource {
  /** `delivery.internal`: the team receives its own product, so nothing that only a client needs is asked. */
  internal?: boolean;
  plan?: Plan;
  contacts?: PlanContact[];
  environments?: PlanEnvironment[];
}

export type MissingDatum =
  | 'destination.type'
  | 'destination.service'
  | 'destination.domain'
  | 'destination.operator'
  | 'temporary'
  | 'temporary.url'
  | 'temporary.until'
  | 'temporary.moveData'
  | 'handover'
  | 'accounts'
  | 'accounts.owner'
  | 'accounts.payer'
  | 'support.duration'
  | 'support.start'
  | 'support.covered'
  | 'support.excluded'
  | 'support.contact'
  | 'support.hours'
  | 'support.response'
  | 'acceptance.testers'
  | 'acceptance.where'
  | 'acceptance.from';

/** 'partial' and 'unknown' count as answered for the flow; only 'pending' was never asked. */
export type PartState = 'decided' | 'partial' | 'unknown' | 'pending';
export interface PartStatus {
  state: PartState;
  missing: MissingDatum[];
}

export const supportContact = (contacts: PlanContact[] = []): PlanContact | undefined =>
  contacts.find((c) => c.support) ?? contacts.find((c) => /soporte|support/i.test(c.role));

export const temporaryEnvironment = (environments: PlanEnvironment[] = []): PlanEnvironment | undefined => environments.find((e) => e.temporary);

const ALL: Record<PlanPart, MissingDatum[]> = {
  destination: ['destination.type'],
  temporary: ['temporary'],
  handover: ['handover'],
  accounts: ['accounts'],
  support: ['support.duration', 'support.start', 'support.covered', 'support.excluded', 'support.contact', 'support.hours', 'support.response'],
  acceptance: ['acceptance.testers', 'acceptance.where', 'acceptance.from'],
};

function missingOf(part: PlanPart, source: PlanSource): MissingDatum[] {
  const plan = source.plan ?? {};
  switch (part) {
    case 'destination': {
      const d = plan.destination;
      if (!d || d === 'unknown') return ALL.destination;
      const out: MissingDatum[] = [];
      if (d.type === 'cloud' && !d.service) out.push('destination.service');
      if (HOSTED.includes(d.type)) {
        if (!d.domain) out.push('destination.domain');
        if (!d.operator) out.push('destination.operator');
      }
      return out;
    }
    case 'temporary': {
      const t = plan.temporary;
      if (t === 'none') return [];
      const env = temporaryEnvironment(source.environments);
      if (!t || t === 'unknown') return ALL.temporary;
      const out: MissingDatum[] = [];
      if (!env) out.push('temporary.url');
      if (!t.until) out.push('temporary.until');
      if (!t.moveData) out.push('temporary.moveData');
      return out;
    }
    case 'handover':
      return !plan.handover || plan.handover === 'unknown' ? ALL.handover : [];
    case 'accounts': {
      const a = plan.accounts;
      if (a === 'none') return [];
      if (!a || a === 'unknown' || a.length === 0) return ALL.accounts;
      const out: MissingDatum[] = [];
      if (a.some((r) => !r.owner)) out.push('accounts.owner');
      if (a.some((r) => !r.payer)) out.push('accounts.payer');
      return out;
    }
    case 'support': {
      const s = plan.support && plan.support !== 'unknown' ? plan.support : {};
      const contact = supportContact(source.contacts);
      const has: Record<string, unknown> = { ...s, contact: contact && (contact.email || contact.phone) };
      // There is no warranty to agree with oneself: only who helps.
      const asked: MissingDatum[] = source.internal ? ['support.contact'] : ALL.support;
      return asked.filter((k) => !has[k.slice('support.'.length)]);
    }
    case 'acceptance': {
      const a = plan.acceptance && plan.acceptance !== 'unknown' ? plan.acceptance : {};
      return ALL.acceptance.filter((k) => (k === 'acceptance.testers' ? !a.testers?.length : !a[k.slice('acceptance.'.length) as 'where' | 'from']));
    }
  }
}

export function partStatus(part: PlanPart, source: PlanSource): PartStatus {
  const value = source.plan?.[part];
  // Client-only decisions: neither asked nor missing in an internal delivery.
  if (source.internal && (part === 'temporary' || part === 'handover') && (value === undefined || value === 'unknown')) return { state: 'decided', missing: [] };
  const missing = missingOf(part, source);
  if (value === 'unknown') return { state: 'unknown', missing };
  if (value === undefined) return { state: 'pending', missing };
  return { state: missing.length === 0 ? 'decided' : 'partial', missing };
}

/** Documents that print or depend on each decision. */
export const PART_DOCUMENTS: Record<PlanPart, string[]> = {
  destination: ['manual-despliegue', 'manual-tecnico', 'pruebas-aceptacion', 'acta-entrega'],
  temporary: ['manual-despliegue', 'pruebas-aceptacion', 'acta-entrega'],
  handover: ['acta-entrega', 'manual-despliegue'],
  accounts: ['manual-despliegue', 'acta-entrega'],
  support: ['acta-entrega', 'manual-usuario', 'guias-rapidas', 'guia-visual'],
  acceptance: ['pruebas-aceptacion'],
};

/** Data blocks of the documents that print each decision (Spanish and English names). */
export const PART_BLOCKS: Record<PlanPart, string[]> = {
  destination: ['DESTINO', 'DESTINATION'],
  temporary: ['ENTORNO_TEMPORAL', 'TEMPORARY_ENVIRONMENT'],
  handover: ['ALCANCE_ENTREGA', 'HANDOVER_SCOPE'],
  accounts: ['CUENTAS', 'ACCOUNTS'],
  support: ['SOPORTE', 'SUPPORT'],
  acceptance: ['PLAN_ACEPTACION', 'ACCEPTANCE_PLAN'],
};

export const PLAN_BLOCK_NAMES: ReadonlySet<string> = new Set(Object.values(PART_BLOCKS).flat());

export const partOfBlock = (name: string): PlanPart | undefined => PLAN_PARTS.find((p) => PART_BLOCKS[p].includes(name));

/** Start of the review note left when the destination changes after documents were written. */
export const REVISE_PREFIX = 'Cambió el destino de la entrega';

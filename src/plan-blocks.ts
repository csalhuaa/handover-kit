/** Tables that print the decisions of the delivery: a datum nobody decided is printed as the question for it. */
import { getStrings, planWords } from './i18n.js';
import type { Locale } from './config.js';
import type { DeliveryConfig } from './manifest.js';
import {
  HOSTED,
  partOfBlock,
  supportContact,
  temporaryEnvironment,
  type MissingDatum,
  type Plan,
} from './plan.js';

export interface PlanTable {
  caption: string;
  headers: string[];
  rows: string[][];
}

export const questionMarker = (question: string, locale: Locale): string => `[${locale === 'en' ? 'to be confirmed' : 'por confirmar'}: ${question}]`;

/**
 * The tables of one plan block; null when the block is not one. `text` resolves the variables of a manifest value.
 * `args` is only read by [[SOPORTE canales]]; any other argument is returned as invalid.
 */
export function planTables(name: string, args: string | undefined, delivery: DeliveryConfig, locale: Locale, text: (value: string) => string): PlanTable[] | 'bad-args' | null {
  const part = partOfBlock(name);
  if (!part) return null;
  const channelsOnly = part === 'support' && /^(canales|channels)$/i.test(args ?? '');
  if (args && !channelsOnly) return 'bad-args';

  const strings = getStrings(locale);
  const b = strings.blocks.plan;
  const l = b.labels;
  const plan = (delivery.plan ?? {}) as Plan;
  const internal = delivery.internal === true;
  const words = planWords(locale, internal);
  const ask = (key: MissingDatum) => questionMarker(words.questions[key], locale);
  const pair = (caption: string, rows: Array<[string, string]>): PlanTable => ({ caption, headers: [...b.pair], rows });
  /** A datum that must be there, or an optional one left out when empty. */
  const need = (label: string, value: string | undefined, key: MissingDatum): [string, string] => [label, value ? text(value) : ask(key)];
  const may = (label: string, value: string | undefined): Array<[string, string]> => (value ? [[label, text(value)]] : []);

  switch (part) {
    case 'destination': {
      const d = plan.destination;
      if (!d || d === 'unknown') return [pair(b.destination, [[l.destination, ask('destination.type')]])];
      const hosted = HOSTED.includes(d.type);
      return [
        pair(b.destination, [
          [l.destination, words.destinations[d.type]],
          ...(d.type === 'cloud' ? [need(l.service, d.service, 'destination.service')] : may(l.service, d.service)),
          ...may(l.system, d.system),
          ...(hosted ? [need(l.domain, d.domain, 'destination.domain')] : may(l.domain, d.domain)),
          ...may(l.https, d.https),
          ...(hosted ? [need(l.operator, d.operator, 'destination.operator')] : may(l.operator, d.operator)),
          ...may(l.distribution, d.distribution),
        ]),
      ];
    }
    case 'temporary': {
      const t = plan.temporary;
      if (t === 'none') return [pair(b.temporary, [[b.temporary, b.noTemporary]])];
      if (!t || t === 'unknown') return [pair(b.temporary, [[b.temporary, internal ? strings.plan.internal.notApplicable : ask('temporary')]])];
      const env = temporaryEnvironment(delivery.environments);
      return [
        pair(b.temporary, [
          ...may(l.platform, t.platform),
          need(l.url, env?.url, 'temporary.url'),
          need(l.until, t.until, 'temporary.until'),
          [l.moveData, t.moveData ? b.moveData[t.moveData] : ask('temporary.moveData')],
        ]),
      ];
    }
    case 'handover':
      return [pair(b.scope, [[l.scope, plan.handover && plan.handover !== 'unknown' ? strings.plan.scopes[plan.handover] : internal ? strings.plan.internal.notApplicable : ask('handover')]])];
    case 'accounts': {
      const a = plan.accounts;
      const rows =
        a === 'none'
          ? [[b.noAccounts, '—', '—']]
          : !a || a === 'unknown' || a.length === 0
            ? [[ask('accounts'), '—', '—']]
            : a.map((r) => [text(r.service), r.owner ? text(r.owner) : ask('accounts.owner'), r.payer ? text(r.payer) : ask('accounts.payer')]);
      return [{ caption: b.accounts, headers: [...b.accountHeaders], rows }];
    }
    case 'support': {
      const s = plan.support && plan.support !== 'unknown' ? plan.support : {};
      const c = supportContact(delivery.contacts);
      const reach = c && (c.email || c.phone) ? [c.name, c.email, c.phone].filter(Boolean).join(', ') : undefined;
      // Without a client only the contact is required; the rest is printed when somebody wrote it.
      const extra = (label: string, value: string | undefined, key: MissingDatum): Array<[string, string]> => (internal ? may(label, value) : [need(label, value, key)]);
      const channels: Array<[string, string]> = [need(l.contact, reach, 'support.contact'), ...extra(l.hours, s.hours, 'support.hours'), ...extra(l.response, s.response, 'support.response')];
      if (channelsOnly) return [pair(b.channels, channels)];
      return [
        pair(internal ? strings.plan.internal.supportCaption : b.support, [
          ...extra(l.duration, s.duration, 'support.duration'),
          ...extra(l.start, s.start, 'support.start'),
          ...extra(l.covered, s.covered, 'support.covered'),
          ...extra(l.excluded, s.excluded, 'support.excluded'),
          ...channels,
        ]),
      ];
    }
    case 'acceptance': {
      const a = plan.acceptance && plan.acceptance !== 'unknown' ? plan.acceptance : {};
      const rep = delivery.client.representative;
      return [
        pair(b.where, [need(l.where, a.where, 'acceptance.where'), need(l.from, a.from, 'acceptance.from'), ...may(l.to, a.to)]),
        {
          caption: b.testers,
          headers: [...b.testerHeaders],
          rows: [
            ...(rep ? [[b.coordination, text(rep.name), rep.role ? text(rep.role) : '—']] : []),
            ...(a.testers?.length ? a.testers.map((t) => [b.tester, text(t.name), t.role ? text(t.role) : '—']) : [[b.tester, ask('acceptance.testers'), '—']]),
            [b.support_, text(delivery.provider.name), b.supportRole],
          ],
        },
      ];
    }
  }
}

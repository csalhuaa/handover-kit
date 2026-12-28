/**
 * Open questions written in a document that a decision of the delivery answers. Only exact texts match (the kit's own
 * and the fixed phrasings of its skills): an unknown question stays a question, however similar it looks.
 */
import { getStrings, planWords } from './i18n.js';
import { partStatus, supportContact, type MissingDatum, type PlanPart, type PlanSource } from './plan.js';

export interface PlanQuestion {
  part: PlanPart;
  /** The decision holds the whole answer. False when it only covers part of what is asked. */
  full: boolean;
  /** The data it asks for is already decided. */
  answered: boolean;
}

interface Entry {
  part: PlanPart;
  data: MissingDatum[];
  full?: boolean;
  also?: (source: PlanSource) => boolean;
}

const acceptance = (source: PlanSource) => (source.plan?.acceptance && source.plan.acceptance !== 'unknown' ? source.plan.acceptance : {});

const PHRASES: Record<string, Entry> = {
  '¿a quién se contacta para pedir soporte? nombre, correo y teléfono': {
    part: 'support',
    data: ['support.contact'],
    also: (s) => !!supportContact(s.contacts)?.email && !!supportContact(s.contacts)?.phone,
  },
  '¿cuál es el horario de soporte y el plazo de respuesta?': { part: 'support', data: ['support.hours', 'support.response'] },
  '¿cuánto dura la garantía y desde qué fecha se cuenta?': { part: 'support', data: ['support.duration', 'support.start'] },
  '¿qué cubre la garantía y qué queda fuera?': { part: 'support', data: ['support.covered', 'support.excluded'] },
  '¿en qué fechas se ejecutarán las pruebas de aceptación? inicio y cierre': { part: 'acceptance', data: ['acceptance.from'], also: (s) => !!acceptance(s).to },
  '¿en qué equipo y dirección web se harán las pruebas de aceptación?': { part: 'acceptance', data: ['acceptance.where'] },
  // The destination does not record the memory of the server: offered, never taken as answered.
  '¿en qué servidor se instalará la aplicación en producción? sistema operativo, memoria y dirección web': { part: 'destination', data: ['destination.type'], full: false },
};

const TESTER = /^¿quién probará la aplicación (?:como (.+)|sin iniciar sesión)\? nombre y cargo$/;

const normalize = (text: string): string =>
  text.replace(/^\[(?:por confirmar|to be confirmed):\s*/i, '').replace(/\]$/, '').replace(/\s+/g, ' ').trim().toLowerCase();

export function planQuestion(question: string, source: PlanSource): PlanQuestion | null {
  const text = normalize(question);
  const tester = TESTER.exec(text);
  if (tester) {
    const role = tester[1] ?? 'sin iniciar sesión';
    return { part: 'acceptance', full: true, answered: !!acceptance(source).testers?.some((t) => normalize(t.role ?? '').includes(role)) };
  }
  let entry = PHRASES[text];
  if (!entry) {
    // The questions the kit blocks print, in case somebody copied one into the text.
    for (const locale of ['es', 'en'] as const) {
      const found = [getStrings(locale).plan.questions, planWords(locale, true).questions]
        .flatMap((questions) => Object.entries(questions))
        .find(([, q]) => normalize(q) === text);
      if (found) entry = { part: found[0].split('.')[0] as PlanPart, data: [found[0] as MissingDatum] };
    }
  }
  if (!entry) return null;
  const { state, missing } = partStatus(entry.part, source);
  const full = entry.full !== false;
  const decided = (state === 'decided' || state === 'partial') && !entry.data.some((d) => missing.includes(d)) && (entry.also?.(source) ?? true);
  return { part: entry.part, full, answered: full && decided };
}

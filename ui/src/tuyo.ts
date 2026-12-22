import type { InboxItem, ReviewItem } from '../../src/ui/contract';
import { plural } from './format';

/** La decisión vigente sobre un hallazgo, si la hay. */
export const decisionDe = (notas: ReviewItem[], hallazgo: string): ReviewItem | undefined =>
  [...notas].reverse().find((n) => n.status === 'open' && n.target?.finding === hallazgo && n.decision);

const unir = (partes: string[]): string => (partes.length > 1 ? `${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1]}` : (partes[0] ?? ''));

/** Lo que depende de la persona, separado en decisiones, datos y preguntas. */
export function cuentaTuya(items: InboxItem[]) {
  const mios = items.filter((i) => i.owner === 'human' && !i.reviewId);
  const decisiones = mios.filter((i) => i.finding && i.decision !== 'person').length;
  const correcciones = mios.filter((i) => i.decision === 'person').length;
  const datos = mios.filter((i) => i.rule === 'delivery-data' || i.rule === 'manifest-placeholder').reduce((n, i) => n + (i.rule === 'delivery-data' ? i.occurrences : 1), 0);
  const preguntas = mios.filter((i) => i.rule === 'open-question').length;
  const otros = mios.filter((i) => !i.finding && !['delivery-data', 'manifest-placeholder', 'open-question'].includes(i.rule)).length;
  const partes = [
    decisiones ? plural(decisiones, 'decisión', 'decisiones') : '',
    datos ? plural(datos, 'dato', 'datos') : '',
    preguntas ? plural(preguntas, 'pregunta', 'preguntas') : '',
    correcciones ? plural(correcciones, 'corrección tuya', 'correcciones tuyas') : '',
    otros ? plural(otros, 'pendiente más', 'pendientes más') : '',
  ].filter(Boolean);
  return { total: decisiones + datos + preguntas + correcciones + otros, decisiones, lista: partes.join(', '), frase: unir(partes) };
}

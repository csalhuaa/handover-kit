import { SOURCE_ATTR, type DocumentGapOrigin, type DocumentLintIssue, type FolioInfo, type InboxItem, type ReviewItem } from '../../src/ui/contract';
import { findBracketedMarkers, sameQuestion, type MarkerKind } from '../../src/markers';
import { leerOrigen, normalizar, origenDe, type Ancla } from './anclas';
import { NOMBRE_PARTE } from './decisiones';
import { textoFalta } from './entrega';

/**
 * Banderitas: cada cosa por resolver asoma por el borde de su página, como las etiquetas adhesivas de «firme aquí».
 * Amarilla, la responde la persona; azul, es una nota suya; roja, la corrige el agente.
 */
export type TipoBandera = 'falta' | 'nota' | 'aviso';
export const NOMBRE_BANDERA: Record<TipoBandera, string> = { falta: 'Por responder', nota: 'Nota tuya', aviso: 'Por corregir' };

export interface Bandera {
  id: string;
  tipo: TipoBandera;
  /** Lo que se señala; su altura es la de la banderita. */
  el: HTMLElement;
  texto: string;
  /** Respondida: la banderita se despega. */
  hecha: boolean;
  nota?: ReviewItem;
  aviso?: DocumentLintIssue;
}

/** El bloque más cercano a una línea del archivo: la misma o la última anterior. */
export function bloqueEnLinea(raiz: HTMLElement, file: string, line: number): HTMLElement | null {
  let mejor: HTMLElement | null = null;
  let suya = 0;
  for (const b of raiz.querySelectorAll<HTMLElement>(`[${SOURCE_ATTR}]`)) {
    const o = leerOrigen(b.getAttribute(SOURCE_ATTR));
    if (o && o.file === file && o.line <= line && o.line >= suya) {
      mejor = b;
      suya = o.line;
    }
  }
  return mejor;
}

/** Textos entre comillas o acentos graves del mensaje de la revisión: lo que se puede buscar en la hoja. */
export function candidatos(mensaje: string): string[] {
  const salida: string[] = [];
  for (const m of mensaje.matchAll(/«([^»]{3,})»|"([^"]{3,})"|“([^”]{3,})”|`([^`]{3,})`|'([^']{3,})'/g)) {
    const t = (m[1] ?? m[2] ?? m[3] ?? m[4] ?? m[5]).trim();
    if (t) salida.push(t);
  }
  return salida;
}

/** Pasaje de un aviso. Manda su línea; el texto citado solo afina dentro del bloque, o sirve si el aviso no trae línea. */
export function ubicar(raiz: HTMLElement, aviso: DocumentLintIssue): HTMLElement | null {
  const bloque = aviso.file && aviso.line ? bloqueEnLinea(raiz, aviso.file, aviso.line) : null;
  const dentro = (zona: HTMLElement, texto: string): HTMLElement[] => {
    const con = [...zona.querySelectorAll<HTMLElement>('p, li, td, th, h2, h3, h4, figcaption, aside, pre, mark, code')].filter((b) => (b.textContent ?? '').toLowerCase().includes(texto.toLowerCase()));
    return con.filter((b) => !con.some((otro) => otro !== b && b.contains(otro)));
  };
  const textos = candidatos(aviso.message);
  for (const t of textos) {
    const el = bloque && dentro(bloque, t)[0];
    if (el) return el;
  }
  // Fuera de su línea, un texto solo ubica el aviso si aparece una vez; si se repite, no se sabe cuál es.
  for (const t of textos) {
    const todos = dentro(raiz, t);
    if (todos.length === 1 || (todos.length > 1 && !bloque)) return todos[0];
  }
  if (bloque) return bloque;
  const ancla = /#([\w-]{2,})/.exec(aviso.message);
  return ancla ? raiz.querySelector<HTMLElement>(`[id="${CSS.escape(ancla[1])}"]`) : null;
}

/** La frase que rodea un `[por confirmar]`: es lo que distingue una pregunta de otra. */
export function contextoDe(marca: HTMLElement): string {
  const fila = marca.closest('tr');
  if (fila) return normalizar([...fila.children].map((c) => normalizar(c.textContent ?? '')).filter(Boolean).join(', '));
  const bloque = marca.closest<HTMLElement>('li, p, figcaption, h2, h3, h4') ?? marca.closest<HTMLElement>(`[${SOURCE_ATTR}]`) ?? marca;
  const antes = document.createRange();
  antes.setStart(bloque, 0);
  antes.setEndBefore(marca);
  const previo = normalizar(antes.toString());
  const resto = normalizar(bloque.textContent ?? '').slice(previo.length).trim();
  const corte = Math.max(previo.lastIndexOf('. '), previo.lastIndexOf('; '));
  let ini = corte >= 0 ? previo.slice(corte + 2) : previo;
  if (ini.length > 110) ini = `…${ini.slice(ini.indexOf(' ', ini.length - 110) + 1)}`;
  const fin = /^\[[^\]]*\][^.;]{0,40}[.;)]?/.exec(resto)?.[0] ?? marca.textContent ?? '';
  return `${ini} ${fin}`.trim();
}

const REGLAS_MARCA = new Set(['open-question', 'pending-verification', 'unresolved-marker']);
const esMarca = (a: DocumentLintIssue): boolean => REGLAS_MARCA.has(a.rule);

export interface Marca { clase: MarkerKind; /** La pregunta o lo que falta comprobar; vacío si la marca no lo dice. */ texto: string }
export function leerMarca(el: HTMLElement): Marca {
  const m = findBracketedMarkers(el.textContent ?? '')[0];
  return { clase: m?.kind ?? 'unclear', texto: m?.text ?? '' };
}

/** La respuesta abierta de una marca: una pregunta vale en todo el paquete; lo demás, solo en su línea. */
export function respuestaDe(el: HTMLElement, notas: ReviewItem[]): ReviewItem | undefined {
  const { clase, texto } = leerMarca(el);
  const abiertas = notas.filter((n) => n.kind === 'answer' && n.status === 'open');
  if (clase === 'question') return abiertas.find((n) => sameQuestion(n.prompt, texto));
  const o = origenDe(el);
  const vecinas = findBracketedMarkers(el.closest(`[${SOURCE_ATTR}]`)?.textContent ?? '').filter((m) => m.kind === 'question');
  return abiertas.find((n) => n.target.file === o?.file && n.target.line === o?.line && !vecinas.some((v) => sameQuestion(v.text, n.prompt)));
}

export const textoDeOrigen = (origen: DocumentGapOrigin): string =>
  origen.kind === 'delivery' ? textoFalta(origen.fields) : `Falta decidir: ${NOMBRE_PARTE[origen.part].toLowerCase()}`;

/** Todo lo señalado en la hoja, en el orden de lectura. */
export function reunirBanderas(raiz: HTMLElement, avisos: DocumentLintIssue[], notas: ReviewItem[], anclas: Map<string, Ancla>, respuestas: ReviewItem[] = notas): { banderas: Bandera[]; sinUbicar: DocumentLintIssue[] } {
  const banderas: Bandera[] = [];
  const sinUbicar: DocumentLintIssue[] = [];
  /** Marcas que son un dato o una decisión por completar: no se responden con una nota. */
  const completadas = new Set<HTMLElement>();
  avisos.forEach((a, i) => {
    const origen = a.origin;
    if (origen) {
      // La portada solo está en el Word y el PDF: se cuenta en la lista, no tiene lugar en la hoja.
      if (origen.kind === 'delivery' && origen.cover) return;
      const bloque = a.file && a.line ? bloqueEnLinea(raiz, a.file, a.line) : null;
      const marca = a.rule === 'open-question' ? [...(bloque?.querySelectorAll<HTMLElement>('mark.falta') ?? [])].find((m) => !completadas.has(m) && a.message.includes(leerMarca(m).texto)) : undefined;
      if (marca) completadas.add(marca);
      const el = marca ?? ubicar(raiz, a);
      if (el) banderas.push({ id: `a${i}`, tipo: 'falta', el, texto: textoDeOrigen(origen), hecha: false, aviso: a });
      return;
    }
    // La marca ya tiene su banderita: repetirla como aviso no agrega nada.
    if (esMarca(a) && a.file && a.line && bloqueEnLinea(raiz, a.file, a.line)?.querySelector('mark.falta')) return;
    const el = ubicar(raiz, a);
    if (el) banderas.push({ id: `a${i}`, tipo: 'aviso', el, texto: a.message, hecha: false, aviso: a });
    else sinUbicar.push(a);
  });
  raiz.querySelectorAll<HTMLElement>('mark.falta').forEach((el, i) => {
    if (!origenDe(el) || completadas.has(el)) return;
    const { clase, texto } = leerMarca(el);
    banderas.push({ id: `f${i}`, tipo: clase === 'question' ? 'falta' : 'aviso', el, texto: clase === 'question' ? texto : clase === 'verify' ? `Falta comprobar: ${texto}` : contextoDe(el), hecha: !!respuestaDe(el, respuestas) });
  });
  for (const n of notas) {
    const a = anclas.get(n.id);
    if (a && n.kind !== 'answer' && n.status === 'open') banderas.push({ id: n.id, tipo: 'nota', el: a.bloque, texto: n.prompt, hecha: false, nota: n });
  }
  banderas.sort((x, y) => (x.el === y.el ? 0 : x.el.compareDocumentPosition(y.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
  return { banderas, sinUbicar };
}

export interface BanderaTapa { tipo: TipoBandera; en: string; texto: string; ranura: number; cuantas: number }

const RANURAS = 22;
const PRIORIDAD: Record<TipoBandera, number> = { falta: 0, aviso: 1, nota: 2 };

/** Banderitas de la portada: la altura es el punto del documento donde está cada cosa. */
export function banderasDeTapa(f: FolioInfo, items: InboxItem[], notas: ReviewItem[]): BanderaTapa[] {
  if (f.content === 'template') return [];
  const total = f.sources.reduce((n, s) => n + s.lines, 0);
  if (!total) return [];
  const crudas: Array<{ tipo: TipoBandera; file: string | null; line: number | null; texto: string }> = [
    ...items.filter((i) => !i.reviewId && i.owner !== 'kit').flatMap((i) => (i.places ?? [i]).filter((p) => p.document === f.type).map((p) => ({ tipo: i.owner === 'human' ? 'falta' as const : 'aviso' as const, file: p.file, line: p.line, texto: i.title }))),
    ...f.dataMissing.flatMap((d) => d.places.map((p) => ({ tipo: 'falta' as const, file: p.file, line: p.line, texto: textoFalta([d.field]) }))),
    ...notas.filter((n) => n.target.document === f.type && n.status === 'open' && n.kind !== 'answer').map((n) => ({ tipo: 'nota' as const, file: n.target.file, line: n.target.line, texto: n.prompt })),
  ];
  const ranuras = new Map<number, BanderaTapa>();
  for (const c of crudas) {
    const k = f.sources.findIndex((s) => s.file === c.file);
    // Sin archivo es la portada: la banderita va arriba.
    if (c.file && (k < 0 || !c.line)) continue;
    const antes = f.sources.slice(0, Math.max(k, 0)).reduce((n, s) => n + s.lines, 0);
    const ranura = c.file ? Math.min(RANURAS - 1, Math.floor(((antes + c.line!) / total) * RANURAS)) : 0;
    const en = c.file ? `${c.file}:${c.line}` : '';
    const ya = ranuras.get(ranura);
    if (!ya) ranuras.set(ranura, { tipo: c.tipo, en, texto: c.texto, ranura, cuantas: 1 });
    else {
      ya.cuantas++;
      if (PRIORIDAD[c.tipo] < PRIORIDAD[ya.tipo]) Object.assign(ya, { tipo: c.tipo, en, texto: c.texto });
    }
  }
  return [...ranuras.values()].map((b) => ({ ...b, ranura: b.ranura / RANURAS }));
}

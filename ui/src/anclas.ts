import { SOURCE_ATTR, type ReviewItem } from '../../src/ui/contract';

/** Comentarios anclados: leer la selección de la hoja y ubicar de nuevo la cita de un comentario. */

export const MAX_CITA = 500;

export interface Origen {
  file: string;
  line: number;
}

/** Lo que el lector eligió en la hoja, listo para convertirse en el destino de un comentario. */
export interface Borrador {
  file: string;
  line: number;
  lineEnd: number;
  /** Texto elegido con los espacios colapsados, completo (puede pasar de MAX_CITA). */
  quote: string;
}

export interface Seleccion extends Borrador {
  /** Esquina inferior derecha de la selección, relativa al contenedor de la hoja. */
  x: number;
  y: number;
}

export const normalizar = (t: string): string => t.replace(/\s+/g, ' ').trim();

export function leerOrigen(valor: string | null | undefined): Origen | null {
  if (!valor) return null;
  const i = valor.lastIndexOf(':');
  if (i <= 0) return null;
  const line = Number(valor.slice(i + 1));
  return Number.isInteger(line) && line > 0 ? { file: valor.slice(0, i), line } : null;
}

export function origenDe(el: Element | null): Origen | null {
  return leerOrigen(el?.closest(`[${SOURCE_ATTR}]`)?.getAttribute(SOURCE_ATTR));
}

/** Primer y último nodo de texto con contenido realmente incluido en el rango. */
function extremos(rango: Range): { primero: Text; ultimo: Text } | null {
  const raiz = rango.commonAncestorContainer;
  const walker = document.createTreeWalker(raiz.nodeType === Node.TEXT_NODE ? (raiz.parentNode as Node) : raiz, NodeFilter.SHOW_TEXT);
  let primero: Text | null = null;
  let ultimo: Text | null = null;
  for (let n = walker.nextNode() as Text | null; n; n = walker.nextNode() as Text | null) {
    if (!rango.intersectsNode(n)) continue;
    const desde = n === rango.startContainer ? rango.startOffset : 0;
    const hasta = n === rango.endContainer ? rango.endOffset : n.data.length;
    if (!n.data.slice(desde, hasta).trim()) continue;
    primero ??= n;
    ultimo = n;
  }
  return primero && ultimo ? { primero, ultimo } : null;
}

/** Extiende la selección hasta los bordes de las palabras que tocó, para no citar media palabra. */
function ajustarAPalabras(sel: Selection): void {
  const r = sel.getRangeAt(0);
  const letra = /[\p{L}\p{N}]/u;
  let { startContainer: a, startOffset: i, endContainer: b, endOffset: j } = r;
  if (a instanceof Text) while (i > 0 && i < a.data.length && letra.test(a.data[i]) && letra.test(a.data[i - 1])) i--;
  if (b instanceof Text) while (j > 0 && j < b.data.length && letra.test(b.data[j - 1]) && letra.test(b.data[j])) j++;
  if (i !== r.startOffset || j !== r.endOffset) sel.setBaseAndExtent(a, i, b, j);
}

/** Selección actual dentro de `raiz` (la hoja del documento), o null si no hay un pasaje comentable. */
export function leerSeleccion(raiz: HTMLElement | null, contenedor: HTMLElement | null): Seleccion | null {
  const sel = window.getSelection();
  if (!raiz || !contenedor || !sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
  if (!raiz.contains(sel.getRangeAt(0).commonAncestorContainer)) return null;
  ajustarAPalabras(sel);
  const rango = sel.getRangeAt(0);
  const quote = normalizar(sel.toString());
  if (!quote) return null;
  const ext = extremos(rango);
  if (!ext) return null;
  const ini = origenDe(ext.primero.parentElement);
  const fin = origenDe(ext.ultimo.parentElement);
  if (!ini) return null;
  let lineEnd = ini.line;
  if (fin && fin.file === ini.file) lineEnd = Math.max(ini.line, fin.line);
  else {
    // La selección cruza archivos: se queda con el archivo de inicio y su última línea.
    for (const b of raiz.querySelectorAll(`[${SOURCE_ATTR}]`)) {
      const o = leerOrigen(b.getAttribute(SOURCE_ATTR));
      if (o && o.file === ini.file && o.line > lineEnd) lineEnd = o.line;
    }
  }
  const rects = rango.getClientRects();
  const ultimoRect = rects.length > 0 ? rects[rects.length - 1] : rango.getBoundingClientRect();
  const caja = contenedor.getBoundingClientRect();
  return { file: ini.file, line: ini.line, lineEnd, quote, x: ultimoRect.right - caja.left, y: ultimoRect.bottom - caja.top };
}

export const recortar = (t: string, max: number): string => (t.length > max ? `${t.slice(0, max).trimEnd()}…` : t);

/** Bloques de la hoja que cubren las líneas de un comentario (solo los más internos). */
export function bloquesDe(raiz: HTMLElement, target: ReviewItem['target']): HTMLElement[] {
  if (!target.file || !target.line) return [];
  const fin = target.lineEnd ?? target.line;
  const todos = [...raiz.querySelectorAll<HTMLElement>(`[${SOURCE_ATTR}]`)].filter((b) => {
    const o = leerOrigen(b.getAttribute(SOURCE_ATTR));
    return o && o.file === target.file && o.line >= (target.line as number) && o.line <= fin;
  });
  return todos.filter((b) => !todos.some((otro) => otro !== b && b.contains(otro)));
}

/** Busca la cita en el texto de los bloques (espacios colapsados, en orden) y devuelve su rango. */
export function rangoDeCita(bloques: HTMLElement[], cita: string): Range | null {
  const q = normalizar(cita);
  if (!q || bloques.length === 0) return null;
  const mapa: Array<{ nodo: Text; pos: number } | null> = [];
  let texto = '';
  let espacio = true; // evita un espacio inicial y los dobles
  const empujar = (c: string, nodo: Text | null, pos: number): void => {
    if (/\s/.test(c)) {
      if (espacio) return;
      texto += ' ';
      mapa.push(nodo ? { nodo, pos } : null);
      espacio = true;
    } else {
      texto += c;
      mapa.push(nodo ? { nodo, pos } : null);
      espacio = false;
    }
  };
  for (const b of bloques) {
    empujar(' ', null, 0);
    const walker = document.createTreeWalker(b, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode() as Text | null; n; n = walker.nextNode() as Text | null) {
      for (let i = 0; i < n.data.length; i++) empujar(n.data[i], n, i);
    }
  }
  const i = texto.indexOf(q);
  if (i < 0) return null;
  let ini = mapa[i];
  let fin = mapa[i + q.length - 1];
  for (let k = i; !ini && k < i + q.length; k++) ini = mapa[k];
  for (let k = i + q.length - 1; !fin && k >= i; k--) fin = mapa[k];
  if (!ini || !fin) return null;
  const rango = document.createRange();
  rango.setStart(ini.nodo, ini.pos);
  rango.setEnd(fin.nodo, fin.pos + 1);
  return rango;
}

export interface Ancla {
  bloque: HTMLElement;
  /** null cuando la cita ya no está en el texto: se marca el bloque entero. */
  rango: Range | null;
}

/** Ubica cada comentario en la hoja; los que no tienen bloque (archivo distinto, línea que ya no existe) quedan fuera. */
export function ubicarComentarios(raiz: HTMLElement, items: ReviewItem[]): Map<string, Ancla> {
  const salida = new Map<string, Ancla>();
  for (const it of items) {
    const bloques = bloquesDe(raiz, it.target);
    if (bloques.length === 0) continue;
    const rango = it.target.quote ? rangoDeCita(bloques, it.target.quote) : null;
    const bloque = rango ? (rango.startContainer.parentElement?.closest<HTMLElement>(`[${SOURCE_ATTR}]`) ?? bloques[0]) : bloques[0];
    salida.set(it.id, { bloque, rango });
  }
  return salida;
}

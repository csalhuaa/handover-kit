import { useEffect, useRef, useState } from 'preact/hooks';
import type { ReviewItem } from '../../src/ui/contract';
import { leerSeleccion, ubicarComentarios, type Ancla, type Borrador, type Seleccion } from './anclas';

type Resaltes = { set(name: string, h: unknown): void; delete(name: string): void };
const registro = (): Resaltes | null => (CSS as unknown as { highlights?: Resaltes }).highlights ?? null;
export const reducido = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const esEditable = (t: EventTarget | null): boolean => {
  const el = t as HTMLElement | null;
  return !!el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));
};

/** Selección vigente dentro de la hoja y atajo C para comentarla. */
export function useSeleccion(raiz: { current: HTMLElement | null }, contenedor: { current: HTMLElement | null }, alComentar: (b: Seleccion) => void) {
  const [sel, setSel] = useState<Seleccion | null>(null);
  const actual = useRef(sel);
  actual.current = sel;
  const comentar = useRef(alComentar);
  comentar.current = alComentar;

  useEffect(() => {
    const evaluar = (): void => setSel(leerSeleccion(raiz.current, contenedor.current));
    const alCambiar = (): void => {
      const s = window.getSelection();
      if (!s || s.isCollapsed) setSel(null);
    };
    const alSoltar = (e: Event): void => {
      if (esEditable(e.target)) return;
      // Con el teclado solo cuenta ampliar la selección (Mayús y flechas), no cualquier tecla suelta.
      if (e instanceof KeyboardEvent && !/^(Shift|Arrow|Home|End|Page)/.test(e.key)) return;
      evaluar();
    };
    const alTeclear = (e: KeyboardEvent): void => {
      if (e.key.toLowerCase() === 'c' && !e.ctrlKey && !e.metaKey && !e.altKey && !esEditable(e.target) && actual.current) {
        e.preventDefault();
        comentar.current(actual.current);
        setSel(null);
      }
    };
    document.addEventListener('mouseup', alSoltar);
    document.addEventListener('keyup', alSoltar);
    document.addEventListener('keydown', alTeclear);
    document.addEventListener('selectionchange', alCambiar);
    window.addEventListener('resize', alCambiar);
    return () => {
      document.removeEventListener('mouseup', alSoltar);
      document.removeEventListener('keyup', alSoltar);
      document.removeEventListener('keydown', alTeclear);
      document.removeEventListener('selectionchange', alCambiar);
      window.removeEventListener('resize', alCambiar);
    };
  }, []);

  return { sel, limpiar: () => setSel(null) };
}

/** Resalta un rango suelto (el pasaje que se está comentando) mientras el globo está abierto. */
export function resaltarBorrador(raiz: HTMLElement | null, b: Borrador | null): void {
  const reg = registro();
  reg?.delete('borrador');
  if (!raiz || !b) return;
  const H = (window as unknown as { Highlight?: new (...r: Range[]) => unknown }).Highlight;
  const a = ubicarComentarios(raiz, [{ id: '_', target: { document: null, sha256: null, ...b } } as ReviewItem]).get('_');
  if (reg && H && a?.rango) reg.set('borrador', new H(a.rango));
}

/** Marca en la hoja los pasajes comentados y devuelve dónde quedó cada uno. */
export function useResaltes(raiz: { current: HTMLElement | null }, items: ReviewItem[], clave: string): Map<string, Ancla> {
  const [anclas, setAnclas] = useState<Map<string, Ancla>>(new Map());
  useEffect(() => {
    const el = raiz.current;
    const reg = registro();
    const limpiar = (): void => {
      el?.querySelectorAll('.ancla-marca').forEach((x) => x.classList.remove('ancla-marca'));
      reg?.delete('ancla');
    };
    if (!el) {
      setAnclas(new Map());
      return;
    }
    const ubicadas = ubicarComentarios(el, items);
    const rangos: Range[] = [];
    for (const it of items) {
      const a = ubicadas.get(it.id);
      if (!a || it.status !== 'open') continue; // los resueltos se pueden visitar, pero no se marcan
      if (a.rango && reg) rangos.push(a.rango);
      else if (it.kind !== 'answer') a.bloque.classList.add('ancla-marca'); // la respuesta ya se ve en su [por confirmar]
    }
    const H = (window as unknown as { Highlight?: new (...r: Range[]) => unknown }).Highlight;
    if (reg && H && rangos.length > 0) reg.set('ancla', new H(...rangos));
    setAnclas(ubicadas);
    return limpiar;
  }, [clave]);
  return anclas;
}

/** Lleva la hoja a un bloque y lo deja marcado hasta que se elija otro. Con `directo` no hay recorrido animado. */
export function mostrar(el: HTMLElement, { enfocar = false, directo = false } = {}): void {
  document.querySelectorAll('.documento .resaltado').forEach((x) => x.classList.remove('resaltado'));
  void el.offsetWidth; // reinicia el destello aunque ya estuviera marcado: cada clic tiene respuesta
  el.classList.add('resaltado');
  const block = /^H\d$/.test(el.tagName) || el.getBoundingClientRect().height > window.innerHeight * 0.6 ? 'start' : 'center';
  const lejos = Math.abs(el.getBoundingClientRect().top) > window.innerHeight * 2;
  const salto = directo || lejos || reducido();
  el.scrollIntoView({ block, behavior: salto ? 'instant' : 'smooth' });
  // Las imágenes que cargan al llegar mueven el texto: si el destino quedó fuera, se corrige.
  window.setTimeout(() => {
    const r = el.getBoundingClientRect();
    if (el.isConnected && el.classList.contains('resaltado') && (r.bottom < 60 || r.top > window.innerHeight)) el.scrollIntoView({ block, behavior: 'instant' });
  }, 450);
  if (enfocar) {
    el.tabIndex = -1;
    el.focus({ preventScroll: true });
  }
}

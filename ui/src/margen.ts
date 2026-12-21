import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { useMedia } from './pendientes';

/**
 * Selección de una fila entre varias listas de una misma hoja (`[role="option"][data-id]`),
 * teclado y altura de la anotación al margen. Con la ventana angosta el margen se oculta y la nota va bajo la fila.
 */
export function useMargen(claves: string[]) {
  const [elegido, setElegido] = useState<string | null>(null);
  const hojaRef = useRef<HTMLElement>(null);
  const margenRef = useRef<HTMLElement>(null);
  const [top, setTop] = useState(0);
  const angosto = useMedia('(max-width: 1100px)');
  const actual = claves.find((c) => c === elegido) ?? claves[0] ?? null;

  const medir = (): void => {
    const hoja = hojaRef.current;
    const margen = margenRef.current;
    if (!hoja || !margen || !actual) return;
    const fila = hoja.querySelector<HTMLElement>(`[role="option"][data-id="${CSS.escape(actual)}"]`);
    if (!fila) return;
    setTop(Math.max(0, fila.getBoundingClientRect().top - margen.getBoundingClientRect().top - 6));
  };

  useLayoutEffect(medir, [actual, claves.join('|'), angosto]);
  useEffect(() => {
    const hoja = hojaRef.current;
    if (!hoja || typeof ResizeObserver === 'undefined') return;
    const o = new ResizeObserver(medir);
    o.observe(hoja);
    void document.fonts?.ready.then(medir);
    return () => o.disconnect();
  }, [actual]);

  const teclas = (e: KeyboardEvent): void => {
    if ((e.target as HTMLElement).getAttribute('role') !== 'option') return; // no robar flechas a los campos
    const filas = [...(hojaRef.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? [])];
    const i = filas.indexOf(e.target as HTMLElement);
    let destino = -1;
    if (e.key === 'ArrowDown') destino = Math.min(filas.length - 1, i + 1);
    else if (e.key === 'ArrowUp') destino = Math.max(0, i - 1);
    else if (e.key === 'Home') destino = 0;
    else if (e.key === 'End') destino = filas.length - 1;
    else if (e.key === 'Enter' || e.key === ' ') destino = i;
    if (destino < 0) return;
    e.preventDefault();
    filas[destino].focus();
    setElegido(filas[destino].dataset.id ?? null);
  };

  return { elegido: actual, elegir: setElegido, teclas, hojaRef, margenRef, top, angosto };
}

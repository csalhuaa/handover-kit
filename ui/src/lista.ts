import { useEffect, useRef, useState } from 'preact/hooks';

export function useMedia(consulta: string): boolean {
  const [coincide, setCoincide] = useState(() => window.matchMedia(consulta).matches);
  useEffect(() => {
    const m = window.matchMedia(consulta);
    const f = (): void => setCoincide(m.matches);
    f();
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, [consulta]);
  return coincide;
}

export const ANGOSTO = '(max-width: 1180px)';
export const MOVIL = '(max-width: 760px)';

/**
 * Selección de una fila entre las listas de una hoja (`[role="option"][data-id]`) y su teclado.
 * Con la ventana angosta no hay panel: el detalle va debajo de la fila elegida.
 */
export function useLista(claves: string[], { primera = true }: { primera?: boolean } = {}) {
  const [pedido, elegir] = useState<string | null>(null);
  const hojaRef = useRef<HTMLElement>(null);
  const angosto = useMedia(ANGOSTO);
  const existe = pedido !== null && claves.includes(pedido);
  const elegido = existe ? pedido : primera && !angosto ? (claves[0] ?? null) : null;
  const foco = elegido ?? claves[0] ?? null;

  const irA = (id: string): void => {
    elegir(id);
    requestAnimationFrame(() => {
      const el = hojaRef.current?.querySelector<HTMLElement>(`[role="option"][data-id="${CSS.escape(id)}"]`);
      el?.scrollIntoView({ block: 'nearest' });
    });
  };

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
    elegir(filas[destino].dataset.id ?? null);
  };

  /** Atributos comunes de una fila. */
  const fila = (id: string) => ({
    role: 'option' as const,
    'aria-selected': elegido === id,
    tabIndex: foco === id ? 0 : -1,
    'data-id': id,
    onClick: () => elegir(id),
  });

  return { elegido, elegir, irA, fila, teclas, hojaRef, angosto };
}

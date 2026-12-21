import { useEffect, useRef } from 'preact/hooks';
import type { PackageEvent } from '../../src/ui/contract';

type Area = Extract<PackageEvent, { type: 'changed' }>['areas'][number];
/** 'reconexion' avisa que se cortó y volvió la conexión: hay que releer todo. */
export type Aviso = PackageEvent | { type: 'reconexion' };

const oyentes = new Set<(a: Aviso) => void>();
let fuente: EventSource | null = null;
let cortada = false;

function abrir(): void {
  if (fuente) return;
  fuente = new EventSource('/api/events');
  fuente.onmessage = (ev: MessageEvent<string>) => {
    let msg: PackageEvent;
    try {
      msg = JSON.parse(ev.data) as PackageEvent;
    } catch {
      return;
    }
    oyentes.forEach((o) => o(msg));
  };
  fuente.onerror = () => {
    cortada = true; // EventSource reintenta solo
  };
  fuente.onopen = () => {
    if (cortada) {
      cortada = false;
      oyentes.forEach((o) => o({ type: 'reconexion' }));
    }
  };
}

/** Una sola conexión a /api/events compartida por todas las pantallas. */
export function suscribir(oyente: (a: Aviso) => void): () => void {
  oyentes.add(oyente);
  abrir();
  return () => {
    oyentes.delete(oyente);
    if (oyentes.size === 0 && fuente) {
      fuente.close();
      fuente = null;
    }
  };
}

/** Llama a `alCambiar` cuando el servidor avisa de cambios en alguna de las áreas, al terminar una acción o al reconectar. */
export function useCambios(areas: Area[], alCambiar: () => void): void {
  const ultimo = useRef(alCambiar);
  ultimo.current = alCambiar;
  const clave = areas.join(',');
  useEffect(
    () =>
      suscribir((msg) => {
        if (msg.type === 'reconexion' || (msg.type === 'action' && msg.state === 'finished')) ultimo.current();
        else if (msg.type === 'changed' && msg.areas.some((a) => areas.includes(a))) ultimo.current();
      }),
    [clave],
  );
}


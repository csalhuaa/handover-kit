import { createContext } from 'preact';
import { useCallback, useContext, useEffect, useRef, useState } from 'preact/hooks';
import type { InboxItem, PackageEvent, StateResponse } from '../../src/ui/contract';
import { ApiFailure, getInbox, getState } from './api';

export interface Datos {
  state: StateResponse | null;
  items: InboxItem[];
  error: string | null;
  cargando: boolean;
  recargar: () => void;
}

export const DatosCtx = createContext<Datos>({ state: null, items: [], error: null, cargando: true, recargar: () => {} });
export const useDatos = (): Datos => useContext(DatosCtx);

/** Estado y bandeja, con recarga cuando el servidor avisa de cambios en el paquete (GET /api/events). */
export function useCargaDatos(): Datos {
  const [state, setState] = useState<StateResponse | null>(null);
  const [items, setItems] = useState<InboxItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);
  const pedido = useRef(0);

  const recargar = useCallback(() => {
    const n = ++pedido.current;
    Promise.all([getState(), getInbox()])
      .then(([s, i]) => {
        if (n !== pedido.current) return; // llegó una respuesta más nueva
        setState(s);
        setItems(i.items);
        setError(null);
      })
      .catch((e: unknown) => {
        if (n === pedido.current) setError(e instanceof ApiFailure ? e.message : 'No se pudo leer el expediente. Vuelve a intentarlo.');
      })
      .finally(() => {
        if (n === pedido.current) setCargando(false);
      });
  }, []);

  useEffect(() => {
    recargar();
    const fuente = new EventSource('/api/events');
    let cortada = false;
    fuente.onmessage = (ev: MessageEvent<string>) => {
      let msg: PackageEvent;
      try {
        msg = JSON.parse(ev.data) as PackageEvent;
      } catch {
        return;
      }
      if (msg.type === 'action' && msg.state === 'finished') recargar();
      if (msg.type === 'changed' && msg.areas.some((a) => a === 'state' || a === 'inbox' || a === 'review')) recargar();
    };
    fuente.onerror = () => {
      cortada = true; // EventSource reintenta solo
    };
    fuente.onopen = () => {
      if (cortada) {
        cortada = false;
        recargar();
      }
    };
    return () => fuente.close();
  }, [recargar]);

  return { state, items, error, cargando, recargar };
}

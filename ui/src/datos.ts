import { createContext } from 'preact';
import { useCallback, useContext, useEffect, useRef, useState } from 'preact/hooks';
import type { InboxItem, StateResponse } from '../../src/ui/contract';
import { ApiFailure, getInbox, getState } from './api';
import { suscribir } from './eventos';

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
    return suscribir((msg) => {
      if (msg.type === 'reconexion' || (msg.type === 'action' && msg.state === 'finished')) recargar();
      else if (msg.type === 'changed' && msg.areas.some((a) => a === 'state' || a === 'inbox' || a === 'review')) recargar();
    });
  }, [recargar]);

  return { state, items, error, cargando, recargar };
}

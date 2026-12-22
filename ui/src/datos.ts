import { createContext } from 'preact';
import { useCallback, useContext, useEffect, useRef, useState } from 'preact/hooks';
import type { InboxItem, ReviewItem, SetupResponse, StateResponse } from '../../src/ui/contract';
import { ApiFailure, getInbox, getReviews, getState } from './api';
import { suscribir } from './eventos';

export interface Datos {
  state: StateResponse | null;
  items: InboxItem[];
  /** Respuestas, comentarios y pedidos de cambio de todo el paquete. */
  notas: ReviewItem[];
  notasEtag: string | null;
  setup: SetupResponse | null;
  error: string | null;
  cargando: boolean;
  recargar: () => void;
}

export const DatosCtx = createContext<Datos>({ state: null, items: [], notas: [], notasEtag: null, setup: null, error: null, cargando: true, recargar: () => {} });
export const useDatos = (): Datos => useContext(DatosCtx);

/** Estado y bandeja, con recarga cuando el servidor avisa de cambios en el paquete (GET /api/events). */
export function useCargaDatos(setup: SetupResponse | null): Datos {
  const [state, setState] = useState<StateResponse | null>(null);
  const [items, setItems] = useState<InboxItem[]>([]);
  const [revision, setRevision] = useState<{ items: ReviewItem[]; etag: string | null }>({ items: [], etag: null });
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);
  const pedido = useRef({ state: 0, inbox: 0 });

  // Una sola lectura para todas las pantallas. El estado (el sello) y la bandeja llegan por separado: el sello no espera a la bandeja.
  const recargar = useCallback(() => {
    const falla = (e: unknown): string => (e instanceof ApiFailure ? e.message : 'No se pudo leer el expediente. Vuelve a intentarlo.');
    const n = ++pedido.current.state;
    getState()
      .then((s) => {
        if (n !== pedido.current.state) return; // llegó una respuesta más nueva
        setState(s);
        setError(null);
      })
      .catch((e: unknown) => {
        if (n === pedido.current.state) setError(falla(e));
      })
      .finally(() => {
        if (n === pedido.current.state) setCargando(false);
      });
    const m = ++pedido.current.inbox;
    getInbox()
      .then((i) => {
        if (m === pedido.current.inbox) setItems(i.items);
      })
      .catch((e: unknown) => {
        if (m === pedido.current.inbox) setError(falla(e));
      });
    getReviews()
      .then((r) => {
        if (m === pedido.current.inbox) setRevision(r);
      })
      .catch(() => {}); // el aviso de error ya sale de la bandeja
  }, []);

  useEffect(() => {
    recargar();
    return suscribir((msg) => {
      if (msg.type === 'reconexion' || (msg.type === 'action' && msg.state === 'finished')) recargar();
      else if (msg.type === 'changed' && msg.areas.some((a) => a === 'state' || a === 'inbox' || a === 'review' || a === 'acceptance')) recargar();
    });
  }, [recargar]);

  return { state, items, notas: revision.items, notasEtag: revision.etag, setup, error, cargando, recargar };
}

import { useEffect, useState } from 'preact/hooks';
import type { ActionEvent, InboxItem } from '../../src/ui/contract';
import { ApiFailure, postAction } from './api';

export interface Ejecucion {
  itemId: string;
  label: string;
  estado: 'corriendo' | 'ok' | 'fallo' | 'error';
  salida: string;
  codigo: number | null;
  mensaje: string | null;
}

const ejecuciones = new Map<string, Ejecucion>();
const oyentes = new Set<() => void>();
let ultima: Ejecucion | null = null;

const avisar = (): void => oyentes.forEach((o) => o());

function poner(e: Ejecucion): void {
  ejecuciones.set(e.itemId, e);
  avisar();
}

/** La ejecución de un pendiente del kit, para mostrar su salida donde esté el botón. */
export function useEjecucion(itemId: string): Ejecucion | undefined {
  const [, repintar] = useState(0);
  useEffect(() => {
    const o = (): void => repintar((n) => n + 1);
    oyentes.add(o);
    return () => void oyentes.delete(o);
  }, []);
  return ejecuciones.get(itemId);
}

export function useUltimaEjecucion(): [Ejecucion | null, () => void] {
  const [, repintar] = useState(0);
  useEffect(() => {
    const o = (): void => repintar((n) => n + 1);
    oyentes.add(o);
    return () => void oyentes.delete(o);
  }, []);
  return [
    ultima,
    () => {
      ultima = null;
      avisar();
    },
  ];
}

/** Lanza la acción del kit y sigue su salida en vivo; `alTerminar` vuelve a pedir el estado. */
export async function lanzar(item: InboxItem, alTerminar: () => void): Promise<void> {
  const action = item.action;
  if (!action || ejecuciones.get(item.id)?.estado === 'corriendo') return;
  const base: Ejecucion = { itemId: item.id, label: action.label, estado: 'corriendo', salida: '', codigo: null, mensaje: null };
  poner(base);
  let runId: string;
  try {
    runId = (await postAction(action.name, action.args)).runId;
  } catch (e) {
    const mensaje = e instanceof ApiFailure ? e.message : 'No se pudo iniciar la acción. Vuelve a intentarlo.';
    poner({ ...base, estado: 'error', mensaje });
    return;
  }
  let salida = '';
  const fuente = new EventSource(`/api/actions/${encodeURIComponent(runId)}/stream`);
  let terminada = false;
  fuente.onmessage = (ev: MessageEvent<string>) => {
    const msg = JSON.parse(ev.data) as ActionEvent;
    if (msg.type === 'output') {
      salida += msg.text;
      poner({ ...base, salida });
    } else {
      terminada = true;
      fuente.close();
      const ok = msg.code === 0;
      const fin: Ejecucion = { ...base, estado: ok ? 'ok' : 'fallo', salida, codigo: msg.code, mensaje: null };
      poner(fin);
      ultima = fin;
      avisar();
      alTerminar();
    }
  };
  fuente.onerror = () => {
    if (terminada) return;
    fuente.close();
    poner({ ...base, estado: 'error', salida, mensaje: 'Se cortó la conexión con la salida. Revisa la terminal de `handover ui` y vuelve a intentarlo.' });
  };
}

import { useEffect, useState } from 'preact/hooks';
import type { ActionEvent, KitAction } from '../../src/ui/contract';
import { ApiFailure, postAction } from './api';

export interface Ejecucion {
  accion: KitAction;
  estado: 'corriendo' | 'ok' | 'fallo' | 'error';
  salida: string;
  codigo: number | null;
  mensaje: string | null;
}

// El servidor corre una acción a la vez: hay una sola ejecución que seguir, en cualquier pantalla.
let actual: Ejecucion | null = null;
const oyentes = new Set<() => void>();

function poner(e: Ejecucion | null): void {
  actual = e;
  oyentes.forEach((o) => o());
}

export function useEjecucion(): { ejecucion: Ejecucion | null; ocupado: boolean; cerrar: () => void } {
  const [, repintar] = useState(0);
  useEffect(() => {
    const o = (): void => repintar((n) => n + 1);
    oyentes.add(o);
    return () => void oyentes.delete(o);
  }, []);
  return { ejecucion: actual, ocupado: actual?.estado === 'corriendo', cerrar: () => poner(null) };
}

export const esEsta = (e: Ejecucion | null, a: KitAction): boolean => !!e && e.accion.name === a.name && e.accion.args.join(' ') === a.args.join(' ');

export const compilar = (tipo: string | null, titulo?: string): KitAction => (tipo ? { name: 'build', args: [tipo], label: `Compilar ${titulo ?? tipo}` } : { name: 'build', args: ['--all'], label: 'Compilar todo' });

export const comando = (a: KitAction): string => ['handover', a.name === 'extract-facts' ? 'extract facts' : a.name, ...a.args].join(' ');

/** Lanza la acción del kit y sigue su salida en vivo. Devuelve si terminó bien. */
export function lanzar(accion: KitAction, alTerminar: () => void): Promise<boolean> {
  if (actual?.estado === 'corriendo') return Promise.resolve(false);
  const base: Ejecucion = { accion, estado: 'corriendo', salida: '', codigo: null, mensaje: null };
  poner(base);
  return new Promise((resolver) => {
    const fin = (e: Ejecucion): void => {
      poner(e);
      if (e.estado !== 'error') alTerminar();
      resolver(e.estado === 'ok');
    };
    postAction(accion.name, accion.args)
      .then(({ runId }) => {
        let salida = '';
        let terminada = false;
        const fuente = new EventSource(`/api/actions/${encodeURIComponent(runId)}/stream`);
        fuente.onmessage = (ev: MessageEvent<string>) => {
          const msg = JSON.parse(ev.data) as ActionEvent;
          if (msg.type === 'output') {
            salida += msg.text;
            poner({ ...base, salida });
            return;
          }
          terminada = true;
          fuente.close();
          fin({ ...base, estado: msg.code === 0 ? 'ok' : 'fallo', salida, codigo: msg.code });
        };
        fuente.onerror = () => {
          if (terminada) return;
          fuente.close();
          fin({ ...base, estado: 'error', salida, mensaje: 'Se cortó la conexión con la salida. Revisa la terminal de `handover ui` y vuelve a intentarlo.' });
        };
      })
      .catch((e: unknown) => fin({ ...base, estado: 'error', mensaje: e instanceof ApiFailure ? e.message : 'No se pudo iniciar la acción. Vuelve a intentarlo.' }));
  });
}

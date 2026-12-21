import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { PackageEvent } from '../../src/ui/contract';
import { ApiFailure } from './api';
import { useCambios } from './eventos';

type Area = Extract<PackageEvent, { type: 'changed' }>['areas'][number];

export interface Recurso<T> {
  datos: T | null;
  error: string | null;
  cargando: boolean;
  recargar: () => void;
}

/** Carga un recurso de la API y lo vuelve a pedir cuando el servidor avisa de cambios en sus áreas. */
export function useRecurso<T>(cargar: () => Promise<T>, areas: Area[], deps: unknown[] = []): Recurso<T> {
  const [datos, setDatos] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);
  const pedido = useRef(0);
  const ultimo = useRef(cargar);
  ultimo.current = cargar;

  const recargar = useCallback(() => {
    const n = ++pedido.current;
    ultimo.current()
      .then((d) => {
        if (n !== pedido.current) return;
        setDatos(d);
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
    setCargando(true);
    recargar();
  }, [recargar, ...deps]);
  useCambios(areas, recargar);
  return { datos, error, cargando, recargar };
}

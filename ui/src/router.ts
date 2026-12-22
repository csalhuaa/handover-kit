import { useEffect, useState } from 'preact/hooks';

export type Vista = 'mesa' | 'bandeja' | 'hallazgos' | 'datos' | 'evidencia' | 'acta' | 'expediente' | 'herramientas' | 'ficha' | 'decisiones';
const VISTAS: readonly Vista[] = ['mesa', 'bandeja', 'hallazgos', 'datos', 'evidencia', 'acta', 'expediente', 'herramientas', 'ficha', 'decisiones'];

export interface Ruta {
  vista: Vista;
  params: URLSearchParams;
}

export function leerRuta(hash = window.location.hash): Ruta {
  const [ruta, query = ''] = hash.replace(/^#\/?/, '').split('?');
  const vista = (VISTAS as readonly string[]).includes(ruta) ? (ruta as Vista) : 'mesa';
  return { vista, params: new URLSearchParams(query) };
}

const CAMBIO = 'handover:ruta';

/** Cambia la ruta sin duplicar el historial cuando solo cambian los filtros. */
export function irA(vista: Vista, params: Record<string, string> = {}, reemplazar = false): void {
  const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== ''));
  const hash = `#/${vista}${q.size ? `?${q}` : ''}`;
  if (reemplazar) history.replaceState(null, '', hash);
  else window.location.hash = hash;
  window.dispatchEvent(new Event(CAMBIO));
}

export function useRuta(): Ruta {
  const [ruta, setRuta] = useState<Ruta>(leerRuta);
  useEffect(() => {
    const alCambiar = (): void => setRuta(leerRuta());
    window.addEventListener('hashchange', alCambiar);
    window.addEventListener(CAMBIO, alCambiar);
    return () => {
      window.removeEventListener('hashchange', alCambiar);
      window.removeEventListener(CAMBIO, alCambiar);
    };
  }, []);
  return ruta;
}

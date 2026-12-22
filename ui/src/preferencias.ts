import { useCallback, useState } from 'preact/hooks';

const clave = (k: string): string => `handover.${k}`;

export function leerPreferencia<T>(k: string, inicial: T): T {
  try {
    const v = localStorage.getItem(clave(k));
    return v === null ? inicial : (JSON.parse(v) as T);
  } catch {
    return inicial;
  }
}

/** Un ajuste de la interfaz que se recuerda en este navegador (anchos, paneles plegados, tema). */
export function usePreferencia<T>(k: string, inicial: T): [T, (v: T) => void] {
  const [valor, setValor] = useState<T>(() => leerPreferencia(k, inicial));
  const guardar = useCallback((v: T) => {
    setValor(v);
    try {
      localStorage.setItem(clave(k), JSON.stringify(v));
    } catch {
      /* sin almacenamiento: vale solo para esta visita */
    }
  }, [k]);
  return [valor, guardar];
}

export type Tema = 'sistema' | 'claro' | 'oscuro';

export function aplicarTema(t: Tema): void {
  document.documentElement.style.colorScheme = t === 'claro' ? 'light' : t === 'oscuro' ? 'dark' : 'light dark';
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m) => {
    const oscuro = t === 'sistema' ? m.media.includes('dark') : t === 'oscuro';
    m.content = oscuro ? '#14171B' : '#E6E9ED';
  });
}

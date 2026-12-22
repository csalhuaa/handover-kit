import type { ComponentChildren } from 'preact';
import { useRef, useState } from 'preact/hooks';
import { usePreferencia } from './preferencias';

interface Limites { inicial: number; min: number; max: number }

/** Ancho recordado de un panel y su tirador: se arrastra, se mueve con las flechas y vuelve a su medida con doble clic. */
export function useAncho(id: string, lado: 'izq' | 'der', { inicial, min, max }: Limites) {
  const [guardado, guardar] = usePreferencia<number>(`ancho.${id}`, inicial);
  const [vivo, setVivo] = useState<number | null>(null);
  const arranque = useRef<{ x: number; ancho: number } | null>(null);
  const acotar = (n: number): number => Math.round(Math.min(max, Math.max(min, n)));
  const ancho = acotar(vivo ?? guardado);
  const signo = lado === 'izq' ? 1 : -1;

  const soltar = (): void => {
    if (!arranque.current) return;
    arranque.current = null;
    if (vivo !== null) guardar(acotar(vivo));
    setVivo(null);
  };

  const tirador = (
    <div
      class={`tirador ${lado} ${vivo !== null ? 'activo' : ''}`}
      role="separator"
      aria-orientation="vertical"
      aria-label={lado === 'izq' ? 'Ancho de la barra lateral' : 'Ancho del panel'}
      aria-valuenow={ancho}
      aria-valuemin={min}
      aria-valuemax={max}
      tabIndex={0}
      title="Arrastra para cambiar el ancho. Doble clic para volver a la medida inicial."
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        arranque.current = { x: e.clientX, ancho };
        setVivo(ancho);
      }}
      onPointerMove={(e) => {
        if (arranque.current) setVivo(acotar(arranque.current.ancho + signo * (e.clientX - arranque.current.x)));
      }}
      onPointerUp={soltar}
      onPointerCancel={soltar}
      onDblClick={() => guardar(inicial)}
      onKeyDown={(e) => {
        const paso = e.shiftKey ? 64 : 16;
        const d = e.key === 'ArrowRight' ? paso : e.key === 'ArrowLeft' ? -paso : 0;
        if (d) guardar(acotar(ancho + signo * d));
        else if (e.key === 'Home') guardar(min);
        else if (e.key === 'End') guardar(max);
        else return;
        e.preventDefault();
      }}
    />
  );
  return { ancho, tirador, arrastrando: vivo !== null };
}

/** Panel de detalle a la derecha: solo ocupa sitio cuando hay algo que mostrar. */
export function Panel({ id, etiqueta, children, inicial = 380, min = 280, max = 720 }: { id: string; etiqueta: string; children: ComponentChildren } & Partial<Limites>) {
  const { ancho, tirador } = useAncho(id, 'der', { inicial, min, max });
  return (
    <aside class="panel" aria-label={etiqueta} style={{ width: `${ancho}px` }}>
      {tirador}
      <div class="panel-cuerpo">{children}</div>
    </aside>
  );
}

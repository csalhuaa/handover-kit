import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';

export interface Punto { x: number; y: number }

/** Globo pequeño junto a un punto de la hoja (coordenadas del contenedor). Se cierra con Escape o al pulsar fuera. */
export function Globo({ en, etiqueta, alCerrar, children }: { en: Punto; etiqueta: string; alCerrar: () => void; children: ComponentChildren }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const cerrar = useRef(alCerrar);
  cerrar.current = alCerrar;

  useLayoutEffect(() => {
    const el = ref.current;
    const padre = el?.offsetParent as HTMLElement | null;
    if (!el || !padre) return;
    setPos({ left: Math.max(8, Math.min(en.x - 24, padre.clientWidth - el.offsetWidth - 8)), top: en.y + 8 });
  }, [en.x, en.y]);
  useEffect(() => {
    if (pos) ref.current?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }, [pos?.top]);
  useEffect(() => {
    const fuera = (e: PointerEvent): void => {
      const el = ref.current;
      // Con algo escrito no se pierde por un clic fuera: se cierra con Escape o Cancelar.
      const escrito = [...(el?.querySelectorAll('textarea, input') ?? [])].some((c) => (c as HTMLTextAreaElement).value.trim());
      if (el && !el.contains(e.target as Node) && !escrito) cerrar.current();
    };
    document.addEventListener('pointerdown', fuera, true);
    return () => document.removeEventListener('pointerdown', fuera, true);
  }, []);

  return (
    <div
      ref={ref}
      class="globo"
      role="dialog"
      aria-label={etiqueta}
      style={pos ? { left: `${pos.left}px`, top: `${pos.top}px` } : { visibility: 'hidden', left: '0px', top: `${en.y}px` }}
      onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); alCerrar(); } }}
    >
      {children}
    </div>
  );
}

/** Campo corto que crece con el texto; Ctrl+Intro envía. */
export function CampoNota({ etiqueta, ayuda, enviar, boton, alCancelar, enfocar = true, rapidas = [] }: { etiqueta: string; ayuda?: ComponentChildren; enviar: (texto: string) => Promise<string | null>; boton: string; alCancelar?: () => void; enfocar?: boolean; rapidas?: readonly string[] }) {
  const [texto, setTexto] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const campo = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (enfocar) campo.current?.focus({ preventScroll: true });
  }, []);
  const mandar = async (directa = texto): Promise<void> => {
    const t = directa.trim();
    if (!t || ocupado) return;
    setOcupado(true);
    setError(null);
    const fallo = await enviar(t);
    setOcupado(false);
    if (fallo) setError(fallo);
    else setTexto('');
  };
  return (
    <form class="campo-nota" onSubmit={(e) => { e.preventDefault(); void mandar(); }}>
      <textarea
        ref={campo}
        rows={2}
        aria-label={etiqueta}
        placeholder={etiqueta}
        value={texto}
        disabled={ocupado}
        onInput={(e) => setTexto(e.currentTarget.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void mandar(); } }}
      />
      {rapidas.length > 0 && (
        <div class="rapidas" role="group" aria-label="Respuestas rápidas">
          {rapidas.map((r) => <button key={r} type="button" disabled={ocupado || !!texto.trim()} onClick={() => void mandar(r)}>{r}</button>)}
        </div>
      )}
      {error && <p class="mal" role="alert">{error}</p>}
      <div class="campo-pie">
        {ayuda && <span class="ayuda">{ayuda}</span>}
        {alCancelar && <button class="boton plano" type="button" onClick={alCancelar} disabled={ocupado}>Cancelar</button>}
        <button class="boton" type="submit" disabled={ocupado || !texto.trim()}>{ocupado ? 'Guardando…' : boton}</button>
      </div>
    </form>
  );
}

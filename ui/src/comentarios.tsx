import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { ReviewItem } from '../../src/ui/contract';
import { ApiFailure, postReview } from './api';
import { leerSeleccion, MAX_CITA, recortar, ubicarComentarios, type Ancla, type Borrador, type Seleccion } from './anclas';
import { rutaCorta } from './format';

type Resaltes = { set(name: string, h: unknown): void; delete(name: string): void };
const registro = (): Resaltes | null => (CSS as unknown as { highlights?: Resaltes }).highlights ?? null;
const reducido = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Comentarios anclados a este documento, abiertos y resueltos (los descartados no se muestran). */
export function comentariosDe(items: ReviewItem[] | null, tipo: string): ReviewItem[] {
  return (items ?? []).filter((r) => r.kind === 'comment' && r.target.document === tipo && (r.status === 'open' || r.status === 'resolved'));
}

const esEditable = (t: EventTarget | null): boolean => {
  const el = t as HTMLElement | null;
  return !!el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));
};

/** Selección vigente dentro de la hoja y atajo C para comentarla. */
export function useSeleccion(raiz: { current: HTMLElement | null }, contenedor: { current: HTMLElement | null }, alComentar: (b: Borrador) => void) {
  const [sel, setSel] = useState<Seleccion | null>(null);
  const actual = useRef(sel);
  actual.current = sel;
  const comentar = useRef(alComentar);
  comentar.current = alComentar;

  useEffect(() => {
    const evaluar = (): void => setSel(leerSeleccion(raiz.current, contenedor.current));
    const alCambiar = (): void => {
      const s = window.getSelection();
      if (!s || s.isCollapsed) setSel(null);
    };
    const alSoltar = (e: Event): void => {
      if (esEditable(e.target)) return;
      // Con el teclado solo cuenta ampliar la selección (Mayús y flechas), no cualquier tecla suelta.
      if (e instanceof KeyboardEvent && !/^(Shift|Arrow|Home|End|Page)/.test(e.key)) return;
      evaluar();
    };
    const alTeclear = (e: KeyboardEvent): void => {
      if (e.key.toLowerCase() === 'c' && !e.ctrlKey && !e.metaKey && !e.altKey && !esEditable(e.target) && actual.current) {
        e.preventDefault();
        comentar.current(actual.current);
        setSel(null);
      }
    };
    document.addEventListener('mouseup', alSoltar);
    document.addEventListener('keyup', alSoltar);
    document.addEventListener('keydown', alTeclear);
    document.addEventListener('selectionchange', alCambiar);
    window.addEventListener('resize', alCambiar);
    return () => {
      document.removeEventListener('mouseup', alSoltar);
      document.removeEventListener('keyup', alSoltar);
      document.removeEventListener('keydown', alTeclear);
      document.removeEventListener('selectionchange', alCambiar);
      window.removeEventListener('resize', alCambiar);
    };
  }, []);

  return { sel, limpiar: () => setSel(null) };
}

/** El botón junto al final de la selección. Va en posición absoluta: no mueve nada de la hoja. */
export function BotonComentar({ sel, alPulsar }: { sel: Seleccion; alPulsar: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [izq, setIzq] = useState(sel.x + 6);
  useLayoutEffect(() => {
    const ancho = ref.current?.offsetWidth ?? 0;
    const max = (ref.current?.offsetParent as HTMLElement | null)?.clientWidth ?? Infinity;
    setIzq(Math.max(0, Math.min(sel.x + 6, max - ancho)));
  }, [sel.x]);
  return (
    <>
      <button
        ref={ref}
        type="button"
        class="boton comentar-sel"
        style={{ left: `${izq}px`, top: `${sel.y + 6}px` }}
        aria-keyshortcuts="C"
        // Pulsar el botón no debe soltar la selección: ya está capturada, pero así se ve hasta que se abre el formulario.
        onMouseDown={(e) => e.preventDefault()}
        onClick={alPulsar}
      >
        Comentar
      </button>
      <p class="sr" role="status">Pulsa C para comentar el texto elegido.</p>
    </>
  );
}

/** Formulario corto en el margen para el pasaje elegido. */
export function FormComentario({ borrador, tipo, alCerrar, alGuardar }: { borrador: Borrador; tipo: string; alCerrar: () => void; alGuardar: (r: ReviewItem) => void }) {
  const [texto, setTexto] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const campo = useRef<HTMLTextAreaElement>(null);
  const larga = borrador.quote.length > MAX_CITA;

  useEffect(() => {
    campo.current?.focus();
  }, []);

  const guardar = async (ev: Event): Promise<void> => {
    ev.preventDefault();
    const prompt = texto.trim();
    if (!prompt || larga) return;
    setGuardando(true);
    setError(null);
    try {
      const r = await postReview({
        kind: 'comment',
        target: { document: tipo, file: borrador.file, line: borrador.line, lineEnd: borrador.lineEnd, quote: borrador.quote, sha256: null },
        prompt,
      });
      alGuardar(r);
    } catch (e) {
      setError(e instanceof ApiFailure ? `${e.message} No se guardó tu comentario; vuelve a intentarlo.` : 'No se guardó tu comentario. Vuelve a intentarlo.');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <form class="comentar editor" aria-label="Comentar el pasaje" onSubmit={guardar} onKeyDown={(e) => { if (e.key === 'Escape') alCerrar(); }}>
      <h2>Comentar el pasaje</h2>
      <p class="ref"><code>{rutaCorta(borrador.file)}:{borrador.line}{borrador.lineEnd > borrador.line ? `-${borrador.lineEnd}` : ''}</code></p>
      <blockquote class="cita">{recortar(borrador.quote, MAX_CITA)}</blockquote>
      {larga ? (
        <p class="ayuda aviso-error" role="alert">La selección tiene {borrador.quote.length} caracteres y el máximo es {MAX_CITA}. Elige un pasaje más corto para comentarlo.</p>
      ) : (
        <>
          <label for="comentario-texto">Tu comentario</label>
          <textarea id="comentario-texto" ref={campo} rows={4} value={texto} onInput={(e) => setTexto((e.target as HTMLTextAreaElement).value)} disabled={guardando} />
        </>
      )}
      {error && <p class="ayuda aviso-error" role="alert">{error}</p>}
      <div class="acciones-form">
        {!larga && <button class="boton" type="submit" disabled={guardando || !texto.trim()}>{guardando ? 'Guardando…' : 'Guardar comentario'}</button>}
        <button class="boton sec" type="button" onClick={alCerrar} disabled={guardando}>Cancelar</button>
      </div>
    </form>
  );
}

/** Subraya en la hoja los pasajes de los comentarios abiertos y devuelve dónde quedó cada uno. */
export function useResaltes(raiz: { current: HTMLElement | null }, items: ReviewItem[], clave: string): { anclas: Map<string, Ancla> } {
  const [anclas, setAnclas] = useState<Map<string, Ancla>>(new Map());
  useEffect(() => {
    const el = raiz.current;
    const reg = registro();
    const limpiar = (): void => {
      el?.querySelectorAll('.ancla-marca').forEach((x) => x.classList.remove('ancla-marca'));
      reg?.delete('ancla');
    };
    if (!el) {
      setAnclas(new Map());
      return;
    }
    const ubicadas = ubicarComentarios(el, items);
    const rangos: Range[] = [];
    for (const it of items) {
      const a = ubicadas.get(it.id);
      if (!a || it.status !== 'open') continue; // los resueltos se pueden visitar, pero no se subrayan
      if (a.rango && reg) rangos.push(a.rango);
      else a.bloque.classList.add('ancla-marca');
    }
    const H = (window as unknown as { Highlight?: new (...r: Range[]) => unknown }).Highlight;
    if (reg && H && rangos.length > 0) reg.set('ancla', new H(...rangos));
    setAnclas(ubicadas);
    return limpiar;
  }, [clave, raiz.current]);
  return { anclas };
}

/** Lleva la hoja al pasaje del comentario y deja el foco en su bloque. */
export function irAlPasaje(a: Ancla): void {
  document.querySelectorAll('.documento .resaltado').forEach((x) => x.classList.remove('resaltado'));
  a.bloque.classList.add('resaltado');
  a.bloque.tabIndex = -1;
  a.bloque.scrollIntoView({ block: 'center', behavior: reducido() ? 'auto' : 'smooth' });
  a.bloque.focus({ preventScroll: true });
}

function Comentario({ r, ancla, alElegir }: { r: ReviewItem; ancla: Ancla | undefined; alElegir: () => void }) {
  const cita = r.target.quote ? recortar(r.target.quote, 90) : null;
  return (
    <li class={`comentario ${r.status} ${r.outdated ? 'cambio' : ''}`}>
      <button type="button" onClick={alElegir}>
        {cita && <span class="comentario-cita">{cita}</span>}
        <span class="comentario-texto">{r.prompt}</span>
        {r.status === 'open' && (
          <span class="comentario-estado">
            {r.outdated ? 'El texto cambió desde el comentario' : 'Abierto'}
            {!ancla && !r.outdated ? '. No se encontró el pasaje en la hoja' : ''}
          </span>
        )}
        {r.status === 'resolved' && r.resolution && <span class="comentario-estado ok">Resuelto. {r.resolution}</span>}
        {r.status === 'resolved' && !r.resolution && <span class="comentario-estado ok">Resuelto</span>}
      </button>
    </li>
  );
}

/** «Comentarios» del margen: abiertos primero y, plegados, los resueltos. */
export function ListaComentarios({ items, anclas, error, alElegir }: { items: ReviewItem[]; anclas: Map<string, Ancla>; error: string | null; alElegir: (r: ReviewItem) => void }) {
  const abiertos = items.filter((r) => r.status === 'open');
  const resueltos = items.filter((r) => r.status === 'resolved');
  return (
    <>
      <h2>Comentarios<span class="n-grupo">{abiertos.length}</span></h2>
      {error && <p class="ayuda aviso-error">No se pudieron leer los comentarios. Se volverán a pedir cuando cambie el expediente.</p>}
      {!error && items.length === 0 && <p class="ayuda">Elige un texto de la hoja y pulsa «Comentar» (o la tecla C) para dejar una nota al agente sobre ese pasaje.</p>}
      {!error && items.length > 0 && abiertos.length === 0 && <p class="ayuda">No hay comentarios abiertos en este documento.</p>}
      {abiertos.length > 0 && (
        <ul class="comentarios">
          {abiertos.map((r) => <Comentario key={r.id} r={r} ancla={anclas.get(r.id)} alElegir={() => alElegir(r)} />)}
        </ul>
      )}
      {resueltos.length > 0 && (
        <details class="resueltos">
          <summary>Resueltos ({resueltos.length})</summary>
          <ul class="comentarios">
            {resueltos.map((r) => <Comentario key={r.id} r={r} ancla={anclas.get(r.id)} alElegir={() => alElegir(r)} />)}
          </ul>
        </details>
      )}
    </>
  );
}

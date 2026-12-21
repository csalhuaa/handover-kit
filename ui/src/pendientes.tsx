import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { InboxItem, Owner } from '../../src/ui/contract';
import { ApiFailure, getFile, postReview } from './api';
import { lanzar, useEjecucion } from './acciones';
import { useDatos } from './datos';
import { rutaCorta } from './format';

export const DUENO: Record<Owner, string> = { human: 'Te toca a ti', agent: 'Le toca al agente', kit: 'Lo resuelve el kit' };

export function useMedia(consulta: string): boolean {
  const [coincide, setCoincide] = useState(() => window.matchMedia(consulta).matches);
  useEffect(() => {
    const m = window.matchMedia(consulta);
    const f = (): void => setCoincide(m.matches);
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, [consulta]);
  return coincide;
}

/** Selección de un pendiente, teclado de la lista y altura de la anotación al margen. */
export function useSeleccion(items: InboxItem[]) {
  const [elegido, setElegido] = useState<string | null>(null);
  const hojaRef = useRef<HTMLElement>(null);
  const margenRef = useRef<HTMLElement>(null);
  const [top, setTop] = useState(0);
  const angosto = useMedia('(max-width: 1100px)');
  const actual = items.find((i) => i.id === elegido) ?? items[0] ?? null;

  const medir = (): void => {
    const hoja = hojaRef.current;
    const margen = margenRef.current;
    if (!hoja || !margen || !actual) return;
    const fila = hoja.querySelector<HTMLElement>(`[role="option"][data-id="${CSS.escape(actual.id)}"]`);
    if (!fila) return;
    setTop(Math.max(0, fila.getBoundingClientRect().top - margen.getBoundingClientRect().top - 6));
  };

  useLayoutEffect(medir, [actual?.id, items, angosto]);
  useEffect(() => {
    const hoja = hojaRef.current;
    if (!hoja || typeof ResizeObserver === 'undefined') return;
    const o = new ResizeObserver(medir);
    o.observe(hoja);
    document.fonts?.ready.then(medir);
    return () => o.disconnect();
  }, [actual?.id]);

  const elegir = (id: string): void => setElegido(id);

  const teclas = (e: KeyboardEvent): void => {
    if ((e.target as HTMLElement).getAttribute('role') !== 'option') return; // no robar flechas a los campos
    const filas = [...(hojaRef.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? [])];
    const i = filas.indexOf(e.target as HTMLElement);
    let destino = -1;
    if (e.key === 'ArrowDown') destino = Math.min(filas.length - 1, i + 1);
    else if (e.key === 'ArrowUp') destino = Math.max(0, i - 1);
    else if (e.key === 'Home') destino = 0;
    else if (e.key === 'End') destino = filas.length - 1;
    else if (e.key === 'Enter' || e.key === ' ') destino = i;
    if (destino < 0) return;
    e.preventDefault();
    filas[destino].focus();
    setElegido(filas[destino].dataset.id ?? null);
  };

  return { elegido: actual?.id ?? null, actual, elegir, teclas, hojaRef, margenRef, top, angosto };
}

function cuantos(i: InboxItem): string {
  return i.occurrences > 1 ? `${i.occurrences} en este folio` : '';
}

export function Fila({ item, elegido, alElegir, dueno }: { item: InboxItem; elegido: boolean; alElegir: (id: string) => void; dueno?: boolean }) {
  const { state } = useDatos();
  const folio = state?.folios.find((f) => f.type === item.document)?.title;
  const donde = item.detail ?? [folio, item.file && item.line ? `línea ${item.line}` : null].filter(Boolean).join(', ');
  return (
    <li
      class={`fila ${item.owner === 'human' ? 'humano' : ''}`}
      role="option"
      aria-selected={elegido}
      tabIndex={elegido ? 0 : -1}
      data-id={item.id}
      onClick={() => alElegir(item.id)}
      onFocus={() => alElegir(item.id)}
    >
      <div>
        <span class="titulo">{item.title}</span>
        <span class="donde">{dueno && <strong class={`dueno ${item.owner}`}>{DUENO[item.owner]}</strong>}{dueno && ' '}{donde}</span>
      </div>
      <span class="cuantos">{cuantos(item)}</span>
    </li>
  );
}

export function FilaKit({ item }: { item: InboxItem }) {
  const { recargar } = useDatos();
  const ejecucion = useEjecucion(item.id);
  const corriendo = ejecucion?.estado === 'corriendo';
  return (
    <li class="fila kit" data-id={item.id}>
      <div>
        <span class="titulo">{item.title}</span>
        <span class="donde">{item.detail}</span>
      </div>
      {item.action && (
        <button class="boton" type="button" disabled={corriendo} onClick={() => void lanzar(item, recargar)}>
          {corriendo ? 'Ejecutando' : item.action.label}
        </button>
      )}
      <Salida item={item} />
    </li>
  );
}

/** La salida en vivo de una acción del kit. */
export function Salida({ item }: { item: InboxItem }) {
  const e = useEjecucion(item.id);
  const ref = useRef<HTMLPreElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [e?.salida]);
  if (!e) return null;
  const resumen = {
    corriendo: 'Ejecutando. La salida aparece aquí.',
    ok: 'Terminó bien. El expediente se revisó de nuevo.',
    fallo: `Terminó con error (código ${e.codigo ?? 'desconocido'}). Revisa la salida y corrige lo que indica.`,
    error: e.mensaje ?? 'No se pudo ejecutar.',
  }[e.estado];
  return (
    <div class="salida">
      <p class={`salida-estado ${e.estado}`} role="status">{resumen}</p>
      {e.salida && (
        <pre ref={ref} class="log" role="log" aria-label={`Salida de ${e.label}`} tabIndex={0}>{e.salida}</pre>
      )}
    </div>
  );
}

const MARCA = /\[por confirmar\]|\bTBD\b|\bTODO\b/gi;

function conMarcas(texto: string) {
  const partes: Array<string | { m: string }> = [];
  let ultimo = 0;
  for (const m of texto.matchAll(MARCA)) {
    partes.push(texto.slice(ultimo, m.index), { m: m[0] });
    ultimo = (m.index ?? 0) + m[0].length;
  }
  partes.push(texto.slice(ultimo));
  return partes.map((p) => (typeof p === 'string' ? p : <mark>{p.m}</mark>));
}

interface Fragmento {
  inicio: number;
  lineas: string[];
  sha256: string | null;
  error: string | null;
}

/** La anotación al margen: origen, fragmento y la respuesta o la acción. */
export function Nota({ item }: { item: InboxItem }) {
  const { recargar } = useDatos();
  const [frag, setFrag] = useState<Fragmento | null>(null);
  const [respuesta, setRespuesta] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const idCampo = `resp-${item.id}`;

  useEffect(() => {
    setFrag(null);
    if (!item.file || !item.line) return;
    let vigente = true;
    getFile(item.file, item.line)
      .then((s) => vigente && setFrag({ inicio: s.startLine, lineas: s.lines, sha256: s.sha256, error: null }))
      .catch((e: unknown) => vigente && setFrag({ inicio: item.line ?? 1, lineas: [], sha256: null, error: e instanceof ApiFailure ? e.message : 'No se pudo leer el archivo.' }));
    return () => {
      vigente = false;
    };
  }, [item.id, item.file, item.line]);

  const guardar = async (ev: Event): Promise<void> => {
    ev.preventDefault();
    const texto = respuesta.trim();
    if (!texto) return;
    setGuardando(true);
    setAviso(null);
    try {
      const r = await postReview({
        kind: 'answer',
        target: { document: item.document, file: item.file, line: item.line, sha256: frag?.sha256 ?? null },
        prompt: item.title,
        reply: texto,
        inboxId: item.id,
      });
      setAviso({ ok: true, texto: `Respuesta anotada como ${r.id}. El agente la aplicará en ${item.occurrences > 1 ? `las ${item.occurrences} menciones` : 'el documento'}.` });
      setRespuesta('');
      recargar();
    } catch (e) {
      setAviso({ ok: false, texto: e instanceof ApiFailure ? `${e.message} No se guardó tu respuesta; vuelve a intentarlo.` : 'No se guardó tu respuesta. Vuelve a intentarlo.' });
    } finally {
      setGuardando(false);
    }
  };

  const hayFragmento = frag && frag.lineas.length > 0;
  return (
    <div class="nota-int">
      {item.file && (
        <p class="ref">
          <code title={item.file}>{rutaCorta(item.file)}{item.line ? `:${item.line}` : ''}</code>
        </p>
      )}
      {(hayFragmento || item.excerpt) && (
        <blockquote class="fragmento" aria-label="Fragmento del archivo">
          {hayFragmento
            ? frag.lineas.map((l, k) => {
                const n = frag.inicio + k;
                return (
                  <div class={`linea ${n === item.line ? 'foco' : ''}`} key={n}>
                    <span class="num" aria-hidden="true">{n}</span>
                    <span class="txt">{conMarcas(l) || ' '}</span>
                  </div>
                );
              })
            : <div class="linea foco"><span class="txt">{conMarcas(item.excerpt ?? '')}</span></div>}
        </blockquote>
      )}
      {frag?.error && <p class="ayuda aviso-error">{frag.error} Se muestra el texto guardado en la bandeja.</p>}
      {item.reviewId && <p class="ayuda">Ya hay una nota abierta ({item.reviewId}). El agente la aplicará.</p>}

      {item.owner === 'human' && (
        <form onSubmit={guardar}>
          <label for={idCampo}>Tu respuesta</label>
          <input id={idCampo} value={respuesta} placeholder="Escribe el dato que falta" autocomplete="off" onInput={(e) => setRespuesta((e.target as HTMLInputElement).value)} />
          <button class="boton" type="submit" disabled={guardando || !respuesta.trim()}>{guardando ? 'Guardando' : 'Guardar respuesta'}</button>
          <p class="ayuda">{`El agente la aplicará en ${item.occurrences > 1 ? `las ${item.occurrences} menciones de este folio` : 'el documento'}.`}</p>
          {aviso && <p class={`ayuda ${aviso.ok ? 'aviso-ok' : 'aviso-error'}`} role="status">{aviso.texto}</p>}
        </form>
      )}

      {item.owner === 'agent' && !item.reviewId && <p class="ayuda">Esto lo resuelve el agente al editar el documento. No necesitas hacer nada aquí.</p>}

      {item.owner === 'kit' && item.action && (
        <div>
          <p class="ayuda comando"><code>handover {item.action.name === 'extract-facts' ? 'extract facts' : item.action.name}{item.action.args.length ? ` ${item.action.args.join(' ')}` : ''}</code></p>
          <KitBoton item={item} />
          <Salida item={item} />
        </div>
      )}
    </div>
  );
}

export function KitBoton({ item }: { item: InboxItem }) {
  const { recargar } = useDatos();
  const e = useEjecucion(item.id);
  const corriendo = e?.estado === 'corriendo';
  return (
    <button class="boton" type="button" disabled={corriendo} onClick={() => void lanzar(item, recargar)}>
      {corriendo ? 'Ejecutando' : item.action?.label}
    </button>
  );
}

import { useEffect, useRef, useState } from 'preact/hooks';
import type { DocumentLintIssue, DocumentView, FolioInfo, ReviewItem } from '../../../src/ui/contract';
import { getDocument, getReviews } from '../api';
import type { Ancla, Borrador } from '../anclas';
import { BotonComentar, comentariosDe, FormComentario, irAlPasaje, ListaComentarios, useResaltes, useSeleccion } from '../comentarios';
import { useDatos } from '../datos';
import { fechaBuild, plural, rutaCorta } from '../format';
import { ESTADO_DOC } from '../folios';
import { useMedia } from '../pendientes';
import { useRecurso } from '../recurso';
import { irA, useRuta } from '../router';
import { ErrorLectura } from './comunes';

const reducido = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Lleva la hoja al elemento y lo deja marcado hasta que se elija otro. */
function mostrar(el: HTMLElement): void {
  document.querySelectorAll('.documento .resaltado').forEach((x) => x.classList.remove('resaltado'));
  el.classList.add('resaltado');
  el.scrollIntoView({ block: 'center', behavior: reducido() ? 'auto' : 'smooth' });
}

/** Textos entre comillas o acentos graves del mensaje del lint: lo que se puede buscar en la hoja. */
export function candidatos(mensaje: string): string[] {
  const salida: string[] = [];
  for (const m of mensaje.matchAll(/«([^»]{3,})»|"([^"]{3,})"|“([^”]{3,})”|`([^`]{3,})`|'([^']{3,})'/g)) {
    const t = (m[1] ?? m[2] ?? m[3] ?? m[4] ?? m[5]).trim();
    if (t) salida.push(t);
  }
  return salida;
}

/** Busca el pasaje de un aviso en el documento: un anclaje (#id) o un texto citado en el mensaje. */
export function ubicar(raiz: HTMLElement, issue: DocumentLintIssue): HTMLElement | null {
  const ancla = /#([\w-]{2,})/.exec(issue.message);
  if (ancla) {
    const el = raiz.querySelector<HTMLElement>(`[id="${CSS.escape(ancla[1])}"]`);
    if (el) return el;
  }
  const bloques = [...raiz.querySelectorAll<HTMLElement>('p, li, td, th, h2, h3, h4, figcaption, aside, pre')];
  for (const c of candidatos(issue.message)) {
    const minus = c.toLowerCase();
    const el = bloques.find((b) => !b.querySelector('p, li, td, th') && (b.textContent ?? '').toLowerCase().includes(minus));
    if (el) return el;
  }
  return null;
}

const BUILD: Record<DocumentView['build'], string> = { fresh: 'El Word y el PDF corresponden a este texto', stale: 'El Word y el PDF están desactualizados', missing: 'Todavía no se compiló' };

interface Notas {
  items: ReviewItem[];
  anclas: Map<string, Ancla>;
  error: string | null;
  borrador: Borrador | null;
  alElegir: (r: ReviewItem) => void;
  alCerrar: () => void;
  alGuardar: (r: ReviewItem) => void;
}

function Margen({ doc, raiz, notas, mostrarForm }: { doc: DocumentView; raiz: { current: HTMLElement | null }; notas: Notas; mostrarForm: boolean }) {
  const [sinUbicar, setSinUbicar] = useState<number | null>(null);
  const irAnclaje = (anchor: string): void => {
    const el = raiz.current?.querySelector<HTMLElement>(`[id="${CSS.escape(anchor)}"]`);
    if (el) mostrar(el);
  };
  const irAviso = (i: number): void => {
    const el = raiz.current ? ubicar(raiz.current, doc.lint[i]) : null;
    if (el) {
      setSinUbicar(null);
      mostrar(el);
    } else setSinUbicar(i);
  };
  return (
    <div class="margen-doc">
      {mostrarForm && notas.borrador && <FormComentario key={`${notas.borrador.file}:${notas.borrador.line}:${notas.borrador.quote}`} borrador={notas.borrador} tipo={doc.type} alCerrar={notas.alCerrar} alGuardar={notas.alGuardar} />}
      <h2>Índice</h2>
      {doc.outline.length === 0 ? (
        <p class="ayuda">El documento no tiene títulos. Los encabezados <code>##</code> del manual forman este índice.</p>
      ) : (
        <ol class="indice-doc">
          {doc.outline.map((o) => (
            <li key={o.anchor} class={`nivel-${o.level}`}>
              <button type="button" onClick={() => irAnclaje(o.anchor)}>{o.text}</button>
            </li>
          ))}
        </ol>
      )}
      <ListaComentarios items={notas.items} anclas={notas.anclas} error={notas.error} alElegir={notas.alElegir} />
      <h2>Avisos del lint<span class="n-grupo">{doc.lint.length}</span></h2>
      {doc.lint.length === 0 ? (
        <p class="ayuda">El lint no encontró nada que corregir en este documento.</p>
      ) : (
        <ul class="avisos">
          {doc.lint.map((l, i) => (
            <li key={i} class={l.severity}>
              <button type="button" onClick={() => irAviso(i)}>
                <span class="aviso-msg"><span class="sr">{l.severity === 'error' ? 'Error: ' : 'Aviso: '}</span>{l.message}</span>
                <span class="aviso-donde">
                  {l.file ? <code>{rutaCorta(l.file)}{l.line ? `:${l.line}` : ''}</code> : l.line ? <code>línea {l.line}</code> : null}
                  <span class="aviso-regla">{l.rule}</span>
                </span>
              </button>
              {sinUbicar === i && (
                <p class="ayuda aviso-ocre" role="status">
                  No se pudo ubicar el pasaje en la hoja. Búscalo en {l.file ? <code>{rutaCorta(l.file)}{l.line ? `:${l.line}` : ''}</code> : 'el archivo del documento'}.
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Encabezado({ doc, folio }: { doc: DocumentView; folio: FolioInfo | undefined }) {
  const ahora = new Date();
  return (
    <header class="enc-doc">
      <p class="producto">{doc.code ? <>{doc.code}, versión {doc.version}, {ESTADO_DOC[doc.status]}</> : <>Versión {doc.version}, {ESTADO_DOC[doc.status]}</>}</p>
      <h1>{doc.title}</h1>
      <div class="anclaje">
        <span class={doc.build === 'fresh' ? 'ok' : 'deriva'}>{BUILD[doc.build]}</span>
        {folio?.lastBuildAt && <span>Último build: {fechaBuild(folio.lastBuildAt, ahora)}</span>}
        {folio && folio.pending > 0 && (
          <button class="enlace" type="button" onClick={() => irA('bandeja', { doc: doc.type })}>{`Ver ${plural(folio.pending, 'pendiente', 'pendientes')} de este folio`}</button>
        )}
      </div>
      {doc.pdfUrl && <a class="boton sec enlace-boton" href={doc.pdfUrl} target="_blank" rel="noopener">Abrir el PDF</a>}
    </header>
  );
}

export function Expediente() {
  const { state } = useDatos();
  const { params } = useRuta();
  const tipo = params.get('doc') ?? state?.folios[0]?.type ?? '';
  const folio = state?.folios.find((f) => f.type === tipo);
  const angosto = useMedia('(max-width: 1100px)');
  const raiz = useRef<HTMLElement | null>(null);
  const { datos, error, cargando, recargar } = useRecurso<DocumentView | null>(() => (tipo ? getDocument(tipo) : Promise.resolve(null)), ['state', 'evidence'], [tipo]);
  const doc = datos && datos.type === tipo ? datos : null;
  const contenedor = useRef<HTMLDivElement | null>(null);
  const [borrador, setBorrador] = useState<Borrador | null>(null);
  const [anotado, setAnotado] = useState<string | null>(null);
  const resenas = useRecurso<ReviewItem[]>(() => (tipo ? getReviews(tipo) : Promise.resolve([])), ['review'], [tipo]);
  const items = comentariosDe(resenas.datos, tipo);
  const clave = `${doc?.html.length ?? 0}|${items.map((r) => `${r.id}${r.status}${r.target.quote ?? ''}${r.target.line}${r.target.lineEnd ?? ''}`).join(';')}`;
  const { anclas } = useResaltes(raiz, items, clave);
  const { sel, limpiar } = useSeleccion(raiz, contenedor, (b) => {
    setAnotado(null);
    setBorrador(b);
  });
  const notas: Notas = {
    items,
    anclas,
    error: resenas.error,
    borrador,
    alElegir: (r) => {
      const a = anclas.get(r.id);
      if (a) irAlPasaje(a);
    },
    alCerrar: () => setBorrador(null),
    alGuardar: (r) => {
      setBorrador(null);
      setAnotado(`Comentario anotado como ${r.id}. El agente lo verá en su próxima pasada.`);
      resenas.recargar();
    },
  };
  const esperando = cargando || !state;

  useEffect(() => {
    window.scrollTo({ top: 0 });
    setBorrador(null);
    setAnotado(null);
  }, [tipo]);

  // Los enlaces internos del documento (#anclaje) no deben cambiar la ruta de la interfaz.
  const alPulsar = (e: MouseEvent): void => {
    const a = (e.target as HTMLElement).closest('a');
    const href = a?.getAttribute('href') ?? '';
    if (!a || !href.startsWith('#')) return;
    e.preventDefault();
    const el = raiz.current?.querySelector<HTMLElement>(`[id="${CSS.escape(decodeURIComponent(href.slice(1)))}"]`);
    if (el) mostrar(el);
  };

  return (
    <>
      <main class="hoja" id="contenido" tabIndex={-1}>
        <div class="hoja-int hoja-doc" ref={contenedor}>
          <ErrorLectura error={error} alReintentar={recargar} />
          {!doc && esperando && !error && <p class="producto">Leyendo el documento…</p>}
          {!doc && !esperando && !error && <p class="ayuda">El acta todavía no tiene documentos. Crea el primero con <code>handover new</code>.</p>}
          {doc && (
            <>
              <Encabezado doc={doc} folio={folio} />
              {angosto && (
                <details class="margen-bajo">
                  <summary>Índice, comentarios y avisos del lint ({doc.lint.length})</summary>
                  <Margen doc={doc} raiz={raiz} notas={notas} mostrarForm={false} />
                </details>
              )}
              {angosto && borrador && <FormComentario key={`${borrador.file}:${borrador.line}:${borrador.quote}`} borrador={borrador} tipo={doc.type} alCerrar={notas.alCerrar} alGuardar={notas.alGuardar} />}
              {anotado && <p class="ayuda aviso-ok" role="status">{anotado}</p>}
              {doc.html ? (
                <article
                  class="documento"
                  aria-label={doc.title}
                  ref={(el) => { raiz.current = el; }}
                  onClick={alPulsar}
                  // El servidor entrega este HTML ya saneado (se arma desde el AST, con todo escapado). Es el único lugar donde se inserta HTML.
                  dangerouslySetInnerHTML={{ __html: doc.html }}
                />
              ) : (
                <div class="vacio">
                  <p>Este documento todavía no tiene texto. Escribe su manual en <code>documents/{doc.type}/manual.md</code> y aparecerá aquí.</p>
                </div>
              )}
            </>
          )}
          {sel && <BotonComentar sel={sel} alPulsar={() => { setAnotado(null); setBorrador(sel); limpiar(); }} />}
        </div>
      </main>
      <aside class="margen" aria-label="Índice, comentarios y avisos del lint">
        {!angosto && doc && <Margen doc={doc} raiz={raiz} notas={notas} mostrarForm />}
      </aside>
    </>
  );
}

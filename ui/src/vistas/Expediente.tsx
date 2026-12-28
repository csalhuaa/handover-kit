import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { type DocumentGapOrigin, type DocumentLintIssue, type DocumentView, type EvidenceItem, type ReviewItem } from '../../../src/ui/contract';
import { compilar } from '../acciones';
import { findBracketedMarkers, sameQuestion } from '../../../src/markers';
import { bloqueEnLinea, contextoDe, leerMarca, NOMBRE_BANDERA, respuestaDe, reunirBanderas, textoDeOrigen, type Bandera, type Marca } from '../banderas';
import { leerOrigen, MAX_CITA, origenDe, recortar, type Ancla, type Seleccion } from '../anclas';
import { ApiFailure, descarga, getDocument, getEvidence, patchReview, postReview } from '../api';
import { Imagenes } from '../imagenes';
import { mostrar, resaltarBorrador, useResaltes, useSeleccion } from '../comentarios';
import { BotonAccion } from '../consola';
import { useDatos } from '../datos';
import { VistaManual } from '../vista-manual';
import { irAlDato, nombreDato } from '../entrega';
import { DejarFuera } from '../inclusion';
import { ESTADO_DOC } from '../folios';
import { fechaBuild, hace, rutaCorta } from '../format';
import { CampoNota, Globo, type Punto } from '../globo';
import { Icono } from '../iconos';
import { ANGOSTO, useMedia } from '../lista';
import { Panel } from '../panel';
import { LectorPdf } from '../pdf';
import { RAPIDAS, responder } from '../pendientes';
import { usePreferencia } from '../preferencias';
import { useRecurso } from '../recurso';
import { irA, useRuta } from '../router';
import { Visor } from '../visor';
import { conMarcas, ErrorLectura } from './comunes';

const NOMBRE_MARCA = { question: 'Pregunta para ti. Responder', verify: 'Sin comprobar. Ver', unclear: 'Falta un dato. Ver' } as const;

/** Convierte cada marca de la hoja (pregunta, paso sin comprobar o hueco sin explicar) en algo que se puede pulsar. */
function marcarFaltantes(raiz: HTMLElement): void {
  const w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
  const nodos: Text[] = [];
  for (let n = w.nextNode() as Text | null; n; n = w.nextNode() as Text | null) {
    if (n.data.includes('[') && !n.parentElement?.closest('.falta, pre')) nodos.push(n);
  }
  for (const n of nodos) {
    const texto = n.data;
    const marcas = findBracketedMarkers(texto);
    if (marcas.length === 0) continue;
    const partes: Node[] = [];
    let desde = 0;
    for (const { kind, raw, index } of marcas) {
      const m = document.createElement('mark');
      m.className = `falta ${kind}`;
      m.tabIndex = 0;
      m.setAttribute('role', 'button');
      m.setAttribute('aria-label', kind === 'question' ? `${NOMBRE_MARCA[kind]}: ${findBracketedMarkers(raw)[0].text}` : NOMBRE_MARCA[kind]);
      m.textContent = raw;
      partes.push(document.createTextNode(texto.slice(desde, index)), m);
      desde = index + raw.length;
    }
    n.replaceWith(...partes, document.createTextNode(texto.slice(desde)));
  }
}

/** Títulos cuyo único contenido es un índice que arma Word: en la vista de texto no dicen nada. */
const indicesDeWord = (html: string): Set<string> => new Set([...html.matchAll(/<h\d[^>]*\bid="([^"]+)"[^>]*>(?:(?!<\/h\d>).)*<\/h\d>\s*<p class="indice-generado"/g)].map((m) => m[1]));

type Abierto =
  | { tipo: 'nuevo'; en: Punto; sel: Seleccion }
  | { tipo: 'nota'; en: Punto; id: string }
  | { tipo: 'aviso'; en: Punto; aviso: DocumentLintIssue }
  | { tipo: 'falta'; en: Punto; file: string; line: number; contexto: string; marca: Marca; el: HTMLElement };

const claseNota = (n: ReviewItem): string => (n.status !== 'open' ? 'Resuelta' : n.outdated ? 'El texto cambió después de escribirla' : 'La aplicará el agente');

function TarjetaNota({ n, alDescartar }: { n: ReviewItem; alDescartar: (n: ReviewItem) => Promise<string | null> }) {
  const [error, setError] = useState<string | null>(null);
  return (
    <div class="nota-globo">
      <p>{n.kind === 'answer' ? n.reply : n.prompt}</p>
      {n.resolution && <p class="ok">{n.resolution}</p>}
      <p class="ayuda">{n.id}, {hace(n.createdAt)}. {claseNota(n)}.</p>
      {error && <p class="mal" role="alert">{error}</p>}
      {n.status === 'open' && <button class="enlace" type="button" onClick={() => void alDescartar(n).then(setError)}>Descartar</button>}
    </div>
  );
}

type Pestana = 'indice' | 'notas' | 'avisos';

/** Donde se completa lo que falta: el formulario de datos o las decisiones. */
function Completar({ origen }: { origen: DocumentGapOrigin }) {
  if (origen.kind === 'plan') return <button class="enlace" type="button" onClick={() => irA('decisiones', { parte: origen.part })}>Ir a Decisiones</button>;
  return <>{origen.fields.map((c) => <button key={c} class="enlace" type="button" onClick={() => irAlDato(c)}>Completar {nombreDato(c)}</button>)}</>;
}

/** Una entrada por dato, con en cuántos lugares aparece. */
function datosDe(lint: DocumentLintIssue[]): Array<{ clave: string; origen: DocumentGapOrigin; portada: boolean; lugares: number; aviso: number }> {
  const datos = new Map<string, ReturnType<typeof datosDe>[number]>();
  lint.forEach((a, aviso) => {
    const origen = a.origin;
    if (!origen) return;
    const clave = origen.kind === 'delivery' ? origen.fields.join() : origen.part;
    const d = datos.get(clave) ?? { clave, origen, portada: false, lugares: 0, aviso };
    if (origen.kind === 'delivery' && origen.cover) d.portada = true;
    else if (!d.lugares++) d.aviso = aviso;
    datos.set(clave, d);
  });
  return [...datos.values()];
}

const donde = (portada: boolean, lugares: number): string =>
  [portada ? 'En la portada' : '', lugares ? `${portada ? 'en' : 'En'} ${lugares === 1 ? '1 lugar' : `${lugares} lugares`} del texto` : ''].filter(Boolean).join(' y ');

function Lateral({ doc, notas, anclas, banderas, sinUbicar, activa, seccion, pestana, setPestana, alIndice, alNota, alBandera, alCerrar }: {
  doc: DocumentView; notas: ReviewItem[]; anclas: Map<string, Ancla>; banderas: Bandera[]; sinUbicar: DocumentLintIssue[]; activa: string | null; seccion: string | null; pestana: Pestana; setPestana: (p: Pestana) => void;
  alIndice: (a: string) => void; alNota: (n: ReviewItem) => void; alBandera: (b: Bandera) => void; alCerrar: () => void;
}) {
  const avisos = banderas.filter((b) => b.tipo !== 'nota' && !b.hecha && !b.aviso?.origin);
  const datos = datosDe(doc.lint);
  const grupos = [['falta', 'Te toca responder'], ['aviso', 'Lo corrige el agente']] as const;
  const abiertas = notas.filter((n) => n.status === 'open');
  const deWord = indicesDeWord(doc.html);
  const indice = doc.outline.filter((o) => !deWord.has(o.anchor));
  const resueltas = notas.filter((n) => n.status === 'resolved');
  const lista = (items: ReviewItem[]) => (
    <ul class="notas-doc">
      {items.map((n) => (
        <li key={n.id} class={n.status}>
          <button type="button" onClick={() => alNota(n)} disabled={!anclas.has(n.id)}>
            {n.target.quote && <q>{recortar(n.target.quote, 90)}</q>}
            <span>{n.kind === 'answer' ? n.reply : n.prompt}</span>
            <small>{anclas.has(n.id) ? claseNota(n) : 'No se encontró el pasaje en el texto actual'}</small>
          </button>
        </li>
      ))}
    </ul>
  );
  const tabs: Array<[Pestana, string, number | null]> = [['indice', 'Índice', null], ['notas', 'Notas', abiertas.length], ['avisos', 'Avisos', datos.length + avisos.length + sinUbicar.length]];
  return (
    <div class="panel-doc">
      <header>
        <div class="pestanas" role="group" aria-label="Contenido del panel">
          {tabs.map(([id, t, n]) => <button key={id} type="button" aria-pressed={pestana === id} onClick={() => setPestana(id)}>{t}{n ? <> <span class="cuenta">{n}</span></> : null}</button>)}
        </div>
        <button class="solo-icono" type="button" aria-label="Cerrar el panel" onClick={alCerrar}><Icono n="cerrar" /></button>
      </header>
      {pestana === 'indice' && (indice.length === 0
        ? <p class="ayuda">El documento no tiene títulos todavía.</p>
        : <ol class="indice-doc">{indice.map((o) => <li key={o.anchor} class={`nivel-${o.level}`}><button type="button" aria-current={seccion === o.anchor ? 'location' : undefined} onClick={() => alIndice(o.anchor)}>{o.text}</button></li>)}</ol>)}
      {pestana === 'notas' && (
        <>
          {notas.length === 0 && <p class="ayuda">Selecciona un pasaje del texto y pulsa «Comentar», o la tecla C. También puedes pulsar una pregunta resaltada para responderla.</p>}
          {abiertas.length > 0 && lista(abiertas)}
          {resueltas.length > 0 && <details open={abiertas.length === 0}><summary>Resueltas ({resueltas.length})</summary>{lista(resueltas)}</details>}
        </>
      )}
      {pestana === 'avisos' && datos.length + avisos.length + sinUbicar.length === 0 && <p class="ayuda">No queda nada por responder ni por corregir en este documento.</p>}
      {pestana === 'avisos' && datos.length > 0 && (
        <section class="avisos" aria-label="Datos que faltan">
          <h2>Faltan datos</h2>
          <ul>
            {datos.map((d) => {
              const b = banderas.find((x) => x.id === `a${d.aviso}`);
              return (
                <li key={d.clave} class="dato-falta">
                  <button type="button" onClick={() => (b ? alBandera(b) : d.origen.kind === 'delivery' ? irAlDato(d.origen.fields[0]) : irA('decisiones', { parte: d.origen.part }))}>
                    <span class="muestra b-falta" aria-hidden="true" />
                    <span>{textoDeOrigen(d.origen)}<small>{donde(d.portada, d.lugares)}</small></span>
                  </button>
                  <Completar origen={d.origen} />
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {pestana === 'avisos' && grupos.map(([tipo, titulo]) => {
        const suyos = avisos.filter((b) => b.tipo === tipo);
        return suyos.length > 0 && (
          <section key={tipo} class="avisos" aria-label={titulo}>
            <h2>{titulo}</h2>
            <ul>
              {suyos.map((b) => (
                <li key={b.id}>
                  <button type="button" aria-current={activa === b.id ? 'true' : undefined} onClick={() => alBandera(b)}>
                    <span class={`muestra b-${b.tipo}`} aria-hidden="true" />
                    <span>{b.aviso?.severity === 'error' && <span class="sr">Error: </span>}{b.aviso ? b.texto : conMarcas(b.texto)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {pestana === 'avisos' && sinUbicar.length > 0 && (
        <section class="avisos" aria-label="Sin lugar en el texto">
          <h2>Sin lugar en el texto</h2>
          <ul>{sinUbicar.map((a, i) => <li key={i} class="suelto">{a.message}{a.file && <code>{rutaCorta(a.file)}{a.line ? `:${a.line}` : ''}</code>}</li>)}</ul>
        </section>
      )}
    </div>
  );
}

export function Expediente() {
  const { state, items, notas: todas, notasEtag, recargar: recargarDatos } = useDatos();
  const { params } = useRuta();
  const tipo = params.get('doc') ?? state?.folios[0]?.type ?? '';
  const folio = state?.folios.find((f) => f.type === tipo);
  const verPdf = params.get('ver') === 'pdf';
  const angosto = useMedia(ANGOSTO);
  const [panel, setPanel] = usePreferencia('lector.panel', true);
  const [panelAngosto, setPanelAngosto] = useState(false);
  const [pestana, setPestana] = usePreferencia<Pestana>('lector.pestana', 'indice');
  const hoja = useRef<HTMLElement>(null);
  const pagina = useRef<HTMLDivElement>(null);
  const raiz = useRef<HTMLElement | null>(null);
  const { datos, error, cargando, recargar } = useRecurso<DocumentView | null>(() => (tipo ? getDocument(tipo) : Promise.resolve(null)), ['state', 'evidence'], [tipo]);
  const evidencia = useRecurso(getEvidence, ['evidence']);
  const doc = datos && datos.type === tipo ? datos : null;
  const [abierto, setAbierto] = useState<Abierto | null>(null);
  const [imagen, setImagen] = useState<string | null>(null);
  const [seccion, setSeccion] = useState<string | null>(null);
  const [{ banderas, sinUbicar }, setSenaladas] = useState<{ banderas: Bandera[]; sinUbicar: DocumentLintIssue[] }>({ banderas: [], sinUbicar: [] });
  const [alturas, setAlturas] = useState<Record<string, number>>({});
  const [activa, setActiva] = useState<string | null>(null);

  const notas = todas.filter((r) => r.target.document === tipo && r.status !== 'dismissed' && r.target.line !== null);
  const clave = `${verPdf}|${doc?.type}|${doc?.html ?? ''}|${todas.filter((r) => r.kind === 'answer' || r.target.document === tipo).map((r) => `${r.id}${r.status}${r.target.line}${r.reply ?? ''}`).join()}`;

  useLayoutEffect(() => {
    const el = raiz.current;
    if (!el || !doc) return;
    marcarFaltantes(el);
    el.querySelectorAll<HTMLElement>('mark.falta').forEach((m) => {
      const r = respuestaDe(m, todas);
      m.classList.toggle('respondida', !!r);
      if (r?.reply) m.dataset.respuesta = r.reply;
      else delete m.dataset.respuesta;
    });
    el.querySelectorAll<HTMLImageElement>('figure img').forEach((i) => {
      i.tabIndex = 0;
      i.setAttribute('role', 'button');
      i.title = 'Abrir en el visor';
    });
  }, [clave]);
  const anclas = useResaltes(raiz, notas, clave);

  useEffect(() => {
    setSenaladas(raiz.current && doc ? reunirBanderas(raiz.current, doc.lint, notas, anclas, todas) : { banderas: [], sinUbicar: [] });
  }, [anclas]);

  // Cada banderita a la altura de lo que señala, sin encimarse con la anterior.
  useEffect(() => {
    const p = pagina.current;
    if (!p) return;
    const medir = (): void => {
      const base = p.getBoundingClientRect().top;
      let ultimo = -100;
      const y: Record<string, number> = {};
      for (const b of banderas) {
        const suya = b.el.getBoundingClientRect().top - base - 2;
        y[b.id] = b.hecha ? suya : (ultimo = Math.max(suya, ultimo + 28));
      }
      setAlturas(y);
    };
    medir();
    const o = new ResizeObserver(medir);
    o.observe(p);
    return () => o.disconnect();
  }, [banderas]);

  const punto = (el: Element): Punto => {
    const r = el.getBoundingClientRect();
    const b = pagina.current?.getBoundingClientRect() ?? r;
    return { x: r.left - b.left, y: r.bottom - b.top };
  };
  const { sel, limpiar } = useSeleccion(raiz, pagina, (s) => setAbierto({ tipo: 'nuevo', en: { x: s.x, y: s.y }, sel: s }));
  useEffect(() => {
    resaltarBorrador(raiz.current, abierto?.tipo === 'nuevo' ? { file: abierto.sel.file, line: abierto.sel.line, lineEnd: abierto.sel.lineEnd, quote: abierto.sel.quote } : null);
  }, [abierto]);

  useEffect(() => {
    hoja.current?.scrollTo({ top: 0 });
    setAbierto(null);
    setActiva(null);
    setSeccion(null);
  }, [tipo]);

  // Llegada con destino: un apartado (a=) o una línea del archivo (en=archivo:línea).
  const destino = `${params.get('a') ?? ''}|${params.get('en') ?? ''}`;
  useEffect(() => {
    const el = raiz.current;
    if (!el || !doc || destino === '|') return;
    const a = params.get('a');
    const o = leerOrigen(params.get('en'));
    const b = a ? el.querySelector<HTMLElement>(`[id="${CSS.escape(a)}"]`) : o ? bloqueEnLinea(el, o.file, o.line) : null;
    if (!b) return;
    mostrar(b, { enfocar: true, directo: true });
    const falta = o && b.querySelector<HTMLElement>('mark.falta:not(.respondida)');
    if (falta) abrirFalta(falta);
  }, [destino, doc?.type, verPdf]);

  const alDesplazar = (): void => {
    const h = hoja.current;
    if (!h || !raiz.current) return;
    const tope = h.getBoundingClientRect().top + 120;
    let actual: string | null = null;
    for (const t of raiz.current.querySelectorAll<HTMLElement>('h2[id], h3[id], h4[id]')) {
      if (t.getBoundingClientRect().top > tope) break;
      actual = t.id;
    }
    setSeccion(actual);
  };

  function abrirFalta(m: HTMLElement): void {
    const o = origenDe(m);
    if (!o) return;
    const dato = banderas.find((b) => b.el === m && b.aviso?.origin);
    if (dato?.aviso) {
      setActiva(dato.id);
      return setAbierto({ tipo: 'aviso', en: punto(m), aviso: dato.aviso });
    }
    setAbierto({ tipo: 'falta', en: punto(m), file: o.file, line: o.line, contexto: contextoDe(m), marca: leerMarca(m), el: m });
    setActiva(banderas.find((b) => b.el === m)?.id ?? null);
  }
  const abrirImagen = (img: HTMLImageElement): void => {
    const url = img.getAttribute('src') ?? '';
    const e = evidencia.datos?.items.find((x) => x.url === url);
    setImagen(e?.file ?? decodeURIComponent(url.split('path=')[1] ?? ''));
  };
  const alPulsar = (e: MouseEvent): void => {
    const t = e.target as HTMLElement;
    const falta = t.closest<HTMLElement>('mark.falta');
    if (falta) return abrirFalta(falta);
    if (t instanceof HTMLImageElement) return abrirImagen(t);
    // Los enlaces internos del documento (#anclaje) no deben cambiar la ruta de la interfaz.
    const href = t.closest('a')?.getAttribute('href') ?? '';
    if (!href.startsWith('#')) return;
    e.preventDefault();
    const el = raiz.current?.querySelector<HTMLElement>(`[id="${CSS.escape(decodeURIComponent(href.slice(1)))}"]`);
    if (el) mostrar(el);
  };
  const alTeclear = (e: KeyboardEvent): void => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const t = e.target as HTMLElement;
    if (t.matches('mark.falta')) abrirFalta(t);
    else if (t instanceof HTMLImageElement) abrirImagen(t);
    else return;
    e.preventDefault();
  };

  const comentar = async (texto: string): Promise<string | null> => {
    if (abierto?.tipo !== 'nuevo') return null;
    const s = abierto.sel;
    try {
      await postReview({ kind: 'comment', target: { document: tipo, file: s.file, line: s.line, lineEnd: s.lineEnd, quote: s.quote, sha256: null }, prompt: texto });
    } catch (e) {
      return `${e instanceof ApiFailure ? e.message : 'No se pudo hablar con handover.'} No se guardó tu comentario; vuelve a intentarlo.`;
    }
    setAbierto(null);
    recargarDatos();
    return null;
  };
  const contestar = async (texto: string): Promise<string | null> => {
    if (abierto?.tipo !== 'falta') return null;
    const { marca } = abierto;
    const pregunta = marca.clase === 'question' ? marca.texto : recortar(abierto.contexto, 240);
    const p = items.find((i) => (marca.clase === 'question' ? i.rule === 'open-question' && sameQuestion(i.title, marca.texto) : i.rule !== 'open-question' && i.file === abierto.file && i.line === abierto.line));
    const fallo = await responder({ document: tipo, file: abierto.file, line: abierto.line }, pregunta, texto, p?.id);
    if (!fallo) {
      setAbierto(null);
      recargarDatos();
    }
    return fallo;
  };
  const descartar = async (n: ReviewItem): Promise<string | null> => {
    try {
      await patchReview(n.id, notasEtag, 'dismissed');
    } catch (e) {
      recargarDatos();
      return e instanceof ApiFailure ? e.message : 'No se pudo descartar. Vuelve a intentarlo.';
    }
    setAbierto(null);
    recargarDatos();
    return null;
  };
  const verNota = (n: ReviewItem): void => {
    const a = anclas.get(n.id);
    if (!a) return;
    mostrar(a.bloque, { directo: true });
    setActiva(n.id);
    setAbierto({ tipo: 'nota', id: n.id, en: punto(a.bloque) });
  };

  const irABandera = (b: Bandera): void => {
    if (b.nota) return verNota(b.nota);
    mostrar(b.el, { directo: true });
    // El aviso se abre junto a su banderita: lo señalado puede ser una figura más alta que la ventana.
    const alto = b.el.getBoundingClientRect().height > 160;
    const p = punto(b.el);
    if (b.aviso) setAbierto({ tipo: 'aviso', en: alto ? { x: pagina.current?.clientWidth ?? p.x, y: b.el.getBoundingClientRect().top - (pagina.current?.getBoundingClientRect().top ?? 0) + 24 } : p, aviso: b.aviso });
    else abrirFalta(b.el);
    setActiva(b.id);
  };
  const pendientes = banderas.filter((b) => !b.hecha);
  const cual = pendientes.findIndex((b) => b.id === activa);
  /** La banderita siguiente o anterior a la activa; sin ninguna activa, desde donde está la lectura. */
  const recorrer = (d: 1 | -1): void => {
    if (pendientes.length === 0) return;
    const desde = banderas.findIndex((b) => b.id === activa);
    const tope = (hoja.current?.getBoundingClientRect().top ?? 0) + 70;
    const orden = d > 0 ? banderas : [...banderas].reverse();
    const pasa = (b: Bandera): boolean => {
      if (b.hecha) return false;
      if (desde >= 0) return d > 0 ? banderas.indexOf(b) > desde : banderas.indexOf(b) < desde;
      const y = b.el.getBoundingClientRect().top;
      return d > 0 ? y >= tope : y < tope;
    };
    irABandera(orden.find(pasa) ?? orden.find((b) => !b.hecha) as Bandera);
  };
  const recorrerRef = useRef(recorrer);
  recorrerRef.current = recorrer;
  useEffect(() => {
    if (verPdf) return;
    const f = (e: KeyboardEvent): void => {
      const t = e.target as HTMLElement;
      if (e.key.toLowerCase() !== 'n' || e.ctrlKey || e.metaKey || e.altKey || t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || document.querySelector('dialog[open]')) return;
      e.preventDefault();
      recorrerRef.current(e.shiftKey ? -1 : 1);
    };
    document.addEventListener('keydown', f);
    return () => document.removeEventListener('keydown', f);
  }, [verPdf]);

  const imagenes: EvidenceItem[] = (() => {
    const suyas = (evidencia.datos?.items ?? []).filter((e) => e.usedIn.some((u) => u.document === tipo) || e.document === tipo);
    if (!imagen || suyas.some((e) => e.file === imagen)) return suyas;
    // Imagen que la evidencia no lista (por ejemplo, el logotipo): se muestra sin más datos.
    return [{ kind: 'capture', document: tipo, file: imagen, url: `/api/asset?path=${encodeURIComponent(imagen)}`, state: 'fresh', source: null, orphan: false, missingRecipe: false, width: null, height: null, usedIn: [], sourceFile: null, sourceText: null }];
  })();

  const conPanel = angosto ? panelAngosto : panel;
  const cambiarPanel = (v: boolean): void => (angosto ? setPanelAngosto(v) : setPanel(v));
  const lateral = doc && (
    <Lateral
      doc={doc} notas={notas} anclas={anclas} banderas={banderas} sinUbicar={sinUbicar} activa={activa} seccion={seccion} pestana={pestana} setPestana={setPestana}
      alIndice={(a) => { const el = raiz.current?.querySelector<HTMLElement>(`[id="${CSS.escape(a)}"]`); if (el) mostrar(el); if (angosto) setPanelAngosto(false); }}
      alNota={(n) => { verNota(n); if (angosto) setPanelAngosto(false); }}
      alBandera={(b) => { irABandera(b); if (angosto) setPanelAngosto(false); }}
      alCerrar={() => cambiarPanel(false)}
    />
  );
  const notaAbierta = abierto?.tipo === 'nota' ? notas.find((n) => n.id === abierto.id) : undefined;
  const faltaPrevia = abierto?.tipo === 'falta' ? respuestaDe(abierto.el, todas) : undefined;
  const vista = (v: string): void => irA('expediente', { doc: tipo, ver: v }, true);

  return (
    <>
      <main class={`hoja lector ${verPdf ? 'con-pdf' : ''}`} id="contenido" tabIndex={-1} ref={hoja} onScroll={alDesplazar}>
        <header class="barra-doc">
          <div class="barra-titulo">
            <h1>{doc?.title ?? folio?.title ?? 'Documento'}</h1>
            {doc && <p>{doc.code ? `${doc.code}, ` : ''}versión {doc.version}, {ESTADO_DOC[doc.status]}</p>}
          </div>
          {doc && (
            <div class="barra-acciones">
              <div class="pestanas" role="group" aria-label="Cómo verlo">
                <button type="button" aria-pressed={!verPdf} onClick={() => vista('')}>Texto</button>
                <button type="button" aria-pressed={verPdf} onClick={() => vista('pdf')}>PDF</button>
              </div>
              <BotonAccion accion={compilar(doc.type, doc.title)} clase={doc.build === 'fresh' ? 'boton sec' : 'boton'} icono="compilar" texto="Compilar" />
              {doc.docxUrl && <a class="boton plano" href={descarga(doc.docxUrl)} download aria-label="Descargar en Word"><Icono n="bajar" />Word</a>}
              {doc.pdfUrl && <a class="boton plano" href={descarga(doc.pdfUrl)} download aria-label="Descargar en PDF"><Icono n="bajar" />PDF</a>}
              <VistaManual key={`vista-${doc.type}`} tipo={doc.type} />
              <Imagenes imagenes={doc.images} />
              <DejarFuera key={doc.type} tipo={doc.type} titulo={doc.title} escrito={folio?.content !== 'template'} alSalir={() => irA('mesa')} />
              {!verPdf && <button class="solo-icono" type="button" aria-pressed={conPanel} aria-label="Índice, notas y avisos" title="Índice, notas y avisos" onClick={() => cambiarPanel(!conPanel)}><Icono n="panelDer" /></button>}
            </div>
          )}
        </header>
        <ErrorLectura error={error} alReintentar={recargar} />
        {!doc && !error && <p class="explica">{cargando || !state ? 'Abriendo el documento…' : 'El paquete todavía no tiene documentos. Agrega el primero desde Entrega.'}</p>}
        {doc && doc.build === 'stale' && <p class="franja">{doc.staleByData ? 'Cambió un dato de la entrega después de compilar.' : verPdf ? 'Este PDF es anterior al texto actual.' : 'El Word y el PDF son anteriores a este texto.'} Compila para actualizarlos{folio?.lastBuildAt ? ` (última vez: ${fechaBuild(folio.lastBuildAt).toLowerCase()})` : ''}.</p>}
        {angosto && conPanel && !verPdf && <div class="panel-angosto">{lateral}</div>}

        {doc && verPdf && (doc.pdfUrl
          ? <LectorPdf url={doc.pdfUrl} version={folio?.lastBuildAt ?? null} titulo={doc.title} />
          : <div class="vacio"><p>Este documento todavía no tiene PDF. Compílalo para generar el Word y el PDF que {state?.internal ? 'recibirá el equipo' : 'recibirá el cliente'}.</p><BotonAccion accion={compilar(doc.type, doc.title)} clase="boton" icono="compilar" /></div>)}

        {doc && !verPdf && (
          <div class="pagina" ref={pagina}>
            {folio?.content === 'template' && <p class="aviso-plantilla">Esto es todavía la plantilla del kit: nadie escribió el documento. El encargo para el agente está en Entrega.</p>}
            {doc.html ? (
              <article
                class="documento"
                aria-label={doc.title}
                ref={(el) => { raiz.current = el; }}
                onClick={alPulsar}
                onKeyDown={alTeclear}
                // El servidor entrega este HTML ya saneado (se arma desde el AST, con todo escapado). Es el único lugar donde se inserta HTML.
                dangerouslySetInnerHTML={{ __html: doc.html }}
              />
            ) : (
              <p class="vacio">Este documento todavía no tiene texto. El agente lo escribe en <code>documents/{doc.type}</code>.</p>
            )}
            {banderas.map((b) => alturas[b.id] !== undefined && (
              <button
                key={b.id}
                type="button"
                class={`banderita b-${b.tipo} ${b.hecha ? 'despegada' : ''} ${b.nota?.outdated ? 'cambio' : ''}`}
                style={{ top: `${alturas[b.id]}px` }}
                aria-current={activa === b.id ? 'true' : undefined}
                aria-label={`${NOMBRE_BANDERA[b.tipo]}: ${recortar(b.texto, 80)}`}
                title={recortar(b.texto, 160)}
                onClick={() => irABandera(b)}
              >{b.tipo === 'nota' ? <Icono n="comentar" t={13} /> : b.tipo === 'aviso' ? <span aria-hidden="true">!</span> : <span aria-hidden="true">?</span>}</button>
            ))}
            {sel && !abierto && (
              <button
                type="button"
                class="boton comentar-sel"
                style={{ left: `${Math.min(sel.x, (pagina.current?.clientWidth ?? 800) - 130)}px`, top: `${sel.y + 6}px` }}
                aria-keyshortcuts="C"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => { setAbierto({ tipo: 'nuevo', en: { x: sel.x, y: sel.y }, sel }); limpiar(); }}
              ><Icono n="comentar" />Comentar</button>
            )}
            {abierto?.tipo === 'nuevo' && (
              <Globo en={abierto.en} etiqueta="Comentar el pasaje" alCerrar={() => setAbierto(null)}>
                {abierto.sel.quote.length > MAX_CITA
                  ? <p class="mal" role="alert">La selección tiene {abierto.sel.quote.length} caracteres y el máximo es {MAX_CITA}. Elige un pasaje más corto.</p>
                  : <CampoNota etiqueta="Qué hay que cambiar aquí" boton="Comentar" enviar={comentar} alCancelar={() => setAbierto(null)} />}
              </Globo>
            )}
            {abierto?.tipo === 'falta' && (
              <Globo key={`${abierto.file}:${abierto.line}:${abierto.marca.texto}`} en={abierto.en} etiqueta="Responder el dato que falta" alCerrar={() => setAbierto(null)}>
                <div class="nota-globo">
                  {abierto.marca.clase === 'question' && <p class="globo-pregunta">{abierto.marca.texto}</p>}
                  {abierto.marca.clase === 'verify' && <><p>Falta comprobar: {abierto.marca.texto}</p><p class="ayuda">Lo resuelve el agente. Si ya lo probaste, cuéntalo aquí.</p></>}
                  {abierto.marca.clase === 'unclear' && <><p>El agente no explicó qué falta aquí.</p><p class="ayuda">Su encargo ya le pide convertirlo en una pregunta clara. Si sabes el dato, puedes adelantarlo.</p></>}
                </div>
                {faltaPrevia && <TarjetaNota n={faltaPrevia} alDescartar={descartar} />}
                <CampoNota etiqueta={faltaPrevia ? 'Cambiar la respuesta' : 'Escribe el dato que falta'} boton="Responder" rapidas={abierto.marca.clase === 'question' && !faltaPrevia ? RAPIDAS : []} enviar={contestar} alCancelar={() => setAbierto(null)} />
              </Globo>
            )}
            {abierto?.tipo === 'aviso' && (
              <Globo key={abierto.aviso.message + abierto.aviso.line} en={abierto.en} etiqueta={abierto.aviso.origin ? 'Dato que falta' : 'Aviso de la revisión'} alCerrar={() => setAbierto(null)}>
                {abierto.aviso.origin ? (
                  <div class="nota-globo">
                    <p>{textoDeOrigen(abierto.aviso.origin)}</p>
                    <p class="ayuda">Solo tú lo sabes; el agente no lo completa.</p>
                    <Completar origen={abierto.aviso.origin} />
                  </div>
                ) : (
                  <div class="nota-globo">
                    <p>{abierto.aviso.message}</p>
                    <p class="ayuda">Va en el encargo del agente.{abierto.aviso.file && <> Está en <code>{rutaCorta(abierto.aviso.file)}{abierto.aviso.line ? `:${abierto.aviso.line}` : ''}</code>.</>}</p>
                  </div>
                )}
              </Globo>
            )}
            {notaAbierta && abierto && (
              <Globo key={notaAbierta.id} en={abierto.en} etiqueta="Nota" alCerrar={() => setAbierto(null)}><TarjetaNota n={notaAbierta} alDescartar={descartar} /></Globo>
            )}
          </div>
        )}
        {doc && !verPdf && pendientes.length > 0 && (
          <div class="pasador" role="group" aria-label="Recorrer las banderitas">
            <button class="solo-icono" type="button" aria-label="Banderita anterior" title="Anterior (Mayús+N)" onClick={() => recorrer(-1)}><Icono n="arriba" /></button>
            <span aria-live="polite">{cual >= 0 ? `${cual + 1} de ${pendientes.length}` : `${pendientes.length} por resolver`}</span>
            <button class="solo-icono" type="button" aria-label="Banderita siguiente" title="Siguiente (N)" onClick={() => recorrer(1)}><Icono n="abajo" /></button>
          </div>
        )}
      </main>
      {!angosto && conPanel && !verPdf && lateral && <Panel id="lector" etiqueta="Índice, notas y avisos" inicial={300} min={220} max={560}>{lateral}</Panel>}
      {imagen && <Visor items={imagenes} inicial={imagen} alCerrar={() => setImagen(null)} />}
    </>
  );
}

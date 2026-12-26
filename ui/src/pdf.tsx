import { useEffect, useRef, useState } from 'preact/hooks';
import type { PDFDocumentLoadingTask, PDFDocumentProxy, PDFWorker } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { Icono } from './iconos';
import { usePreferencia } from './preferencias';

type Lib = typeof import('pdfjs-dist');
let lib: Promise<Lib> | null = null;
let trabajador: PDFWorker | null = null;
/** PDF.js pesa: se carga solo cuando hay un PDF que mostrar. */
const cargarLib = (): Promise<Lib> =>
  (lib ??= import('pdfjs-dist').then((m) => {
    m.GlobalWorkerOptions.workerSrc = workerUrl;
    return m;
  }));

/** Un solo worker para todos los PDF: pesa más de 1 MB y no hace falta cargarlo por documento. */
const abrir = (m: Lib, url: string): PDFDocumentLoadingTask => m.getDocument({ url, worker: (trabajador ??= new m.PDFWorker()), verbosity: m.VerbosityLevel.ERRORS });

const conVersion = (url: string, version: string | null): string => (version ? `${url}&v=${encodeURIComponent(version)}` : url);

async function pintar(pdf: PDFDocumentProxy, n: number, canvas: HTMLCanvasElement, ancho: number): Promise<void> {
  const pagina = await pdf.getPage(n);
  const base = pagina.getViewport({ scale: 1 });
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const viewport = pagina.getViewport({ scale: (ancho / base.width) * dpr });
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  await pagina.render({ canvas, viewport }).promise;
}

// Las tapas se pintan de dos en dos y quedan en memoria mientras no cambie el archivo.
const tapas = new Map<string, HTMLCanvasElement>();
let turno: Promise<unknown>[] = [Promise.resolve(), Promise.resolve()];
let siguiente = 0;

function pedirTapa(clave: string): Promise<HTMLCanvasElement> {
  const lista = tapas.get(clave);
  if (lista) return Promise.resolve(lista);
  const carril = siguiente++ % turno.length;
  const tarea = turno[carril].catch(() => {}).then(async () => {
    const ya = tapas.get(clave);
    if (ya) return ya;
    const m = await cargarLib();
    const carga = abrir(m, clave);
    try {
      const c = document.createElement('canvas');
      await pintar(await carga.promise, 1, c, 260);
      tapas.set(clave, c);
      return c;
    } finally {
      void carga.destroy();
    }
  });
  turno[carril] = tarea;
  return tarea;
}

/** La primera página del PDF compilado. Si no se puede leer, deja ver lo que haya debajo. */
export function Tapa({ url, version }: { url: string; version: string | null }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [lista, setLista] = useState(false);
  const [apaisada, setApaisada] = useState(false);
  const clave = conVersion(url, version);
  useEffect(() => {
    let vigente = true;
    pedirTapa(clave)
      .then((c) => {
        const d = ref.current;
        if (!vigente || !d) return;
        d.width = c.width;
        d.height = c.height;
        setApaisada(c.width > c.height);
        d.getContext('2d')?.drawImage(c, 0, 0);
        setLista(true);
      })
      .catch(() => vigente && setLista(false));
    return () => {
      vigente = false;
    };
  }, [clave]);
  return <canvas ref={ref} class={`tapa-pdf ${lista ? 'lista' : ''} ${apaisada ? 'apaisada' : ''}`} aria-hidden="true" />;
}

function Pagina({ pdf, n, ancho, alto, raiz }: { pdf: PDFDocumentProxy; n: number; ancho: number; alto: number; raiz: { current: HTMLElement | null } }) {
  const caja = useRef<HTMLDivElement>(null);
  const [cerca, setCerca] = useState(false);
  useEffect(() => {
    const el = caja.current;
    if (!el) return;
    const o = new IntersectionObserver(([e]) => setCerca(e.isIntersecting), { root: raiz.current, rootMargin: '900px 0px' });
    o.observe(el);
    return () => o.disconnect();
  }, []);
  useEffect(() => {
    const el = caja.current;
    if (!el) return;
    if (!cerca) {
      el.replaceChildren(); // las páginas lejanas sueltan su memoria
      return;
    }
    let vigente = true;
    const c = document.createElement('canvas');
    pintar(pdf, n, c, ancho).then(() => vigente && el.replaceChildren(c)).catch(() => {});
    return () => {
      vigente = false;
    };
  }, [cerca, ancho, pdf]);
  return <div ref={caja} class="pagina-pdf" data-pagina={n} role="img" aria-label={`Página ${n}`} style={{ width: `${ancho}px`, height: `${alto}px` }} />;
}

const PASOS = [50, 67, 80, 100, 125, 150, 200, 300];

/** El PDF compilado tal como lo recibirá el cliente, página por página. */
export function LectorPdf({ url, version, titulo }: { url: string; version: string | null; titulo: string }) {
  const raiz = useRef<HTMLDivElement>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [medida, setMedida] = useState<{ w: number; h: number } | null>(null);
  const [error, setError] = useState(false);
  const [zoom, setZoom] = usePreferencia<number>('pdf.zoom', 100);
  const [pagina, setPagina] = useState(1);
  const [disponible, setDisponible] = useState(0);
  const clave = conVersion(url, version);

  useEffect(() => {
    let vigente = true;
    let carga: PDFDocumentLoadingTask | null = null;
    setPdf(null);
    setError(false);
    (async () => {
      const m = await cargarLib();
      if (!vigente) return;
      carga = abrir(m, clave);
      const d = await carga.promise;
      const v = (await d.getPage(1)).getViewport({ scale: 1 });
      if (!vigente) return;
      setMedida({ w: v.width, h: v.height });
      setPdf(d);
    })().catch(() => vigente && setError(true));
    return () => {
      vigente = false;
      void carga?.destroy();
    };
  }, [clave]);

  useEffect(() => {
    const el = raiz.current;
    if (!el) return;
    const o = new ResizeObserver(() => setDisponible(el.clientWidth));
    o.observe(el);
    return () => o.disconnect();
  }, []);

  // 100 % es el tamaño de lectura (A4 a 96 ppp, 794 px), sin pasar del ancho disponible.
  const base = Math.min(794, Math.max(240, disponible - 48));
  const ancho = Math.round((base * zoom) / 100);
  const alto = medida ? Math.round((ancho * medida.h) / medida.w) : 0;
  const total = pdf?.numPages ?? 0;
  const paso = (d: 1 | -1): void => {
    const s = d > 0 ? PASOS.find((p) => p > zoom) : [...PASOS].reverse().find((p) => p < zoom);
    if (s) setZoom(s);
  };
  const irAPagina = (n: number): void => {
    if (!Number.isInteger(n) || n < 1 || n > total) return;
    raiz.current?.querySelector(`[data-pagina="${n}"]`)?.scrollIntoView({ block: 'start' });
    setPagina(n);
  };
  const alDesplazar = (): void => {
    const el = raiz.current;
    if (!el || !alto) return;
    setPagina(Math.min(total, Math.max(1, Math.floor((el.scrollTop + el.clientHeight / 3) / (alto + 20)) + 1)));
  };

  return (
    <div class="lector-pdf">
      <div class="barra-pdf" role="toolbar" aria-label="Controles del PDF">
        <button class="solo-icono" type="button" aria-label="Página anterior" disabled={pagina <= 1} onClick={() => irAPagina(pagina - 1)}><Icono n="izquierda" /></button>
        <label class="ir-pagina"><span class="sr">Página</span><input type="number" min={1} max={total || 1} value={pagina} onChange={(e) => irAPagina(Number(e.currentTarget.value))} /> de {total || '…'}</label>
        <button class="solo-icono" type="button" aria-label="Página siguiente" disabled={pagina >= total} onClick={() => irAPagina(pagina + 1)}><Icono n="derecha" /></button>
        <span class="separa" />
        <button class="solo-icono" type="button" aria-label="Alejar" disabled={zoom <= PASOS[0]} onClick={() => paso(-1)}><Icono n="menos" /></button>
        <button class="boton plano zoom" type="button" title="Volver al 100 %" onClick={() => setZoom(100)}>{zoom} %</button>
        <button class="solo-icono" type="button" aria-label="Acercar" disabled={zoom >= PASOS[PASOS.length - 1]} onClick={() => paso(1)}><Icono n="mas" /></button>
        <a class="boton plano" href={url} target="_blank" rel="noopener"><Icono n="fuera" />Abrir en otra pestaña</a>
      </div>
      <div class="paginas" ref={raiz} onScroll={alDesplazar} tabIndex={0} aria-label={`PDF de ${titulo}`}>
        {error && <p class="vacio" role="alert">No se pudo leer el PDF. Vuelve a compilar el documento o ábrelo en otra pestaña.</p>}
        {!pdf && !error && <p class="vacio">Abriendo el PDF…</p>}
        {pdf && medida && disponible > 0 && Array.from({ length: total }, (_, i) => <Pagina key={i} pdf={pdf} n={i + 1} ancho={ancho} alto={alto} raiz={raiz} />)}
      </div>
    </div>
  );
}

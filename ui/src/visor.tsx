import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { EvidenceItem } from '../../src/ui/contract';
import { ApiFailure, descarga, postReview } from './api';
import { BotonAccion } from './consola';
import { useDatos } from './datos';
import { BotonCopiar } from './encargo';
import { CampoNota } from './globo';
import { Icono } from './iconos';
import { EXPLICA, marcaDe } from './evidencia';
import { usePreferencia } from './preferencias';
import { irA } from './router';

interface Vista { escala: number; x: number; y: number }
const MIN = 0.05;
const MAX = 12;

/** Lienzo con zoom y desplazamiento: rueda para acercar, arrastrar para mover, doble clic alterna ajuste y tamaño real. */
function Lienzo({ e, vista, setVista, ajuste, setAjuste }: { e: EvidenceItem; vista: Vista; setVista: (f: (v: Vista) => Vista) => void; ajuste: number; setAjuste: (n: number) => void }) {
  const caja = useRef<HTMLDivElement>(null);
  const img = useRef<HTMLImageElement>(null);
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const [fallo, setFallo] = useState(false);
  const agarre = useRef<{ x: number; y: number } | null>(null);

  useLayoutEffect(() => {
    setNatural(null);
    setFallo(false);
  }, [e.url]);

  // Encaja la imagen en la caja al abrirla y al cambiar el tamaño de la ventana, salvo que ya se haya hecho zoom.
  useLayoutEffect(() => {
    const el = caja.current;
    if (!el || !natural) return;
    let previo = -1;
    const medir = (): void => {
      if (!el.clientWidth || !el.clientHeight) return; // el diálogo todavía no se abre
      const nuevo = Math.min((el.clientWidth - 48) / natural.w, (el.clientHeight - 48) / natural.h, 2);
      const antes = previo;
      previo = nuevo;
      setAjuste(nuevo);
      setVista((v) => (antes < 0 || Math.abs(v.escala - antes) < 0.001 ? { escala: nuevo, x: 0, y: 0 } : v));
    };
    medir();
    const o = new ResizeObserver(medir);
    o.observe(el);
    return () => o.disconnect();
  }, [natural]);

  const zoomEn = (factor: number, cx: number, cy: number): void => {
    const r = caja.current?.getBoundingClientRect();
    if (!r) return;
    const px = cx - r.left - r.width / 2;
    const py = cy - r.top - r.height / 2;
    setVista((v) => {
      const escala = Math.min(MAX, Math.max(MIN, v.escala * factor));
      const k = escala / v.escala;
      return { escala, x: px - (px - v.x) * k, y: py - (py - v.y) * k };
    });
  };

  useEffect(() => {
    const el = caja.current;
    if (!el) return;
    const rueda = (ev: WheelEvent): void => {
      ev.preventDefault();
      zoomEn(Math.exp(-ev.deltaY * (ev.ctrlKey ? 0.01 : 0.0016)), ev.clientX, ev.clientY);
    };
    el.addEventListener('wheel', rueda, { passive: false });
    return () => el.removeEventListener('wheel', rueda);
  }, []);

  const falta = e.state === 'missing' || fallo;
  return (
    <div
      ref={caja}
      class="lienzo"
      onPointerDown={(ev) => {
        if (ev.button !== 0 || falta) return;
        ev.currentTarget.setPointerCapture(ev.pointerId);
        agarre.current = { x: ev.clientX - vista.x, y: ev.clientY - vista.y };
      }}
      onPointerMove={(ev) => {
        const a = agarre.current;
        if (a) setVista((v) => ({ ...v, x: ev.clientX - a.x, y: ev.clientY - a.y }));
      }}
      onPointerUp={() => { agarre.current = null; }}
      onPointerCancel={() => { agarre.current = null; }}
      onDblClick={(ev) => (Math.abs(vista.escala - ajuste) < 0.001 ? zoomEn(1 / vista.escala, ev.clientX, ev.clientY) : setVista(() => ({ escala: ajuste, x: 0, y: 0 })))}
    >
      {falta ? (
        <p class="lienzo-falta">La imagen no está en el paquete.</p>
      ) : (
        <img
          key={e.url}
          ref={img}
          src={e.url}
          alt={e.usedIn[0]?.caption ?? e.file}
          draggable={false}
          onLoad={(ev) => setNatural({ w: ev.currentTarget.naturalWidth || (e.width ?? 800), h: ev.currentTarget.naturalHeight || (e.height ?? 600) })}
          onError={() => setFallo(true)}
          style={natural ? { width: `${natural.w}px`, height: `${natural.h}px`, transform: `translate(-50%, -50%) translate(${vista.x}px, ${vista.y}px) scale(${vista.escala})` } : { visibility: 'hidden' }}
        />
      )}
    </div>
  );
}

function Dato({ t, children }: { t: string; children: ComponentChildren }) {
  return <div class="dato"><dt>{t}</dt><dd>{children}</dd></div>;
}

function Detalle({ e, alIrse }: { e: EvidenceItem; alIrse: () => void }) {
  const { state, notas, recargar } = useDatos();
  const m = marcaDe(e);
  const uso = e.usedIn[0];
  const titulo = (tipo: string): string => state?.folios.find((f) => f.type === tipo)?.title ?? tipo;
  const suyas = notas.filter((n) => n.status === 'open' && (n.target.file === e.file || (e.sourceFile && n.target.file === e.sourceFile)));
  const comando = e.kind === 'capture' && e.source ? `handover recapture --only ${e.source}` : null;

  const pedir = async (texto: string): Promise<string | null> => {
    try {
      await postReview({ kind: 'edit-request', target: { document: e.document, file: e.sourceFile ?? e.file, line: null, sha256: null }, prompt: `${uso?.caption ?? e.file}: ${texto}` });
      recargar();
      return null;
    } catch (x) {
      return x instanceof ApiFailure ? x.message : 'No se guardó el pedido. Vuelve a intentarlo.';
    }
  };

  return (
    <aside class="visor-detalle" aria-label="Detalle de la imagen">
      <h2>{uso?.caption ?? e.file.split('/').pop()}</h2>
      <p><span class={`etiqueta ${m.clave}`}>{m.texto}</span> {EXPLICA[m.clave]}</p>
      <dl>
        <Dato t="Aparece en">
          {e.usedIn.length === 0 ? 'Ningún documento' : e.usedIn.map((u) => (
            <button key={`${u.file}:${u.line}`} type="button" class="enlace" onClick={() => { alIrse(); irA('expediente', { doc: u.document, en: `${u.file}:${u.line}` }); }}>{titulo(u.document)}, línea {u.line}</button>
          ))}
        </Dato>
        <Dato t="Archivo"><code>{e.file}</code></Dato>
        {e.width && e.height ? <Dato t="Tamaño">{e.width} × {e.height} px</Dato> : null}
        <Dato t="Se genera con">{e.kind === 'diagram' ? <code>{e.sourceFile ?? e.source ?? 'un archivo de diagrama'}</code> : e.source ? <>la receta <code>{e.source}</code></> : 'No tiene receta'}</Dato>
      </dl>

      <h3>Pedir un cambio</h3>
      {suyas.length > 0 && <ul class="visor-notas">{suyas.map((n) => <li key={n.id}>{n.prompt}</li>)}</ul>}
      <CampoNota key={e.file} etiqueta={e.kind === 'diagram' ? 'Qué debe mostrar o corregir' : 'Qué debe cambiar en la captura'} ayuda="Va al encargo del agente" boton="Pedir" enviar={pedir} enfocar={false} />

      {e.kind === 'diagram' && (
        <>
          <h3>Fuente del diagrama</h3>
          {e.sourceText ? <pre tabIndex={0} aria-label="Fuente del diagrama">{e.sourceText}</pre> : <p>No se encontró el archivo fuente.</p>}
          <div class="fila-botones">
            <BotonAccion accion={{ name: 'diagrams', args: [], label: 'Regenerar diagramas' }} icono="compilar" />
            {e.sourceText && <BotonCopiar texto={e.sourceText} etiqueta="Copiar fuente" />}
          </div>
        </>
      )}
      {comando && (
        <>
          <h3>Volver a tomarla</h3>
          <pre tabIndex={0} aria-label="Comando de recaptura">{comando}</pre>
          <BotonCopiar texto={comando} etiqueta="Copiar el comando" />
          <p class="ayuda">Se corre en tu terminal porque usa las credenciales de prueba de tu entorno.</p>
        </>
      )}
    </aside>
  );
}

/** Visor a pantalla completa para capturas y diagramas. */
export function Visor({ items, inicial, alCerrar }: { items: EvidenceItem[]; inicial: string; alCerrar: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  // El navegador no permite pantalla completa sobre un <dialog>: se amplía su contenido.
  const marco = useRef<HTMLDivElement>(null);
  const [archivo, setArchivo] = useState(inicial);
  const [vista, setVista] = useState<Vista>({ escala: 1, x: 0, y: 0 });
  const [ajuste, setAjuste] = useState(1);
  const [detalle, setDetalle] = usePreferencia('visor.detalle', true);
  const [completa, setCompleta] = useState(false);
  const i = Math.max(0, items.findIndex((x) => x.file === archivo));
  const e = items[i];

  useEffect(() => {
    ref.current?.showModal();
    const cambio = (): void => setCompleta(document.fullscreenElement !== null);
    document.addEventListener('fullscreenchange', cambio);
    return () => {
      document.removeEventListener('fullscreenchange', cambio);
      if (document.fullscreenElement) void document.exitFullscreen();
    };
  }, []);

  if (!e) return null;
  const mover = (d: number): void => setArchivo(items[(i + d + items.length) % items.length].file);
  const zoom = (f: number): void => setVista((v) => {
    const escala = Math.min(MAX, Math.max(MIN, v.escala * f));
    return { escala, x: v.x * (escala / v.escala), y: v.y * (escala / v.escala) };
  });
  const encajar = (): void => setVista(() => ({ escala: ajuste, x: 0, y: 0 }));
  const pantalla = (): void => void (document.fullscreenElement ? document.exitFullscreen() : marco.current?.requestFullscreen())?.catch(() => {});
  const teclas = (ev: KeyboardEvent): void => {
    if (['TEXTAREA', 'INPUT'].includes((ev.target as HTMLElement).tagName) || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const accion: Record<string, () => void> = {
      ArrowLeft: () => mover(-1), ArrowRight: () => mover(1), '+': () => zoom(1.25), '-': () => zoom(0.8), '0': encajar, '1': () => setVista(() => ({ escala: 1, x: 0, y: 0 })), f: pantalla, i: () => setDetalle(!detalle),
    };
    const a = accion[ev.key];
    if (!a) return;
    ev.preventDefault();
    a();
  };

  return (
    <dialog ref={ref} class="visor" aria-label={`Visor: ${e.usedIn[0]?.caption ?? e.file}`} onClose={alCerrar} onKeyDown={teclas}>
      <div class="visor-marco" ref={marco}>
      <header class="visor-barra">
        <p class="visor-nombre">{e.usedIn[0]?.caption ?? e.file.split('/').pop()}</p>
        <div class="visor-grupo" role="toolbar" aria-label="Zoom">
          <button class="solo-icono" type="button" aria-label="Alejar" title="Alejar (-)" onClick={() => zoom(0.8)}><Icono n="menos" /></button>
          <button class="boton plano zoom" type="button" title="Tamaño real (1)" onClick={() => setVista(() => ({ escala: 1, x: 0, y: 0 }))}>{Math.round(vista.escala * 100)} %</button>
          <button class="solo-icono" type="button" aria-label="Acercar" title="Acercar (+)" onClick={() => zoom(1.25)}><Icono n="mas" /></button>
          <button class="boton plano" type="button" title="Ajustar a la ventana (0)" onClick={encajar}>Ajustar</button>
        </div>
        <div class="visor-grupo">
          {e.state !== 'missing' && <a class="solo-icono" href={descarga(e.url)} download aria-label="Descargar la imagen" title="Descargar"><Icono n="bajar" /></a>}
          <button class="solo-icono" type="button" aria-pressed={completa} aria-label="Pantalla completa" title="Pantalla completa (F)" onClick={pantalla}><Icono n="ampliar" /></button>
          <button class="solo-icono" type="button" aria-pressed={detalle} aria-label="Detalle" title="Detalle (I)" onClick={() => setDetalle(!detalle)}><Icono n="panelDer" /></button>
          <button class="solo-icono" type="button" aria-label="Cerrar el visor" title="Cerrar (Esc)" onClick={() => ref.current?.close()}><Icono n="cerrar" /></button>
        </div>
      </header>
      <div class="visor-cuerpo">
        <div class="visor-escena">
          <Lienzo e={e} vista={vista} setVista={(f) => setVista(f)} ajuste={ajuste} setAjuste={setAjuste} />
          {items.length > 1 && (
            <nav class="visor-nav" aria-label="Imágenes">
              <button class="solo-icono" type="button" aria-label="Imagen anterior" onClick={() => mover(-1)}><Icono n="izquierda" /></button>
              <span aria-live="polite">{i + 1} de {items.length}</span>
              <button class="solo-icono" type="button" aria-label="Imagen siguiente" onClick={() => mover(1)}><Icono n="derecha" /></button>
            </nav>
          )}
        </div>
        {detalle && <Detalle e={e} alIrse={() => ref.current?.close()} />}
      </div>
      </div>
    </dialog>
  );
}

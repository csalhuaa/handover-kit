import { useEffect, useState } from 'preact/hooks';
import { compilar } from './acciones';
import { BotonAccion } from './consola';
import { useDatos } from './datos';
import { situacion, TITULO_MARCA } from './folios';
import { Icono, type NombreIcono } from './iconos';
import { MOVIL, useMedia } from './lista';
import { useAncho } from './panel';
import { aplicarTema, usePreferencia, type Tema } from './preferencias';
import { irA, useRuta, type Vista } from './router';

export const SECCIONES: Array<{ vista: Vista; nombre: string; icono: NombreIcono }> = [
  { vista: 'mesa', nombre: 'Entrega', icono: 'entrega' },
  { vista: 'bandeja', nombre: 'Por resolver', icono: 'resolver' },
  { vista: 'hallazgos', nombre: 'Hallazgos y pruebas', icono: 'verificar' },
  { vista: 'datos', nombre: 'Datos y licencias', icono: 'datos' },
  { vista: 'evidencia', nombre: 'Capturas y diagramas', icono: 'imagenes' },
  { vista: 'acta', nombre: 'Aceptación', icono: 'aceptar' },
];

const TEMAS: Record<Tema, { sigue: Tema; nombre: string }> = {
  sistema: { sigue: 'claro', nombre: 'Tema del sistema' },
  claro: { sigue: 'oscuro', nombre: 'Tema claro' },
  oscuro: { sigue: 'sistema', nombre: 'Tema oscuro' },
};

export function Lateral({ vista, alBuscar }: { vista: Vista; alBuscar: () => void }) {
  const { state, items } = useDatos();
  const { params } = useRuta();
  const movil = useMedia(MOVIL);
  const [plegada, setPlegada] = usePreferencia('lateral.plegada', false);
  const [cajon, setCajon] = useState(false);
  const [tema, setTema] = usePreferencia<Tema>('tema', 'sistema');
  const { ancho, tirador } = useAncho('lateral', 'izq', { inicial: 248, min: 200, max: 420 });
  const docActual = vista === 'expediente' ? (params.get('doc') ?? state?.folios[0]?.type) : null;
  const mini = !movil && plegada;
  const cuentas: Partial<Record<Vista, number>> = { bandeja: items.filter((i) => i.owner === 'human' && !i.reviewId).length, hallazgos: state?.counts.findingsOpen };

  useEffect(() => aplicarTema(tema), [tema]);
  useEffect(() => setCajon(false), [vista, docActual]);
  useEffect(() => {
    if (!cajon) return;
    const f = (e: KeyboardEvent): void => { if (e.key === 'Escape') setCajon(false); };
    document.addEventListener('keydown', f);
    return () => document.removeEventListener('keydown', f);
  }, [cajon]);

  const ir = (e: MouseEvent, v: Vista, p?: Record<string, string>): void => {
    if (e.ctrlKey || e.metaKey || e.shiftKey) return; // abrir en otra pestaña sigue funcionando
    e.preventDefault();
    setCajon(false);
    irA(v, p);
  };

  const contenido = (
    <>
      <div class="lat-cabeza">
        {!mini && (
          <a class="lat-producto" href="#/mesa" onClick={(e) => ir(e, 'mesa')}>
            <strong>{state?.product.name ?? 'Entrega'}</strong>
            <span>{state ? `Versión ${state.product.version}` : 'Leyendo el paquete…'}</span>
          </a>
        )}
        {movil
          ? <button class="solo-icono" type="button" aria-label="Cerrar el menú" onClick={() => setCajon(false)}><Icono n="cerrar" /></button>
          : <button class="solo-icono" type="button" aria-expanded={!plegada} aria-label={plegada ? 'Desplegar la barra lateral' : 'Plegar la barra lateral'} title={plegada ? 'Desplegar' : 'Plegar'} onClick={() => setPlegada(!plegada)}><Icono n="panelIzq" /></button>}
      </div>
      <button class="lat-buscar" type="button" onClick={alBuscar} aria-label="Buscar" title="Buscar (Ctrl+K)"><Icono n="buscar" />{!mini && <><span>Buscar</span><kbd>Ctrl K</kbd></>}</button>
      <div class="lat-listas">
        <nav aria-label="Secciones">
          {SECCIONES.map((s) => (
            <a key={s.vista} href={`#/${s.vista}`} title={mini ? s.nombre : undefined} aria-label={mini ? s.nombre : undefined} aria-current={s.vista === vista ? 'page' : undefined} onClick={(e) => ir(e, s.vista)}>
              <Icono n={s.icono} />
              {!mini && <span class="lat-nombre">{s.nombre}</span>}
              {!!cuentas[s.vista] && <span class={`lat-cuenta ${s.vista === 'bandeja' ? 'tuya' : ''}`}>{cuentas[s.vista]}</span>}
            </a>
          ))}
        </nav>
        {!mini && state && (
          <nav aria-labelledby="lat-docs">
            <h2 id="lat-docs">Documentos</h2>
            {state.folios.map((f) => {
              const s = situacion(f);
              return (
                <a key={f.type} class="lat-doc" href={`#/expediente?doc=${encodeURIComponent(f.type)}`} aria-current={f.type === docActual ? 'page' : undefined} onClick={(e) => ir(e, 'expediente', { doc: f.type })}>
                  <span class={`punto p-${s.marca}`} role="img" aria-label={TITULO_MARCA[s.marca]} title={s.largo} />
                  <span class="lat-nombre">{f.title}</span>
                </a>
              );
            })}
            {state.folios.length === 0 && <p class="ayuda">Todavía no hay documentos.</p>}
          </nav>
        )}
      </div>
      <div class="lat-pie">
        {!mini && <BotonAccion accion={compilar(null)} icono="compilar" clase="boton sec" />}
        <button class="solo-icono" type="button" aria-label={`${TEMAS[tema].nombre}. Cambiar`} title={TEMAS[tema].nombre} onClick={() => setTema(TEMAS[tema].sigue)}><Icono n="tema" /></button>
      </div>
    </>
  );

  if (movil) {
    return (
      <>
        <header class="barra-movil">
          <button class="solo-icono" type="button" aria-label="Abrir el menú" aria-expanded={cajon} onClick={() => setCajon(true)}><Icono n="menu" /></button>
          <strong>{state?.product.name ?? 'Entrega'}</strong>
          <button class="solo-icono" type="button" aria-label="Buscar" onClick={alBuscar}><Icono n="buscar" /></button>
        </header>
        {cajon && <><div class="velo" onClick={() => setCajon(false)} /><div class="lateral cajon">{contenido}</div></>}
      </>
    );
  }
  return (
    <div class={`lateral ${mini ? 'mini' : ''}`} style={mini ? undefined : { width: `${ancho}px` }}>
      {contenido}
      {!mini && tirador}
    </div>
  );
}

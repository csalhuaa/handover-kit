import { useContext, useEffect, useState } from 'preact/hooks';
import { compilar } from './acciones';
import { BotonAccion } from './consola';
import { useDatos } from './datos';
import { sinAceptacion } from './decisiones';
import { situacion } from './folios';
import { hace } from './format';
import { cuentaTuya } from './tuyo';
import { Icono, type NombreIcono } from './iconos';
import { MOVIL, useMedia } from './lista';
import { useAncho } from './panel';
import { aplicarTema, usePreferencia, type Tema } from './preferencias';
import { irA, useRuta, type Vista } from './router';
import { faltanNecesarias, HerramientasCtx } from './vistas/Herramientas';

export const SECCIONES: Array<{ vista: Vista; nombre: string; icono: NombreIcono }> = [
  { vista: 'mesa', nombre: 'Entrega', icono: 'entrega' },
  { vista: 'bandeja', nombre: 'Por resolver', icono: 'resolver' },
  { vista: 'hallazgos', nombre: 'Hallazgos y pruebas', icono: 'verificar' },
  { vista: 'datos', nombre: 'Datos y licencias', icono: 'datos' },
  { vista: 'evidencia', nombre: 'Capturas y diagramas', icono: 'imagenes' },
  { vista: 'acta', nombre: 'Aceptación', icono: 'aceptar' },
  { vista: 'herramientas', nombre: 'Herramientas', icono: 'herramientas' },
];


export function Lateral({ vista, alBuscar }: { vista: Vista; alBuscar: () => void }) {
  const { state, items, actividad, trabajando } = useDatos();
  const { params } = useRuta();
  const movil = useMedia(MOVIL);
  const [plegada, setPlegada] = usePreferencia('lateral.plegada', false);
  const [cajon, setCajon] = useState(false);
  const [tema, setTema] = usePreferencia<Tema>('tema', 'sistema');
  const { ancho, tirador } = useAncho('lateral', 'izq', { inicial: 248, min: 200, max: 420 });
  const docActual = vista === 'expediente' ? (params.get('doc') ?? state?.folios[0]?.type) : null;
  const mini = !movil && plegada;
  const de = (doc: string, owner: 'human' | 'agent'): number => items.filter((i) => i.document === doc && i.owner === owner && !i.reviewId).length;
  const herramientas = useContext(HerramientasCtx);
  const cuentas: Partial<Record<Vista, number>> = { bandeja: cuentaTuya(items).total, hallazgos: state?.counts.findingsOpen, herramientas: faltanNecesarias(herramientas.datos) };

  const sistemaOscuro = useMedia('(prefers-color-scheme: dark)');
  const oscuro = tema === 'sistema' ? sistemaOscuro : tema === 'oscuro';
  // Cada clic cambia lo que se ve; al volver al tema del sistema, lo sigue otra vez.
  const cambiarTema = (): void => setTema(!oscuro === sistemaOscuro ? 'sistema' : oscuro ? 'claro' : 'oscuro');
  const otroTema = oscuro ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro';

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
          {SECCIONES.filter((s) => s.vista !== 'acta' || !sinAceptacion(state)).map((s) => (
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
              const tuyas = de(f.type, 'human') + f.dataMissing.length;
              return (
                <a key={f.type} class="lat-doc" href={`#/expediente?doc=${encodeURIComponent(f.type)}`} aria-current={f.type === docActual ? 'page' : undefined} onClick={(e) => ir(e, 'expediente', { doc: f.type })}>
                  <span class="lat-nombre">{f.title}</span>
                  <span class="lat-banderas" title={s.largo}>
                    {f.content === 'template' && 'Sin escribir'}
                    {f.content !== 'template' && tuyas > 0 && <span><span class="muestra b-falta" aria-hidden="true" />{tuyas}<span class="sr"> por responder</span></span>}
                    {de(f.type, 'agent') > 0 && f.content !== 'template' && <span><span class="muestra b-aviso" aria-hidden="true" />{de(f.type, 'agent')}<span class="sr"> por corregir</span></span>}
                  </span>
                </a>
              );
            })}
            {state.folios.length === 0 && <p class="ayuda">Todavía no hay documentos.</p>}
          </nav>
        )}
      </div>
      {!mini && trabajando && actividad?.at && (
        <p class="lat-actividad" title={`Cambió: ${actividad.changes.join(', ')}. Se deduce de los archivos.`}>El paquete cambió {hace(actividad.at)}</p>
      )}
      <div class="lat-pie">
        {!mini && <BotonAccion accion={compilar(null)} icono="compilar" clase="boton sec" />}
        <button class="solo-icono" type="button" aria-label={otroTema} title={otroTema} onClick={cambiarTema}><Icono n="tema" /></button>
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

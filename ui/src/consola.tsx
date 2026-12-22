import { useEffect, useRef, useState } from 'preact/hooks';
import type { KitAction } from '../../src/ui/contract';
import { comando, esEsta, lanzar, useEjecucion } from './acciones';
import { useDatos } from './datos';
import { Icono, type NombreIcono } from './iconos';

/** Botón que corre una acción del kit. Mientras corre cualquiera, todos esperan. */
export function BotonAccion({ accion, clase = 'boton sec', icono, texto }: { accion: KitAction; clase?: string; icono?: NombreIcono; texto?: string }) {
  const { recargar } = useDatos();
  const { ejecucion, ocupado } = useEjecucion();
  const esta = ocupado && esEsta(ejecucion, accion);
  return (
    <button class={clase} type="button" disabled={ocupado} aria-busy={esta} title={comando(accion)} onClick={() => void lanzar(accion, recargar)}>
      {icono && <Icono n={icono} />}
      {esta ? 'En marcha…' : (texto ?? accion.label)}
    </button>
  );
}

/** La salida de la última acción, en una esquina y desde cualquier pantalla. */
export function Consola() {
  const { ejecucion: e, cerrar } = useEjecucion();
  const [abierta, setAbierta] = useState(false);
  const ref = useRef<HTMLPreElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [e?.salida, abierta]);
  useEffect(() => {
    if (e?.estado === 'fallo') setAbierta(true);
  }, [e?.estado]);
  if (!e) return null;
  const resumen = {
    corriendo: 'En marcha',
    ok: 'Terminó bien',
    fallo: `Terminó con error (código ${e.codigo ?? 'desconocido'})`,
    error: e.mensaje ?? 'No se pudo ejecutar',
  }[e.estado];
  return (
    <section class={`consola ${e.estado}`} aria-label="Salida de la acción">
      <header>
        <span class="consola-punto" aria-hidden="true" />
        <p role="status"><strong>{e.accion.label}</strong> <span>{resumen}</span></p>
        {e.salida && <button class="enlace" type="button" aria-expanded={abierta} onClick={() => setAbierta(!abierta)}>{abierta ? 'Ocultar salida' : 'Ver salida'}</button>}
        {e.estado !== 'corriendo' && <button class="solo-icono" type="button" aria-label="Cerrar aviso" onClick={() => { setAbierta(false); cerrar(); }}><Icono n="cerrar" /></button>}
      </header>
      {abierta && e.salida && <pre ref={ref} role="log" aria-label={`Salida de ${e.accion.label}`} tabIndex={0}>{e.salida}</pre>}
    </section>
  );
}

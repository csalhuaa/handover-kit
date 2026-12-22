import { useEffect, useState } from 'preact/hooks';
import type { SetupResponse } from '../../src/ui/contract';
import { getSetup, getTools } from './api';
import { Buscador } from './buscador';
import { Consola } from './consola';
import { DatosCtx, useCargaDatos } from './datos';
import { AvisoAgente } from './encargo';
import { Lateral, SECCIONES } from './Lateral';
import { useRecurso } from './recurso';
import { useRuta } from './router';
import { cuentaTuya } from './tuyo';
import { Acta } from './vistas/Acta';
import { Bandeja } from './vistas/Bandeja';
import { ErrorLectura } from './vistas/comunes';
import { Datos } from './vistas/Datos';
import { Decisiones } from './vistas/Decisiones';
import { Evidencia } from './vistas/Evidencia';
import { Expediente } from './vistas/Expediente';
import { Ficha } from './vistas/Ficha';
import { Hallazgos } from './vistas/Hallazgos';
import { Herramientas, HerramientasCtx } from './vistas/Herramientas';
import { Inicio } from './vistas/Inicio';
import { Mesa } from './vistas/Mesa';

const VISTAS = { mesa: Mesa, bandeja: Bandeja, hallazgos: Hallazgos, datos: Datos, evidencia: Evidencia, acta: Acta, expediente: Expediente, herramientas: Herramientas, ficha: Ficha, decisiones: Decisiones };

function Taller({ setup }: { setup: SetupResponse }) {
  const datos = useCargaDatos(setup);
  const { vista, params } = useRuta();
  const [buscando, setBuscando] = useState(false);
  const herramientas = useRecurso(() => getTools(), ['state', 'data']);
  const folio = datos.state?.folios.find((f) => f.type === (params.get('doc') ?? datos.state?.folios[0]?.type));
  const nombre = vista === 'expediente' ? (folio?.title ?? 'Documento') : vista === 'ficha' ? 'Datos de la entrega' : vista === 'decisiones' ? 'Decisiones' : (SECCIONES.find((s) => s.vista === vista)?.nombre ?? 'Entrega');
  const producto = datos.state ? `, ${datos.state.product.name} v${datos.state.product.version}` : '';
  const Vista = VISTAS[vista];
  const tuyos = cuentaTuya(datos.items).total;

  useEffect(() => {
    // La cuenta va delante para que se vea en la pestaña desde otra ventana.
    document.title = `${tuyos ? `(${tuyos}) ` : ''}${nombre}${producto}`;
  }, [nombre, producto, tuyos]);
  useEffect(() => {
    const f = (e: KeyboardEvent): void => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setBuscando(true);
      }
    };
    document.addEventListener('keydown', f);
    return () => document.removeEventListener('keydown', f);
  }, []);

  return (
    <DatosCtx.Provider value={datos}>
      <HerramientasCtx.Provider value={herramientas}>
      <button class="saltar" type="button" onClick={() => document.getElementById('contenido')?.focus()}>Saltar al contenido</button>
      <div class="app">
        <Lateral vista={vista} alBuscar={() => setBuscando(true)} />
        <div class="cuerpo">
          <div class="escena"><Vista /></div>
          <AvisoAgente />
        </div>
      </div>
      <Consola />
      {buscando && <Buscador alCerrar={() => setBuscando(false)} />}
      </HerramientasCtx.Provider>
    </DatosCtx.Provider>
  );
}

export function App() {
  const setup = useRecurso(getSetup, ['state']);
  if (setup.datos?.hasPackage) return <Taller setup={setup.datos} />;
  if (setup.datos) return <Inicio setup={setup.datos} alCrear={setup.recargar} />;
  return <main class="arranque">{setup.error ? <ErrorLectura error={setup.error} alReintentar={setup.recargar} /> : <p>Abriendo la entrega…</p>}</main>;
}

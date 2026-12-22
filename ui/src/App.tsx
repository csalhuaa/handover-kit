import { useEffect } from 'preact/hooks';
import { DatosCtx, useCargaDatos } from './datos';
import { Lomo, SECCIONES } from './Lomo';
import { useRuta } from './router';
import { Bandeja } from './vistas/Bandeja';
import { Datos } from './vistas/Datos';
import { Evidencia } from './vistas/Evidencia';
import { Expediente } from './vistas/Expediente';
import { Hallazgos } from './vistas/Hallazgos';
import { Mesa } from './vistas/Mesa';
import { Acta } from './vistas/Acta';
import { Pronto } from './vistas/Pronto';

export function App() {
  const datos = useCargaDatos();
  const { vista } = useRuta();
  const { params } = useRuta();
  const folio = datos.state?.folios.find((f) => f.type === (params.get('doc') ?? datos.state?.folios[0]?.type));
  const nombre = vista === 'expediente' ? (folio?.title ?? 'Expediente') : (SECCIONES.find((s) => s.vista === vista)?.nombre ?? 'Mesa de entrega');
  const producto = datos.state ? ` · ${datos.state.product.name} v${datos.state.product.version}` : '';

  useEffect(() => {
    document.title = `${nombre}${producto}`;
  }, [nombre, producto]);

  return (
    <DatosCtx.Provider value={datos}>
      <button class="saltar" type="button" onClick={() => document.getElementById('contenido')?.focus()}>Saltar al contenido</button>
      <div class="expediente">
        <Lomo vista={vista} />
        {vista === 'mesa' ? <Mesa /> : vista === 'bandeja' ? <Bandeja /> : vista === 'hallazgos' ? <Hallazgos /> : vista === 'datos' ? <Datos /> : vista === 'evidencia' ? <Evidencia /> : vista === 'expediente' ? <Expediente /> : vista === 'acta' ? <Acta /> : <Pronto vista={vista} />}
      </div>
    </DatosCtx.Provider>
  );
}

import { useDatos } from '../datos';
import { FormEntrega } from '../entrega';
import { Encabezado, ErrorLectura } from './comunes';

export function Ficha() {
  const { error, recargar } = useDatos();
  return (
    <main class="hoja" id="contenido" tabIndex={-1}>
      <div class="hoja-int">
        <ErrorLectura error={error} alReintentar={recargar} />
        <Encabezado titulo="Datos de la entrega"><p class="explica"><a href="#/mesa">Volver a Entrega</a></p></Encabezado>
        <FormEntrega />
      </div>
    </main>
  );
}

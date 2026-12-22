import { useDatos } from './datos';
import { hace } from './format';

/** «El paquete cambió hace 1 min: Manual de usuario, hallazgos». Se deduce de los archivos, no de una conexión con el agente. */
export function TarjetaActividad() {
  const { actividad, trabajando } = useDatos();
  if (!trabajando || !actividad?.at) return null;
  return (
    <section class="actividad" aria-label="Actividad en el paquete">
      <p role="status"><strong>El agente parece estar trabajando.</strong> El paquete cambió {hace(actividad.at)}: {actividad.changes.join(', ')}.</p>
      <p class="ayuda">Espera a que termine antes de copiar el encargo otra vez. Se deduce de los archivos que cambian: handover no está conectado con el agente.</p>
    </section>
  );
}

import type { ComponentChildren } from 'preact';
import { useDatos } from '../datos';

/** Mensaje de error de lectura con su salida. */
export function ErrorLectura({ error, alReintentar }: { error: string | null; alReintentar: () => void }) {
  if (!error) return null;
  return (
    <div class="error" role="alert">
      <p>{error}</p>
      <button class="boton sec" type="button" onClick={alReintentar}>Reintentar</button>
    </div>
  );
}

/** La línea del producto, el título de la pantalla y su resumen. */
export function Encabezado({ titulo, children }: { titulo: string; children?: ComponentChildren }) {
  const { state } = useDatos();
  return (
    <>
      <p class="producto">{state ? `${state.product.name} v${state.product.version}` : ' '}</p>
      <h1>{titulo}</h1>
      {children}
    </>
  );
}

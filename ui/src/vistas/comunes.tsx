import type { ComponentChildren } from 'preact';
import { findBracketedMarkers } from '../../../src/markers';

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

/** Título de la pantalla, su resumen y sus acciones. */
export function Encabezado({ titulo, acciones, children }: { titulo: string; acciones?: ComponentChildren; children?: ComponentChildren }) {
  return (
    <header class="encabezado">
      <div>
        <h1>{titulo}</h1>
        {children}
      </div>
      {acciones && <div class="fila-botones">{acciones}</div>}
    </header>
  );
}

const PARTES = /`([^`]+)`|\*\*([^*]+)\*\*|(\[(?:[Pp]or (?:confirmar|verificar)|[Tt]o be (?:confirmed|verified))\b[^\]\n]*\]|\bTBD\b|\bTODO\b(?=:))/g; // «TODO los» en mayúsculas es español; la marca lleva dos puntos

/** Texto de los archivos del paquete: resalta lo que falta confirmar y muestra `código` y **negrita** como tales. */
export function conMarcas(texto: string): ComponentChildren[] {
  const salida: ComponentChildren[] = [];
  let ultimo = 0;
  for (const m of texto.matchAll(PARTES)) {
    salida.push(texto.slice(ultimo, m.index));
    const [todo, codigo, fuerte, falta] = m;
    if (falta) salida.push(<mark>{falta}</mark>);
    else if (codigo) salida.push(findBracketedMarkers(codigo)[0]?.raw === codigo ? <mark>{codigo}</mark> : <code>{codigo}</code>);
    else salida.push(<strong>{conMarcas(fuerte)}</strong>);
    ultimo = (m.index ?? 0) + todo.length;
  }
  salida.push(texto.slice(ultimo));
  return salida;
}

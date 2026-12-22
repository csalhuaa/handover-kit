import type { ComponentChildren } from 'preact';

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

const MARCA = /\[por confirmar\]|\bTBD\b|\bTODO\b/gi;

/** Resalta lo que falta confirmar dentro de un texto. */
export function conMarcas(texto: string) {
  const partes: Array<string | { m: string }> = [];
  let ultimo = 0;
  for (const m of texto.matchAll(MARCA)) {
    partes.push(texto.slice(ultimo, m.index), { m: m[0] });
    ultimo = (m.index ?? 0) + m[0].length;
  }
  partes.push(texto.slice(ultimo));
  return partes.map((p) => (typeof p === 'string' ? p : <mark>{p.m}</mark>));
}

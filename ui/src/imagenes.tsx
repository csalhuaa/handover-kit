import { descarga } from './api';
import { Icono } from './iconos';

/** Los dibujos de la guía visual como imágenes sueltas, para diapositivas o chat. */
export function Imagenes({ imagenes }: { imagenes?: Array<{ name: string; url: string }> }) {
  if (!imagenes?.length) return null;
  return (
    <details class="imagenes-sueltas">
      <summary class="boton plano"><Icono n="bajar" />Imágenes ({imagenes.length})</summary>
      <ul>
        {imagenes.map((i) => (
          <li key={i.name}><a href={descarga(i.url)} download>{i.name}</a></li>
        ))}
      </ul>
    </details>
  );
}

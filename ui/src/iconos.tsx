import type { ComponentChildren } from 'preact';

/** Iconos de trazo de 16 px, dibujados para esta interfaz. Siempre decorativos: el texto o aria-label va en el control. */
const TRAZOS = {
  entrega: <><path d="M2.5 5.5 8 2.5l5.5 3v5L8 13.5l-5.5-3z" /><path d="M2.5 5.5 8 8.5l5.5-3M8 8.5v5" /></>,
  resolver: <><path d="M2.5 9.5V3.5h11v6" /><path d="M2.5 9.5h3l1 2h3l1-2h3v3.5h-11z" /></>,
  verificar: <><path d="M8 2 3 4v4c0 3 2.2 5 5 6 2.8-1 5-3 5-6V4z" /><path d="m5.8 8 1.6 1.6L10.4 6.5" /></>,
  datos: <><path d="M2.5 3.500h11v9h-11z" /><path d="M2.5 6.500h11M6.5 6.500v6" /></>,
  imagenes: <><path d="M2.5 3.500h11v9h-11z" /><path d="m2.5 11 3-3 2.5 2.5 2-2 3.5 3" /></>,
  aceptar: <><path d="M4 2.500h8v11H4z" /><path d="m6 6 .8.8L8.3 5.300M6 10l.8.8 1.5-1.500M10 6.200h.500M10 10.200h.5" /></>,
  herramientas: <path d="M10.3 2.6a3.4 3.4 0 0 0-4 4.5L2.5 11a1.6 1.6 0 0 0 2.3 2.3l3.9-3.8a3.4 3.4 0 0 0 4.5-4l-2.1 2.1-2.3-.6-.6-2.3z" />,
  buscar: <><circle cx="7" cy="7" r="4.2" /><path d="m10.2 10.2 3.3 3.3" /></>,
  panelIzq: <><path d="M2.5 3h11v10h-11z" /><path d="M6 3v10" /></>,
  panelDer: <><path d="M2.5 3h11v10h-11z" /><path d="M10 3v10" /></>,
  cerrar: <path d="m4 4 8 8M12 4l-8 8" />,
  mas: <path d="M8 3v10M3 8h10" />,
  menos: <path d="M3 8h10" />,
  ampliar: <path d="M6 2.500H2.500V6M10 2.500h3.500V6M6 13.500H2.500V10M10 13.500h3.500V10" />,
  ajustar: <><path d="M2.5 3.500h11v9h-11z" /><path d="M5.5 6.500h5v3h-5z" /></>,
  detalle: <><circle cx="8" cy="8" r="5.5" /><path d="M8 7.300v3.400M8 5.200v.1" /></>,
  compilar: <><path d="M13 8a5 5 0 1 1-1.6-3.7" /><path d="M13.3 2.300v2.900h-2.9" /></>,
  bajar: <path d="M8 2.500v7.500M4.8 7 8 10.2 11.2 7M3 13.300h10" />,
  comentar: <path d="M2.5 3h11v7.500H8L5 13.300v-2.800H2.500z" />,
  copiar: <><path d="M5.5 5.500h8v8h-8z" /><path d="M10.5 5.500v-3h-8v8h3" /></>,
  izquierda: <path d="M10 3.5 5.5 8l4.5 4.5" />,
  derecha: <path d="M6 3.5 10.5 8 6 12.5" />,
  arriba: <path d="M3.5 10 8 5.500 12.500 10" />,
  abajo: <path d="M3.5 6 8 10.5 12.5 6" />,
  fuera: <path d="M9 3h4v4M13 3 7.5 8.500M11 9.500V13H3V5h3.5" />,
  tema: <><circle cx="8" cy="8" r="5.5" /><path d="M8 2.500a5.5 5.5 0 0 1 0 11z" fill="currentColor" /></>,
  menu: <path d="M2.5 4.500h11M2.5 8h11M2.5 11.500h11" />,
  visto: <path d="m3 8.5 3.3 3.300L13 4.8" />,
  agente: <><path d="M3 5.500h10v7H3z" /><path d="M8 5.500V3M6 8.500v1M10 8.500v1M1.5 8v2M14.5 8v2" /></>,
} satisfies Record<string, ComponentChildren>;

export type NombreIcono = keyof typeof TRAZOS;

export function Icono({ n, t = 16 }: { n: NombreIcono; t?: number }) {
  return (
    <svg class="icono" width={t} height={t} viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      {TRAZOS[n]}
    </svg>
  );
}

export const corto = (commit: string | null): string | null => (commit ? commit.slice(0, 7) : null);

export const plural = (n: number, uno: string, varios: string): string => `${n} ${n === 1 ? uno : varios}`;

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

const hora = (d: Date): string => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

/** «hace 2 min», «hace 3 h», «hace 2 días». */
export function hace(iso: string, ahora = new Date()): string {
  const seg = Math.max(0, Math.round((ahora.getTime() - new Date(iso).getTime()) / 1000));
  if (seg < 45) return 'hace unos segundos';
  const min = Math.round(seg / 60);
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? 'hace 1 día' : `hace ${d} días`;
}

/** «Hoy 09:20», «Ayer 18:02», «14 dic 09:20». */
export function fechaBuild(iso: string | null, ahora = new Date()): string {
  if (!iso) return 'Sin compilar';
  const d = new Date(iso);
  const dia = (x: Date): number => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((dia(ahora) - dia(d)) / 86_400_000);
  if (diff === 0) return `Hoy ${hora(d)}`;
  if (diff === 1) return `Ayer ${hora(d)}`;
  return `${d.getDate()} ${MESES[d.getMonth()]} ${hora(d)}`;
}

/** «21 DIC 2026», para el borde del sello. */
export function fechaSello(iso: string): string {
  const d = new Date(iso);
  return `${d.getDate()} ${MESES[d.getMonth()].toUpperCase()} ${d.getFullYear()}`;
}

/** El archivo sin el prefijo `documents/`, para que quepa en el margen. */
export const rutaCorta = (file: string): string => file.replace(/^documents\//, '');

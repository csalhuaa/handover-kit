export const corto = (commit: string | null): string | null => (commit ? commit.slice(0, 7) : null);

/** Hoy como «2026-12-21», en hora local. */
export function hoy(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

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

/** «14 dic 2026» a partir de «2026-12-14», sin corrimientos de zona horaria. */
export function fechaDia(texto: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(texto);
  if (!m) return texto;
  return `${Number(m[3])} ${MESES[Number(m[2]) - 1] ?? m[2]} ${m[1]}`;
}

/** 1250 ms como «1,3 s»; 95000 ms como «1 min 35 s». */
export function duracion(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  const s = ms / 1000;
  if (s < 60) return `${s.toLocaleString('es', { maximumFractionDigits: 1 })} s`;
  return `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`;
}

/** Lo que falta comprobar llega sin verbo («ruta del SDK…»); con él se entiende fuera del documento. */
export const tituloPendiente = (i: { rule: string; title: string }): string => (i.rule === 'pending-verification' ? `Comprobar: ${i.title}` : i.title);

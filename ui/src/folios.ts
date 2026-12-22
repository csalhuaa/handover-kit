import type { FolioInfo } from '../../src/ui/contract';
import { plural } from './format';

export type Marca = 'vigente' | 'aviso' | 'viejo' | 'error';

export interface Situacion {
  marca: Marca;
  /** Texto corto para el lomo, vacío si está vigente. */
  corto: string;
  /** Texto para la tabla de folios. */
  largo: string;
}

export function situacion(f: FolioInfo): Situacion {
  // Una plantilla no tiene errores que contar: todavía no hay documento.
  if (f.content === 'template') return { marca: 'viejo', corto: 'sin escribir', largo: 'Sin escribir' };
  const partes: string[] = [];
  let marca: Marca = 'vigente';
  if (f.lintErrors > 0) {
    marca = 'error';
    partes.push(plural(f.lintErrors, 'error de formato', 'errores de formato'));
  }
  if (f.build !== 'fresh') {
    if (marca === 'vigente') marca = 'viejo';
    partes.push(f.build === 'missing' ? 'Sin compilar' : 'Desactualizado');
  }
  if (f.pending > 0 || f.lintWarnings > 0) {
    if (marca === 'vigente') marca = 'aviso';
    partes.push(f.pending > 0 ? `${f.pending} por confirmar` : plural(f.lintWarnings, 'aviso', 'avisos'));
  }
  const largo = partes.length ? partes.join(', ') : 'Vigente';
  const corto = f.lintErrors > 0
    ? plural(f.lintErrors, 'error', 'errores')
    : f.build === 'missing' ? 'sin compilar'
    : f.build === 'stale' ? 'desactualizado'
    : f.pending > 0 ? plural(f.pending, 'pendiente', 'pendientes')
    : f.lintWarnings > 0 ? plural(f.lintWarnings, 'aviso', 'avisos')
    : '';
  return { marca, corto, largo };
}

export const ESTADO_DOC = { draft: 'borrador', review: 'en revisión', final: 'final' } as const;

export const TITULO_MARCA: Record<Marca, string> = { vigente: 'Vigente', aviso: 'Con observaciones', viejo: 'Desactualizado', error: 'Con errores' };

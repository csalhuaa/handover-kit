import type { FolioInfo } from '../../src/ui/contract';
import { plural } from './format';

export type Marca = 'vigente' | 'aviso' | 'viejo' | 'error';

export interface Situacion {
  marca: Marca;
  /** Texto corto para el lomo, vacío si está vigente. */
  corto: string;
  /** Texto para la tabla de folios. */
  largo: string;
  /** El tramo de `largo` sobre datos de la entrega que faltan, y el primer dato: es un enlace al formulario. */
  falta?: { texto: string; campo: string };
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
  const datos = f.dataMissing.length;
  if (f.build !== 'fresh') {
    if (marca === 'vigente') marca = 'viejo';
    partes.push(f.build === 'missing' ? 'Sin compilar' : f.staleByData ? 'Desactualizado: cambió un dato de la entrega' : 'Desactualizado');
  } else if (datos) partes.push('Compilado');
  const falta = datos ? `${datos === 1 ? 'falta' : 'faltan'} ${plural(datos, 'dato', 'datos')} de la entrega` : '';
  if (falta) {
    if (marca === 'vigente') marca = 'aviso';
    partes.push(falta);
  }
  if (f.pending > 0 || f.lintWarnings > 0) {
    if (marca === 'vigente') marca = 'aviso';
    partes.push(f.pending > 0 ? plural(f.pending, 'pendiente', 'pendientes') : plural(f.lintWarnings, 'aviso', 'avisos'));
  }
  const largo = partes.length ? partes.join(', ') : 'Al día';
  const corto = f.lintErrors > 0
    ? plural(f.lintErrors, 'error', 'errores')
    : f.build === 'missing' ? 'sin compilar'
    : f.build === 'stale' ? 'desactualizado'
    : datos ? `${datos === 1 ? 'falta' : 'faltan'} ${plural(datos, 'dato', 'datos')}`
    : f.pending > 0 ? plural(f.pending, 'pendiente', 'pendientes')
    : f.lintWarnings > 0 ? plural(f.lintWarnings, 'aviso', 'avisos')
    : '';
  return { marca, corto, largo, ...(falta ? { falta: { texto: falta, campo: f.dataMissing[0].field } } : {}) };
}

export const ESTADO_DOC = { draft: 'borrador', review: 'en revisión', final: 'final' } as const;

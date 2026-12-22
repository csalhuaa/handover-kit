import type { EvidenceItem } from '../../src/ui/contract';

export type MarcaEvidencia = 'fresh' | 'stale' | 'missing' | 'orphan' | 'recipe';

export function marcaDe(e: EvidenceItem): { clave: MarcaEvidencia; texto: string } {
  if (e.state === 'missing') return { clave: 'missing', texto: 'Falta' };
  if (e.state === 'stale') return { clave: 'stale', texto: 'Desactualizada' };
  if (e.orphan) return { clave: 'orphan', texto: 'Sin usar' };
  if (e.missingRecipe) return { clave: 'recipe', texto: 'Sin receta' };
  return { clave: 'fresh', texto: 'Vigente' };
}

export const requiereAtencion = (e: EvidenceItem): boolean => marcaDe(e).clave !== 'fresh';

export const EXPLICA: Record<MarcaEvidencia, string> = {
  fresh: 'Corresponde al commit entregado.',
  stale: 'Cambió lo que la genera después de tomarla. Vuelve a generarla para que muestre la versión entregada.',
  missing: 'El documento la usa, pero el archivo no está en el paquete.',
  orphan: 'Está en la carpeta, pero ningún documento la usa. Bórrala o enlázala desde un documento.',
  recipe: 'El documento la usa, pero no tiene receta para volver a tomarla.',
};

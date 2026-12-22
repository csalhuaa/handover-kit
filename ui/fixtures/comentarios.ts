import type { ReviewItem } from '../../src/ui/contract';

const ARCHIVO = 'documents/manual-usuario/manual.md';

/** Comentarios anclados del manual de usuario en el modo de desarrollo: uno abierto de un solo bloque, uno que cruza dos bloques, uno resuelto y uno desactualizado. */
export function comentariosIniciales(): ReviewItem[] {
  const base = { reply: null, resolvedAt: null, resolution: null } as const;
  return [
    {
      ...base,
      id: 'R-0101',
      kind: 'comment',
      status: 'open',
      target: { document: 'manual-usuario', file: ARCHIVO, line: 20, lineEnd: 20, sha256: null, quote: 'una contraseña de al menos ocho caracteres' },
      prompt: 'El backend exige diez caracteres como mínimo. Corregir el número aquí y en la sección de problemas.',
      createdAt: '2026-12-20T15:10:00Z',
    },
    {
      ...base,
      id: 'R-0102',
      kind: 'comment',
      status: 'open',
      target: { document: 'manual-usuario', file: ARCHIVO, line: 12, lineEnd: 14, sha256: null, quote: 'guardarla para usarla sin conexión. Si algo no queda claro, escribe a soporte@arequipa.example' },
      prompt: 'Unir estas dos ideas en una sola frase de apertura y poner el horario de la mesa de ayuda.',
      createdAt: '2026-12-20T15:12:00Z',
    },
    {
      ...base,
      id: 'R-0098',
      kind: 'comment',
      status: 'resolved',
      target: { document: 'manual-usuario', file: ARCHIVO, line: 38, lineEnd: 38, sha256: null, quote: 'Cada usuario puede guardar hasta 50 rutas' },
      prompt: 'No es verdad para los guías: pueden guardar 200.',
      createdAt: '2026-12-18T09:30:00Z',
      resolvedAt: '2026-12-19T11:00:00Z',
      resolution: 'Se aclaró que el límite depende del tipo de cuenta y se remite a la tabla 1.',
    },
    {
      ...base,
      id: 'R-0099',
      kind: 'comment',
      status: 'open',
      outdated: true,
      target: { document: 'manual-usuario', file: ARCHIVO, line: 32, lineEnd: 32, sha256: null, quote: 'toca Cerca de ti' },
      prompt: 'El botón se llama distinto en la versión 2.0.',
      createdAt: '2026-12-17T16:45:00Z',
    },
  ];
}

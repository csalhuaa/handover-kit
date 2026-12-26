import type { SetupResponse } from '../../src/ui/contract';
import { state } from './index';

const CATALOGO: Array<[string, string, string, boolean]> = [
  ['manual-usuario', 'Manual de usuario', 'MU', true],
  ['manual-despliegue', 'Manual de despliegue', 'MD', true],
  ['informe-verificacion', 'Informe de verificación', 'IVF', false],
  ['acta-entrega', 'Acta de entrega', 'AE', true],
  ['pruebas-aceptacion', 'Plan y casos de pruebas de aceptación', 'PA', true],
  ['notas-version', 'Notas de versión', 'NV', true],
  ['manual-tecnico', 'Manual técnico', 'MT', true],
  ['diccionario-datos', 'Diccionario de datos', 'DD', false],
  ['dependencias-licencias', 'Inventario de dependencias y licencias', 'IL', false],
  ['guias-rapidas', 'Guías rápidas', 'GR', false],
  ['guia-visual', 'Guía visual', 'GV', false],
];

export const arranque = (hasPackage: boolean): SetupResponse => ({
  hasPackage,
  packageDir: 'docs/handover',
  repo: { name: 'appexplorer', isGit: true, branch: 'main', commit: '55dc362b70e0c4a1d9e83f7a6b2c14d05e9f8a31', dirty: false },
  suggested: { name: 'AppExplorer', version: '2.0', prefix: 'APP' },
  documents: CATALOGO.map(([type, title, code, recommended]) => ({ type, title, code, recommended, exists: hasPackage && state.folios.some((f) => f.type === type) })),
  kit: { version: '2.12.0', command: 'handover', onPath: true, skillsDir: 'C:/kit/skills' },
});

/** Un PDF mínimo y válido de tres páginas A4. */
export function pdfDeEjemplo(): string {
  const objetos = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Count 3/Kids[4 0 R 6 0 R 8 0 R]>>', '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>'];
  for (let n = 1; n <= 3; n++) {
    const texto = `BT /F1 32 Tf 60 700 Td (Pagina ${n}) Tj ET`;
    objetos.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</Font<</F1 3 0 R>>>>/Contents ${3 + n * 2} 0 R>>`, `<</Length ${texto.length}>>stream\n${texto}\nendstream`);
  }
  let pdf = '%PDF-1.4\n';
  const donde: number[] = [];
  objetos.forEach((o, i) => {
    donde.push(pdf.length);
    pdf += `${i + 1} 0 obj${o}endobj\n`;
  });
  const xref = pdf.length;
  return `${pdf}xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n${donde.map((d) => `${String(d).padStart(10, '0')} 00000 n \n`).join('')}trailer<</Size ${objetos.length + 1}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`;
}

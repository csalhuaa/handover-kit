import type { EvidenceItem, EvidenceResponse } from '../../src/ui/contract';

const captura = (document: string, nombre: string, extra: Partial<EvidenceItem> = {}): EvidenceItem => ({
  kind: 'capture',
  document,
  file: `documents/${document}/captures/${nombre}.png`,
  url: `/api/asset?path=${encodeURIComponent(`documents/${document}/captures/${nombre}.png`)}`,
  state: 'fresh',
  source: nombre,
  orphan: false,
  missingRecipe: false,
  width: 1280,
  height: 800,
  usedIn: extra.orphan ? [] : [{ document, file: `documents/${document}/manual.md`, line: 26, caption: `Pantalla ${nombre.replace(/-/g, ' ')}` }],
  sourceFile: null,
  sourceText: null,
  ...extra,
});

const diagrama = (document: string, nombre: string, extra: Partial<EvidenceItem> = {}): EvidenceItem => ({
  kind: 'diagram',
  document,
  file: `documents/${document}/diagramas/${nombre}.svg`,
  url: `/api/asset?path=${encodeURIComponent(`documents/${document}/diagramas/${nombre}.svg`)}`,
  state: 'fresh',
  source: `documents/${document}/diagramas/${nombre}.mmd`,
  orphan: false,
  missingRecipe: false,
  width: 960,
  height: 540,
  usedIn: [{ document, file: `documents/${document}/01-contenido.md`, line: 10, caption: `Diagrama de ${nombre.replace(/-/g, ' ')}` }],
  sourceFile: `documents/${document}/diagramas/${nombre}.mmd`,
  sourceText: 'flowchart LR\n  cliente[Cliente] --> api[API]\n  api --> bd[(Base de datos)]',
  ...extra,
});

export const evidence: EvidenceResponse = {
  items: [
    captura('manual-usuario', 'inicio'),
    captura('manual-usuario', 'buscar-ruta', { state: 'stale' }),
    captura('manual-usuario', 'guardar-ruta', { missingRecipe: true, source: null }),
    captura('manual-usuario', 'mapa-offline', { state: 'missing', width: null, height: null }),
    captura('manual-usuario', 'prueba-vieja', { orphan: true, source: null }),
    captura('manual-usuario', 'perfil'),
    diagrama('manual-tecnico', 'arquitectura'),
    diagrama('manual-tecnico', 'despliegue', { state: 'stale' }),
    diagrama('diccionario-datos', 'er-rutas', { width: 1200, height: 800 }),
    captura('pruebas-aceptacion', 'flujo-publico'),
  ],
};

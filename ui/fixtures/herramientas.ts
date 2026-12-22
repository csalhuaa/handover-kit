import type { ToolsResponse, ToolStatus } from '../../src/ui/contract';

const tool = (id: ToolStatus['id'], name: string, ready: boolean, need: ToolStatus['need'], reason: string, extra: Partial<ToolStatus> = {}): ToolStatus => ({
  id,
  name,
  ready,
  purpose: `Para qué sirve ${name}.`,
  need,
  reason,
  location: null,
  version: null,
  install: [],
  hint: null,
  ...extra,
});

export const herramientas = (): ToolsResponse => ({
  checkedAt: new Date().toISOString(),
  tools: [
    tool('pdf', 'Microsoft Word', true, 'required', '6 documentos se entregan también en PDF.'),
    tool('chromium', 'Chromium (Playwright)', false, 'required', 'La entrega tiene 3 diagramas Mermaid y 12 capturas.', { install: [{ where: 'En la terminal', command: 'npx playwright install chromium' }] }),
    tool('drawio', 'draw.io', false, 'recommended', 'Los diagramas de arquitectura y despliegue del manual técnico se ven mejor hechos con draw.io.', { install: [{ where: 'En la terminal', command: 'winget install --id JGraph.Draw -e' }] }),
    tool('adb', 'adb (Android)', false, 'unused', 'No hay una app Android configurada.'),
    tool('git', 'Git', true, 'required', 'La entrega se identifica con el commit del repositorio.'),
    tool('node', 'Node.js', true, 'required', 'El kit funciona con Node.js.', { version: '22.3.0' }),
  ],
});

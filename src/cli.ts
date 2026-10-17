#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { HandoverStorage } from './state/storage.js';
import { runPlaywrightCaptureHud } from './capture/playwright-hud.js';
import { runAdbCaptureSession } from './capture/adb-capture.js';

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      projectRoot: { type: 'string', default: process.cwd() },
      role: { type: 'string' },
      workflow: { type: 'string' },
      device: { type: 'string' },
      force: { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false }
    }
  });

  if (values.help || positionals.length === 0) {
    console.error(`
Handover CLI - Captura Asistida y Generador de Traspaso Técnico ISO

Uso:
  handover capture [opciones]

Opciones:
  --projectRoot <ruta>  Ruta raíz del proyecto documentado (default: cwd)
  --role <id>           Filtrar flujos de un rol específico
  --workflow <id>       Filtrar o recapturar un flujo específico
  --device <id>         ID de dispositivo ADB (solo proyectos MOBILE)
  --force               Forzar recaptura de pasos ya capturados
  -h, --help            Muestra este mensaje de ayuda
`);
    return;
  }

  const command = positionals[0];

  if (command === 'capture') {
    const storage = new HandoverStorage(values.projectRoot!);
    const state = await storage.loadState();

    console.error(`[Handover CLI] Iniciando captura para "${state.project.name}" (${state.project.type})`);

    if (state.project.type === 'WEB') {
      const result = await runPlaywrightCaptureHud(storage, {
        filterRoleId: values.role,
        filterWorkflowId: values.workflow,
        forceRecapture: values.force
      });
      console.error(`[Handover CLI] ${result.message}`);
    } else if (state.project.type === 'MOBILE') {
      const result = await runAdbCaptureSession(storage, {
        deviceId: values.device,
        filterWorkflowId: values.workflow
      });
      console.error(`[Handover CLI] ${result.message}`);
    } else {
      console.error('[Handover CLI] Proyectos de tipo API no requieren capturas.');
    }
  } else {
    console.error('Uso: handover capture [--projectRoot <path>] [--role <id>] [--workflow <id>] [--force]');
  }
}

main().catch(err => {
  console.error('[Handover CLI Fatal Error]', err);
  process.exit(1);
});

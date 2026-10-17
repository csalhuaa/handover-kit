#!/usr/bin/env node
import { parseArgs } from 'node:util';
import path from 'node:path';
import fs from 'node:fs/promises';
import { HandoverStorage } from './state/storage.js';
import { runPlaywrightCaptureHud } from './capture/playwright-hud.js';
import { runAdbCaptureSession } from './capture/adb-capture.js';
import { executeCompileDeliverables } from './tools/compile-docs.tool.js';
import { runIsoQualityLinter } from './tools/linter.js';

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      projectRoot: { type: 'string', default: process.cwd() },
      role: { type: 'string' },
      workflow: { type: 'string' },
      device: { type: 'string' },
      force: { type: 'boolean', default: false },
      draft: { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false }
    }
  });

  if (values.help || positionals.length === 0) {
    console.log(`
Handover CLI - Generador Determinista de Traspaso Técnico ISO 26514 / ISO 29110

Uso:
  handover <comando> [opciones]

Comandos:
  status                Muestra el estado del proyecto, flujos y capturas pendientes
  capture               Inicia el HUD visual de captura interactiva en el navegador
  compile               Valida bajo norma ISO y compila los PDFs y el tour Driver.js

Opciones:
  --projectRoot <ruta>  Ruta raíz del proyecto documentado (default: directorio actual)
  --role <id>           Filtrar flujos de un rol específico (solo en capture)
  --workflow <id>       Filtrar o recapturar un flujo específico
  --device <id>         ID de dispositivo ADB (para proyectos MOBILE)
  --force               Forzar recaptura de pasos ya capturados
  --draft               Permite compilar en borrador aunque existan capturas pendientes
  -h, --help            Muestra este mensaje de ayuda
`);
    return;
  }

  const command = positionals[0];
  const projectRoot = path.resolve(values.projectRoot || process.cwd());
  const storage = new HandoverStorage(projectRoot);

  if (command === 'status') {
    try {
      const state = await storage.loadState();
      console.log(`\n================================================================`);
      console.log(`  ESTADO DE DOCUMENTACIÓN HANDOVER: ${state.project.name}`);
      console.log(`================================================================`);
      console.log(`Código:      ${state.project.codeName}`);
      console.log(`Versión:     v${state.project.version}`);
      console.log(`Perfil ISO:  ${state.project.isoProfile}`);
      console.log(`Cliente:     ${state.project.organizationOrClient}`);
      console.log(`Tipo:        ${state.project.type}`);
      console.log(`URL Base:    ${state.project.baseUrl || 'No configurada'}`);
      console.log(`\nRoles Registrados (${state.roles.length}):`);
      for (const r of state.roles) {
        console.log(`  - [${r.id}] ${r.name}`);
      }

      console.log(`\nFlujos Documentados (${state.workflows.length}):`);
      let totalSteps = 0;
      let pendingSteps = 0;
      for (const wf of state.workflows) {
        const wfPending = wf.steps.filter(s => s.status === 'PENDING_CAPTURE').length;
        totalSteps += wf.steps.length;
        pendingSteps += wfPending;
        const violations = runIsoQualityLinter(wf, state.project.isoProfile);
        const lintStatus = violations.length === 0 ? '✓ ISO OK' : `⚠ ${violations.length} avisos ISO`;
        console.log(`  • [${wf.id}] ${wf.title} (Rol: ${wf.roleId})`);
        console.log(`    Pasos: ${wf.steps.length} | Pendientes: ${wfPending} | Linter: ${lintStatus}`);
      }

      console.log(`\nResumen de Capturas:`);
      console.log(`  Total Pasos:       ${totalSteps}`);
      console.log(`  Capturados:        ${totalSteps - pendingSteps}`);
      console.log(`  Pendientes:        ${pendingSteps}`);

      const distDir = storage.paths.distDir;
      try {
        const files = await fs.readdir(distDir);
        const pdfs = files.filter(f => f.endsWith('.pdf'));
        console.log(`\nEntregables Compilados en .handover/dist/ (${pdfs.length} PDFs):`);
        for (const f of pdfs) {
          console.log(`  ✓ ${f}`);
        }
      } catch {
        console.log(`\nEntregables: Aún no compilados. Ejecute 'handover compile'.`);
      }
      console.log('');
    } catch (e: any) {
      console.error(`[Error] No se encontró un proyecto Handover inicializado en "${projectRoot}".`);
      console.error(`Pista: Inicialícelo mediante el servidor MCP 'handover_init_project'.`);
    }
    return;
  }

  if (command === 'compile') {
    console.log(`[Handover CLI] Compilando entregables para "${projectRoot}"...`);
    const result = await executeCompileDeliverables({
      projectRoot,
      allowPendingPlaceholders: values.draft
    });

    if (result.status === 'SUCCESS') {
      console.log(`\n✓ Compilación exitosa en: ${result.outputDirectory}`);
      for (const [k, p] of Object.entries(result.generatedFiles || {})) {
        console.log(`  - [${k}]: ${p}`);
      }
    } else if (result.status === 'BLOCKED_BY_PENDING_CAPTURES') {
      console.error(`\n⚠ Compilación bloqueada: Existen ${result.pendingCount} capturas pendientes.`);
      console.error(`  Ejecute 'handover capture' para capturarlas, o use '--draft' para compilar un borrador preliminar.`);
      process.exit(1);
    } else if (result.status === 'REJECTED_BY_ISO_LINTER') {
      console.error(`\n❌ Rechazado por ISO Linter:`);
      for (const v of result.violations || []) {
        console.error(`  - [${v.code}] ${v.message}`);
      }
      process.exit(1);
    } else {
      console.error(`\n❌ Fallo de compilación:`, result);
      process.exit(1);
    }
    return;
  }

  if (command === 'capture') {
    const state = await storage.loadState();

    if (state.workflows.length === 0) {
      console.log(`\n⚠ No hay flujos registrados en este proyecto.`);
      console.log(`  Pista: Registre flujos con el agente MCP o ejecute 'handover status' para revisar la configuración.\n`);
      return;
    }

    const allSteps = state.workflows.flatMap(w => w.steps);
    const pendingSteps = allSteps.filter(s => s.status === 'PENDING_CAPTURE');

    if (pendingSteps.length === 0 && !values.force) {
      console.log(`\n✓ Todos los pasos (${allSteps.length}/${allSteps.length}) ya fueron capturados previamente.`);
      console.log(`\n¿Querés volver a abrir el navegador Chromium para recapturar la interfaz?`);
      console.log(`  Ejecutá con --force para abrir todos:`);
      console.log(`    node dist/cli.js capture --force`);
      console.log(`\n  O recapturá un flujo en particular:`);
      for (const wf of state.workflows) {
        console.log(`    node dist/cli.js capture --workflow ${wf.id} --force`);
      }
      console.log('');
      return;
    }

    console.log(`\n[Handover CLI] Iniciando HUD de captura para "${state.project.name}" (${state.project.type})...`);

    if (state.project.type === 'WEB') {
      const result = await runPlaywrightCaptureHud(storage, {
        filterRoleId: values.role,
        filterWorkflowId: values.workflow,
        forceRecapture: values.force
      });
      console.log(`[Handover CLI] ${result.message}\n`);
    } else if (state.project.type === 'MOBILE') {
      const result = await runAdbCaptureSession(storage, {
        deviceId: values.device,
        filterWorkflowId: values.workflow
      });
      console.log(`[Handover CLI] ${result.message}\n`);
    } else {
      console.log('[Handover CLI] Los proyectos de tipo API no requieren capturas visuales.\n');
    }
    return;
  }

  console.error(`Comando desconocido "${command}". Ejecute 'handover --help' para ver los comandos válidos.`);
  process.exit(1);
}

main().catch(err => {
  console.error('[Handover CLI Fatal Error]', err);
  process.exit(1);
});

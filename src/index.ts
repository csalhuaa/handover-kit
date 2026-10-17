#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

import { InitProjectInputSchema, executeInitProject } from './tools/init-project.tool.js';
import { SetDeploymentInputSchema, executeSetDeployment } from './tools/set-deployment.tool.js';
import { UpsertWorkflowInputSchema, executeUpsertWorkflow } from './tools/upsert-workflow.tool.js';
import { CaptureSessionInputSchema, executeCaptureSession } from './tools/capture-session.tool.js';
import { CompileDocsInputSchema, executeCompileDeliverables } from './tools/compile-docs.tool.js';

const server = new McpServer({
  name: 'handover-mcp',
  version: '1.0.0'
});

// ============================================================================
// 1. REGISTRO DE LAS 5 HERRAMIENTAS (TOOLS)
// ============================================================================

server.tool(
  'handover_init_project',
  'Paso 1: Inicializa .handover/handover.json con metadatos del proyecto, perfil ISO, roles y datos del Acta.',
  InitProjectInputSchema.shape,
  async (args) => {
    try {
      const result = await executeInitProject(args as any);
      return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
    } catch (err: any) {
      console.error('[handover_init_project error]', err);
      return { isError: true, content: [{ type: 'text', text: err.message }] };
    }
  }
);

server.tool(
  'handover_set_deployment',
  'Paso 2: Registra el Runbook de despliegue leyendo Dockerfile, docker-compose, .env.example y scripts de inicio.',
  SetDeploymentInputSchema.shape,
  async (args) => {
    try {
      const result = await executeSetDeployment(args as any);
      return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
    } catch (err: any) {
      console.error('[handover_set_deployment error]', err);
      return { isError: true, content: [{ type: 'text', text: err.message }] };
    }
  }
);

server.tool(
  'handover_upsert_workflow',
  'Paso 3: Registra o actualiza un flujo de usuario por rol con pasos estables (stepId), selectores CSS y callouts.',
  UpsertWorkflowInputSchema.shape,
  async (args) => {
    try {
      const result = await executeUpsertWorkflow(args as any);
      return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
    } catch (err: any) {
      console.error('[handover_upsert_workflow error]', err);
      return { isError: true, content: [{ type: 'text', text: err.message }] };
    }
  }
);

server.tool(
  'handover_capture_session',
  'Paso 4: Reporta capturas pendientes o sugiere comando CLI para ejecutar captura interactiva desacoplada.',
  CaptureSessionInputSchema.shape,
  async (args) => {
    try {
      const result = await executeCaptureSession(args as any);
      return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
    } catch (err: any) {
      console.error('[handover_capture_session error]', err);
      return { isError: true, content: [{ type: 'text', text: err.message }] };
    }
  }
);

server.tool(
  'handover_compile_deliverables',
  'Paso 5: Valida bajo norma ISO y compila los 3 PDFs (Acta, Runbook, Manual) y tours.driver.json.',
  CompileDocsInputSchema.shape,
  async (args) => {
    try {
      const result = await executeCompileDeliverables(args as any);
      return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
    } catch (err: any) {
      console.error('[handover_compile_deliverables error]', err);
      return { isError: true, content: [{ type: 'text', text: err.message }] };
    }
  }
);

// ============================================================================
// 2. PROMPT NATIVO MAESTRO PARA AGENTES
// ============================================================================

server.prompt(
  'extract_and_document_project',
  'Instrucciones paso a paso para inspeccionar el repositorio y documentarlo conforme a ISO 26514.',
  {
    projectRoot: z.string().describe('Ruta absoluta al repositorio'),
    isoProfile: z.enum(['ISO_29110_SIMPLE', 'ISO_26514_MEDIUM', 'ISO_26514_COMPLEX'])
  },
  ({ projectRoot, isoProfile }) => ({
    messages: [
      {
        role: 'user',
        content: {
          type: 'text',
          text: `Actúa como un Ingeniero de Documentación Normativa ISO/IEC/IEEE 26514. Documenta el proyecto ubicado en "${projectRoot}" bajo el perfil "${isoProfile}".
Sigue este orden:
1. handover_init_project: escanea roles y estructura base.
2. handover_set_deployment: lee .env.example, Dockerfile y comandos de inicio.
3. handover_upsert_workflow: registra cada flujo por rol con su stepId estable, selectores CSS y callouts detallados sin frases vagas.
4. handover_capture_session: verifica capturas pendientes.`
        }
      }
    ]
  })
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('[handover-mcp] Servidor iniciado en StdioServerTransport');
}

main().catch((err) => {
  console.error('Fatal error running handover-mcp:', err);
  process.exit(1);
});

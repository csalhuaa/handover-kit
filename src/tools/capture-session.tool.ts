import { z } from 'zod';
import { HandoverStorage } from '../state/storage.js';
import { runPlaywrightCaptureHud } from '../capture/playwright-hud.js';
import { runAdbCaptureSession } from '../capture/adb-capture.js';

export const CaptureSessionInputSchema = z.object({
  projectRoot: z.string().describe('Ruta absoluta a la raíz del proyecto'),
  mode: z.enum(['STATUS_ONLY', 'LAUNCH_INTERACTIVE_CAPTURE']).default('STATUS_ONLY'),
  filterRoleId: z.string().optional().describe('Opcional: capturar solo los flujos de un rol específico'),
  filterWorkflowId: z.string().optional().describe('Opcional: capturar o recapturar un flujo específico'),
  forceRecapture: z.boolean().default(false).describe('Si es true, vuelve a capturar pasos aunque ya estén en estado CAPTURED')
});

export async function executeCaptureSession(input: z.infer<typeof CaptureSessionInputSchema>) {
  const storage = new HandoverStorage(input.projectRoot);
  const state = await storage.loadState();

  const pendingList = state.workflows.flatMap(wf =>
    wf.steps
      .filter(s => (input.forceRecapture ? s.status !== 'NOT_REQUIRED' : s.status === 'PENDING_CAPTURE'))
      .filter(() => (!input.filterRoleId ? true : wf.roleId === input.filterRoleId))
      .filter(() => (!input.filterWorkflowId ? true : wf.id === input.filterWorkflowId))
      .map(s => ({
        workflowId: wf.id,
        roleId: wf.roleId,
        stepId: s.stepId,
        stepOrder: s.order,
        actionTitle: s.actionTitle,
        route: s.route,
        placeholderHint: s.capturePlaceholderHint
      }))
  );

  const cliCommand = `npx handover-mcp capture --projectRoot "${input.projectRoot}"${input.filterRoleId ? ` --role "${input.filterRoleId}"` : ''}${input.filterWorkflowId ? ` --workflow "${input.filterWorkflowId}"` : ''}`;

  if (input.mode === 'STATUS_ONLY' || pendingList.length === 0) {
    return {
      status: 'STATUS_REPORT',
      projectType: state.project.type,
      pendingCapturesCount: pendingList.length,
      pendingItems: pendingList,
      recommendedCliCommand: cliCommand,
      note: 'Para evitar timeouts en clientes MCP (Claude Code, Cursor, Antigravity), las sesiones interactivas largas pueden ejecutarse en terminal mediante el CLI recomendado.'
    };
  }

  if (state.project.type === 'WEB') {
    return await runPlaywrightCaptureHud(storage, {
      filterRoleId: input.filterRoleId,
      filterWorkflowId: input.filterWorkflowId,
      forceRecapture: input.forceRecapture
    });
  }

  if (state.project.type === 'MOBILE') {
    return await runAdbCaptureSession(storage, {
      filterWorkflowId: input.filterWorkflowId
    });
  }

  return {
    status: 'SKIPPED',
    message: 'Los proyectos de tipo API no requieren sesión de captura visual.'
  };
}

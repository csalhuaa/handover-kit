import { z } from 'zod';
import { WorkflowSchema } from '../schema/handover.schema.js';
import { HandoverStorage } from '../state/storage.js';
import { runIsoQualityLinter } from './linter.js';

export const UpsertWorkflowInputSchema = z.object({
  projectRoot: z.string().describe('Ruta absoluta a la raíz del proyecto'),
  workflow: WorkflowSchema
});

export async function executeUpsertWorkflow(input: z.infer<typeof UpsertWorkflowInputSchema>) {
  const storage = new HandoverStorage(input.projectRoot);
  const state = await storage.loadState();

  // 1. Verificar que el rol exista
  const roleExists = state.roles.some(r => r.id === input.workflow.roleId);
  if (!roleExists) {
    throw new Error(
      `El rol "${input.workflow.roleId}" no está registrado. Roles válidos: ${state.roles.map(r => r.id).join(', ')}`
    );
  }

  // 2. Ejecutar Linter de Calidad ISO 26514 y scanner de secretos
  const violations = runIsoQualityLinter(input.workflow, state.project.isoProfile);
  if (violations.length > 0) {
    return {
      status: 'REJECTED_BY_ISO_LINTER',
      message: 'El flujo contiene redacción vaga, incumplimiento normativo o secretos en texto plano.',
      violations
    };
  }

  // 3. Preservar estado de capturas existentes si se está editando el flujo
  const existingIdx = state.workflows.findIndex(w => w.id === input.workflow.id);
  if (existingIdx >= 0) {
    const existingWf = state.workflows[existingIdx];
    input.workflow.steps = input.workflow.steps.map(newStep => {
      // 3.1 Comparar por stepId estable
      const oldStep = existingWf.steps.find(s => s.stepId === newStep.stepId);
      const contentFingerprint = `${newStep.route || ''}:${newStep.selector || ''}:${newStep.callouts.map(c => c.badgeNumber).join(',')}`;

      if (oldStep && oldStep.status === 'CAPTURED' && oldStep.screenshotPath) {
        // 3.2 Verificar que la huella visual no haya cambiado
        const isSameContent = !oldStep.fingerprint || oldStep.fingerprint === contentFingerprint;
        if (isSameContent) {
          return {
            ...newStep,
            status: 'CAPTURED',
            fingerprint: contentFingerprint,
            rawScreenshotPath: oldStep.rawScreenshotPath,
            annotatedScreenshotPath: oldStep.annotatedScreenshotPath,
            screenshotPath: oldStep.screenshotPath,
            callouts: newStep.callouts.map((c, i) => ({
              ...c,
              boundingBox: oldStep.callouts[i]?.boundingBox ?? c.boundingBox
            }))
          };
        }
      }

      return {
        ...newStep,
        fingerprint: contentFingerprint,
        status: state.project.type === 'API' ? 'NOT_REQUIRED' : 'PENDING_CAPTURE'
      };
    });
    state.workflows[existingIdx] = input.workflow;
  } else {
    input.workflow.steps = input.workflow.steps.map(s => ({
      ...s,
      fingerprint: `${s.route || ''}:${s.selector || ''}:${s.callouts.map(c => c.badgeNumber).join(',')}`,
      status: state.project.type === 'API' ? 'NOT_REQUIRED' : 'PENDING_CAPTURE'
    }));
    state.workflows.push(input.workflow);
  }

  await storage.saveState(state);

  const pendingCaptures = input.workflow.steps.filter(s => s.status === 'PENDING_CAPTURE').length;

  return {
    status: 'SUCCESS',
    workflowId: input.workflow.id,
    stepsRegistered: input.workflow.steps.length,
    pendingCaptures
  };
}

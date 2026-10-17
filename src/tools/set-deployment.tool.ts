import { z } from 'zod';
import { DeploymentRunbookSchema } from '../schema/handover.schema.js';
import { HandoverStorage } from '../state/storage.js';

export const SetDeploymentInputSchema = z.object({
  projectRoot: z.string().describe('Ruta absoluta a la raíz del proyecto'),
  deployment: DeploymentRunbookSchema
});

export async function executeSetDeployment(input: z.infer<typeof SetDeploymentInputSchema>) {
  const storage = new HandoverStorage(input.projectRoot);
  const state = await storage.loadState();

  if (
    state.project.isoProfile === 'ISO_26514_COMPLEX' &&
    (!input.deployment.backupAndRestoreProcedure || !input.deployment.rollbackProcedure)
  ) {
    throw new Error(
      'Rechazado por ISO Linter: El perfil ISO_26514_COMPLEX exige completar backupAndRestoreProcedure y rollbackProcedure.'
    );
  }

  state.deployment = input.deployment;
  await storage.saveState(state);

  return {
    status: 'SUCCESS',
    envVarsCount: input.deployment.envVariables.length,
    installStepsCount: input.deployment.installationSteps.length,
    message: 'Runbook de despliegue validado y guardado correctamente.'
  };
}

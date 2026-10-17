import { z } from 'zod';
import {
  ProjectMetadataSchema,
  RoleSchema,
  AcceptanceCertificateSchema
} from '../schema/handover.schema.js';
import { HandoverStorage } from '../state/storage.js';

export const InitProjectInputSchema = z.object({
  projectRoot: z.string().describe('Ruta absoluta a la raíz del repositorio a documentar'),
  project: ProjectMetadataSchema,
  roles: z.array(RoleSchema).min(1, 'Debe registrar al menos un rol en el sistema'),
  acceptance: AcceptanceCertificateSchema.optional()
});

export async function executeInitProject(input: z.infer<typeof InitProjectInputSchema>) {
  const storage = new HandoverStorage(input.projectRoot);
  const exists = await storage.exists();

  const previous = exists ? await storage.loadState() : null;

  const newState = await storage.saveState({
    project: input.project,
    roles: input.roles.map(role => ({
      ...role,
      authStorageStatePath: `.handover/auth/${role.id}.json`
    })),
    deployment: previous?.deployment,
    workflows: previous?.workflows ?? [],
    acceptance: input.acceptance ?? previous?.acceptance
  });

  return {
    status: 'SUCCESS',
    message: `Proyecto "${newState.project.name}" inicializado en ${storage.paths.rootDir}`,
    rolesRegistered: newState.roles.map(r => r.id),
    nextStep: 'Llame a handover_set_deployment para registrar el Runbook técnico, o a handover_upsert_workflow para registrar flujos.'
  };
}

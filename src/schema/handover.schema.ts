import { z } from 'zod';

// ============================================================================
// 1. ENUMS BASE (Tipología de Proyecto y Nivel de Estándar ISO)
// ============================================================================

export const ProjectTypeEnum = z.enum(['WEB', 'API', 'MOBILE']).describe(
  'WEB: Interfaz web en navegador (Playwright HUD + Driver.js). ' +
  'API: Backend puro o microservicio (documenta endpoints sin capturas UI). ' +
  'MOBILE: App móvil nativa (capturas por ADB o carpeta local).'
);

export const IsoProfileEnum = z.enum([
  'ISO_29110_SIMPLE',   // Proyectos pequeños/MVPs: Inicio rápido, flujos principales y despliegue básico.
  'ISO_26514_MEDIUM',   // Estándar profesional/académico: Separación por roles, reglas de formulario, troubleshooting y Runbook.
  'ISO_26514_COMPLEX'   // Licitaciones/Estado/Críticos: Control de versiones estricto, glosario, advertencias previas y rollback.
]);

export const CaptureStatusEnum = z.enum([
  'PENDING_CAPTURE',    // Placeholder registrado por el agente, pendiente de captura visual.
  'CAPTURED',           // Imagen capturada y verificada en .handover/screenshots/.
  'NOT_REQUIRED'        // Pasos conceptuales o endpoints API que no requieren imagen.
]);

export const IsoAlertTypeEnum = z.enum([
  'NOTE',               // Información complementaria (ISO 26514).
  'CAUTION',            // Posible pérdida de datos o fallo menor si se omite la indicación.
  'WARNING'             // Riesgo crítico de seguridad, privacidad o corrupción de sistema.
]);

// ============================================================================
// 2. METADATOS DEL PROYECTO Y CONTROL DOCUMENTAL (ISO/IEC/IEEE 26514 & 15289)
// ============================================================================

export const RevisionEntrySchema = z.object({
  version: z.string().regex(/^\d+\.\d+\.\d+$/, 'Formato semántico requerido, ej: 1.0.0'),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha requerida en formato YYYY-MM-DD'),
  author: z.string().min(3),
  description: z.string().min(10, 'Describa claramente el alcance de la versión')
});

export const GlossaryTermSchema = z.object({
  term: z.string().min(2),
  definition: z.string().min(10)
});

export const ProjectMetadataSchema = z.object({
  schemaVersion: z.string().default('1.0.0'),
  locale: z.enum(['es', 'en']).default('es'),
  name: z.string().min(3, 'Nombre oficial del sistema'),
  codeName: z.string().regex(/^[a-z0-9-]+$/, 'Slug en kebab-case, ej: sistema-gestion'),
  version: z.string().default('1.0.0'),
  type: ProjectTypeEnum,
  isoProfile: IsoProfileEnum,
  organizationOrClient: z.string().min(2, 'Cliente, institución o cátedra universitaria'),
  summary: z.string().min(30, 'Resumen ejecutivo del propósito del sistema (mínimo 30 caracteres)'),
  baseUrl: z.string().url().optional().describe('URL base para captura web en Playwright, ej: http://localhost:3000'),
  viewport: z.object({
    width: z.number().int().default(1280),
    height: z.number().int().default(800),
    deviceScaleFactor: z.number().default(2)
  }).default({ width: 1280, height: 800, deviceScaleFactor: 2 }),
  revisionHistory: z.array(RevisionEntrySchema).min(1),
  glossary: z.array(GlossaryTermSchema).default([])
});

// ============================================================================
// 3. RUNBOOK DE DESPLIEGUE Y OPERACIÓN TÉCNICA
// ============================================================================

export const EnvVariableSchema = z.object({
  key: z.string().min(2, 'Nombre exacto de la variable, ej: DATABASE_URL'),
  required: z.boolean().default(true),
  isSecret: z.boolean().default(false).describe('Si es true, se enmascara el valor en el PDF final'),
  exampleValue: z.string().describe('Formato o valor de ejemplo no sensible'),
  description: z.string().min(10, 'Propósito técnico de la variable')
});

export const DeployStepSchema = z.object({
  order: z.number().int().positive(),
  title: z.string().min(5),
  command: z.string().min(2, 'Comando exacto a ejecutar'),
  workingDirectory: z.string().default('.'),
  verificationCommandOrCheck: z.string().min(5, 'Cómo comprobar que el paso fue exitoso')
});

export const DeploymentRunbookSchema = z.object({
  architectureSummary: z.string().min(20, 'Descripción de los componentes de arquitectura y servicios'),
  prerequisites: z.array(z.string().min(3)).min(1, 'Requisitos de software/hardware con versiones'),
  envVariables: z.array(EnvVariableSchema).default([]),
  installationSteps: z.array(DeployStepSchema).min(1),
  healthCheckUrlOrCommand: z.string().min(5, 'Endpoint o comando de verificación de estado'),
  backupAndRestoreProcedure: z.string().optional().describe('Procedimiento de respaldo y restauración de datos'),
  rollbackProcedure: z.string().optional().describe('Procedimiento de reversión ante fallos de despliegue')
});

// ============================================================================
// 4. ROLES DE USUARIO Y PERSISTENCIA DE SESIÓN (storageState)
// ============================================================================

export const RoleSchema = z.object({
  id: z.string().regex(/^[a-z0-9-_]+$/, 'ID único del rol en minúsculas, ej: supervisor'),
  name: z.string().min(3, 'Nombre visible del rol, ej: Supervisor de Operaciones'),
  description: z.string().min(15, 'Alcance y responsabilidades del rol dentro del sistema'),
  permissionsSummary: z.array(z.string()).min(1, 'Lista de módulos o acciones autorizadas'),
  authStorageStatePath: z.string().optional().describe('Ruta a .handover/auth/<roleId>.json para reutilizar sesión en Playwright')
});

// ============================================================================
// 5. GLOBOS NUMERADOS (1, 2, 3) Y REGLAS DE FORMULARIO (Composite Steps)
// ============================================================================

export const CalloutAnnotationSchema = z.object({
  badgeNumber: z.number().int().positive().describe('Número del globo en la captura: 1, 2, 3...'),
  label: z.string().min(2, 'Etiqueta visible del campo o botón en la interfaz'),
  selector: z.string().optional().describe('Selector CSS/TestID del elemento para resaltado automático'),
  boundingBox: z.object({
    x: z.number(),
    y: z.number(),
    width: z.number(),
    height: z.number()
  }).optional().describe('Coordenadas capturadas por Playwright al interactuar con el DOM'),
  fieldType: z.enum(['TEXT', 'NUMBER', 'SELECT', 'DATE', 'FILE', 'CHECKBOX', 'BUTTON', 'INFO']).default('TEXT'),
  isRequired: z.boolean().default(true),
  instructionOrRule: z.string().min(10, 'Instrucción de llenado y regla de negocio extraída del código'),
  validationErrorMessage: z.string().optional().describe('Mensaje de error exacto definido en las validaciones del código'),
  exampleValue: z.string().optional().describe('Valor de ejemplo no confidencial para orientar la captura o al usuario'),
  options: z.array(z.string()).optional().describe('Opciones disponibles si el campo es de tipo SELECT'),
  constraints: z.string().optional().describe('Límites o formato requerido, ej: min 8 car, formato RFC')
});

// ============================================================================
// 6. PASOS DE UN FLUJO (Soporte Unificado para WEB, MOBILE y API)
// ============================================================================

export const StepAlertSchema = z.object({
  type: IsoAlertTypeEnum,
  message: z.string().min(10, 'Advertencia que se renderiza ANTES de la instrucción del paso (norma ISO 26514)')
});

export const ApiEndpointDetailSchema = z.object({
  method: z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']),
  path: z.string().startsWith('/'),
  headers: z.record(z.string(), z.string()).optional(),
  requestBodySample: z.string().optional(),
  responseSuccessSample: z.string(),
  errorStatusCodes: z.array(z.object({
    code: z.number().int(),
    meaning: z.string()
  })).default([])
});

export const WorkflowStepSchema = z.object({
  stepId: z.string().regex(/^[a-z0-9-_]+$/, 'ID único y estable del paso, ej: step-login-btn'),
  order: z.number().int().positive(),
  actionTitle: z.string().min(4, 'Título breve de la acción, ej: Completar formulario de solicitud'),
  instruction: z.string().min(15, 'Instrucción clara en modo imperativo'),
  alertBeforeAction: StepAlertSchema.optional(),
  preCaptureSteps: z.array(z.string()).default([]).describe('Pasos preparatorios antes de tomar la captura, ej: abrir modal'),

  // --- Metadatos WEB (Playwright + Driver.js) ---
  route: z.string().optional().describe('Ruta relativa de la vista, ej: /solicitudes/nueva'),
  selector: z.string().optional().describe('Selector CSS principal para captura simple y tour de Driver.js'),
  blurSelectors: z.array(z.string()).default([]).describe('Selectores CSS a difuminar antes de tomar la captura'),
  redactBoxes: z.array(z.object({
    x: z.number(),
    y: z.number(),
    width: z.number(),
    height: z.number()
  })).default([]).describe('Coordenadas para tapado irreversible en servidor vía Sharp'),

  // --- Globos numerados para formularios completos en una sola imagen ---
  callouts: z.array(CalloutAnnotationSchema).default([]),

  // --- Metadatos MOBILE ---
  mobileScreenName: z.string().optional().describe('Nombre de la pantalla/Composable/Activity en móvil'),

  // --- Metadatos API ---
  apiDetail: ApiEndpointDetailSchema.optional(),

  // --- Estado de captura y versionado ---
  fingerprint: z.string().optional().describe('Hash sha256 del contenido para detectar desactualización visual'),
  status: CaptureStatusEnum.default('PENDING_CAPTURE'),
  rawScreenshotPath: z.string().nullable().default(null).describe('Ruta POSIX a imagen limpia original'),
  annotatedScreenshotPath: z.string().nullable().default(null).describe('Ruta POSIX a imagen con pines numerados'),
  screenshotPath: z.string().nullable().default(null).describe('Ruta de entrega referenciada en PDF'),
  capturePlaceholderHint: z.string().min(10, 'Indicación precisa de qué debe verse en pantalla al tomar esta captura')
});

// ============================================================================
// 7. FLUJOS DE NEGOCIO / PROCEDIMIENTOS (ISO/IEC/IEEE 26514)
// ============================================================================

export const TroubleshootingItemSchema = z.object({
  symptomOrError: z.string().min(5, 'Mensaje de error o síntoma observable'),
  probableCause: z.string().min(5, 'Causa técnica o de negocio según el código fuente'),
  solutionSteps: z.string().min(10, 'Pasos concretos para solucionar el problema')
});

export const WorkflowSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/, 'ID único en kebab-case, ej: wf-crear-usuario'),
  roleId: z.string().describe('ID de un rol registrado en roles[]'),
  moduleName: z.string().min(3, 'Nombre del módulo funcional'),
  title: z.string().min(5, 'Nombre del procedimiento'),
  objective: z.string().min(15, 'Objetivo funcional del procedimiento'),
  preconditions: z.array(z.string().min(5)).min(1, 'Condiciones previas necesarias antes de iniciar'),
  steps: z.array(WorkflowStepSchema).min(1),
  expectedResult: z.string().min(15, 'Resultado verificable al concluir el flujo (requisito ISO 26514)'),
  troubleshooting: z.array(TroubleshootingItemSchema).default([])
});

// ============================================================================
// 8. ACTA DE ENTREGA Y CONFORMIDAD
// ============================================================================

export const DeliverableChecklistItemSchema = z.object({
  item: z.string().min(3),
  description: z.string().min(5),
  delivered: z.boolean().default(true)
});

export const AcceptanceCertificateSchema = z.object({
  documentId: z.string().min(5).default('ACTA-ENTREGA-001'),
  signingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha en formato YYYY-MM-DD').default('2026-10-16'),
  placeAndDate: z.string().min(5),
  providerName: z.string().min(3),
  clientRepresentativeName: z.string().min(3),
  clientRepresentativeRole: z.string().min(3),
  deliverablesChecklist: z.array(DeliverableChecklistItemSchema).min(1),
  manifestSha256: z.string().optional().describe('Hash consolidado SHA-256 de los PDFs generados'),
  warrantyOrSupportNotes: z.string().default('Se otorga conformidad técnica estructurada conforme a las directrices de las normas ISO aplicables.')
});

// ============================================================================
// 9. ESQUEMA DE ESTADO INCREMENTAL Y ESQUEMA ESTRICTO DE COMPILACIÓN
// ============================================================================

/**
 * Esquema incremental: permite guardar el archivo handover.json mientras
 * el agente va llamando las Tools una por una (init -> deploy -> workflows).
 */
export const HandoverStateSchema = z.object({
  project: ProjectMetadataSchema,
  roles: z.array(RoleSchema).min(1, 'Debe registrar al menos un rol en el sistema'),
  deployment: DeploymentRunbookSchema.optional(),
  workflows: z.array(WorkflowSchema).default([]),
  acceptance: AcceptanceCertificateSchema.optional()
});

/**
 * Esquema estricto final: se ejecuta al compilar los documentos o validar el cierre.
 * Garantiza que todos los bloques existan y cumplan las reglas cruzadas de la ISO.
 */
export const HandoverStrictDocumentSchema = z.object({
  project: ProjectMetadataSchema,
  deployment: DeploymentRunbookSchema,
  roles: z.array(RoleSchema).min(1),
  workflows: z.array(WorkflowSchema).min(1, 'Debe existir al menos un flujo de usuario documentado'),
  acceptance: AcceptanceCertificateSchema
}).superRefine((data, ctx) => {
  const roleIds = new Set(data.roles.map(r => r.id));

  data.workflows.forEach((wf, wfIdx) => {
    // 1. Verificar existencia del rol
    if (!roleIds.has(wf.roleId)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['workflows', wfIdx, 'roleId'],
        message: `El flujo "${wf.id}" asigna el rol "${wf.roleId}", que no existe en roles[].`
      });
    }

    // 2. Exigir troubleshooting en perfiles MEDIUM y COMPLEX
    if (data.project.isoProfile !== 'ISO_29110_SIMPLE' && wf.troubleshooting.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['workflows', wfIdx, 'troubleshooting'],
        message: `El perfil ${data.project.isoProfile} exige al menos 1 ítem de troubleshooting en el flujo "${wf.id}".`
      });
    }

    // 3. Reglas específicas según el tipo de proyecto
    wf.steps.forEach((step, stepIdx) => {
      if (data.project.type === 'WEB' && step.status !== 'NOT_REQUIRED') {
        if (!step.route) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['workflows', wfIdx, 'steps', stepIdx, 'route'],
            message: `En proyectos WEB, el paso ${step.order} (${step.stepId}) requiere el campo 'route'.`
          });
        }
        if (!step.selector && step.callouts.length === 0) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['workflows', wfIdx, 'steps', stepIdx, 'selector'],
            message: `En proyectos WEB, el paso ${step.order} (${step.stepId}) requiere un 'selector' o 'callouts[]' numerados.`
          });
        }
      }

      if (data.project.type === 'API' && !step.apiDetail) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['workflows', wfIdx, 'steps', stepIdx, 'apiDetail'],
          message: `En proyectos API, el paso ${step.order} (${step.stepId}) requiere el objeto 'apiDetail'.`
        });
      }

      if (data.project.type === 'MOBILE' && !step.mobileScreenName && step.status !== 'NOT_REQUIRED') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['workflows', wfIdx, 'steps', stepIdx, 'mobileScreenName'],
          message: `En proyectos MOBILE, el paso ${step.order} (${step.stepId}) requiere 'mobileScreenName'.`
        });
      }
    });
  });

  // 4. Exigencias adicionales para perfil COMPLEX
  if (data.project.isoProfile === 'ISO_26514_COMPLEX') {
    if (data.project.glossary.length < 3) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['project', 'glossary'],
        message: 'El perfil ISO_26514_COMPLEX requiere al menos 3 términos en el glosario.'
      });
    }
    if (!data.deployment.backupAndRestoreProcedure || !data.deployment.rollbackProcedure) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['deployment'],
        message: 'El perfil ISO_26514_COMPLEX requiere definir backupAndRestoreProcedure y rollbackProcedure.'
      });
    }
  }
});

export type HandoverState = z.infer<typeof HandoverStateSchema>;
export type HandoverDocument = z.infer<typeof HandoverStrictDocumentSchema>;
export type Workflow = z.infer<typeof WorkflowSchema>;
export type WorkflowStep = z.infer<typeof WorkflowStepSchema>;
export type CalloutAnnotation = z.infer<typeof CalloutAnnotationSchema>;
export type IsoProfile = z.infer<typeof IsoProfileEnum>;
export type ProjectType = z.infer<typeof ProjectTypeEnum>;

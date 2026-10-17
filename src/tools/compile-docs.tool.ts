import { z } from 'zod';
import { HandoverStorage } from '../state/storage.js';
import { renderAllPdfs } from '../compiler/pdf-renderer.js';
import { exportDriverJsTours } from '../compiler/driverjs-exporter.js';
import { runIsoQualityLinter, LintViolation } from './linter.js';

export const CompileDocsInputSchema = z.object({
  projectRoot: z.string().describe('Ruta absoluta a la raíz del proyecto'),
  allowPendingPlaceholders: z.boolean().default(false).describe(
    'Si es false, exige que todas las capturas estén en estado CAPTURED antes de generar el PDF final. Si es true, genera un borrador mostrando recuadros de placeholder.'
  )
});

export async function executeCompileDeliverables(input: z.infer<typeof CompileDocsInputSchema>) {
  const storage = new HandoverStorage(input.projectRoot);

  // 1. Validación estricta ISO estructural con Zod
  const strictDoc = await storage.loadStrict();

  // 2. Validación de calidad redaccional y escáner de secretos con el ISO Linter
  const linterViolations: LintViolation[] = [];
  for (const wf of strictDoc.workflows) {
    const v = runIsoQualityLinter(wf, strictDoc.project.isoProfile);
    linterViolations.push(...v);
  }
  if (linterViolations.length > 0) {
    return {
      status: 'REJECTED_BY_ISO_LINTER',
      message: 'Compilación rechazada: se detectaron violaciones normativas o secretos en los flujos documentados.',
      violations: linterViolations
    };
  }

  // 3. Verificar si quedan capturas pendientes
  const pendingSteps = strictDoc.workflows.flatMap(wf =>
    wf.steps.filter(s => s.status === 'PENDING_CAPTURE')
  );

  if (pendingSteps.length > 0 && !input.allowPendingPlaceholders) {
    return {
      status: 'BLOCKED_BY_PENDING_CAPTURES',
      pendingCount: pendingSteps.length,
      message: `Aún existen ${pendingSteps.length} capturas pendientes. Ejecute 'npx handover capture' o compile en modo borrador con allowPendingPlaceholders=true.`
    };
  }

  // 4. Generar los 3 documentos PDF (Acta, Runbook, Manual ISO 26514)
  const isDraft = input.allowPendingPlaceholders && pendingSteps.length > 0;
  const pdfFiles = await renderAllPdfs(strictDoc, storage, { isDraft });

  // 5. Generar el archivo de tour interactivo Driver.js si el proyecto es WEB
  let driverTourFile: string | null = null;
  if (strictDoc.project.type === 'WEB') {
    driverTourFile = await exportDriverJsTours(strictDoc, storage);
  }

  return {
    status: 'SUCCESS',
    outputDirectory: storage.paths.distDir,
    isDraft,
    generatedFiles: {
      acceptanceCertificatePdf: pdfFiles.acceptancePdf,
      deploymentRunbookPdf: pdfFiles.runbookPdf,
      userManualIsoPdf: pdfFiles.manualPdf,
      driverJsToursJson: driverTourFile
    }
  };
}

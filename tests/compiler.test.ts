import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { executeInitProject } from '../src/tools/init-project.tool.js';
import { executeSetDeployment } from '../src/tools/set-deployment.tool.js';
import { executeUpsertWorkflow } from '../src/tools/upsert-workflow.tool.js';
import { executeCompileDeliverables } from '../src/tools/compile-docs.tool.js';

describe('Compiler & PDF Deliverables Tests', () => {
  let tempDir: string;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'handover-compiler-test-'));
  });

  afterEach(async () => {
    try {
      await fs.rm(tempDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  });

  it('should compile PDFs and Driver.js tour in draft mode (allowPendingPlaceholders = true)', async () => {
    // 1. Init project
    await executeInitProject({
      projectRoot: tempDir,
      project: {
        name: 'Portal Clientes',
        codeName: 'portal-clientes',
        version: '1.0.0',
        type: 'WEB',
        baseUrl: 'http://localhost:3000',
        isoProfile: 'ISO_29110_SIMPLE',
        organizationOrClient: 'Banco Nacional',
        summary: 'Portal de autogestión de préstamos y consulta de saldos para clientes.',
        revisionHistory: [
          {
            version: '1.0.0',
            date: '2026-10-16',
            author: 'QA Lead',
            description: 'Entrega final de documentación estructurada.'
          }
        ]
      },
      roles: [
        {
          id: 'cliente',
          name: 'Cliente Bancario',
          description: 'Usuario titular de cuenta corriente o caja de ahorro.',
          permissionsSummary: ['Consulta de saldos', 'Transferencias']
        }
      ],
      acceptance: {
        documentId: 'ACTA-2026-001',
        signingDate: '2026-10-16',
        placeAndDate: 'Buenos Aires, 16 de Octubre de 2026',
        providerName: 'Consultora de Software SRL',
        clientRepresentativeName: 'Ing. Carlos Mendoza',
        clientRepresentativeRole: 'Gerente de Tecnología',
        deliverablesChecklist: [
          {
            item: 'Código fuente y pruebas',
            description: 'Repositorio git con cobertura > 80%',
            delivered: true
          }
        ]
      }
    });

    // 2. Set deployment runbook
    await executeSetDeployment({
      projectRoot: tempDir,
      deployment: {
        architectureSummary: 'Aplicación frontend SPA con backend Node.js en contenedores Docker.',
        prerequisites: ['Node.js 22+', 'Docker 24+'],
        envVariables: [
          {
            key: 'API_URL',
            required: true,
            isSecret: false,
            exampleValue: 'https://api.banco.com',
            description: 'URL del backend de servicios bancarios.'
          }
        ],
        installationSteps: [
          {
            order: 1,
            title: 'Instalar dependencias',
            command: 'npm ci',
            workingDirectory: '.',
            verificationCommandOrCheck: 'npm run test'
          }
        ],
        healthCheckUrlOrCommand: 'curl -f http://localhost:3000/'
      }
    });

    // 3. Upsert workflow
    await executeUpsertWorkflow({
      projectRoot: tempDir,
      workflow: {
        id: 'wf-consultar-saldo',
        roleId: 'cliente',
        moduleName: 'Cuentas y Saldos',
        title: 'Consulta de Saldo Disponible',
        objective: 'Permite al cliente visualizar el saldo actualizado de sus cuentas.',
        preconditions: ['El cliente debe haber iniciado sesión en el portal bancario.'],
        steps: [
          {
            stepId: 'step-saldo-1',
            order: 1,
            actionTitle: 'Ver resumen de cuentas',
            instruction: 'Haga clic en la pestaña Cuentas del menú principal para ver los saldos.',
            route: '/dashboard/cuentas',
            selector: '#nav-accounts',
            capturePlaceholderHint: 'Vista del menú principal con la opción Cuentas resaltada',
            callouts: [
              {
                badgeNumber: 1,
                label: 'Opción Cuentas',
                instructionOrRule: 'Despliega el listado de cajas de ahorro y tarjetas asociadas.'
              }
            ]
          }
        ],
        expectedResult: 'Se muestran todas las cuentas bancarias con su saldo disponible.',
        troubleshooting: []
      }
    });

    // 4. Attempt compilation without allowPendingPlaceholders -> BLOCKED
    const blockedRes = await executeCompileDeliverables({
      projectRoot: tempDir,
      allowPendingPlaceholders: false
    });
    expect(blockedRes.status).toBe('BLOCKED_BY_PENDING_CAPTURES');

    // 5. Compile with allowPendingPlaceholders = true -> SUCCESS
    const successRes = await executeCompileDeliverables({
      projectRoot: tempDir,
      allowPendingPlaceholders: true
    });

    expect(successRes.status).toBe('SUCCESS');
    expect(successRes.isDraft).toBe(true);

    if (successRes.status === 'SUCCESS') {
      expect(successRes.generatedFiles.acceptanceCertificatePdf).toBeDefined();
      expect(successRes.generatedFiles.deploymentRunbookPdf).toBeDefined();
      expect(successRes.generatedFiles.userManualIsoPdf).toBeDefined();
      expect(successRes.generatedFiles.driverJsToursJson).toBeDefined();

      // Verify files actually exist on disk
      const actaStat = await fs.stat(successRes.generatedFiles.acceptanceCertificatePdf);
      const runbookStat = await fs.stat(successRes.generatedFiles.deploymentRunbookPdf);
      const manualStat = await fs.stat(successRes.generatedFiles.userManualIsoPdf);
      const tourStat = await fs.stat(successRes.generatedFiles.driverJsToursJson!);

      expect(actaStat.size).toBeGreaterThan(1000);
      expect(runbookStat.size).toBeGreaterThan(1000);
      expect(manualStat.size).toBeGreaterThan(1000);
      expect(tourStat.size).toBeGreaterThan(50);
    }
  }, 30000); // 30s timeout for Playwright PDF rendering
});

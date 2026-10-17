import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { executeInitProject } from '../src/tools/init-project.tool.js';
import { executeSetDeployment } from '../src/tools/set-deployment.tool.js';
import { executeUpsertWorkflow } from '../src/tools/upsert-workflow.tool.js';
import { executeCaptureSession } from '../src/tools/capture-session.tool.js';
import { HandoverStorage } from '../src/state/storage.js';

describe('MCP Tools Unit Tests', () => {
  let tempDir: string;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'handover-tools-test-'));
  });

  afterEach(async () => {
    try {
      await fs.rm(tempDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  });

  const validProject = {
    name: 'Plataforma Facturación',
    codeName: 'plataforma-facturacion',
    version: '1.0.0',
    type: 'WEB' as const,
    baseUrl: 'http://localhost:3000',
    isoProfile: 'ISO_29110_SIMPLE' as const,
    organizationOrClient: 'Corporación Acero S.A.',
    summary: 'Sistema integral de emisión, consulta y control de facturas fiscales electrónicas.',
    revisionHistory: [
      {
        version: '1.0.0',
        date: '2026-03-30',
        author: 'Tech Lead',
        description: 'Versión inicial entregada para control de calidad y traspaso.'
      }
    ]
  };

  const validRole = {
    id: 'admin',
    name: 'Administrador General',
    description: 'Control total de la configuración y usuarios de la plataforma.',
    permissionsSummary: ['Gestión de usuarios', 'Emisión de reportes']
  };

  const validWorkflow = {
    id: 'wf-test',
    roleId: 'admin',
    moduleName: 'Gestión de Clientes',
    title: 'Registro de Nuevo Cliente',
    objective: 'Permite registrar un nuevo cliente en el sistema con sus datos fiscales.',
    preconditions: ['El usuario debe contar con permisos de administración.'],
    steps: [
      {
        stepId: 'step-1',
        order: 1,
        actionTitle: 'Abrir formulario de cliente',
        instruction: 'Haga clic en el botón Nuevo Cliente para desplegar el modal.',
        route: '/clientes',
        selector: '#btn-new',
        capturePlaceholderHint: 'Pantalla con la tabla de clientes y el botón nuevo cliente visible',
        callouts: [
          {
            badgeNumber: 1,
            label: 'Botón Nuevo Cliente',
            instructionOrRule: 'Despliega el formulario modal de registro de clientes.'
          }
        ]
      }
    ],
    expectedResult: 'El cliente queda guardado exitosamente en el sistema.',
    troubleshooting: []
  };

  it('executeInitProject should initialize project state and create .gitignore', async () => {
    const res = await executeInitProject({
      projectRoot: tempDir,
      project: validProject,
      roles: [validRole]
    });

    expect(res.status).toBe('SUCCESS');
    expect(res.rolesRegistered).toContain('admin');

    const storage = new HandoverStorage(tempDir);
    const state = await storage.loadState();
    expect(state.project.name).toBe('Plataforma Facturación');
    expect(state.roles[0].authStorageStatePath).toBe('.handover/auth/admin.json');

    // Verify .gitignore inside .handover
    const gitignoreExists = await fs.stat(path.join(tempDir, '.handover', '.gitignore')).then(() => true).catch(() => false);
    expect(gitignoreExists).toBe(true);
  });

  it('executeSetDeployment should save deployment runbook and enforce ISO profile requirements', async () => {
    await executeInitProject({
      projectRoot: tempDir,
      project: {
        ...validProject,
        isoProfile: 'ISO_26514_COMPLEX'
      },
      roles: [validRole]
    });

    // Failing attempt: ISO_26514_COMPLEX requires backup and rollback procedures
    await expect(
      executeSetDeployment({
        projectRoot: tempDir,
        deployment: {
          architectureSummary: 'Arquitectura en contenedores Docker desplegados sobre AWS ECS Fargate.',
          prerequisites: ['Docker 24+', 'Node.js 22+'],
          envVariables: [
            {
              key: 'PORT',
              required: true,
              isSecret: false,
              exampleValue: '3000',
              description: 'Puerto HTTP de escucha del servidor web principal.'
            }
          ],
          installationSteps: [
            {
              order: 1,
              title: 'Construir imagen Docker',
              command: 'docker build -t app .',
              workingDirectory: '.',
              verificationCommandOrCheck: 'docker image inspect app'
            }
          ],
          healthCheckUrlOrCommand: 'curl -f http://localhost:3000/health'
        }
      })
    ).rejects.toThrow('El perfil ISO_26514_COMPLEX exige completar backupAndRestoreProcedure');

    // Succeeding attempt with backup and rollback
    const successRes = await executeSetDeployment({
      projectRoot: tempDir,
      deployment: {
        architectureSummary: 'Arquitectura en contenedores Docker desplegados sobre AWS ECS Fargate.',
        prerequisites: ['Docker 24+', 'Node.js 22+'],
        envVariables: [
          {
            key: 'PORT',
            required: true,
            isSecret: false,
            exampleValue: '3000',
            description: 'Puerto HTTP de escucha del servidor web principal.'
          }
        ],
        installationSteps: [
          {
            order: 1,
            title: 'Construir imagen Docker',
            command: 'docker build -t app .',
            workingDirectory: '.',
            verificationCommandOrCheck: 'docker image inspect app'
          }
        ],
        healthCheckUrlOrCommand: 'curl -f http://localhost:3000/health',
        backupAndRestoreProcedure: 'Ejecutar pg_dump antes de migrar base de datos.',
        rollbackProcedure: 'Revertir imagen ECS a la versión previa usando aws ecs update-service.'
      }
    });

    expect(successRes.status).toBe('SUCCESS');
    expect(successRes.envVarsCount).toBe(1);
  });

  it('executeUpsertWorkflow should validate role, reject vague text, and preserve captures if fingerprint matches', async () => {
    await executeInitProject({
      projectRoot: tempDir,
      project: validProject,
      roles: [validRole]
    });

    // 1. Rejects invalid role
    await expect(
      executeUpsertWorkflow({
        projectRoot: tempDir,
        workflow: {
          ...validWorkflow,
          roleId: 'non-existent-role'
        }
      })
    ).rejects.toThrow('no está registrado');

    // 2. Rejects ISO vague terms
    const vagueRes = await executeUpsertWorkflow({
      projectRoot: tempDir,
      workflow: {
        ...validWorkflow,
        steps: [
          {
            ...validWorkflow.steps[0],
            instruction: 'Completar los datos etc. del formulario.'
          }
        ]
      }
    });
    expect(vagueRes.status).toBe('REJECTED_BY_ISO_LINTER');

    // 3. Successfully inserts compliant workflow
    const validRes = await executeUpsertWorkflow({
      projectRoot: tempDir,
      workflow: validWorkflow
    });

    expect(validRes.status).toBe('SUCCESS');
    expect(validRes.pendingCaptures).toBe(1);

    // 4. Simulate manual capture completion
    const storage = new HandoverStorage(tempDir);
    const state = await storage.loadState();
    state.workflows[0].steps[0].status = 'CAPTURED';
    state.workflows[0].steps[0].rawScreenshotPath = '.handover/screenshots/wf-test/step-1_raw.png';
    state.workflows[0].steps[0].annotatedScreenshotPath = '.handover/screenshots/wf-test/step-1_annotated.png';
    state.workflows[0].steps[0].screenshotPath = state.workflows[0].steps[0].annotatedScreenshotPath;
    await storage.saveState(state);

    // 5. Upserting the same workflow with unchanged route/selector/badges should PRESERVE the capture
    const upsertSame = await executeUpsertWorkflow({
      projectRoot: tempDir,
      workflow: {
        ...validWorkflow,
        steps: [
          {
            ...validWorkflow.steps[0],
            instruction: 'Haga clic en el botón Nuevo Cliente para desplegar el modal ahora.',
            callouts: [
              {
                ...validWorkflow.steps[0].callouts[0],
                instructionOrRule: 'Despliega el formulario modal de registro de clientes con animación.'
              }
            ]
          }
        ]
      }
    });

    expect(upsertSame.status).toBe('SUCCESS');
    expect(upsertSame.pendingCaptures).toBe(0);

    const updatedState = await storage.loadState();
    expect(updatedState.workflows[0].steps[0].status).toBe('CAPTURED');
    expect(updatedState.workflows[0].steps[0].screenshotPath).toBe('.handover/screenshots/wf-test/step-1_annotated.png');

    // 6. Upserting with CHANGED visual selector should INVALIDATE capture
    const upsertChanged = await executeUpsertWorkflow({
      projectRoot: tempDir,
      workflow: {
        ...validWorkflow,
        steps: [
          {
            ...validWorkflow.steps[0],
            route: '/clientes/v2', // CHANGED ROUTE
            selector: '#btn-new-v2' // CHANGED SELECTOR
          }
        ]
      }
    });

    expect(upsertChanged.status).toBe('SUCCESS');
    expect(upsertChanged.pendingCaptures).toBe(1);

    const invalidatedState = await storage.loadState();
    expect(invalidatedState.workflows[0].steps[0].status).toBe('PENDING_CAPTURE');
  });

  it('executeCaptureSession STATUS_ONLY mode should report pending captures and recommended CLI command', async () => {
    await executeInitProject({
      projectRoot: tempDir,
      project: {
        name: 'App Móvil Inventario',
        codeName: 'app-movil-inventario',
        version: '1.0.0',
        type: 'MOBILE',
        isoProfile: 'ISO_29110_SIMPLE',
        organizationOrClient: 'Logística Global S.A.',
        summary: 'Aplicación nativa para la captura de inventarios y control de stock en depósitos.',
        revisionHistory: [
          {
            version: '1.0.0',
            date: '2026-03-30',
            author: 'Mobile Lead',
            description: 'Lanzamiento inicial de la app de escaneo.'
          }
        ]
      },
      roles: [
        {
          id: 'operador',
          name: 'Operador de Almacén',
          description: 'Responsable del escaneo de códigos de barra y conteo físico.',
          permissionsSummary: ['Escaneo de stock', 'Sincronización offline']
        }
      ]
    });

    await executeUpsertWorkflow({
      projectRoot: tempDir,
      workflow: {
        id: 'wf-scan-barcode',
        roleId: 'operador',
        moduleName: 'Control de Stock',
        title: 'Escanear Código de Barras',
        objective: 'Registrar la entrada de un producto en el depósito mediante escaneo.',
        preconditions: ['Cámara del dispositivo móvil habilitada y con permisos.'],
        steps: [
          {
            stepId: 'scan-1',
            order: 1,
            actionTitle: 'Pantalla de Escaneo',
            instruction: 'Apunte la cámara hacia el código de barras del producto.',
            mobileScreenName: 'BarcodeScannerActivity',
            capturePlaceholderHint: 'Pantalla de la app mostrando la vista previa de la cámara',
            callouts: [
              {
                badgeNumber: 1,
                label: 'Visor de cámara',
                instructionOrRule: 'Encuadre el código de barras en el rectángulo rojo.'
              }
            ]
          }
        ],
        expectedResult: 'El producto es identificado y agregado al carrito.',
        troubleshooting: []
      }
    });

    const statusRes = await executeCaptureSession({
      projectRoot: tempDir,
      mode: 'STATUS_ONLY'
    });

    expect(statusRes.status).toBe('STATUS_REPORT');
    expect(statusRes.pendingCapturesCount).toBe(1);
    expect(statusRes.recommendedCliCommand).toContain('npx handover-mcp capture');
    expect(statusRes.pendingItems[0].stepId).toBe('scan-1');
  });
});

import { describe, it, expect } from 'vitest';
import {
  HandoverStateSchema,
  HandoverStrictDocumentSchema
} from '../src/schema/handover.schema.js';

describe('Handover Schemas (ISO 26514 / ISO 29110)', () => {
  const validBaseProject = {
    schemaVersion: '1.0.0',
    locale: 'es' as const,
    name: 'Sistema de Gestión',
    codeName: 'sistema-gestion',
    version: '1.0.0',
    type: 'WEB' as const,
    isoProfile: 'ISO_29110_SIMPLE' as const,
    organizationOrClient: 'Empresa Demo S.A.',
    summary: 'Sistema integral para la administración operativa y financiera.',
    baseUrl: 'http://localhost:3000',
    viewport: { width: 1280, height: 800, deviceScaleFactor: 2 },
    revisionHistory: [
      {
        version: '1.0.0',
        date: '2026-10-16',
        author: 'Ing. Arquitecto',
        description: 'Entrega inicial de versión candidata'
      }
    ],
    glossary: []
  };

  const validRole = {
    id: 'operador',
    name: 'Operador de Planta',
    description: 'Encargado del registro diario de producción en planta',
    permissionsSummary: ['modulo_produccion', 'registro_lotes'],
    authStorageStatePath: '.handover/auth/operador.json'
  };

  it('permite guardar un estado incremental inicial solo con proyecto y roles', () => {
    const incrementalState = {
      project: validBaseProject,
      roles: [validRole]
    };

    const parsed = HandoverStateSchema.parse(incrementalState);
    expect(parsed.project.name).toBe('Sistema de Gestión');
    expect(parsed.roles.length).toBe(1);
    expect(parsed.workflows).toEqual([]);
  });

  it('rechaza HandoverStrictDocumentSchema si un workflow referencia un rol inexistente', () => {
    const invalidDoc = {
      project: validBaseProject,
      deployment: {
        architectureSummary: 'Arquitectura de microservicios con PostgreSQL y Redis.',
        prerequisites: ['Node.js >= 22.0.0', 'Docker 24.0.0'],
        installationSteps: [
          {
            order: 1,
            title: 'Instalar dependencias',
            command: 'npm ci',
            workingDirectory: '.',
            verificationCommandOrCheck: 'npm run test'
          }
        ],
        healthCheckUrlOrCommand: 'curl http://localhost:3000/api/health'
      },
      roles: [validRole],
      workflows: [
        {
          id: 'wf-alta-pedido',
          roleId: 'administrador_fantasma', // NO EXISTE en roles
          moduleName: 'Ventas',
          title: 'Alta de Pedido',
          objective: 'Registrar un nuevo pedido en el sistema comercial',
          preconditions: ['Tener sesión activa en el portal de ventas'],
          steps: [
            {
              stepId: 'step-click-nuevo',
              order: 1,
              actionTitle: 'Hacer clic en Nuevo Pedido',
              instruction: 'Haga clic en el botón principal para abrir el formulario.',
              route: '/pedidos/nuevo',
              selector: '#btn-nuevo-pedido',
              callouts: [],
              capturePlaceholderHint: 'Formulario de pedido vacío en pantalla'
            }
          ],
          expectedResult: 'El pedido queda registrado en estado PENDIENTE.',
          troubleshooting: []
        }
      ],
      acceptance: {
        documentId: 'ACTA-001',
        signingDate: '2026-10-16',
        placeAndDate: 'Buenos Aires, 16 de Octubre de 2026',
        providerName: 'DevCorp',
        clientRepresentativeName: 'Juan Pérez',
        clientRepresentativeRole: 'Director de TI',
        deliverablesChecklist: [
          { item: 'Manual', description: 'Manual de usuario en PDF' }
        ]
      }
    };

    expect(() => HandoverStrictDocumentSchema.parse(invalidDoc)).toThrowError(
      /administrador_fantasma/
    );
  });

  it('exige troubleshooting en perfiles ISO_26514_MEDIUM y COMPLEX', () => {
    const mediumProjectWithoutTroubleshooting = {
      project: {
        ...validBaseProject,
        isoProfile: 'ISO_26514_MEDIUM' as const
      },
      deployment: {
        architectureSummary: 'Arquitectura web monolítica modular en Node.js.',
        prerequisites: ['Node.js >= 22.0.0'],
        installationSteps: [
          {
            order: 1,
            title: 'Compilar proyecto',
            command: 'npm run build',
            verificationCommandOrCheck: 'ls dist'
          }
        ],
        healthCheckUrlOrCommand: 'curl http://localhost:3000/health'
      },
      roles: [validRole],
      workflows: [
        {
          id: 'wf-login',
          roleId: 'operador',
          moduleName: 'Acceso',
          title: 'Inicio de Sesión',
          objective: 'Autenticar al operador en la plataforma',
          preconditions: ['Credenciales válidas'],
          steps: [
            {
              stepId: 'step-submit-login',
              order: 1,
              actionTitle: 'Ingresar credenciales',
              instruction: 'Ingrese su usuario y clave en el formulario.',
              route: '/login',
              selector: '#form-login',
              callouts: [],
              capturePlaceholderHint: 'Pantalla de login con campos completos'
            }
          ],
          expectedResult: 'Redirección al panel principal.',
          troubleshooting: [] // VACÍO: Debe fallar en MEDIUM
        }
      ],
      acceptance: {
        documentId: 'ACTA-001',
        signingDate: '2026-10-16',
        placeAndDate: 'Buenos Aires, 16 de Octubre de 2026',
        providerName: 'DevCorp',
        clientRepresentativeName: 'Juan Pérez',
        clientRepresentativeRole: 'Director de TI',
        deliverablesChecklist: [
          { item: 'Manual', description: 'Manual de usuario' }
        ]
      }
    };

    expect(() => HandoverStrictDocumentSchema.parse(mediumProjectWithoutTroubleshooting)).toThrowError(
      /exige al menos 1 ítem de troubleshooting/
    );
  });
});

import { describe, it, expect } from 'vitest';
import { runIsoQualityLinter } from '../src/tools/linter.js';
import { Workflow } from '../src/schema/handover.schema.js';

describe('ISO 26514 Quality Linter & Secret Scanner', () => {
  const baseValidWorkflow: Workflow = {
    id: 'wf-create-user',
    roleId: 'admin',
    moduleName: 'Administración de Usuarios',
    title: 'Crear Nuevo Usuario',
    objective: 'Permitir al administrador dar de alta un nuevo usuario en la plataforma.',
    preconditions: ['El administrador debe haber iniciado sesión con credenciales válidas.'],
    steps: [
      {
        stepId: 'step-1',
        order: 1,
        actionTitle: 'Abrir formulario de usuario',
        instruction: 'Haga clic en el botón Nuevo Usuario para abrir el formulario.',
        capturePlaceholderHint: 'Vista de lista de usuarios con el botón Nuevo Usuario visible',
        route: '/users',
        selector: '[data-testid="btn-new-user"]',
        blurSelectors: [],
        redactBoxes: [],
        callouts: [
          {
            badgeNumber: 1,
            label: 'Botón Nuevo Usuario',
            fieldType: 'BUTTON',
            isRequired: true,
            instructionOrRule: 'Presione una vez para desplegar el modal de registro.'
          }
        ],
        status: 'PENDING_CAPTURE',
        rawScreenshotPath: null,
        annotatedScreenshotPath: null,
        screenshotPath: null
      }
    ],
    expectedResult: 'El usuario queda creado y se muestra en la tabla principal.',
    troubleshooting: [
      {
        symptomOrError: 'El correo ya existe en el sistema',
        probableCause: 'Conflicto de clave única en la base de datos por email duplicado.',
        solutionSteps: 'Verifique si el usuario ya fue dado de alta previamente o ingrese otro correo.'
      }
    ]
  };

  it('should pass cleanly for a compliant workflow', () => {
    const violations = runIsoQualityLinter(baseValidWorkflow, 'ISO_29110_SIMPLE');
    expect(violations).toEqual([]);
  });

  it('should catch vague terms like "etc." (ISO-LINT-01)', () => {
    const wf: Workflow = {
      ...baseValidWorkflow,
      steps: [
        {
          ...baseValidWorkflow.steps[0],
          instruction: 'Ingrese el nombre, correo, etc. en el formulario.'
        }
      ]
    };
    const violations = runIsoQualityLinter(wf, 'ISO_29110_SIMPLE');
    expect(violations.some(v => v.code === 'ISO-LINT-01')).toBe(true);
  });

  it('should catch generic phrases like "llenar los datos" (ISO-LINT-02)', () => {
    const wf: Workflow = {
      ...baseValidWorkflow,
      steps: [
        {
          ...baseValidWorkflow.steps[0],
          instruction: 'Proceda a llenar los datos del formulario.'
        }
      ]
    };
    const violations = runIsoQualityLinter(wf, 'ISO_29110_SIMPLE');
    expect(violations.some(v => v.code === 'ISO-LINT-02')).toBe(true);
  });

  it('should catch ambiguous conditions like "según corresponda" (ISO-LINT-03)', () => {
    const wf: Workflow = {
      ...baseValidWorkflow,
      steps: [
        {
          ...baseValidWorkflow.steps[0],
          callouts: [
            {
              badgeNumber: 1,
              label: 'Campo Rol',
              instructionOrRule: 'Seleccione el rol según corresponda.'
            }
          ]
        }
      ]
    };
    const violations = runIsoQualityLinter(wf, 'ISO_29110_SIMPLE');
    expect(violations.some(v => v.code === 'ISO-LINT-03')).toBe(true);
  });

  it('should detect non-sequential step order (ISO-LINT-04)', () => {
    const wf: Workflow = {
      ...baseValidWorkflow,
      steps: [
        {
          ...baseValidWorkflow.steps[0],
          order: 2 // expected 1
        }
      ]
    };
    const violations = runIsoQualityLinter(wf, 'ISO_29110_SIMPLE');
    expect(violations.some(v => v.code === 'ISO-LINT-04')).toBe(true);
  });

  it('should detect non-sequential callout badges (ISO-LINT-05)', () => {
    const wf: Workflow = {
      ...baseValidWorkflow,
      steps: [
        {
          ...baseValidWorkflow.steps[0],
          callouts: [
            {
              badgeNumber: 3, // expected 1
              label: 'Botón',
              instructionOrRule: 'Presione el botón para continuar.'
            }
          ]
        }
      ]
    };
    const violations = runIsoQualityLinter(wf, 'ISO_29110_SIMPLE');
    expect(violations.some(v => v.code === 'ISO-LINT-05')).toBe(true);
  });

  it('should require troubleshooting for ISO_26514_MEDIUM and COMPLEX (ISO-LINT-06)', () => {
    const wfWithoutTroubleshooting: Workflow = {
      ...baseValidWorkflow,
      troubleshooting: []
    };

    const simpleViolations = runIsoQualityLinter(wfWithoutTroubleshooting, 'ISO_29110_SIMPLE');
    expect(simpleViolations).toEqual([]);

    const mediumViolations = runIsoQualityLinter(wfWithoutTroubleshooting, 'ISO_26514_MEDIUM');
    expect(mediumViolations.some(v => v.code === 'ISO-LINT-06')).toBe(true);
  });

  it('should detect secret leaks in instructions and example values (ISO-LINT-07, ISO-LINT-08)', () => {
    // 1. OpenAI key pattern in step instruction
    const wfWithKey: Workflow = {
      ...baseValidWorkflow,
      steps: [
        {
          ...baseValidWorkflow.steps[0],
          instruction: 'Configure el token sk-1234567890abcdef1234567890 en la cabecera.'
        }
      ]
    };
    expect(runIsoQualityLinter(wfWithKey, 'ISO_29110_SIMPLE').some(v => v.code === 'ISO-LINT-07')).toBe(true);

    // 2. AWS Key in callout exampleValue
    const wfWithAwsKey: Workflow = {
      ...baseValidWorkflow,
      steps: [
        {
          ...baseValidWorkflow.steps[0],
          callouts: [
            {
              badgeNumber: 1,
              label: 'Access Key Input',
              instructionOrRule: 'Ingrese la clave de acceso de AWS.',
              exampleValue: 'AKIAIOSFODNN7EXAMPLE'
            }
          ]
        }
      ]
    };
    expect(runIsoQualityLinter(wfWithAwsKey, 'ISO_29110_SIMPLE').some(v => v.code === 'ISO-LINT-07')).toBe(true);

    // 3. JWT in instruction
    const wfWithJwt: Workflow = {
      ...baseValidWorkflow,
      steps: [
        {
          ...baseValidWorkflow.steps[0],
          instruction: 'El token recibido es eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIn0'
        }
      ]
    };
    expect(runIsoQualityLinter(wfWithJwt, 'ISO_29110_SIMPLE').some(v => v.code === 'ISO-LINT-07')).toBe(true);

    // 4. Plaintext password pattern
    const wfWithPassword: Workflow = {
      ...baseValidWorkflow,
      steps: [
        {
          ...baseValidWorkflow.steps[0],
          instruction: 'Use password="SuperSecretPassword123!" para autenticarse.'
        }
      ]
    };
    expect(runIsoQualityLinter(wfWithPassword, 'ISO_29110_SIMPLE').some(v => v.code === 'ISO-LINT-08')).toBe(true);
  });
});

import { Workflow, IsoProfile } from '../schema/handover.schema.js';

const BANNED_VAGUE_PATTERNS: Array<{ regex: RegExp; code: string; reason: string }> = [
  {
    code: 'ISO-LINT-01',
    regex: /\betc\.?\b/i,
    reason: 'La norma ISO 26514 prohíbe el uso de "etc.". Liste explícitamente todos los campos o elementos.'
  },
  {
    code: 'ISO-LINT-02',
    regex: /\b(llenar los datos|completar los campos|ingresar la informaci[oó]n correspondiente)\b/i,
    reason: 'Frase demasiado genérica. Especifique qué campos se completan o detállelos en el arreglo callouts[].'
  },
  {
    code: 'ISO-LINT-03',
    regex: /\b(seg[uú]n corresponda|donde corresponda|como sea necesario)\b/i,
    reason: 'Ambigüedad operativa detectada. Indique la condición exacta según la lógica del código.'
  }
];

const SECRET_PATTERNS: Array<{ regex: RegExp; code: string; reason: string }> = [
  {
    code: 'ISO-LINT-07',
    regex: /sk-[a-zA-Z0-9]{20,}/,
    reason: 'Fuga de secreto detectada: Patrón de API Key privada tipo OpenAI/Anthropic.'
  },
  {
    code: 'ISO-LINT-07',
    regex: /AKIA[0-9A-Z]{16}/,
    reason: 'Fuga de secreto detectada: AWS Access Key ID expuesta.'
  },
  {
    code: 'ISO-LINT-07',
    regex: /eyJ[a-zA-Z0-9-_]{20,}\.[a-zA-Z0-9-_]{20,}/,
    reason: 'Fuga de secreto detectada: JSON Web Token (JWT) en texto plano.'
  },
  {
    code: 'ISO-LINT-08',
    regex: /(bearer|secret|password|passwd|pwd)\s*[:=]\s*['"][^'"]{4,}['"]/i,
    reason: 'Fuga de secreto detectada: Contraseña o credencial sensible en texto plano.'
  }
];

export interface LintViolation {
  code: string;
  location: string;
  message: string;
}

/**
 * Evalúa un Workflow para garantizar calidad técnica ISO 26514 y prevenir fugas de secretos.
 */
export function runIsoQualityLinter(workflow: Workflow, profile: IsoProfile): LintViolation[] {
  const violations: LintViolation[] = [];

  // 1. Revisar secuencias de orden en los pasos (1, 2, 3...)
  workflow.steps.forEach((step, idx) => {
    const expectedOrder = idx + 1;
    if (step.order !== expectedOrder) {
      violations.push({
        code: 'ISO-LINT-04',
        location: `steps[${idx}].order`,
        message: `El orden de los pasos debe ser secuencial. Se esperaba ${expectedOrder} y se recibió ${step.order}.`
      });
    }

    // 2. Detectar frases vagas prohibidas
    for (const pattern of BANNED_VAGUE_PATTERNS) {
      if (pattern.regex.test(step.instruction)) {
        violations.push({
          code: pattern.code,
          location: `steps[${idx}].instruction`,
          message: pattern.reason
        });
      }
    }

    // 3. Escaneo de secretos en instrucciones
    for (const secret of SECRET_PATTERNS) {
      if (secret.regex.test(step.instruction)) {
        violations.push({
          code: secret.code,
          location: `steps[${idx}].instruction`,
          message: secret.reason
        });
      }
    }

    // 4. Validar numeración secuencial de globos (callouts 1, 2, 3...) y sus textos
    step.callouts.forEach((callout, cIdx) => {
      const expectedBadge = cIdx + 1;
      if (callout.badgeNumber !== expectedBadge) {
        violations.push({
          code: 'ISO-LINT-05',
          location: `steps[${idx}].callouts[${cIdx}].badgeNumber`,
          message: `Los globos numerados deben iniciar en 1 y ser consecutivos. Se esperaba ${expectedBadge}.`
        });
      }
      for (const pattern of BANNED_VAGUE_PATTERNS) {
        if (pattern.regex.test(callout.instructionOrRule)) {
          violations.push({
            code: pattern.code,
            location: `steps[${idx}].callouts[${cIdx}].instructionOrRule`,
            message: pattern.reason
          });
        }
      }
      for (const secret of SECRET_PATTERNS) {
        if (secret.regex.test(callout.instructionOrRule)) {
          violations.push({
            code: secret.code,
            location: `steps[${idx}].callouts[${cIdx}].instructionOrRule`,
            message: secret.reason
          });
        }
        if (callout.exampleValue && secret.regex.test(callout.exampleValue)) {
          violations.push({
            code: secret.code,
            location: `steps[${idx}].callouts[${cIdx}].exampleValue`,
            message: secret.reason
          });
        }
      }
    });
  });

  // 5. Reglas adicionales para perfiles MEDIUM y COMPLEX
  if (profile !== 'ISO_29110_SIMPLE' && workflow.troubleshooting.length === 0) {
    violations.push({
      code: 'ISO-LINT-06',
      location: 'troubleshooting',
      message: `El perfil ${profile} requiere al menos 1 caso de solución de problemas extraído de las validaciones del código.`
    });
  }

  return violations;
}

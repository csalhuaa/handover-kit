import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { checkPackage } from '../src/check.js';
import { loadDocumentSource, prepareDocument } from '../src/document.js';
import { loadPackage } from '../src/manifest.js';
import type { BlockNode } from '../src/manual/parse.js';
import { buildTraceability, expandCaseIds } from '../src/traceability.js';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
});

const MANUAL_MD = `# Manual de usuario
# Sistema Demo

## 3. Tareas comunes

### 3.1 Acceso y cierre de sesión {#acceso}

Procedimiento de acceso.

### 3.2 Registro de solicitudes {#registro}

Procedimiento de registro.

### 3.3 Aprobación de solicitudes

Procedimiento de aprobación.
`;

function makePackage(options: {
  paDoc: string;
  manualDoc?: string | null;
  verifDoc?: string;
  acceptance?: string;
  locale?: 'es' | 'en';
}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'handover-trace-'));
  tempDirs.push(dir);
  const docs: string[] = [];
  if (options.manualDoc !== null) {
    docs.push('  - { type: manual-usuario, version: "1.0", status: draft }');
    const muDir = path.join(dir, 'documents', 'manual-usuario');
    fs.mkdirSync(muDir, { recursive: true });
    fs.writeFileSync(path.join(muDir, 'manual.md'), options.manualDoc ?? MANUAL_MD);
  }
  docs.push('  - { type: pruebas-aceptacion, version: "1.0", status: draft }');
  const paDir = path.join(dir, 'documents', 'pruebas-aceptacion');
  fs.mkdirSync(paDir, { recursive: true });
  fs.writeFileSync(path.join(paDir, 'manual.md'), options.paDoc);

  if (options.verifDoc !== undefined) {
    docs.push('  - { type: informe-verificacion, version: "1.0", status: draft }');
    const ivDir = path.join(dir, 'documents', 'informe-verificacion');
    fs.mkdirSync(ivDir, { recursive: true });
    fs.writeFileSync(path.join(ivDir, 'manual.md'), options.verifDoc);
  }

  fs.writeFileSync(
    path.join(dir, 'handover.yaml'),
    `locale: ${options.locale ?? 'es'}
brand: { primaryColor: "#1F4E79", font: Calibri }
delivery:
  codePrefix: TEST
  product: { name: "Sistema Demo", version: "1.0" }
  client:
    organization: "Cliente S.A."
    representative: { name: "Carlos Ruiz", role: "Gerente" }
  provider: { name: "Equipo Dev", members: ["Dev Uno"] }
  dates: { delivery: 2026-12-18 }
documents:
${docs.join('\n')}
`,
  );
  if (options.acceptance !== undefined) {
    fs.writeFileSync(path.join(dir, 'acceptance.yaml'), options.acceptance);
  }
  return dir;
}

function tableByCaption(blocks: BlockNode[], caption: string) {
  const t = blocks.find((b) => b.type === 'table' && b.caption === caption);
  if (!t || t.type !== 'table') throw new Error(`no table ${caption}`);
  return { headers: t.headers.map((h) => h.raw), rows: t.rows.map((r) => r.map((c) => c.raw)) };
}

function prepareDoc(dir: string, type: string) {
  const pkg = loadPackage(dir);
  const doc = pkg.documents.find((d) => d.type === type)!;
  const source = loadDocumentSource(doc.dir, doc.relDir)!;
  return prepareDocument(pkg, doc, source, {
    findings: [],
    results: [],
    dependencies: null,
    schema: null,
    api: null,
    facts: null,
  });
}

describe('expandCaseIds', () => {
  it('expands Spanish and English ranges, commas, and ignores placeholders and duplicates', () => {
    expect(expandCaseIds('PA-001 a PA-004')).toEqual(['PA-001', 'PA-002', 'PA-003', 'PA-004']);
    expect(expandCaseIds('PA-001 to PA-003, PA-005, PA-002')).toEqual([
      'PA-001',
      'PA-002',
      'PA-003',
      'PA-005',
    ]);
    expect(expandCaseIds('<PA-001>')).toEqual([]);
    expect(expandCaseIds('')).toEqual([]);
  });
});

describe('buildTraceability', () => {
  const BASE_PA = `# Plan de aceptación

## 4. Diseño de pruebas

Tabla: Características a probar
| ID | Característica a probar | Rol | Condiciones de prueba | Trazabilidad (requisito o manual) | Casos |
|---|---|---|---|---|---|
| CP-01 | Acceso y sesión | Usuario | Válido e inválido | {{ref:manual-usuario#acceso}} | PA-001 a PA-002 |
| CP-02 | Registro de solicitudes | Operador | Campos obligatorios | «apartado "Registro de solicitudes"» | PA-003, PA-004 |
| CP-03 | Aprobación | Supervisor | Permitido y denegado | — | PA-005 |
| CP-04 | Reportes | Supervisor | Pendiente | — | |

### 4.1 Matriz de trazabilidad

[[TRAZABILIDAD]]

## 5. Casos de prueba de aceptación

### 5.1 Casos

Tabla: Casos de prueba
| ID | Objetivo y prioridad | Trazabilidad | Precondiciones | Pasos | Resultado esperado |
|---|---|---|---|---|---|
| PA-001 | Crítico. Ingresar. | CP-01. {{ref:manual-usuario#acceso}} | Cuenta | 1. Entrar. | Entra |
| PA-002 | Normal. Cerrar sesión. | CP-01 | PA-001 | 1. Salir. | Sale |
| PA-003 | Crítico. Registrar solicitud. | CP-02. «apartado "Registro de solicitudes"» | PA-001 | 1. Registrar. | Registra |
| PA-004 | Normal. Validar campos. | CP-02 | PA-003 | 1. Enviar vacío. | Error |
| PA-005 | Crítico. Aprobar. | CP-03 | PA-003 | 1. Aprobar. | Aprobada |
`;

  it('computes coverage states (covered, failed, partial, untested), manual refs, and linked findings', () => {
    const dir = makePackage({
      paDoc: BASE_PA,
      acceptance: `cases:
  PA-001: { result: pass }
  PA-002: { result: na }
  PA-003: { result: pass }
  PA-005: { result: fail }
observations:
  - { id: OBS-001, case: PA-005, description: Error al aprobar, severity: critical, status: open, finding: H-001 }
  - { id: OBS-002, case: PA-005, description: Detalle extra, severity: low, status: open, finding: H-001 }
  - { id: OBS-003, case: PA-005, description: Segundo hallazgo, severity: medium, status: resolved, finding: H-002 }
`,
    });

    const matrix = buildTraceability(loadPackage(dir));
    expect(matrix.hasFeatures).toBe(true);
    expect(matrix.isTemplate).toBe(false);
    expect(matrix.inconsistencies).toEqual([]);
    expect(matrix.missingManualRefs).toEqual([]);

    const byId = new Map(matrix.features.map((f) => [f.id, f]));
    expect(byId.get('CP-01')).toMatchObject({
      coverage: 'covered',
      findingIds: [],
      manualRefs: [
        {
          anchor: 'acceso',
          heading: '3.1 Acceso y cierre de sesión',
          missing: false,
        },
      ],
    });
    expect(byId.get('CP-02')).toMatchObject({
      coverage: 'partial',
      manualRefs: [
        {
          anchor: null,
          heading: '3.2 Registro de solicitudes',
          missing: false,
        },
      ],
    });
    expect(byId.get('CP-03')).toMatchObject({
      coverage: 'failed',
      findingIds: ['H-001', 'H-002'],
      manualRefs: null,
    });
    expect(byId.get('CP-04')).toMatchObject({
      coverage: 'untested',
      cases: [],
      findingIds: [],
      manualRefs: null,
    });
  });

  it('marks coverage as failed when an open critical observation exists even if all cases pass', () => {
    const dir = makePackage({
      paDoc: BASE_PA,
      acceptance: `cases:
  PA-001: { result: pass }
  PA-002: { result: pass }
observations:
  - { id: OBS-001, case: PA-001, description: Bloqueo, severity: critical, status: open }
`,
    });
    const matrix = buildTraceability(loadPackage(dir));
    expect(matrix.features.find((f) => f.id === 'CP-01')?.coverage).toBe('failed');
  });

  it('reads cases written as headings with the same result as table rows, without trace issues', async () => {
    // Same cases as BASE_PA, one heading per case instead of one table row.
    const [head, table] = BASE_PA.split('Tabla: Casos de prueba\n');
    const asHeadings = table
      .trim()
      .split('\n')
      .slice(2)
      .map((line) => {
        const [id, objective, trace, pre, steps, expected] = line.split('|').slice(1, -1).map((c) => c.trim());
        const [priority, title] = objective.split(/\.\s+/, 2);
        return `#### ${id} — ${title}\n\n- **Prioridad:** ${priority}\n- **Trazabilidad:** ${trace}\n- **Precondiciones:** ${pre}\n- **Pasos:**\n  ${steps}\n- **Resultado esperado:** ${expected}\n`;
      })
      .join('\n');
    const acceptance = 'cases:\n  PA-001: { result: pass }\n  PA-002: { result: na }\n  PA-005: { result: fail }\n';
    const fromTable = makePackage({ paDoc: BASE_PA, acceptance });
    const fromHeadings = makePackage({ paDoc: head + asHeadings, acceptance });

    const matrix = buildTraceability(loadPackage(fromHeadings));
    expect(matrix).toEqual(buildTraceability(loadPackage(fromTable)));
    expect(matrix.cases.map((c) => c.id)).toEqual(['PA-001', 'PA-002', 'PA-003', 'PA-004', 'PA-005']);

    const rows = (dir: string) => tableByCaption(prepareDoc(dir, 'pruebas-aceptacion').parsed.blocks, 'Matriz de trazabilidad').rows;
    expect(rows(fromHeadings)).toEqual(rows(fromTable));

    const { issues } = await checkPackage({ pkg: loadPackage(fromHeadings) });
    expect(issues.filter((i) => i.code === 'trace-case-missing')).toEqual([]);
    expect(issues.filter((i) => i.code === 'trace-feature-untested').map((i) => i.message)).toEqual([expect.stringContaining('CP-04')]);
  });

  it('detects missing case, orphan case, and inconsistent back-reference plus missing manual anchor', () => {
    const doc = `# Plan

## 4. Diseño de pruebas

Tabla: Características
| ID | Característica a probar | Rol | Trazabilidad (requisito o manual) | Casos |
|---|---|---|---|---|
| CP-01 | Login | Usuario | {{ref:manual-usuario#no-existe}} | PA-001, PA-099 |
| CP-02 | Otro | Usuario | — | PA-002 |

## 5. Casos

Tabla: Casos
| ID | Objetivo y prioridad | Trazabilidad | Pasos | Resultado esperado |
|---|---|---|---|---|
| PA-001 | Crítico. Login. | CP-01, CP-02 | 1. Ir. | Ok |
| PA-002 | Normal. Otro. | CP-02, CP-99 | 1. Ir. | Ok |
| PA-003 | Normal. Suelto. | — | 1. Ir. | Ok |
`;
    const matrix = buildTraceability(loadPackage(makePackage({ paDoc: doc })));
    expect(matrix.inconsistencies).toEqual([
      { kind: 'case-missing', featureId: 'CP-01', caseId: 'PA-099' },
      { kind: 'inconsistent', featureId: 'CP-02', caseId: 'PA-001' },
      { kind: 'inconsistent', featureId: 'CP-99', caseId: 'PA-002' },
      { kind: 'case-orphan', caseId: 'PA-003' },
    ]);
    expect(matrix.missingManualRefs).toEqual([
      {
        featureId: 'CP-01',
        ref: {
          anchor: 'no-existe',
          raw: '{{ref:manual-usuario#no-existe}}',
          heading: null,
          missing: true,
        },
      },
    ]);
  });
});

describe('[[TRAZABILIDAD]] / [[TRACEABILITY]] block', () => {
  const PA_DOC = `# Plan

## 4. Diseño de pruebas

Tabla: Características
| ID | Característica a probar | Rol | Trazabilidad (requisito o manual) | Casos |
|---|---|---|---|---|
| CP-01 | Flujo principal | Usuario | {{ref:manual-usuario#acceso}} | PA-001 a PA-004 |
| CP-02 | Pendiente | Admin | {{ref:manual-usuario#faltante}} | PA-005 |

### 4.1 Matriz de trazabilidad

[[TRAZABILIDAD]]

## 5. Casos

Tabla: Casos
| ID | Objetivo y prioridad | Trazabilidad | Pasos | Resultado esperado |
|---|---|---|---|---|
| PA-001 | Crítico. Caso 1. | CP-01 | 1. A | Ok |
| PA-002 | Normal. Caso 2. | CP-01 | 1. A | Ok |
| PA-003 | Normal. Caso 3. | CP-01 | 1. A | Ok |
| PA-004 | Normal. Caso 4. | CP-01 | 1. A | Ok |
| PA-005 | Normal. Caso 5. | CP-02 | 1. A | Ok |
`;

  it('renders Spanish matrix in pruebas-aceptacion and informe-verificacion', () => {
    const dir = makePackage({
      paDoc: PA_DOC,
      verifDoc: '# Informe\n\n## 1. Resumen\n\n[[TRAZABILIDAD]]\n',
      acceptance: `cases:
  PA-001: { result: pass }
  PA-002: { result: pass }
  PA-003: { result: pass }
observations:
  - { id: OBS-001, case: PA-002, description: Nota, severity: low, status: open, finding: H-003 }
`,
    });
    const pa = prepareDoc(dir, 'pruebas-aceptacion');
    expect(pa.blockIssues).toEqual([]);
    const t = tableByCaption(pa.parsed.blocks, 'Matriz de trazabilidad');
    expect(t.headers).toEqual(['Característica', 'Casos', 'Apartado del manual', 'Resultado', 'Hallazgos']);
    expect(t.rows).toEqual([
      ['CP-01: Flujo principal', 'PA-001, PA-002, PA-003, PA-004', '3.1 Acceso y cierre de sesión', '3 de 4 conformes', 'H-003'],
      ['CP-02: Pendiente', 'PA-005', '[por confirmar]', 'Sin ejecutar', '—'],
    ]);

    const iv = prepareDoc(dir, 'informe-verificacion');
    expect(iv.blockIssues).toEqual([]);
    expect(tableByCaption(iv.parsed.blocks, 'Matriz de trazabilidad').rows).toEqual(t.rows);
  });

  it('renders English alias [[TRACEABILITY]] and rejects arguments', () => {
    const enPa = `# Acceptance plan

## 4. Test design

Table: Features
| ID | Feature | Role | Traceability | Cases |
|---|---|---|---|---|
| CP-01 | Sign in | User | {{ref:manual-usuario#missing}} | PA-001 |

[[TRACEABILITY]]

[[TRAZABILIDAD x=1]]

## 5. Test cases

Table: Test cases
| ID | Objective and priority | Traceability | Steps | Expected result |
|---|---|---|---|---|
| PA-001 | Critical. Sign in. | CP-01 | Open | Opens |
`;
    const dir = makePackage({ paDoc: enPa, locale: 'en' });
    const prepared = prepareDoc(dir, 'pruebas-aceptacion');
    expect(prepared.blockIssues).toHaveLength(1);
    const t = tableByCaption(prepared.parsed.blocks, 'Traceability matrix');
    expect(t.headers).toEqual(['Feature', 'Cases', 'Manual section', 'Result', 'Findings']);
    expect(t.rows).toEqual([['CP-01: Sign in', 'PA-001', '[to confirm]', 'Not executed', '—']]);
  });
});

describe('check rules trace-*', () => {
  const traceCodes = async (dir: string, final: boolean) => {
    const result = await checkPackage({ pkg: loadPackage(dir), final });
    return result.issues
      .filter((i) => i.code.startsWith('trace-'))
      .map((i) => `${i.level}:${i.code}`)
      .sort();
  };

  it('does not trigger on template placeholders like <PA-001> or documents without CP rows', async () => {
    const tpl = fs.readFileSync(path.resolve('templates/pruebas-aceptacion/manual.md'), 'utf8');
    expect(await traceCodes(makePackage({ paDoc: tpl }), true)).toEqual([]);

    const noCp = `# Plan\n\n## 5. Casos\n\n| ID | Objetivo | Pasos | Resultado esperado |\n|---|---|---|---|\n| PA-001 | Crítico. X. | A | B |\n`;
    expect(await traceCodes(makePackage({ paDoc: noCp }), true)).toEqual([]);
  });

  it('reports all five trace-* rules with the right levels and escalates trace-manual-ref-missing on --final', async () => {
    const doc = `# Plan

## 4. Diseño de pruebas

Tabla: Características
| ID | Característica a probar | Rol | Trazabilidad (requisito o manual) | Casos |
|---|---|---|---|---|
| CP-01 | Acceso | Usuario | {{ref:manual-usuario#inexistente}} | PA-001, PA-099 |
| CP-02 | Vacía | Usuario | — | |

## 5. Casos

Tabla: Casos
| ID | Objetivo y prioridad | Trazabilidad | Pasos | Resultado esperado |
|---|---|---|---|---|
| PA-001 | Crítico. Acceso. | CP-01, CP-02 | 1. Ir. | Ok |
| PA-002 | Normal. Huérfano. | — | 1. Ir. | Ok |
`;
    const dir = makePackage({ paDoc: doc });
    expect(await traceCodes(dir, false)).toEqual([
      'error:trace-case-missing',
      'warning:trace-case-orphan',
      'warning:trace-feature-untested',
      'warning:trace-inconsistent',
      'warning:trace-manual-ref-missing',
    ]);
    expect(await traceCodes(dir, true)).toEqual([
      'error:trace-case-missing',
      'error:trace-manual-ref-missing',
      'warning:trace-case-orphan',
      'warning:trace-feature-untested',
      'warning:trace-inconsistent',
    ]);
  });
});

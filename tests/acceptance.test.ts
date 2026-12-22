import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { buildAcceptanceView, extractAcceptanceCases, loadAcceptance } from '../src/acceptance.js';
import { checkPackage } from '../src/check.js';
import { loadDocumentSource, prepareDocument } from '../src/document.js';
import { loadPackage } from '../src/manifest.js';
import { parseManual, type BlockNode } from '../src/manual/parse.js';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
});

const DOCUMENT = `# Plan de aceptación
# {{product.name}}

## 5. Casos de prueba de aceptación

### 5.1 Acceso y sesión

Tabla: Casos de prueba - acceso
| ID | Objetivo y prioridad | Trazabilidad | Precondiciones | Pasos | Resultado esperado |
|---|---|---|---|---|---|
| PA-001 | Crítico. Verificar el ingreso. | CP-01 | Cuenta activa | 1. Abrir. 2. Ingresar. | Se abre el inicio |
| PA-002 | Normal. Cerrar sesión. | CP-01 | PA-001 | 1. Pulsar salir. | Vuelve al ingreso |

### 5.2 Permisos

Tabla: Casos de prueba - permisos
| ID | Objetivo y prioridad | Trazabilidad | Precondiciones | Pasos | Resultado esperado |
|---|---|---|---|---|---|
| PA-003 | Crítico. Bloquear acciones ajenas. | CP-02 | PA-002 | 1. Intentar. | Se bloquea |

## 6. Registro de ejecución

[[REGISTRO_ACEPTACION]]

## 7. Registro de no conformidades

[[OBSERVACIONES_ACEPTACION]]

## 8. Resumen

[[RESUMEN_ACEPTACION]]
`;

function makePackage(options: { acceptance?: string; locale?: 'es' | 'en' } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'handover-accept-'));
  tempDirs.push(dir);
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
  - { type: pruebas-aceptacion, version: "1.0", status: draft }
`,
  );
  const docDir = path.join(dir, 'documents', 'pruebas-aceptacion');
  fs.mkdirSync(docDir, { recursive: true });
  fs.writeFileSync(path.join(docDir, 'manual.md'), DOCUMENT);
  if (options.acceptance !== undefined) fs.writeFileSync(path.join(dir, 'acceptance.yaml'), options.acceptance);
  return dir;
}

function prepare(dir: string) {
  const pkg = loadPackage(dir);
  const doc = pkg.documents[0];
  const source = loadDocumentSource(doc.dir, doc.relDir)!;
  return prepareDocument(pkg, doc, source, { findings: [], results: [], dependencies: null, schema: null, api: null, facts: null });
}

function tableByCaption(blocks: BlockNode[], caption: string) {
  const t = blocks.find((b) => b.type === 'table' && b.caption === caption);
  if (!t || t.type !== 'table') throw new Error(`no table ${caption}`);
  return { headers: t.headers.map((h) => h.raw), rows: t.rows.map((r) => r.map((c) => c.raw)) };
}

describe('extractAcceptanceCases', () => {
  it('reads the section 5 tables: group, priority, steps and expected result by header name', () => {
    const cases = extractAcceptanceCases(parseManual(DOCUMENT.replace('{{product.name}}', 'X')).blocks);
    expect(cases.map((c) => c.id)).toEqual(['PA-001', 'PA-002', 'PA-003']);
    expect(cases[0]).toEqual({
      id: 'PA-001',
      group: '5.1 Acceso y sesión',
      objective: 'Verificar el ingreso.',
      critical: true,
      steps: '1. Abrir. 2. Ingresar.',
      expected: 'Se abre el inicio',
    });
    expect(cases[1]).toMatchObject({ critical: false, objective: 'Cerrar sesión.' });
    expect(cases[2].group).toBe('5.2 Permisos');
  });

  it('ignores PA rows outside section 5 and English headers/prefixes work', () => {
    const md = `## 5. Test cases

### 5.1 Access

| ID | Objective and priority | Steps | Expected result |
|---|---|---|---|
| PA-010 | Critical: Sign in. | Open it | Opens |

## 6. Log

| Case | Result |
|---|---|
| PA-099 | x |
`;
    const cases = extractAcceptanceCases(parseManual(md).blocks);
    expect(cases).toEqual([
      { id: 'PA-010', group: '5.1 Access', objective: 'Sign in.', critical: true, steps: 'Open it', expected: 'Opens' },
    ]);
  });
});

const AS_HEADINGS = `# Plan de aceptación
# X

## 5. Casos de prueba

### 5.1 Grupo A

#### PA-001 — Explorar inicio

- **Prioridad:** Crítico
- **Trazabilidad:** CP-01 · {{ref:manual-usuario#acceso}}
- **Precondiciones:** Sesión cerrada.
- **Pasos:**
  1. Abra la aplicación
     y espere.
  2. Revise la pantalla:
    - el buscador
- **Resultado esperado:** Se muestran los datos
  sin cierres.

#### PA-002 - Guion

- **Prioridad**: Normal
- **Pasos:**
  - Abrir
  - Cerrar

Comentario suelto que no es parte del caso.

#### PA-003: Sin campos

### 5.2 Grupo B

#### PA-004 – Raya corta

- **Priority:** **Critical**
- **Steps:** Tap \`Save\`.
- **Expected result:** Saved
- **Notas:** esto no es el resultado.

Tabla: Casos en tabla
| ID | Objetivo y prioridad | Trazabilidad | Pasos | Resultado esperado |
|---|---|---|---|---|
| PA-001 | Normal. Repetido. | CP-09 | 1. No. | No |
| PA-005 | Crítico. En tabla. | CP-02 | 1. Sí. | Sí |

## 6. Registro de ejecución

#### PA-099 — Fuera de la sección 5
`;

describe('extractAcceptanceCases with one heading per case', () => {
  const cases = extractAcceptanceCases(parseManual(AS_HEADINGS).blocks);

  it('reads both forms, keeps the first of a repeated id and ignores headings outside section 5', () => {
    expect(cases.map((c) => c.id)).toEqual(['PA-001', 'PA-002', 'PA-003', 'PA-004', 'PA-005']);
    expect(cases[0]).toEqual({
      id: 'PA-001',
      group: '5.1 Grupo A',
      objective: 'Explorar inicio',
      critical: true,
      steps: '1. Abra la aplicación y espere.\n2. Revise la pantalla:\n- el buscador',
      expected: 'Se muestran los datos sin cierres.',
    });
    expect(cases[4]).toMatchObject({ group: '5.2 Grupo B', objective: 'En tabla.', critical: true });
  });

  it('tolerates missing fields and reads English labels', () => {
    expect(cases[1]).toMatchObject({ objective: 'Guion', critical: false, steps: '1. Abrir\n2. Cerrar', expected: null });
    expect(cases[2]).toEqual({ id: 'PA-003', group: '5.1 Grupo A', objective: 'Sin campos', critical: false, steps: null, expected: null });
    expect(cases[3]).toMatchObject({ group: '5.2 Grupo B', critical: true, steps: 'Tap Save.', expected: 'Saved' });
  });

  it('fills the execution log and the summary blocks', () => {
    const dir = makePackage({ acceptance: 'cases:\n  PA-001: { result: pass }\n' });
    fs.writeFileSync(
      path.join(dir, 'documents', 'pruebas-aceptacion', 'manual.md'),
      `${AS_HEADINGS}\n## 7. Registro\n\n[[REGISTRO_ACEPTACION]]\n\n## 8. Resumen\n\n[[RESUMEN_ACEPTACION]]\n`,
    );
    const prepared = prepare(dir);
    expect(prepared.acceptanceCases).toHaveLength(5);
    expect(tableByCaption(prepared.parsed.blocks, 'Registro de ejecución de los casos de prueba').rows.map((r) => r[0])).toEqual([
      'PA-001', 'PA-002', 'PA-003', 'PA-004', 'PA-005',
    ]);
    expect(tableByCaption(prepared.parsed.blocks, 'Resumen de resultados de aceptación').rows.slice(0, 2).map((r) => r[1])).toEqual(['5', '3']);
  });
});

describe('acceptance.yaml and view', () => {
  it('loads a missing file as empty and rejects invalid content', () => {
    const dir = makePackage();
    expect(loadAcceptance(dir)).toMatchObject({ exists: false, etag: null });
    fs.writeFileSync(path.join(dir, 'acceptance.yaml'), 'cases:\n  PA-1:\n    result: pass\n');
    expect(() => loadAcceptance(dir)).toThrow(/Invalid acceptance record/);
    fs.writeFileSync(path.join(dir, 'acceptance.yaml'), 'cases:\n  PA-001:\n    result: maybe\n');
    expect(() => loadAcceptance(dir)).toThrow(/result/);
  });

  it('computes totals and the criterion from the cases and observations', () => {
    const dir = makePackage({
      acceptance: `cases:
  PA-001: { result: pass, tester: Ana, date: 2026-12-20 }
  PA-003: { result: fail }
observations:
  - { id: OBS-001, case: PA-003, description: Falla, severity: critical, status: open }
`,
    });
    const { acceptanceCases } = prepare(dir);
    const view = buildAcceptanceView(acceptanceCases, loadAcceptance(dir).data);
    expect(view.totals).toEqual({ total: 3, critical: 2, pass: 1, fail: 1, na: 0, pending: 1, criticalPass: 1, criticalFail: 1 });
    expect(view.criterionMet).toBe(false);
    expect(view.cases[2].observations).toEqual(['OBS-001']);
    const ok = buildAcceptanceView(acceptanceCases, {
      cases: { 'PA-001': { result: 'pass' }, 'PA-003': { result: 'na' } },
      observations: [],
    });
    expect(ok.criterionMet).toBe(true);
  });
});

describe('acceptance blocks', () => {
  it('without a record the log is the empty paper form and the observation table keeps a blank row', () => {
    const { parsed, blockIssues } = prepare(makePackage());
    expect(blockIssues).toEqual([]);
    const log = tableByCaption(parsed.blocks, 'Registro de ejecución de los casos de prueba');
    expect(log.headers).toEqual(['Caso', 'Resultado real obtenido', 'Estado', 'Probador y fecha', 'Evidencia u observación']);
    expect(log.rows.map((r) => r[0])).toEqual(['PA-001', 'PA-002', 'PA-003']);
    expect(log.rows[0][2]).toBe('☐ Conforme ☐ No conforme ☐ No aplica');
    expect(tableByCaption(parsed.blocks, 'Registro de no conformidades y observaciones').rows).toEqual([['OBS-001', '', '', '', '', '']]);
    expect(tableByCaption(parsed.blocks, 'Resumen de resultados de aceptación').rows).toEqual([
      ['Total de casos', '3'],
      ['Casos críticos', '2'],
      ['Conformes', '0'],
      ['No conformes', '0'],
      ['No aplica', '0'],
      ['Sin ejecutar', '3'],
    ]);
  });

  it('marks the recorded result and lists observations and totals', () => {
    const dir = makePackage({
      acceptance: `cases:
  PA-001: { result: pass, actual: Abrió bien, tester: Ana, date: 2026-12-20, evidence: capturas/01.png }
  PA-002: { result: fail, actual: Se colgó }
observations:
  - { id: OBS-001, case: PA-002, description: Se cuelga al salir, severity: medium, action: Corregir, status: open, finding: H-004 }
`,
    });
    const { parsed } = prepare(dir);
    const log = tableByCaption(parsed.blocks, 'Registro de ejecución de los casos de prueba');
    expect(log.rows[0]).toEqual(['PA-001', 'Abrió bien', '☒ Conforme ☐ No conforme ☐ No aplica', 'Ana\n2026-12-20', 'capturas/01.png']);
    expect(log.rows[1][2]).toBe('☐ Conforme ☒ No conforme ☐ No aplica');
    expect(log.rows[1][4]).toBe('OBS-001');
    expect(log.rows[2][2]).toBe('☐ Conforme ☐ No conforme ☐ No aplica');
    expect(tableByCaption(parsed.blocks, 'Registro de no conformidades y observaciones').rows).toEqual([
      ['OBS-001', 'PA-002', 'Se cuelga al salir\nHallazgo H-004', 'Media', 'Corregir', 'Abierta'],
    ]);
    const summary = tableByCaption(parsed.blocks, 'Resumen de resultados de aceptación').rows;
    expect(summary.slice(2)).toEqual([['Conformes', '1'], ['No conformes', '1'], ['No aplica', '0'], ['Sin ejecutar', '1']]);
  });

  it('renders in English and rejects arguments', () => {
    const dir = makePackage({ locale: 'en' });
    const docPath = path.join(dir, 'documents', 'pruebas-aceptacion', 'manual.md');
    fs.writeFileSync(docPath, DOCUMENT.replace('[[RESUMEN_ACEPTACION]]', '[[ACCEPTANCE_SUMMARY]]\n\n[[REGISTRO_ACEPTACION x=1]]'));
    const { parsed, blockIssues } = prepare(dir);
    expect(blockIssues).toHaveLength(1);
    expect(tableByCaption(parsed.blocks, 'Acceptance results summary').rows[0]).toEqual(['Total cases', '3']);
    expect(tableByCaption(parsed.blocks, 'Execution log of the test cases').rows[0][2]).toBe('☐ Accepted ☐ Not accepted ☐ Not applicable');
  });
});

describe('check rules acceptance-*', () => {
  const codes = async (dir: string, final: boolean) => {
    const result = await checkPackage({ pkg: loadPackage(dir), final });
    return result.issues.filter((i) => i.code.startsWith('acceptance-')).map((i) => `${i.level}:${i.code}`);
  };

  it('reports nothing without acceptance.yaml', async () => {
    expect(await codes(makePackage(), true)).toEqual([]);
  });

  it('flags unknown cases as errors and pending cases as a warning', async () => {
    const dir = makePackage({
      acceptance: `cases:
  PA-001: { result: pass }
  PA-050: { result: pass }
observations:
  - { id: OBS-001, case: PA-077, description: x, severity: low, status: open }
`,
    });
    expect(await codes(dir, false)).toEqual(['error:acceptance-unknown-case', 'error:acceptance-unknown-case', 'warning:acceptance-pending']);
  });

  it('with --final a failed critical case or an open critical observation is an error', async () => {
    const failed = makePackage({ acceptance: 'cases:\n  PA-001: { result: fail }\n  PA-002: { result: pass }\n  PA-003: { result: pass }\n' });
    expect(await codes(failed, false)).toEqual([]);
    expect(await codes(failed, true)).toEqual(['error:acceptance-critical-failed']);
    const observed = makePackage({
      acceptance: `cases:
  PA-001: { result: pass }
  PA-002: { result: pass }
  PA-003: { result: pass }
observations:
  - { id: OBS-001, case: PA-001, description: x, severity: critical, status: open }
`,
    });
    expect(await codes(observed, true)).toEqual(['error:acceptance-critical-failed']);
    const resolved = observed.replace(/$/, '');
    fs.writeFileSync(path.join(resolved, 'acceptance.yaml'), fs.readFileSync(path.join(resolved, 'acceptance.yaml'), 'utf8').replace('status: open', 'status: resolved'));
    expect(await codes(resolved, true)).toEqual([]);
  });

  it('reports an invalid acceptance.yaml', async () => {
    expect(await codes(makePackage({ acceptance: 'cases:\n  PA-001: { result: maybe }\n' }), false)).toEqual(['error:acceptance-invalid']);
  });
});

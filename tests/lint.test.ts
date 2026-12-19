import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { HandoverConfig } from '../src/config.js';
import { lintManual } from '../src/manual/lint.js';
import { parseManual } from '../src/manual/parse.js';

const tempDirs: string[] = [];

function makeTempDir(prefix = 'handover-lint-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  fs.mkdirSync(path.join(dir, 'manual-usuario', 'assets'), { recursive: true });
  return dir;
}

function makeConfig(overrides: Partial<HandoverConfig> = {}): HandoverConfig {
  return {
    locale: 'es',
    organization: 'Organización de Prueba',
    author: 'Equipo',
    brand: {
      primaryColor: '#1F3A5F',
      font: 'Calibri',
    },
    app: {
      baseUrl: 'http://localhost:3000',
      viewport: { width: 1366, height: 800 },
      roles: [
        {
          id: 'admin',
          name: 'Administrador',
          userEnv: 'HANDOVER_ADMIN_USER',
          passwordEnv: 'HANDOVER_ADMIN_PASSWORD',
        },
      ],
    },
    ...overrides,
  };
}

const COMPLETE_MINIMAL_ES_MANUAL = `# Manual de Usuario
# Sistema de Prueba

**Versión:** 1.0

[[TOC]]

## 1. Introducción

Texto de introducción para todos los usuarios en todo momento.

## 2. Visión general

Descripción general.

## 3. Tareas comunes

### 3.1 Consultas

#### 3.1.1 Consultar estado

**Quién:** Todos los usuarios.

**Antes de empezar:** Haber iniciado sesión.

**Pasos:**

1. Haga clic en «Estado».

**Resultado:** Se muestra el estado actual.

**Si algo falla:** Consulte la sección de problemas frecuentes.

## 4. Problemas frecuentes y mensajes del sistema

Sin incidencias conocidas.

## 5. Soporte técnico

Correo de soporte.

## 6. Glosario

Términos del sistema.

## Historial de versiones

Tabla: Historial de versiones
| Versión | Fecha | Cambio |
|---|---|---|
| 1.0 | 2026-01-01 | Inicial |
`;

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('lintManual', () => {
  it('passes cleanly on a valid minimal manual', async () => {
    const dir = makeTempDir();
    const config = makeConfig();
    const ast = parseManual(COMPLETE_MINIMAL_ES_MANUAL);
    const result = await lintManual({
      dir,
      config,
      ast,
      markdownText: COMPLETE_MINIMAL_ES_MANUAL,
    });

    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
  });

  it('reports error for missing referenced image and missing logo', async () => {
    const dir = makeTempDir();
    const config = makeConfig({
      brand: { primaryColor: '#1F3A5F', font: 'Calibri', logo: 'assets/logo-inexistente.png' },
    });
    const md = `${COMPLETE_MINIMAL_ES_MANUAL}\n![Pantalla faltante](assets/no-existe.png)\n`;
    const ast = parseManual(md);

    const result = await lintManual({ dir, config, ast, markdownText: md });

    const missingErrors = result.errors.filter((e) => e.code === 'missing-image');
    expect(missingErrors).toHaveLength(2);
    expect(missingErrors.some((e) => e.file === 'handover.config.yaml')).toBe(true);
    expect(missingErrors.some((e) => e.file === 'manual-usuario/manual.md' && e.line !== undefined)).toBe(true);
  });

  it('reports error for table without Tabla: caption', async () => {
    const dir = makeTempDir();
    const config = makeConfig();
    const md = `${COMPLETE_MINIMAL_ES_MANUAL}
| Columna A | Columna B |
|---|---|
| Valor 1 | Valor 2 |
`;
    const ast = parseManual(md);

    const result = await lintManual({ dir, config, ast, markdownText: md });

    const tableErrors = result.errors.filter((e) => e.code === 'table-missing-caption');
    expect(tableErrors).toHaveLength(1);
    expect(tableErrors[0].line).toBeGreaterThan(0);
  });

  it('reports warning (not error) for Spanish procedure missing required blocks', async () => {
    const dir = makeTempDir();
    const config = makeConfig();
    const md = `${COMPLETE_MINIMAL_ES_MANUAL}
### 6.1 Operaciones

#### 6.1.1 Crear registro

**Pasos:**

1. Haga clic en «Nuevo».
`;
    const ast = parseManual(md);

    const result = await lintManual({ dir, config, ast, markdownText: md });

    expect(result.errors.filter((e) => e.code === 'procedure-missing-block')).toHaveLength(0);
    const procWarnings = result.warnings.filter((w) => w.code === 'procedure-missing-block');
    expect(procWarnings).toHaveLength(1);
    expect(procWarnings[0].message).toContain('Quién');
    expect(procWarnings[0].message).toContain('Antes de empezar');
    expect(procWarnings[0].message).toContain('Resultado');
    expect(procWarnings[0].message).toContain('Si algo falla');
  });

  it('supports English procedure keywords (Who, Before you start, Steps, Result, If something goes wrong)', async () => {
    const dir = makeTempDir();
    const config = makeConfig({ locale: 'en' });
    const md = `# User Manual
# Demo App

## 1. Introduction

Intro text.

## 2. Overview

Overview text.

## 3. Common tasks

### 3.1 Basic tasks

#### 3.1.1 Valid task

**Who:** All users.

**Before you start:** Sign in first.

**Steps:**

1. Click «Save».

**Result:** Record is saved.

**If something goes wrong:** Contact support.

#### 3.1.2 Incomplete task

**Steps:**

1. Click «Delete».

## 4. Troubleshooting

Info.

## 5. Technical support

Info.

## 6. Glossary

Info.

## Version history

Table: Version history
| Version | Date |
|---|---|
| 1.0 | 2026-01-01 |
`;
    const ast = parseManual(md);

    const result = await lintManual({ dir, config, ast, markdownText: md });

    expect(result.errors.filter((e) => e.code === 'procedure-missing-block')).toHaveLength(0);
    const procWarnings = result.warnings.filter((w) => w.code === 'procedure-missing-block');
    expect(procWarnings).toHaveLength(1);
    expect(procWarnings[0].message).toContain('3.1.2 Incomplete task');
    expect(procWarnings[0].message).toContain('Who');
    expect(procWarnings[0].message).toContain('If something goes wrong');
  });

  it('reports error for invalid config', async () => {
    const dir = makeTempDir();
    const ast = parseManual(COMPLETE_MINIMAL_ES_MANUAL);

    const result = await lintManual({
      dir,
      config: { locale: 'es', organization: '', brand: { primaryColor: 'red' } },
      ast,
      markdownText: COMPLETE_MINIMAL_ES_MANUAL,
    });

    expect(result.errors.some((e) => e.code === 'invalid-config')).toBe(true);
  });

  it('reports warning for orphan image in assets/', async () => {
    const dir = makeTempDir();
    const config = makeConfig();
    fs.writeFileSync(path.join(dir, 'manual-usuario', 'assets', 'huerfana.png'), Buffer.from([0x89, 0x50]));
    const ast = parseManual(COMPLETE_MINIMAL_ES_MANUAL);

    const result = await lintManual({
      dir,
      config,
      ast,
      markdownText: COMPLETE_MINIMAL_ES_MANUAL,
    });

    const orphanWarnings = result.warnings.filter((w) => w.code === 'orphan-image');
    expect(orphanWarnings).toHaveLength(1);
    expect(orphanWarnings[0].file).toContain('huerfana.png');
  });

  it('reports warning for referenced image without capture recipe or static.txt entry when captures/ exists', async () => {
    const dir = makeTempDir();
    const config = makeConfig();
    const assetsDir = path.join(dir, 'manual-usuario', 'assets');
    const capturesDir = path.join(dir, 'manual-usuario', 'captures');
    fs.mkdirSync(capturesDir, { recursive: true });

    fs.writeFileSync(path.join(assetsDir, 'con-receta.png'), Buffer.from([1]));
    fs.writeFileSync(path.join(assetsDir, 'estatica.png'), Buffer.from([1]));
    fs.writeFileSync(path.join(assetsDir, 'sin-receta.png'), Buffer.from([1]));

    fs.writeFileSync(
      path.join(capturesDir, 'demo.capture.mjs'),
      `export default { shots: [{ name: 'con-receta', path: '/' }] };\n`,
      'utf8',
    );
    fs.writeFileSync(
      path.join(capturesDir, 'static.txt'),
      `# Static diagrams\nestatica.png\n`,
      'utf8',
    );

    const md = `${COMPLETE_MINIMAL_ES_MANUAL}
![Con receta](assets/con-receta.png)

![Estática](assets/estatica.png)

![Sin receta](assets/sin-receta.png)
`;
    const ast = parseManual(md);

    const result = await lintManual({ dir, config, ast, markdownText: md });

    const recipeWarnings = result.warnings.filter((w) => w.code === 'image-missing-recipe');
    expect(recipeWarnings).toHaveLength(1);
    expect(recipeWarnings[0].message).toContain('assets/sin-receta.png');
  });

  it('does not check capture recipes when captures/ directory does not exist', async () => {
    const dir = makeTempDir();
    const config = makeConfig();
    fs.writeFileSync(path.join(dir, 'manual-usuario', 'assets', 'sin-receta.png'), Buffer.from([1]));
    const md = `${COMPLETE_MINIMAL_ES_MANUAL}\n![Sin receta](assets/sin-receta.png)\n`;
    const ast = parseManual(md);

    const result = await lintManual({ dir, config, ast, markdownText: md });

    expect(result.warnings.filter((w) => w.code === 'image-missing-recipe')).toHaveLength(0);
  });

  it('reports warning for unresolved markers without flagging normal Spanish "todo/todos"', async () => {
    const dir = makeTempDir();
    const config = makeConfig();
    const md = `${COMPLETE_MINIMAL_ES_MANUAL}
Aplica a todos los usuarios en todo momento.
Detalle [por confirmar] con el cliente.
Dato por confirmar antes de entrega.
TODO completar esta explicación.
Valor tbd y campo [PENDING].
`;
    const ast = parseManual(md);

    const result = await lintManual({ dir, config, ast, markdownText: md });

    const markerWarnings = result.warnings.filter((w) => w.code === 'unresolved-marker');
    expect(markerWarnings).toHaveLength(5);
  });

  it('allows valid numeric references and warns only on broken-reference', async () => {
    const dir = makeTempDir();
    const config = makeConfig();
    fs.writeFileSync(path.join(dir, 'manual-usuario', 'assets', 'img1.png'), Buffer.from([1]));

    const md = `${COMPLETE_MINIMAL_ES_MANUAL}
### 4.1 Errores comunes

### 4.2 Configuración avanzada

![Pantalla de ejemplo](assets/img1.png)

Tabla: Segunda tabla
| A | B |
|---|---|
| 1 | 2 |

Tabla: Tercera tabla
| C | D |
|---|---|
| 3 | 4 |

Consulte la sección 4.2, el capítulo 4, la tabla 2 y la figura 1.
También revise la sección 9.9, la tabla 99 y la figura 5.
`;
    const ast = parseManual(md);

    const result = await lintManual({ dir, config, ast, markdownText: md });

    const broken = result.warnings.filter((w) => w.code === 'broken-reference');
    expect(broken).toHaveLength(3);
    expect(broken.some((w) => w.message.includes('sección 9.9'))).toBe(true);
    expect(broken.some((w) => w.message.includes('tabla 99'))).toBe(true);
    expect(broken.some((w) => w.message.includes('figura 5'))).toBe(true);

    // Valid references are resolved in result.references without generating warnings
    const validSectionRef = result.references.find((r) => r.raw === 'sección 4.2');
    expect(validSectionRef?.target).toBe('4.2 Configuración avanzada');
    const validTableRef = result.references.find((r) => r.raw === 'tabla 2');
    expect(validTableRef?.target).toBe('Segunda tabla');
    const validFigureRef = result.references.find((r) => r.raw === 'figura 1');
    expect(validFigureRef?.target).toBe('Pantalla de ejemplo');
  });

  it('warns on heading-numbering issues (skipped, parent mismatch, duplicate) and ignores unnumbered headings', async () => {
    const dir = makeTempDir();
    const config = makeConfig();
    const md = `# Manual de Usuario
# Sistema

## Índice de figuras

[[FIGURAS]]

## 1. Introducción

Texto.

## 2. Visión general

Texto.

## 3. Tareas comunes

### 3.1 Primera sección

### 3.2 Segunda sección

### 3.4 Cuarta sección saltada

### 3.2 Duplicada

### 4.1 Sección con padre incorrecto

## 4. Problemas frecuentes

Texto.

## 5. Soporte técnico

Texto.

## 6. Glosario

Texto.

## Anexo A. Índice alfabético

Texto.

## Historial de versiones

Tabla: Historial
| Versión | Fecha |
|---|---|
| 1.0 | 2026-01-01 |
`;
    const ast = parseManual(md);

    const result = await lintManual({ dir, config, ast, markdownText: md });

    const numberingWarnings = result.warnings.filter((w) => w.code === 'heading-numbering');
    expect(numberingWarnings).toHaveLength(3);
    expect(numberingWarnings.some((w) => w.message.includes('3.4') && w.message.includes('3.3'))).toBe(true);
    expect(numberingWarnings.some((w) => w.message.includes('3.2') && w.message.includes('duplicada'))).toBe(true);
    expect(numberingWarnings.some((w) => w.message.includes('4.1') && w.message.includes('3'))).toBe(true);
  });

  it('reports warning for missing mandatory chapters (including multi-role chapters when roles > 1)', async () => {
    const dir = makeTempDir();
    const config = makeConfig({
      app: {
        baseUrl: 'http://localhost:3000',
        viewport: { width: 1366, height: 800 },
        roles: [
          { id: 'admin', name: 'Admin', userEnv: 'U1', passwordEnv: 'P1' },
          { id: 'user', name: 'User', userEnv: 'U2', passwordEnv: 'P2' },
        ],
      },
    });
    const ast = parseManual(COMPLETE_MINIMAL_ES_MANUAL);

    const result = await lintManual({
      dir,
      config,
      ast,
      markdownText: COMPLETE_MINIMAL_ES_MANUAL,
    });

    const missingChapters = result.warnings.filter((w) => w.code === 'missing-mandatory-chapter');
    expect(missingChapters).toHaveLength(2);
    expect(missingChapters.some((w) => w.message.includes('Guía por rol'))).toBe(true);
    expect(missingChapters.some((w) => w.message.includes('Permisos por rol'))).toBe(true);
  });
});

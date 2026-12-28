import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { HandoverConfig } from '../src/config.js';
import { groupNoisyWarnings, lintManual } from '../src/manual/lint.js';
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
    const config = makeConfig({
      app: {
        baseUrl: 'http://localhost:3000',
        viewport: { width: 1366, height: 800 },
        roles: [
          { id: 'admin', name: 'Administrador' },
          { id: 'editor', name: 'Editor' },
        ],
      },
    });
    const md = `${COMPLETE_MINIMAL_ES_MANUAL}
### 6.1 Operaciones

#### 6.1.1 Crear registro

**Pasos:**

1. Haga clic en «Nuevo».
2. Escriba el nombre.
3. Elija el rol.
4. Haga clic en «Guardar».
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
    const config = makeConfig({
      locale: 'en',
      app: {
        baseUrl: 'http://localhost:3000',
        viewport: { width: 1366, height: 800 },
        roles: [
          { id: 'admin', name: 'Admin' },
          { id: 'editor', name: 'Editor' },
        ],
      },
    });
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
2. Pick a reason.
3. Type the name.
4. Click «Confirm».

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
    expect(markerWarnings).toHaveLength(4);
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

  it('warns on template-placeholder <...> outside code spans, code blocks, HTML comments, and autolinks', async () => {
    const dir = makeTempDir();
    const config = makeConfig();
    const md = `${COMPLETE_MINIMAL_ES_MANUAL}
**Código:** <MAN-001>
**Fecha:** <AAAA-MM-DD>
Valor en código en línea: \`<no-debe-avisar>\`.
Enlace automático: <https://example.com> y correo <soporte@example.com>.
Desigualdad matemática: si a < b y c > d entonces continúa.
<!-- comentario con <ignorado> -->

\`\`\`text
<dentro-de-bloque-de-codigo>
\`\`\`

~~~markdown
<otro-bloque>
~~~

Texto con <pendiente> y <!-- oculto --> <visible>.
`;
    const ast = parseManual(md);
    const result = await lintManual({ dir, config, ast, markdownText: md });

    const placeholders = result.warnings.filter((w) => w.code === 'template-placeholder');
    expect(placeholders).toHaveLength(4);
    expect(placeholders.map((w) => w.message).join('\n')).toContain('<MAN-001>');
    expect(placeholders.map((w) => w.message).join('\n')).toContain('<AAAA-MM-DD>');
    expect(placeholders.map((w) => w.message).join('\n')).toContain('<pendiente>');
    expect(placeholders.map((w) => w.message).join('\n')).toContain('<visible>');
    expect(placeholders.map((w) => w.message).join('\n')).not.toContain('<no-debe-avisar>');
    expect(placeholders.map((w) => w.message).join('\n')).not.toContain('<dentro-de-bloque-de-codigo>');
    expect(placeholders.map((w) => w.message).join('\n')).not.toContain('<otro-bloque>');
    expect(placeholders.map((w) => w.message).join('\n')).not.toContain('<ignorado>');
  });

  it('does not require Quién/Who block for procedures inside a role-named chapter or section', async () => {
    const dir = makeTempDir();
    const config = makeConfig({
      app: {
        baseUrl: 'http://localhost:3000',
        viewport: { width: 1366, height: 800 },
        roles: [
          { id: 'admin', name: 'Administrador' },
          { id: 'tech', name: 'Técnico' },
        ],
      },
    });
    const md = `# Manual de Usuario
# Sistema de Prueba

## 1. Introducción

Intro.

## 2. Visión general

General.

## 3. Tareas comunes

### 3.1 Comunes

#### 3.1.1 Sin quién fuera de rol

**Antes de empezar:** Tener sesión.

**Pasos:**

1. Haga clic en «Ver».

**Resultado:** Se muestra.

**Si algo falla:** Consulte soporte.

## 4. Guía del técnico

### 4.1 Atender orden

**Antes de empezar:** Tener orden asignada.

**Pasos:**

1. Haga clic en «Atender».

**Resultado:** Orden abierta.

**Si algo falla:** Consulte el capítulo 6.

### 4.2 Orden incompleta del técnico

**Pasos:**

1. Haga clic en «Cerrar».
2. Elija el motivo.
3. Adjunte la foto.
4. Confirme.

## 5. Guía por rol

### 5.1 Administrador

#### 5.1.1 Crear usuario

**Antes de empezar:** Acceder a configuración.

**Pasos:**

1. Haga clic en «Nuevo».

**Resultado:** Usuario creado.

**Si algo falla:** Revise permisos.

## 6. Problemas frecuentes y mensajes del sistema

Info.

## 7. Permisos por rol

Tabla: Permisos
| Acción | Admin | Técnico |
|---|---|---|
| Ver | Sí | Sí |

## 8. Soporte técnico

Info.

## 9. Glosario

Info.

## Historial de versiones

Tabla: Historial
| Versión | Fecha |
|---|---|
| 1.0 | 2026-01-01 |
`;
    const ast = parseManual(md);
    const result = await lintManual({ dir, config, ast, markdownText: md });

    const procWarnings = result.warnings.filter((w) => w.code === 'procedure-missing-block');
    // 3.1.1 (outside role chapter) still requires Quién
    // 4.1 (under "## 4. Guía del técnico") does NOT require Quién -> no warning
    // 4.2 (under "## 4. Guía del técnico") omits Quién from missing list, still warns on other 3 blocks
    // 5.1.1 (under "### 5.1 Administrador") does NOT require Quién -> no warning
    expect(procWarnings).toHaveLength(2);
    const w311 = procWarnings.find((w) => w.message.includes('3.1.1'));
    expect(w311?.message).toContain('Quién');
    const w42 = procWarnings.find((w) => w.message.includes('4.2'));
    expect(w42?.message).not.toContain('Quién');
    expect(w42?.message).toContain('Antes de empezar');
    expect(w42?.message).toContain('Resultado');
    expect(w42?.message).toContain('Si algo falla');
  });

  it('supports template-placeholder and role-named heading exemption in English', async () => {
    const dir = makeTempDir();
    const config = makeConfig({
      locale: 'en',
      app: {
        baseUrl: 'http://localhost:3000',
        viewport: { width: 1366, height: 800 },
        roles: [{ id: 'tech', name: 'Technician' }],
      },
    });
    const md = `# User Manual
# Demo

**Owner:** <team-name>

## 1. Introduction

Text.

## 2. Overview

Text.

## 3. Common tasks

Text.

## 4. Technician Guide

### 4.1 Close ticket

**Before you start:** Open ticket.

**Steps:**

1. Click «Close».

**Result:** Ticket closed.

**If something goes wrong:** Contact support.

## 5. Troubleshooting

Text.

## 6. Technical support

Text.

## 7. Glossary

Text.

## Version history

Table: Version history
| Version | Date |
|---|---|
| 1.0 | 2026-01-01 |
`;
    const ast = parseManual(md);
    const result = await lintManual({ dir, config, ast, markdownText: md });

    expect(result.warnings.filter((w) => w.code === 'procedure-missing-block')).toHaveLength(0);
    const placeholders = result.warnings.filter((w) => w.code === 'template-placeholder');
    expect(placeholders).toHaveLength(1);
    expect(placeholders[0].message).toContain('Unfilled template placeholder');
    expect(placeholders[0].message).toContain('<team-name>');
  });

  it('handles composite/cropped figures and bare filenames under assets/ for missing, orphan, and recipe checks', async () => {
    const dir = makeTempDir();
    const assetsDir = path.join(dir, 'manual-usuario', 'assets');
    const capturesDir = path.join(dir, 'manual-usuario', 'captures');
    fs.mkdirSync(capturesDir, { recursive: true });
    fs.writeFileSync(path.join(assetsDir, 'a.png'), 'png-a');
    fs.writeFileSync(path.join(assetsDir, 'b.png'), 'png-b');
    fs.writeFileSync(path.join(assetsDir, 'c.png'), 'png-c');
    fs.writeFileSync(path.join(capturesDir, 'static.txt'), 'a.png\nb.png\n');

    const config = makeConfig();
    const md = `${COMPLETE_MINIMAL_ES_MANUAL}
![Compuesta](a.png|assets/b.png@10,10,90,90|c.png@0,0,50,100)

![Faltante](a.png|missing-crop.png@5,5,95,95)
`;
    const ast = parseManual(md);
    const result = await lintManual({ dir, config, ast, markdownText: md });

    const missing = result.errors.filter((e) => e.code === 'missing-image');
    expect(missing).toHaveLength(1);
    expect(missing[0].message).toContain('missing-crop.png');
    expect(missing[0].message).not.toContain('@');

    expect(result.warnings.filter((w) => w.code === 'orphan-image')).toHaveLength(0);

    const noRecipe = result.warnings.filter((w) => w.code === 'image-missing-recipe');
    expect(noRecipe.map((w) => w.message)).toEqual([
      expect.stringContaining('c.png'),
      expect.stringContaining('missing-crop.png'),
    ]);
  });

  it('exempts Quién block when heading matches role id as well as role name', async () => {
    const dir = makeTempDir();
    const config = makeConfig({
      app: {
        baseUrl: 'http://localhost:3000',
        viewport: { width: 1366, height: 800 },
        roles: [
          { id: 'admin', name: 'Administrador General' },
          { id: 'supervisor', name: 'Supervisor de Riesgos' },
        ],
      },
    });
    const md = `# Manual de Usuario
# Demo

## 1. Introducción

Texto.

## 2. Visión general

Texto.

## 3. Tareas comunes

Texto.

## 4. Guía por rol

Texto.

## 5. Guía del supervisor

### 5.1 Aprobar informe

**Antes de empezar:** Abrir bandeja.

**Pasos:**

1. Haga clic en «Aprobar».

**Resultado:** Informe aprobado.

**Si algo falla:** Contacte soporte.

## 6. Permisos por rol

Tabla: Permisos
| Acción | Admin | Supervisor |
|---|---|---|
| Aprobar | Sí | Sí |

## 7. Problemas frecuentes y mensajes del sistema

Texto.

## 8. Soporte técnico

Texto.

## 9. Glosario

Texto.

## Historial de versiones

Tabla: Historial
| Versión | Fecha |
|---|---|
| 1.0 | 2026-01-01 |
`;
    const ast = parseManual(md);
    const result = await lintManual({ dir, config, ast, markdownText: md });

    expect(result.warnings.filter((w) => w.code === 'procedure-missing-block')).toHaveLength(0);
  });

  it('warns with variable-in-code for {{...}} inside inline code spans unless escaped', async () => {
    const dir = makeTempDir();
    const config = makeConfig();
    const md = `${COMPLETE_MINIMAL_ES_MANUAL}
Ejemplo sin escapar: \`{{product.name}}\` y \`{{results.unit.passed}}\`.
Ejemplo escapado: \`\\{{product.name}}\`.
\`\`\`md
{{product.version}}
\`\`\`
`;
    const ast = parseManual(md);
    const result = await lintManual({ dir, config, ast, markdownText: md });

    const varInCode = result.warnings.filter((w) => w.code === 'variable-in-code');
    expect(varInCode).toHaveLength(2);
    expect(varInCode[0].message).toContain('{{product.name}}');
    expect(varInCode[1].message).toContain('{{results.unit.passed}}');
  });

  it('preserves inline code spans inside template-placeholder warnings while still ignoring code-only placeholders', async () => {
    const dir = makeTempDir();
    const config = makeConfig();
    const md = `${COMPLETE_MINIMAL_ES_MANUAL}
| <Nombre exacto; contrastar con \`.env.example\` y validación> | <Comando (p. ej., \`docker compose up -d\`).> |
Ignorar código en línea: \`<solo-en-codigo>\`.
`;
    const ast = parseManual(md);
    const result = await lintManual({ dir, config, ast, markdownText: md });

    const placeholders = result.warnings.filter((w) => w.code === 'template-placeholder');
    expect(placeholders).toHaveLength(2);
    expect(placeholders[0].message).toContain('contrastar con `.env.example` y validación');
    expect(placeholders[1].message).toContain('(p. ej., `docker compose up -d`)');
    expect(placeholders.map((w) => w.message).join('\n')).not.toContain('<solo-en-codigo>');
  });
});

describe('read-only procedures and unsupported heading levels', () => {
  it('does not require who/before/onError for "Tipo: consulta" procedures', async () => {
    const dir = makeTempDir();
    const config = makeConfig();
    const md = `${COMPLETE_MINIMAL_ES_MANUAL}
### 6.1 Operaciones

#### 6.1.1 Consultar registro

Tipo: consulta

**Pasos:**

1. Abra la lista.

**Resultado:** Se muestra la lista.
`;
    const result = await lintManual({ dir, config, ast: parseManual(md), markdownText: md });
    expect(result.warnings.filter((w) => w.code === 'procedure-missing-block')).toHaveLength(0);

    const md2 = md.replace('Tipo: consulta\n\n', '');
    const multiRole = makeConfig({
      app: {
        baseUrl: 'http://localhost:3000',
        viewport: { width: 1366, height: 800 },
        roles: [
          { id: 'admin', name: 'Administrador' },
          { id: 'editor', name: 'Editor' },
        ],
      },
    });
    const r2 = await lintManual({ dir, config: multiRole, ast: parseManual(md2), markdownText: md2 });
    expect(r2.warnings.filter((w) => w.code === 'procedure-missing-block')).toHaveLength(1);

    const md3 = md.replace('Tipo: consulta', 'Type: lookup').replace('**Resultado:** Se muestra la lista.\n', '');
    const r3 = await lintManual({ dir, config, ast: parseManual(md3), markdownText: md3 });
    const w3 = r3.warnings.filter((w) => w.code === 'procedure-missing-block');
    expect(w3).toHaveLength(1);
    expect(w3[0].message).toContain('Resultado');
    expect(w3[0].message).not.toContain('Quién');
  });

  it('warns on headings of level 5 or deeper', async () => {
    const dir = makeTempDir();
    const md = `${COMPLETE_MINIMAL_ES_MANUAL}\n##### Demasiado profundo\n`;
    const result = await lintManual({ dir, config: makeConfig(), ast: parseManual(md), markdownText: md });
    expect(result.warnings.some((w) => w.code === 'heading-level-unsupported')).toBe(true);
  });
});

describe('diagram-too-dense', () => {
  function lintWithDiagram(source: string): Promise<Awaited<ReturnType<typeof lintManual>>> {
    const dir = makeTempDir();
    fs.mkdirSync(path.join(dir, 'manual-usuario', 'diagramas'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'manual-usuario', 'diagramas', 'd.mmd'), source);
    const md = `# Manual\n\n## 1. Intro\n\n![Diagrama](diagramas/d.mmd)\n`;
    return lintManual({ dir, config: makeConfig(), ast: parseManual(md), markdownText: md });
  }

  it('warns for a flowchart with more than 8 nodes and not for one with 5', async () => {
    const dense = await lintWithDiagram(
      'flowchart LR\n  A[Uno] --> B[Dos]\n  B --> C(Tres)\n  C --> D{Cuatro}\n  D --> E["Cinco (x)"]\n  E --> F\n  F --> G\n  G --> H\n  H --> I\n',
    );
    expect(dense.warnings.some((w) => w.code === 'diagram-too-dense' && w.message.includes('9 nodos'))).toBe(true);
    const small = await lintWithDiagram('flowchart LR\n  A --> B & C\n  B --> D\n  C --> D\n  D --> E\n');
    expect(small.warnings.some((w) => w.code === 'diagram-too-dense')).toBe(false);
  });

  it('warns for an ER diagram with more than 6 entities', async () => {
    const entities = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
    const rels = entities.slice(1).map((e, i) => `  ${entities[i]} ||--o{ ${e} : tiene`).join('\n');
    const res = await lintWithDiagram(`erDiagram\n${rels}\n  A {\n    int id\n  }\n`);
    expect(res.warnings.some((w) => w.code === 'diagram-too-dense' && w.message.includes('7 entidades'))).toBe(true);
    const ok = await lintWithDiagram('erDiagram\n  A ||--o{ B : tiene\n  B ||--o{ C : tiene\n');
    expect(ok.warnings.some((w) => w.code === 'diagram-too-dense')).toBe(false);
  });
});

describe('groupNoisyWarnings for unresolved markers', () => {
  const marker = (file: string, line: number) => ({
    code: 'unresolved-marker',
    file,
    line,
    message: `Marcador sin resolver: "[por confirmar]". Resuélvalo antes de la entrega.`,
  });

  it('emits one warning per document with the count and the first 5 locations across its files', () => {
    const issues = [
      ...[1, 2, 3].map((l) => marker('documents/manual-despliegue/01-a.md', l)),
      ...[4, 5, 6, 7].map((l) => marker('documents/manual-despliegue/02-b.md', l)),
      marker('documents/acta-entrega/manual.md', 9),
    ];
    const grouped = groupNoisyWarnings(issues, 'es');
    expect(grouped).toHaveLength(2);
    const doc = grouped.find((g) => g.file?.includes('manual-despliegue'))!;
    expect(doc.message).toContain('7 marcadores que no dicen qué falta');
    expect(doc.message).toContain('primeros 5');
    expect(doc.message).toContain('01-a.md: línea 1');
    expect(doc.message).toContain('02-b.md: línea 5');
    expect(doc.message).not.toContain('línea 7');
    // A single marker stays individual.
    expect(grouped.some((g) => g.file === 'documents/acta-entrega/manual.md' && g.line === 9)).toBe(true);
  });

  it('never groups errors (check --final keeps one error per marker)', () => {
    const errs = [1, 2, 3].map((l) => ({ ...marker('documents/x/manual.md', l), level: 'error' as const }));
    expect(groupNoisyWarnings(errs, 'es')).toHaveLength(3);
  });
});

describe('broken-reference for sections of another document', () => {
  async function lintText(body: string) {
    const dir = makeTempDir();
    const md = `# Manual\n\n## 1. Intro\n\n${body}\n`;
    return lintManual({ dir, config: makeConfig(), ast: parseManual(md), markdownText: md });
  }
  const broken = (res: Awaited<ReturnType<typeof lintManual>>) => res.warnings.filter((w) => w.code === 'broken-reference');

  it('still flags a missing section of this document', async () => {
    expect(broken(await lintText('Ver la sección 6.1 para el detalle.'))).toHaveLength(1);
  });

  it('skips references qualified with another document', async () => {
    expect(broken(await lintText('Los resultados están en la sección 6.1 del informe de verificación.'))).toEqual([]);
    expect(broken(await lintText('Según la sección 6.1 del manual de despliegue, se reinicia el servicio.'))).toEqual([]);
    expect(broken(await lintText('Véase la sección 6.1 del documento GAF-IVF-001 para más datos.'))).toEqual([]);
    expect(broken(await lintText('En el informe de verificación, sección 6.1, se lista la evidencia.'))).toEqual([]);
    expect(broken(await lintText('See section 6.1 of the verification report.'))).toEqual([]);
  });

  it('does not let a qualifier in a previous sentence hide a broken reference', async () => {
    expect(broken(await lintText('El informe de verificación está aparte. Ver la sección 6.1 para el detalle.'))).toHaveLength(1);
  });
});

# handover-kit

Kit de entrega de software para generar manuales de usuario profesionales, versionados y repetibles en formato Word (`.docx`) a partir de Markdown y una configuración YAML.

## Requisitos

- Node.js >= 22
- pnpm

## Instalación

```bash
pnpm install
pnpm build
```

## Estructura del proyecto documentado

```text
docs/handover/
├── handover.config.yaml
└── manual-usuario/
    ├── manual.md
    ├── assets/
    └── dist/
        └── manual.docx
```

## Uso

Compilar el manual a Word (`.docx`):

```bash
handover build [--dir docs/handover] [--out <ruta>]
```

Por defecto lee `<dir>/handover.config.yaml` y `<dir>/manual-usuario/manual.md`, y genera `<dir>/manual-usuario/dist/manual.docx`.

## Formato Markdown soportado

- **Portada:** primeras líneas `# ` como título y subtítulo, seguidas de metadatos `**Clave:** valor`.
- **Índices:** `[[TOC]]`, `[[FIGURAS]]`, `[[TABLAS]]` (campos nativos de Word).
- **Encabezados:** `##` capítulo (con salto de página previo), `###` sección, `####` subsección.
- **Texto en línea:** `**negrita**`, `*cursiva*`, `` `código` ``, y comillas angulares `«...»`.
- **Listas:** viñetas (`- ` / `* `) y numeradas (`1. `), hasta 2 niveles de sangría.
- **Figuras:** `![Pie de figura](assets/imagen.png)` con numeración automática (`SEQ Figura`) y escalado proporcional.
- **Tablas:** línea previa opcional `Tabla: Título` (numeración `SEQ Tabla`) seguida de tabla con pipes (`|`), encabezado repetido en cada página y filas sin partir.
- **Avisos (callouts):** `> **Nota:** ...`, `> **Importante:** ...`, `> **Atención:** ...`, `> **Consejo:** ...` (en inglés: `Note`, `Important`, `Caution`, `Tip`).
- **Salto de página manual:** `<!-- salto -->`.

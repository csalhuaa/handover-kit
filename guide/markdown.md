---
description: Markdown syntax accepted by handover build (cover, indexes, anchors, figures, tables, callouts, variables, page breaks, read-only tasks)
---

# Markdown format

Use the template's 5-block procedure, in this order, in every task:

```markdown
#### 5.2.1 Programar una visita

**Quién:** Especialista, Jefe de Gestión.

**Antes de empezar:** la institución debe estar registrada (sección 5.3.7).

**Pasos:**

1. En el menú lateral elija «Calendario».
2. Haga clic en «Nueva visita».

![Formulario de nueva visita](assets/esp-visita-nueva.png)

**Resultado:** la visita aparece en el calendario en estado «Programada».

**Si algo falla:** si aparece «La institución ya tiene una visita ese día», elija otra fecha. Vea más casos en el capítulo 8.
```

Markdown format accepted by `handover build`:

- **Cover:** two `#` lines (title and subtitle), then `**Clave:** valor` lines.
- **Indexes:** `[[TOC]]`, `[[FIGURAS]]` and `[[TABLAS]]`.
- **Headings:** `##` for chapters, `###` and `####` below. Add `{#ancla}` at the end of a heading to make it a link target, then link to it with `[texto](#ancla)`. External links use `[texto](https://...)`.
- **Figures:** `![pie](assets/a.png)`. Side-by-side images under one caption: `![pie](assets/a.png|assets/b.png)`; images on the same line (`![a](assets/a.png) ![b](assets/b.png)`) render in a borderless row, each with its own caption and number. Portrait phone captures are capped at 11 cm tall. Crop by percentages: `a.png@x1,y1,x2,y2`.
- **Tables:** `Tabla: título` on the line before. Write a literal `|` inside a cell as `¦`.
- **Callouts:** `> **Nota|Importante|Atención|Consejo:** texto`.
- **Code blocks:** fenced with ```. Use them for commands and literal messages.
- A literal asterisk is `\*`, for example «Cantidad \*».
- A page break is `<!-- salto -->`.
- **Variables** from the manifest: `{{product.name}}`, `{{product.version}}`, `{{doc.code}}`, `{{approver.name}}`, `{{docs.manual-despliegue.code}}`… Use them instead of writing names, versions or codes by hand.
- **The cover** is generated from the manifest if you do not write `**Clave:** valor` lines.

A read-only task (look something up, no change to data) is marked with the line `Tipo: consulta` right after its heading and only has «Pasos» and «Resultado». Never invent a «Si algo falla» you did not see fail. `#####` headings are not supported. To point to a procedure of another document use `{{ref:<tipo>#<ancla>}}` (renders "apartado n.n del <título>").

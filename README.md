# handover-kit

Kit para preparar, con un agente de IA, el **paquete formal de entrega de un software** al cliente: manual de usuario, manual de despliegue, informe de verificación, acta de entrega y documentos complementarios. Los documentos salen en Word y PDF, son coherentes entre sí y se verifican contra el repositorio antes de firmar.

Nace de dos entregas reales: un manual de 119 páginas con 130 figuras y un paquete de 10 documentos. En las dos aparecieron los mismos problemas:

- datos que se contradecían entre documentos (commit, conteo de pruebas, estado de los defectos);
- pendientes sin cerrar al firmar;
- capturas que nadie podía volver a tomar.

El kit los resuelve así:

- **Una sola fuente de datos.** `handover.yaml` guarda el producto, el commit entregado, las partes, los contactos y la lista de documentos. Los documentos citan esos datos con `{{variables}}` y `[[bloques]]`.
- **Hallazgos y pruebas reales.** `findings.yaml` registra los defectos encontrados durante la entrega. `handover results import` importa los resultados reales de las pruebas junto con su commit.
- **Verificación antes de firmar.** `handover check` impide entregar resultados de otro commit, correcciones que no están en la versión entregada, documentos desactualizados o pendientes sin resolver.
- **Capturas repetibles.** Cada captura tiene una receta de Playwright, así que `handover recapture` las actualiza en la siguiente versión.
- **Skills para el agente.** `skills/entrega` define el proceso completo y `skills/manual-usuario` el método del manual.

## Requisitos

- Node.js ≥ 22 y pnpm.
- Para el PDF: Microsoft Word (Windows), que actualiza índices y marcadores, o LibreOffice.
- Para las capturas: Playwright (Chromium) y, opcionalmente, `playwright-cli`.

```bash
pnpm install
pnpm build
# el CLI queda en dist/cli.js (binario: handover)
```

## Uso rápido

```bash
handover init                                       # crea docs/handover/ con handover.yaml y el manual de usuario
handover new acta-entrega                           # agrega otro documento del catálogo
handover results import backend junit.xml           # importa resultados de pruebas del commit actual
handover build --all                                # Word + PDF de todos los documentos
handover check --final                              # consistencia del paquete antes de firmar
handover status
```

## Estructura

```text
docs/handover/
├── handover.yaml          # marca, app, datos de la entrega, lista de documentos
├── findings.yaml          # hallazgos (defectos encontrados durante la entrega)
├── results/               # resultados de pruebas importados, con su commit
└── documents/
    └── manual-usuario/    # uno o varios .md (00-portada.md, 01-…), assets/, captures/, dist/
```

Las salidas se llaman como en una entrega real: `dist/GRUTA-MU-001 Manual de usuario v1.1.pdf`.

## Catálogo de documentos

| Núcleo | Recomendados |
|---|---|
| Manual de usuario · Manual de despliegue y operación · Informe de verificación funcional · Acta de entrega y conformidad | Pruebas de aceptación · Notas de versión · Manual técnico · Diccionario de datos · Dependencias y licencias · Guías rápidas |

Las estructuras toman como base ISO/IEC/IEEE 26514 y los productos de trabajo de ISO/IEC 29110. El kit no certifica cumplimiento.

## Formato Markdown

- **Portada:** dos líneas `#` (título y subtítulo) y líneas `**Clave:** valor`. Si se omiten, se genera desde el manifiesto.
- **Índices:** `[[TOC]]`, `[[FIGURAS]]`, `[[TABLAS]]`.
- **Títulos:** `##`, `###` y `####`. `{#ancla}` al final de un título lo vuelve destino de `[texto](#ancla)`. Los enlaces externos usan `[texto](https://…)`.
- **Figuras:** `![pie](assets/a.png)`, varias lado a lado con `a.png|b.png`, recorte con `a.png@x1,y1,x2,y2`.
- **Tablas:** `Tabla: título` antes de una tabla con `|`. Un `|` dentro de una celda se escribe `¦`.
- **Avisos:** `> **Nota|Importante|Atención|Consejo:** …`.
- **Bloques de código:** entre tres comillas invertidas (```). Un asterisco literal se escribe `\*`.
- **Variables:** `{{product.name}}`, `{{source.commit}}`, `{{doc.code}}`, `{{docs.<tipo>.version}}`, `{{results.<nombre>.passed}}`, `{{findings.open}}`.
- **Bloques:** `[[ENTREGABLES]]`, `[[HALLAZGOS estado=abierto|corregido|todos]]`, `[[PRUEBAS]]`, `[[CONTACTOS]]`, `[[PARTES]]`.

Especificaciones: `specs/v2/`.

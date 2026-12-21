---
name: manual-tecnico
description: Prepara el manual técnico de un software para el equipo que lo mantendrá (tecnologías y versiones, arquitectura, autenticación y roles, flujos principales, catálogo de endpoints extraído del OpenAPI, pruebas, convenciones, variables de desarrollo y deuda técnica), verificado contra el código del commit entregado. Úsalo cuando pidan un manual técnico, documentación para desarrolladores, documentación de arquitectura o el catálogo de la API.
---

# Technical manual

The reader is the next developer: someone who has to change the system without breaking it and without its authors around. Write what the code does not tell at a glance (why it is built this way, how the parts talk, where the rules live) and point to real files and symbols. Never describe the code from memory or from earlier design documents: read it.

It is part of the delivery package (skill `entrega`). The installation belongs in the deployment manual and the meaning of the data in the data dictionary: reference them with `[[DOCUMENTOS]]`, do not repeat them.

## 1. Extract the API

1. In `handover.yaml`, set the `api` section:
   - `openapi`: the OpenAPI document. Either a file in the repository (`openapi.json`, `docs/openapi.yaml`) or the URL of the running application (`http://127.0.0.1:3000/docs-json`). A file is better: it belongs to the commit. When the framework generates it at startup (NestJS, FastAPI, Spring), start the delivered commit locally, with throwaway values for its secrets, and use the URL. `--from <file|url>` overrides it for one run.
   - `basePath`: the common prefix to leave out of the tables (for example `/api`); say it in the chapter's text.
   - `rolesExtension`: the OpenAPI extension that lists roles per operation (default `x-roles`).
2. `handover extract api`. Without OpenAPI there is no catalog: the kit does not guess routes from the code.

## 2. Explain

In `notes/api.yaml`:

- `tags.<tag>.title`: the name of each area as the reader knows it. The order of `tags` is the order of the tables.
- `operations."METHOD /path"`: `summary` when the OpenAPI has none or it is not clear, and `roles` when the OpenAPI does not declare them. Take the roles from the code's guards and decorators, never from the UI. When the OpenAPI has no `x-roles` (for example NestJS), get the roles per endpoint from the code: grep `@Roles`/`@UseGuards` on each controller method (and the controller class) and write them under `operations."METHOD /path".roles`. If the project can publish roles in its OpenAPI (an `x-roles` extension), that is better than notes: suggest it to the user.
- `authenticated`: the text for operations that require a session but have no roles.

## 3. Write and check

1. `handover new manual-tecnico`. The catalog comes from `[[ENDPOINTS resumen]]` and `[[ENDPOINTS]]`; `[[ENDPOINTS etiqueta=<área>]]` shows a single area. Versions come from `[[DEPENDENCIAS directas]]`, tests from `[[PRUEBAS]]`, and open debt from `[[HALLAZGOS estado=abierto]]`.
2. Start from `handover context` (the shared index of services, scripts, migrations, endpoint and table counts; an index, not a substitute for reading the code). Scripts, development variables and the compose services come from `[[SCRIPTS]]`, `[[VARIABLES codigo=si]]` and `[[SERVICIOS]]` instead of being copied by hand; `[por confirmar]` cells and `(heurístico)` variables are ambiguous or heuristic facts you must verify in the code before relying on them. Verify a sample of the extracted facts against the source and report mismatches as kit defects.
3. For each chapter, read the code first: the entry point and global configuration, one module end to end, the auth guards, the migration runner, the CI workflow. Cite paths (`apps/api/src/main.ts`) and symbols.
4. Technical debt: only what is still true in the delivered commit. Check every item against the code and `findings.yaml`; something fixed is not debt. Keep it separate from the product defects of `findings.yaml`. Use a short table: item, evidence verified in the code (`file:line`), impact, and suggested handling.
5. `handover check`:
   - the extraction comes from the delivered commit without uncommitted changes;
   - operations without a description are listed;
   - a note about an operation that no longer exists is an error.
6. Look at the PDF: long paths must stay readable.

## Diagrams

A diagram source lives next to the document (`documents/<type>/diagramas/<name>.mmd` or `.drawio`) and is referenced like an image: `![Deployment architecture](diagramas/arquitectura.drawio)`. `handover build` renders it to `<name>.<ext>.png` plus a `.png.json` sidecar with the hash of the source; a PNG whose hash matches is reused, so people without the tools can still build. Always run `handover diagrams` after writing or changing one, look at the PNG, and **commit the PNG and the `.png.json`** together with the source.

- **Mermaid (`.mmd`)** for flows, sequences, states and entity-relationship diagrams. Text only, renders anywhere the kit runs (Playwright Chromium). Keep to about 15 nodes; split bigger ones. Start with `flowchart LR` or `flowchart TD`, `sequenceDiagram`, `stateDiagram-v2` or `erDiagram`. Quote labels that contain parentheses or punctuation (`A["Cola (Redis)"]`). Do not set colors or fonts: the theme comes from the brand.
- **draw.io (`.drawio`)** for architecture and deployment diagrams that need cloud icons or free layout. Rendering needs draw.io desktop on the machine (`handover doctor` tells); without it the build uses the committed PNG and `check` flags it when stale.

A `.drawio` file is mxGraph XML. Minimal valid skeleton (ids `0` and `1` are mandatory; every shape has `vertex="1"`, every arrow `edge="1"` with `source` and `target`):

```xml
<mxfile host="app.diagrams.net">
  <diagram id="arq" name="Arquitectura">
    <mxGraphModel dx="1000" dy="600" grid="1" gridSize="10" page="1" pageWidth="850" pageHeight="1100">
      <root>
        <mxCell id="0"/>
        <mxCell id="1" parent="0"/>
        <mxCell id="web" value="Web app" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#EAF0F7;strokeColor=#1F3A5F;" vertex="1" parent="1">
          <mxGeometry x="40" y="40" width="140" height="70" as="geometry"/>
        </mxCell>
        <mxCell id="db" value="PostgreSQL" style="shape=cylinder3;whiteSpace=wrap;html=1;fillColor=#fff2cc;strokeColor=#d6b656;" vertex="1" parent="1">
          <mxGeometry x="280" y="30" width="90" height="90" as="geometry"/>
        </mxCell>
        <mxCell id="e1" value="SQL" style="edgeStyle=orthogonalEdgeStyle;html=1;endArrow=block;" edge="1" parent="1" source="web" target="db">
          <mxGeometry relative="1" as="geometry"/>
        </mxCell>
      </root>
    </mxGraphModel>
  </diagram>
</mxfile>
```

Use draw.io's own shape libraries for icons: `shape=mxgraph.aws4.*` (AWS), `shape=mxgraph.azure.*` / `mxgraph.azure2.*` (Azure), `mxgraph.gcp2.*` (Google Cloud), plus the basic shapes (`rounded=1`, `shape=cylinder3` for databases, `shape=umlActor`). Use one palette (the brand color for the system's own components, one neutral and one accent for external ones), `fontSize=14` or more, left-to-right flow, labels on every arrow, no overlapping lines. If unsure of an icon's exact shape name, use a labeled rounded box instead of inventing a name.

## Never

- Write the endpoint catalog by hand, or copy it from an earlier document.
- Put secrets, real tokens or production URLs with credentials in the document.
- Describe planned features as if they existed.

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
4. Technical debt: only what is still true in the delivered commit. Check every item against the code and `findings.yaml`; something fixed is not debt. Keep it separate from the product defects of `findings.yaml` (`handover guide findings`). Use a short table: item, evidence verified in the code (`file:line`), impact, and suggested handling.
5. `handover check`:
   - the extraction comes from the delivered commit without uncommitted changes;
   - operations without a description are listed;
   - a note about an operation that no longer exists is an error.
6. Look at the PDF: long paths must stay readable.

## Diagrams

Mermaid and draw.io sources, `handover diagrams`, committing the rendered PNG and its `.png.json`: `handover guide diagrams`.

## Never

- Write the endpoint catalog by hand, or copy it from an earlier document.
- Put secrets, real tokens or production URLs with credentials in the document.
- Describe planned features as if they existed.

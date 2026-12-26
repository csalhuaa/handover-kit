---
name: manual-usuario
description: Crea o actualiza el manual de usuario profesional de una aplicación web (Word y PDF, con capturas reales), siguiendo una estructura basada en ISO/IEC/IEEE 26514. Úsalo cuando pidan un manual de usuario, una guía para usuarios finales, documentación de uso por rol, o actualizar las capturas o el contenido de un manual existente.
---

# Manual de usuario

A manual for end users of a web application: real screenshots and one procedure per task, by role (`.docx`, PDF). Each screenshot keeps a recipe (`handover recapture`).

The person asking approves. You explore, capture, write, build and check in the `locale` language.

## Requirements

- The `handover` CLI and `playwright-cli` installed.
- The application running, with test data and one test account per role.
- Credentials only in environment variables, never in files. Never type them with tools that echo the value (`playwright-cli fill` prints it): log in through recipes that read the environment variables.

## 1. Set up and interview

1. If `docs/handover/handover.yaml` does not exist, follow the `entrega` skill first (for this document alone: `handover init --docs manual-usuario`). If there is no user manual, run `handover new manual-usuario`; it never overwrites files.
2. Ask once, only what the code cannot tell: client and author; Who are the readers, and what is their technical level; URL and roles with test accounts; test data; what the manual does not cover; What document code and version should it carry, and who approves it. **Clients:** web, mobile app or both; if a delivered app is not covered, 1.2 says so.
3. Fill in the cover of `manual.md` (replace every `<...>`) and `handover.yaml` (`delivery:`, `brand`, `app.baseUrl`, `app.roles`).
4. Tell the user which environment variables to set per role; never ask them to paste passwords into the chat.

## 2. Inventory and plan (approval required)

Read routes, menus, guards, forms; list features per role, exact labels, messages, rules, permissions. Map each task to the template chapters (3 common, 4 core, 5 per role): `handover guide manual-plan`. Plan the flows: «who does what» per process crossing roles (2.2), a screen walkthrough per role's main goal (opens its part of 5).

Show the plan, flows included, as a table. Wait for approval before writing. If you cannot wait, put the plan in your summary and each open decision as a question (`[por confirmar: ¿…?]`) instead of stopping.

## 3. Explore and capture, for each task in the plan

1. Open the app and log in as the role: `playwright-cli -s=manual open <baseUrl>`, then `playwright-cli -s=manual resize 1366 800`. Use the same named session (`-s=manual`) in every command. Delete the `.playwright-cli/` folder or add it to `.gitignore`.
2. **Do the task for real** to confirm every step and message. Document only what you verified. Never invent features.
3. Capture each screen the reader needs: `playwright-cli screenshot --filename docs/handover/documents/manual-usuario/assets/<area>-<pantalla>.png` (names like `comun-login.png`); crop to an element (`screenshot <target>`) for dropdowns or dialogs.
4. **Write the recipe right away** in `captures/<area>.capture.mjs`, then check it with `handover recapture --only <nombre>`. A screenshot whose recipe does not reproduce it is not finished. Syntax (web, Android, SPAs, one-shot state, login, `captures/static.txt`): `handover guide recapture`.
5. **Defects of the product:** if something does not work as the code or interface promises, do not document it as correct. Record it in `docs/handover/findings.yaml` (format: `handover guide findings`) and tell the user. Never copy findings into the text by hand: use `[[HALLAZGOS]]`.
6. **Flows:** `handover guide user-flows` (`diagramas/*.flujo.yaml`, `mark` in recipes, same steps in text, 5-second test).
7. **Data in screenshots:** fictitious only; cover sensitive data (IDs, emails, tokens) with `mask`. Say in 1.5 that screenshot numbers are sample data.

## 4. Writing

Use the template's 5-block procedure in every task: **Quién / Antes de empezar / Pasos / Resultado / Si algo falla** (example and build syntax: `handover guide markdown`).

A read-only task is marked `Tipo: consulta` (only «Pasos» and «Resultado»). Never invent a «Si algo falla» you did not see fail. `#####` headings are not supported.

- Address the reader formally (usted) unless the client asks for "tú"; use the imperative ("Haga clic").
- One action per step. Put buttons, menus, fields and tabs in «comillas angulares», exactly as on screen. Write menu paths with `→` («Reportes» → «Fichas Completadas»). Name icon-only buttons by the tooltip text.
- Copy error messages exactly as in the code or on screen.
- Plain language: no jargon, no names of tables, endpoints or code; nothing on how the manual was made (commits, builds, tools) nor bugs (`findings.yaml`).
- Each figure goes right after its step; its caption says what it shows, not "Captura 3". Every table has `Tabla: <título>` on the line before it.
- Use callouts sparingly.
- After reordering, check cross-references with `handover lint --refs`.
- Include the template's optional sections when they apply; chapters 8 and 10 (`handover guide manual-plan`).

## 5. Check and deliver

1. `handover lint manual-usuario`: fix every error, review warnings.
2. `handover build manual-usuario` produces `.docx` and PDF (Word if installed, otherwise LibreOffice).
3. **Look at the result** (`handover guide layout`): cover, table of contents, a procedure, a long table, chapter 8. Look for cut-off or blurry images, broken tables, empty pages, orphan headings.
4. Hand over the PDF and a summary, then iterate. Every change goes into `manual.md` or a recipe, never by hand in the `.docx`. When the version is closed, update the version history and the cover metadata.

## Updating an existing manual

`handover guide manual-update`.

## Never

- Put credentials or real personal data in `manual.md`, recipes, screenshots or logs.
- Document something you did not verify in the running app.
- Edit the generated `.docx` or PDF by hand.

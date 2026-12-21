---
name: manual-usuario
description: Crea o actualiza el manual de usuario profesional de una aplicación web (Word y PDF, con capturas reales), siguiendo una estructura basada en ISO/IEC/IEEE 26514. Úsalo cuando pidan un manual de usuario, una guía para usuarios finales, documentación de uso por rol, o actualizar las capturas o el contenido de un manual existente.
---

# Manual de usuario

Produces a user manual for the end users of a web application, with real screenshots and one procedure per task, by role. The output is a Word document (`.docx`) and a PDF ready to hand to the client. Each screenshot keeps a recipe, so the next version can be refreshed with `handover recapture`.

The person asking reviews and approves. You do the work: explore, capture, write, build and check. Write the manual in the language set in `locale`. The examples here are in Spanish.

## Requirements

- The `handover` CLI (handover-kit) and `playwright-cli` installed.
- The application running, with test data and one test account per role.
- Credentials only in environment variables, never in files. Never type them with tools that echo the value (`playwright-cli fill` prints it): log in through recipes that read the environment variables.

## 1. Set up and interview (short, before touching anything)

1. If `docs/handover/handover.yaml` does not exist, run `handover init` in the project root (or follow the `entrega` skill first). If the package exists but has no user manual, run `handover new manual-usuario`. It creates `docs/handover/documents/manual-usuario/` from the template. It never overwrites files.
2. Ask only what the code cannot tell you, in a single round:
   - Who is the client or organization, and who prepares the manual?
   - Who are the readers, and what is their technical level?
   - What is the application URL, and which roles have test accounts?
   - Are there test data that look real, or must you create them?
   - What does the manual not cover? For example, installation or external systems.
   - **Scope of clients:** web, mobile app, or both. If the delivery includes a mobile app, the manual covers it or says explicitly in 1.2 that it is out of scope. Note the roles that exist in only one client.
   - What document code and version should it carry, and who approves it?
3. Fill in the cover of `manual.md` (document code, version, date, audience, prepared by, approved by, status: replace every `<...>`) and `docs/handover/handover.yaml` (shared delivery data lives in its `delivery:` section; fill it once for the whole package): organization, author, `brand` (logo and primary color, if the client has them), `app.baseUrl`, `app.roles`.
4. Tell the user which environment variables to set for each role. Do not ask them to paste passwords into the chat.

## 2. Inventory from the code

Read routes, menus, role and permission guards, forms and validations. Write down:

- The features of each role, and which tasks all roles share.
- The exact labels of buttons, menus and fields, as the user sees them.
- The exact validation and error messages. These feed «Si algo falla» and chapter 8.
- The system rules, such as states, limits and conditions. These feed chapter 6.
- The role × action permission matrix, if there is more than one role.

## 3. Plan (approval required)

Map every task to the template chapters (see `docs/handover/documents/manual-usuario/manual.md`):

- **Chapter 3:** tasks common to everyone, written once.
- **Chapter 4:** the core business workflow, if there is one.
- **Chapter 5:** tasks specific to each role. Do not repeat what chapters 3 and 4 already cover; reference them.

Show the plan to the user as a table: chapter, task, roles, main screen. Wait for approval before writing. When you run autonomously and cannot wait, write the plan in your summary and mark each open decision `[por confirmar]` instead of stopping.

Also plan the recommended chapters the template offers as optional sections: how to read the documents the system generates (PDFs), actions that cannot be undone, what the system does not do, and a «Quiero… / Vaya a…» quick table.

## 4. Explore and capture, task by task

For each task in the plan:

1. Open the app and log in as the role: `playwright-cli -s=manual open <baseUrl>`, then fill and click with the roles and labels you see in `playwright-cli snapshot`. Set the window size from the config with `playwright-cli -s=manual resize 1366 800`. Use the same named session (`-s=manual`) in every command, so the browser stays open between shell calls. If your shell still loses it, chain the commands in one invocation. Delete the `.playwright-cli/` folder it leaves behind, or add it to `.gitignore`.
2. **Do the task for real** in the app, so you can confirm every step and every message before writing them. Document only what you verified. Never invent features.
3. Capture each screen the reader needs to recognize.
   - Save it with `playwright-cli screenshot --filename docs/handover/documents/manual-usuario/assets/<area>-<pantalla>.png`.
   - Use names that describe what they show, such as `comun-login.png` or `jgp-calendario-mes.png`.
   - Crop to an element (`screenshot <target>`) for dropdowns, dialogs or banners.
4. **Write the recipe right away** in `captures/<area>.capture.mjs`, then check it with `handover recapture --only <nombre>`. A screenshot whose recipe does not reproduce it is not finished. Shape (see `captures/ejemplo.capture.mjs.example`):

   ```js
   export default {
     role: 'supervisor',                 // id from app.roles; omit it if the app has no login
     shots: [
       { name: 'sup-bandeja', path: '/bandeja' },
       { name: 'sup-filtro-estado', path: '/bandeja',
         async before(page) { await page.getByRole('button', { name: 'Estado' }).click(); },
         clip: { locator: '[role=listbox]', padding: 16 },   // crop to one element
         mask: ['[data-testid=dni]'],                         // cover sensitive data
         waitMs: 500 },                                       // extra wait for animations
     ],
   };
   ```

   - `clip` only accepts `{ locator, padding? }`. It never takes coordinates or a plain string.
   - `timeout` (ms) on a shot or recipe raises the wait for slow screens; `maskColor` sets the color of the `mask` boxes.
   - **SPAs without routes:** use `path: '/'` and navigate inside `before` with shared helpers in `captures/_app.mjs` (`irA`, `abrir`…). Files in `captures/` not ending in `.capture.mjs` are helpers, not recipes, and recipes can import them. Iterate on one recipe with `handover recapture --only <nombre>`.
   - **One-shot state** (a dialog that exists only before an irreversible action): restore a seed dataset before each recapture, or document that capture as manual by listing the image in `captures/static.txt`.
   - Each capture runs in a fresh browser context; `sessionStorage` is restored, and a role fails if the login produced no session.
   - Recreate the state of the screen in `before(page)` (open a modal, pick a tab, fill a field) with stable Playwright locators (`getByRole`, `getByLabel`, `getByText`).
   - Login: `captures/_login.capture.mjs` exports `async function login(page, { user, password })`, and the CLI passes it the credentials from the role's environment variables. If the app has no login, leave out `role` and this file.
   - **Android apps:** use recipes with `export default { platform: 'android', role?, timeout?, maskColor?, fresh?, shots: [...] }` and configure `app.android` in `handover.yaml` (`package` required; optional `activity` or `launchUrl`, `serial`, `adb`, `reverse`, `timezone`, `demoMode`, default true). `baseUrl` is only required if there are web recipes too. Each shot is `{ name, steps(device), waitMs?, crop?, mask?, timeout? }`; `crop` is `{ text, padding?, container? }` (the matched node only; `container: true` crops the nearest clickable card containing it) or `{ x, y, width, height }`; `mask` takes dump text, `[x1,y1][x2,y2]` bounds or `{ x, y, width, height }`. The `device` API is `launch({ fresh? })`, `resetApp()` (force-stop + launch, never clears data), `dump()` (retries a `null root node`/empty dump, then fails clearly), `waitFor(target, { index?, timeout? })`, `tap(target, { index?, timeout? })` (target: text or content-desc, regex, `"Text#2"` = second match 1-based, or `id:com.app:id/fab`; `index` is 0-based; with several matches the clickable one wins and a non-clickable label taps its clickable ancestor), `tapXY(x, y)`, `type(text, { sensitive?, clear? })` (ASCII only: non-ASCII characters raise an error listing them), `clearText()`, `hideKeyboard()`, `back()`, `scroll('down'|'up')`, `key(code)` and `draw(points)`. Login uses `captures/_login.android.mjs` exporting `login(device, { user, password })`. The CLI drives the screen via `adb` only (no Playwright, no Appium), needs `adb` and a connected emulator or device (`handover doctor` shows both; the path can be set with `app.android.adb` or `HANDOVER_ADB`), wakes and unlocks the screen first, restarts the app for every role and every recipe file (set `fresh: false` in the recipe to opt out), default timeout 20000 ms (also applied to the login), and undoes demo mode and `adb reverse` at the end. Run `handover recapture --dump` to print the nodes of the current screen (text, content-desc, resource-id, clickable, bounds) when writing recipes. Prepare reproducible test data through the app's backend/seed before running `handover recapture`; do not rely on clearing app data from the recipe.
   - Images that do not come from the app, such as diagrams, logos or a generated PDF, go in `captures/static.txt`.
5. **Defects of the product:** if something does not work as the code or the interface promises, do not document it as correct. Record it in `docs/handover/findings.yaml` (`id: H-001`, `title`, `severity`, `where`, `found`, `status: open`) and tell the user. When it is fixed, set `status: fixed` and `fix: { ref, commit }`. Never copy findings into the text by hand: other documents cite them with `[[HALLAZGOS]]`. In real deliveries, documenting has found defects that had to be fixed before handing over.
6. **Data in screenshots:** fictitious only. Cover anything sensitive (ID numbers, emails, tokens) with `mask`. Say in 1.5 that the numbers in the screenshots are sample data.

## 5. Writing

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

Writing rules:

- Address the reader formally (usted), unless the client asks for "tú". Use the imperative: "Haga clic", "Elija", "Escriba".
- In a chapter organized by role (for example "Guía del supervisor"), the «Quién» block can be left out.
- One action per numbered step. If a step has sub-options, use a second-level list.
- Put buttons, menus, fields and tabs in «comillas angulares», exactly as they appear on screen. Write menu paths with `→`: «Reportes» → «Fichas Completadas».
- Name icon-only buttons by the tooltip text.
- Copy error messages exactly as they appear in the code or on screen.
- Write in plain language: no technical jargon, and no names of tables, endpoints or code.
- Each figure goes right after the step it illustrates. Its caption says what it shows, not "Captura 3".
- Every table has `Tabla: <título>` on the line before it.
- Callouts: `> **Nota:**` (useful), `> **Importante:**` (to avoid errors or data loss), `> **Atención:**` (risk), `> **Consejo:**` (a shortcut). Use them sparingly.
- Cross-references by number ("sección 4.2", "tabla 13") are fine. After any reordering, check them with `handover lint --refs`.
- Include, when they apply, the optional sections of the template: «Cómo leer los documentos que genera el sistema», «Acciones que no se pueden deshacer», «Lo que el sistema no hace» and the «Quiero… / Vaya a…» table. Delete the ones that do not.
- Chapter 8 collects problems and messages in tables. Chapter 10 defines every term the reader might not know.

## 6. Check and deliver

1. Run `handover lint manual-usuario` and fix every error. Review each warning: broken references, non-consecutive numbering, missing blocks, orphan images, pending markers.
2. Run `handover build manual-usuario` to produce the `.docx` and the PDF. The PDF uses Word if it is installed, otherwise LibreOffice.
3. **Look at the result.** Render several pages of the PDF to images and review the cover, the table of contents, a full procedure, a long table and the troubleshooting chapter. Look for cut-off or blurry images, tables broken across pages, empty pages, and headings left alone at the bottom of a page.
4. Hand over the PDF and a summary to the user, then iterate on their review. Every change goes into `manual.md` or into a recipe, never by hand in the `.docx`.
5. When the version is closed, update the version history and the metadata on the cover.

## Updating an existing manual

1. Run `handover recapture` and review the screenshots that changed or failed. A failed recipe usually means the screen changed: fix the recipe, then the text.
2. Read the code changes since the last version (`git log` from the version date). Update the affected tasks and add the new ones following the plan in step 3.
3. Run `handover lint manual-usuario --refs`, `handover build manual-usuario`, a visual check, and add a version history entry.

If the old manual is in another format, such as Word or Google Docs, migrate it to `manual.md` first, keeping the structure and content. Then apply the steps above.

## Never

- Put credentials or real personal data in `manual.md`, recipes, screenshots or logs.
- Document something you did not verify in the running app.
- Edit the generated `.docx` or PDF by hand.

---
name: guia-visual
description: Crea la guía visual de un sistema (Word, PDF apaisado e imágenes sueltas), un documento casi sin texto que muestra quién hace qué y por qué pantallas pasa cada rol. Úsalo cuando pidan una guía visual, un flujo gráfico, un diagrama de uso por rol, un mapa de pantallas o explicar el sistema en dibujos.
---

# Visual guide

A short landscape document (4 to 8 pages) where the drawing is the content: how work moves between roles and which screens each one goes through. It also writes each drawing as a loose PNG (`dist/imagenes/`) for slides or chat. Optional document `guia-visual` of the package (skill `entrega`).

## Is it worth it?

- Yes: two or more roles hand work over, or users are not technical.
- No: a single role with one short task, or a system without screens. Say so and propose a recorrido in the user manual instead.
- Not `guias-rapidas` (written steps of frequent tasks); this one has almost no text.

## Order and sources

1. `handover new guia-visual` (or `handover init --docs guia-visual` for a guide alone; only once the person approved it).
2. **If the user manual exists**, write it first and reuse its files by path (`../manual-usuario/diagramas/x.flujo.yaml` or `../manual-usuario/assets/x.png`). Never copy a flow or a screenshot; a missing flow is added to the manual. If the manual was excluded, you can still recapture with `handover recapture manual-usuario`.
3. **If there is no manual**, `handover new guia-visual` creates its own `captures/` folder: run the app with test data, write the recipes (`captures/`, with `mark` for where to press; `handover guide recapture`), capture, and write the flows in `diagramas/`.
4. Read `handover guide user-flows` for the formats, exact character limits and wording. Validate each flow immediately with `handover diagrams --check <archivo.flujo.yaml>` before rendering. Do every step for real; use fictitious data only. Credentials only in environment variables.

## Content

1. «Cómo funciona el sistema»: one page, the «quién hace qué» drawing and one or two sentences.
2. One chapter per role, 1 to 2 pages: who they are in one sentence, then its recorridos (main goals only).
3. «Dónde encontrar el detalle»: keep the template's condition on the user manual and support contacts.
4. One annex «Los mismos pasos en texto» with a `[[FLUJO ...]]` per drawing (accessibility).

No procedures, no long explanations, no table of contents. A `seccion` in a flow cites the manual's section only when the manual is in the delivery.

## Check

1. `handover lint guia-visual` with no errors.
2. **5-second test, mandatory (run before polishing crops and layout):** a fresh reader or subagent gets only each PNG and must say who starts, what they press and what happens at the end. Record the result in `documents/guia-visual/prueba-lectura.yaml` (otherwise `handover check` warns `reading-test-missing`). Use a **fresh agent for each round of corrections**. Fix and repeat until every drawing passes.
3. **Completeness audit:** a fresh read-only agent checks every app route and role against the guide and records `documents/guia-visual/completitud.yaml` (`handover guide completeness`).
4. `handover stamp guia-visual` once both records are written (again after repeating a test or audit).
5. `handover build guia-visual`: look at every PDF page at normal size (nothing cut, readable, outline on the right place) and at the images in `dist/imagenes/`.

## Never

- Add features or steps nobody ran in the app.
- Copy flows or screenshots from another document.
- Say the drawings comply with BPMN or any standard.

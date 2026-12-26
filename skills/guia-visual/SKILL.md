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

1. `handover new guia-visual` (only once the person approved it).
2. **If the user manual exists**, write it first and reuse its files by path (`../manual-usuario/diagramas/x.flujo.yaml`). Never copy a flow or a screenshot; a missing flow is added to the manual.
3. **If there is no manual**, the guide owns its sources: run the app with test data, write the recipes (`captures/`, with `mark` for where to press; `handover guide recapture`), capture, and write the flows in `diagramas/`.
4. Read `handover guide user-flows` for the formats and wording. Do every step for real; use fictitious data only. Credentials only in environment variables.

## Content

1. «Cómo funciona el sistema»: one page, the «quién hace qué» drawing and one or two sentences.
2. One chapter per role, 1 to 2 pages: who they are in one sentence, then its recorridos (main goals only).
3. «Dónde encontrar el detalle»: keep the template's condition on the user manual and support contacts.
4. One annex «Los mismos pasos en texto» with a `[[FLUJO ...]]` per drawing (accessibility).

No procedures, no long explanations, no table of contents. A `seccion` in a flow cites the manual's section only when the manual is in the delivery.

## Check

1. `handover lint guia-visual` with no errors.
2. `handover build guia-visual`: look at every PDF page at normal size (nothing cut, readable, outline on the right place) and at the images in `dist/imagenes/`.
3. **5-second test, mandatory:** a fresh reader or subagent gets only each image and must say who starts, what they press and what happens at the end. Fix and repeat until it does.

## Never

- Add features or steps nobody ran in the app.
- Copy flows or screenshots from another document.
- Say the drawings comply with BPMN or any standard.

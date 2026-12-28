---
description: Visual flows (.flujo.yaml) - when to draw «who does what» or a screen walkthrough, wording, example YAML, the 5-second test
---

# Visual flows for users

A flow is a `documents/<type>/diagramas/<name>.flujo.yaml` referenced like any figure (`![caption](diagramas/name.flujo.yaml)`). `handover diagrams` draws it; commit the `.png` and `.png.json` with it. Lanes are inspired by BPMN (ISO/IEC 19510) and wireflows, in plain words: never say the drawing complies with either.

## Which and how many

- `tipo: roles` («quién hace qué»): one per business process that crosses roles. 2 to 5 roles, 3 to 8 steps.
- `tipo: recorrido` («por qué pantallas paso»): one for each of the 1 to 3 main goals of a role. 3 to 6 screens. Never one per action.
- One role only: a `recorrido` or a short list, no lanes.
- List the planned flows in the approval table (title, kind, role, steps).

Do not draw: login, CRUD screen by screen, error handling, settings, technical processes (use Mermaid, `handover guide diagrams`) or anything you did not run.

## Wording

- Every `accion` starts with a verb («Registra», «Pulse»). One action per step.
- Screen names and buttons exactly as on screen, in «comillas angulares» for buttons.
- No jargon, codes, table names or abbreviations a newcomer would not know.
- Short: `accion` up to about 8 words. Answers say who does what next («No, el vendedor lo corrige»), not just «No».
- The same screen has the same name in every flow, without sample data («Pedido», not «Pedido 1042»).
- If a drawing shows a branch («No»), the recorrido of that role says when to use its button.
- Crop the screenshots of one recorrido to a similar zoom, so no table is tiny beside a large form.
- Walk every step in the running app before writing it.

## Limits (validate early)

Every `.flujo.yaml` has exact limits enforced by `handover diagrams --check`:

| Field | Limit |
|---|---|
| `titulo` | 90 chars |
| `roles` / `rol` | 2–5 roles (`roles` flow), 30 chars each |
| `pasos` | 3–8 (`roles`), 3–6 (`recorrido`) |
| `pasos[].accion` | 80 chars (`roles`), 90 chars (`recorrido`) |
| `pasos[].pantalla` | 50 chars |
| `pasos[].seccion` | 80 chars |
| `pregunta.texto` | 60 chars |
| `respuestas[].texto` | 40 chars (exactly 2 answers per `pregunta`) |
| `fin` | 60 chars |
| `objetivo` | 120 chars |
| `resultado` | 200 chars |

After writing each flow, run `handover diagrams --check documents/<doc>/diagramas/<name>.flujo.yaml` (no browser needed) to catch limit or path errors before rendering or building.

## Who does what

```yaml
tipo: roles
titulo: Cómo se atiende un pedido
roles: [Vendedor, Almacén]          # one lane each
pasos:                              # in order; numbered 1..n
  - { rol: Vendedor, accion: Registra el pedido, pantalla: Nuevo pedido, seccion: registrar-pedido }
  - rol: Almacén
    accion: Revisa el stock
    pantalla: Por preparar
    pregunta:                       # optional; two answers, each with ir (step number) or fin (end text)
      texto: ¿Hay stock?
      respuestas:
        - { texto: Sí, ir: 3 }
        - { texto: "No, el vendedor lo corrige", ir: 1 }
  - { rol: Almacén, accion: Despacha el pedido, pantalla: Pedido }
fin: Pedido atendido                # optional end mark (default «Fin»)
```

A `recorrido` whose screenshots are all portrait (phone) is drawn with narrow rounded frames, up to 4 per row.

A step without `pregunta` leads to the next one; the last one ends. Six or more steps are drawn in two rows.

## Screen by screen

```yaml
tipo: recorrido
titulo: Registrar un pedido
rol: Vendedor
objetivo: Enviar un pedido nuevo a almacén
pasos:
  - captura: assets/ven-pedidos.png   # a real screenshot of this document
    pantalla: Pedidos
    accion: Pulse «Nuevo pedido»
    recorte: { x: 0, y: 0, ancho: 100, alto: 60 }   # optional zoom, percent of the screenshot
    seccion: registrar-pedido                       # optional heading anchor
  - { captura: assets/ven-nuevo.png, pantalla: Nuevo pedido, accion: Pulse «Enviar a almacén» }
  - { captura: assets/ven-enviado.png, pantalla: Pedidos, accion: Compruebe el pedido en la lista }
resultado: El pedido queda «En almacén».
```

**The outlined place comes from the recipe**: add `mark: '<locator>'` to the shot in `captures/*.capture.mjs` (Android: a text, `[x1,y1][x2,y2]` or a rectangle) and recapture; the screenshot itself is not drawn on. Only for images without a recipe, write `marca: { x, y, ancho, alto }` in percent. Use `recorte` when the screen is mostly empty or the text is tiny. A recaptured screenshot makes the flow stale: run `handover diagrams` again.

## Text alternative

The same steps must be written in the same section: the procedure, or `[[FLUJO diagramas/x.flujo.yaml]]` (`[[FLOW ...]]`), which prints number, who, what, screen and section from the same file. `seccion` takes a heading anchor `{#...}` of the document that owns the flow (or `manual-usuario#anchor`) and prints its real number. Lint: `flow-without-text`, `flow-invalid`.

Another document reuses a flow by relative path (`../manual-usuario/diagramas/x.flujo.yaml`); never copy the file or its screenshots.

## 5-second test (mandatory)

Give a fresh reader or subagent **only the PNG**, with no context, and ask: who starts, what do they press, and what happens at the end? Any wrong or hesitant answer means the drawing is wrong: fix the wording, split it or crop the screens, and test again. Run this **before** polishing crops and layout, and record the result in `documents/guia-visual/prueba-lectura.yaml` (so `handover check` sees it is done and up to date). Also look at it in grayscale.

```yaml
fecha: "2026-12-27"
lector: "agente sin contexto"
dibujos:
  - { archivo: diagramas/pedido.flujo.yaml, resultado: entendido }
  - { archivo: diagramas/registrar.flujo.yaml, resultado: "corregido y repetido: entendido" }
```

Then run `handover stamp guia-visual`: it adds `huella:` (content hashes of the flows tested), and `check` warns `reading-test-stale` when a flow differs (`reading-test-invalid` when the record is not a YAML map).

## Reuse screenshots

Before taking a screenshot, look for an existing one in the package and reuse it: a figure can point at it (`../manual-usuario/assets/x.png`), and a `recorrido` shared by path keeps using its owner's. Never copy image files between documents.

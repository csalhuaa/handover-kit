---
name: guias-rapidas
description: Crea guías rápidas de una o dos páginas por rol (qué hace el rol, las 5 a 8 tareas más frecuentes en pasos cortos, con las mismas capturas del manual de usuario) para usuarios no técnicos, listas para imprimir o compartir por rol. Úsalo cuando pidan guías rápidas, hojas de referencia por rol, un resumen imprimible del manual o material de capacitación breve.
---

# Quick guides by role

You condense the user manual into one-page (at most two) guides, one per role, for people who will not read a full manual. They add **no new facts**: everything comes from the user manual (skill `manual-usuario`), which was verified in the running application. Each guide starts on its own page so it can be printed or shared by role.

It is a recommended document of the package (skill `entrega`), useful when there are many non-technical users with clearly separated roles. It differs from the visual guide (skill `guia-visual`): these are the written steps of frequent tasks; that one is drawings with almost no text.

## Evidence it uses

| Source | How it enters the guide |
|---|---|
| User manual | Roles, tasks, steps, labels and messages. Cited with `{{docs.manual-usuario.code}}` and `{{docs.manual-usuario.version}}`, by title and anchor, never by page number. |
| Manual screenshots | Reused by path, `../manual-usuario/assets/x.png`. Never copy them: one recapture updates every document that shows them. |
| `handover.yaml` | Roles (`app.roles`), contacts and organization. Support contact with `[[CONTACTOS]]`. |

If the user manual does not exist or is not final, stop and say so: the guides would repeat unverified content.

## Write

1. `handover new guias-rapidas`.
2. **One guide per role** that appears in the manual (`## N. <Rol> {#rol-n}`). Duplicate the role chapter of the template for each one and update the index table of guides.
3. **What the role does (2.1):** two or three sentences from the manual, plus the single most important warning for that role (from the manual's `> **Importante:**` or `> **Atención:**` callouts).
4. **Frequent tasks (2.2):** pick the 5 to 8 most frequent tasks of the role. Ask the user which are the most frequent if the manual does not make it obvious. Per task: 3 to 6 numbered steps, shortened from the manual's procedure, with the same labels in «comillas angulares», and one figure.
   - A role chapter may show the manual's walkthrough for that role by path (`../manual-usuario/diagramas/x.flujo.yaml`), never a copy.
   - Before taking a screenshot, look for an existing one in the package and reuse it by path. A new one (only if the user asks) gets its recipe in the manual.
   - End each task with «Dónde encontrar más» as `{{ref:manual-usuario#<anchor>}}` (build prints number and title, and fails if the anchor does not exist).
5. **Common problems:** at most three per role, with the exact message and the fix, from chapter 8 of the manual.
6. Tasks shared by every role go in each guide that needs them, because the guides are separated; keep them short.
7. Facts from the package go in as variables. Write the guides in the language of the `locale`, formal (usted) unless the client asks for "tú". Web: «pulse». Mobile: «toque».

## Check

- `handover lint guias-rapidas` with no errors; review each warning (orphan images, broken anchors, pending markers).
- Compare every step against the manual: same labels, same order, same messages.
- `handover build guias-rapidas`, then render the PDF: each guide starts on a new page and fits in one or two pages; images are not cut off.
- After the manual changes, review the guides: they depend on it.

## Never

- Add features, steps or messages that are not in the user manual.
- Cite the manual by page number.
- Take screenshots with real data, or copy a screenshot between documents.
- Write credentials or real personal data in the guides.

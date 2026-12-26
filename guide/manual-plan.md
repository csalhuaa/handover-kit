---
description: User manual inventory from the code and chapter plan (what to write down, how tasks map to template chapters)
---

# Inventory and plan for the user manual

## Inventory from the code

Read routes, menus, role and permission guards, forms and validations. Write down: the features of each role and the shared ones; The exact labels of buttons, menus and fields as the user sees them; The exact validation and error messages («Si algo falla», chapter 8); The system rules, such as states, limits and conditions (chapter 6); The role × action permission matrix.

## Plan (approval required)

Map every task to the template chapters (`docs/handover/documents/manual-usuario/manual.md`): chapter 3 = tasks common to everyone, written once; chapter 4 = the core business workflow; chapter 5 = tasks specific to each role. Do not repeat what chapters 3 and 4 already cover; reference them.

Show the plan as a table (chapter, task, roles, main screen), plus the flows to draw (title, kind, role, steps; `handover guide user-flows`). Wait for approval before writing. When you run autonomously and cannot wait, write the plan in your summary and mark each open decision as a question (`[por confirmar: ¿…?]`) instead of stopping. Also plan the recommended chapters the template offers as optional sections.

## Views and applications

Plan according to the manual's `view` in `handover.yaml` (`handover guide manual-devices`). `computer-phone`: add a column «Cambia en el celular» to the plan. One manual per application: one plan each, with only the roles and tasks of that application. A delivered application without a manual is stated in 1.2.

## Optional sections and closing chapters

Include the template's optional sections when they apply; delete the rest. Chapter 8 collects problems and messages in tables; Chapter 10 defines every term.

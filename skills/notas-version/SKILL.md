---
name: notas-version
description: Redacta las notas de versión de una entrega de software para el cliente (nuevas funciones, mejoras, correcciones, problemas conocidos y cambios que requieren acción al actualizar), a partir del historial de Git entre la entrega anterior y el commit entregado, los PR fusionados y los hallazgos corregidos. Úsalo cuando pidan notas de versión, un changelog, qué cambió en esta versión o un resumen de cambios para el cliente.
---

# Release notes

You write what changed in this version, for the **client**: what they can now do, what works better, what was fixed, what still fails, and what they must do to update. The reader is not a developer: describe the effect, not the implementation.

It is a recommended document of the package (skill `entrega`), useful when the delivery follows earlier ones or updates will follow. Write it last among the manuals, once the delivered commit is final.

## Evidence it uses

| Source | How it enters the document |
|---|---|
| Git history | `git log <previous>..<delivery.source.commit>` where `<previous>` is the previous delivered tag or commit. Merged PRs (`gh pr list --state merged`) give titles and numbers. |
| `findings.yaml` | Fixed findings (`[[HALLAZGOS estado=corregido]]`) and open ones as known problems (`[[HALLAZGOS estado=abierto]]`), with `{{findings.*}}`. Never copied by hand. |
| Manifests and migrations | Component versions (`package.json` and similar), new migrations, new environment variables (diff of the example env file) for the update notes. |
| `handover.yaml` | `{{product.version}}`, `{{source.commit}}`, `{{source.branch}}`, `{{dates.delivery}}`, contacts and related documents. |

## Write

1. `handover new notas-version`.
2. **Find the comparison point.** Ask which was the previous delivered version if it is not a tag (`git tag --sort=-creatordate`). If this is the first delivery, say "Entrega inicial" in the comparison reference and summarize the milestones up to the delivered commit instead of a diff. Never guess the previous commit.
3. **Read the history** (`git log --no-merges --oneline <previous>..<commit>`, then the PRs). Discard what is internal: refactors, CI, formatting, tests, dependency bumps without effect. Keep what the user or operator can notice.
4. **Group the changes.** The template headings map to the usual groups:
   - **Nuevas funciones** → «Agregado» (3.1)
   - **Mejoras** → «Cambiado» (3.2)
   - **Correcciones** → «Corregido» (3.3)
   - removed functions → «Eliminado» (3.4)
   - security improvements → «Seguridad» (3.5)
   - **Problemas conocidos** → section 4.2, from open findings
   - **Cambios que requieren acción** → section 5 (database and migrations, environment variables, API contracts, clients)

   Each entry says what changed for the reader, in one or two sentences, with its reference (`PR #N` or short hash) as it exists in the repository. If a category has no changes, write «Sin cambios en esta versión».
5. **Fixed findings and known problems** are cited with the blocks; add by hand only environment limitations that are not in `findings.yaml`.
6. **Changes that require action:** derive them from real diffs (new migrations, added or renamed variables, API changes). State the order for updating and a backup warning when there is real data. Never write secret values. If there are no breaking changes, say "Ninguno".
7. **Executive summary (2):** write it last, from the final lists.
8. Component versions (1.1) come from the manifests of the delivered commit, not from memory. Facts from the package go in as variables.

## Check

- `handover lint notas-version` with no errors; review each warning.
- Every PR or hash cited exists: `git cat-file -t <hash>`, `gh pr view <N>`.
- Every finding cited as fixed has `status: fixed` and its commit in `findings.yaml`, and that commit is in `<previous>..<commit>`.
- `handover check` and `handover build notas-version`, then look at the PDF.

## Never

- Include changes that are not in the delivered commit, or leave out a breaking change you know about.
- Invent PR numbers, hashes, dates or versions.
- Write internal jargon, file names or stack traces where the client expects an effect.
- Describe a fix as done without the commit that does it.
- Write credentials or secret values in the update notes.

---
description: Fresh-agent completeness audit (completitud.yaml) - catch missing screens, routes, roles or tasks before handing a document to the person
---

# Completeness audit (fresh agent)

The agent that wrote a document remembers what it *intended* to cover, not what it actually wrote. Running a quick audit with a **fresh read-only agent** replaces manual "are you sure nothing is missing?" rounds at a tiny fraction of the token cost.

## 3-step protocol

1. **Launch a fresh read-only subagent.** Give it only two inputs:
   - the real application inventory (routes, menus, guards, roles, config), and
   - the written document (`documents/<tipo>/manual.md` and `diagramas/*.flujo.yaml`).
   Never ask the drafting agent to audit its own work.
2. **Ask for gaps and contradictions only.** The auditor lists:
   - features, screens, routes or roles present in the app that are missing from the document,
   - anything in the document that contradicts the current code or running app.
3. **Close valid gaps and record the result.** Fix gaps using a fresh agent per correction round, then write `documents/<tipo>/completitud.yaml`:

```yaml
fecha: "2026-12-27"
revisor: "agente-independiente"
cubierto:
  - "Rol Administrador: gestión de usuarios y reportes"
excluidos:
  - "Configuración interna (fuera de alcance)"
faltantes: []
```

4. **Stamp it:** `handover stamp <tipo>` adds `huella:` (content hashes of the markdown and flow files audited). Run it after writing or updating the record; file dates are not reliable after `git clone` or checkout.

## Checks in `handover check`

- `completeness-missing`: `manual-usuario` or `guia-visual` has no `completitud.yaml` (or `completeness.yaml`).
- `completeness-invalid`: the record is not valid YAML, is not a map, or `cubierto` (or `covered`) is not a non-empty list.
- `completeness-stale`: a markdown or `.flujo.yaml` file differs from `huella` (without `huella`: is newer than the record); re-run the audit, update the file and stamp it.
- `completeness-gap`: `faltantes` (or `missing`) is not empty; resolve each item and clear the list.

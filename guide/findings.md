---
description: The findings.yaml format: fields, ids, severities, statuses and an example
---

# findings.yaml

The person decides about open findings in `handover ui`, which may be all they look at: a product decision is a finding, not a chat question, with a `title` that stands alone and, in `note`, what happens to the user. Change product code only for findings the person approved (`handover review list --open`, `handover guide review`).

`docs/handover/findings.yaml` is the single list of defects, risks and pending product decisions. Documents cite it with `[[HALLAZGOS]]`, `{{findings.*}}` or an id (`H-001`); they never copy it by hand. The file is a YAML list; with nothing to record it contains `[]`.

| Field | Content |
|---|---|
| `id` | `H-` and at least three digits (`H-001`), never repeated or reused. |
| `title` | One line saying what is wrong. |
| `severity` | `blocker`, `high`, `medium` or `low`. |
| `where` | Screen, file or component. |
| `found` | `date` (`AAAA-MM-DD`), optionally `by`. |
| `status` | `open`, `fixed`, `accepted` (kept as it is, reason in `note`) or `rejected` (not a defect). |
| `fix` | Required when `fixed`: `commit` in quotes, optionally `ref`. |
| `verified` | Optional, when a defect was confirmed by running it: `date` and `method` (command or procedure). |
| `note`, `legacyId` | Optional free text and former identifier. |
| `workaround` | Optional. The **one** way around it while it is open. Documents cite it (`{{findings.H-001.workaround}}`; `[[HALLAZGOS]]` prints it) instead of writing their own. |
| `affects` | Optional. Document types (or custom ids) that must mention it. Set it when you record the finding and update it whenever the finding changes; `check` warns when a listed, written document does not cite it. |

A finding that prevents using the product in the chosen destination (`delivery.plan.destination`) is `blocker`, and its `note` says so.

```yaml
- id: H-001
  title: The export button does nothing without a connection
  severity: medium
  where: Reports screen
  workaround: Reload the page once the connection is back
  affects: [manual-usuario, notas-version]
  found: { date: "2026-03-02", by: Agent }
  status: open
- id: H-002
  title: The list shows deleted records
  severity: high
  where: api/src/records.ts
  found: { date: "2026-03-02" }
  status: fixed
  fix: { ref: PR 12, commit: "1a2b3c4" }
  verified: { date: "2026-03-05", method: "Deleted a record and reloaded the list" }
```

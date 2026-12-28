---
description: Order of work of a delivery: decisions, discovery, the person's decision on findings, writing and the final cross-review
---

# Order of work

Another order makes documents contradict each other.

## 0. Decisions

Start in the interface (`handover ui --agent`, skill `entrega`): the person picks the documents, takes the decisions they know and says «listo». Then read what they chose.

`delivery.plan` in `handover.yaml` says where the client will use the product, what is handed over and the support terms (`handover guide plan`). If something is undecided, say which parts and **do not invent or infer them**: the kit blocks print them as questions.

## 1. Discovery, before any document

1. Run the product in a disposable copy of the code (own clone, own compose project): start it the way the destination would, then tour it by role.
2. Record every defect and risk in `findings.yaml` (`handover guide findings`), with `affects` and, when there is one, `workaround`.
3. Compare each finding with the chosen destination: **one that prevents using the product there is `blocker`**, and its `note` says so ("En el servidor del cliente no arranca porque…"). Examples: it only works on localhost and the destination is a server; a feature the client needs fails on the target hardware; a file needed to deploy is not in the repository.

## 2. Stop and let the person decide

Report the findings by severity and wait: they choose what is fixed before writing (`handover guide review`). Do not write documents meanwhile, unless they asked you to continue without deciding. **Change product code only for findings they approved**; then `status: fixed` with `fix.commit`. Not to be fixed: `accepted`, reason in `note`.

## 3. Write

1. **Freeze the delivered commit:** once the fixes are in, `handover set-commit [<ref>]`, check it out, install the dependencies and run `handover sync`. Non-Node stacks need an SBOM: `handover guide sbom`.
2. **Test results from that exact commit:** the project's pre-test build, then the suites **through `handover test <nombre> --report <archivo> -- <comando...>`** (refuses a dirty tree, ties the result to HEAD). Never write test counts by hand: use `{{results.<nombre>.*}}` and `[[PRUEBAS]]`. Imports, `--cwd`, provenance: `handover guide tests`.
3. **User manual first** (skill `manual-usuario`): the others cite it. If it cannot be written yet (app not running), say so and follow the fallback in skill `pruebas-aceptacion`.
4. **Deployment manual**, for the chosen destination only. Every command you document must have been run, or be marked `[por verificar: <what is missing>]`. Never present an untested step as tested.
5. **Verification report:** what was verified, how, result; cites `[[PRUEBAS]]` and `[[HALLAZGOS]]`; honest about gaps.
6. **The recommended documents** the person approved, then the **release notes** (from git, PRs and findings).
7. **Delivery certificate, last:** `[[PARTES]]`, `[[ENTREGABLES]]` and `[[HALLAZGOS estado=abierto]]` as observations. Leave the signature date blank for the client unless agreed.

A finding discovered while writing a later document changes the earlier ones: update its `affects` and go back to them.

## 4. Cross-review, the last step

Read every document of the delivery against `findings.yaml`, `delivery.plan` and the other documents, and fix what contradicts:

- A claim that a finding disproves ("funciona con GPU" while a finding says it always fails).
- Two different workarounds for one finding: keep the one in `workaround` and cite it (`{{findings.H-001.workaround}}`).
- Steps or addresses of a destination other than the chosen one, or of the temporary platform mixed into the final one.
- An open finding with `affects` that a listed document does not cite (`handover check` warns: `finding-not-cited`).

Then `handover build --all` and `handover check`.

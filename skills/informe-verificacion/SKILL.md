---
name: informe-verificacion
description: Escribe el informe de verificación funcional de una entrega de software (qué se verificó, cómo, con qué resultado, qué no se verificó y la recomendación de aceptación) a partir de resultados de pruebas importados, hallazgos registrados y la verificación manual por roles. Úsalo cuando pidan un informe de verificación, de pruebas, de QA o de cierre de pruebas para entregar a un cliente.
---

# Functional verification report

The report answers the client's question: "can I accept this version?". It says what was verified on **the delivered commit**, how it was verified, what the results were, and what was not verified. Its value is its honesty: a report that hides a gap costs more than the gap.

It is part of the delivery package (skill `entrega`). Write it after the user manual and the deployment manual, which are what produce the evidence.

## Evidence it uses

| Source | How it enters the report |
|---|---|
| Automated test suites | `handover results import <nombre> <archivo>` from the delivered commit, with no uncommitted changes. Cited with `[[PRUEBAS]]` and `{{results.<nombre>.*}}`. Never write test counts by hand. |
| Manual verification by role | The tour of the application made for the user manual: each role, each main flow, the result. |
| Deployment and operation | The table of verified procedures in the deployment manual (skill `manual-despliegue`): what was run, what deviated, what is pending. |
| Findings | `findings.yaml`, cited with `[[HALLAZGOS estado=todos]]` and `{{findings.*}}`. |

If a suite cannot be run on the delivered commit, say so and why. Do not import results from another commit: `handover check` rejects them.

## Write

1. `handover new informe-verificacion`, then follow the template chapters: scope and version verified; method and environment; results; coverage by module and role; findings and their impact; what was not verified; conclusion.
2. **Coverage table by module and role:** one row per module, flow or role, with how it was verified (automated, manual, both, not verified) and the result. It comes from the inventory made for the user manual, not from a list of features in a proposal.
3. **What was not verified:** list it explicitly, with the reason (no access to production, no real data, mobile app out of scope, external service). It is not a weakness of the report, it is what lets the client decide.
4. **Conclusion:** a single explicit recommendation, as one of these three options:
   - **accept**;
   - **accept with observations** (the open findings, each with its agreed handling);
   - **do not accept** (blocker findings, each with what is missing).

   Blocker findings that are still open rule out "accept".
5. Facts from the package go in as variables: `{{source.commit}}`, `{{product.version}}`, `{{docs.manual-usuario.code}}`. Dates in the format of the `locale`.

## Check

- `handover check`: no error. In particular, the test results must come from the delivered commit, and every fix that the report counts as done must be in that commit.
- Read the report against the acta: the acta cites the report by code and version and repeats its conclusion; both come from the same data.
- Look at the PDF: tables that are too wide, cut-off identifiers.

## Never

- Write that something "was verified" without saying how.
- Round or rewrite the results ("all tests pass" when there are skipped or failed ones).
- Mark a finding as fixed without the commit that fixes it.

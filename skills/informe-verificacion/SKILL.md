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
| Automated test suites | `handover test <nombre> --report <archivo|carpeta|glob> -- <comando...>` (runs the suite itself, tied to the delivered commit; preferred) or `handover results import <nombre> <archivo>` from the delivered commit, with no uncommitted changes. Cited with `[[PRUEBAS]]` and `{{results.<nombre>.*}}`. Never write test counts by hand. |
| Manual verification by role | The tour of the application made for the user manual: each role, each main flow, the result. |
| Deployment and operation | The table of verified procedures in the deployment manual (skill `manual-despliegue`): what was run, what deviated, what is pending. It goes into section 4.4 of the template as a procedure / result / evidence table. |
| Findings | `findings.yaml`, cited with `[[HALLAZGOS estado=todos]]` and `{{findings.*}}`. A finding confirmed by execution carries `verified: { date, method }`. |

If a suite cannot be run on the delivered commit, say so and why. Do not import results from another commit: `handover check` rejects them.

## Structure

The template follows the information items of a test completion report in ISO/IEC/IEEE 29119-3. Say "structure based on ISO/IEC/IEEE 29119-3"; never claim conformance. Map of items to chapters:

| Item | Chapter in the template |
|---|---|
| Scope and test basis | 1 (version, scope, test basis, exclusions) |
| Summary of testing performed | 2 (environment, strategy, grading criteria) |
| Deviations from the plan | 3 |
| Test measures and completion evaluation (coverage, security, non-functional, deployment) | 4, with `[[PRUEBAS]]` and `{{results.*}}` |
| Factors that blocked or limited progress | 5 |
| Open incidents | 6, with `[[HALLAZGOS estado=todos]]` |
| Residual risks and what was not verified | 7 |
| Test deliverables and reusable assets | 8 |
| Lessons learned | 9 |
| Recommendation for acceptance | 10 |

## Write

1. `handover new informe-verificacion`, then fill the chapters in order. Delete a chapter only if it truly does not apply, and renumber the references.
2. **Test basis (1.3):** list only documents that exist (the user manual, the agreed scope or requirements). Expected behavior comes from them, not from what the code happens to do.
3. **Deviations (3):** compare what was agreed or planned with what was really run: tests added, skipped, changed environment, data or criteria. If there were none, write "Ninguna". Never invent a plan that was not agreed.
4. **Measures and completion (4):** counts only from `[[PRUEBAS]]` or `{{results.<nombre>.*}}`. The coverage table by module and role comes from the inventory made for the user manual, not from a list of features in a proposal: one row per module, flow or role, with how it was verified (automated, manual, both, not verified) and the result. In 4.4 (deployment and operation), one row per procedure of the deployment manual: procedure, result (verified, deviates, `[por confirmar]`) and evidence (command and key output line); never mark as verified what was not run. In 4.5, mark each completion criterion as met, partial or not met, citing the evidence; do not mark one as met without evidence in the report.
5. **Blocking factors (5):** what slowed or limited the verification, with real causes. "Ninguno" is a valid answer.
6. **Open incidents (6):** the list comes from `findings.yaml`; write only the impact analysis of the open ones, with identifiers that exist.
7. **Residual risks and what was not verified (7):** list it explicitly, with the reason (no access to production, no real data, mobile app out of scope, external service), the risk, and how and when it will be closed. It is not a weakness of the report, it is what lets the client decide.
8. **Test deliverables and reusable assets (8):** point to suites, seed data, capture recipes and imported results that actually exist in the repository or the package, with the command to rerun them. Do not copy their content.
9. **Lessons learned (9):** short, concrete, based on what happened in this verification. Remove the chapter if there is nothing real to say.
10. **Conclusion (10):** a single explicit recommendation, as one of these three options:
    - **accept**;
    - **accept with observations** (the open findings, each with its agreed handling);
    - **do not accept** (blocker findings, each with what is missing).

    Blocker findings that are still open rule out "accept".
11. Facts from the package go in as variables: `{{source.commit}}`, `{{product.version}}`, `{{docs.manual-usuario.code}}`. Dates in the format of the `locale`.

## Check

- `handover check`: no error. In particular, the test results must come from the delivered commit, and every fix that the report counts as done must be in that commit.
- Read the report against the acta: the acta cites the report by code and version and repeats its conclusion; both come from the same data.
- Look at the PDF: tables that are too wide, cut-off identifiers.

## Never

- Write that something "was verified" without saying how.
- Round or rewrite the results ("all tests pass" when there are skipped or failed ones).
- Trust a recorded result without cross-checking the number of test files in it against the test files in the repository; if they differ, investigate first.
- Omit a suite that could not run (it crashed, an unbuilt package, missing environment): it is a failure and is reported as one.
- Mark a finding as fixed without the commit that fixes it.
- Claim conformance with ISO/IEC/IEEE 29119-3; the structure is only based on it.

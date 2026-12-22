---
name: pruebas-aceptacion
description: Prepara el plan y los casos de pruebas de aceptación que el cliente ejecutará y firmará, derivados de los procedimientos del manual de usuario y de los hallazgos conocidos, con estructura basada en ISO/IEC/IEEE 29119-3 (diseño de pruebas, casos, procedimiento y registro de ejecución). Úsalo cuando pidan casos de prueba de aceptación, un plan UAT, una lista de verificación para que el cliente apruebe el sistema o un registro formal de aceptación.
---

# Acceptance test plan and cases

You prepare the document the **client** uses to accept the system: scope, test design, cases, procedure, an execution record and sign-off. You write the cases; the client executes them and records the results. The structure is based on the test specification items of ISO/IEC/IEEE 29119-3; never claim conformance.

It is a recommended document of the package (skill `entrega`). Write it after the user manual, because every case comes from a procedure in that manual.

## Evidence it uses

| Source | How it enters the document |
|---|---|
| User manual (skill `manual-usuario`) | Each task of the manual is a candidate case. The manual gives steps, labels, expected results and the anchor to cite. Cite the document with `{{docs.manual-usuario.code}}` and `{{docs.manual-usuario.version}}`, and each procedure with `{{ref:manual-usuario#<ancla>}}` (renders "apartado n.n del <título>"). |
| Roles and permissions | The role × action matrix of the manual gives the permission cases (allowed action and blocked action). |
| `findings.yaml` | Known open findings, cited with `[[HALLAZGOS estado=abierto]]` and `{{findings.open}}`. Never copied by hand. |
| `handover.yaml` | Environments (`[[ENTORNOS]]`), client representative, provider, parties for signature (`[[PARTES]]`), related documents (`[[DOCUMENTOS]]`). |
| Verification report | The provider's own verification. Acceptance does not repeat it; it confirms the main flows with the client's eyes. |

## Write

1. `handover new pruebas-aceptacion`. If the user manual does not exist yet (for example the application is not running), do not stop: derive the cases from the routes and screens of the code and from the API, quote button and field labels from the code, leave the traceability to the manual as `—` and tell the user, so the references are completed once the manual exists.
2. **Scope (1.2):** what is included (roles and flows) and what is not (production infrastructure not provisioned, load tests, anything outside the agreed scope). Ask the user if it is not clear from the contract or the manual.
3. **Environment and participants (2):** the environment comes from `delivery.environments`. Name the roles each tester evaluates; ask for the names with one question per role (`[por confirmar: ¿Quién probará la aplicación como administrador? Nombre y cargo]`) until the client designates them. Credentials are never written in the document: say how they are delivered.
4. **Entry and exit criteria (3):** keep the template criteria and adjust to the project. Define which cases are critical (main business flow, data integrity, permissions per role). Do not weaken the blocking criteria without the user's decision.
5. **Test design (4):** list the features to test and the test conditions (valid data, invalid data, denied permission, states). Each feature traces to an anchor of the manual or to an agreed requirement, and to at least one case. Keep `[[TRAZABILIDAD]]` in 4.1 so the traceability matrix is generated automatically (also usable in `informe-verificacion`).
6. **Test cases (5):** one group per role or module. For each case: sequential id (`PA-001`...), objective, priority (critical or normal), traceability (feature `CP-xx` and `{{ref:manual-usuario#<ancla>}}`), preconditions and input data, exact steps, expected result.
   - Steps and labels are copied from the manual, which was verified in the running application. If the manual and the application disagree, record a finding in `findings.yaml`; do not write the case on the wrong behavior.
   - Include for each role the permission case: the authorized action works and the restricted one is blocked.
   - Test data are fictitious. Never write real data or credentials.
   - Order the cases so that data created in one is used by the next, and say it in the preconditions.
7. **Execution record (6), non-conformities (7) and totals (8.1):** use the blocks `[[REGISTRO_ACEPTACION]]`, `[[OBSERVACIONES_ACEPTACION]]` and `[[RESUMEN_ACEPTACION]]`; they list the cases of section 5 and read `acceptance.yaml`, which the client fills in `handover ui` (Aceptación y acta). Without results they print as a blank paper form. Never fill `acceptance.yaml` for the client.
8. **Sign-off (8):** the signature table is `[[PARTES]]`; fill `client.representative` and `provider.members` in `handover.yaml`.

## Check

- `handover lint pruebas-aceptacion` with no errors; review each warning. Open questions about tester names are acceptable in a draft, not in the final version.
- Every feature of section 4 has at least one case, and every case cites a manual anchor that exists (`handover lint --refs` for internal references).
- `handover build pruebas-aceptacion`, then look at the PDF: wide tables, cut-off identifiers, the checkbox columns.
- The case ids match between sections 4 and 5 (sections 6 to 8 are generated).

## Never

- Mark a case as passed ("Conforme") that was not executed. A case that was not run is left blank or marked "No aplica" with its reason, by the client.
- Fill in actual results, dates or signatures on behalf of the client.
- Invent flows, buttons or messages that are not in the manual and the application.
- Write credentials or real personal data in the document.
- Claim conformance with ISO/IEC/IEEE 29119-3; the structure is only based on it.

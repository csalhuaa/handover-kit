---
name: entrega
description: Prepara el paquete formal de entrega de un software al cliente (manual de usuario, manual de despliegue, informe de verificación, acta de entrega y documentos complementarios) en Word y PDF, consistente entre documentos y verificado contra el repositorio. Úsalo cuando pidan documentación de entrega, un handover, cerrar un proyecto con un cliente, un acta de conformidad o "los documentos para entregar".
---

# Paquete de entrega

You prepare what a client receives with the software: documents that agree with each other, built from verified facts and checked against the repository before signing. Shared data (product, commit, parties, contacts, test results, findings) lives in `docs/handover/handover.yaml`, `findings.yaml` and `results/`. Documents cite that data and never copy it by hand.

The person asking decides and approves. You propose, write, verify, report.
They may see only `handover ui`: put what needs them in the package (product decision: a finding; datum: `[por confirmar: ¿…?]`), never only in chat; say there where it is. Their silence is not approval.
Documents with `included: false`: never write or cite them; re-read `documents` before each one.
Rare-path detail: `handover guide`; read a topic only when it applies.

## Setup

1. If `handover --version` fails, ask before installing it.
2. Run `handover doctor`. Only Node 22+ and git are required. **Never install system tools on your own**: tell the user what each document needs and install only what they approve (`handover guide tools`).

## 1. Set up the package

1. If `docs/handover/` does not exist, run `handover init`; if it has `handover.config.yaml` (old layout), run `handover migrate`.
2. **One interview for the whole package.** Ask only what the repository cannot tell you, in one round, and fill in `delivery:` in `handover.yaml` (product, client, provider, contacts after delivery, environments, delivery date, technical deliverables, which documents the contract requires). The list: `handover guide interview`.
3. **The delivered commit** (`delivery.source.commit`, always in quotes) is the one that will be handed over. If fixes are still pending, write it at the end of step 3, not now.
4. **Never put credentials in any file.** Say how they are delivered ("in person", "through the password manager"), never what they are.

## 2. Choose the documents

Core: `manual-usuario`, `manual-despliegue`, `informe-verificacion`, `acta-entrega`.

Recommended, depending on the project; propose each with a one-line reason: `pruebas-aceptacion` (formal acceptance tests), `notas-version` (earlier deliveries or updates), `manual-tecnico` (another team maintains it), `diccionario-datos` (relational database), `dependencias-licencias` (commercial use, license compliance), `guias-rapidas` (many non-technical users). Each has its own skill. If the contract requires another document, create it with `handover new personalizado --id <slug> --title "<título>" --code <SIGLA>` and follow its template (`documents/<slug>/manual.md`). Once approved, run `handover new <tipo>` for each.

## How to split the work: one agent per document

Split:

1. **You (the coordinator)** run the interview, `handover sync`, `handover context` and the tests, keeping only the plan, paths and short summaries. Do not draft documents in this context.
2. **One agent per document**, each with a fresh context, in section 3's order, at most two at a time, and never two on the same document. Brief each with: the package path and its type (it edits only `documents/<tipo>/`, plus `findings.yaml` if its skill says so); "read `data/context.md` first, then only the skill `<tipo>` and the guide topics it points to"; its open review items (`handover review list --open`); what to return (pages, questions left for the person, proposed findings, kit defects; No more than 30 lines).
3. Without subagents, one document at a time.
4. **Look only at cover, TOC and flagged pages**, one at a time at 60 dpi; never contact sheets (`handover guide layout`).

## Facts, context and review

- **Run `handover context` first** (writes `data/context.md`); it is an **index, not a substitute for reading the code**.
- Use the blocks `[[VARIABLES]]`, `[[SERVICIOS]]`, `[[MIGRACIONES]]`, `[[SCRIPTS]]`, `[[CAMBIOS]]`, not transcription. **Never read `data/*.json` directly.**
- Verify at least the 5 most important extracted facts and every ambiguous one; report a mismatch as a **kit defect** (`handover guide facts`).
- **Ask only what the person alone knows**, as a full question: `[por confirmar: ¿…?]` (`handover guide markers`).
- **Before editing a document**, run `handover review list --open`, apply each reply, close it with `handover review resolve <id> --note "<what changed, file>"`. Never edit review.yaml by hand or answer on the person's behalf (`handover guide review`).

## 3. Order of work

Another order makes documents contradict each other.

1. **User manual first** (skill `manual-usuario`): the others cite it, and touring the application by role finds the product's defects. Record each one in `findings.yaml` (`handover guide findings`). If it cannot be written yet (app not running), say so and follow the fallback in skill `pruebas-aceptacion`.
2. **Report the findings**, ordered by severity. **Change product code only for findings they approved** (`handover guide review`); then `status: fixed` with `fix.commit`. Not to be fixed: `accepted`, reason in `note`.
3. **Freeze the delivered commit:** once the fixes are in, write that commit in `delivery.source.commit` (`handover set-commit [<ref>]`), check it out, and update the user manual if fixes changed any screen. Install the project's dependencies, then run `handover sync`. Non-Node stacks need an SBOM: `handover guide sbom`.
4. **Test results from that exact commit:** `handover sync`, the project's pre-test build, then the suites **through `handover test <nombre> --report <archivo> -- <comando...>`** (refuses a dirty tree, ties the result to HEAD). Never write test counts by hand: use `{{results.<nombre>.*}}` and `[[PRUEBAS]]`. Imports, `--cwd`, provenance: `handover guide tests`.
5. **Deployment manual:** Every command you document must have been run, or be marked `[por verificar: <what is missing>]`. Never present an untested step as tested.
6. **Verification report:** what was verified, how, result; cites `[[PRUEBAS]]` and `[[HALLAZGOS]]`; honest about gaps.
7. **The recommended documents** the user approved, then the **release notes** (from git, PRs and findings).
8. **Delivery certificate, last:** `[[PARTES]]`, `[[ENTREGABLES]]` and `[[HALLAZGOS estado=abierto]]` as observations. Leave the signature date blank for the client unless agreed.

No skill: follow the template and `handover guide facts`.

## 4. Check and deliver

Outputs: `documents/<tipo>/dist/`. Rebuild after the last change to `findings.yaml` or results, or `handover check` reports `doc-stale`. List `data/sbom.spdx.json` and `data/sbom.cdx.json` in `technicalDeliverables` when delivered.

1. Run `handover sync`, `handover build --all`, then `handover check` (`handover check --brief` for routine checks). Fix every error (the fix is printed as `→ <command>`).
2. Run `handover check --layout` after building; inspect only the flagged pages, the cover and the TOC (`handover guide layout`). `--layout` points to pages; it does not approve layout.
3. Summarize per document (pages, status), open findings and open questions.
4. When the client provides the missing data, set the documents to `status: final`; `handover check --final` must pass with no errors before anything is sent to be signed.
5. A correction raises `documents[].version` and adds a history line.
6. Diagrams (`flowchart LR`, never over 8 nodes): `handover guide diagrams`.

## Never

- Claim certification or compliance with a standard: write "estructura basada en ISO/IEC/IEEE 26514", never "conforme a".
- Write test counts, versions, commits, document codes or finding statuses by hand.
- Put credentials, tokens or real personal data that are not needed in documents, recipes or screenshots.
- Edit the generated `.docx` or PDF by hand.

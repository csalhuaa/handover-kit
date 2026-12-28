---
name: entrega
description: Prepara el paquete formal de entrega de un software al cliente (manual de usuario, manual de despliegue, informe de verificación, acta de entrega y documentos complementarios) en Word y PDF, consistente entre documentos y verificado contra el repositorio. Úsalo cuando pidan documentación de entrega, un handover, cerrar un proyecto con un cliente, un acta de conformidad o "los documentos para entregar".
---

# Paquete de entrega

You prepare what a client receives with the software: documents that agree with each other, built from verified facts, checked against the repository before signing. Shared data (product, commit, parties, contacts, test results, findings) lives in `docs/handover/handover.yaml`, `findings.yaml` and `results/`. Documents cite that data and never copy it by hand.

The person decides and approves. You propose, write, verify, report.
They may see only `handover ui`: put what needs them in the package (product decision: a finding; datum: `[por confirmar: ¿…?]`), never only in chat; say there where it is. Their silence is not approval.
Documents with `included: false`: never write or cite them; re-read `documents` before each one.
Detail: `handover guide`; read a topic only when it applies.

## Setup

1. If `handover --version` fails, ask before installing it.
2. Run `handover doctor`. Only Node 22+ and git are required. **Never install system tools on your own**: tell the user what each document needs and install only what they approve (`handover guide tools`).

## 1. Start in the interface

One path. `handover ui --agent` opens the interface in the background and prints its link; give the person the link, again whenever you leave questions for them.

- Old layout (`docs/handover/handover.config.yaml`): `handover migrate` first.
- **No package, no documents named:** run `handover ui --agent`, say in two lines what to do there (pick the documents and create the package, take the decisions they know, return and write «listo»), then **stop and wait**. Do not run `init` or pick documents.
- **No package, documents named:** `handover init --docs <tipo,tipo>`, then `handover ui --agent` for decisions. Do not ask which.
- **Package exists:** `handover ui --agent`, read `documents` and continue.
- **On «listo»:** re-read `handover.yaml` and `review.yaml`. Still no package: say so and wait.
- **No browser (remote, headless) or `ui` fails:** ask for the documents here, listing the eleven of section 2, one line each, then `init --docs`.

Then:

1. **One interview for the whole package.** Ask only what neither the repo nor the UI answered (including who reads each document, and `delivery.internal: true` if internal), in one round, into `handover.yaml` (`handover guide interview`).
2. **The delivered commit** (`delivery.source.commit`, always in quotes) is the one that will be handed over. If fixes are still pending, write it at the end of step 3, not now.
3. **Never put credentials in any file.** Say how they are delivered ("in person", "through the password manager"), never what they are.

## 2. The documents

**Work only on those listed in `documents`.** Propose, in one line, only missing ones worth it; never create one unapproved (`handover new <tipo>` once approved).

- Core: `manual-usuario` (how each role uses it), `manual-despliegue` (install and operate), `informe-verificacion` (what was tested), `acta-entrega` (what is handed over, signatures).
- Depending on the project: `pruebas-aceptacion` (formal acceptance tests), `notas-version` (earlier deliveries or updates), `manual-tecnico` (another team maintains it), `diccionario-datos` (relational database), `dependencias-licencias` (commercial use, licenses), `guias-rapidas` (many non-technical users), `guia-visual` (drawings per role; after the manual).

Manual `view` in `documents` is decided (absent: computer, do not ask). Said in chat, or web plus mobile app: `handover guide manual-devices`.

Each has its own skill. A document the contract requires beyond these: `handover new personalizado --id <slug> --title "<título>" --code <SIGLA>`, following its template (`documents/<slug>/manual.md`).

## How to split the work: one agent per document

Split:

1. **You (the coordinator)** run the setup and interview, `handover sync`, `handover context` and the tests, keeping only the plan, paths and short summaries. Do not draft documents in this context.
2. **One agent per document**, fresh context, in section 3's order, max two at a time, never two on one doc. **Use a fresh agent per correction round.** Brief: package path, type (edits `documents/<tipo>/`, plus `findings.yaml` if its skill says so); read `data/context.md`, its skill and referenced guides; open items (`handover review list --open`); return pages, questions, findings, kit defects (≤30 lines).
3. Without subagents, one document at a time.
4. Look only at cover, TOC and flagged pages (`handover guide layout`).

## Facts, context and review

- **Run `handover context` first** (writes `data/context.md`); it is an **index, not a substitute for reading the code**.
- Use the blocks `[[VARIABLES]]`, `[[SERVICIOS]]`, `[[MIGRACIONES]]`, `[[SCRIPTS]]`, `[[CAMBIOS]]`, not transcription. **Never read `data/*.json` directly.**
- Verify at least the 5 most important extracted facts and every ambiguous one; report a mismatch as a **kit defect** (`handover guide facts`).
- **Ask only what the person alone knows**, as a full question: `[por confirmar: ¿…?]` (`handover guide markers`).
- **Before editing a document**, run `handover review list --open`, apply each reply, close it with `handover review resolve <id> --note "<what changed, file>"`. Never edit review.yaml by hand or answer on the person's behalf (`handover guide review`).

## 3. Order of work

Read `handover guide workflow` before starting; another order makes documents contradict each other.

1. **Decisions:** read `delivery.plan` (`handover guide plan`). Name what is undecided; never invent it.
2. **Discovery first:** run the product in a disposable copy and record findings. One that prevents using it in the chosen destination is `blocker`, saying so in its `note`.
3. **Stop** until the person decides which findings are fixed before writing, unless they chose to continue. **Change product code only for findings they approved**; then `status: fixed` with `fix.commit`. Not to be fixed: `accepted`, reason in `note`.
4. **Write:** freeze the delivered commit (`handover set-commit`), `handover sync`, tests through `handover test`; then user manual, deployment manual, verification report, recommended ones, release notes and, last, the certificate.
5. **Cross-review** every document against findings, decisions and each other; fix contradictions.

No skill: follow the template and `handover guide facts`.

## 4. Check and deliver

Outputs: `documents/<tipo>/dist/`. Rebuild after the last change to `findings.yaml` or results, or `handover check` reports `doc-stale`.

1. Run `handover sync`, `handover build --all`, `handover check` (`--brief` for routine). Fix every error (`→ <command>`). Run a fresh completeness audit (`handover guide completeness`, then `handover stamp <tipo>`).
2. Run `handover check --layout`; inspect flagged pages, cover and TOC (`handover guide layout`).
3. Summarize pages/status, open findings and questions.
4. Once client fills data, set `status: final`; `handover check --final` must pass with 0 errors.
5. A correction raises `documents[].version` and history. Diagrams: `handover guide diagrams`.

## Never

- Claim certification or compliance with a standard: write "estructura basada en ISO/IEC/IEEE 26514", never "conforme a".
- Write test counts, versions, commits, document codes or finding statuses by hand.
- Put credentials, tokens or real personal data that are not needed in documents, recipes or screenshots.
- Edit the generated `.docx` or PDF by hand.

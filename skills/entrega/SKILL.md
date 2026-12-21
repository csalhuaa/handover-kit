---
name: entrega
description: Prepara el paquete formal de entrega de un software al cliente (manual de usuario, manual de despliegue, informe de verificación, acta de entrega y documentos complementarios) en Word y PDF, consistente entre documentos y verificado contra el repositorio. Úsalo cuando pidan documentación de entrega, un handover, cerrar un proyecto con un cliente, un acta de conformidad o "los documentos para entregar".
---

# Paquete de entrega

You prepare everything a client receives along with the software: documents that agree with each other, are built from verified facts, and are checked against the repository before signing. Shared data (product, delivered commit, parties, contacts, test results, findings) lives in a single place, `docs/handover/handover.yaml`, plus `findings.yaml` and `results/`. Documents cite that data and never copy it by hand.

The person asking decides and approves. You propose, write, verify and report.

## Setup

1. Check `handover --version`. If the command is missing, ask before installing it (`npm i -g github:csalhuaa/handover-kit#dist`; the repository is private, so the user needs access and git credentials), or run it without installing with `npx -y github:csalhuaa/handover-kit#dist <command>`.
2. Run `handover doctor`. Only Node 22+ and git are required. Everything else is optional and depends on what this delivery uses:

   | Tool | Needed only for | Without it |
   |---|---|---|
   | Microsoft Word or LibreOffice | PDFs (Word or LibreOffice with Python-UNO update the table of contents) | Only the .docx is produced; `check --final` asks for PDFs unless `pdf.engine: none` |
   | Chromium (`npx playwright install chromium`) | Screenshots (`recapture`) and Mermaid diagrams | Those two features report what is missing |
   | draw.io desktop | Re-rendering `.drawio` diagrams | The committed rendered PNG is used |
   | `adb` (Android SDK platform-tools) | Screenshots of Android apps (`platform: 'android'` recipes) | Android captures cannot be taken; `doctor` shows the detected path and connected devices |
   | Docker | Only `schema.engine: docker`, `schema.engine: mysql` without `urlEnv`, or `pdf.engine: docker` | Not needed: the PostgreSQL schema is extracted with PGlite |

   If a tool is installed but not found, point to it instead of reinstalling: `HANDOVER_DRAWIO` / `tools.drawio` (draw.io), `HANDOVER_SOFFICE` / `tools.soffice` (LibreOffice), `HANDOVER_ADB` / `app.android.adb` (adb) in `handover.yaml`; the environment variable wins. `handover doctor` prints the install command per OS and where each tool was found.

3. **Never install system tools on your own.** Once the documents are chosen (step 2), tell the user which missing tools those documents need, what each one is for and the command to install it, and install only what they approve. If they decline, continue: say what will be missing from the result (for example "PDFs will not be generated") and record it as `[por confirmar]` in the final summary.

## 1. Set up the package

1. In the project root, check whether `docs/handover/` exists:
   - It does not: run `handover init`.
   - It has `handover.config.yaml` (old layout): run `handover migrate`.
2. **One interview for the whole package.** Ask only what the repository cannot tell you, in a single round, and fill in `delivery:` in `handover.yaml`:
   - Product: the official name the client uses, and the version being delivered.
   - Client: organization, legal representative with their role, and who approves the documents.
   - Provider: team name and members (they appear in the signatures).
   - Contacts after delivery: support, administrator, escalation.
   - Environments that are delivered (URLs) and the delivery date.
   - Technical deliverables besides the documents: source code, built application, database, credentials handed over through a secure channel.
   - Which documents the client or the contract requires.
3. **The delivered commit** (`delivery.source.commit`, always in quotes) is the one that will be handed over. If fixes are still pending, write it at the end of step 3, not now.
4. **Never put credentials in any file.** In the documents, say how they are delivered (for example "in person" or "through the password manager"), never what they are.

## 2. Choose the documents

Core, in every formal delivery:

| Type | Document |
|---|---|
| `manual-usuario` | User manual |
| `manual-despliegue` | Deployment and operations manual |
| `informe-verificacion` | Functional verification report |
| `acta-entrega` | Delivery and acceptance certificate |

Recommended, depending on the project. Propose them with a one-line reason each:

- `pruebas-aceptacion`: the client will run formal acceptance tests (skill `pruebas-aceptacion`, cases derived from the user manual).
- `notas-version`: this delivery follows earlier ones, or there will be updates (skill `notas-version`, written from the git history).
- `manual-tecnico`: another team will maintain or extend the system (skill `manual-tecnico`, endpoints extracted with `handover extract api`).
- `diccionario-datos`: there is a relational database (skill `diccionario-datos`, extracted with `handover extract schema`).
- `dependencias-licencias`: the software is for commercial use, or the client asks for license compliance.
- `guias-rapidas`: there are many non-technical users with clearly separated roles (skill `guias-rapidas`, derived from the user manual).

- If the contract requires a document that is not in this list, create it with `handover new personalizado --id <slug> --title "<título>" --code <SIGLA>` and follow its template (`documents/<slug>/manual.md`).

Once the user approves, run `handover new <tipo>` for each document.

## How to split the work: one agent per document

Measured on a real delivery: a single agent that writes five documents grows its context past 300k tokens, and every later step re-reads all of it (18 to 24 million tokens read for five documents). Most of the cost is that re-reading, not exploring the repository. Split the work:

1. **You (the coordinator)** run the interview, `handover sync`, `handover context` and the tests, and keep only the plan, the paths and short summaries. Do not draft documents in this context.
2. **One agent per document**, each with a fresh context. If your platform has subagents (Claude Code: the Task/Agent tool; others: a new session), start one per document in the order of section 3, at most two at a time, and never two on the same document. Brief each one with:
   - the package path and the document type it owns (it edits only `documents/<tipo>/`, plus `findings.yaml` when the skill says so);
   - "read `data/context.md` first, then only the skill `<tipo>` and the sections of this skill it points to";
   - the open review items for its document (`handover review list --open`);
   - what to return: pages, remaining `[por confirmar]` with the reason, proposed findings, and any kit defect found. No more than 30 lines.
3. Without subagents, work one document at a time and, between documents, drop what you no longer need: re-read `data/context.md` instead of keeping earlier source files in mind.
4. **Look at pages, not at whole documents.** Render only the cover, the table of contents and the pages `handover check --layout` flags, one page at a time at 60 dpi (`pdftoppm -f N -l N -r 60 -png …`). Never build contact sheets of every page: each page image costs about 1,500 tokens every time the context is re-read.

## Shared project context and extracted facts

Repetitive repository facts (environment variables, compose services, scripts, migrations, CI jobs, commits since the previous delivery) are extracted once by the kit into `data/facts.json`; you do not re-discover them in every document.

1. **Run `handover context` first** (it extracts the facts if missing and writes `data/context.md`) and reuse its output for every document instead of exploring the repository again. Pass it to the agents that write each document. It is an **index, not a substitute for reading the code**: it says where things are and what the extractors found, nothing more.
2. **Use the blocks instead of transcribing:** `[[VARIABLES]]`, `[[SERVICIOS]]`, `[[MIGRACIONES]]`, `[[SCRIPTS]]`, `[[CAMBIOS]]` insert the tables (see the README for the filters). Your job around them is the part the extractor cannot do: explain what things mean, why, and how to operate them.
3. **Never read `data/*.json` directly** to copy values (they are large and you would paste them by hand): use the blocks and `handover context`.
4. **The extractors only list what is literally written, with its `file:line`.** They never infer meaning, and anything ambiguous (a variable defined in several places with different values, `${X:-d}` or runtime-expanded values, compose `extends`, several compose files in one directory, profiles, duplicate migration numbers, a missing previous commit) is marked `uncertain` and shown as `[por confirmar]` in the blocks; `handover lint` warns with the reason. Values of anything that looks like a secret are never extracted.
5. **Verify before you trust.** Open the source for a sample of the extracted facts: at least the 5 most important ones (for example the main service, the database variables, the migration command, the ports exposed to the public, the last migration) and **every `[por confirmar]` one** (`handover extract facts` lists them with their reasons). Resolve each uncertain one in the text of the document. If an extracted fact does not match the source (wrong value, missing variable, wrong file), do not silently correct the document: report it to the user as a **kit defect** with the file, the line and what the source says, and fix the document text.
6. A heuristic fact (variables read in code, `(heurístico)`) only says that a literal read exists; confirm it is real configuration before documenting it. Re-run `handover extract facts` (or `handover sync`) after the code changes; `handover check` reports facts from another commit than the delivery.

## Answers and comments from the person (review.yaml)

The person can answer pending questions and leave comments in the local interface (`handover ui`); they are stored in `docs/handover/review.yaml`.

1. **Before editing a document**, run `handover review list --open`. Each open item has a target (`file:line`), the question and the person's reply.
2. Apply the reply in the document text (resolve the `[por confirmar]` it answers, everywhere it applies). If the targeted text changed since the note was written (`outdated`), re-read the passage before applying it.
3. Close it with `handover review resolve <id> --note "<what changed, file>"`. `handover check` warns about open items, and `check --final` fails on them.
4. Never edit review.yaml by hand except through these commands, and never answer on the person's behalf.

## 3. Order of work

This order comes from real deliveries. Changing it produces documents that contradict each other.

1. **User manual first** (skill `manual-usuario`). It comes first because the acceptance tests, the verification report and the deployment manual cite it. Going through the application role by role is what finds the product's defects. Record each one in `findings.yaml`. If it cannot be written yet (the application is not running), say so to the user and follow the fallback in skill `pruebas-aceptacion` for the documents that depend on it.
2. **Report the findings to the user**, ordered by severity. The fixes happen in the product repository, not here. When one is merged, update it to `status: fixed` with `fix.commit`. If the user decides not to fix one, mark it `accepted` and write the reason in `note`.
3. **Freeze the delivered commit:** once the agreed fixes are in, write that commit in `delivery.source.commit` (`handover set-commit [<ref>]` does it for you, keeps the comments and lists what became stale), check it out, and update the user manual if the fixes changed any screen.
   - **Install the project's dependencies first** (`pnpm install`, `npm ci` or `yarn install`) and then run `handover sync`: without `node_modules` every license comes out as NOASSERTION.
   - **Non-Node stacks (Gradle/Android, Maven, Python, Go, .NET, Rust...):** dependencies come from a CycloneDX or SPDX SBOM in JSON, not from a lockfile. `handover init` and `handover extract dependencies` suggest the generator and the output path for what they detect. Prefer the Gradle init script shipped with the kit (`scripts/cyclonedx-init.gradle`, run with `gradlew --no-daemon --init-script {kit}/scripts/cyclonedx-init.gradle cyclonedxBom`; it classifies only release runtime/compile classpaths as production, everything else (ksp, kapt, lint, debug, test) as dev), which modifies nothing in the project. Generators that must be installed (`cyclonedx-py`, `cyclonedx-gomod`, `dotnet-CycloneDX`, `cargo-cyclonedx`) are system tools: ask the user before installing them, as in Setup. Write the SBOM to an ignored directory (`build/`, `target/`) so the git tree stays clean, then set `dependencies.sbom: <file>` (and optionally `dependencies.sbomCommand: "<command>"` so `handover sync` regenerates it) or run `handover extract dependencies --from <file>`. Details in skill `dependencias-licencias`.
   - Committing the documentation itself (`docs/handover/`) separately is fine: commits that only touch `docs/handover` do not invalidate the extracted data or the imported results. Any change outside that folder does, and then `handover sync` and the results import must be repeated.
4. **Verifiable data and test results from that exact commit:** run `handover sync` first. It re-extracts dependencies, schema, API and the repository facts only when missing or out of date, prints the exact `handover.yaml` snippet for anything it detects but that is not configured, skips the schema (with the reason) when Docker is unavailable, and warns about test results from another commit. `handover extract <dependencies|schema|api>` stays as an advanced single-extractor command. Before the tests, run the project's own pre-test build (a root `pretest`/`pretypecheck` script, or building the internal workspace packages): suites that import unbuilt workspace packages crash and are counted as failures. Then run the project's test suites **through `handover test <nombre> --report <archivo> -- <comando...>`** (for example `handover test backend --report reports/junit.xml -- pnpm test -- --reporter=junit --outputFile=reports/junit.xml`): it refuses a dirty tree, runs the command itself and records the result tied to HEAD with its command, exit code and time, so the provenance is real. Only when the tests cannot be run locally take the CI results for that commit and import them with `handover results import <nombre> <archivo>`; `handover check --final` warns (`result-unverified-provenance`) about imported results. For a suite in a subfolder use `--cwd`, for example `handover test web --cwd apps/web --report reports/junit.xml -- pnpm test -- --reporter=junit --outputFile=reports/junit.xml`; the report path is relative to `--cwd`. After recording, compare the number of test files in the result with the test files in the repository; if they differ, investigate before trusting the result. Never write test counts by hand: use `{{results.<nombre>.*}}` and `[[PRUEBAS]]`. The tests must run on the delivered commit; if they were produced in another checkout, attribute them with `--commit <sha>`.
5. **Deployment manual:** facts from `docker-compose`, `.env.example`, Dockerfiles, migrations and CI. Every command you document must have been run, or be marked `[por confirmar]` with what is missing to verify it. Never present an untested step as tested.
6. **Verification report:** what was verified, how, and with what result. It cites `[[PRUEBAS]]` and `[[HALLAZGOS]]` and is honest about what was not verified.
7. **The recommended documents** the user approved, then the **release notes** (from git, the PRs and the findings).
8. **Delivery certificate, last:** `[[PARTES]]`, `[[ENTREGABLES]]` and `[[HALLAZGOS estado=abierto]]` as observations. Leave the signature date blank for the client unless it was agreed.

For documents that have no skill of their own yet, follow their template and these rules:
- Every fact comes from the repository, the running application or the interview.
- Data from the package is cited with variables and blocks.
- What cannot be verified is marked `[por confirmar]`.

## 4. Check and deliver

Outputs land in `documents/<tipo>/dist/` (`.docx` and `.pdf`). Rebuild the documents after the last change to `findings.yaml` or the results, otherwise `handover check` reports `doc-stale`. `handover sync` writes `data/sbom.spdx.json` and `data/sbom.cdx.json` whenever it extracts dependencies (`handover extract dependencies` writes them only with `--spdx`/`--cyclonedx`): list them in `technicalDeliverables` when they are delivered.

1. Run `handover sync`, `handover build --all`, then `handover check` (use `handover check --brief` for routine checks). Fix every error; each issue with an obvious fix prints it after the message as `→ <command>`. They indicate a real inconsistency: test results from another commit, a fix that is not in the delivered version, an out-of-date document, a non-existent finding.
2. **Run `handover check --layout` after building and visually inspect only the flagged pages, the cover and the TOC** (see "Look at pages" above). It analyzes each `.docx` (and PDF when present with `pdftotext` on PATH) for wide tables, overflowing cell tokens, oversized/tiny images, orphan headings, sparse pages and long split tables. `--layout` only points to pages; it does not approve layout. Always render and inspect the cover, the table of contents, and every page flagged by `--layout` (plus any skipped checks noted in its output).
3. Show the user a summary per document (pages, status), plus the open findings and the remaining `[por confirmar]` items, which are usually data the client still has to provide.
4. When the client provides the missing data, set the documents to `status: final`. Then `handover check --final` must pass with no errors before anything is sent to be signed.
5. Keep previous versions. A correction raises the document version (`documents[].version`) and adds a line to its version history.

## Diagrams

Prefer `flowchart LR` and at most 6 to 8 nodes for long flows; a tall `flowchart TD` takes a full page. Split bigger flows into several diagrams.

## Never

- Claim certification or compliance with a standard. Write "estructura basada en ISO/IEC/IEEE 26514", never "conforme a".
- Write test counts, versions, commits, document codes or finding statuses by hand.
- Put credentials, tokens or real personal data that are not needed in the documents, the recipes or the screenshots.
- Edit the generated `.docx` or PDF by hand.

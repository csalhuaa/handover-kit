---
description: Extracted repository facts (data/facts.json, handover context, blocks): what they are, how to verify them, how to handle uncertain ones
---

# Shared project context and extracted facts

Repetitive repository facts (environment variables, compose services, scripts, migrations, CI jobs, commits since the previous delivery) are extracted once by the kit into `data/facts.json`; you do not re-discover them in every document.

1. **Run `handover context` first** (it extracts the facts if missing and writes `data/context.md`) and reuse its output for every document instead of exploring the repository again. Pass it to the agents that write each document. It is an **index, not a substitute for reading the code**: it says where things are and what the extractors found, nothing more.
2. **Use the blocks instead of transcribing:** `[[VARIABLES]]`, `[[SERVICIOS]]`, `[[MIGRACIONES]]`, `[[SCRIPTS]]`, `[[CAMBIOS]]` insert the tables (see `docs/referencia.md` in the kit for the filters). Your job around them is the part the extractor cannot do: explain what things mean, why, and how to operate them.
3. **Never read `data/*.json` directly** to copy values (they are large and you would paste them by hand): use the blocks and `handover context`.
4. **The extractors only list what is literally written, with its `file:line`.** They never infer meaning, and anything ambiguous (a variable defined in several places with different values, `${X:-d}` or runtime-expanded values, compose `extends`, several compose files in one directory, profiles, duplicate migration numbers, a missing previous commit) is marked `uncertain` and shown as `[por confirmar]` in the blocks; `handover lint` warns with the reason. Values of anything that looks like a secret are never extracted.
5. **Verify before you trust.** Open the source for a sample of the extracted facts: at least the 5 most important ones (for example the main service, the database variables, the migration command, the ports exposed to the public, the last migration) and **every `[por confirmar]` one** (`handover extract facts` lists them with their reasons). Resolve each uncertain one in the text of the document. If an extracted fact does not match the source (wrong value, missing variable, wrong file), do not silently correct the document: report it to the user as a **kit defect** with the file, the line and what the source says, and fix the document text.
6. A heuristic fact (variables read in code, `(heurístico)`) only says that a literal read exists; confirm it is real configuration before documenting it. Re-run `handover extract facts` (or `handover sync`) after the code changes; `handover check` reports facts from another commit than the delivery.

## Documents with no skill of their own

Follow their template and these rules: Every fact comes from the repository, the running application or the interview; Data from the package is cited with variables and blocks; What cannot be verified is marked as `handover guide markers` says: a question for the person, or what is left to verify.

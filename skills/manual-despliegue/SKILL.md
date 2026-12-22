---
name: manual-despliegue
description: Escribe y verifica el manual de despliegue y operación de un sistema (arquitectura, variables, primer despliegue, puesta en marcha, respaldos y restauración, actualización, monitoreo, solución de problemas) a partir del repositorio y ejecutando de verdad cada procedimiento. Úsalo cuando pidan un manual de despliegue, de instalación, de operación o de infraestructura para entregar a un cliente.
---

# Deployment and operations manual

A deployment manual is only worth something if its commands work. You write it from the repository and you **run every procedure you document** on a disposable copy of the delivered commit. What you could not run is marked as such, with the reason; it is never presented as tested.

Part of the delivery package (skill `entrega`): shared data comes from `docs/handover/handover.yaml`; defects you find go to `findings.yaml` (format: `handover guide findings`).

## 1. Prepare

1. `handover new manual-despliegue` creates `documents/manual-despliegue/` with numbered files; each chapter has a `<!-- guía: … -->` comment saying what it needs.
2. Run `handover context` (or reuse the one from `entrega`) as the starting index (an index, not a substitute for reading the code).
3. Read the facts from the repository, not from memory or old docs: compose files, Dockerfiles, `.env.example` and the code's environment validation, migrations, CI/CD, backup and maintenance scripts, README. Old documentation is a hint to check, never a source.
4. The destination, temporary environment and accounts come from `delivery.plan` and its blocks: **one manual, for that destination only** (`handover guide deployment`). Ask only what neither tells: backup retention and location.

**Mobile app without a server:** `new` creates the mobile variant (override: `--variant servidor|movil`). If an unwritten manual has the wrong one, recreate it with the override before writing. What to verify for an APK: `handover guide deployment`.

## 2. Verify on a disposable copy

Work on a clean clone of the delivered commit (`git worktree` or fresh clone; never the user's working copy), with its own compose project name (`docker compose -p <producto>-verificacion …`).

- **Never touch other containers, volumes or networks** on the machine. Before `up`, check `container_name` and published ports in every compose file; remap ports with an auto-loaded `docker-compose.override.yml` using `ports: !override`, kept out of the repo, and record the deviation. Clean up only what you created, at the end: `down -v` on your project only, the override, the `.env`, temporary backups, images and networks you created. Never prune.
- **Start with the env template filling ONLY the required variables**: that is how real defects appear.
- **Windows:** clone with `core.autocrlf=false`; in Git Bash set `MSYS_NO_PATHCONV=1` for `docker exec`.
- **Build from a complete checkout.** A sparse clone breaks image builds; that is your copy's problem. Do not record it as a defect.
- **Generate throwaway secrets** (`openssl rand -hex 32`) and never print them in reports or documents.

Check at least required variables, variable table vs code, first deployment, initial setup, health checks, backup **and restore** (a backup without a tested restore is not verified), update and rollback, TLS, scripts, and keep the evidence (command and key output line) for the verification report. The checklist, what you can verify without Docker, and what cannot be verified locally (write `[por verificar: <what is missing>]`): `handover guide deployment`. Everything you did not execute is marked as `handover guide markers` says. Record risks found by reading, and defects confirmed by running (`verified: { date, method }`), in `findings.yaml`.

## 3. Write

- Insert extracted tables with `[[SERVICIOS]]`, `[[VARIABLES]]` and `[[MIGRACIONES]]` instead of transcribing; your text explains what components do, what non-obvious variables mean and what happens when they are wrong. Filters (`archivo=<path|glob>`, `servicio=`, `requeridas`, `origen=si`) and ambiguous `[por confirmar]` cells: `handover guide deployment`. Verify at least the 5 most important extracted facts; report a mismatch as a kit defect to the user.
- Template structure: architecture and components, requirements, variables, first deployment, start-up and initial data, operation, backups and restore, updates and rollback, monitoring, troubleshooting (symptom, cause, solution), security, references.
- Procedures use the five blocks **Quién / Antes de empezar / Pasos / Resultado / Si algo falla**. Commands in code blocks, exactly as run, with `<placeholders>` only for values that depend on the client's environment.
- The troubleshooting table comes from what actually failed during verification plus the code's documented error messages. Do not invent generic entries.
- Cite package data with variables (`{{product.name}}`, `{{source.commit}}`, `{{docs.manual-usuario.code}}`, `[[CONTACTOS]]`). A literal `{{` is written `\{{`.
- Credentials: say where they are kept and how they are handed over, never what they are. Example values are obviously fictitious.
- Diagrams (deployment in draw.io, release/rollback/backup flow in Mermaid): `handover guide diagrams`.

## 4. Check and deliver

1. `handover lint manual-despliegue`, `handover build manual-despliegue`, and look at the PDF: long commands must not be cut off, tables must fit the page.
2. Tell the user, in a short table, which procedures were verified, which deviate and which remain to be verified, and the defects recorded.
3. The verification evidence goes to the report (`informe-verificacion`), in its deployment and operation section.

## Never

- Present a command you did not run as tested.
- Copy steps from old documentation without running them.
- Stop, remove or prune containers, volumes or networks that you did not create.
- Put real secrets, internal IP addresses of the client or personal data in the manual.

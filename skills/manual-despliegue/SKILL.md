---
name: manual-despliegue
description: Escribe y verifica el manual de despliegue y operación de un sistema (arquitectura, variables, primer despliegue, puesta en marcha, respaldos y restauración, actualización, monitoreo, solución de problemas) a partir del repositorio y ejecutando de verdad cada procedimiento. Úsalo cuando pidan un manual de despliegue, de instalación, de operación o de infraestructura para entregar a un cliente.
---

# Deployment and operations manual

A deployment manual is only worth something if its commands work. You write it from the repository and you **run every procedure you document** on a disposable copy of the delivered commit. What you could not run is marked as such, with the reason; it is never presented as tested.

This skill is part of the delivery package (skill `entrega`). The shared data (product, commit, environments, contacts) comes from `docs/handover/handover.yaml`. Defects you find go to `findings.yaml`.

## 1. Prepare

1. `handover new manual-despliegue` creates `documents/manual-despliegue/` with numbered files (`00-portada.md` … `05-…md`). Each chapter has a `<!-- guía: … -->` comment saying what it needs and where to find it.
2. Run `handover context` (or reuse the one the `entrega` skill already produced) and use it as the starting index: it already lists the compose services, the environment variable counts, the migrations and the scripts, each with `file:line`, so you do not re-explore the repository for them. It is an index, not a substitute for reading the code.
3. Read the facts from the repository, not from memory or old docs: compose files and Dockerfiles, `.env.example` and the environment validation in the code, migrations and the way they run, CI/CD workflows, backup and maintenance scripts, the README and any `docs/` on deployment. Old documentation is a hint to check, never a source.
4. Ask the user only what the repository cannot tell: target platform (VPS, PaaS such as Dokploy or Coolify, Kubernetes, managed services), domain names, who operates the system after delivery, backup retention and where the copies are stored.

## 2. Verify on a disposable copy

Work on a clean clone of the delivered commit (`git worktree` or a fresh clone; never the user's working copy), with its own compose project name (`docker compose -p <producto>-verificacion …`).

- **Never touch other containers, volumes or networks** on the machine. Before `up`, check `container_name` and published ports in every compose file: fixed names and ports break isolation and can collide with the user's containers. Always use `-p <producto>-verificacion`, and remap ports with an auto-loaded `docker-compose.override.yml` using `ports: !override`, kept out of the repo; record the deviation. Clean up only what you created, at the end: `down -v` on your project only, the override, the `.env`, the temporary backups, and the images and external networks you created. Never prune.
- **Start with the env template filling ONLY the required variables** and leave the optional ones as shipped: that is how real defects appear (a default that breaks, a variable the code needs but the template does not mention).
- **Windows:** clone with `core.autocrlf=false` (otherwise scripts get CRLF and fail in containers); in Git Bash set `MSYS_NO_PATHCONV=1` for `docker exec` so paths are not rewritten.
- **Build from a complete checkout.** A partial or sparse clone can break image builds that copy every workspace `package.json`; that is a problem of your copy, not of the manual. Do not record it as a defect.
- **Generate throwaway secrets** (for example `openssl rand -hex 32`) and never print them in reports or documents.

Check, at least, and keep the evidence (command and key output line) for the verification report:

| What | How to prove it |
|---|---|
| Required variables are enforced | Validate the configuration with the unmodified `.env.example` (`docker compose config`): it must fail and name the missing variables. Then with complete values it must pass. |
| Every variable in the table exists and is used | Search each name in the code and the compose files. Variables in the code that the table misses are a defect of the manual. |
| First deployment works as written | Follow chapter 5 literally: images build, data stores become *healthy*, migrations and init jobs exit `0`, services become *healthy*. |
| Initial setup | The first-administrator or seed command works non-interactively as documented, and fails with a clear message when data is missing. |
| Health checks | Every check the manual gives returns what it says. If the system has no real health endpoint and the check relies on, say, a 404 from the framework, document it as such and record a low-severity finding. |
| Backup **and restore** | Make a backup with the documented script; change data (a row, a stored file); restore; prove the data is back. A backup procedure without a tested restore is not verified. |
| Update and rollback | Deploy, then redeploy the same or a previous commit as documented, if it takes a few minutes. |
| Local TLS and presigned URLs | Use `*.localhost` domains. If the reverse proxy issues certificates from its internal CA, trust it in Node clients with `NODE_EXTRA_CA_CERTS`, and use `curl --resolve` or `--connect-to` to reach the names. Test an upload end to end: request the presigned URL, `PUT` the file, then `GET` it back. |
| Scripts run on the operator's machine | Line endings (a `.sh` checked out on Windows with CRLF fails), required tools (`openssl`, `mc`, `psql` inside or outside the containers). |

**Without Docker you can still verify:**

- `docker compose config -q` with and without the environment variables (needs the compose plugin, not the daemon).
- The build commands written in the Dockerfiles, run directly.
- `bash -n <script>` on every shell script.
- `git ls-files --eol` to find scripts with CRLF line endings.

Deployment risks are often found just by reading the compose files and scripts (migrations that are not automated, a service without a healthcheck): record them as findings in `findings.yaml`. Everything you did not execute stays `[por confirmar]`. When you confirm a defect by running it, record it with `verified: { date, method }` (date and the command or procedure that reproduced it).

**Cannot be verified locally**, write `[por confirmar]` with what is missing to verify it: DNS, public TLS certificates, the PaaS user interface, external storage such as S3 or R2, host cron jobs, firewalls, email delivery. When the user gives you access to the real environment, verify these there and remove the marker.

## 3. Write

- **Insert the extracted tables with blocks instead of transcribing them:** `[[SERVICIOS]]` (compose services: image/build, ports, volumes, dependencies, healthcheck, restart), `[[VARIABLES]]` (name, service, required, default, example; filters `servicio=api`, `requeridas`, `origen=si`, `codigo=si`) and `[[MIGRACIONES]]` (files with their literal number). The template already places them. Your writing goes around them: explain what each component does, what the non-obvious variables mean and what happens when they are wrong (the blocks never infer meaning), how migrations are applied and which one is the last. When the repository has alternative compose files (dev vs prod, or several prod variants), add `archivo=<path|glob>` to `[[SERVICIOS]]` and `[[VARIABLES]]` (for example `archivo=infra/prod/docker-compose.yml`) so only the deployed stack is shown; without it the files are merged and cells show `[por confirmar]`. `facts.compose: [globs]` in the manifest limits which compose files the extractor reads at all. Distinguish the variables the operator must set (`Requerida`: Sí / Sin valor por defecto) from the ones compose already fixes.
- **Cells shown as `[por confirmar]` are ambiguous extracted facts** (duplicate values, `${X:-d}`, `extends`, several compose files, profiles, duplicate migration numbers); `handover lint` lists the reason for each one. Resolve them against the file (`origen=si` gives `file:line`) while you verify, then say the real value in the text next to the table. Verify a sample of the extracted facts against the source (at least the 5 most important ones: main services, database variables, ports exposed, migration command, last migration); if one does not match the source, report it to the user as a kit defect.
- Template structure: architecture and components with their ports and data stores; requirements; variables (the table comes from `[[VARIABLES]]`; you add purpose and secret yes/no for the ones that are not obvious); first deployment; start-up and initial data; operation (start and stop, logs, health checks); backups and restore; updates and rollback; monitoring; troubleshooting table (symptom, cause, solution); security; references.
- Procedures use the five blocks **Quién / Antes de empezar / Pasos / Resultado / Si algo falla**. Commands in code blocks, exactly as they were run, with `<placeholders>` only for values that depend on the client's environment (domain, server path).
- The troubleshooting table comes from what actually failed during the verification, plus the documented error messages of the code. Do not invent generic entries.
- Data from the package is cited with variables: `{{product.name}}`, `{{source.commit}}`, `{{docs.manual-usuario.code}}`, `[[CONTACTOS]]`. The delivered commit is the one the manual was verified on.
- A literal `{{` in the text (for example in `docker ps --format '{{.Names}}'`) is written `\{{`. Inside a fenced block with info string `text vars` the `{{...}}` variables are resolved, which is useful for commands that cite `{{source.commit}}`.
- Credentials: say where they are kept and how they are handed over, never what they are. Example values are obviously fictitious.

## 4. Check and deliver

1. `handover lint manual-despliegue`, `handover build manual-despliegue`, and look at the PDF: long commands must not be cut off, and tables must fit the page.
2. Tell the user, in a short table, which procedures were verified, which deviate and which remain `[por confirmar]`, and the defects you recorded in `findings.yaml`.
3. The verification evidence goes to the functional verification report (`informe-verificacion`), in its section on deployment and operation.

## Diagrams

For this manual: a deployment diagram (hosts, containers, ports, networks, external services) belongs in draw.io; the release and rollback procedure, the startup order and the backup flow belong in Mermaid.

A diagram source lives next to the document (`documents/<type>/diagramas/<name>.mmd` or `.drawio`) and is referenced like an image: `![Deployment architecture](diagramas/arquitectura.drawio)`. `handover build` renders it to `<name>.<ext>.png` plus a `.png.json` sidecar with the hash of the source; a PNG whose hash matches is reused, so people without the tools can still build. Always run `handover diagrams` after writing or changing one, look at the PNG, and **commit the PNG and the `.png.json`** together with the source.

- **Mermaid (`.mmd`)** for flows, sequences, states and entity-relationship diagrams. Text only, renders anywhere the kit runs (Playwright Chromium). Keep to about 15 nodes; split bigger ones. Start with `flowchart LR` or `flowchart TD`, `sequenceDiagram`, `stateDiagram-v2` or `erDiagram`. Quote labels that contain parentheses or punctuation (`A["Cola (Redis)"]`). Do not set colors or fonts: the theme comes from the brand.
- **draw.io (`.drawio`)** for architecture and deployment diagrams that need cloud icons or free layout. Rendering needs draw.io desktop on the machine (`handover doctor` tells); without it the build uses the committed PNG and `check` flags it when stale.

A `.drawio` file is mxGraph XML. Minimal valid skeleton (ids `0` and `1` are mandatory; every shape has `vertex="1"`, every arrow `edge="1"` with `source` and `target`):

```xml
<mxfile host="app.diagrams.net">
  <diagram id="arq" name="Arquitectura">
    <mxGraphModel dx="1000" dy="600" grid="1" gridSize="10" page="1" pageWidth="850" pageHeight="1100">
      <root>
        <mxCell id="0"/>
        <mxCell id="1" parent="0"/>
        <mxCell id="web" value="Web app" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#EAF0F7;strokeColor=#1F3A5F;" vertex="1" parent="1">
          <mxGeometry x="40" y="40" width="140" height="70" as="geometry"/>
        </mxCell>
        <mxCell id="db" value="PostgreSQL" style="shape=cylinder3;whiteSpace=wrap;html=1;fillColor=#fff2cc;strokeColor=#d6b656;" vertex="1" parent="1">
          <mxGeometry x="280" y="30" width="90" height="90" as="geometry"/>
        </mxCell>
        <mxCell id="e1" value="SQL" style="edgeStyle=orthogonalEdgeStyle;html=1;endArrow=block;" edge="1" parent="1" source="web" target="db">
          <mxGeometry relative="1" as="geometry"/>
        </mxCell>
      </root>
    </mxGraphModel>
  </diagram>
</mxfile>
```

Use draw.io's own shape libraries for icons: `shape=mxgraph.aws4.*` (AWS), `shape=mxgraph.azure.*` / `mxgraph.azure2.*` (Azure), `mxgraph.gcp2.*` (Google Cloud), plus the basic shapes (`rounded=1`, `shape=cylinder3` for databases, `shape=umlActor`). Use one palette (the brand color for the system's own components, one neutral and one accent for external ones), `fontSize=14` or more, left-to-right flow, labels on every arrow, no overlapping lines. If unsure of an icon's exact shape name, use a labeled rounded box instead of inventing a name.

## Never

- Present a command you did not run as tested.
- Copy steps from old documentation without running them.
- Stop, remove or prune containers, volumes or networks that you did not create.
- Put real secrets, internal IP addresses of the client or personal data in the manual.

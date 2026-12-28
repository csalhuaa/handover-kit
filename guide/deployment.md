---
description: Deployment manual verification checklist (what to prove and how, without Docker, what cannot be verified) and how to use the extracted blocks and template syntax
---

# Verifying and writing the deployment manual

## One manual, one destination

Write for `delivery.plan.destination` only (`handover guide plan`):

- No mixed steps: another platform (the temporary one included) gets at most the short section 1.5, never steps inside the deployment chapters.
- A configuration file the destination needs (compose override, proxy config, env template) belongs in the product repository as a fix the person approves: record a finding. Do not paste it for the operator to create.
- What you did not run on the real server is marked as not verified there, even if it worked on your copy.
- A finding that prevents deploying to that destination is `blocker`.

## Checks to run and evidence to keep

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

Deployment risks are often found just by reading the compose files and scripts (migrations that are not automated, a service without a healthcheck): record them as findings in `findings.yaml` (`handover guide findings`). What you did not execute is marked as `handover guide markers` says. When you confirm a defect by running it, record it with `verified: { date, method }` (date and the command or procedure that reproduced it).

**Cannot be verified locally** (write what `handover guide markers` says for what nobody ran; one marker per section is enough when everything in it depends on the same server): DNS, public TLS certificates, the PaaS user interface, external storage such as S3 or R2, host cron jobs, firewalls, email delivery. When the user gives you access to the real environment, verify these there and remove the marker.

## Mobile app without a server

`handover new manual-despliegue` creates the mobile variant when the product has an Android app and no server in the repository; `--variant servidor|movil` overrides it. If a manual nobody wrote uses the wrong variant, run the command again with the override before writing (it refuses when the manual has text of its own).

It has no compose blocks. Verify, on a clean copy of the delivered commit, and keep the command and key output:

| What | How to prove it |
|---|---|
| The release builds | The documented command, from a clean checkout with only the documented configuration values. |
| The APK is the delivered one | `aapt dump badging <apk>` (package name, `versionCode`, `versionName`, minimum and target SDK). |
| It is signed with the release key | `apksigner verify --print-certs <apk>`: not the debug certificate, and the fingerprint registered in the external services. |
| It is not a debug build | No `application-debuggable` in the badging output. |
| Clean install and update | `adb install <apk>` on an empty device, then `adb install -r` over the previous version with data in it. |
| Smoke test | Run it on the installed release APK against the real services. |

Never write the values of keys or passwords. Store publication, key custody and account owners usually only the person knows: ask them.

## Blocks and facts

- **Insert the extracted tables with blocks instead of transcribing them:** `[[SERVICIOS]]` (compose services: image/build, ports, volumes, dependencies, healthcheck, restart), `[[VARIABLES]]` (name, service, required, default, example; filters `servicio=api`, `requeridas`, `origen=si`, `codigo=si`) and `[[MIGRACIONES]]` (files with their literal number). The template already places them. Your writing goes around them: explain what each component does, what the non-obvious variables mean and what happens when they are wrong (the blocks never infer meaning), how migrations are applied and which one is the last. When the repository has alternative compose files (dev vs prod, or several prod variants), add `archivo=<path|glob>` to `[[SERVICIOS]]` and `[[VARIABLES]]` (for example `archivo=infra/prod/docker-compose.yml`) so only the deployed stack is shown; without it the files are merged and cells show `[por confirmar]`. `facts.compose: [globs]` in the manifest limits which compose files the extractor reads at all. Distinguish the variables the operator must set (`Requerida`: Sí / Sin valor por defecto) from the ones compose already fixes.

- **Cells shown as `[por confirmar]` are ambiguous extracted facts** (duplicate values, `${X:-d}`, `extends`, several compose files, profiles, duplicate migration numbers); `handover lint` lists the reason for each one. Resolve them against the file (`origen=si` gives `file:line`) while you verify, then say the real value in the text next to the table. Verify a sample of the extracted facts against the source (at least the 5 most important ones: main services, database variables, ports exposed, migration command, last migration); if one does not match the source, report it to the user as a kit defect.

- A literal `{{` in the text (for example in `docker ps --format '{{.Names}}'`) is written `\{{`. Inside a fenced block with info string `text vars` the `{{...}}` variables are resolved, which is useful for commands that cite `{{source.commit}}`.

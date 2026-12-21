---
description: Optional system tools (Word/LibreOffice, Chromium, draw.io, adb, Docker), what each one is for, how to point to it and the rules for installing them
---

# Optional tools

Run `handover doctor`. Only Node 22+ and git are required. Everything else is optional and depends on what this delivery uses:

| Tool | Needed only for | Without it |
|---|---|---|
| Microsoft Word or LibreOffice | PDFs (Word or LibreOffice with Python-UNO update the table of contents) | Only the .docx is produced; `check --final` asks for PDFs unless `pdf.engine: none` |
| Chromium (`npx playwright install chromium`) | Screenshots (`recapture`) and Mermaid diagrams | Those two features report what is missing |
| draw.io desktop | Re-rendering `.drawio` diagrams | The committed rendered PNG is used |
| `adb` (Android SDK platform-tools) | Screenshots of Android apps (`platform: 'android'` recipes) | Android captures cannot be taken; `doctor` shows the detected path and connected devices |
| Docker | Only `schema.engine: docker`, `schema.engine: mysql` without `urlEnv`, or `pdf.engine: docker` | Not needed: the PostgreSQL schema is extracted with PGlite |

If a tool is installed but not found, point to it instead of reinstalling: `HANDOVER_DRAWIO` / `tools.drawio` (draw.io), `HANDOVER_SOFFICE` / `tools.soffice` (LibreOffice), `HANDOVER_ADB` / `app.android.adb` (adb) in `handover.yaml`; the environment variable wins. `handover doctor` prints the install command per OS and where each tool was found.

**Never install system tools on your own.** Once the documents are chosen, tell the user which missing tools those documents need, what each one is for and the command to install it, and install only what they approve. If they decline, continue: say what will be missing from the result (for example "PDFs will not be generated") and record it as `[por confirmar]` in the final summary.

Installing the kit itself: if `handover --version` is missing, ask before installing it (`npm i -g github:csalhuaa/handover-kit#dist`; the repository is private, so the user needs access and git credentials), or run it without installing with `npx -y github:csalhuaa/handover-kit#dist <command>`.

# Handover MCP (`handover-mcp`)

> **Deterministic Model Context Protocol (MCP) server for automated, formal software handover documentation conforming to ISO/IEC/IEEE 26514 and ISO/IEC 29110.**

---

## 1. Overview & Architectural Philosophy

When software projects are delivered or handed over, documentation is frequently obsolete, incomplete, or casually drafted without structural rigor. `handover-mcp` bridges the gap between modern AI coding agents and formal delivery standards:

1. **Zero Internal AI SDKs (100% Deterministic Engine)**:
   The server contains zero LLM dependencies or AI API calls. The IDE coding agent (Claude Code, Cursor, Antigravity) analyzes the codebase and extracts technical facts. The server enforces schemas, runs strict quality linters, manages visual captures, and compiles production-ready PDFs.
2. **ISO 26514 Quality Linter & Secret Scanner**:
   Rejects vague placeholders (`"etc."`, `"fill in the details"`, `"as applicable"`) and actively scans for exposed plaintext credentials (OpenAI/Anthropic keys, AWS Access IDs, JWTs, plain passwords).
3. **Assisted Visual Verification (Playwright HUD)**:
   Injects a persistent, non-intrusive HUD into web browsers to guide human developers through capturing real application workflows. Supports selector detection, sensitive data blur/redaction, and non-destructive badge stamping.
4. **Official Deliverable Suite**:
   Generates a formal, printable deliverable package:
   - `01_Acta_Conformidad_Entrega.pdf`: Legal handover certificate with deliverable checklist and SHA-256 verification.
   - `02_Runbook_Despliegue_Operacion.pdf`: Architecture diagram, environment variable catalog, deployment steps, and rollback procedures.
   - `03_Manual_Usuario_ISO26514.pdf`: End-user manual separated by user roles with composite forms, numbered pins, and troubleshooting guides.
   - `driverjs-tours.json`: Production-ready interactive in-app guided tours for web applications.

---

## 2. Architecture & Data Flow

```mermaid
flowchart TD
    subgraph IDE_Agent["IDE Coding Agent (Claude Code / Antigravity / Cursor)"]
        Scanner["Source Code Analysis & Reverse Engineering"]
        Prompt["extract_and_document_project Prompt"]
    end

    subgraph MCP_Server["handover-mcp (Stdio Server)"]
        Init["handover_init_project"]
        Deploy["handover_set_deployment"]
        Upsert["handover_upsert_workflow"]
        Linter["ISO 26514 Linter & Secret Scanner"]
        Storage["Atomic Storage with File Locking"]
    end

    subgraph Capture_Engine["Capture Engine & CLI"]
        CLI["handover capture (CLI Runner)"]
        HUD["Playwright HUD (Web) / ADB (Android)"]
        Badge["Sharp Badge Stamper (Non-Destructive)"]
    end

    subgraph Compiler["Compilation Engine"]
        Renderer["Playwright Headless + Handlebars"]
        PDFs["01_Acta / 02_Runbook / 03_Manual"]
        Tours["Driver.js Guided Tour JSON"]
    end

    Scanner -->|Call Tools| MCP_Server
    Upsert --> Linter
    Linter -->|Validate| Storage
    Init --> Storage
    Deploy --> Storage
    Storage -->|.handover/handover.json| CLI
    CLI --> HUD
    HUD --> Badge
    Badge -->|.handover/screenshots/| Storage
    Storage --> Renderer
    Renderer --> PDFs
    Renderer --> Tours
```

---

## 3. Installation & Requirements

### Prerequisites
- **Node.js**: `>= 22.0.0`
- **Package Manager**: `pnpm` `>= 10.0.0`
- **Playwright Chromium**: Automatically installed via `pnpm dlx playwright install chromium`

### Install Dependencies
```bash
# Clone repository
git clone https://github.com/Gentleman-Programming/handover-mcp.git
cd handover-mcp

# Install with pnpm
pnpm install

# Build distribution bundle
pnpm run build

# Run test suite
pnpm test
```

---

## 4. MCP Server Configuration

To connect `handover-mcp` to your MCP client, add it to your configuration file:

### Claude Desktop (`claude_desktop_config.json`)
```json
{
  "mcpServers": {
    "handover": {
      "command": "node",
      "args": [
        "D:/kit/dist/index.js"
      ]
    }
  }
}
```

### Claude Code (`~/.claude.json`) / Antigravity
```json
{
  "mcpServers": {
    "handover": {
      "command": "pnpm",
      "args": ["--prefix", "D:/kit", "dev"]
    }
  }
}
```

---

## 5. Tools Reference

The server exposes 5 deterministic tools:

| Tool Name | Purpose | Key Inputs |
| :--- | :--- | :--- |
| `handover_init_project` | Initializes the `.handover/` directory, project metadata, roles, and acceptance certificate. | `projectRoot`, `project`, `roles`, `acceptance?` |
| `handover_set_deployment` | Registers technical prerequisites, environment variables, deployment steps, and smoke tests. | `projectRoot`, `deployment` |
| `handover_upsert_workflow` | Registers or updates a business workflow. Runs the ISO quality linter and preserves captures via content fingerprinting. | `projectRoot`, `workflow` |
| `handover_capture_session` | Queries pending captures or coordinates interactive sessions. Recommends CLI commands to prevent client timeouts. | `projectRoot`, `mode`, `filterRoleId?`, `filterWorkflowId?`, `forceRecapture?` |
| `handover_compile_deliverables` | Compiles the deliverable PDFs and Driver.js tour. Enforces strict completeness or compiles in draft mode. | `projectRoot`, `allowPendingPlaceholders?` |

---

## 6. Interactive Visual HUD & CLI Runner

Interactive visual captures can take several minutes. To prevent timeouts in MCP clients (Claude Code, Cursor, Antigravity), the server provides a dedicated, decoupled CLI:

```bash
# Capture all pending workflows across all roles
pnpm run capture -- --projectRoot "/path/to/project"

# Filter by role or specific workflow
node dist/cli.js capture --projectRoot "." --role "admin" --workflow "wf-create-user"

# Force recapture of already captured steps
node dist/cli.js capture --projectRoot "." --force
```

### HUD Features
- **SPA Resilience**: Uses `page.addInitScript()` to persist across client-side router transitions.
- **Progress Tracking**: Displays current step progress (e.g. `Step 3 of 12`), active role, and instruction hint.
- **Skip & Capture**: Allows developers to skip steps or trigger high-resolution screenshots.
- **Non-Destructive Annotation**: Preserves clean original screenshots (`raw/`) and composites badge pins separately (`annotated/`).

---

## 7. ISO Quality Standards & Secret Scanner

Every workflow is evaluated by `runIsoQualityLinter()` before being accepted into the state file:

| Violation Code | Rule Name | Description |
| :--- | :--- | :--- |
| `ISO-LINT-01` | Ban Vague Terminology | Prohibits `"etc."`. All elements and fields must be explicitly enumerated. |
| `ISO-LINT-02` | Ban Generic Phrasing | Prohibits phrases like `"fill in the data"` or `"complete the fields"`. Specific labels are required. |
| `ISO-LINT-03` | Ban Ambiguous Logic | Prohibits `"as applicable"` or `"as needed"`. Exact business logic conditions must be specified. |
| `ISO-LINT-04` | Sequential Step Order | Workflow step orders must be strictly consecutive (`1, 2, 3...`). |
| `ISO-LINT-05` | Sequential Badge Numbers | Callout badge pins must start at `1` and increment consecutively. |
| `ISO-LINT-06` | Mandatory Troubleshooting | Profiles `ISO_26514_MEDIUM` and `COMPLEX` require at least one code-derived troubleshooting entry. |
| `ISO-LINT-07` | API Key / Token Leak | Detects and blocks OpenAI (`sk-...`), AWS (`AKIA...`), and JWT tokens in instructions and example values. |
| `ISO-LINT-08` | Plaintext Credential Leak | Detects and blocks password literals and bearer credentials in plain text. |

---

## 8. Storage Structure (`.handover/`)

When initialized in a project repository, `handover-mcp` creates a self-contained `.handover/` directory:

```text
<project-root>/
├── .handover/
│   ├── .gitignore             # Automatically ignores auth session tokens
│   ├── handover.json          # Atomic state file (locked with proper-lockfile)
│   ├── auth/                  # Stored browser session states (roleId.json)
│   ├── screenshots/
│   │   ├── raw/               # Unmodified high-DPI screenshots
│   │   └── annotated/         # Screenshots with stamped circular pins
│   └── dist/                  # Compiled output deliverables
│       ├── 01_Acta_Conformidad_Entrega.pdf
│       ├── 02_Runbook_Despliegue_Operacion.pdf
│       ├── 03_Manual_Usuario_ISO26514.pdf
│       └── driverjs-tours.json
```

---

## 9. Development & Verification

```bash
# Typecheck TypeScript definitions
pnpm run typecheck

# Run test suite with Vitest (19 tests)
pnpm test

# Build production bundle with tsup
pnpm run build
```

---

## 10. License

MIT © 2026 Gentleman Programming. Structured in accordance with ISO/IEC/IEEE 26514 and ISO/IEC 29110 standards.

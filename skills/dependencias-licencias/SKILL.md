---
name: dependencias-licencias
description: Prepara el inventario de dependencias y licencias de un software (resumen por licencia, dependencias directas con su propósito, licencias que exigen atención, obligaciones de atribución) y los SBOM en SPDX y CycloneDX, extraídos del commit entregado. Úsalo cuando pidan un inventario de licencias, un SBOM, cumplimiento de licencias de terceros o la lista de dependencias para un cliente.
---

# Dependencies and licenses inventory

The client needs to know what third-party software they receive and under which conditions they can use it, modify it and sell it. The machine extracts the list; you explain it. This document is technical information, never legal advice.

It is part of the delivery package (skill `entrega`).

## 1. Extract

Node projects are read from their lockfile. **Any other ecosystem goes through an SBOM** (CycloneDX or SPDX, JSON): see "Other ecosystems" below.

1. Check out the delivered commit with the dependencies installed. The licenses are read from each installed package, so without the installation they come out as `NOASSERTION`. Use the project's own command, for example `pnpm install --frozen-lockfile`.
2. If a part of the repository is not delivered or not analyzed (for example a mobile app outside the scope), exclude it in `handover.yaml` with `dependencies.exclude`, and say so in the document.
3. `handover sync` (writes `data/dependencies.json`, `data/sbom.spdx.json` and `data/sbom.cdx.json`). Both SBOM files are delivered along with the document, and are listed among the technical deliverables of the acta.

### Other ecosystems (SBOM)

For Gradle/Android, Maven, Python, Go, .NET, Rust and so on, generate an SBOM from the delivered commit and import it with `dependencies.sbom: <path>` (plus `dependencies.sbomCommand` if `handover sync` should regenerate it) or `handover extract dependencies --from <file>`. Generators, paths, Gradle init script, `NOASSERTION` from the SBOM: `handover guide sbom`. Any generator that has to be installed is a system tool: **ask the user before installing it**; keep the SBOM in an ignored directory (`build/`, `target/`); never guess a license.

## 2. Explain

- In `notes/dependencies.yaml`, write the **purpose** of every direct production dependency in a short line ("PostgreSQL driver", "PDF generation"). Take it from where the code uses the package, not from the package's description. Keys may be `name` or `name@version` (use the latter when two versions of the same package are direct dependencies). When a license could not be read (`NOASSERTION`), see section 2.1.
- **Licenses that require attention** (strong copyleft and SSPL-1.0 by default; the list is in `dependencies.attention`). The `[[DEPENDENCIAS licencias=A,B,...]]` block of section 4 does not read that setting: it shows only the licenses listed in the block itself, matching the legacy forms too (`GPL-3.0` and `GPL-3.0-only`/`-or-later`, same for GPL-2.0 and AGPL-3.0) and any identifier inside an SPDX expression. If you customize `dependencies.attention`, update the block's list to the same one. For each one: for each one, find how it is used (linked, a separate tool, development only) and write the justification in `exceptions`. If it cannot be justified, record it in `findings.yaml` (`handover guide findings`) and tell the user. It is a decision for the client, not for you.

### 2.1 Licenses that could not be read (`NOASSERTION`)

A pattern for the vendor plus exact or narrower keys for packages with another license: `licenses: { "com.acme.*": { license: "Apache-2.0", source: "<url>" } }` (`@acme/*` for npm scopes). Exact keys (`name@version`, then `name`) win, then the longest pattern. A pattern never replaces a license that was read.

- First try the package's POM in its public repository, without credentials; then the `LICENSE` file of the vendor's repository at that version's tag, or the terms page (`handover guide sbom`). Never guess it.
- Proprietary terms: `LicenseRef-<Vendor>-<name>`, with the URL.
- If the terms oblige the client (active account, payment, attribution), record a finding in `findings.yaml`.

## 3. Write and check

1. `handover new dependencias-licencias`. The tables come from `[[DEPENDENCIAS resumen]]` and `[[DEPENDENCIAS directas]]`. Your prose is limited to:
   - the method;
   - the obligations: keep notices, attribute fonts and assets, distribute the license texts;
   - the observations on licenses that require attention.
2. `handover check`:
   - the extraction comes from the delivered commit without uncommitted changes;
   - no direct dependency is left without a purpose;
   - no license that requires attention is left without a justification.
3. Look at the PDF. Long package names must not break the tables.

## Never

- Present the inventory as a legal opinion, or state that the software "complies" with a license.
- Guess or "fix" a license by hand in the document; correct the notes and extract again.
- Leave out dependencies because they are many: the full list is in the SBOM, and the document summarizes it.

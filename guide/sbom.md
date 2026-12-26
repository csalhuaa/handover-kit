---
description: Dependencies of non-Node stacks (Gradle/Android, Maven, Python, Go, .NET, Rust): SBOM generators, configuration and NOASSERTION licenses
---

# Dependencies from an SBOM (non-Node stacks)

**Non-Node stacks (Gradle/Android, Maven, Python, Go, .NET, Rust...):** dependencies come from a CycloneDX or SPDX SBOM in JSON, not from a lockfile. Generate one from the delivered commit and import it:

1. `handover init` (hints) or `handover extract dependencies` (when there is no lockfile or SBOM) print the generator and the expected output for each build system found. Typical ones: Gradle `./gradlew --no-daemon --init-script <path>/cyclonedx-init.gradle cyclonedxBom` (the script ships with the kit in `scripts/cyclonedx-init.gradle`, modifies nothing in the project, needs Gradle 8.4+; output `build/reports/cyclonedx/bom.json`), Maven `mvn org.cyclonedx:cyclonedx-maven-plugin:makeAggregateBom` (`target/bom.json`), Python `cyclonedx-py`, Go `cyclonedx-gomod`, .NET `dotnet-CycloneDX`, Rust `cargo-cyclonedx`; generic: `cdxgen` or `syft`.
2. Prefer the Gradle init script: it changes nothing in the project and counts only release runtime/compile classpaths as production (ksp, kapt, lint, debug and test are dev). Any generator that has to be installed is a system tool: **ask the user before installing it**.
3. Keep the SBOM in an ignored directory (`build/`, `target/`) so the git tree stays clean.
4. Configure `dependencies.sbom: <path>` in `handover.yaml` (one path or a list; relative to the repository), plus `dependencies.sbomCommand` (a string, or an argv list; `{kit}` is replaced by the installed package folder and `gradlew` picks `gradlew.bat` or `./gradlew` by platform, e.g. `["gradlew", "--no-daemon", "--init-script", "{kit}/scripts/cyclonedx-init.gradle", "cyclonedxBom"]`) if `handover sync` should regenerate it. One-off alternative: `handover extract dependencies --from <file> --spdx <package>/data/sbom.spdx.json --cyclonedx <package>/data/sbom.cdx.json`.
5. The licenses come from the SBOM itself. Dependencies that arrive only through test configurations (`testImplementation`, `androidTestImplementation`) are classified as development ones.
6. **`NOASSERTION` from the SBOM:** it usually means a POM could not be reached (for example a private Maven repository). Resolve it by vendor (next section) and never guess it.

## Licenses that could not be read

1. First download the package's POM from its public repository **without credentials** (`curl https://<repository>/<group as folders>/<artifact>/<version>/<artifact>-<version>.pom`) and read `<licenses>`. A 401 in the build may come from a wrong credential that is being sent; that is then a finding of its own.
2. Without a POM or without a license in it: the `LICENSE` file in the vendor's official repository at the tag of the delivered version, or the vendor's terms page. If the POM and the `LICENSE` disagree, record the `LICENSE` at the version tag and note the difference.
3. Record it in `notes/dependencies.yaml`: a pattern for the vendor (`*` matches any run of characters) plus exact or narrower keys for the packages with a different license:

```yaml
licenses:
  "com.acme.*": { license: "LicenseRef-Acme-Terms", source: "https://acme.example/terms" }
  "@acme/*": { license: "MIT", source: "https://git.example/acme/ui/blob/v3.1.0/LICENSE" }
  "com.acme.ui:icons": { license: "Apache-2.0", source: "https://git.example/acme/icons/blob/v1.0.0/LICENSE" }
```

4. Keys win in this order: `name@version`, `name`, then the longest matching pattern. A pattern only fills packages whose license was not read; it never replaces one that was.
5. Proprietary terms are recorded as `LicenseRef-<Vendor>-<name>` with the URL of the terms.
6. If the terms oblige the client to something (an active account, payment, attribution), record it as a finding in `findings.yaml` (`handover guide findings`) and tell the user. It is information, not legal advice.

`handover sync` and `handover build` copy the recorded licenses into `data/sbom.spdx.json` and `data/sbom.cdx.json`. When they are delivered, list both in `delivery.technicalDeliverables`.

Details of the document: skill `dependencias-licencias`.

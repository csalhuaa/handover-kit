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
6. **`NOASSERTION` from the SBOM:** it usually means a POM could not be reached (for example a private Maven repository). Resolve each one by hand from the package's source or repository, write what you found and where in the notes, and never guess it.

Details of the document: skill `dependencias-licencias`.

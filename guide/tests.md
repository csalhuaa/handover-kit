---
description: Recording test results on the delivered commit (handover test, results import, --cwd, provenance) and committing the docs separately
---

# Test results and sync on the delivered commit

- **Install the project's dependencies first** (`pnpm install`, `npm ci` or `yarn install`) and then run `handover sync`: without `node_modules` every license comes out as NOASSERTION.
- Committing the documentation itself (`docs/handover/`) separately is fine: commits that only touch `docs/handover` do not invalidate the extracted data or the imported results. Any change outside that folder does, and then `handover sync` and the results import must be repeated.

**Verifiable data and test results from that exact commit:** run `handover sync` first. It re-extracts dependencies, schema, API and the repository facts only when missing or out of date, prints the exact `handover.yaml` snippet for anything it detects but that is not configured, skips the schema (with the reason) when Docker is unavailable, and warns about test results from another commit. `handover extract <dependencies|schema|api>` stays as an advanced single-extractor command.

Before the tests, run the project's own pre-test build (a root `pretest`/`pretypecheck` script, or building the internal workspace packages): suites that import unbuilt workspace packages crash and are counted as failures. Then run the project's test suites **through `handover test <nombre> --report <archivo> -- <comando...>`** (for example `handover test backend --report reports/junit.xml -- pnpm exec vitest run --reporter=junit --outputFile=reports/junit.xml`): it refuses a dirty tree, runs the command itself and records the result tied to HEAD with its command, exit code and time, so the provenance is real. Call the runner directly (`pnpm exec vitest run ...`; for jest `pnpm exec jest --json --outputFile=reports/jest.json`, or jest-junit): with `pnpm test -- <args>` the extra arguments may never reach the runner (pnpm 11), the command exits 0 and no report is written. `handover test` fails when the report is missing or older than the run.

Only when the tests cannot be run locally take the CI results for that commit and import them with `handover results import <nombre> <archivo>`; `handover check --final` warns (`result-unverified-provenance`) about imported results. For a suite in a subfolder use `--cwd`, for example `handover test web --cwd apps/web --report reports/junit.xml -- pnpm exec vitest run --reporter=junit --outputFile=reports/junit.xml`; the report path is relative to `--cwd`.

After recording, compare the number of test files in the result with the test files in the repository; if they differ, investigate before trusting the result. Never write test counts by hand: use `{{results.<nombre>.*}}` and `[[PRUEBAS]]`. The tests must run on the delivered commit; if they were produced in another checkout, attribute them with `handover results import … --commit <sha>` (`handover test` always records HEAD).

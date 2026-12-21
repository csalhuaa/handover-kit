---
description: Map of the verification report chapters to the information items of ISO/IEC/IEEE 29119-3 test completion report
---

# Structure of the verification report

The template follows the information items of a test completion report in ISO/IEC/IEEE 29119-3. Say "structure based on ISO/IEC/IEEE 29119-3"; never claim conformance. Map of items to chapters:

| Item | Chapter in the template |
|---|---|
| Scope and test basis | 1 (version, scope, test basis, exclusions) |
| Summary of testing performed | 2 (environment, strategy, grading criteria) |
| Deviations from the plan | 3 |
| Test measures and completion evaluation (coverage, security, non-functional, deployment) | 4, with `[[PRUEBAS]]` and `{{results.*}}` |
| Factors that blocked or limited progress | 5 |
| Open incidents | 6, with `[[HALLAZGOS estado=todos]]` |
| Residual risks and what was not verified | 7 |
| Test deliverables and reusable assets | 8 |
| Lessons learned | 9 |
| Recommendation for acceptance | 10 |

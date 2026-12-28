---
description: Protocol for the person's answers and comments in review.yaml (handover review list / resolve)
---

# Answers and comments from the person (review.yaml)

The person can answer pending questions and leave comments in the local interface (`handover ui`); they are stored in `docs/handover/review.yaml`.

1. **Before editing a document**, run `handover review list --open`. Each open item has a target (`file:line`), the question and the person's reply.
2. Apply the reply in the document text (the question is the item's text; it can be in several documents: replace the whole marker, brackets included, in all of them. `resolve` refuses while one is left). If the targeted text changed since the note was written (`outdated`), re-read the passage before applying it.
3. An answer to a question printed by a kit block (destination, support, acceptance…) or by a missing delivery datum goes into `handover.yaml` (`handover guide plan`), not into the text. A note saying the destination changed asks you to revise that whole document.
4. Two answers are not the datum itself. "No aplica": remove the statement or the row, or write that it does not apply. "Lo define el cliente": write who defines it and when ("La define {{client.organization}} antes de la puesta en marcha"), with no marker.
5. Close it with `handover review resolve <id> --note "<what changed, file>"`. `handover check` warns about open items, and `check --final` fails on them.
6. **Decisions about findings** are items with a `finding` id. "the person approved that the agent fixes it": fix it in the product code, run the project's tests, commit without pushing, set `status: fixed` with `fix.commit` in findings.yaml, `resolve` the item, then `handover set-commit` and rebuild. "the person fixes it": leave the code alone. An open finding without an approval must not be changed in the code.
7. The person may only be looking at the interface: anything that needs them goes into the package (a finding for a product decision, `[por confirmar: ¿…?]` for a datum), never only in the chat; in the chat, list where it is. Their silence is never approval to deliver.
8. Never edit review.yaml by hand except through these commands, and never answer on the person's behalf.

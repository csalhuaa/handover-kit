---
description: Protocol for the person's answers and comments in review.yaml (handover review list / resolve)
---

# Answers and comments from the person (review.yaml)

The person can answer pending questions and leave comments in the local interface (`handover ui`); they are stored in `docs/handover/review.yaml`.

1. **Before editing a document**, run `handover review list --open`. Each open item has a target (`file:line`), the question and the person's reply.
2. Apply the reply in the document text (the question is the item's text; it can be in several documents: replace the whole marker, brackets included, in all of them. `resolve` refuses while one is left). If the targeted text changed since the note was written (`outdated`), re-read the passage before applying it.
3. Two answers are not the datum itself. "No aplica": remove the statement or the row, or write that it does not apply. "Lo define el cliente": write who defines it and when ("La define {{client.organization}} antes de la puesta en marcha"), with no marker.
4. Close it with `handover review resolve <id> --note "<what changed, file>"`. `handover check` warns about open items, and `check --final` fails on them.
5. Never edit review.yaml by hand except through these commands, and never answer on the person's behalf.

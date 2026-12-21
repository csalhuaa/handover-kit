---
description: Protocol for the person's answers and comments in review.yaml (handover review list / resolve)
---

# Answers and comments from the person (review.yaml)

The person can answer pending questions and leave comments in the local interface (`handover ui`); they are stored in `docs/handover/review.yaml`.

1. **Before editing a document**, run `handover review list --open`. Each open item has a target (`file:line`), the question and the person's reply.
2. Apply the reply in the document text (resolve the `[por confirmar]` it answers, everywhere it applies). If the targeted text changed since the note was written (`outdated`), re-read the passage before applying it.
3. Close it with `handover review resolve <id> --note "<what changed, file>"`. `handover check` warns about open items, and `check --final` fails on them.
4. Never edit review.yaml by hand except through these commands, and never answer on the person's behalf.

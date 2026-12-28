---
description: Updating an existing user manual (recapture, code changes since the last version, migrating an old manual)
---

# Updating an existing user manual


1. Run `handover recapture` and review the screenshots that changed or failed. A failed recipe usually means the screen changed: fix the recipe, then the text.
2. Read the code changes since the last version (`git log` from the version date); update the affected tasks and add the new ones.
3. Run `handover lint manual-usuario --refs`, `handover build manual-usuario`, a visual check, and add a version history entry. If the old manual is in another format (Word, Google Docs), migrate it to `manual.md` first.

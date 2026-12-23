---
description: The one-round interview that fills delivery in handover.yaml (product, client, provider, contacts, environments, deliverables, documents)
---

# Interview for the whole package

Ask only what neither the repository nor `handover ui` answered (documents picked, decisions, delivery data filled there), in a single round, and fill in `delivery:` in `handover.yaml`. Read `delivery.plan` first and do not ask again what is there (`handover guide plan`):

- Destination, temporary environment, what is handed over, accounts and costs, warranty and support, acceptance testing: into `delivery.plan`. "Not yet" is a valid answer: record `unknown`.
- Product: the official name the client uses, and the version being delivered.
- Client: organization, legal representative with their role, and who approves the documents.
- Provider: team name and members (they appear in the signatures).
- Contacts after delivery: support, administrator, escalation.
- Environments that are delivered (URLs) and the delivery date.
- Technical deliverables besides the documents: source code, built application, database, credentials handed over through a secure channel.
- A document the client or the contract requires that is not in `documents`.

Never put credentials in any file: say how they are delivered, never what they are.

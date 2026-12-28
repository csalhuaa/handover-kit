---
description: The one-round interview that fills delivery in handover.yaml (product, client, provider, contacts, environments, deliverables, documents)
---

# Interview for the whole package

Ask only what neither the repository nor `handover ui` answered (documents picked, decisions, delivery data filled there), in a single round, and fill in `delivery:` in `handover.yaml`. Read `delivery.plan` first and do not ask again what is there (`handover guide plan`):

- Destination, temporary environment, what is handed over, accounts and costs, warranty and support, acceptance testing: into `delivery.plan`. "Not yet" is a valid answer: record `unknown`.
- **Who will read each document?** Avoid writing a full user manual nobody will read (for example, if only a `guia-visual` is needed). If it is for the team itself with no client or signatures, set `delivery.internal: true` (a new package: `handover init --internal`). An internal delivery is only asked where it runs, accounts and costs, and support (acceptance testing only with `pruebas-aceptacion`); skip client, approver and signature.
- Product: the official name the client uses, and the version being delivered.
- Client: organization, legal representative with their role, and who approves the documents.
- Provider: team name and members (they appear in the signatures).
- Contacts after delivery: support, administrator, escalation.
- Environments that are delivered (URLs) and the delivery date.
- Technical deliverables besides the documents: source code, built application, database, credentials handed over through a secure channel.
- A document the client or the contract requires that is not in `documents`.
- Only when the repository has a web and a mobile application and `documents` has no manual per application: whether the same people use them for the same tasks (`handover guide manual-devices`). Do not ask about views otherwise: what `handover.yaml` or the person already said decides, and with nothing said the manual is for the computer.

Never put credentials in any file: say how they are delivered, never what they are.

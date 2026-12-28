---
name: acta-entrega
description: Prepara el acta de entrega y conformidad de un software (partes, objeto, entregables, resumen de verificación, observaciones abiertas, garantía y soporte, declaración de conformidad y firmas) a partir del paquete de entrega. Úsalo cuando pidan un acta de entrega, de conformidad, de aceptación o de cierre para firmar con un cliente.
---

# Delivery and acceptance certificate

The acta is the document that gets signed. It does not explain the system: it records what is delivered (product, version, commit, documents), in what state (verification, open observations), and under what conditions (warranty, support). Everything in it already exists in the package. Write it **last**, once the other documents are final.

It is part of the delivery package (skill `entrega`).

## Before writing it

- The other documents have their final version in `handover.yaml`, and `handover check` passes without errors.
- The delivered commit is frozen, and the verification report has a recommendation.
- Ask the user for what only the contract or the client can say:
  - the client's tax data (or registration number) and legal address: they go in `delivery.client.taxId` and `delivery.client.address` of `handover.yaml`. Ask the user for them; never invent them;
  - warranty, support and what is handed over: already in `delivery.plan` (`[[SOPORTE]]`, `[[CUENTAS]]`, `[[ALCANCE_ENTREGA]]`, `[[DESTINO]]`; `handover guide plan`);
  - how credentials are handed over;
  - the place and date of signing, if they were agreed.

  Anything still missing stays as a question, `[por confirmar: ¿…?]` (`handover guide markers`). A document with `status: final` cannot have any.

## Write

1. `handover new acta-entrega`. The template is short and has no index, and its chapters do not start on a new page.
2. The parties, deliverables, environments, contacts and signatures come from blocks (`[[PARTES]]`, `[[ENTREGABLES]]`, `[[ENTORNOS]]`, `[[CONTACTOS]]`). If something is wrong in them, fix `handover.yaml`, not the acta.
3. **Verification summary:** cite the report by code and version (`{{docs.informe-verificacion.code}}`), repeat its recommendation word for word, and give the key figures with `{{results.*}}`.
4. **Open observations:** `[[HALLAZGOS estado=abierto]]` and `[[ACUERDOS_HALLAZGOS]]`, which takes the handling from the decisions on findings; do not write that table or ask again.
5. **Acceptance statement:** the three options (conforme, conforme con observaciones, no conforme), left unmarked for the client to choose when signing. The signing date is left blank unless it was agreed.
6. Credentials are never written in the acta: it says only how they were handed over.

## Deliver

1. `handover check --final` without errors, then `handover build acta-entrega` and look at the PDF. Check that the signature table fits on one page, and that the signature rows have room to sign.
2. Send the PDF for signing. Once it is signed, keep it with the delivery, and do not rebuild it.
3. If anything changes after signing (a fix, a new version), that is a new version of the delivery: a new commit, updated documents, and a new acta.

## Never

- Write facts by hand that the manifest already has (versions, codes, commit, names of the parties).
- Mark the acceptance on behalf of the client.
- Send for signing an acta with open questions or with open blocker findings and no agreed handling.

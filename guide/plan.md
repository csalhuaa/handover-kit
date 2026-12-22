---
description: The delivery decisions (delivery.plan): destination, temporary environment, handover, accounts, support and acceptance, and the blocks that print them
---

# Decisions of the delivery

The person takes them in `handover ui` («Decisiones»). All are optional; a part can be answered, `unknown` («todavía no lo sé») or absent. Never fill one with your own guess. If the person answers one in chat or in a review note, write it here, not in the text of a document.

```yaml
delivery:
  contacts:
    - { role: Soporte, name: "Mesa de ayuda", email: "soporte@example.com", support: true }
  environments:
    - { name: Entorno temporal, url: "https://demo.example.com", temporary: true }
  plan:
    destination: { type: server, system: "Ubuntu 24.04", domain: "app.example.com", https: "automático", operator: "TI del cliente" }
    # type: server | cloud (+ service) | provider | local | mobile
    temporary: { platform: "Railway", until: "2026-05-30", moveData: "no" }   # or none
    handover: both                                                            # source | running | both
    accounts: [{ service: Dominio, owner: "Cliente", payer: "Cliente" }]        # or none
    support: { duration: "3 meses", start: "la firma del acta", covered: "Defectos", excluded: "Cambios nuevos", hours: "L-V 9-18", response: "1 día hábil" }
    acceptance: { testers: [{ name: "Ana", role: Administrador }], where: "Entorno temporal", from: "2026-05-02", to: "2026-05-09" }
```

Who holds each account and who pays, **never** a password or a key.

## Blocks

Do not rewrite these tables by hand or ask again for what they print. A missing datum appears as its question, and `handover check` reports it once (`plan-undecided`; an error in a final document).

| Block | Prints |
|---|---|
| `[[DESTINO]]` | Where the client will use the system. |
| `[[ENTORNO_TEMPORAL]]` | The temporary environment, until when and what happens to its data. |
| `[[ALCANCE_ENTREGA]]` | Source code, running system or both. |
| `[[CUENTAS]]` | Accounts, owner and payer. |
| `[[SOPORTE]]`, `[[SOPORTE canales]]` | Warranty and support; with `canales`, only contact, hours and response time. |
| `[[PLAN_ACEPTACION]]` | Where, when and who tests. |

`[[ENTORNOS]]` lists every environment and marks the temporary one.

## Optional data

For client, representative and approver data, "no applies" is a decision: `delivery.notApplicable: ["client.taxId"]`. Absent and not listed, a document that cites it prints the question and `check` reports `delivery-undecided`.

For the acta, `[[ACUERDOS_HALLAZGOS]]` prints how each open or accepted finding will be handled, from the decisions already taken: do not ask again or write that table by hand.

A decision about a finding may carry a target date (`due` in `review.yaml`: `YYYY-MM-DD`, or `open` when it is left to be agreed on purpose). `check` reports `agreement-pending` while the certificate would still ask.

Text already written may hold `[por confirmar: ...]` questions that a decision now answers. The brief lists them: replace each with the block above or the decided data, without asking again. Replace only what the decision really answers; keep the question for anything else it asks.

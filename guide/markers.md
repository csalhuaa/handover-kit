---
description: Pending markers in documents: how to ask the person a question they can answer, and what must not be a question
---

# Pending markers

The person sees each question alone, in a list, without opening the document. A bare `[por confirmar]` tells them nothing, so it is never sent to them: `handover check` returns it to you (`unresolved-marker`). Plain text «Por confirmar» without brackets is **not** treated as a marker (it may be the real name of a section or screen).

Before writing a marker, take the first case that applies:

1. **You can check it** (code, configuration, lockfile, git history, running application, public documentation of a dependency): check it and write the fact. Never ask who requires a package, whether something is used, or what a file contains.
2. **It repeats something pending elsewhere:** no marker. Write the sentence so it stands without it, or cite the section.
3. **It is a defect, a risk or a product decision** (a placeholder token in the code, a misleading label, an API key that could be removed): record it in `findings.yaml` and cite its id. The decision is taken there.
4. **It is a command, step or behaviour nobody ran.** One rule in every document:
   - someone can still check it before delivery: `[por verificar: <what is missing to verify it>]`, for example `[por verificar: requiere un servidor con dominio público para emitir el certificado]`;
   - nobody will be able to check it for this delivery: a plain limitation in the text ("No se probó en un servidor público");
   - never reword a check away as if it had been done.
5. **Only a person knows it** (contract terms, names, schedules, dates, addresses, who operates the system): `[por confirmar: ¿<question>?]`.

## Writing the question

- Self-contained: names the thing and where it will be used. The reader has not seen the document.
- One datum per question, answerable in one sentence. Say the format when it matters.
- Plain words of the person, no file names or tool names unless they are the subject.
- The same datum in several places carries exactly the same question: it is asked once and the answer applies everywhere.
- Plain text inside the brackets: no backticks, bold or `]`.

| Instead of | Write |
|---|---|
| `Probador: [por confirmar]` | `Probador: [por confirmar: ¿Quién probará la aplicación sin iniciar sesión? Nombre y cargo]` |
| `Garantía: [por confirmar] según el contrato` | `Garantía: [por confirmar: ¿Cuánto dura la garantía y desde qué fecha se cuenta?]` |
| `consulte el apartado 1.2 ([por confirmar])` | `consulte el apartado 1.2` |
| `el certificado es válido [por confirmar]` | `[por verificar: requiere un servidor con dominio público]` |
| `[por confirmar] si se ajustará la etiqueta` | a finding in `findings.yaml`, cited by its id |

A document with `status: final` cannot have any marker.

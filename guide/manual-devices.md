---
description: User manual views (computer, phone, phone where it changes), phone screenshots and wording, and one manual per application (web and mobile)
---

# Views and applications of the user manual

Split manuals **by people and tasks, never by screen size**. A responsive web application used by the same people is one manual, whatever the screen.

## The view is already decided

Each user manual entry in `handover.yaml` may say `view:`. Follow it and do not ask again.

| `view` | The manual shows | Wording for the action |
|---|---|---|
| absent or `computer` | Computer screenshots only. No phone section, no phone screenshots, no question about phones. | «haga clic» |
| `phone` | Phone screenshots only. | «toque» |
| `computer-phone` | Computer screenshots, and the phone only where it changes. | «pulse», valid for both |

If the person said it in the chat and the file does not say it, write it: `handover init --docs manual-usuario --view phone` (new package), or `handover manual <id> --view computer|phone|computer-phone` (the command lists the screenshots to retake). If nobody said anything, it is computer only.

## Phone screenshots of a web application

- In the recipe, `device: 'movil'` on the recipe or on one shot emulates a phone (size, touch, pixel density and browser identification of an Android phone). `device: 'computadora'` forces the computer (`app.viewport`, `scale: 2` by default so screenshots stay sharp without growing on the page). With `view: phone`, shots that say nothing are already taken on the phone.
- Desktop and phone shots live together: give the phone ones their own name (`ven-pedidos-movil`). The login recipe runs on the screen of the shots; if the phone hides the form or the menu behind a button, `login` must handle both (`page.viewportSize()`).
- `mark`, `clip` and `mask` work as on the computer. Portrait screenshots go **2 or 3 per row**: put them on one line (`![a](assets/a.png) ![b](assets/b.png)`), each with its caption. A `recorrido` made of phone screenshots draws up to 4 per row.
- This is the web application seen on a phone. Never present it as a native iPhone or Android app, nor as tested on a physical device.

## Phone where it changes (`computer-phone`)

Write each procedure once, for the computer. Then run it on the emulated phone and add the phone screenshot and one sentence **only where the screen changes what the reader does**: the menu behind a button, tables that become cards, buttons that move, an action that needs horizontal scrolling. Where nothing changes, add nothing.

Add the short section «Uso desde el celular» (where it starts, how to open the menu, what looks different), only for this view and always verified on the emulated phone. Something that fails or cannot be reached on the phone is not documented as working: record it in `findings.yaml` and tell the person.

## Web application and mobile application

When the repository has both, ask once (the interface does it): **do the same people use them for the same tasks?**

- **Yes:** one manual. Usually `computer-phone`; a native app's screens come from Android recipes (`handover guide recapture`).
- **No** (for example, web for administration and an app for field work): one manual per application, each with its own people, tasks, chapters, screenshots and code. Create the second only when the person says so:

```
handover manual manual-usuario --title "Manual de usuario: aplicación web" --app "aplicación web"
handover new manual-usuario --id manual-movil --code MUM --title "Manual de usuario: aplicación móvil" --view phone --app "aplicación móvil"
```

The additional manual follows the same template, skill, mandatory chapters and lint as `manual-usuario`, in `documents/manual-movil/`. Use its id in `handover lint|build|recapture|exclude|include`, in `findings.yaml` `affects`, and to cite it: `{{docs.manual-movil.code}}`, `{{ref:manual-movil#ancla}}` (acceptance cases included). Each manual says in 1.2 which application it covers and where the other is documented.

One visual guide covers all the applications: each role's chapter says where that person works, and a flow may name it in the role («Técnico (celular)»). If a delivered application gets no manual, 1.2 of the manual says so.

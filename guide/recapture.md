---
description: Screenshot recipes for handover recapture - web and Android syntax (clip, mask, before, SPAs, one-shot state, device API, login files)
---

# Capture recipes (handover recapture)

Before taking a screenshot, look for an existing one in the package and reuse it. A figure of any document can point at another document's screenshot (`../manual-usuario/assets/login.png`): nothing is copied, the recipe stays with its owner, and recapturing it once marks every document that shows it as stale.

**Write the recipe right away** in `captures/<area>.capture.mjs`, then check it with `handover recapture --only <nombre>`. A screenshot whose recipe does not reproduce it is not finished. Shape (see `captures/ejemplo.capture.mjs.example`):

```js
export default {
  role: 'supervisor',                 // id from app.roles; omit it if the app has no login
  shots: [
    { name: 'sup-bandeja', path: '/bandeja' },
    { name: 'sup-filtro-estado', path: '/bandeja',
      async before(page) { await page.getByRole('button', { name: 'Estado' }).click(); },
      clip: { locator: '[role=listbox]', padding: 16 },   // crop to one element
      mask: ['[data-testid=dni]'],                         // cover sensitive data
      waitMs: 500 },                                       // extra wait for animations
  ],
};
```

- `device: 'movil'` (recipe or shot) takes a web screenshot on an emulated phone; `'computadora'` uses `app.viewport`. Without it, the manual's `view: phone` means phone, anything else computer (`handover guide manual-devices`).
- **Resolution:** computer screenshots are taken at `2×` by default (`app.viewport.scale` in `handover.yaml`, range `1`–`4`). The PNG stores its density (`pHYs`), so documents print it at the same size, just sharper.
- **Browser:** uses Playwright's Chromium when installed, or falls back automatically to the system Chrome or Edge.
- `mark: '<locator>'` records where to press (for visual flows); nothing is drawn on the screenshot.
- `clip` only accepts `{ locator, padding? }`. It never takes coordinates or a plain string.
- `timeout` (ms) on a shot or recipe raises the wait for slow screens; `maskColor` sets the color of the `mask` boxes.
- **SPAs without routes:** use `path: '/'` and navigate inside `before` with shared helpers in `captures/_app.mjs` (`irA`, `abrir`…). Files in `captures/` not ending in `.capture.mjs` are helpers, not recipes, and recipes can import them. Iterate on one recipe with `handover recapture --only <nombre>`.
- **One-shot state** (a dialog that exists only before an irreversible action): restore a seed dataset before each recapture, or document that capture as manual by listing the image in `captures/static.txt`.
- Each capture runs in a fresh browser context; `sessionStorage` is restored, and a role fails if the login produced no session.
- Recreate the state of the screen in `before(page)` (open a modal, pick a tab, fill a field) with stable Playwright locators (`getByRole`, `getByLabel`, `getByText`).
- Login: `captures/_login.capture.mjs` exports `async function login(page, { user, password })`, and the CLI passes it the credentials from the role's environment variables. If the app has no login, leave out `role` and this file.
- **Android apps:** use recipes with `export default { platform: 'android', role?, timeout?, maskColor?, fresh?, shots: [...] }` and configure `app.android` in `handover.yaml` (`package` required; optional `activity` or `launchUrl`, `serial`, `adb`, `reverse`, `timezone`, `demoMode`, default true). `baseUrl` is only required if there are web recipes too. Each shot is `{ name, steps(device), waitMs?, crop?, mask?, timeout? }`; `crop` is `{ text, padding?, container? }` (the matched node only; `container: true` crops the nearest clickable card containing it) or `{ x, y, width, height }`; `mask` takes dump text, `[x1,y1][x2,y2]` bounds or `{ x, y, width, height }`. The `device` API is `launch({ fresh? })`, `resetApp()` (force-stop + launch, never clears data), `dump()` (retries a `null root node`/empty dump, then fails clearly), `waitFor(target, { index?, timeout? })`, `tap(target, { index?, timeout? })` (target: text or content-desc, regex, `"Text#2"` = second match 1-based, or `id:com.app:id/fab`; `index` is 0-based; with several matches the clickable one wins and a non-clickable label taps its clickable ancestor), `tapXY(x, y)`, `type(text, { sensitive?, clear? })` (ASCII only: non-ASCII characters raise an error listing them), `clearText()`, `hideKeyboard()`, `back()`, `scroll('down'|'up')`, `key(code)` and `draw(points)`. Login uses `captures/_login.android.mjs` exporting `login(device, { user, password })`. The CLI drives the screen via `adb` only (no Playwright, no Appium), needs `adb` and a connected emulator or device (`handover doctor` shows both; the path can be set with `app.android.adb` or `HANDOVER_ADB`), wakes and unlocks the screen first, restarts the app for every role and every recipe file (set `fresh: false` in the recipe to opt out), default timeout 20000 ms (also applied to the login), and undoes demo mode and `adb reverse` at the end. Run `handover recapture --dump` to print the nodes of the current screen (text, content-desc, resource-id, clickable, bounds) when writing recipes. Prepare reproducible test data through the app's backend/seed before running `handover recapture`; do not rely on clearing app data from the recipe.
- Images that do not come from the app, such as diagrams, logos or a generated PDF, go in `captures/static.txt`.

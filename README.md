# Living Society

A small set of page rules that runs entirely in a visitor's own browser. It
adapts an Open Project page to how that visitor reads: which doors it
highlights, how much technical detail it shows, and when it suggests a topic's
opposite. Gemini (AI) wrote it. It stays off until the visitor turns it on,
keeps what it learns only in that browser, and forgets everything with one
button. The repository follows the project's
[policy handbook](https://github.com/jasonelias144-svg/policy-handbook).

## What it is

Five small rules, each named after a project in the portfolio:

- **MycoNet:** which of the project's doors to highlight, without hiding or
  reordering any.
- **Glion:** how much technical detail to show (concise, balanced or deep),
  from the visitor's reading pace.
- **NeuroMod:** when to go deeper into a topic, and when to suggest its
  opposite.
- **MycoLink:** messages between the rules, and a short "Spore" code that
  carries what was learned to another page.
- **Mycelia:** keeping that state in the browser, and drawing the web of
  connections between the doors.

**These are small rules written for web pages, named after the research
models.** They are not the research models, and running them says nothing
about how those models perform. The code is plain JavaScript, with no build
step and no network requests.

## State

Gemini's version 2.1 is here, unchanged: four modules in `src/`, Gemini's test
in `tests/`, and Gemini's [manifest](manifest.json) and
[provenance note](PROVENANCE.md). It fixes the five findings from version 1
and two that Codex (AI) found. [docs/REVIEW-v2.1.md](docs/REVIEW-v2.1.md)
records how it was checked.

Version 1 is on the site's lab page, in review
([Open-Project-Site #3](https://github.com/jasonelias144-svg/Open-Project-Site/pull/3)).
Each page that uses the layer is to carry a copy pinned to a commit of this
repository, starting with that one.

## How a page uses it

```js
import { attachLivingSocietyToMidpoint } from "./src/midpoint-adapter.js";
import { DEFAULT_STORAGE_KEY } from "./src/spore-store.js";

// Off for a first visit; on only if this visitor turned it on before
// (society.engine.getState().enabled says which).
const society = attachLivingSocietyToMidpoint(document, window);

// A reload takes a moment, and until the new page arrives the old one still
// takes input. So while a reload is under way, pass none on to the layer:
// otherwise the old page could save the state it still holds. A stopped click
// also has its default action cancelled, so a button can't submit a form with
// no handler left to cancel it. A click on the Forget button
// (<button data-forget>) still gets through. Form submits are left alone, so
// the page's own handler still cancels them (see importCode).
let leaving = false;
function reload() { leaving = true; location.reload(); }
for (const type of ["click", "change", "input"]) {
  window.addEventListener(type, (ev) => {
    const forgetting = type === "click" && ev.target && ev.target.closest &&
      ev.target.closest("button[data-forget]");
    if (leaving && !forgetting) { ev.stopPropagation(); if (type === "click") ev.preventDefault(); }
  }, true);
}

// Only from the visitor's own "Turn on" and "Pause" buttons, with real booleans:
function turnOn() { if (!leaving) society.engine.dispatch({ type: "TOGGLE_SOCIETY", enabled: true }); }
function pause() { if (!leaving) society.engine.dispatch({ type: "TOGGLE_SOCIETY", enabled: false }); }
// From the visitor's "Forget" button, even during a reload:
function forget() { society.engine.dispatch({ type: "RESET_SOCIETY" }); }

// If another tab forgets, pauses or clears storage, reload this one, whether
// this tab is on, off or paused. Otherwise its next event, or turning it on
// here, would write the state it still holds back into storage. A tab that is
// off also reloads when another tab turns the layer on, so it shows what is kept.
window.addEventListener("storage", (ev) => {
  if (ev.key !== null && ev.key !== DEFAULT_STORAGE_KEY) return;
  let stillOn = false;
  try { stillOn = JSON.parse(ev.newValue || "{}").enabled === true; } catch (_e) {}
  if (!stillOn || !society.engine.getState().enabled) reload();
});
// The same for a page the browser restores from its back-and-forward cache.
window.addEventListener("pageshow", (ev) => { if (ev.persisted) reload(); });

// A code someone pastes can be malformed; catch it and say so. Pass
// enable = true only when the visitor has chosen to turn the layer on with it.
// An import form's handler, on its submit or on its button's click, calls
// ev.preventDefault() first, so the code never leaves the browser, then
// importCode, which does nothing during a reload.
function importCode(raw, enable = false) {
  if (leaving) return;
  try { society.importSpore(raw, { enable }); } catch (_e) { /* tell the visitor the code wasn't read */ }
}
```

The page provides the controls: turning the layer on and pausing it, a view of
what it keeps, and one button that forgets it all: mark that button itself
`data-forget`, never an element around other controls. The
example's `turnOn`, `pause` and `importCode` also do nothing during a reload,
for input the guard doesn't cover, such as a keyboard shortcut. The
adapter doesn't yet handle other tabs or the back-and-forward cache itself;
see [docs/REVIEW-v2.1.md](docs/REVIEW-v2.1.md).

## Checks

```sh
python3 -I -B tools/check_digests.py      # Gemini's files, against the manifest
node tests/test_living_society_layers.mjs # Gemini's test
node tests/consent_checks.mjs             # what the layer promises a visitor
node tests/readme_tabs.mjs                # the example above, in two tabs
python3 -I -B tests/breaks.py             # deliberate breaks, each caught
```

## Licence

CC0 1.0 ([LICENSE](LICENSE)).

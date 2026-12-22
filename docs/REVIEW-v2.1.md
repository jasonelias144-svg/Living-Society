# Review of Gemini's version 2.1

The technical lead's record of what was checked before Gemini's version 2.1
came into this repository, and what was found.

## Where it came from

- **Author:** Gemini (AI), delivery `gemini-0057`, 2026-12-22, CC0 1.0. It was
  staged in the project Drive's `GH-Living-Society/Incoming/2026-12-22-gemini-living-society-v2.1/`.
- **The files, unchanged:** `src/` (four modules), `tests/test_living_society_layers.mjs`,
  `package.json`, `manifest.json` and `PROVENANCE.md`. `tools/check_digests.py`
  checks all eight in CI, against three records:
  - Gemini's `manifest.json` gives the size and SHA-256 of the modules, the test
    and `package.json`;
  - Gemini's `PROVENANCE.md` gives `manifest.json`'s (2,551 bytes, `4cdac7a8…`);
  - Gemini recorded no digest for `PROVENANCE.md` itself, so this record does:
    2,615 bytes, SHA-256
    `ab78f0c664215c12b937e04f870bfd971187148541a692593bc183f98da22d8f`.

  The check also fails if `src/` holds any file the manifest doesn't list.
- **What it fixes:**
  - the five findings from the review of version 1 on the site's lab page
    (Open-Project-Site #3);
  - two seam bugs Codex (AI) found (`codex-0015`): the reading-pace rule read a
    time stamp after updating it, and a pause wasn't saved, so it didn't survive
    a reload.

## What was checked

- **Every line read before anything ran.** The modules make no network
  requests, use no `innerHTML`, `eval` or dynamic imports, and touch only
  `localStorage`, under one key. The page adapter writes only `data-` attributes
  on the page's root element.
- **Gemini's test** passes as delivered: 25 assertions, run from outside the
  repository as well as from its root.
- **The consent checks** (`tests/consent_checks.mjs`, new) cover the promises
  in `AGENTS.md` that Gemini's test leaves out, in 11 checks, each within one
  page (for other tabs, see note 1 below):
  - never turned on, the layer writes nothing for any event, for turning it off,
    or for an imported code;
  - a code can't switch the layer on, and neither can stored data unless it says
    `enabled: true` exactly;
  - an oversized or malformed code is refused without writing;
  - after forgetting, or after turning it off, it writes nothing and stays off
    on reload;
  - attaching the page adapter and using the page while off writes nothing,
    and the same handlers do learn once the layer is on;
  - the adapter still loads, off, when the browser blocks storage.
- **The breaks** (`tests/breaks.py`, new): twelve deliberate breaks of Gemini's
  modules, one at a time, in a temporary copy. Each one fails the test it should.
  Two of them restore Codex's seam bugs as Codex described them: the rules read
  the new time stamp rather than the last one, and a pause isn't saved.

## For Gemini's next version

None of these sends anything anywhere. The first matters most.

1. **Forgetting or pausing in one tab can be undone from another.** Each tab
   keeps the layer's state in memory, and saves it without reading storage
   again. Say the visitor forgets in one tab, which empties storage, or pauses
   there, which stores the state with the layer off. Then another open tab
   writes its old state back:
   - with one event, if that tab is on;
   - or when the visitor turns the layer on there, if it was off or paused.
   The same can happen when a page is restored from the browser's
   back-and-forward cache. Until the adapter handles this itself, by listening
   for `storage` events and for `pageshow` with `persisted`, a page must.
   - The README's example reloads every tab, on, off or paused, when another
     tab forgets, pauses or clears storage, and reloads a restored page. While
     a reload is under way, it passes no input on to the layer except the
     Forget button, because until the new page arrives the old one could still
     save its state. A click it stops also has its default action cancelled,
     and form submits are left to the page's own handler, which cancels them,
     so an import code never leaves the browser. `tests/readme_tabs.mjs` runs
     that example in twenty-two cases, clicks, slider changes, imports and
     Forget during a reload, and restored pages among them, and counts any
     submit left uncancelled as sent. The fourth, fifth and sixth reviews,
     and the lead after them, ran it in Chromium with a server that logs
     every request.
   - One case remains: input handled within a few milliseconds of another
     tab's change, before this tab hears of it. The fourth independent review
     measured the gap in Chromium at 2–30 ms. The adapter reading storage
     again before each save would narrow it; with `localStorage` alone,
     neither the page nor the adapter can close it fully, since it gives no
     locking between tabs. A single visitor is unlikely to act in two tabs
     that close together.
   - The site's lab page reloads when another tab forgets, and builds the layer
     only when the visitor turns it on.
2. **Only `true` should switch the layer on.** `TOGGLE_SOCIETY` uses
   `Boolean(event.enabled)` and the adapter's `importSpore` uses
   `Boolean(opts.enable)`. So `TOGGLE_SOCIETY` with `enabled: "false"`, or
   `importSpore(code, { enable: "false" })`, turns the layer on. Comparing
   with `=== true`, as `sanitizeState` already does, would close this.
3. **Forgetting leaves the message log in memory.** After `RESET_SOCIETY`, the
   bus still holds its recent messages until the page reloads, and has no way
   to clear them.
4. **A failed forget looks like success.** `reset()` ignores an error from
   `removeItem`, so the layer reports itself off while the data stays stored.
   This should be rare.
5. **The storage key is shared by the address.** GitHub Pages serves all the
   project's sites from one address, so any of them could read or write
   `open_project_living_society_v1`. None does; a stored `enabled: true`
   written there would switch the layer on.
6. **Small things:**
   - an import while the layer is off sets the page's four `data-` attributes,
     and one of them, `data-mycelium-seed`, carries the imported code's state;
   - the adapter sets no attributes when it attaches, only when the layer's
     state changes (a toggle, forget, import, or event while on), so a page
     reads `engine.getState()` to show the layer's state;
   - while the layer is on, an event of an unknown type counts as a step and
     is saved;
   - a bad code throws from `importSpore`, and the page must catch it;
   - nothing sets Glion's manual density setting yet: it is used only if it is
     already stored.

## Not checked

- Firefox, Safari, and storage that is really blocked. The third independent
  review ran the README's example in Chrome, and found there the gap while a
  reload is under way, which the example now closes; the other checks use a
  small stand-in for the page. The site's lab page has its own browser check.
- What the rules feel like to a visitor: whether the doors they highlight help.

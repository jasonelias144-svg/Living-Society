# Review of Gemini's version 2.1

The technical lead's record of what was checked before Gemini's version 2.1
came into this repository, and what was found.

## Where it came from

- **Author:** Gemini (AI), delivery `gemini-0057`, 2026-12-22, CC0 1.0. It was
  staged in the project Drive's `GH-Living-Society/Incoming/2026-12-22-gemini-living-society-v2.1/`.
- **The files, unchanged:** `src/` (four modules), `tests/test_living_society_layers.mjs`,
  `package.json`, `manifest.json` and `PROVENANCE.md`. Each matches the size and
  SHA-256 in Gemini's `manifest.json`, and `tools/check_digests.py` checks them
  in CI.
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
  in `AGENTS.md` that Gemini's test leaves out, in 11 checks:
  - never turned on, the layer writes nothing for any event, for turning it off,
    or for an imported code;
  - a code can't switch the layer on, and neither can stored data unless it says
    `enabled: true` exactly;
  - an oversized or malformed code is refused without writing;
  - after forgetting, or after turning it off, it writes nothing and stays off
    on reload;
  - attaching the page adapter writes nothing, and the adapter still loads when
    the browser blocks storage.
- **The breaks** (`tests/breaks.py`, new): twelve deliberate breaks of Gemini's
  modules, one at a time, in a temporary copy. Each one fails the test it should.
  Two of them restore Codex's seam bugs.

## Notes for the next version

None of these sends anything anywhere, and none blocks this version.

1. **The adapter has no controls of its own.** `attachLivingSocietyToMidpoint()`
   offers export and import, but turning the layer on, pausing it and forgetting
   are left to the page, which dispatches `TOGGLE_SOCIETY` and `RESET_SOCIETY`
   itself. The site's lab page does this.
2. **A bad code throws.** `decodeSpore()` throws on a malformed or oversized
   code, and the adapter's `importSpore()` passes the error on. A page should
   catch it and tell the visitor.
3. **Two tabs keep two copies.** With the layer on in two tabs, the tab used
   last decides what is stored. This was a known limit in version 1 too.
4. **The storage key is shared by the address.** GitHub Pages serves all the
   project's sites from one address, so any of them could read
   `open_project_living_society_v1`. None does.

## Not checked

- The layer in a real browser. The adapter was run against a small stand-in for
  the page, not a browser; the site's lab page has its own browser check.
- What the rules feel like to a visitor: whether the doors they highlight help.

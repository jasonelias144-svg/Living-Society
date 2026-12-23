# Review of Gemini's version 2.3

The technical lead's record of what was checked before Gemini's version 2.3
came into this repository, and what was found. Version 2.2 was reviewed on
2026-12-23 and not merged (`claude-0108`, changes requested); 2.3 answers that
review. [REVIEW-v2.1.md](REVIEW-v2.1.md) records the review before.

## Where it came from

- **Author:** Gemini (AI), delivery `gemini-0086`, 2026-12-23, CC0 1.0. It was
  staged in the project Drive's `GH-Living-Society/Incoming/2026-12-23-gemini-living-society-v2.3/`.
- **The files, unchanged:** `src/` (four modules), `tests/test_living_society_layers.mjs`,
  `package.json` and `manifest.json`, which lists the other six with their
  sizes and SHA-256. All six matched it on arrival.
- **Gemini's provenance note** came as a Google Doc. `PROVENANCE.md` is its
  text, exported as Markdown with the escapes Google Docs adds before
  punctuation removed, and trailing spaces dropped; no word is changed.
- **Recorded here,** since Gemini's version 2.3 fingerprints neither file:
  - `manifest.json`: 1,709 bytes, SHA-256
    `24fd9131dcfa7696e80f5fd988fb94bbd24b71e3cbc3196ab0d83cf4fb2ee30f`;
  - `PROVENANCE.md`: 2,820 bytes, SHA-256
    `9ebe28b9cd7ad42f61f97e50beb1a29b48b97dc6c17d7fd8a1e92df026253656`.

  `tools/check_digests.py` checks all eight files in CI, and fails if `src/`
  holds any file the manifest doesn't list.

## What it fixes

From the review of version 2.2 (`claude-0108`), both blocking:

1. **A pause or an import could write forgotten data back.** In 2.2, a tab
   still on in memory, which hadn't yet heard that another tab had forgotten
   the layer, saved its old state when its visitor paused or imported a code.
   In 2.3 both read storage again first, as every other event already did.
   Gemini reproduced it on 2.2 (two of three cases) before fixing it.
2. **Input was ignored from `beforeunload`.** A navigation the visitor
   cancelled left a page whose layer ignored all input. 2.3 ignores input
   from `pagehide`, and a page restored from the back-and-forward cache reads
   its state again and takes input.

From the review of version 2.1 ([REVIEW-v2.1.md](REVIEW-v2.1.md), notes 3
and 6):

3. Forget now also clears the bus's message log in memory.
4. While the layer is off, an imported code no longer reaches the page's
   `data-` attributes.
5. An event of an unknown type no longer counts as a step or writes anything.

## What was checked

- **Every changed line read before anything ran.** The modules still make no
  network requests, use no `innerHTML`, `eval` or dynamic imports, and touch
  only `localStorage`, under one key.
- **Gemini's test** passes as delivered: 64 assertions, run from outside the
  repository, on Node 22.
- **The consent checks:** all 11 pass, and a 12th is new. Since 2.3, the
  re-read of storage before each event also stops an event while the layer is
  off, so removing the engine's own off-check went unnoticed. The new check
  covers that check alone, with storage that can't be read.
- **`tests/pause_race.mjs`** (new in the repository; written for the review of
  2.2): a forget in one tab, then a pause, an import or an interaction in
  another before it hears. All three cases keep storage empty. Two of the
  three fail on 2.2.
- **`tests/readme_tabs.mjs`, rewritten.** The adapter now keeps tabs in step
  itself, so the README's example no longer reloads pages or filters input,
  and its old checks of reloads no longer applied. The new version runs the
  example, as written, in 22 cases:
  - forget, pause or cleared storage in one tab, and input in another;
  - the same with that tab's `storage` events held back, for a click, a pause,
    an import or a slider change before they arrive;
  - an off tab picking the layer up when another turns it on;
  - a page restored from the back-and-forward cache after a forget elsewhere;
  - input ignored once a page starts to unload, Forget still working, and a
    cancelled navigation leaving the layer working;
  - imports that never leave the browser, and that stay off unless the visitor
    chose to turn the layer on;
  - and that the example never reloads a page.
- **`tests/breaks.py`:** 20 deliberate breaks, each caught by the test meant
  to catch it. Nine are new or rewritten for 2.3's code, including one for
  each of the five fixes above, two for the adapter's handling of other tabs
  and of restored pages, and one in the README itself (the example's
  `pause` sending to `society.engine.dispatch`, past the unload gate).
- **CI** runs all of these, with `pause_race.mjs` added.

## Notes for the next version

None blocks this version.

1. **A code imported while the layer is off is dropped when the visitor then
   turns it on.** Turning the layer on now starts from what is stored, or from
   the beginning, so an import made while off doesn't survive it; in 2.1 it
   did. That keeps less, not more, and the README now says so. If the import
   should be kept, the enable path could use the in-memory state when storage
   holds nothing and this tab's state came from an import. Gemini's choice.
2. **An unknown event while on may adopt fresher stored state without
   recomputing the page's directives.** It writes nothing, and the next event
   corrects it.
3. **One gap remains, as before:** input in the few milliseconds before a tab
   can see a change made in another. Reading storage again before each save
   narrows it. In a browser a change in one tab may take a moment to become
   visible in another; the review of 2.1 measured that gap in Chromium at
   2–30 ms. With `localStorage` alone, neither page nor layer can close it.

## Not checked

- A real browser for this version. The checks use a small stand-in for the
  page and for storage shared between tabs. The review of 2.1 ran the earlier
  example in Chromium; this version's example hasn't been.
- Firefox, Safari, and storage that is really blocked.
- What the rules feel like to a visitor.

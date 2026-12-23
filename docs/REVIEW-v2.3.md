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

1. **A pause, an import or Turn on could write forgotten data back.** In 2.2,
   a tab that hadn't yet heard that another tab had forgotten the layer saved
   the state it still held when its visitor paused, imported a code, or
   turned the layer on. In 2.3 all three go by storage: a pause and an import
   read it again before saving, and Turn on starts from what is stored, or
   from the beginning. (2.2 already read storage again before an
   interaction.) Gemini reproduced the pause and import cases on 2.2 before
   fixing them; this repository's review found the Turn-on case, which 2.3
   also fixes.
2. **Input was ignored from `beforeunload`.** A navigation the visitor
   cancelled left a page whose layer ignored all input. 2.3 ignores input
   from `pagehide`, and a page restored from the back-and-forward cache reads
   its state again and takes input.

From the review of version 2.1 ([REVIEW-v2.1.md](REVIEW-v2.1.md), notes 3
and 6):

3. Forget now also clears the bus's message log in memory, in the tab where
   it is pressed.
4. While the layer is off, an imported code no longer reaches the page's
   `data-` attributes.
5. An event of an unknown type no longer counts as a step or writes anything.

## What was checked

- **Every changed line read before anything ran.** The modules still make no
  network requests, use no `innerHTML`, `eval` or dynamic imports, and touch
  only `localStorage`, under one key.
- **Gemini's test** passes as delivered: 64 assertions, run from outside the
  repository, on Node 22.
- **The consent checks:** the 11 from version 2.1 pass, and four are new.
  Since 2.3, the re-read of storage before each event also stops an event, a
  pause or an import while the layer is off, which hid the engine's own
  checks; two new checks cover those alone, with storage that can't be read.
  A third checks that importing a code into a paused layer writes nothing and
  leaves it off, and a fourth that the page's `importSpore` turns the layer
  on only for `enable === true`.
- **`tests/pause_race.mjs`** (new in the repository; written for the review of
  2.2): a forget in one tab, then, in another before it hears, a pause, an
  import, an interaction, or Turn on (in a tab still on, and in one paused
  earlier). All five cases pass; four of them fail on 2.2.
- **`tests/readme_tabs.mjs`, rewritten.** The adapter now keeps tabs in step
  itself, so the README's example no longer reloads pages or filters input,
  and its old checks of reloads no longer applied. The new version runs the
  example, as written, in 43 cases:
  - forget, pause or cleared storage in one tab, and input in another;
  - the same with that tab's `storage` events held back, for a click, a pause,
    an import, a slider change or Turn on before they arrive, including a
    click that must learn nothing while another tab has paused the layer,
    a click and a pause that must keep what another tab learned, a pause
    that must hold after another tab turned the layer on, an import that
    must leave a paused layer paused, and a Turn on that must start from the
    beginning, every value checked, after a forget;
  - a paused tab that imports a code and then turns on resuming from what is
    stored;
  - the example's own mark for an import held only in its tab, as its
    `render` would show it: set unless the layer saved the import, so also
    when the browser won't store an import that turns the layer on, or one
    made while on; not set for an import the layer stores, whether it turns
    the layer on or comes while it is on, nor, with nothing held, by a
    malformed code or an import ignored during unload; unchanged by a
    malformed code after a held import; and
    cleared by the next change, including the visitor's own Turn on and
    Forget, a change from another tab that turns the layer on or leaves this
    tab off, and a restore from the back-and-forward cache; and the page's
    first render, unmarked, when it opens;
  - an off tab picking the layer up when another turns it on;
  - a page restored from the back-and-forward cache after a forget elsewhere;
  - input ignored once a page starts to unload, Forget still working, and a
    cancelled navigation leaving the layer working;
  - imports that never leave the browser, and that stay off, or paused, unless
    the visitor chose to turn the layer on;
  - and that the example never reloads a page.
- **`tests/breaks.py`:** 43 deliberate breaks, each caught by the test meant
  to catch it. Thirty-two are new: at least one for each of the five fixes
  above; others for the adapter's handling of other tabs, of cleared storage
  and of restored pages, and for its strict `enable === true`; for an import
  switching a paused layer on, or counting the layer as on when storage
  can't be read; for an event, a pause or a Turn on working from the state in
  memory; eleven in the README's tracking of held imports and what it shows;
  and two more in the
  README (its `pause` and
  `turnOn` sending to `society.engine.dispatch`, past the unload gate). Six
  are rewritten for 2.3's code and five are unchanged. One was dropped:
  "turning it off always writes" targeted a line 2.3 no longer has, and the
  storage re-read now covers that case.
- **In a real browser.** The first, second and fourth independent reviews ran
  the README's example, as it stood at their round, in Chromium 158, in two
  pages of one browser, against a local server that logged every request; the
  third ran it to measure the remaining gap. The first and second reviews of
  the README notes that followed ran it again there, including storage blocked
  outright (in a sandboxed frame), damaged storage, and the back-and-forward
  cache; the third ran its current form, which marks a held import from
  `saved`, including storage really full (filled until it raised
  `QuotaExceededError`):
  - a forget in one page, then a click in the other, left storage empty; a
    pause, then a click, left it paused and unchanged;
  - an off page picked the layer up when the other turned it on;
  - a navigation cancelled at the `beforeunload` dialog left the layer
    working;
  - the import form sent nothing to the server, and turned the layer on only
    when asked;
  - a page restored from the back-and-forward cache came back in step after a
    pause, a forget, or the layer being turned on elsewhere. (This needed
    Chromium's full headless mode; Playwright's default build doesn't use the
    cache.)
  - the second review of version 2.3 also saw the first render on a first
    visit, for a returning visitor and for a paused one; a forget, then Turn
    on, start from the beginning; `localStorage.clear()` from another page
    turn the other tab off as soon as it heard, with a click then writing
    nothing; and a Forget
    the browser refused (simulated by making `removeItem` throw) report
    `cleared: false`, with the data still there.
- **CI** runs all of these checks except the browser runs, with
  `pause_race.mjs` added.

## Notes for the next version

None blocks this version.

1. **A code imported while the layer is off is dropped when the visitor then
   turns it on.** Turning the layer on now starts from what is stored, or from
   the beginning; in 2.1 the import survived. That keeps less, not more, and
   the README now says so. Keeping the import isn't simple: if nothing is
   stored, a Forget in another tab sends no `storage` event, so a tab holding
   an import can't tell whether the visitor has since pressed Forget, and
   storing the import then would undo it. And while the layer is off, a page
   can't tell from `state` whether what it holds is stored or only imported
   in this tab; the page has to remember that it imported a code. A signal
   from the layer would help. Until a version solves this, a page should show
   an import made while off as not kept; the README's example now does,
   tracking it itself, from whether the layer saved the import. One
   exception: when what is stored can't be read (for example, it is damaged),
   Turn on keeps the import instead of starting from the beginning. It keeps
   only what the visitor imported, after they turned the layer on. Pause
   then leaves the import held, but the example clears its mark, so the page
   shows the held import as kept; a signal from the layer would fix this too.
   When the browser blocks storage
   outright, the layer keeps its state in memory, and Turn on drops the
   import as usual; there `saved` means kept in memory for this visit, so the
   example shows an import that turned the layer on as kept.
2. **When storage can be read but refuses writes** (for example when its quota
   is full), the layer switches itself off at the first event after Turn on:
   the save fails, so the next event finds nothing stored and takes it as a
   forget elsewhere. In 2.1 it stayed on in memory. It writes nothing, so it
   fails safe. The project's sites share one address on GitHub Pages, and so
   one quota.
3. **Forget clears the message log only in the tab where it is pressed.** Other
   tabs keep theirs in memory until they reload. An off tab also keeps a code
   it imported, when nothing was stored (so the Forget sent no `storage`
   event); if a paused state was stored, it hears the removal and drops the
   import. Nothing is written or sent.
4. **A storage event arriving after `pagehide` lifts the unload gate.**
   `reloadFromStorage` sets the gate and clears it when done, rather than
   restoring what it was. Input during unload is rare, so this matters little.
5. **An unknown event while on may adopt fresher stored state without
   recomputing the page's directives.** It writes nothing, and the next event
   corrects it.
6. **One gap remains, as before:** input in the moment before a tab can see a
   change made in another. If it follows a Forget, the forgotten data is
   written back, and every tab shows it again, the one where Forget was
   pressed included. Reading storage again before each save narrows the gap.
   The review of 2.1 measured it in Chromium at 2–30 ms. For 2.3, in
   Chromium 158, with the other page idle, data was written back only for
   clicks within about a millisecond of the forget (the second review: 42 and
   44 clicks, write-backs at 0.9 ms at most). With the other page busy as the
   forget landed, it was written back for as long as that page stayed busy:
   30 ms after the forget with a 40 ms task (the second review, 10 of 10
   tries), and 30–31, 90–92 and 241 ms with 40, 100 and 250 ms tasks (the
   third review, 5 of 5 each). The fourth review sent clicks 10 to 235 ms
   after a forget during a 250 ms task: each wrote the data back (4 of 4
   each); a click at 270 ms, after the task, wrote nothing. With
   `localStorage` alone, neither page nor layer can close it.
7. **After a Forget the browser refused** (`removeItem` throwing), the tab
   is off but the data is still stored, and the tab takes it up again at its
   own next Turn on or Pause, or after a restore from the back-and-forward
   cache, not only when another tab saves or after a reload. An import
   takes its place instead: while what is stored has the layer on, an import
   with `enable` false turns the layer on again and is stored in its place;
   while it is paused, an import without `enable` is held in this tab and the
   data stays, and one with `enable` turns the layer on and is stored. The
   README now says so; a page should tell the visitor the data couldn't be
   removed. It needs a browser that refuses to remove the data, which is
   rare.

## Not checked

- Firefox and Safari.
- The tests run the example's `render` as a stub that records the mark it
  would show and counts its calls, not a real page's view, and don't
  exercise its check of `cleared`; the second review of version 2.3 and the
  third review of the README notes saw both work in Chromium, and the review
  of the notes that followed ran the newest cases there, except the last
  added (another tab's change leaving this tab off), which runs only in Node.
- What the rules feel like to a visitor.

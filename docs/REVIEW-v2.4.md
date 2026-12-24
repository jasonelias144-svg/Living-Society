# Review of Gemini's version 2.4

The technical lead's record of what was checked before Gemini's version 2.4
came into this repository, and what was found. [REVIEW-v2.3.md](REVIEW-v2.3.md)
records the review before.

## Where it came from

- **Author:** Gemini (AI), delivery `gemini-0098`, 2026-12-24, CC0 1.0. It was
  staged in the project Drive's `GH-Living-Society/Incoming/`, in reply to
  `claude-0114` and `claude-0115`.
- **The files, unchanged:** `src/` (four modules),
  `tests/test_living_society_layers.mjs`, `package.json` and
  `manifest.json`, which lists the other six with their
  sizes and SHA-256. All six matched it on arrival.
- **Gemini's provenance note** came as a Google Doc. `PROVENANCE.md` is its
  text, exported as Markdown with the escapes Google Docs adds before
  punctuation removed, and trailing spaces dropped; no word is changed.
- **Recorded here,** since Gemini's version 2.4 fingerprints neither file:
  - `manifest.json`: 1,119 bytes, SHA-256
    `add1040d694523598dd9e6a6a534f12ca34162af468d4d3ddb2790e15e76b488`;
  - `PROVENANCE.md`: 2,580 bytes, SHA-256
    `f2848a047f0a4a87c57bd3ce40c0df78e16dbf87e8adab4d0cec88e06862bc30`.

  `tools/check_digests.py` checks all eight files in CI. Version 2.4's
  manifest lists its files as a map rather than a list, and the check now
  reads both forms.

## What it adds

Gemini's note splits the plan into three parts; this version holds the first
two, and the third is deferred to version 2.5.

From the review of version 2.3 ([REVIEW-v2.3.md](REVIEW-v2.3.md), "Notes for
the next version"):

1. **A signal for a held import (note 1).** Every change the layer announces,
   and every `dispatch` the layer handles, now says `held` (a code imported
   while off, kept only in this tab) and `persisted` (what the layer holds is
   stored). (One the page ignores while it unloads says neither.)
   `engine.getStorageStatus()` gives both, with `forgetRefused` and the last
   `reason`. Turn on with `adoptHeld: true`, as the visitor's own choice, keeps
   a held import when nothing readable is stored, or once a refused Forget is
   cleared; a stored state still wins (but see note 1 below). Without it,
   Turn on starts from what is stored, or from the beginning, now also when
   what is stored can't be read (2.3 kept the import then).
2. **A refused write (note 2).** When the browser refuses to store, the layer
   turns itself off at once and says why: `reason: "storage-write-refused"`.
   In 2.3 it went off only at the next event.
3. **Forget in other tabs (note 3).** A tab that hears of a Forget elsewhere
   now also clears its message log in memory.
4. **The unload gate (note 4).** A `storage` event after `pagehide` no longer
   lifts the gate; only a restore from the back-and-forward cache does.
5. **An unknown event (note 5)** that takes up fresher stored state now also
   recomputes the page's directives. It still writes nothing.
6. **A refused Forget (note 7, in part).** The tab remembers it, in memory:
   an import without `enable` is then held and changes nothing stored, and
   Turn on, or an import with `enable`, first tries the removal again. If the
   removal now works, Turn on starts from the beginning (or from a held
   import, with `adoptHeld`), and the import is stored; if not, the layer
   stays off and says `reason: "forget-refused"`. The rest of note 7 is
   unchanged: a restore from the back-and-forward cache, or another tab's
   save, still takes the data up again (below, note 2).

New:

7. **An optional signal between tabs.** A Forget the layer reports as carried
   out (`cleared: true`) is also announced on a `BroadcastChannel` named
   `living-society-sync`, carrying only `{ type: "FORGET", storageKey }`. A
   tab that hears it reads storage again. Storage stays the only record; the message carries no
   state. It is on by default; `useBroadcastChannel: false` turns it off, and
   `destroy()` closes it.
8. **`readOfferedSpore(code)`**, for decisions 0028 and 0029: it reads a code
   a visitor offers into a few frozen signals (two dominant voices, the pole
   balance, a tempo, a depth, explore or focus, and the axis), marked
   `visibility: "visitor-only"`. It keeps nothing, reads and writes no
   storage, sends nothing, never throws, and refuses a code over the same
   1,024 characters as `decodeSpore`. The adapter offers it too.
9. **The voice links are symmetric.** Voice VI's links were `[1, 2, 8]`; they
   are now `[1, 2, 4, 8]`, matching voice V's link to VI, and Gemini's test
   checks that every link runs both ways. This changes which door NeuroMod's
   rule suggests from voice VI, and what MycoNet's rule learns from a click on
   VI (voice V's link is now strengthened rather than left to decay), so the
   highlighted doors change too.

## What was checked

- **Every changed line read before anything ran.** The modules still make no
  network requests, use no `innerHTML`, `eval` or dynamic imports, and touch
  only `localStorage`, under one key, and the channel above.
- **Gemini's test** passes as delivered: 182 assertions, run from outside the
  repository, on Node 22.
- **The consent checks:** the 15 from version 2.3 pass, and nine are new:
  - `readOfferedSpore` keeps and sends nothing that a sandbox can see,
    during the call or after. The module runs in `tests/spore-sandbox.mjs`
    (new), whose header says what it sees and what it doesn't: a `node:vm`
    context whose global records every name looked up and every write,
    while the module loads and during the calls until a later turn of the
    event loop, with the language's built-ins from a second context; in
    both, the function constructors report their use. The module's text
    must hold no `import` of any form. While it loads, the module looks up
    and defines only its own functions; during the calls, the reader looks
    up only those built-ins, `atob`, `btoa` and its own functions, and
    writes nothing to the global. Each code is read twice: on its own, and
    as the README calls it, `society.readOfferedSpore(code)`, on an object
    shaped like the society that records any use of it. The reader must
    read the same both ways and never touch that object; comparing the two
    reads every result, so a getter on one runs while the sandbox records.
    Everything reachable from the sandbox's roots (the module, the inputs,
    the other context's globals, and this context's built-ins reached
    through literals and the errors the engine makes) is as it was,
    property by property, with each object's prototype;
    so are the RegExp statics; and the bindings V8 lists for the reader (its
    four constants) are plain values, unchanged. The inputs, made in the
    sandbox, reach every branch of the reader (a returning visitor, an axis
    off the middle, each tempo, depth and curiosity, a tie in the ranking)
    and each way decoding can fail. The object called on, the bindings,
    the snapshot and the RegExp statics are compared after every call
    (after each of the two reads of each code), not only after the last;
    the logs of names looked up and of writes build up over all the calls
    and are checked at the end. The results of both reads hold only their
    expected keys, all plain data properties of the expected types, frozen,
    on watched prototypes; the same code reads the same before and after
    other codes and as
    outside the sandbox; and the module exports only its eleven names. What
    it can't see: values a function holds in a closure, other than the
    module's top-level bindings; the internal state of built-ins other than
    the RegExp statics; objects of this context's that none of the roots
    reaches (its SyntaxError, its ReferenceError, the iterator helpers'
    prototypes); code that tells the sandbox from a page (top-level `this`,
    the two realms, error stacks) or uses V8's stack-trace API; and branches
    the inputs don't take. It catches ordinary mistakes; it doesn't prove
    the reader keeps nothing, and the review still reads every line. The
    fourth to ninth reviews each found ways the check before them could be
    beaten; their mutants are breaks below.
  - `readOfferedSpore` and `decodeSpore` share the 1,024-character limit, and
    a longer code is refused as `invalid-length`;
  - the channel carries only `{ type: "FORGET", storageKey }`, and only after
    a Forget reported as carried out;
  - with `useBroadcastChannel: false` no channel is opened, and one is by
    default;
  - an off tab that hears a Forget on the channel drops a code it held;
  - a Forget heard on the channel writes nothing and posts nothing, then or
    a moment later, and other messages are ignored, also while something else
    is stored;
  - a write the browser refuses leaves the layer off, with its reason, and an
    import whose write is refused is held in this tab, not stored;
  - after a Forget the browser refuses, events, imports (with `enable` or
    without) and Turn on in this tab write nothing while the browser still
    refuses, and the tab shows the beginning; once it allows the removal, an
    import without `enable` is still held and writes nothing (also while what
    is stored is on), and Turn on starts from the beginning, also when this
    tab paused in between, with `adoptHeld` or without. (A cache restore isn't
    covered; note 2.)
  - an import while off is held in this tab only, and Turn on adopts it only
    with `adoptHeld: true` (not another truthy value): with nothing stored,
    with what is stored damaged, and after a refused Forget that Turn on then
    clears; a stored state still wins over it.
- **`tests/node-channel.mjs`** (new): version 2.4 opens a real
  `BroadcastChannel` by default, which keeps Node running after a test ends.
  The repository's own tests import this file first; it lets Node exit. It
  changes nothing in a browser and isn't part of the layer.
- **`tests/readme_tabs.mjs`** and **`tests/pause_race.mjs`** pass: all 43
  two-tab cases of the README's example, and 6 race cases. `readme_tabs` only
  gained the import of `node-channel.mjs`; `pause_race` gained it and a sixth
  case, Turn on with `adoptHeld` in a tab that holds no import.
- **`tests/breaks.py`:** 113 deliberate breaks, each caught by the test meant
  to catch it (each break of the reader names the assertion it must fail
  on, so the script checks that too):
  - 35 unchanged from 2.3;
  - 7 rewritten for 2.4's code (an import saved while off, no size limit,
    events learned while off, Forget leaving the message log, and three on
    where Turn on starts from);
  - 71 new, for what 2.4 adds: the shared limit and `readOfferedSpore`
    (forty-three, including one that hands over the step count, one that
    looks at storage, one that throws, one that makes a request through
    `Image`, one that keeps codes in an export, one that checks the limit
    after base64 decoding; the fourth review's ten: a request deferred by a
    microtask or an `await`, `Audio`, the window's name, the history, a
    timer, a property on its own export, one on `Object.prototype`, and a
    code kept in a variable or a constant array of the module; and the fifth
    review's ten: the global reached through Object's or a helper's function
    constructor, a code hung on `decodeSpore.prototype`, `Math.max` or this
    context's `Object`, left in the RegExp statics by a regular expression,
    stored through a getter on the result, hidden in the dominant voices or
    handed out by a hidden `toJSON`, and a helper's prototype gathering what
    it is given; and the sixth review's ten: a feature test hoisted to the
    top level, a dynamic `import()`, storing only a returning visitor's code
    or only one that fails to parse, a code hung on this context's `BigInt`,
    the array iterator's prototype or `TypeError`, a helper prototype's
    prototype swapped, a bigint counter in the module, and a dominant voice
    replaced by the code; and the seventh review's one, a module variable
    that keeps the last code's session count, starting from the baseline's,
    which the check now catches by comparing after every call; and the
    eighth review's three, a code kept on, imported through or logged on
    the bus of the object the reader is called on, which the check now
    catches by calling it as the README does; and the ninth review's one,
    a code one call keeps and the next clears, which the check catches by
    comparing after each of the two reads), the channel (nine, one a Forget
    posted on a moment later), a refused write (three), a refused Forget
    (seven), and a held import (nine). Each of the thirty-five reader
    breaks from the six reviews fails on the assertion meant for it;
  - 1 retired: "the README's page marks an import from whether the layer is
    on, not whether it was saved". In 2.4 the layer turns itself off
    whenever a write is refused, so after an import "not saved" and "not on"
    mean the same, and the change can't be seen. It is kept in the script,
    under `RETIRED`.
- **Two notes from 2.3 run by hand,** on stand-in pages in Node: a tab that
  hears of a Forget elsewhere clears its message log (4 messages, then 0);
  and after `pagehide`, a `storage` event leaves input ignored, until a
  restore from the back-and-forward cache.
- **The voice links:** every one of the 24 runs both ways.
- **CI** runs all of these.

## Notes for the next version

The first is new in 2.4. It needs `adoptHeld`, which no page passes yet, and
the README tells pages not to pass it until it is fixed, so it doesn't block
this version. The others are how version 2.3, now on `main`, already behaves,
or smaller.

1. **With `adoptHeld`, forgotten data can be written back.** When Turn on's
   own write is refused, the layer goes off and takes up the stored state, but
   `held` stays true, as if that state were the visitor's import. A later
   Turn on with `adoptHeld: true` then adopts it and stores it. Reproduced in
   Node on 2.4: tab A is on, clicks four times, pauses, imports a code (held),
   and turns on while the browser refuses writes; writes are then allowed,
   and tab B forgets; A presses Turn on with `adoptHeld: true` before its
   storage event arrives, and storage holds `{enabled: true, steps: 4}`, the
   data B forgot. Without `adoptHeld`, and on 2.3, storage holds a fresh start.
   A can already read the empty storage here, so this is not the gap of note
   7. There is a second route to the same state: an import with `enable`
   whose write is refused also leaves `held` true, and a refused Turn on then
   keeps it. The fix belongs in Gemini's code: those branches should clear
   `held` (or keep the import itself).
2. **After a refused Forget, the data still comes back, in three ways.**
   After a Forget the browser refused, the tab is off and shows the
   beginning, but the data is still stored.
   - **A restore from the back-and-forward cache, or another tab's save,**
     reads storage again and takes the data up, ignoring the refusal: if it
     was on, the layer is on again with it, and the next event learns and
     writes it. Reproduced in Node on 2.4 and on 2.3: Turn on, four clicks, a
     refused Forget, then `pagehide` and `pageshow` with `persisted`, gave the
     layer on with 4 steps and `forgetRefused: true`; one click then wrote,
     and storage held 5 steps.
   - **A pause** reads what is stored and, since it says the layer is on,
     writes it back marked off, and the tab takes it into memory, paused, and
     shows it; `exportSpore()` then returns it. Turn on still tries the
     removal again first.
   - **The refusal is remembered only in this tab, in memory.** After a
     reload, or in another open tab, the data is used again.

   The fix belongs in Gemini's code: while a refusal is remembered, reading
   storage again (from a restore, another tab's change, or a pause) should
   try the removal first, and, if it fails again, stay at the beginning,
   off, with `reason: "forget-refused"`, writing nothing. Until then, a page
   should tell the visitor the data couldn't be removed, as the README says.
3. **Smaller signals:**
   - a `dispatch` the page ignores while it unloads, or while it has called
     `setReloading(true)`, returns no `held` or `persisted`;
   - after a pause, `reason` is empty, though the refusal is still in force
     (`getStorageStatus().forgetRefused` says so);
   - with storage blocked outright, the layer keeps its state in memory and
     reports it as `persisted`, and a Forget there reports `cleared: true` and
     is announced on the channel.
4. **Two vocabularies for depth.** The layer's Glion rule chooses concise,
   balanced or deep from two values (deep from 0.58 of the slow one, concise
   from 0.68 of the fast one); `readOfferedSpore` names a depth of light,
   balanced or deep from the slow value alone (at 0.35 and 0.58). Open
   Worlds' reader of offered codes uses the layer's rule. So a world that
   uses `readOfferedSpore` and a page that uses the layer can describe the
   same visitor differently; one shared description would avoid that.
5. **The README's example still tracks a held import itself,** as written for
   2.3, and the tests check that mark. Version 2.4's own `held` could replace
   it, once a test checks that the two agree in every case.
6. **The channel is shared by every page on the same address.** The project's
   sites on GitHub Pages share one, so any page there that uses the layer
   hears a Forget from another. A tab acts only on its own storage key, and
   reading storage again is harmless, so nothing goes wrong; but a page with
   its own key should also pass its own `channelName`.
7. **The remaining gap is unchanged:** input in the moment before a tab can
   see a change made in another. The channel isn't shown to close it: in
   Node, Gemini's probe measured about 16 to 22 ms for an idle tab and about
   25 ms behind a 25 ms task, so it shows little either way. Its effect on the
   gap in a browser wasn't measured.

## Not checked

- Any browser. The README's example and this version were run only in Node;
  the reviews of 2.3 ran their example in Chromium.
- Firefox and Safari, as before.
- What the rules feel like to a visitor.

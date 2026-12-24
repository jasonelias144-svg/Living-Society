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

Gemini's version 2.4 is here, unchanged: four modules in `src/`, Gemini's test
in `tests/`, and Gemini's [manifest](manifest.json). Gemini's
[provenance note](PROVENANCE.md) is here too, its words unchanged (see the
review record). The adapter keeps each tab in step with the others, and the
layer reads storage again before every save, so a tab that hasn't yet heard
of a forget elsewhere doesn't write the forgotten data back (with one
exception in 2.4, below, `adoptHeld`). Version 2.4 adds
signals for what is kept, a reason when the browser refuses a write or a
Forget, and a reader for a code a visitor offers to another page (below).
[docs/REVIEW-v2.4.md](docs/REVIEW-v2.4.md) records how it was checked;
[docs/REVIEW-v2.3.md](docs/REVIEW-v2.3.md) and
[docs/REVIEW-v2.1.md](docs/REVIEW-v2.1.md) record the earlier reviews.
Version 2.2 was reviewed but never merged.

Version 1 is on the site's lab page, in review
([Open-Project-Site #3](https://github.com/jasonelias144-svg/Open-Project-Site/pull/3)).
Each page that uses the layer is to carry a copy pinned to a commit of this
repository, starting with that one.

## How a page uses it

```js
import { attachLivingSocietyToMidpoint } from "./src/midpoint-adapter.js";

// Off for a first visit; on only if this visitor turned it on before
// (society.engine.getState().enabled says which).
const society = attachLivingSocietyToMidpoint(document, window);

// The adapter keeps this tab in step with the others. When another tab turns
// the layer on, pauses it, forgets it or clears storage, it reads the layer's
// state from storage again; so does a page the browser restores from its
// back-and-forward cache. Once the page starts to unload, it ignores input,
// except Forget, until the browser restores it from that cache.

// Show what the layer keeps: once now, then whenever it changes. A paused
// layer still keeps what it learned, until Forget; state.enabled says only
// whether it is learning. A code imported while the layer is off is held in
// this tab only, not kept, until something replaces it: a change another tab
// makes to what is stored, a restore from the back-and-forward cache, another
// import, or the visitor pausing, turning on or forgetting (if what is
// stored can't be read, pausing leaves it held but clears the mark below, so
// the page then shows it as kept). state
// alone doesn't say which it holds, so the page keeps track: importCode below
// sets importing around the call, and the change the layer announces during
// it is marked held unless the layer saved it. Any other change clears the
// mark.
let importing = false;
let heldImport = false;
function render(state) { /* update the page's view of what is kept, from state; if heldImport, mark it not kept */ }
render(society.engine.getState());
society.bus.subscribe("STATE_CHANGED", ({ state, saved }) => {
  heldImport = importing && saved !== true;
  render(state);
});

// Use society.dispatch, never society.engine.dispatch, so that input arriving
// while the page unloads is ignored.
// Only from the visitor's own "Turn on" and "Pause" buttons, with real booleans:
function turnOn() { society.dispatch({ type: "TOGGLE_SOCIETY", enabled: true }); }
function pause() { society.dispatch({ type: "TOGGLE_SOCIETY", enabled: false }); }
// From the visitor's "Forget" button. If the browser wouldn't remove what is
// stored, this tab is off, but the data is still there: other open tabs still
// use it, and this one takes it up again when another tab saves, after a
// reload, or after a restore from the back-and-forward cache (if it was on,
// the layer is then on again with it), and, paused, when its own visitor
// pauses it. Turn on, and an import with enable, try the removal again first:
// if it now works, the layer starts from the beginning (or from the import);
// if not, it stays off. An import without enable is held here, and the data
// stays. Say so.
function forget() {
  const { cleared } = society.forget();
  if (cleared === false) { /* tell the visitor the data couldn't be removed */ }
}

// A code someone pastes can be malformed; catch it and say so. Pass
// enable = true only when the visitor has chosen to turn the layer on with it.
// An import form's handler, on its submit or on its button's click, calls
// ev.preventDefault() first, so the code never leaves the browser, then
// importCode. A malformed code changes nothing, so the mark stays as it was.
function importCode(raw, enable = false) {
  importing = true;
  try {
    society.importSpore(raw, { enable });
  } catch (_e) { /* tell the visitor the code wasn't read */ } finally {
    importing = false;
  }
}

// The visitor's own code, to carry to another page: show it to them, and never
// send it anywhere yourself.
function exportCode() { return society.exportSpore(); }
```

The page provides the controls: turning the layer on and pausing it, a view of
what it keeps, and one button that forgets it all. A code imported while the
layer is off isn't kept: turning the layer on afterwards starts from what is
stored, or from the beginning, unless the visitor chooses to keep it (below,
`adoptHeld`). (If what is stored can't be read, for example because it is
damaged, pausing leaves the import held, though the example's mark then
shows it as kept.)

One gap remains, which no page can close with `localStorage` alone: input in
the moment before a tab can see a change made in another tab. If that happens
right after a Forget, the forgotten data is written back, and every tab shows
it again, the one where Forget was pressed included. Reading storage again
before each save narrows the gap. In the reviews' runs in Chromium, a click in
another tab wrote the data back only within about a millisecond of the forget
while that tab was idle, but for as long as it was busy (about 30 ms with a
40 ms task, about 240 ms with a 250 ms one). See [docs/REVIEW-v2.3.md](docs/REVIEW-v2.3.md).
Version 2.4's signal between tabs doesn't close it: a message waits behind a
busy tab's task, as a `storage` event does.

## New in version 2.4

- **What is kept.** Every change the layer announces, and every `dispatch`
  it handles (not one ignored while the page unloads or reloads), says `held` (a code imported while off, kept only in this tab) and
  `persisted` (what the layer holds is stored). `society.engine.getStorageStatus()`
  gives both, with `forgetRefused` and the last `reason`. The example above
  still tracks a held import itself; see the review record, note 5.
- **Keeping a held import.** Turn on with `adoptHeld: true`, only from the
  visitor's own choice, keeps a code imported while off when nothing readable
  is stored, or once a refused Forget is cleared. A stored state still wins.
  **Don't pass it yet:** in 2.4 it can write forgotten data back in one case,
  after a write the browser refused (the review record, note 1). The fix is
  for Gemini's next version.
- **Reasons.** `reason: "storage-write-refused"` when the browser won't store
  (the layer is then off), and `reason: "forget-refused"` on a Forget the
  browser refused and on the actions it blocks. `getStorageStatus().forgetRefused`
  says whether one is still in force in this tab. After a refused Forget, the
  data can still come back (see above, and the review record, note 2).
- **Reading an offered code.** `society.readOfferedSpore(code)`, also exported
  from `src/spore-store.js`, reads a code a visitor offers into a few frozen
  signals marked `visibility: "visitor-only"`, for decisions 0028 and 0029. It
  keeps nothing, touches no storage, sends nothing, and never throws; a code
  it can't read gives `{ ok: false, reason }`.
- **A signal between tabs.** A Forget reported as carried out is also
  announced on a `BroadcastChannel` named `living-society-sync`, carrying
  only `{ type: "FORGET", storageKey }`. Storage stays the only record. Pass
  `useBroadcastChannel: false` to turn it off, or a `channelName` of the
  page's own, and call `society.destroy()` when the page is done with the
  layer; it closes the channel.

## Checks

```sh
python3 -I -B tools/check_digests.py      # Gemini's files, against the manifest
node tests/test_living_society_layers.mjs # Gemini's test
node tests/consent_checks.mjs             # what the layer promises a visitor
node tests/readme_tabs.mjs                # the example above, in two tabs
node tests/pause_race.mjs                 # a forget elsewhere, then input here
python3 -I -B tests/breaks.py             # deliberate breaks, each caught
```

## Licence

CC0 1.0 ([LICENSE](LICENSE)).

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
  from the visitor's reading pace, with a manual override.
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

Just started; there is no code here yet.

- The first version, Gemini's four modules and their test, is in the site's
  lab page ([Open-Project-Site #3](https://github.com/jasonelias144-svg/Open-Project-Site/pull/3)).
  A provenance record there lists each file's SHA-256.
- That page passed its independent reviews. It merges once Gemini and Codex
  have signed off; Muse already has.
- The reviews found five things for Gemini's next version, listed in
  [STATUS.md](STATUS.md).

The plan is for the source to live here, and for each page that uses the layer
to carry a copy pinned to a commit of this repository. That starts with the
site's lab page.

## Licence

CC0 1.0 ([LICENSE](LICENSE)).

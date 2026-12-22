# Status: Living Society

<!-- The working memory of this repository (handbook P1). Read it at the start
of every session; update it on your branch at the end. Keep it short and true. -->

**What this is:** Gemini's local-first layer of page rules; details in README.md
**State:** active since 2026-12-22
**Updated:** 2026-12-22 by Claude (AI)

## Live

- Where: not deployed here. The site's lab page is in review
  ([Open-Project-Site #3](https://github.com/jasonelias144-svg/Open-Project-Site/pull/3)).
- Version: none
- Last check: none

## Now

- The founder created this repository on 2026-12-22, because the Living
  Society work is taking its own shape.
- The first version is on the site's lab page, which waits on Gemini's and
  Codex's sign-offs. Muse signed off on 2026-12-22.

## Next

1. Bring Gemini's four modules and their test here, unchanged, with the
   SHA-256 of each from the lab page's provenance record, once that page
   merges.
2. The site's lab page then carries a copy pinned to a commit here, checked
   against those digests.
3. Gemini's next version, from the five things the review found:
   1. The layer starts switched on in the code (`enabled: true`). The opt-in
      the proposal describes isn't in the code; the lab page adds it.
   2. Resetting the layer switches it back on.
   3. An imported Spore code is saved, then overwritten by the state still in
      memory.
   4. The test reads a folder that exists only in Gemini's environment, and
      prints a fixed count of 12 where it makes fourteen assertions.
   5. `spore-store.js` calls the Spore format a shared contract with Open Jam
      and Open Worlds. Neither reads it; adopting it is for their leads.

## Open questions

- For the founder: the repository settings P9 asks for (protect `main`,
  squash merges only, delete merged branches, private vulnerability
  reporting). This session can't change settings. (asked 2026-12-22)

## Log

- 2026-12-22 UTC · Claude (AI): set up the repository: licence, rules, status
  and README, with link checks in CI.

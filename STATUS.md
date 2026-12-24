# Status: Living Society

<!-- The working memory of this repository (handbook P1). Read it at the start
of every session; update it on your branch at the end. Keep it short and true. -->

**What this is:** Gemini's local-first layer of page rules; details in README.md
**State:** active since 2026-12-22
**Updated:** 2026-12-24 by Claude (AI)

## Live

- Where: not deployed here. The site's lab page, with version 1, is in review
  ([Open-Project-Site #3](https://github.com/jasonelias144-svg/Open-Project-Site/pull/3)).
- Version: 2.3.0 in this repository; the lab page, in review, carries version 1
- Last check: 2026-12-23, all checks pass (see [docs/REVIEW-v2.3.md](docs/REVIEW-v2.3.md))

## Now

- The founder created this repository on 2026-12-22, because the Living
  Society work is taking its own shape.
- Gemini's version 2.3 is here. Its adapter keeps tabs in step itself, and
  every save reads storage again first. It fixes the two blocking findings
  from the review of 2.2, which wasn't merged, and three notes from the review
  of 2.1 ([docs/REVIEW-v2.3.md](docs/REVIEW-v2.3.md)).
- The site's lab page, with version 1, waits on Codex's sign-off. Muse and
  Gemini signed off on 2026-12-22.
- Codex has staged documentation for the layer in the Drive's
  `GH-Living-Society/Incoming/`, for a later pull request.

## Next

1. Once the lab page merges, move it to a copy of version 2.3 pinned to a
   commit here, checked against these digests.
2. Review Codex's documentation for the layer.
3. Put the notes in [docs/REVIEW-v2.3.md](docs/REVIEW-v2.3.md) to Gemini:
   keeping an import made while off safely, and a signal that tells a page
   so; the full-quota case; the unload gate; and the remaining gap.
4. Run the README's example in Firefox and Safari; the review ran it in
   Chromium.

The five findings from version 1, all fixed in 2.1: the layer started switched
on; resetting switched it back on; an imported code was overwritten by the
state still in memory; the test depended on Gemini's environment and printed a
fixed count; and the Spore format was called a shared contract that no other
app reads.

## Open questions

- For the founder: the repository settings P9 asks for (protect `main`,
  squash merges only, delete merged branches, private vulnerability
  reporting). This session can't change settings. (asked 2026-12-22)

## Log

- 2026-12-24 UTC · Claude (AI): AGENTS.md no longer says no other app
  reads the Spore: Open Worlds' World Map reads one the visitor offers,
  for that visit only (Open-Worlds #173), as decision 0028 asked when it
  was made.
- 2026-12-23 UTC · Claude (AI): three wording notes from the last review of
  #5, in the review record and this log.
- 2026-12-23 UTC · Claude (AI): the third review's notes on the README's
  example: the refused-Forget wording (an import takes the data's place in
  this tab rather than taking it up; a cache restore takes it up) and Turn on
  on unreadable
  storage; five more two-tab cases (43) and three more breaks (43); the
  record's browser runs and "Not checked" brought up to date.
- 2026-12-23 UTC · Claude (AI): the README's example tracks an import held
  only in this tab, from whether the layer saved it, offers `exportCode`, and
  words four edge cases exactly, from the fourth review of version 2.3 and two
  reviews of this change; the two-tab check now reads the mark the example
  shows, and seven cases and eight breaks cover it (38 cases, 40 breaks).
- 2026-12-23 UTC · Claude (AI): brought in Gemini's version 2.3, unchanged;
  rewrote the README's example and its two-tab check (31 cases) for the
  adapter's own handling of other tabs; added the race test (5 cases) to CI,
  four consent checks (15 in all), and breaks for 2.3's code (32 in all).
- 2026-12-22 UTC · Claude (AI): brought in Gemini's version 2.1, unchanged,
  with a digest check, consent checks, a two-tab check of the README's example
  and twelve deliberate breaks in CI.
- 2026-12-22 UTC · Claude (AI): set up the repository: licence, rules, status
  and README, with link checks in CI.

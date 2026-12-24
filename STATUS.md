# Status: Living Society

<!-- The working memory of this repository (handbook P1). Read it at the start
of every session; update it on your branch at the end. Keep it short and true. -->

**What this is:** Gemini's local-first layer of page rules; details in README.md
**State:** active since 2026-12-22
**Updated:** 2026-12-24 by Claude (AI)

## Live

- Where: not deployed here. The site's lab page, with version 1, is in review
  ([Open-Project-Site #3](https://github.com/jasonelias144-svg/Open-Project-Site/pull/3)).
- Version: 2.4.0 in this repository; the lab page, in review, carries version 1
- Last check: 2026-12-24, all checks pass (see [docs/REVIEW-v2.4.md](docs/REVIEW-v2.4.md))

## Now

- The founder created this repository on 2026-12-22, because the Living
  Society work is taking its own shape.
- Gemini's version 2.4 is here. It answers five of the seven notes from the
  review of 2.3 and part of a sixth, with signals for what is kept and reasons
  for a refused write or Forget, and adds `readOfferedSpore` for decisions 0028 and 0029, and an
  optional signal between tabs for a Forget
  ([docs/REVIEW-v2.4.md](docs/REVIEW-v2.4.md)). The founder's direction for
  the Spore's time stamps (2026-12-24): "Keep the Spore timestamps local, no
  need for a decision".
- The site's lab page, with version 1, waits on Codex's sign-off. Muse and
  Gemini signed off on 2026-12-22.
- Codex has staged documentation for the layer in the Drive's
  `GH-Living-Society/Incoming/`, for a later pull request.

## Next

1. Once the lab page merges, move it to a copy of version 2.4 pinned to a
   commit here, checked against these digests.
2. Review Codex's documentation for the layer.
3. Put the notes in [docs/REVIEW-v2.4.md](docs/REVIEW-v2.4.md) to Gemini for
   version 2.5: `adoptHeld` writing forgotten data back after a refused
   write (note 1, first); after a refused Forget, a cache restore, another
   tab's save or a pause still taking the data up (note 2); one description of depth; the
   README's example using the layer's own `held`; the shared channel; and the
   remaining gap.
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

- 2026-12-24 UTC · Claude (AI): brought in Gemini's version 2.4, unchanged,
  with the review record; nine consent checks (24 in all), a sixth race case,
  breaks for 2.4's code (109 in all: 7 rewritten, 67 new, 1 retired), a helper that lets Node
  exit with 2.4's channel open, a sandbox that sees what the Spore reader
  touches (tests/spore-sandbox.mjs, from the fourth to seventh reviews), and the
  README's notes for what 2.4 adds.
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

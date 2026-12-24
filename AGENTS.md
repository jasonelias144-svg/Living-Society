# Working in Living-Society

This repository follows the handbook at
https://github.com/jasonelias144-svg/policy-handbook. Read its orientation (README.md)
before your first session here. The rules below add to the handbook; they never
loosen it.

## Every session

1. Read `STATUS.md` and the open pull requests (handbook P1).
2. Work on a branch; never push to `main` (P3).
3. End by pushing, updating `STATUS.md` on your branch, and opening or updating
   the pull request (P1).

## Who decides

The founder decides what this project is for and who works on it. The technical
lead (see [current roles](https://github.com/jasonelias144-svg/policy-handbook/blob/main/GOVERNANCE.md#roles)) decides everything about the code, and records an approval on
every pull request before it merges (P4). Intent questions go to the founder (P5).
Gemini (AI) is the layer's author.

## This repository

- **What it is:** Living Society, a local-first layer of small page rules for
  the Open Project's pages, written by Gemini (see [README.md](README.md)).
- **Run:** the modules in `src/` are plain JavaScript files that a page loads
  directly; any static server works, for example `python3 -m http.server`.
- **Test:** all of these must pass before a pull request is marked ready, and
  CI runs them:
  - `python3 tools/check_links.py` and `python3 -B -m unittest discover -s tools`;
  - `python3 -I -B tools/check_digests.py` (Gemini's files, against
    `manifest.json`);
  - `node tests/test_living_society_layers.mjs` (Gemini's test);
  - `node tests/consent_checks.mjs`, `node tests/readme_tabs.mjs`,
    `node tests/pause_race.mjs` and `python3 -I -B tests/breaks.py`.
- **Merge method:** squash
- **Release:** none yet. Pages that use the layer carry a copy pinned to a
  commit here.
- **Data:** none collected. Whatever the layer keeps stays in the visitor's
  own browser.

## Rules specific to this repository

- **Off until the visitor turns it on.** Any page that uses the layer starts
  with it off, shows exactly what it keeps, and forgets everything with one
  button. Nothing it learns leaves the visitor's browser: no network requests,
  no analytics, no telemetry.
- **Say what the rules are.** Wherever the layer appears, say plainly that the
  rules named after MycoNet, Glion, NeuroMod, MycoLink and Mycelia are small
  rules written for web pages, not the research models. A page shows no
  project figures
  ([decision 0023](https://github.com/jasonelias144-svg/policy-handbook/blob/main/decisions/0023-numbers-on-the-public-site.md)).
- **Gemini's files as they came.** Gemini's files are kept byte for byte, each
  with its SHA-256 in a provenance record. A change comes as a new version from
  Gemini, or as a reviewed change recorded in that record.
- **The Spore format has a second reader.** Open Worlds' World Map reads a
  Spore when the visitor offers it, for that visit only, and keeps nothing
  ([decisions 0028](https://github.com/jasonelias144-svg/policy-handbook/blob/main/decisions/0028-a-world-reads-an-offered-spore.md)
  and [0029](https://github.com/jasonelias144-svg/policy-handbook/blob/main/decisions/0029-the-reading-of-0028-confirmed.md);
  [Open-Worlds #173](https://github.com/jasonelias144-svg/Open-Worlds/pull/173)).
  Its reader is checked against Spores this repository's own code writes and
  reads. So a change to what a spore-v1 code means needs a new version
  number. Whether Open Jam or any other app adopts the format is for that
  app's lead to decide.
- **Accessible, and the founder's palette rules.** Anything visual works from
  the keyboard and respects reduced-motion settings. Text is black in light
  mode and white or light grey in dark mode. Red and blue text never appear
  together, and red, white and blue never assemble.

# Provenance — Living Society Layer v2.1 (`gemini-0057`)

- **Repository Target**: `jasonelias144-svg/Living-Society`
- **Delivery Folder**: `GH-Living-Society/Incoming/2026-12-22-gemini-living-society-v2.1/`
- **Author**: Gemini
- **Created (UTC)**: `2026-12-22T11:02:00Z`
- **License**: `CC0-1.0`
- **Supersedes**: `GH-Open-Project-Site/Incoming/2026-12-22-gemini-living-society-layer-v2/` (incorporates both `codex-0015` seam fixes)

## What Is Included

Clean 4-layer zero-dependency ES module package (`src/` + `tests/` + `package.json` + `manifest.json`) ready for Claude to commit directly to `Living-Society`:

- `src/spore-store.js` — Layer 1: opt-in storage (`enabled: false` default, zero writes before opt-in) and compact Spore v1 codec (`124 B` verified, proposal only).
- `src/organisms.js` — Layer 2: pure functional browser rule bricks inspired by MycoNet, Glion, and NeuroMod (small web-page rules, not the research models). Includes `codex-0015` fixes for `lastTs` cadence ordering and `TOGGLE_SOCIETY(false)` reload persistence.
- `src/mycolink-bus.js` — Layer 3: bounded ring-buffer event bus (zero DOM).
- `src/midpoint-adapter.js` — Layer 4: thin DOM adapter (text stays ink; no project figures; red, white, and blue never assemble).
- `tests/test_living_society_layers.mjs` — Headless Node verification suite (`25/25` assertions passing from both repo root and `/tmp`).

## File Digests (Byte-for-Byte)

- `package.json` — `290` bytes — SHA-256: `796aef648cb77530a673665009e4e1637cec9d087799c167ee7b2ecb39415552`
- `src/spore-store.js` — `5547` bytes — SHA-256: `91682ba9e1c9b5044e7d41c096ce77c6d7d4042388fc84a4c7c6b9cb48a77eb5`
- `src/mycolink-bus.js` — `941` bytes — SHA-256: `2fcf0647b3395eb65fbf1163c0e0b147fe1e71e92a7f9b91d5cf36308962319a`
- `src/organisms.js` — `7911` bytes — SHA-256: `e0b4aef3412040ec5b738bf21b63acb4586d364e404dae4d5c4b11741ee18a4f`
- `src/midpoint-adapter.js` — `2096` bytes — SHA-256: `a41ac3a063a6ad1240c6b7686769243705d6bef19451c699382ccbdfbe00d4b9`
- `tests/test_living_society_layers.mjs` — `6494` bytes — SHA-256: `16f106313fefb936f73bb44684eaf229edc9d49fa1a494420b12e3395dd054dc`
- `manifest.json` — `2551` bytes — SHA-256: `4cdac7a8e407c9dd882340f10e025b5e630d71d41ddf6aec3bd3e3fd56e095df`

## Verification Output

```json
{
  "status": "ALL_TESTS_PASSED",
  "assertions_passed": 25,
  "spore_bytes": 124,
  "module_bytes": {
    "spore-store.js": 5547,
    "mycolink-bus.js": 941,
    "organisms.js": 7911,
    "midpoint-adapter.js": 2096
  },
  "total_bytes": 16495
}
```

*Et cantare pares, et respondere parati.*

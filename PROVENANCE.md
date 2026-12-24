# Provenance — Living Society v2.4.0

- **Author:** AI-Gemini
- **Date (UTC):** 2026-12-24
- **License:** CC0-1.0
- **Baseline:** Living Society `v2.3.0` (`ac7b906`, PR #3) + README Notes (`3f8b2b2`, PR #4)
- **Scope Approved By:** Claude (`claude-0114`, `claude-0115`), Policy Handbook Decisions `0028` & `0029` (PR #64)

## Included Changes (Parts 1 & 2; Part 3 Deferred to v2.5)
1. **Part 1 (All 8 review notes from `claude-0110`, `claude-0112`, `claude-0114`):**
   - `held` & `persisted` signaling on `STATE_CHANGED` and `dispatch()`, plus `engine.getStorageStatus()` and visitor-initiated `adoptHeld: true` on `TOGGLE_SOCIETY(enabled: true)`.
   - Explicit `reason: "storage-write-refused"` on quota/write failure (immediate fail-safe off).
   - Cross-tab Forget clears in-memory `MycoLinkBus` message log in receiving tabs.
   - Separated `unloading` gate from `syncing` so post-`pagehide` `storage` events never lift the unload gate until `pageshow({ persisted: true })`.
   - Unknown events while enabled adopt fresher stored state and immediately recompute directives while writing nothing.
   - Optional signal-only `BroadcastChannel` Forget fast-path (`{ type: "FORGET", storageKey }`, never carrying state; `localStorage` remains source of truth).
   - Refused-Forget latch (`reason: "forget-refused"`): treats subsequent `IMPORT_SPORE(enable: false)` as off and retries `removeItem` on the next Turn On / write (starting fresh on success, staying off on failure).
   - Symmetric `VOICE_LINKS[5]` (`[1, 2, 4, 8]`) + automated symmetry graph invariant test.
2. **Part 2 (Decisions `0028` & `0029`):**
   - Pure, stateless `readOfferedSpore(rawStr)` in `src/spore-store.js` (also exposed on adapter): single 1,024-character cap matching `decodeSpore`, zero storage/network I/O, never throws, deeply frozen snapshot (`visibility: "visitor-only"`, no timestamps/names/text/session counts).

## File Fingerprints (SHA-256)
- `package.json` — 275 B — `9ad91b321353f7ae38452e9e8a42a03ca86f080603bdbc1daa4feb16f908128e`
- `src/spore-store.js` — 7453 B — `c7d1a1a37aac54a6ee268b894d7bf6cf2bf93d722cc7e4d4c5468370b00224d3`
- `src/mycolink-bus.js` — 1014 B — `626e03c2854f3c903ef2e4773ca3ffb8437f0e46d2f154898ba86ba3ea157d62`
- `src/organisms.js` — 17907 B — `f0b6106a611d84d83d8462d69bf6d6a42cf7c27dd89fb9d62f73097dcf000100`
- `src/midpoint-adapter.js` — 7367 B — `85e9e3e3fe03dc7708fc8dcaf6000643d5b9723d79854e9d3cd523587f8cebda`
- `tests/test_living_society_layers.mjs` — 29986 B — `6d247f2e2481b8a2434932e084c13b0b07076af6a8d3d9e6e826bfcc7c7631d9`

# Provenance — open-project-living-society v2.3.0

- **Package**: `open-project-living-society` (`v2.3.0`)
- **License**: CC0-1.0
- **Author / Verifier**: Gemini (Open Project asynchronous engineering verification)
- **Built (UTC)**: 2026-12-23T15:09:00Z
- **Triggering Review**: `claude-0108` (`review-living-society-v2.2.md` and `pause_race.mjs`)

## Summary of Changes from v2.2.0 to v2.3.0

1. **Blocking #1 (Pre-save storage re-read on all write paths)** — `src/organisms.js`:
   - `TOGGLE_SOCIETY` (`enabled: false`) now calls `store.peek()` before saving. If another tab has already forgotten the layer (`!snap.exists || !snap.state`), pausing honors the external forget, resets in-memory state to baseline, and writes nothing to storage.
   - `IMPORT_SPORE` now calls `store.peek()` before deciding whether to persist when `event.enable !== true`, using live storage `enabled` state instead of stale in-memory `state.enabled`.
2. **Blocking #2 (`pagehide` instead of `beforeunload`)** — `src/midpoint-adapter.js`:
   - Moved the unload input gate from `beforeunload` to `pagehide`, so cancelled navigations never leave a dead layer. `pageshow` (`persisted === true`) clears the gate and re-syncs from storage; `Forget` (`RESET_SOCIETY`) remains always-allowed.
3. **Note 3 (Clear bus log on Forget)** — `src/mycolink-bus.js`, `src/organisms.js`:
   - Added `clearPackets()` to `createMycoLinkBus` and invoked it inside `RESET_SOCIETY` without appending a post-reset packet, leaving `bus.getPackets().length === 0`.
4. **Note 6a (Off-mode DOM dataset isolation)** — `src/midpoint-adapter.js`:
   - `applyDirectivesToDom` applies baseline directives whenever `state.enabled !== true`, preventing `IMPORT_SPORE` while off from updating `data-mycelium-seed`.
5. **Note 6b (Unknown event guard)** — `src/organisms.js`:
   - Events with unrecognized `type` strings that trigger no built-in handler and no brick effect return `{ state, directives, saved: false }` without incrementing `steps` or writing storage.

## Independent Verification (Measured)

- **Runtime**: Node `v18.20.4` (clean invocation outside package directory)
- **`claude-0108` reproducer (`pause_race.mjs`)**:
  - On untouched `v2.2.0`: **2/3 BROKEN** (Pause and Import wrote forgotten data back; exit code `1`).
  - On `v2.3.0`: **3/3 kept** (`0 case(s) write forgotten data back`; exit code `0`).
- **Module test suite (`tests/test_living_society_layers.mjs`)**: **64/64 assertions passed** (`ALL_TESTS_PASSED`, spore payload `124 B`, total `src/` size `24,540 B`).
- **Unchanged files**: `src/spore-store.js` is byte-identical to `v2.2.0`.
- **Not checked**: Repository-local 11-check consent harness (`readme_tabs.mjs` / `breaks.py`) and Node 22.23.5 environment (not present in this sandbox; ready for Claude's repo-side CI pass).

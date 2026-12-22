/* Headless ES-module verification suite for Living Society v2 (CC0-1.0)
 * Resolves paths via import.meta.url so it runs cleanly from any CWD.
 * Reports exact assertion count dynamically (claude-0071 #4).
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createSporeStore, encodeSpore, decodeSpore, createBaselineState } from "../src/spore-store.js";
import { createMycoLinkBus } from "../src/mycolink-bus.js";
import { createSocietyEngine, deriveMyceliumSeed } from "../src/organisms.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

let assertions = 0;
function check(fn) {
  fn();
  assertions += 1;
}

function makeMockStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    size: () => map.size
  };
}

// 1. Finding #1: Strictly opt-in by default (enabled === false, zero storage writes)
const storage = makeMockStorage();
const store = createSporeStore(storage);
const bus = createMycoLinkBus(12);
const engine = createSocietyEngine({ store, bus });

check(() => assert.equal(engine.getState().enabled, false, "Baseline must start disabled"));
check(() => assert.equal(storage.size(), 0, "Storage must remain untouched before opt-in"));
engine.dispatch({ type: "VOICE_INTERACT", voiceIndex: 0, ts: 1000 });
check(() => assert.equal(engine.getState().steps, 0, "Interactions while off must be strict no-ops"));
check(() => assert.equal(storage.size(), 0, "Still zero writes while off"));

// 2. Opt-in enables learning & persistence
engine.dispatch({ type: "TOGGLE_SOCIETY", enabled: true });
check(() => assert.equal(engine.getState().enabled, true, "Opt-in must enable engine"));
check(() => assert.equal(storage.size(), 1, "Opt-in writes state to storage"));

const r1 = engine.dispatch({ type: "VOICE_INTERACT", voiceIndex: 0, ts: 1000 });
check(() => assert.ok(r1.state.myconet.conductance[0] > 0.25, "Open Jam conductance must rise"));
check(() => assert.ok(r1.state.myconet.shuttleU > 0, "Shuttle must move garden-ward for voice 0"));

const r2 = engine.dispatch({ type: "VOICE_INTERACT", voiceIndex: 0, ts: 1800 });
check(() => assert.ok(r2.state.glion.eFast > r1.state.glion.eFast, "Rapid cadence raises Glion eFast"));

const r3 = engine.dispatch({ type: "CURIOSITY_PULSE", ts: 3000 });
check(() => assert.equal(r3.directives.exploreMode, true, "Curiosity pulse sets exploreMode"));
check(() => assert.notEqual(r3.directives.nextDoorVoice, 0, "Recommended door differs from current voice"));

// 3. Deterministic mycelium seed evolves with conductance
const base = createBaselineState();
check(() => assert.notEqual(deriveMyceliumSeed(base.myconet.conductance), deriveMyceliumSeed(r2.state.myconet.conductance)));

// 4. Spore round-trip (< 500 B) and malformed rejection
const sporeStr = encodeSpore(r2.state);
check(() => assert.ok(sporeStr.length < 500, `Spore too large: ${sporeStr.length} B`));
const decoded = decodeSpore(sporeStr);
check(() => assert.equal(decoded.v, 1));
check(() => assert.equal(decoded.myconet.conductance.length, 9));
check(() => assert.throws(() => decodeSpore("not-valid-base64!!!")));
check(() => assert.throws(() => decodeSpore(JSON.stringify({ v: 99, g: [] }))));

// 5. Finding #3: IMPORT_SPORE updates in-memory engine state atomically and survives next step
const customState = createBaselineState();
customState.myconet.conductance[5] = 0.88; // Strong Mycelia weight
const customSpore = encodeSpore(customState);
engine.dispatch({ type: "IMPORT_SPORE", raw: customSpore });
check(() => assert.equal(engine.getState().myconet.conductance[5], 0.88, "Imported conductance must load into engine"));
const afterNextStep = engine.dispatch({ type: "VOICE_INTERACT", voiceIndex: 2, ts: 4000 });
check(() => assert.ok(afterNextStep.state.myconet.conductance[5] > 0.80, "Imported conductance must NOT be overwritten on next step"));

// 6. Reload persistence & Finding #2: RESET_SOCIETY clears storage and stays OFF
const reloaded = createSocietyEngine({ store, bus });
check(() => assert.equal(reloaded.getState().sessions, 2, "Session counter increments on reload while enabled"));
reloaded.dispatch({ type: "RESET_SOCIETY" });
check(() => assert.equal(reloaded.getState().enabled, false, "Reset must keep society OFF"));
check(() => assert.equal(reloaded.getState().steps, 0, "Reset must restore step count to 0"));
check(() => assert.equal(storage.size(), 0, "Reset must remove storage entry"));

// 6b. Codex codex-0015 regressions: Glion cadence (0.5s vs 8s) & Pause persistence across reload
const fastStorage = makeMockStorage();
const fastEngine = createSocietyEngine({ store: createSporeStore(fastStorage), bus: createMycoLinkBus(12) });
fastEngine.dispatch({ type: "TOGGLE_SOCIETY", enabled: true });
fastEngine.dispatch({ type: "VOICE_INTERACT", voiceIndex: 0, ts: 10000 });
const fastStep = fastEngine.dispatch({ type: "VOICE_INTERACT", voiceIndex: 0, ts: 10500 }); // 0.5s gap

const slowStorage = makeMockStorage();
const slowEngine = createSocietyEngine({ store: createSporeStore(slowStorage), bus: createMycoLinkBus(12) });
slowEngine.dispatch({ type: "TOGGLE_SOCIETY", enabled: true });
slowEngine.dispatch({ type: "VOICE_INTERACT", voiceIndex: 0, ts: 10000 });
const slowStep = slowEngine.dispatch({ type: "VOICE_INTERACT", voiceIndex: 0, ts: 18000 }); // 8.0s gap

check(() => assert.ok(
  fastStep.state.glion.eFast > slowStep.state.glion.eFast + 0.10,
  `0.5s gap eFast (${fastStep.state.glion.eFast}) must exceed 8.0s gap eFast (${slowStep.state.glion.eFast})`
));

fastEngine.dispatch({ type: "TOGGLE_SOCIETY", enabled: false });
const afterPauseReload = createSocietyEngine({ store: createSporeStore(fastStorage), bus: createMycoLinkBus(12) });
check(() => assert.equal(afterPauseReload.getState().enabled, false, "Pause must persist across reload"));

// 7. Finding #4: Relative module size check via import.meta.url
const files = ["spore-store.js", "mycolink-bus.js", "organisms.js", "midpoint-adapter.js"];
let totalBytes = 0;
const sizes = {};
for (const f of files) {
  const b = fs.statSync(path.join(__dirname, "..", "src", f)).size;
  sizes[f] = b;
  totalBytes += b;
}

console.log(JSON.stringify({
  status: "ALL_TESTS_PASSED",
  assertions_passed: assertions,
  spore_bytes: sporeStr.length,
  module_bytes: sizes,
  total_bytes: totalBytes
}, null, 2));

/* Headless ES-module verification suite for Living Society v2.3 (CC0-1.0)
 * Resolves paths via import.meta.url so it runs cleanly from any CWD.
 * Covers v2.1/v2.2 baselines + claude-0108 fixes:
 * - Pre-save storage re-read on TOGGLE_SOCIETY (Pause) and IMPORT_SPORE
 * - pagehide input gate (NOT beforeunload) + pageshow(persisted) recovery
 * - Forget clears MycoLinkBus in-memory message log
 * - IMPORT_SPORE while off keeps baseline data-mycelium-seed in DOM
 * - Unknown event types do not increment steps or write storage
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createSporeStore, encodeSpore, decodeSpore, createBaselineState, DEFAULT_STORAGE_KEY } from "../src/spore-store.js";
import { createMycoLinkBus } from "../src/mycolink-bus.js";
import { createSocietyEngine, deriveMyceliumSeed } from "../src/organisms.js";
import { attachLivingSocietyToMidpoint } from "../src/midpoint-adapter.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

let assertions = 0;
function check(fn) {
  fn();
  assertions += 1;
}

function makeMockStorage(opts = {}) {
  const map = new Map();
  let writes = 0;
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => {
      if (opts.throwOnSet) throw new Error("QuotaExceededError");
      writes += 1;
      map.set(k, String(v));
    },
    removeItem: (k) => {
      if (opts.throwOnRemove) throw new Error("SecurityError");
      map.delete(k);
    },
    size: () => map.size,
    writes: () => writes
  };
}

function makeMockEnv(storage) {
  const winListeners = new Map();
  const root = { dataset: {} };
  const doc = {
    documentElement: root,
    getElementById: () => null
  };
  const win = {
    localStorage: storage,
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, new Set());
      winListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      if (winListeners.has(type)) winListeners.get(type).delete(fn);
    },
    fire(type, ev) {
      const set = winListeners.get(type);
      if (!set) return;
      for (const fn of Array.from(set)) fn(ev);
    },
    listenerCount(type) {
      return winListeners.has(type) ? winListeners.get(type).size : 0;
    }
  };
  return { doc, win, root };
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

// 1b. REVIEW-v2.1: Only strict boolean `true` switches the layer on
for (const badVal of ["true", "false", 1, {}, []]) {
  engine.dispatch({ type: "TOGGLE_SOCIETY", enabled: badVal });
}
check(() => assert.equal(engine.getState().enabled, false, "Non-boolean truthy values must NOT enable"));
check(() => assert.equal(storage.size(), 0, "Non-boolean toggle attempts must NOT write storage"));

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

// 2b. Note 6b: Unknown event type must NOT increment steps or write storage
const stepsBeforeUnknown = engine.getState().steps;
const writesBeforeUnknown = storage.writes();
const unknownRes = engine.dispatch({ type: "UNKNOWN_EVENT_TYPE", ts: 3500 });
check(() => assert.equal(engine.getState().steps, stepsBeforeUnknown, "Unknown event must NOT increment steps"));
check(() => assert.equal(storage.writes(), writesBeforeUnknown, "Unknown event must NOT write storage"));
check(() => assert.equal(unknownRes.saved, false, "Unknown event must report saved=false"));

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
customState.myconet.conductance[5] = 0.88;
const customSpore = encodeSpore(customState);
engine.dispatch({ type: "IMPORT_SPORE", raw: customSpore });
check(() => assert.equal(engine.getState().myconet.conductance[5], 0.88, "Imported conductance must load into engine"));
const afterNextStep = engine.dispatch({ type: "VOICE_INTERACT", voiceIndex: 2, ts: 4000 });
check(() => assert.ok(afterNextStep.state.myconet.conductance[5] > 0.80, "Imported conductance must NOT be overwritten on next step"));

// 6. Reload persistence, Finding #2 & Note 3: RESET_SOCIETY clears storage, stays OFF, and wipes bus log
const reloaded = createSocietyEngine({ store, bus });
check(() => assert.equal(reloaded.getState().sessions, 2, "Session counter increments on reload while enabled"));
check(() => assert.ok(bus.getPackets().length > 0, "Bus has recorded packets before Forget"));
const resetRes = reloaded.dispatch({ type: "RESET_SOCIETY" });
check(() => assert.equal(reloaded.getState().enabled, false, "Reset must keep society OFF"));
check(() => assert.equal(reloaded.getState().steps, 0, "Reset must restore step count to 0"));
check(() => assert.equal(storage.size(), 0, "Reset must remove storage entry"));
check(() => assert.equal(resetRes.cleared, true, "Reset reports cleared=true when removeItem succeeds"));
check(() => assert.equal(bus.getPackets().length, 0, "Forget must clear in-memory bus message log"));

// 6b. Codex codex-0015 regressions: Glion cadence (0.5s vs 8s) & Pause persistence across reload
const fastStorage = makeMockStorage();
const fastEngine = createSocietyEngine({ store: createSporeStore(fastStorage), bus: createMycoLinkBus(12) });
fastEngine.dispatch({ type: "TOGGLE_SOCIETY", enabled: true });
fastEngine.dispatch({ type: "VOICE_INTERACT", voiceIndex: 0, ts: 10000 });
const fastStep = fastEngine.dispatch({ type: "VOICE_INTERACT", voiceIndex: 0, ts: 10500 });

const slowStorage = makeMockStorage();
const slowEngine = createSocietyEngine({ store: createSporeStore(slowStorage), bus: createMycoLinkBus(12) });
slowEngine.dispatch({ type: "TOGGLE_SOCIETY", enabled: true });
slowEngine.dispatch({ type: "VOICE_INTERACT", voiceIndex: 0, ts: 10000 });
const slowStep = slowEngine.dispatch({ type: "VOICE_INTERACT", voiceIndex: 0, ts: 18000 });

check(() => assert.ok(
  fastStep.state.glion.eFast > slowStep.state.glion.eFast + 0.10,
  `0.5s gap eFast (${fastStep.state.glion.eFast}) must exceed 8.0s gap eFast (${slowStep.state.glion.eFast})`
));

fastEngine.dispatch({ type: "TOGGLE_SOCIETY", enabled: false });
const afterPauseReload = createSocietyEngine({ store: createSporeStore(fastStorage), bus: createMycoLinkBus(12) });
check(() => assert.equal(afterPauseReload.getState().enabled, false, "Pause must persist across reload"));

// 7. Cross-tab `storage`, pre-save re-read (interact, pause, import), pagehide vs beforeunload, bfcache
const sharedStorage = makeMockStorage();
const envA = makeMockEnv(sharedStorage);
const envB = makeMockEnv(sharedStorage);
const tabA = attachLivingSocietyToMidpoint(envA.doc, envA.win);
const tabB = attachLivingSocietyToMidpoint(envB.doc, envB.win);

// Note 6a: Importing while layer is off must NOT leak imported data-mycelium-seed into DOM
const baselineSeedStr = envA.root.dataset.myceliumSeed;
tabA.importSpore(customSpore);
check(() => assert.equal(envA.root.dataset.societyEnabled, "false", "Import while off keeps layer disabled"));
check(() => assert.equal(envA.root.dataset.myceliumSeed, baselineSeedStr, "Import while off must keep baseline data-mycelium-seed"));
check(() => assert.equal(sharedStorage.size(), 0, "Import while off must NOT write storage"));

tabA.dispatch({ type: "TOGGLE_SOCIETY", enabled: true });
tabA.dispatch({ type: "VOICE_INTERACT", voiceIndex: 1, ts: 5000 });

// Fire storage event in Tab B; Tab B should adopt enabled=true & steps=1 without incrementing sessions
envB.win.fire("storage", { key: DEFAULT_STORAGE_KEY, storageArea: sharedStorage });
check(() => assert.equal(tabB.engine.getState().enabled, true, "Tab B syncs enabled=true on storage event"));
check(() => assert.equal(tabB.engine.getState().steps, 1, "Tab B syncs steps=1 on storage event"));
check(() => assert.equal(tabB.engine.getState().sessions, 1, "Storage sync must NOT inflate session count"));
check(() => assert.equal(envB.root.dataset.societyEnabled, "true", "Tab B DOM dataset updates on storage sync"));

// claude-0108 #1a: Pre-save race on VOICE_INTERACT
tabB.forget();
check(() => assert.equal(sharedStorage.size(), 0, "Tab B forget clears shared storage"));
const writesBeforeStaleClick = sharedStorage.writes();
tabA.dispatch({ type: "VOICE_INTERACT", voiceIndex: 3, ts: 6000 });
check(() => assert.equal(tabA.engine.getState().enabled, false, "Tab A pre-save re-read honors external Forget"));
check(() => assert.equal(sharedStorage.size(), 0, "Tab A must NOT resurrect stale state after external Forget"));
check(() => assert.equal(sharedStorage.writes(), writesBeforeStaleClick, "Zero writes after honoring external Forget"));

// claude-0108 #1b: Pre-save race on TOGGLE_SOCIETY(false) (Pause)
tabA.dispatch({ type: "TOGGLE_SOCIETY", enabled: true });
tabA.dispatch({ type: "VOICE_INTERACT", voiceIndex: 3, ts: 6100 });
tabB.forget();
const pauseRaceRes = tabA.dispatch({ type: "TOGGLE_SOCIETY", enabled: false });
check(() => assert.equal(sharedStorage.size(), 0, "Pause after external Forget must NOT resurrect forgotten state"));
check(() => assert.equal(pauseRaceRes.saved, false, "Pause after external Forget must report saved=false"));

// claude-0108 #1c: Pre-save race on IMPORT_SPORE (without explicit enable: true)
tabA.dispatch({ type: "TOGGLE_SOCIETY", enabled: true });
tabA.dispatch({ type: "VOICE_INTERACT", voiceIndex: 3, ts: 6200 });
tabB.forget();
const importRaceRes = tabA.dispatch({ type: "IMPORT_SPORE", raw: customSpore });
check(() => assert.equal(sharedStorage.size(), 0, "Import after external Forget must NOT resurrect forgotten state"));
check(() => assert.equal(importRaceRes.saved, false, "Import after external Forget must report saved=false"));

// claude-0108 #2: Gate on pagehide, NOT beforeunload (cancelled navigation must not leave dead layer)
tabA.dispatch({ type: "TOGGLE_SOCIETY", enabled: true });
envA.win.fire("beforeunload", {});
check(() => assert.equal(tabA.isReloading(), false, "beforeunload must NOT lock adapter"));
const afterCancelNav = tabA.dispatch({ type: "VOICE_INTERACT", voiceIndex: 2, ts: 6900 });
check(() => assert.notEqual(afterCancelNav.ignored, true, "Input after beforeunload must still work"));

const writesBeforeHide = sharedStorage.writes();
envA.win.fire("pagehide", {});
check(() => assert.equal(tabA.isReloading(), true, "pagehide marks adapter as reloading"));
const ignoredRes = tabA.dispatch({ type: "VOICE_INTERACT", voiceIndex: 2, ts: 7000 });
check(() => assert.equal(ignoredRes.ignored, true, "Input during pagehide must be ignored"));
check(() => assert.equal(sharedStorage.writes(), writesBeforeHide, "No storage writes while pagehide active"));
const forgetDuringHide = tabA.forget();
check(() => assert.equal(forgetDuringHide.cleared, true, "Forget MUST still execute during pagehide"));
check(() => assert.equal(sharedStorage.size(), 0, "Forget during pagehide clears storage"));

// bfcache pageshow(persisted: true) clears pagehide gate and re-syncs from storage
tabB.dispatch({ type: "TOGGLE_SOCIETY", enabled: true });
tabB.dispatch({ type: "VOICE_INTERACT", voiceIndex: 4, ts: 8000 });
envA.win.fire("pageshow", { persisted: true });
check(() => assert.equal(tabA.isReloading(), false, "pageshow(persisted) clears pagehide gate"));
check(() => assert.equal(tabA.engine.getState().enabled, true, "pageshow(persisted) syncs enabled state"));
check(() => assert.equal(tabA.engine.getState().steps, 1, "pageshow(persisted) syncs latest steps"));

// destroy() detaches listeners cleanly
tabA.destroy();
tabB.destroy();
check(() => assert.equal(envA.win.listenerCount("storage"), 0, "destroy() detaches storage listener"));
check(() => assert.equal(envA.win.listenerCount("pageshow"), 0, "destroy() detaches pageshow listener"));
check(() => assert.equal(envA.win.listenerCount("pagehide"), 0, "destroy() detaches pagehide listener"));
check(() => assert.equal(envA.win.listenerCount("beforeunload"), 0, "beforeunload listener must not be attached"));

// 8. Honest clear failure reporting (Codex lab review caveat)
const failingStorage = makeMockStorage({ throwOnRemove: true });
const failEngine = createSocietyEngine({ store: createSporeStore(failingStorage), bus: createMycoLinkBus(8) });
failEngine.dispatch({ type: "TOGGLE_SOCIETY", enabled: true });
const failReset = failEngine.dispatch({ type: "RESET_SOCIETY" });
check(() => assert.equal(failReset.cleared, false, "RESET_SOCIETY must report cleared=false if removeItem throws"));
check(() => assert.equal(failReset.state.enabled, false, "In-memory state still switches off on failed removeItem"));

// 9. Relative module size check via import.meta.url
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

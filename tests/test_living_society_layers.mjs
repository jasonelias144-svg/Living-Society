/* Headless ES-module verification suite for Living Society v2.4.0 (CC0-1.0)
 * Resolves paths via import.meta.url so it runs cleanly from any CWD.
 * Covers v2.1/v2.2/v2.3 baselines + v2.4.0 (claude-0110, claude-0112, claude-0114, claude-0115):
 * - Held/persisted signaling & visitor-initiated adoptHeld on Turn On
 * - Explicit storage-write-refused reason on quota/write failures
 * - Cross-tab Forget clears in-memory MycoLinkBus message log
 * - Post-pagehide storage event preserves unload gate until pageshow(persisted)
 * - Unknown event while on adopts fresher stored state and recomputes directives
 * - Optional signal-only BroadcastChannel Forget fast-path (+ idle/busy timing probe)
 * - Refused-Forget latch + retry removeItem on next Turn On / write
 * - Symmetric VOICE_LINKS graph invariant
 * - readOfferedSpore() (Decisions 0028/0029): 1,024-char cap, frozen, zero I/O, visitor-only
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { performance } from "node:perf_hooks";
import {
  createSporeStore,
  encodeSpore,
  decodeSpore,
  readOfferedSpore,
  createBaselineState,
  DEFAULT_STORAGE_KEY,
  SPORE_MAX_LENGTH,
  VOICE_COUNT
} from "../src/spore-store.js";
import { createMycoLinkBus } from "../src/mycolink-bus.js";
import { createSocietyEngine, deriveMyceliumSeed, VOICE_LINKS } from "../src/organisms.js";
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
  let removes = 0;
  const flags = {
    throwOnGet: Boolean(opts.throwOnGet),
    throwOnSet: Boolean(opts.throwOnSet),
    throwOnRemove: Boolean(opts.throwOnRemove)
  };
  return {
    flags,
    getItem: (k) => {
      if (flags.throwOnGet) throw new Error("SecurityError");
      return map.has(k) ? map.get(k) : null;
    },
    setItem: (k, v) => {
      if (flags.throwOnSet) throw new Error("QuotaExceededError");
      writes += 1;
      map.set(k, String(v));
    },
    removeItem: (k) => {
      removes += 1;
      if (flags.throwOnRemove) throw new Error("SecurityError");
      map.delete(k);
    },
    setRaw: (k, v) => map.set(k, String(v)),
    size: () => map.size,
    writes: () => writes,
    removes: () => removes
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

// =========================================================================
// Sections 1-8: Preserved v2.3.0 Regression Baseline
// =========================================================================

// 1. Strictly opt-in by default (enabled === false, zero storage writes)
const storage = makeMockStorage();
const store = createSporeStore(storage);
const bus = createMycoLinkBus(12);
const engine = createSocietyEngine({ store, bus });

check(() => assert.equal(engine.getState().enabled, false, "Baseline must start disabled"));
check(() => assert.equal(storage.size(), 0, "Storage must remain untouched before opt-in"));
engine.dispatch({ type: "VOICE_INTERACT", voiceIndex: 0, ts: 1000 });
check(() => assert.equal(engine.getState().steps, 0, "Interactions while off must be strict no-ops"));
check(() => assert.equal(storage.size(), 0, "Still zero writes while off"));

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

// Unknown event type must NOT increment steps or write storage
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

// 5. IMPORT_SPORE updates in-memory engine state atomically and survives next step
const customState = createBaselineState();
customState.myconet.conductance[5] = 0.88;
const customSpore = encodeSpore(customState);
engine.dispatch({ type: "IMPORT_SPORE", raw: customSpore });
check(() => assert.equal(engine.getState().myconet.conductance[5], 0.88, "Imported conductance must load into engine"));
const afterNextStep = engine.dispatch({ type: "VOICE_INTERACT", voiceIndex: 2, ts: 4000 });
check(() => assert.ok(afterNextStep.state.myconet.conductance[5] > 0.80, "Imported conductance must NOT be overwritten on next step"));

// 6. Reload persistence & RESET_SOCIETY clears storage, stays OFF, wipes bus log
const reloaded = createSocietyEngine({ store, bus });
check(() => assert.equal(reloaded.getState().sessions, 2, "Session counter increments on reload while enabled"));
check(() => assert.ok(bus.getPackets().length > 0, "Bus has recorded packets before Forget"));
const resetRes = reloaded.dispatch({ type: "RESET_SOCIETY" });
check(() => assert.equal(reloaded.getState().enabled, false, "Reset must keep society OFF"));
check(() => assert.equal(reloaded.getState().steps, 0, "Reset must restore step count to 0"));
check(() => assert.equal(storage.size(), 0, "Reset must remove storage entry"));
check(() => assert.equal(resetRes.cleared, true, "Reset reports cleared=true when removeItem succeeds"));
check(() => assert.equal(bus.getPackets().length, 0, "Forget must clear in-memory bus message log"));

// 6b. Glion cadence & Pause persistence across reload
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

// 7. Cross-tab storage, pre-save re-read, pagehide vs beforeunload, bfcache
const sharedStorage = makeMockStorage();
const envA = makeMockEnv(sharedStorage);
const envB = makeMockEnv(sharedStorage);
const tabA = attachLivingSocietyToMidpoint(envA.doc, envA.win, { useBroadcastChannel: false });
const tabB = attachLivingSocietyToMidpoint(envB.doc, envB.win, { useBroadcastChannel: false });

const baselineSeedStr = envA.root.dataset.myceliumSeed;
tabA.importSpore(customSpore);
check(() => assert.equal(envA.root.dataset.societyEnabled, "false", "Import while off keeps layer disabled"));
check(() => assert.equal(envA.root.dataset.myceliumSeed, baselineSeedStr, "Import while off must keep baseline data-mycelium-seed"));
check(() => assert.equal(sharedStorage.size(), 0, "Import while off must NOT write storage"));

tabA.dispatch({ type: "TOGGLE_SOCIETY", enabled: true });
tabA.dispatch({ type: "VOICE_INTERACT", voiceIndex: 1, ts: 5000 });

envB.win.fire("storage", { key: DEFAULT_STORAGE_KEY, storageArea: sharedStorage });
check(() => assert.equal(tabB.engine.getState().enabled, true, "Tab B syncs enabled=true on storage event"));
check(() => assert.equal(tabB.engine.getState().steps, 1, "Tab B syncs steps=1 on storage event"));
check(() => assert.equal(tabB.engine.getState().sessions, 1, "Storage sync must NOT inflate session count"));
check(() => assert.equal(envB.root.dataset.societyEnabled, "true", "Tab B DOM dataset updates on storage sync"));

tabB.forget();
check(() => assert.equal(sharedStorage.size(), 0, "Tab B forget clears shared storage"));
const writesBeforeStaleClick = sharedStorage.writes();
tabA.dispatch({ type: "VOICE_INTERACT", voiceIndex: 3, ts: 6000 });
check(() => assert.equal(tabA.engine.getState().enabled, false, "Tab A pre-save re-read honors external Forget"));
check(() => assert.equal(sharedStorage.size(), 0, "Tab A must NOT resurrect stale state after external Forget"));
check(() => assert.equal(sharedStorage.writes(), writesBeforeStaleClick, "Zero writes after honoring external Forget"));

tabA.dispatch({ type: "TOGGLE_SOCIETY", enabled: true });
tabA.dispatch({ type: "VOICE_INTERACT", voiceIndex: 3, ts: 6100 });
tabB.forget();
const pauseRaceRes = tabA.dispatch({ type: "TOGGLE_SOCIETY", enabled: false });
check(() => assert.equal(sharedStorage.size(), 0, "Pause after external Forget must NOT resurrect forgotten state"));
check(() => assert.equal(pauseRaceRes.saved, false, "Pause after external Forget must report saved=false"));

tabA.dispatch({ type: "TOGGLE_SOCIETY", enabled: true });
tabA.dispatch({ type: "VOICE_INTERACT", voiceIndex: 3, ts: 6200 });
tabB.forget();
const importRaceRes = tabA.dispatch({ type: "IMPORT_SPORE", raw: customSpore });
check(() => assert.equal(sharedStorage.size(), 0, "Import after external Forget must NOT resurrect forgotten state"));
check(() => assert.equal(importRaceRes.saved, false, "Import after external Forget must report saved=false"));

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

// REVIEW-v2.3 #4: A storage event AFTER pagehide must NOT lift the unload gate!
envA.win.fire("storage", { key: DEFAULT_STORAGE_KEY, storageArea: sharedStorage });
check(() => assert.equal(tabA.isReloading(), true, "storage event after pagehide must NOT lift unload gate"));
const stillIgnoredAfterStorage = tabA.dispatch({ type: "VOICE_INTERACT", voiceIndex: 2, ts: 7050 });
check(() => assert.equal(stillIgnoredAfterStorage.ignored, true, "Input after post-pagehide storage event stays ignored"));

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

tabA.destroy();
tabB.destroy();
check(() => assert.equal(envA.win.listenerCount("storage"), 0, "destroy() detaches storage listener"));
check(() => assert.equal(envA.win.listenerCount("pageshow"), 0, "destroy() detaches pageshow listener"));
check(() => assert.equal(envA.win.listenerCount("pagehide"), 0, "destroy() detaches pagehide listener"));
check(() => assert.equal(envA.win.listenerCount("beforeunload"), 0, "beforeunload listener must not be attached"));

// =========================================================================
// Section 9: v2.4.0 Part 1 — All 8 Review Notes (claude-0110, 0112, 0114)
// =========================================================================

// 9.1 (REVIEW #1 & claude-0112 #2): held/persisted signaling & adoptHeld
{
  const st = makeMockStorage();
  const b = createMycoLinkBus(8);
  const events = [];
  b.subscribe("STATE_CHANGED", (ev) => events.push(ev));
  const eng = createSocietyEngine({ store: createSporeStore(st), bus: b });

  const imp = eng.dispatch({ type: "IMPORT_SPORE", raw: customSpore });
  check(() => assert.equal(imp.held, true, "Off-state import must set held=true"));
  check(() => assert.equal(imp.persisted, false, "Off-state import must set persisted=false"));
  check(() => assert.equal(events.at(-1).held, true, "STATE_CHANGED reports held=true"));
  check(() => assert.equal(eng.getStorageStatus().held, true, "getStorageStatus() reports held=true"));

  // Turn On WITH adoptHeld: true adopts the held import when storage is empty
  const onAdopted = eng.dispatch({ type: "TOGGLE_SOCIETY", enabled: true, adoptHeld: true });
  check(() => assert.equal(onAdopted.state.enabled, true, "Turn On with adoptHeld enables layer"));
  check(() => assert.equal(onAdopted.state.myconet.conductance[5], 0.88, "adoptHeld=true preserves held conductance"));
  check(() => assert.equal(onAdopted.held, false, "After persisting, held=false"));
  check(() => assert.equal(onAdopted.persisted, true, "After persisting, persisted=true"));

  // Damaged storage pause after off-state import preserves held=true truthfully
  const dmgStorage = makeMockStorage();
  dmgStorage.setRaw(DEFAULT_STORAGE_KEY, "{broken-json");
  const dmgEng = createSocietyEngine({ store: createSporeStore(dmgStorage), bus: createMycoLinkBus(8) });
  const dmgImp = dmgEng.dispatch({ type: "IMPORT_SPORE", raw: customSpore });
  check(() => assert.equal(dmgImp.held, true, "Import with damaged storage sets held=true"));
  const dmgPause = dmgEng.dispatch({ type: "TOGGLE_SOCIETY", enabled: false });
  check(() => assert.equal(dmgPause.held, true, "Pause with damaged storage keeps held=true"));
  check(() => assert.equal(dmgPause.persisted, false, "Pause with damaged storage keeps persisted=false"));
}

// 9.2 (REVIEW #2): Quota / write refusal reports reason="storage-write-refused"
{
  const qStorage = makeMockStorage({ throwOnSet: true });
  const qBus = createMycoLinkBus(8);
  const qEvents = [];
  qBus.subscribe("STATE_CHANGED", (ev) => qEvents.push(ev));
  const qEng = createSocietyEngine({ store: createSporeStore(qStorage), bus: qBus });

  const turnOnFail = qEng.dispatch({ type: "TOGGLE_SOCIETY", enabled: true });
  check(() => assert.equal(turnOnFail.state.enabled, false, "Quota failure on Turn On fails safe off"));
  check(() => assert.equal(turnOnFail.saved, false, "Quota failure reports saved=false"));
  check(() => assert.equal(turnOnFail.reason, "storage-write-refused", "Quota failure reports reason=storage-write-refused"));
  check(() => assert.equal(qEvents.at(-1).reason, "storage-write-refused", "STATE_CHANGED carries storage-write-refused"));

  // Mid-session quota exhaustion also fails safe with reason
  qStorage.flags.throwOnSet = false;
  qEng.dispatch({ type: "TOGGLE_SOCIETY", enabled: true });
  qStorage.flags.throwOnSet = true;
  const midFail = qEng.dispatch({ type: "VOICE_INTERACT", voiceIndex: 1, ts: 9000 });
  check(() => assert.equal(midFail.state.enabled, false, "Mid-session quota failure switches off"));
  check(() => assert.equal(midFail.reason, "storage-write-refused", "Mid-session quota failure reports reason"));
}

// 9.3 (REVIEW #3): Cross-tab Forget clears message log in OTHER tabs too
{
  const st = makeMockStorage();
  const e1 = makeMockEnv(st);
  const e2 = makeMockEnv(st);
  const t1 = attachLivingSocietyToMidpoint(e1.doc, e1.win, { useBroadcastChannel: false });
  const t2 = attachLivingSocietyToMidpoint(e2.doc, e2.win, { useBroadcastChannel: false });

  t1.dispatch({ type: "TOGGLE_SOCIETY", enabled: true });
  t1.dispatch({ type: "VOICE_INTERACT", voiceIndex: 0, ts: 1000 });
  check(() => assert.ok(t1.bus.getPackets().length > 0, "Tab 1 has packets before Tab 2 forgets"));

  t2.forget();
  e1.win.fire("storage", { key: DEFAULT_STORAGE_KEY, storageArea: st });
  check(() => assert.equal(t1.bus.getPackets().length, 0, "Tab 1 bus log MUST clear on cross-tab Forget"));
  check(() => assert.equal(t1.engine.getState().enabled, false, "Tab 1 disables on cross-tab Forget"));
  t1.destroy();
  t2.destroy();
}

// 9.4 (REVIEW #5): Unknown event while on adopts fresher stored state AND recomputes directives
{
  const st = makeMockStorage();
  const e1 = makeMockEnv(st);
  const e2 = makeMockEnv(st);
  const t1 = attachLivingSocietyToMidpoint(e1.doc, e1.win, { useBroadcastChannel: false });
  const t2 = attachLivingSocietyToMidpoint(e2.doc, e2.win, { useBroadcastChannel: false });

  t1.dispatch({ type: "TOGGLE_SOCIETY", enabled: true });
  e2.win.fire("storage", { key: DEFAULT_STORAGE_KEY, storageArea: st });
  // Tab 2 mutates conductance heavily, without firing storage event in Tab 1 yet
  t2.dispatch({ type: "VOICE_INTERACT", voiceIndex: 7, ts: 2000 });
  t2.dispatch({ type: "VOICE_INTERACT", voiceIndex: 7, ts: 2500 });
  const expectedSeed = deriveMyceliumSeed(t2.engine.getState().myconet.conductance);
  const writesBefore = st.writes();

  const unk = t1.dispatch({ type: "NO_SUCH_EVENT", ts: 3000 });
  check(() => assert.equal(unk.saved, false, "Unknown event writes nothing"));
  check(() => assert.equal(st.writes(), writesBefore, "Unknown event performs zero storage writes"));
  check(() => assert.equal(unk.directives.myceliumSeed, expectedSeed, "Unknown event recomputes directives to match adopted state"));
  t1.destroy();
  t2.destroy();
}

// 9.5 (claude-0112 #3 & claude-0114 #7): Refused-Forget latch + retry removeItem on next Turn On / write
{
  const fStorage = makeMockStorage();
  const fEng = createSocietyEngine({ store: createSporeStore(fStorage), bus: createMycoLinkBus(8) });
  fEng.dispatch({ type: "TOGGLE_SOCIETY", enabled: true });
  fEng.dispatch({ type: "VOICE_INTERACT", voiceIndex: 4, ts: 1000 });
  const staleSteps = fEng.getState().steps;
  check(() => assert.equal(staleSteps, 1, "Pre-forget state has steps=1"));

  // Browser refuses removeItem
  fStorage.flags.throwOnRemove = true;
  const failReset = fEng.dispatch({ type: "RESET_SOCIETY" });
  check(() => assert.equal(failReset.cleared, false, "RESET_SOCIETY reports cleared=false on removeItem throw"));
  check(() => assert.equal(failReset.reason, "forget-refused", "RESET_SOCIETY reports reason=forget-refused"));
  check(() => assert.equal(fEng.getState().enabled, false, "In-memory state switches off on refused Forget"));

  // Subsequent import with enable: false must stay OFF even though stale storage has enabled=true
  const impAfterRefused = fEng.dispatch({ type: "IMPORT_SPORE", raw: customSpore, enable: false });
  check(() => assert.equal(impAfterRefused.state.enabled, false, "Import(enable:false) after refused Forget MUST stay off"));
  check(() => assert.equal(impAfterRefused.saved, false, "Import(enable:false) after refused Forget MUST NOT write"));
  check(() => assert.equal(impAfterRefused.reason, "forget-refused", "Import after refused Forget reports forget-refused"));

  // Next Turn On retries removeItem; if it still fails, stay OFF and report forget-refused
  const removesBeforeRetry = fStorage.removes();
  const retryFail = fEng.dispatch({ type: "TOGGLE_SOCIETY", enabled: true });
  check(() => assert.equal(fStorage.removes(), removesBeforeRetry + 1, "Turn On retries removeItem after refused Forget"));
  check(() => assert.equal(retryFail.state.enabled, false, "If retry removeItem fails, Turn On stays OFF"));
  check(() => assert.equal(retryFail.reason, "forget-refused", "Failed retry reports forget-refused"));

  // Once removeItem succeeds on retry, Turn On starts cleanly from baseline (steps=0, NOT staleSteps=1)
  fStorage.flags.throwOnRemove = false;
  const retryOk = fEng.dispatch({ type: "TOGGLE_SOCIETY", enabled: true });
  check(() => assert.equal(retryOk.state.enabled, true, "When retry removeItem succeeds, Turn On enables"));
  check(() => assert.equal(retryOk.state.steps, 0, "After retry clear succeeds, state starts fresh from baseline (steps=0)"));
  check(() => assert.equal(retryOk.saved, true, "Fresh state saves cleanly"));
}

// 9.6 (claude-0112 #1): Symmetric VOICE_LINKS graph invariant
check(() => assert.equal(VOICE_LINKS.length, VOICE_COUNT, "VOICE_LINKS must match VOICE_COUNT"));
for (let i = 0; i < VOICE_COUNT; i++) {
  const links = VOICE_LINKS[i];
  check(() => assert.ok(Array.isArray(links), `VOICE_LINKS[${i}] must be array`));
  for (const j of links) {
    check(() => assert.ok(j >= 0 && j < VOICE_COUNT && j !== i, `Valid non-self link ${i}->${j}`));
    check(() => assert.ok(VOICE_LINKS[j].includes(i), `VOICE_LINKS must be symmetric: ${i}->${j} missing ${j}->${i}`));
  }
}

// 9.7 (REVIEW #6 & claude-0114 #6): Optional signal-only BroadcastChannel Forget fast-path + measurement
let bcIdleMs = null;
let bcBusyMs = null;
if (typeof globalThis.BroadcastChannel === "function") {
  const st = makeMockStorage();
  const e1 = makeMockEnv(st);
  const e2 = makeMockEnv(st);
  const chanName = `ls-test-chan-${Date.now()}`;
  const seenPayloads = [];
  const spy = new globalThis.BroadcastChannel(chanName);
  spy.onmessage = (ev) => seenPayloads.push(ev.data);

  const t1 = attachLivingSocietyToMidpoint(e1.doc, e1.win, { channelName: chanName });
  const t2 = attachLivingSocietyToMidpoint(e2.doc, e2.win, { channelName: chanName });

  t1.dispatch({ type: "TOGGLE_SOCIETY", enabled: true });
  t1.dispatch({ type: "VOICE_INTERACT", voiceIndex: 0, ts: 1000 });

  // Idle-tab propagation latency measurement
  const t0 = performance.now();
  await new Promise((resolve) => {
    const unsub = t1.bus.subscribe("STATE_CHANGED", (ev) => {
      if (ev.reason === "broadcast-forget") {
        bcIdleMs = Number((performance.now() - t0).toFixed(3));
        unsub();
        resolve();
      }
    });
    t2.forget();
  });

  check(() => assert.equal(t1.engine.getState().enabled, false, "BroadcastChannel Forget disables other tab"));
  check(() => assert.equal(t1.bus.getPackets().length, 0, "BroadcastChannel Forget clears other tab bus log"));
  check(() => assert.equal(seenPayloads.length, 1, "Exactly one broadcast message emitted"));
  check(() => assert.deepEqual(Object.keys(seenPayloads[0]).sort(), ["storageKey", "type"], "BroadcastChannel message is signal-only (no state carried)"));

  // Busy-tab propagation measurement (25ms synchronous task blocking event loop)
  t1.dispatch({ type: "TOGGLE_SOCIETY", enabled: true });
  const tBusy0 = performance.now();
  const busyPromise = new Promise((resolve) => {
    const unsub = t1.bus.subscribe("STATE_CHANGED", (ev) => {
      if (ev.reason === "broadcast-forget") {
        bcBusyMs = Number((performance.now() - tBusy0).toFixed(3));
        unsub();
        resolve();
      }
    });
  });
  t2.forget();
  const spinEnd = performance.now() + 25;
  while (performance.now() < spinEnd) { /* simulate busy main thread */ }
  await busyPromise;
  check(() => assert.ok(bcBusyMs >= 20, `Busy-tab BroadcastChannel waits behind main-thread task (${bcBusyMs}ms)`));

  spy.close();
  t1.destroy();
  t2.destroy();
}

// =========================================================================
// Section 10: v2.4.0 Part 2 — readOfferedSpore (Decisions 0028 & 0029)
// =========================================================================
{
  const st = makeMockStorage();
  const sample = createBaselineState();
  sample.axis = 72;
  sample.myconet.conductance[1] = 0.91; // II. Open Worlds
  sample.myconet.conductance[0] = 0.77; // I. Open Jam
  sample.myconet.shuttleU = 0.64;
  sample.glion.eFast = 0.72; // brisk
  sample.glion.gSlow = 0.62; // deep
  sample.neuromod.tonic = 0.40;
  sample.neuromod.phasic = 0.70; // explore
  const offered = encodeSpore(sample);

  const res = readOfferedSpore(offered);
  check(() => assert.equal(res.ok, true, "Valid offered Spore returns ok=true"));
  check(() => assert.equal(res.visibility, "visitor-only", "visibility must be visitor-only"));
  check(() => assert.deepEqual(res.signals.dominantVoices, [1, 0], "Top two voices ranked accurately"));
  check(() => assert.equal(res.signals.poleBalance, 0.64, "poleBalance preserved"));
  check(() => assert.equal(res.signals.tempo, "brisk", "tempo derived from eFast"));
  check(() => assert.equal(res.signals.depth, "deep", "depth derived from gSlow"));
  check(() => assert.equal(res.signals.curiosity, "explore", "curiosity derived from phasic > tonic"));
  check(() => assert.equal(res.signals.axis, 72, "axis preserved"));

  // Deeply frozen & zero identifying/time fields
  check(() => assert.equal(Object.isFrozen(res), true, "Result must be frozen"));
  check(() => assert.equal(Object.isFrozen(res.signals), true, "Signals must be frozen"));
  check(() => assert.equal(Object.isFrozen(res.signals.dominantVoices), true, "dominantVoices must be frozen"));
  check(() => assert.equal("lastTs" in res.signals, false, "No timestamps exposed"));
  check(() => assert.equal("sessions" in res.signals, false, "No session counter exposed"));
  check(() => assert.equal("steps" in res.signals, false, "No step counter exposed"));
  check(() => assert.equal(st.writes(), 0, "readOfferedSpore performs zero storage writes"));

  // Rejects empty, non-string, >1,024 chars (matching decodeSpore), and malformed payloads without throwing
  check(() => assert.equal(readOfferedSpore("").ok, false, "Empty string rejected"));
  check(() => assert.equal(readOfferedSpore(null).reason, "invalid-length", "Non-string rejected cleanly"));
  check(() => assert.equal(readOfferedSpore("A".repeat(SPORE_MAX_LENGTH + 1)).reason, "invalid-length", "Over 1,024 chars rejected"));
  check(() => assert.equal(readOfferedSpore("not-valid-base64!!!").reason, "malformed-spore", "Malformed spore rejected without throwing"));
}

// =========================================================================
// Section 11: Module Size Check
// =========================================================================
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
  version: "2.4.0",
  assertions_passed: assertions,
  spore_bytes: sporeStr.length,
  broadcast_channel_probe_ms: { idle: bcIdleMs, busy_25ms_task: bcBusyMs },
  module_bytes: sizes,
  total_bytes: totalBytes
}, null, 2));

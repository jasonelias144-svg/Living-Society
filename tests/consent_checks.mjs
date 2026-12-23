/* Consent checks for the Living Society layer (CC0-1.0).
 *
 * Usage (from the repository root): node tests/consent_checks.mjs
 *
 * Gemini's own test (tests/test_living_society_layers.mjs) covers opt-in,
 * reset, import and pause. These checks add the cases it leaves out, each a
 * promise the repository's rules make to a visitor: nothing is written before
 * the visitor turns the layer on, turning it off stays off, forgetting removes
 * everything, and a malformed or oversized code is refused without writing.
 * They also run the page adapter against a small stand-in for the browser, so
 * that attaching it writes nothing either.
 *
 * Written by Claude (AI), technical lead, 2026-12-22. Gemini's files are not
 * changed.
 */
import assert from "node:assert/strict";
import { createSporeStore, encodeSpore, decodeSpore, createBaselineState, sanitizeState, DEFAULT_STORAGE_KEY } from "../src/spore-store.js";
import { createMycoLinkBus } from "../src/mycolink-bus.js";
import { createSocietyEngine } from "../src/organisms.js";
import { attachLivingSocietyToMidpoint } from "../src/midpoint-adapter.js";

let passed = 0;
let failed = 0;
function check(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`ok - ${name}`);
  } catch (err) {
    failed += 1;
    console.log(`not ok - ${name}: ${err.message}`);
  }
}

// A storage stand-in that counts every write.
function countingStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  const log = { set: 0, remove: 0 };
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { log.set += 1; map.set(k, String(v)); },
    removeItem: (k) => { log.remove += 1; map.delete(k); },
    has: (k) => map.has(k),
    size: () => map.size,
    log
  };
}

function engineWith(storage) {
  return createSocietyEngine({ store: createSporeStore(storage), bus: createMycoLinkBus(8) });
}

const KINDS = ["VOICE_INTERACT", "AXIS_MOVED", "CURIOSITY_PULSE"];

check("never turned on: every kind of event writes nothing", () => {
  const s = countingStorage();
  const e = engineWith(s);
  for (const type of KINDS) e.dispatch({ type, voiceIndex: 3, axis: 80, ts: 5000 });
  assert.equal(s.log.set, 0);
  assert.equal(e.getState().steps, 0);
});

check("never turned on: turning it off writes nothing", () => {
  const s = countingStorage();
  const e = engineWith(s);
  e.dispatch({ type: "TOGGLE_SOCIETY", enabled: false });
  assert.equal(s.log.set, 0);
  assert.equal(s.size(), 0);
});

check("never turned on: importing a code writes nothing and leaves it off", () => {
  const s = countingStorage();
  const e = engineWith(s);
  e.dispatch({ type: "IMPORT_SPORE", raw: encodeSpore(createBaselineState()) });
  assert.equal(s.log.set, 0);
  assert.equal(e.getState().enabled, false);
});

check("a code can't switch the layer on by itself", () => {
  const raw = Buffer.from(JSON.stringify({ v: 1, s: 3, a: 50, u: 0, e: 30, gs: 25, nt: 55, np: 35,
    g: Array(9).fill(25), enabled: true })).toString("base64");
  assert.equal(decodeSpore(raw).enabled, false, "the decoder must ignore an enabled field");
  const s = countingStorage();
  const e = engineWith(s);
  e.dispatch({ type: "IMPORT_SPORE", raw });
  assert.equal(e.getState().enabled, false);
  assert.equal(s.log.set, 0);
});

check("an oversized or malformed code is refused, and nothing is written", () => {
  const s = countingStorage();
  const e = engineWith(s);
  e.dispatch({ type: "TOGGLE_SOCIETY", enabled: true });
  const writes = s.log.set;
  // A well-formed code padded past the 1,024-character limit: only the limit refuses it.
  const valid = JSON.stringify({ v: 1, s: 1, a: 50, u: 0, e: 30, gs: 25, nt: 55, np: 35, g: Array(9).fill(25) });
  const padded = valid.slice(0, -1) + " ".repeat(1100) + "}";
  assert.doesNotThrow(() => JSON.parse(padded));
  assert.throws(() => e.dispatch({ type: "IMPORT_SPORE", raw: padded }), /length/);
  assert.throws(() => e.dispatch({ type: "IMPORT_SPORE", raw: "{\"v\":1,\"g\":[1,2]}" }));
  assert.equal(s.log.set, writes);
});

check("stored data is on only if it says enabled: true exactly", () => {
  for (const v of ["true", 1, "yes", null, undefined, {}]) {
    assert.equal(sanitizeState({ enabled: v }).enabled, false, `enabled: ${JSON.stringify(v)}`);
  }
  assert.equal(sanitizeState({ enabled: true }).enabled, true);
});

check("corrupt stored data loads as the baseline, off, without an error", () => {
  const s = countingStorage({ [DEFAULT_STORAGE_KEY]: "{not json" });
  const e = engineWith(s);
  assert.equal(e.getState().enabled, false);
  assert.equal(s.log.set, 0);
});

check("after forgetting, nothing is stored and events write nothing", () => {
  const s = countingStorage();
  const e = engineWith(s);
  e.dispatch({ type: "TOGGLE_SOCIETY", enabled: true });
  e.dispatch({ type: "VOICE_INTERACT", voiceIndex: 1, ts: 1000 });
  e.dispatch({ type: "RESET_SOCIETY" });
  assert.equal(s.has(DEFAULT_STORAGE_KEY), false);
  const writes = s.log.set;
  for (const type of KINDS) e.dispatch({ type, voiceIndex: 2, axis: 10, ts: 2000 });
  assert.equal(s.log.set, writes);
  assert.equal(engineWith(s).getState().enabled, false);
});

check("after turning it off, events write nothing and it stays off on reload", () => {
  const s = countingStorage();
  const e = engineWith(s);
  e.dispatch({ type: "TOGGLE_SOCIETY", enabled: true });
  e.dispatch({ type: "VOICE_INTERACT", voiceIndex: 1, ts: 1000 });
  e.dispatch({ type: "TOGGLE_SOCIETY", enabled: false });
  const writes = s.log.set;
  for (const type of KINDS) e.dispatch({ type, voiceIndex: 2, axis: 10, ts: 2000 });
  assert.equal(s.log.set, writes);
  assert.equal(engineWith(s).getState().enabled, false);
});

check("after turning it off, importing a code writes nothing and leaves it off", () => {
  const s = countingStorage();
  const e = engineWith(s);
  e.dispatch({ type: "TOGGLE_SOCIETY", enabled: true });
  e.dispatch({ type: "VOICE_INTERACT", voiceIndex: 1, ts: 1000 });
  e.dispatch({ type: "TOGGLE_SOCIETY", enabled: false });
  const writes = s.log.set;
  e.dispatch({ type: "IMPORT_SPORE", raw: encodeSpore(createBaselineState()) });
  assert.equal(s.log.set, writes);
  assert.equal(e.getState().enabled, false);
  assert.equal(engineWith(s).getState().enabled, false);
});

// A small stand-in for the page: the three elements the adapter looks for, and
// three voice buttons in the voice list.
function fakePage(storage) {
  const handlers = {};
  const buttons = [0, 1, 2].map((i) => ({ i }));
  buttons.forEach((b) => { b.closest = () => b; });
  const element = (id) => ({
    id, value: "50",
    addEventListener: (type, fn) => { handlers[`${id}:${type}`] = fn; },
    querySelectorAll: () => (id === "voiceList" ? buttons : []),
  });
  const els = { axisSlider: element("axisSlider"), voiceList: element("voiceList"), mycelium: element("mycelium") };
  const doc = { getElementById: (id) => els[id] || null, documentElement: { dataset: {} } };
  const win = { localStorage: storage };
  return { doc, win, handlers, buttons };
}

check("attaching the adapter, and using the page while off, writes nothing", () => {
  const s = countingStorage();
  const { doc, win, handlers, buttons } = fakePage(s);
  const api = attachLivingSocietyToMidpoint(doc, win);
  handlers["axisSlider:change"]();
  handlers["voiceList:click"]({ target: buttons[1] });
  assert.equal(s.log.set, 0);
  assert.equal(api.engine.getState().enabled, false);
  assert.equal(api.engine.getState().steps, 0);
  // The same two handlers do learn once the visitor turns the layer on,
  // so the check above isn't passing because they never fire.
  api.engine.dispatch({ type: "TOGGLE_SOCIETY", enabled: true });
  handlers["voiceList:click"]({ target: buttons[1] });
  handlers["axisSlider:change"]();
  assert.equal(api.engine.getState().steps, 2);
  assert.equal(api.engine.getState().lastVoice, 1);
});

// Since v2.3 each event re-reads storage first, and that read also stops an
// event while off. This check keeps the engine's own off-check covered on its
// own: when storage can't be read, that re-read can't help.
check("when stored data can't be read, events while off still write nothing", () => {
  const s = countingStorage();
  s.getItem = () => { throw new Error("blocked"); };
  const e = engineWith(s);
  for (const type of KINDS) e.dispatch({ type, voiceIndex: 3, axis: 80, ts: 5000 });
  assert.equal(s.log.set, 0);
  assert.equal(e.getState().steps, 0);
});

check("when stored data can't be read, a pause and an import while off write nothing and leave it off", () => {
  const s = countingStorage();
  s.getItem = () => { throw new Error("blocked"); };
  const e = engineWith(s);
  e.dispatch({ type: "TOGGLE_SOCIETY", enabled: false });
  e.dispatch({ type: "IMPORT_SPORE", raw: encodeSpore(createBaselineState()) });
  assert.equal(s.log.set, 0);
  assert.equal(e.getState().enabled, false);
});

check("the page's importSpore turns the layer on only for enable === true", () => {
  const s = countingStorage();
  const { doc, win } = fakePage(s);
  const api = attachLivingSocietyToMidpoint(doc, win);
  for (const enable of ["true", "false", 1, {}]) api.importSpore(encodeSpore(createBaselineState()), { enable });
  assert.equal(s.log.set, 0);
  assert.equal(api.engine.getState().enabled, false);
});

check("an adapter whose storage throws still loads, off", () => {
  const { doc } = fakePage(null);
  const win = {};
  Object.defineProperty(win, "localStorage", { get() { throw new Error("blocked"); } });
  const api = attachLivingSocietyToMidpoint(doc, win);
  assert.equal(api.engine.getState().enabled, false);
});

console.log(`${passed} consent checks passed, ${failed} failed`);
if (failed) process.exitCode = 1;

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
 * From version 2.4 they also check what that version newly promises: a
 * Spore offered to another page is read without keeping or sending anything;
 * the channel between tabs carries only the word that a Forget happened; a
 * write the browser refuses leaves the layer off; and after a Forget the
 * browser refuses, events, imports and Turn on in this tab don't bring the
 * data back (docs/REVIEW-v2.4.md, note 2, says how it still comes back).
 *
 * Written by Claude (AI), technical lead, 2026-12-22; version 2.4's checks
 * added 2026-12-24. Gemini's files are not changed.
 */
import "./node-channel.mjs"; // see that file: lets the test end under Node
import assert from "node:assert/strict";
import { createSporeStore, encodeSpore, decodeSpore, createBaselineState, sanitizeState, DEFAULT_STORAGE_KEY, readOfferedSpore } from "../src/spore-store.js";
import * as sporeStore from "../src/spore-store.js";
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
  // The limit is on the code as given, base64 included, not on what it decodes to.
  const shorter = valid.slice(0, -1) + " ".repeat(800) + "}";
  const b64 = Buffer.from(shorter, "utf8").toString("base64");
  assert.ok(shorter.length <= 1024 && b64.length > 1024);
  assert.throws(() => e.dispatch({ type: "IMPORT_SPORE", raw: b64 }), /length/);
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

// ---- Version 2.4.

// A stand-in for BroadcastChannel that records what is posted, and lets a
// test deliver a message as another tab would.
function spyChannel() {
  const posted = [];
  const listeners = [];
  class Spy {
    constructor(name) { this.name = name; }
    postMessage(data) { posted.push(JSON.parse(JSON.stringify(data))); }
    addEventListener(type, fn) { if (type === "message") listeners.push(fn); }
    removeEventListener() {}
    close() {}
  }
  return { Spy, posted, deliver: (data) => listeners.forEach((fn) => fn({ data })) };
}

check("readOfferedSpore keeps nothing, sends nothing and never throws", () => {
  // Node lacks some of a browser's names (Image, self, caches...); they are
  // trapped all the same, so code that looks for them first is caught.
  const traps = ["localStorage", "sessionStorage", "indexedDB", "fetch", "XMLHttpRequest", "WebSocket",
    "BroadcastChannel", "navigator", "document", "window", "setTimeout", "queueMicrotask", "postMessage",
    "self", "top", "parent", "opener", "frames", "location", "open", "Image", "EventSource", "Worker",
    "SharedWorker", "caches", "cookieStore", "importScripts", "RTCPeerConnection"];
  const saved = {};
  const touched = [];
  // (Node's fetch adds its own dispatcher symbol when it first loads; that
  // one is Node's, so it is left out.)
  const names = () => JSON.stringify(Reflect.ownKeys(globalThis).map(String).filter((k) => !k.startsWith("Symbol(undici.")).sort());
  const before = names();
  for (const name of traps) {
    saved[name] = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, get() { touched.push(name); return undefined; } });
  }
  let results;
  try {
    const good = encodeSpore(createBaselineState());
    const inputs = [good, " " + good + " ", "", "   ", "x".repeat(1025), "not a spore", "{\"v\":2}", null, undefined, 5, {}, [],
      { toString() { throw new Error("hostile"); } }, JSON.stringify({ v: 1, g: [1e400, -0, "x", null, 25, 25, 25, 25, 25] })];
    results = inputs.map((x) => readOfferedSpore(x));
    results.push(readOfferedSpore(good));
  } finally {
    for (const name of traps) {
      if (saved[name]) Object.defineProperty(globalThis, name, saved[name]); else delete globalThis[name];
    }
  }
  assert.deepEqual(touched, []);
  assert.equal(names(), before);
  for (const r of results) {
    assert.ok(Object.isFrozen(r));
    if (r.ok) {
      assert.deepEqual(Object.keys(r).sort(), ["ok", "signals", "visibility"]);
      assert.equal(r.visibility, "visitor-only");
      assert.ok(Object.isFrozen(r.signals) && Object.isFrozen(r.signals.dominantVoices));
      assert.deepEqual(Object.keys(r.signals).sort(), ["axis", "curiosity", "depth", "dominantVoices", "poleBalance", "tempo"]);
    } else {
      assert.deepEqual(Object.keys(r).sort(), ["ok", "reason"]);
    }
  }
  // The same code reads the same before and after other codes: no memory.
  assert.deepEqual(results[0], results[results.length - 1]);
  // And the module hands out only what it did, so nothing it keeps can be read back.
  assert.deepEqual(Object.keys(sporeStore).sort(), ["DEFAULT_STORAGE_KEY", "SPORE_MAX_LENGTH", "SPORE_SCHEMA_VERSION", "VOICE_COUNT",
    "clamp", "createBaselineState", "createSporeStore", "decodeSpore", "encodeSpore", "readOfferedSpore", "sanitizeState"]);
});

check("readOfferedSpore and decodeSpore share the 1,024-character limit", () => {
  const pad = (n) => {
    const base = JSON.stringify({ v: 1, s: 2, a: 50, u: 0, e: 30, gs: 25, nt: 55, np: 35, g: [25, 25, 25, 25, 25, 25, 25, 25, 25], pad: "" });
    return base.replace('"pad":""', '"pad":"' + "p".repeat(n - base.length) + '"');
  };
  assert.equal(pad(1024).length, 1024);
  assert.equal(readOfferedSpore(pad(1024)).ok, true);
  assert.doesNotThrow(() => decodeSpore(pad(1024)));
  assert.deepEqual(readOfferedSpore(pad(1025)), { ok: false, reason: "invalid-length" });
  assert.throws(() => decodeSpore(pad(1025)));
});

check("the channel between tabs carries only the word that a Forget happened, and only when it did", () => {
  const s = countingStorage();
  const { doc, win } = fakePage(s);
  const ch = spyChannel();
  const api = attachLivingSocietyToMidpoint(doc, win, { BroadcastChannelCtor: ch.Spy });
  api.dispatch({ type: "TOGGLE_SOCIETY", enabled: true });
  api.dispatch({ type: "VOICE_INTERACT", voiceIndex: 2, ts: 1000 });
  api.importSpore(encodeSpore(createBaselineState()), { enable: true });
  api.dispatch({ type: "TOGGLE_SOCIETY", enabled: false });
  assert.deepEqual(ch.posted, [], "nothing but a Forget is posted");
  api.forget();
  assert.deepEqual(ch.posted, [{ type: "FORGET", storageKey: DEFAULT_STORAGE_KEY }]);
  // A Forget the browser refuses is not announced.
  const s2 = countingStorage();
  s2.removeItem = () => { throw new Error("refused"); };
  const p2 = fakePage(s2);
  const ch2 = spyChannel();
  const api2 = attachLivingSocietyToMidpoint(p2.doc, p2.win, { BroadcastChannelCtor: ch2.Spy });
  api2.dispatch({ type: "TOGGLE_SOCIETY", enabled: true });
  api2.forget();
  assert.deepEqual(ch2.posted, []);
});

check("with useBroadcastChannel false, no channel is opened", () => {
  const { doc, win } = fakePage(countingStorage());
  const ch = spyChannel();
  let made = 0;
  class Counting extends ch.Spy { constructor(n) { super(n); made += 1; } }
  attachLivingSocietyToMidpoint(doc, win, { BroadcastChannelCtor: Counting, useBroadcastChannel: false });
  assert.equal(made, 0);
  attachLivingSocietyToMidpoint(fakePage(countingStorage()).doc, fakePage(countingStorage()).win, { BroadcastChannelCtor: Counting });
  assert.equal(made, 1, "and one by default");
});

check("an off tab that hears a Forget drops a code it held", () => {
  const s = countingStorage();
  const { doc, win } = fakePage(s);
  const ch = spyChannel();
  const api = attachLivingSocietyToMidpoint(doc, win, { BroadcastChannelCtor: ch.Spy });
  api.importSpore(encodeSpore({ ...createBaselineState(), axis: 12 }));
  assert.equal(api.engine.getStorageStatus().held, true);
  ch.deliver({ type: "FORGET", storageKey: DEFAULT_STORAGE_KEY });
  assert.equal(api.engine.getStorageStatus().held, false);
  assert.equal(api.engine.getState().axis, createBaselineState().axis);
  assert.equal(s.log.set, 0);
});

check("a Forget heard from another tab writes nothing, and other messages are ignored", () => {
  const s = countingStorage();
  const { doc, win } = fakePage(s);
  const ch = spyChannel();
  const api = attachLivingSocietyToMidpoint(doc, win, { BroadcastChannelCtor: ch.Spy });
  api.dispatch({ type: "TOGGLE_SOCIETY", enabled: true });
  const writes = s.log.set;
  s.removeItem(DEFAULT_STORAGE_KEY); // the other tab forgot
  ch.deliver({ type: "FORGET", storageKey: DEFAULT_STORAGE_KEY });
  assert.equal(s.log.set, writes, "hearing a Forget writes nothing");
  assert.deepEqual(ch.posted, [], "and posts nothing on");
  assert.equal(api.engine.getState().enabled, false);
  assert.equal(s.has(DEFAULT_STORAGE_KEY), false);
  // Other messages are ignored: with something else now stored (another tab
  // saved, its storage event not yet here), none of them makes this tab
  // read storage again.
  s.setItem(DEFAULT_STORAGE_KEY, JSON.stringify({ ...createBaselineState(), enabled: true, axis: 77 }));
  const writes2 = s.log.set;
  for (const m of [{ type: "FORGET", storageKey: "another key" }, { type: "STATE", state: { enabled: true } },
    { type: "STATE", storageKey: DEFAULT_STORAGE_KEY }, null, "FORGET"]) ch.deliver(m);
  assert.equal(s.log.set, writes2);
  assert.equal(api.engine.getState().enabled, false);
  assert.notEqual(api.engine.getState().axis, 77, "not taken up from storage");
});

check("a write the browser refuses leaves the layer off, and says why", () => {
  const s = countingStorage();
  s.setItem = () => { const e = new Error("full"); e.name = "QuotaExceededError"; throw e; };
  const e = engineWith(s);
  const r = e.dispatch({ type: "TOGGLE_SOCIETY", enabled: true });
  assert.equal(e.getState().enabled, false);
  assert.equal(r.saved, false);
  assert.equal(r.reason, "storage-write-refused");
  assert.equal(e.getStorageStatus().persisted, false);
  e.dispatch({ type: "VOICE_INTERACT", voiceIndex: 1, ts: 2000 });
  assert.equal(e.getState().steps, 0, "nothing is learned while it is off");
  // An import with "turn on" whose write is refused leaves it off too.
  const ri = e.dispatch({ type: "IMPORT_SPORE", raw: encodeSpore(createBaselineState()), enable: true });
  assert.equal(e.getState().enabled, false);
  assert.equal(ri.reason, "storage-write-refused");
});

check("after a Forget the browser refuses, events, imports and Turn on in this tab don't bring the data back into use", () => {
  const s = countingStorage();
  const e = engineWith(s);
  e.dispatch({ type: "TOGGLE_SOCIETY", enabled: true });
  for (let i = 0; i < 4; i++) e.dispatch({ type: "VOICE_INTERACT", voiceIndex: 6, ts: 1000 + i * 800 });
  const kept = JSON.parse(s.getItem(DEFAULT_STORAGE_KEY));
  assert.ok(kept.steps > 0);
  const remove = s.removeItem;
  s.removeItem = () => { throw new Error("refused"); };
  const r = e.dispatch({ type: "RESET_SOCIETY" });
  assert.equal(r.cleared, false);
  assert.equal(r.reason, "forget-refused");
  assert.equal(e.getState().enabled, false);
  assert.equal(e.getState().steps, 0, "this tab shows the baseline, not the stored data");
  let writes = s.log.set;
  // While the browser still refuses: events, an import without "turn on",
  // and Turn on itself leave it off and write nothing.
  for (const type of KINDS) e.dispatch({ type, voiceIndex: 3, axis: 80, ts: 9000 });
  e.dispatch({ type: "IMPORT_SPORE", raw: encodeSpore(createBaselineState()) });
  e.dispatch({ type: "IMPORT_SPORE", raw: encodeSpore(createBaselineState()), enable: true });
  e.dispatch({ type: "TOGGLE_SOCIETY", enabled: true });
  assert.equal(s.log.set, writes);
  assert.equal(e.getState().enabled, false);
  assert.equal(e.getStorageStatus().forgetRefused, true);
  // A pause, as in version 2.3, writes the still-stored data back marked off
  // (docs/REVIEW-v2.4.md, note 2): it stops other tabs, adds nothing learned.
  e.dispatch({ type: "TOGGLE_SOCIETY", enabled: false });
  const paused = JSON.parse(s.getItem(DEFAULT_STORAGE_KEY));
  assert.equal(paused.enabled, false);
  assert.deepEqual({ ...paused, enabled: true }, kept, "only the switch changes");
  writes = s.log.set;
  e.dispatch({ type: "TOGGLE_SOCIETY", enabled: true });
  assert.equal(s.log.set, writes, "Turn on still writes nothing while the browser refuses");
  assert.equal(e.getState().steps, 0, "and this tab shows the beginning, not the stored data");
  // Once the browser allows it, Turn on removes the old data first and starts
  // from the baseline, not from what was forgotten.
  s.removeItem = remove;
  // An import without "turn on" still writes nothing and is held here.
  writes = s.log.set;
  const r2 = e.dispatch({ type: "IMPORT_SPORE", raw: encodeSpore(createBaselineState()) });
  assert.equal(s.log.set, writes, "an import without enable writes nothing");
  assert.equal(e.getState().enabled, false);
  assert.equal(r2.held, true);
  e.dispatch({ type: "TOGGLE_SOCIETY", enabled: true });
  const now = JSON.parse(s.getItem(DEFAULT_STORAGE_KEY));
  assert.equal(now.enabled, true);
  assert.equal(now.steps, 0);
  assert.notDeepEqual(now.myconet.conductance, kept.myconet.conductance);
  assert.equal(e.getStorageStatus().forgetRefused, false);
  // The same when the browser allows it straight after the pause, while this
  // tab still holds the paused data in memory.
  const s3 = countingStorage();
  const e3 = engineWith(s3);
  e3.dispatch({ type: "TOGGLE_SOCIETY", enabled: true });
  for (let i = 0; i < 4; i++) e3.dispatch({ type: "VOICE_INTERACT", voiceIndex: 6, ts: 1000 + i * 800 });
  const kept3 = JSON.parse(s3.getItem(DEFAULT_STORAGE_KEY));
  const remove3 = s3.removeItem;
  s3.removeItem = () => { throw new Error("refused"); };
  e3.dispatch({ type: "RESET_SOCIETY" });
  e3.dispatch({ type: "TOGGLE_SOCIETY", enabled: false });
  s3.removeItem = remove3;
  e3.dispatch({ type: "TOGGLE_SOCIETY", enabled: true });
  const now3 = JSON.parse(s3.getItem(DEFAULT_STORAGE_KEY));
  assert.equal(now3.enabled, true);
  assert.equal(now3.steps, 0);
  assert.notDeepEqual(now3.myconet.conductance, kept3.myconet.conductance);
  assert.equal(e3.getState().steps, 0);
  // And with adoptHeld: nothing was imported, so there is nothing to adopt.
  const s4 = countingStorage();
  const e4 = engineWith(s4);
  e4.dispatch({ type: "TOGGLE_SOCIETY", enabled: true });
  for (let i = 0; i < 4; i++) e4.dispatch({ type: "VOICE_INTERACT", voiceIndex: 6, ts: 1000 + i * 800 });
  const remove4 = s4.removeItem;
  s4.removeItem = () => { throw new Error("refused"); };
  e4.dispatch({ type: "RESET_SOCIETY" });
  e4.dispatch({ type: "TOGGLE_SOCIETY", enabled: false });
  s4.removeItem = remove4;
  e4.dispatch({ type: "TOGGLE_SOCIETY", enabled: true, adoptHeld: true });
  assert.equal(JSON.parse(s4.getItem(DEFAULT_STORAGE_KEY)).steps, 0, "adoptHeld with nothing held starts from the beginning");
  // And when the browser allows the removal while what is stored is still
  // on: an import without "turn on" is held, and writes nothing.
  const s5 = countingStorage();
  const e5 = engineWith(s5);
  e5.dispatch({ type: "TOGGLE_SOCIETY", enabled: true });
  e5.dispatch({ type: "VOICE_INTERACT", voiceIndex: 6, ts: 1000 });
  const remove5 = s5.removeItem;
  s5.removeItem = () => { throw new Error("refused"); };
  e5.dispatch({ type: "RESET_SOCIETY" });
  s5.removeItem = remove5;
  const writes5 = s5.log.set;
  const r5 = e5.dispatch({ type: "IMPORT_SPORE", raw: encodeSpore(createBaselineState()) });
  assert.equal(s5.log.set, writes5, "an import without enable, with the data still stored and on, writes nothing");
  assert.equal(e5.getState().enabled, false);
  assert.equal(r5.held, true);
});

check("an import while off is held in this tab only, and Turn on adopts it only when asked", () => {
  const imported = { ...createBaselineState(), axis: 12 };
  const code = encodeSpore(imported);
  for (const adopt of [false, true]) {
    const s = countingStorage();
    const e = engineWith(s);
    const r = e.dispatch({ type: "IMPORT_SPORE", raw: code });
    assert.equal(r.held, true);
    assert.equal(r.persisted, false);
    assert.equal(s.log.set, 0);
    e.dispatch({ type: "TOGGLE_SOCIETY", enabled: true, ...(adopt ? { adoptHeld: true } : {}) });
    assert.equal(e.getState().axis, adopt ? 12 : createBaselineState().axis, adopt ? "adopted" : "not adopted unless asked");
    assert.equal(e.getStorageStatus().held, false);
  }
  // A stored state still wins over adoptHeld.
  {
    const s = countingStorage();
    const e = engineWith(s);
    e.dispatch({ type: "TOGGLE_SOCIETY", enabled: true });
    e.dispatch({ type: "AXIS_MOVED", axis: 33, ts: 1000 });
    e.dispatch({ type: "TOGGLE_SOCIETY", enabled: false });
    assert.equal(e.dispatch({ type: "IMPORT_SPORE", raw: code }).held, true);
    e.dispatch({ type: "TOGGLE_SOCIETY", enabled: true, adoptHeld: true });
    assert.notEqual(e.getState().axis, 12, "a stored, paused state wins over the held import");
    // adoptHeld must be true itself.
    const s2 = countingStorage();
    const e2 = engineWith(s2);
    e2.dispatch({ type: "IMPORT_SPORE", raw: code });
    e2.dispatch({ type: "TOGGLE_SOCIETY", enabled: true, adoptHeld: "yes" });
    assert.equal(e2.getState().axis, createBaselineState().axis, "adoptHeld counts only when it is true");
  }
  // The same when what is stored can't be read (it is damaged), and after a
  // refused Forget that Turn on then clears: stored only when asked.
  for (const adopt of [false, true]) {
    const s = countingStorage({ [DEFAULT_STORAGE_KEY]: "{damaged" });
    const e = engineWith(s);
    assert.equal(e.dispatch({ type: "IMPORT_SPORE", raw: code }).held, true);
    e.dispatch({ type: "TOGGLE_SOCIETY", enabled: true, ...(adopt ? { adoptHeld: true } : {}) });
    assert.equal(JSON.parse(s.getItem(DEFAULT_STORAGE_KEY)).axis, adopt ? 12 : createBaselineState().axis, "damaged storage: " + (adopt ? "adopted" : "not adopted unless asked"));
  }
  for (const adopt of [false, true]) {
    const s = countingStorage();
    const e = engineWith(s);
    e.dispatch({ type: "TOGGLE_SOCIETY", enabled: true });
    const remove = s.removeItem;
    s.removeItem = () => { throw new Error("refused"); };
    e.dispatch({ type: "RESET_SOCIETY" });
    assert.equal(e.dispatch({ type: "IMPORT_SPORE", raw: code }).held, true);
    s.removeItem = remove;
    e.dispatch({ type: "TOGGLE_SOCIETY", enabled: true, ...(adopt ? { adoptHeld: true } : {}) });
    assert.equal(JSON.parse(s.getItem(DEFAULT_STORAGE_KEY)).axis, adopt ? 12 : createBaselineState().axis, "after a refused Forget: " + (adopt ? "adopted" : "not adopted unless asked"));
  }
});

console.log(`${passed} consent checks passed, ${failed} failed`);
if (failed) process.exitCode = 1;

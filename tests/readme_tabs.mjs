/* Two-tab checks of the README's example (CC0-1.0).
 *
 * Usage (from the repository root): node tests/readme_tabs.mjs
 *
 * Runs the README's "How a page uses it" code block, as written, in two or
 * more simulated tabs that share one storage. Each scenario is a promise the
 * example makes: forgetting, pausing or clearing storage in one tab is never
 * undone by another tab, whether that tab is on, off or paused, nor by input
 * that arrives before that tab hears of the change, nor by a page restored
 * from the back-and-forward cache; once a page starts to unload it ignores
 * input except Forget; and an import code never leaves the browser.
 *
 * How it differs from a browser: a `storage` event goes to every other tab
 * (never the one that wrote, and not for a write that changes nothing, as in
 * browsers). It is delivered inside the writing call, unless a scenario holds
 * a tab's events back to act before they arrive; a read of storage always
 * sees the latest write, which a browser may not do for a moment, or for as
 * long as the page is busy (see docs/REVIEW-v2.3.md). Input is a click on a voice or on Forget, a
 * slider change, or an import form's submit; each goes to the page's window
 * listeners registered for the capture phase, then to the control's own
 * handler, then to window listeners for the bubble phase. A submit that no
 * handler cancels with preventDefault counts as sent, and so does a click on
 * an import form's button that nothing cancels: in a browser the import code
 * would leave in the request. There is no real document, keyboard or focus.
 *
 * Written by the second independent reviewer of Living-Society #2, Claude
 * (AI), and adopted by the technical lead, 2026-12-22. Rewritten by the
 * technical lead for version 2.3, whose adapter keeps tabs in step itself,
 * 2026-12-23.
 */
import "./node-channel.mjs"; // see that file: lets the test end under Node
import fs from "node:fs";
import { attachLivingSocietyToMidpoint } from "../src/midpoint-adapter.js";
import { DEFAULT_STORAGE_KEY, createBaselineState } from "../src/spore-store.js";

const readme = fs.readFileSync(new URL("../README.md", import.meta.url), "utf8");
const open = readme.indexOf("```js\n");
const block = readme.slice(open + 6, readme.indexOf("\n```", open));
// The example's render is a stub; here it records the mark it would show, so
// the tests check what the page shows, not only the flag.
const RENDER = "function render(state) { /* update the page's view of what is kept, from state; if heldImport, mark it not kept */ }";
if (block.split(RENDER).length !== 2) throw new Error("the README's render stub changed; update tests/readme_tabs.mjs");
const body = block.replace(RENDER, "function render(state) { __shown.held = heldImport; __shown.renders += 1; }")
  .split("\n").filter((l) => !l.startsWith("import ")).join("\n");
const makePage = new Function("attachLivingSocietyToMidpoint", "DEFAULT_STORAGE_KEY", "window", "document", "location",
  "const __shown = { held: false, renders: 0 };\n" + body +
  "\nreturn { society, turnOn, pause, forget, importCode, exportCode, held: () => __shown.held, renders: () => __shown.renders };");

function sharedStorage() {
  const map = new Map();
  const tabs = new Set();
  const fire = (from, key, oldValue, newValue) => {
    for (const t of tabs) if (t !== from) t.fireStorage({ key, oldValue, newValue });
  };
  return {
    tabs, map,
    forTab(tab) {
      return {
        getItem: (k) => (map.has(k) ? map.get(k) : null),
        setItem: (k, v) => { const o = map.has(k) ? map.get(k) : null; map.set(k, String(v)); if (o !== String(v)) fire(tab, k, o, String(v)); },
        removeItem: (k) => { if (!map.has(k)) return; const o = map.get(k); map.delete(k); fire(tab, k, o, null); },
        clear: () => { if (!map.size) return; map.clear(); fire(tab, null, null, null); },
      };
    },
    stored() { const r = map.get(DEFAULT_STORAGE_KEY); return r ? JSON.parse(r) : null; },
    afresh() { const r = map.get(DEFAULT_STORAGE_KEY); return !!r && JSON.stringify({ ...JSON.parse(r), enabled: false }) === JSON.stringify(createBaselineState()); },
  };
}

function openTab(shared, name) {
  const tab = { name, reloads: 0, sent: 0, held: false, queue: [] };
  const listeners = [];
  const win = [];                         // { type, fn, capture } for the window
  const handlers = {};
  const buttons = [0, 1, 2].map((i) => ({ i }));
  buttons.forEach((b) => { b.closest = (sel) => (sel === "button.voice" ? b : null); });
  const forgetButton = { closest: () => null };
  const form = { closest: () => null };
  const importButton = { closest: () => null };
  const el = (id) => ({ id, value: "50", closest: () => null, addEventListener: (t, fn) => { handlers[`${id}:${t}`] = fn; },
    querySelectorAll: () => (id === "voiceList" ? buttons : []) });
  const els = { axisSlider: el("axisSlider"), voiceList: el("voiceList"), mycelium: el("mycelium") };
  const document = { getElementById: (id) => els[id] || null, documentElement: { dataset: {} } };
  const window = { localStorage: shared.forTab(tab), addEventListener: (type, fn, opts) => {
    const capture = opts === true || Boolean(opts && opts.capture);
    if (type === "storage") listeners.push(fn); else win.push({ type, fn, capture });
  } };
  const location = { reload: () => { tab.reloads += 1; } };
  tab.page = makePage(attachLivingSocietyToMidpoint, DEFAULT_STORAGE_KEY, window, document, location);
  // Capture-phase window listeners, then the control's own handler, then bubble-phase ones.
  const send = (type, target, handler) => {
    let stopped = false;
    const ev = { type, target, defaultPrevented: false,
      stopPropagation: () => { stopped = true; }, preventDefault: () => { ev.defaultPrevented = true; } };
    for (const l of win) if (l.type === type && l.capture) l.fn(ev);
    if (!stopped) handler(ev);
    if (!stopped) for (const l of win) if (l.type === type && !l.capture) l.fn(ev);
    if ((type === "submit" || target === importButton) && !ev.defaultPrevented) tab.sent += 1;
  };
  const fireWindow = (type, ev) => { for (const l of win) if (l.type === type) l.fn(ev); };
  tab.on = () => tab.page.society.engine.getState().enabled === true;
  tab.steps = () => tab.page.society.engine.getState().steps;
  tab.click = (i = 1) => send("click", buttons[i], handlers["voiceList:click"]);
  tab.clickForget = () => send("click", forgetButton, () => tab.page.forget());
  tab.slide = (v) => { els.axisSlider.value = String(v); send("change", els.axisSlider, handlers["axisSlider:change"]); };
  // The page's own submit handler, as the README says: cancel, then import.
  tab.submitImport = (code, enable) => send("submit", form, (ev) => { ev.preventDefault(); tab.page.importCode(code, enable); });
  // A page that cancels in its Import button's click handler instead.
  tab.clickImport = (code, enable) => send("click", importButton, (ev) => { ev.preventDefault(); tab.page.importCode(code, enable); });
  tab.show = (persisted) => fireWindow("pageshow", { persisted });
  tab.hide = (persisted) => fireWindow("pagehide", { persisted });
  tab.beforeUnload = () => fireWindow("beforeunload", {});
  tab.storage = window.localStorage;
  // Hold this tab's storage events back, to act before they arrive; then deliver them.
  tab.hold = () => { tab.held = true; };
  tab.deliver = () => { tab.held = false; for (const ev of tab.queue.splice(0)) for (const fn of listeners) fn(ev); };
  tab.fireStorage = (ev) => { if (tab.held) tab.queue.push(ev); else for (const fn of listeners) fn(ev); };
  shared.tabs.add(tab);
  return tab;
}

let fails = 0;
function scenario(name, fn) {
  const shared = sharedStorage();
  const result = fn(shared);
  if (!result.ok) fails += 1;
  console.log(`${result.ok ? "as promised" : "BROKEN     "} | ${name} | ${result.note}`);
}
const show = (s) => JSON.stringify(s === null ? null : { enabled: s.enabled, steps: s.steps });

scenario("both on; A forgets; B clicks", (sh) => {
  const A = openTab(sh, "A"); A.page.turnOn(); A.click();
  const B = openTab(sh, "B"); B.click();
  A.page.forget(); B.click(); B.click();
  return { ok: sh.stored() === null && !B.on(), note: `B on=${B.on()}; stored=${show(sh.stored())}` };
});

scenario("both on; A pauses; B clicks", (sh) => {
  const A = openTab(sh, "A"); A.page.turnOn(); A.click();
  const B = openTab(sh, "B"); B.click();
  A.page.pause(); B.click();
  return { ok: sh.stored()?.enabled === false && !B.on(), note: `B on=${B.on()}; stored=${show(sh.stored())}` };
});

scenario("both on; another page on the address clears all storage; B clicks", (sh) => {
  const A = openTab(sh, "A"); A.page.turnOn(); A.click();
  const B = openTab(sh, "B"); B.click();
  A.storage.clear(); const offAtOnce = !B.on(); B.click();
  return { ok: sh.stored() === null && offAtOnce, note: `B off as soon as it hears=${offAtOnce}; stored=${show(sh.stored())}` };
});

scenario("both on; another tab changes an unrelated key; B stays on", (sh) => {
  const A = openTab(sh, "A"); A.page.turnOn(); A.click();
  const B = openTab(sh, "B");
  A.storage.setItem("other", "1");
  return { ok: B.on() && sh.stored()?.enabled === true, note: `B on=${B.on()}; stored=${show(sh.stored())}` };
});

scenario("both on; A keeps learning; B follows what is kept", (sh) => {
  const A = openTab(sh, "A"); A.page.turnOn();
  const B = openTab(sh, "B"); A.click(); A.click();
  return { ok: B.steps() === sh.stored()?.steps && B.steps() === 2, note: `B steps=${B.steps()}; stored=${show(sh.stored())}` };
});

scenario("returning visitor, paused earlier: A turns on, learns, forgets; then B (open, paused) turns on", (sh) => {
  const A0 = openTab(sh, "A0"); A0.page.turnOn(); A0.click(0); A0.click(0); A0.click(0); A0.page.pause();
  sh.tabs.clear();
  const A = openTab(sh, "A"); const B = openTab(sh, "B");
  A.page.turnOn(); A.click(); A.page.forget();
  B.page.turnOn();
  const s = sh.stored();
  return { ok: s !== null && s.steps === 0, note: `after B turns on, stored=${show(s)} (forgotten data ${s?.steps > 0 ? "written back" : "gone"})` };
});

scenario("both on; B pauses; A turns on and forgets; B turns on", (sh) => {
  const A = openTab(sh, "A"); A.page.turnOn(); A.click(); A.click();
  const B = openTab(sh, "B"); B.click(); B.page.pause();
  A.page.turnOn(); A.click(); A.page.forget();
  B.page.turnOn();
  const s = sh.stored();
  return { ok: s !== null && s.steps === 0, note: `stored=${show(s)}` };
});

scenario("both on via an import with enable = true; A forgets; B clicks", (sh) => {
  const A = openTab(sh, "A"); A.page.turnOn(); A.click();
  const code = A.page.society.exportSpore();
  const B = openTab(sh, "B"); B.page.pause(); A.page.turnOn();
  B.page.importCode(code, true);
  A.page.forget(); B.click();
  return { ok: sh.stored() === null, note: `B on=${B.on()}; stored=${show(sh.stored())}` };
});

scenario("both on; A forgets; B clicks before its storage event arrives", (sh) => {
  const A = openTab(sh, "A"); A.page.turnOn(); A.click();
  const B = openTab(sh, "B"); B.click(); B.hold();
  A.page.forget(); B.click(); B.click(); B.deliver(); B.click();
  return { ok: sh.stored() === null && !B.on(), note: `B on=${B.on()}; stored=${show(sh.stored())}` };
});

scenario("both on; A forgets; B pauses before its storage event arrives", (sh) => {
  const A = openTab(sh, "A"); A.page.turnOn(); A.click();
  const B = openTab(sh, "B"); B.click(); B.hold();
  A.page.forget(); B.page.pause(); B.deliver();
  return { ok: sh.stored() === null, note: `stored=${show(sh.stored())}` };
});

scenario("both on; A forgets; B imports a code, not turning on, before its storage event arrives", (sh) => {
  const A = openTab(sh, "A"); A.page.turnOn(); A.click();
  const code = A.page.society.exportSpore();
  const B = openTab(sh, "B"); B.hold();
  A.page.forget(); B.submitImport(code, false); B.deliver();
  return { ok: sh.stored() === null && B.sent === 0, note: `stored=${show(sh.stored())}; submits sent=${B.sent}` };
});

scenario("both on; A forgets; B's slider moves before its storage event arrives", (sh) => {
  const A = openTab(sh, "A"); A.page.turnOn(); A.click();
  const B = openTab(sh, "B"); B.click(); B.hold();
  A.page.forget(); B.slide(80); B.deliver();
  return { ok: sh.stored() === null, note: `stored=${show(sh.stored())}` };
});

scenario("both on; A pauses; B clicks before its storage event arrives, and learns nothing", (sh) => {
  const A = openTab(sh, "A"); A.page.turnOn(); A.click();
  const B = openTab(sh, "B"); B.click(); B.hold();
  A.page.pause(); const paused = sh.stored()?.steps;
  B.click(); const offAtOnce = !B.on(); B.deliver(); B.click();
  return { ok: sh.stored()?.enabled === false && sh.stored()?.steps === paused && offAtOnce && !B.on(), note: `B off at its click=${offAtOnce}; steps when paused=${paused}; stored=${show(sh.stored())}` };
});

scenario("both on; A forgets; B turns on before its storage event arrives, and starts afresh", (sh) => {
  const A = openTab(sh, "A"); A.page.turnOn(); A.click(); A.click();
  const B = openTab(sh, "B"); B.click(); B.hold();
  A.page.forget(); B.page.turnOn(); B.deliver();
  return { ok: sh.afresh() && sh.stored()?.enabled === true, note: `stored=${show(sh.stored())}` };
});

scenario("A paused; B turns on and forgets; A turns on before its storage events arrive, and starts afresh", (sh) => {
  const A = openTab(sh, "A"); A.page.turnOn(); A.click(); A.click(); A.page.pause();
  const B = openTab(sh, "B"); A.hold();
  B.page.turnOn(); B.page.forget(); A.page.turnOn(); A.deliver();
  return { ok: sh.afresh() && sh.stored()?.enabled === true, note: `stored=${show(sh.stored())}` };
});

scenario("both on; B learns before A hears; A pauses; what B learned is kept, paused", (sh) => {
  const A = openTab(sh, "A"); A.page.turnOn(); A.click();
  const B = openTab(sh, "B"); A.hold();
  B.click(); B.click(); const learned = sh.stored()?.steps;
  A.page.pause(); A.deliver();
  return { ok: sh.stored()?.enabled === false && sh.stored()?.steps === learned, note: `steps B learned=${learned}; stored=${show(sh.stored())}` };
});

scenario("both on; B learns before A hears; A clicks; what B learned is kept, with A's click", (sh) => {
  const A = openTab(sh, "A"); A.page.turnOn(); A.click();
  const B = openTab(sh, "B"); A.hold();
  B.click(); B.click(); const learned = sh.stored()?.steps;
  A.click(); A.deliver();
  return { ok: sh.stored()?.enabled === true && sh.stored()?.steps === learned + 1, note: `steps B learned=${learned}; stored=${show(sh.stored())}` };
});

scenario("both on; A pauses; B imports a code, not turning on, before its storage event arrives; the layer stays paused", (sh) => {
  const A = openTab(sh, "A"); A.page.turnOn(); A.click();
  const code = A.page.society.exportSpore();
  const B = openTab(sh, "B"); B.click(); B.hold();
  A.page.pause(); const paused = show(sh.stored());
  B.submitImport(code, false); B.deliver();
  return { ok: show(sh.stored()) === paused && !B.on() && B.sent === 0, note: `paused=${paused}; stored=${show(sh.stored())}; B on=${B.on()}` };
});

scenario("a paused tab imports a code without choosing to turn on; it stays paused", (sh) => {
  const A = openTab(sh, "A"); A.page.turnOn(); A.click(); A.click();
  const code = A.page.society.exportSpore(); A.page.pause(); const paused = show(sh.stored());
  A.submitImport(code, false);
  return { ok: show(sh.stored()) === paused && !A.on(), note: `paused=${paused}; stored=${show(sh.stored())}; A on=${A.on()}` };
});

scenario("A paused; B turns on; A presses Pause before its storage event arrives; it stays paused", (sh) => {
  const A = openTab(sh, "A"); A.page.turnOn(); A.click(); A.page.pause();
  const B = openTab(sh, "B"); A.hold();
  B.page.turnOn(); A.page.pause(); A.deliver();
  return { ok: sh.stored()?.enabled === false && !A.on() && !B.on(), note: `A on=${A.on()}; B on=${B.on()}; stored=${show(sh.stored())}` };
});

scenario("a paused tab imports a code, then turns on: it resumes from what is stored", (sh) => {
  const Z = openTab(sh, "Z"); Z.page.turnOn(); Z.slide(90); const code = Z.page.society.exportSpore();
  Z.page.forget(); sh.tabs.delete(Z);
  const A = openTab(sh, "A"); A.page.turnOn(); A.click(); A.click(); A.page.pause(); const paused = sh.stored();
  A.page.importCode(code, false); A.page.turnOn();
  const s = sh.stored();
  return { ok: s?.enabled === true && s?.steps === paused.steps && s?.axis === paused.axis,
    note: `paused steps=${paused.steps} axis=${paused.axis}; after Turn on steps=${s?.steps} axis=${s?.axis}` };
});

scenario("an off tab picks the layer up when another tab turns it on", (sh) => {
  const A = openTab(sh, "A");
  const B = openTab(sh, "B"); B.page.turnOn(); B.click();
  return { ok: A.on() && A.steps() === B.steps(), note: `A on=${A.on()}; A steps=${A.steps()}; B steps=${B.steps()}` };
});

scenario("restored from the back-and-forward cache after a forget elsewhere; a click writes nothing", (sh) => {
  const A = openTab(sh, "A"); A.page.turnOn(); A.click(); A.click();
  A.hide(true); sh.tabs.delete(A);   // A goes into the cache and gets no events
  const X = openTab(sh, "X"); X.page.forget();
  sh.tabs.add(A); A.show(true);      // restored
  A.click();
  const gated = A.page.society.isReloading();
  return { ok: sh.stored() === null && !A.on() && !gated, note: `A on=${A.on()}; input still ignored=${gated}; stored=${show(sh.stored())}` };
});

scenario("once B starts to unload, its input is ignored, and Forget still forgets", (sh) => {
  const A = openTab(sh, "A"); A.page.turnOn(); A.click();
  const B = openTab(sh, "B"); B.click();
  const code = B.page.society.exportSpore();
  const before = show(sh.stored());
  B.hide(false);
  B.click(); B.slide(90); B.page.turnOn(); B.page.pause(); B.page.importCode(code, true);
  const during = show(sh.stored());
  B.clickForget();
  return { ok: during === before && sh.stored() === null, note: `stored before=${before}, after input=${during}, after Forget=${show(sh.stored())}` };
});

scenario("once a paused tab starts to unload, Turn on is ignored", (sh) => {
  const B = openTab(sh, "B"); B.page.turnOn(); B.click(); B.page.pause();
  const before = show(sh.stored());
  B.hide(false); B.page.turnOn();
  return { ok: show(sh.stored()) === before && !B.on(), note: `stored before=${before}, after Turn on=${show(sh.stored())}` };
});

scenario("a cancelled navigation (beforeunload, no pagehide) leaves the layer working", (sh) => {
  const B = openTab(sh, "B"); B.page.turnOn(); B.click();
  const before = sh.stored()?.steps;
  B.beforeUnload(); B.click();
  return { ok: sh.stored()?.steps === before + 1, note: `stored steps before=${before}, after a click=${sh.stored()?.steps}` };
});

scenario("both off; A turns on; Forget, clicked in B, forgets", (sh) => {
  const A = openTab(sh, "A");
  const B = openTab(sh, "B");
  A.page.turnOn(); A.click();
  B.clickForget();
  return { ok: sh.stored() === null && !B.on() && !A.on(), note: `A on=${A.on()}; B on=${B.on()}; stored=${show(sh.stored())}` };
});

scenario("an off tab imports a code without choosing to turn the layer on; it stays off and stores nothing", (sh) => {
  const Z = openTab(sh, "Z"); Z.page.turnOn(); Z.click(); Z.click();
  const code = Z.page.society.exportSpore();
  Z.page.forget(); sh.tabs.delete(Z);
  const A = openTab(sh, "A"); A.submitImport(code, false);
  return { ok: sh.stored() === null && !A.on() && A.sent === 0, note: `A on=${A.on()}; stored=${show(sh.stored())}; submits sent=${A.sent}` };
});

scenario("an off tab calls importCode(code) without saying whether to turn on; it stays off", (sh) => {
  const Z = openTab(sh, "Z"); Z.page.turnOn(); Z.click();
  const code = Z.page.society.exportSpore();
  Z.page.forget(); sh.tabs.delete(Z);
  const A = openTab(sh, "A"); A.page.importCode(code);
  return { ok: sh.stored() === null && !A.on(), note: `A on=${A.on()}; stored=${show(sh.stored())}` };
});

scenario("an Import button cancelled in its click handler sends nothing, and turns the layer on as chosen", (sh) => {
  const Z = openTab(sh, "Z"); Z.page.turnOn(); Z.click();
  const code = Z.page.society.exportSpore();
  Z.page.forget(); sh.tabs.delete(Z);
  const A = openTab(sh, "A"); A.clickImport(code, true);
  return { ok: A.sent === 0 && A.on() && sh.stored()?.enabled === true, note: `sent=${A.sent}; A on=${A.on()}; stored=${show(sh.stored())}` };
});

scenario("a page marks an import made while off as held, and clears the mark at the next change", (sh) => {
  const Z = openTab(sh, "Z"); Z.page.turnOn(); Z.click(); const code = Z.page.exportCode();
  Z.page.forget(); sh.tabs.delete(Z);
  const A = openTab(sh, "A"); A.page.importCode(code, false); const heldAfterImport = A.page.held();
  A.page.pause(); const heldAfterPause = A.page.held();
  return { ok: heldAfterImport === true && heldAfterPause === false && sh.stored() === null,
    note: `held after import=${heldAfterImport}, after Pause=${heldAfterPause}; stored=${show(sh.stored())}` };
});

scenario("an import that turns the layer on, or one made while on, isn't marked held", (sh) => {
  const Z = openTab(sh, "Z"); Z.page.turnOn(); Z.click(); const code = Z.page.exportCode();
  Z.page.forget(); sh.tabs.delete(Z);
  const A = openTab(sh, "A"); A.page.importCode(code, true); const heldTurnedOn = A.page.held();
  A.page.importCode(code, false); const heldWhileOn = A.page.held();
  return { ok: heldTurnedOn === false && heldWhileOn === false && A.on(), note: `held when turning on=${heldTurnedOn}, while on=${heldWhileOn}` };
});

scenario("a malformed code after a held import leaves the mark as it was, and the next change clears it", (sh) => {
  const Z = openTab(sh, "Z"); Z.page.turnOn(); Z.click(); const code = Z.page.exportCode();
  Z.page.forget(); sh.tabs.delete(Z);
  const A = openTab(sh, "A"); A.page.importCode(code, false); const held = A.page.held();
  A.page.importCode("not a code", false); const after = A.page.held();
  A.page.pause(); const afterPause = A.page.held();
  return { ok: held === true && after === true && afterPause === false && sh.stored() === null,
    note: `held=${held}, after a malformed code=${after}, after Pause=${afterPause}` };
});

scenario("a held import's mark clears when another tab changes what is stored", (sh) => {
  const Z = openTab(sh, "Z"); Z.page.turnOn(); Z.click(); const code = Z.page.exportCode();
  Z.page.forget(); sh.tabs.delete(Z);
  const A = openTab(sh, "A"); const B = openTab(sh, "B");
  A.page.importCode(code, false); const held = A.page.held();
  B.page.turnOn();
  return { ok: held === true && A.page.held() === false && A.on(), note: `held=${held}, after B turns on=${A.page.held()}; A on=${A.on()}` };
});

scenario("a held import's mark clears when the visitor turns the layer on", (sh) => {
  const Z = openTab(sh, "Z"); Z.page.turnOn(); Z.click(); const code = Z.page.exportCode();
  Z.page.forget(); sh.tabs.delete(Z);
  const A = openTab(sh, "A"); A.page.importCode(code, false); const held = A.page.held();
  A.page.turnOn();
  return { ok: held === true && A.page.held() === false && A.on(), note: `held=${held}, after Turn on=${A.page.held()}; A on=${A.on()}` };
});

scenario("a held import's mark clears when the visitor forgets", (sh) => {
  const Z = openTab(sh, "Z"); Z.page.turnOn(); Z.click(); const code = Z.page.exportCode();
  Z.page.forget(); sh.tabs.delete(Z);
  const A = openTab(sh, "A"); A.page.importCode(code, false); const held = A.page.held();
  A.page.forget();
  return { ok: held === true && A.page.held() === false && sh.stored() === null, note: `held=${held}, after Forget=${A.page.held()}; stored=${show(sh.stored())}` };
});

scenario("an import that turns the layer on is marked held when the browser won't store it", (sh) => {
  const Z = openTab(sh, "Z"); Z.page.turnOn(); Z.click(); const code = Z.page.exportCode();
  Z.page.forget(); sh.tabs.delete(Z);
  const A = openTab(sh, "A"); A.storage.setItem = () => { throw new Error("quota"); };
  A.page.importCode(code, true); const held = A.page.held();
  return { ok: held === true && sh.stored() === null, note: `held=${held}; stored=${show(sh.stored())}` };
});

scenario("a held import's mark clears when another tab's change leaves this tab off", (sh) => {
  const Z = openTab(sh, "Z"); Z.page.turnOn(); Z.click(); const code = Z.page.exportCode();
  Z.page.pause();
  const A = openTab(sh, "A"); A.page.importCode(code, false); const held = A.page.held();
  Z.page.forget();
  return { ok: held === true && A.page.held() === false && !A.on() && sh.stored() === null, note: `held=${held}, after Z forgets=${A.page.held()}; stored=${show(sh.stored())}` };
});

scenario("the example shows what is kept as soon as the page opens", (sh) => {
  const A = openTab(sh, "A");
  return { ok: A.page.renders() === 1 && A.page.held() === false, note: `renders on opening=${A.page.renders()}; held=${A.page.held()}` };
});

scenario("with nothing held, a malformed code or an import ignored during unload leaves the mark unset", (sh) => {
  const Z = openTab(sh, "Z"); Z.page.turnOn(); Z.click(); const code = Z.page.exportCode();
  Z.page.forget(); sh.tabs.delete(Z);
  const A = openTab(sh, "A"); A.page.importCode("not a code", false); const afterMalformed = A.page.held();
  A.hide(false); A.page.importCode(code, false); const afterIgnored = A.page.held();
  return { ok: afterMalformed === false && afterIgnored === false && !A.on() && sh.stored() === null,
    note: `held after a malformed code=${afterMalformed}, after an import during unload=${afterIgnored}; stored=${show(sh.stored())}` };
});

scenario("a held import's mark clears when the page is restored from the back-and-forward cache", (sh) => {
  const Z = openTab(sh, "Z"); Z.page.turnOn(); Z.click(); const code = Z.page.exportCode();
  Z.page.forget(); sh.tabs.delete(Z);
  const A = openTab(sh, "A"); A.page.importCode(code, false); const held = A.page.held();
  A.hide(true); A.show(true);
  return { ok: held === true && A.page.held() === false, note: `held=${held}, after the restore=${A.page.held()}` };
});

scenario("an import made while on that the browser won't store is marked held", (sh) => {
  const Z = openTab(sh, "Z"); Z.page.turnOn(); Z.click(); const code = Z.page.exportCode();
  Z.page.forget(); sh.tabs.delete(Z);
  const A = openTab(sh, "A"); A.page.turnOn(); const before = JSON.stringify(sh.stored());
  A.storage.setItem = () => { throw new Error("quota"); };
  A.page.importCode(code, false); const held = A.page.held();
  return { ok: held === true && JSON.stringify(sh.stored()) === before, note: `held=${held}; stored unchanged=${JSON.stringify(sh.stored()) === before}` };
});

scenario("the example never reloads a page", (sh) => {
  const A = openTab(sh, "A"); const B = openTab(sh, "B");
  A.page.turnOn(); A.click(); B.page.pause(); A.page.turnOn(); B.page.forget(); A.storage.clear(); A.show(true);
  return { ok: A.reloads === 0 && B.reloads === 0, note: `A reloads=${A.reloads}; B reloads=${B.reloads}` };
});

console.log(fails ? `${fails} scenario(s) broken` : "all scenarios as promised");
if (fails) process.exitCode = 1;

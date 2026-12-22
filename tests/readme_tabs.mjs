/* Two-tab checks of the README's example (CC0-1.0).
 *
 * Usage (from the repository root): node tests/readme_tabs.mjs
 *
 * Runs the README's "How a page uses it" code block, as written, in two or
 * more simulated tabs that share one storage. Each scenario is a promise the
 * example makes: forgetting, pausing or clearing storage in one tab is never
 * undone by another tab, whether that tab is on, off or paused, nor by input
 * while a reload is under way, nor by a page restored from the
 * back-and-forward cache; and Forget works even during a reload.
 *
 * How it differs from a browser: a `storage` event goes to every other tab
 * (never the one that wrote, and not for a write that changes nothing, as in
 * browsers), but it is delivered inside the writing call rather than queued,
 * so input in the few milliseconds before a real event arrives isn't tested.
 * A reload finishes at once, unless a scenario holds it pending to act in
 * the gap. Input is a click on a voice or on Forget, a slider change, or an
 * import form's submit; each goes to the page's window listeners registered
 * for the capture phase, then to the control's own handler, then to window
 * listeners for the bubble phase. stopPropagation ends it after the current
 * phase's window listeners, as in a browser. A submit that no handler
 * cancels with preventDefault counts as sent, and so does a click on an
 * import form's button that nothing cancels: in a browser the import code
 * would leave in the request. There is no real document, keyboard or focus:
 * pressing a button with the keyboard fires click in a browser, and other
 * input is covered by the example's own checks in turnOn, pause and
 * importCode, which one scenario calls directly.
 *
 * Written by the second independent reviewer of Living-Society #2, Claude
 * (AI), and adopted by the technical lead, 2026-12-22.
 */
import fs from "node:fs";
import { attachLivingSocietyToMidpoint } from "../src/midpoint-adapter.js";
import { DEFAULT_STORAGE_KEY } from "../src/spore-store.js";

const readme = fs.readFileSync(new URL("../README.md", import.meta.url), "utf8");
const open = readme.indexOf("```js\n");
const block = readme.slice(open + 6, readme.indexOf("\n```", open));
const body = block
  .split("\n").filter((l) => !l.startsWith("import ")).join("\n");
const makePage = new Function("attachLivingSocietyToMidpoint", "DEFAULT_STORAGE_KEY", "window", "document", "location",
  body + "\nreturn { society, turnOn, pause, forget, importCode };");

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
  };
}

function openTab(shared, name, { slow = false, wrapped = false } = {}) {
  const tab = { name, reloads: 0, pending: false, sent: 0 };
  function build() {
    const listeners = [];
    const win = [];                       // { type, fn, capture } for the window
    const handlers = {};
    const buttons = [0, 1, 2].map((i) => ({ i }));
    // wrapped: the voices sit inside a container wrongly marked data-forget.
    const wrapper = {};
    buttons.forEach((b) => { b.closest = (sel) => (sel === "button.voice" ? b : sel === "[data-forget]" && wrapped ? wrapper : null); });
    const forgetButton = {}; forgetButton.closest = (sel) => (["button[data-forget]", "[data-forget]"].includes(sel) ? forgetButton : null);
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
    const location = { reload: () => { tab.reloads += 1; if (slow) tab.pending = true; else build(); } };
    tab.listeners = listeners;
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
    tab.click = (i = 1) => send("click", buttons[i], handlers["voiceList:click"]);
    tab.clickForget = () => send("click", forgetButton, () => tab.page.forget());
    tab.slide = (v) => { els.axisSlider.value = String(v); send("change", els.axisSlider, handlers["axisSlider:change"]); };
    // The page's own submit handler, as the README says: cancel, then import.
    tab.submitImport = (code, enable) => send("submit", form, (ev) => { ev.preventDefault(); tab.page.importCode(code, enable); });
    // A page that cancels in its Import button's click handler instead.
    tab.clickImport = (code, enable) => send("click", importButton, (ev) => { ev.preventDefault(); tab.page.importCode(code, enable); });
    tab.show = (persisted) => { for (const l of win) if (l.type === "pageshow") l.fn({ persisted }); };
    tab.storage = window.localStorage;
  }
  tab.finishReload = () => { if (tab.pending) { tab.pending = false; build(); } };
  tab.fireStorage = (ev) => { for (const fn of tab.listeners) fn(ev); };
  build();
  shared.tabs.add(tab);
  return tab;
}

let fails = 0;
function scenario(name, fn) {
  const shared = sharedStorage();
  const result = fn(shared);
  const ok = result.ok;
  if (!ok) fails += 1;
  console.log(`${ok ? "as promised" : "BROKEN     "} | ${name} | ${result.note}`);
}

scenario("both on; A forgets; B clicks", (sh) => {
  const A = openTab(sh, "A"); A.page.turnOn(); A.click();
  const B = openTab(sh, "B"); B.click();
  A.page.forget(); B.click(); B.click();
  return { ok: sh.stored() === null, note: `B reloads=${B.reloads}, stored=${JSON.stringify(sh.stored()?.enabled ?? null)}` };
});

scenario("both on; A pauses; B clicks", (sh) => {
  const A = openTab(sh, "A"); A.page.turnOn(); A.click();
  const B = openTab(sh, "B"); B.click();
  A.page.pause(); B.click();
  return { ok: sh.stored()?.enabled === false && B.page.society.engine.getState().enabled === false, note: `B reloads=${B.reloads}, stored enabled=${sh.stored()?.enabled}` };
});

scenario("both on; another page on the address clears all storage; B clicks", (sh) => {
  const A = openTab(sh, "A"); A.page.turnOn(); A.click();
  const B = openTab(sh, "B"); B.click();
  A.storage.clear(); B.click();
  return { ok: sh.stored() === null, note: `B reloads=${B.reloads}, stored=${JSON.stringify(sh.stored())}` };
});

scenario("both on; another tab changes an unrelated key", (sh) => {
  const A = openTab(sh, "A"); A.page.turnOn();
  const B = openTab(sh, "B");
  A.storage.setItem("other", "1");
  return { ok: B.reloads === 0, note: `B reloads=${B.reloads} (no reload expected)` };
});

scenario("both on; A keeps learning (still on); B is not reloaded", (sh) => {
  const A = openTab(sh, "A"); A.page.turnOn();
  const B = openTab(sh, "B"); A.click();
  return { ok: B.reloads === 0, note: `B reloads=${B.reloads} (no reload expected)` };
});

scenario("returning visitor, paused earlier: A turns on, learns, forgets; then B (open, paused) turns on", (sh) => {
  const A0 = openTab(sh, "A0"); A0.page.turnOn(); A0.click(0); A0.click(0); A0.click(0); A0.page.pause();
  sh.tabs.clear();
  const A = openTab(sh, "A"); const B = openTab(sh, "B");
  A.page.turnOn(); A.click(); A.page.forget();
  B.page.turnOn();
  const s = sh.stored();
  return { ok: s !== null && s.steps === 0, note: `B reloads=${B.reloads}; after B turns on, stored steps=${s?.steps} (forgotten data ${s?.steps > 0 ? "written back" : "gone"})` };
});

scenario("both on; B pauses; A (reloaded, off) turns on and forgets; B turns on", (sh) => {
  const A = openTab(sh, "A"); A.page.turnOn(); A.click(); A.click();
  const B = openTab(sh, "B"); B.click(); B.page.pause();
  A.page.turnOn(); A.click(); A.page.forget();
  B.page.turnOn();
  const s = sh.stored();
  return { ok: s !== null && s.steps === 0, note: `A reloads=${A.reloads}, B reloads=${B.reloads}; stored steps=${s?.steps}` };
});

scenario("both on via an import with { enable: true } (README: 'pass enable: true...'); A forgets; B clicks", (sh) => {
  const A = openTab(sh, "A"); A.page.turnOn(); A.click();
  const code = A.page.society.exportSpore();
  const B = openTab(sh, "B"); B.page.pause(); A.reloads; // B paused -> A reloads off
  A.page.turnOn();
  B.page.society.importSpore(code, { enable: true }); // B on, but the example's `on` stays false
  A.page.forget(); B.click();
  const s = sh.stored();
  return { ok: s === null, note: `B engine=${B.page.society.engine.getState().enabled}, B reloads=${B.reloads}; stored=${s ? "enabled " + s.enabled : "nothing"}` };
});

scenario("both on; A forgets; B clicks before its reload lands", (sh) => {
  const A = openTab(sh, "A"); A.page.turnOn(); A.click();
  const B = openTab(sh, "B", { slow: true }); B.click();
  A.page.forget(); B.click(); B.click(); B.finishReload(); B.click();
  return { ok: sh.stored() === null && B.reloads === 1, note: `B reloads=${B.reloads}; stored=${JSON.stringify(sh.stored())}` };
});

scenario("both on; A pauses; B clicks before its reload lands", (sh) => {
  const A = openTab(sh, "A"); A.page.turnOn(); A.click();
  const B = openTab(sh, "B", { slow: true }); B.click();
  A.page.pause(); B.click(); B.finishReload(); B.click();
  return { ok: sh.stored()?.enabled === false, note: `B reloads=${B.reloads}; stored enabled=${sh.stored()?.enabled}` };
});

scenario("a page restored from the back-and-forward cache reloads; a fresh page doesn't", (sh) => {
  const A = openTab(sh, "A");
  A.show(false);
  const fresh = A.reloads;
  A.show(true);
  return { ok: fresh === 0 && A.reloads === 1, note: `fresh show reloads=${fresh}; restored show reloads=${A.reloads}` };
});

scenario("restored from the cache after a forget elsewhere; a click before its reload lands writes nothing", (sh) => {
  const A = openTab(sh, "A", { slow: true }); A.page.turnOn(); A.click(); A.click();
  sh.tabs.delete(A);               // A is frozen in the cache and gets no events
  const X = openTab(sh, "X"); X.page.forget();
  sh.tabs.add(A); A.show(true);    // restored: its reload starts
  A.click(); A.finishReload(); A.click();
  return { ok: sh.stored() === null, note: `A reloads=${A.reloads}; stored=${JSON.stringify(sh.stored())}` };
});

scenario("an off tab reloads when another tab turns the layer on", (sh) => {
  const A = openTab(sh, "A");
  const B = openTab(sh, "B"); B.page.turnOn();
  return { ok: A.reloads === 1 && A.page.society.engine.getState().enabled === true, note: `A reloads=${A.reloads}; A on=${A.page.society.engine.getState().enabled}` };
});

scenario("both on; A forgets; B's slider moves before its reload lands", (sh) => {
  const A = openTab(sh, "A"); A.page.turnOn(); A.click();
  const B = openTab(sh, "B", { slow: true }); B.click();
  A.page.forget(); B.slide(80); B.finishReload();
  return { ok: sh.stored() === null && B.reloads === 1, note: `B reloads=${B.reloads}; stored=${JSON.stringify(sh.stored())}` };
});

scenario("both on; A pauses; B submits an import that turns it on before its reload lands", (sh) => {
  const A = openTab(sh, "A"); A.page.turnOn(); A.click();
  const code = A.page.society.exportSpore();
  const B = openTab(sh, "B", { slow: true });
  A.page.pause(); B.submitImport(code, true); B.finishReload();
  return { ok: sh.stored()?.enabled === false && B.sent === 0, note: `B reloads=${B.reloads}; stored enabled=${sh.stored()?.enabled}; submits sent=${B.sent}` };
});

scenario("both on; A forgets; during B's reload, importCode, turnOn and pause are called directly (as from a shortcut)", (sh) => {
  const A = openTab(sh, "A"); A.page.turnOn(); A.click();
  const code = A.page.society.exportSpore();
  const B = openTab(sh, "B", { slow: true }); B.click();
  A.page.forget(); B.page.importCode(code, true); B.page.turnOn(); B.page.pause(); B.finishReload();
  return { ok: sh.stored() === null, note: `B reloads=${B.reloads}; stored=${JSON.stringify(sh.stored())}` };
});

scenario("both off; A turns on; Forget, clicked in B while its reload is under way, still forgets", (sh) => {
  const A = openTab(sh, "A");
  const B = openTab(sh, "B", { slow: true });
  A.page.turnOn(); A.click(); const pending = B.pending;
  B.clickForget(); B.finishReload();
  return { ok: pending && sh.stored() === null && B.page.society.engine.getState().enabled === false,
    note: `B reload pending=${pending}; stored=${JSON.stringify(sh.stored())}; B on=${B.page.society.engine.getState().enabled}` };
});

scenario("both on; A pauses; Forget, clicked in B while its reload is under way, still forgets", (sh) => {
  const A = openTab(sh, "A"); A.page.turnOn(); A.click();
  const B = openTab(sh, "B", { slow: true });
  A.page.pause(); const pending = B.pending;
  B.clickForget(); B.finishReload();
  return { ok: pending && sh.stored() === null, note: `B reload pending=${pending}; stored=${JSON.stringify(sh.stored())}` };
});

scenario("both on; A forgets; B's voices sit inside a container marked data-forget; a click there before its reload lands writes nothing", (sh) => {
  const A = openTab(sh, "A"); A.page.turnOn(); A.click();
  const B = openTab(sh, "B", { slow: true, wrapped: true }); B.click();
  A.page.forget(); B.click(); B.finishReload();
  return { ok: sh.stored() === null, note: `B reloads=${B.reloads}; stored=${JSON.stringify(sh.stored())}` };
});

scenario("an off tab imports a code without choosing to turn the layer on; it stays off and stores nothing", (sh) => {
  const Z = openTab(sh, "Z"); Z.page.turnOn(); Z.click(); Z.click();
  const code = Z.page.society.exportSpore();
  Z.page.forget(); sh.tabs.delete(Z);
  const A = openTab(sh, "A"); A.submitImport(code, false);
  return { ok: sh.stored() === null && A.page.society.engine.getState().enabled === false && A.sent === 0,
    note: `A on=${A.page.society.engine.getState().enabled}; stored=${JSON.stringify(sh.stored())}; submits sent=${A.sent}` };
});

scenario("both on; A pauses; B's Import button, cancelled in its click handler, is clicked before its reload lands; nothing is sent", (sh) => {
  const A = openTab(sh, "A"); A.page.turnOn(); A.click();
  const code = A.page.society.exportSpore();
  const B = openTab(sh, "B", { slow: true });
  A.page.pause(); B.clickImport(code, true); B.finishReload();
  return { ok: sh.stored()?.enabled === false && B.sent === 0, note: `stored enabled=${sh.stored()?.enabled}; sent=${B.sent}` };
});

scenario("an off tab calls importCode(code) without saying whether to turn on; it stays off", (sh) => {
  const Z = openTab(sh, "Z"); Z.page.turnOn(); Z.click();
  const code = Z.page.society.exportSpore();
  Z.page.forget(); sh.tabs.delete(Z);
  const A = openTab(sh, "A"); A.page.importCode(code);
  return { ok: sh.stored() === null && A.page.society.engine.getState().enabled === false,
    note: `A on=${A.page.society.engine.getState().enabled}; stored=${JSON.stringify(sh.stored())}` };
});

console.log(fails ? `${fails} scenario(s) broken` : "all scenarios as promised");
if (fails) process.exitCode = 1;

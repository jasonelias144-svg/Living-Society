/* Two-tab checks of the README's example (CC0-1.0).
 *
 * Usage (from the repository root): node tests/readme_tabs.mjs
 *
 * Runs the README's "How a page uses it" code block, as written, in two or
 * more simulated tabs that share one storage. Each change fires a `storage`
 * event in every other tab, as browsers do, and `location.reload()` rebuilds
 * that tab's page. Each scenario is a promise the example makes: forgetting,
 * pausing or clearing storage in one tab is never undone by another tab,
 * whether that tab is on, off or paused.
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

function openTab(shared, name) {
  const tab = { name, reloads: 0 };
  function build() {
    const listeners = [];
    const handlers = {};
    const buttons = [0, 1, 2].map((i) => ({ i }));
    buttons.forEach((b) => { b.closest = () => b; });
    const el = (id) => ({ id, value: "50", addEventListener: (t, fn) => { handlers[`${id}:${t}`] = fn; },
      querySelectorAll: () => (id === "voiceList" ? buttons : []) });
    const els = { axisSlider: el("axisSlider"), voiceList: el("voiceList"), mycelium: el("mycelium") };
    const document = { getElementById: (id) => els[id] || null, documentElement: { dataset: {} } };
    const window = { localStorage: shared.forTab(tab), addEventListener: (t, fn) => { if (t === "storage") listeners.push(fn); } };
    const location = { reload: () => { tab.reloads += 1; build(); } };
    tab.listeners = listeners;
    tab.page = makePage(attachLivingSocietyToMidpoint, DEFAULT_STORAGE_KEY, window, document, location);
    tab.click = (i = 1) => handlers["voiceList:click"]({ target: buttons[i] });
    tab.storage = window.localStorage;
  }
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

console.log(fails ? `${fails} scenario(s) broken` : "all scenarios as promised");
if (fails) process.exitCode = 1;

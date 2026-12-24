/* Forget in one tab, then act in another before it hears (CC0-1.0).
 *
 * Usage (from the repository root): node tests/pause_race.mjs
 *
 * Two engines share one storage, as two tabs do. Tab A is on and has learned
 * something. Tab B forgets, which empties storage. Before A hears of it (the
 * `storage` event arrives a moment later in a browser), A's visitor pauses,
 * imports a code, interacts, or presses Turn on (on, or paused earlier). A
 * must not write the forgotten data back: after a pause, an import or an
 * interaction, storage must still be empty; after Turn on, it must hold only
 * a fresh start.
 *
 * Written by Claude (AI), technical lead, for the review of version 2.2
 * (claude-0108), and added to the repository with version 2.3, 2026-12-23.
 * Gemini's files are not changed.
 */
import "./node-channel.mjs"; // see that file: lets the test end under Node
const root = new URL("..", import.meta.url).href;
const { createSporeStore, encodeSpore, createBaselineState } = await import(root + "src/spore-store.js");
const { createMycoLinkBus } = await import(root + "src/mycolink-bus.js");
const { createSocietyEngine } = await import(root + "src/organisms.js");

function storage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), _m: m };
}

function pair() {
  const s = storage();
  const A = createSocietyEngine({ store: createSporeStore(s), bus: createMycoLinkBus(8) });
  A.dispatch({ type: "TOGGLE_SOCIETY", enabled: true });
  A.dispatch({ type: "VOICE_INTERACT", voiceIndex: 3, ts: 1 });
  const B = createSocietyEngine({ store: createSporeStore(s), bus: createMycoLinkBus(8) });
  return { s, A, B };
}

let broken = 0;
// Kept if storage is empty; after Turn on, if it holds only a fresh start.
function report(name, s, turnedOn = false) {
  const stored = [...s._m.values()][0] ?? null;
  const ok = turnedOn ? stored !== null && JSON.stringify({ ...JSON.parse(stored), enabled: false }) === JSON.stringify(createBaselineState()) : stored === null;
  if (!ok) broken += 1;
  console.log(`${ok ? "kept      " : "BROKEN    "}| ${name} | stored=${stored === null ? "null" : stored.slice(0, 60) + "..."}`);
}

{
  const { s, A, B } = pair();
  B.dispatch({ type: "RESET_SOCIETY" });
  A.dispatch({ type: "TOGGLE_SOCIETY", enabled: false });
  report("B forgets; A pauses before its storage event", s);
}
{
  const { s, A, B } = pair();
  B.dispatch({ type: "RESET_SOCIETY" });
  A.dispatch({ type: "IMPORT_SPORE", raw: encodeSpore(createBaselineState()) });
  report("B forgets; A imports a code (still on in memory) before its storage event", s);
}
{
  const { s, A, B } = pair();
  B.dispatch({ type: "RESET_SOCIETY" });
  A.dispatch({ type: "VOICE_INTERACT", voiceIndex: 2, ts: 2 });
  report("B forgets; A interacts before its storage event", s);
}

{
  const { s, A, B } = pair();
  B.dispatch({ type: "RESET_SOCIETY" });
  A.dispatch({ type: "TOGGLE_SOCIETY", enabled: true });
  report("B forgets; A (still on in memory) turns on before its storage event", s, true);
}
{
  const { s, A } = pair();
  A.dispatch({ type: "TOGGLE_SOCIETY", enabled: false });
  const B = createSocietyEngine({ store: createSporeStore(s), bus: createMycoLinkBus(8) });
  B.dispatch({ type: "TOGGLE_SOCIETY", enabled: true });
  B.dispatch({ type: "RESET_SOCIETY" });
  A.dispatch({ type: "TOGGLE_SOCIETY", enabled: true });
  report("A paused; B turns on and forgets; A turns on before its storage event", s, true);
}
{
  // With adoptHeld: A holds no import, so there is nothing to adopt.
  const { s, A, B } = pair();
  B.dispatch({ type: "RESET_SOCIETY" });
  A.dispatch({ type: "TOGGLE_SOCIETY", enabled: true, adoptHeld: true });
  report("B forgets; A (still on in memory) turns on with adoptHeld before its storage event", s, true);
}

console.log(`${broken} case(s) write forgotten data back`);
if (broken) process.exitCode = 1;

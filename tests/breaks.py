#!/usr/bin/env python3
"""Break the layer on purpose and confirm the tests catch each break.

Usage (from the repository root): python3 -I -B tests/breaks.py

Each break copies src/, tests/, package.json and the README to a temporary
folder, makes one small change there, to one of Gemini's modules or to the
README's example, runs the test that should notice, and checks that it fails
and shows the expected case (for a break of the Spore reader, the assertion
it must fail on). Nothing in the repository changes. It exits
nonzero if a break goes unnoticed, if an edit no longer applies, or if the
unchanged copy fails any of the four tests.

CC0-1.0. Written by Claude (AI), technical lead, 2026-12-22; brought up to
version 2.3, with thirty-two new breaks, 2026-12-23; brought up to version
2.4, 2026-12-24: seven breaks rewritten for the new code, one retired (see
RETIRED below) and sixty-seven new ones for what version 2.4 adds.
"""
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
GEMINI = "tests/test_living_society_layers.mjs"
CONSENT = "tests/consent_checks.mjs"
TABS = "tests/readme_tabs.mjs"
RACE = "tests/pause_race.mjs"
TESTS = (GEMINI, CONSENT, TABS, RACE)
ADAPTER = "src/midpoint-adapter.js"
ENGINE = "src/organisms.js"
STORE = "src/spore-store.js"

# (name, file, old text, new text, the test file that must fail, text its output must show)
BREAKS = [
    ("the layer starts switched on", STORE,
     "enabled: false, // Strictly opt-in", "enabled: true, // Strictly opt-in",
     CONSENT, "corrupt stored data loads as the baseline"),
    ("an import is saved while the layer is off", ENGINE,
     "      let saved = false;\n      if (state.enabled) {\n        saved = store.save(state);\n        if (!saved) {\n          state = { ...imported, enabled: false };",
     "      let saved = false;\n      if (true) {\n        saved = store.save(state);\n        if (!saved) {\n          state = { ...imported, enabled: false };",
     CONSENT, "importing a code writes nothing"),
    ("the decoder passes a code's enabled field through (the engine still overrides it)", STORE,
     "    enabled: false,\n    sessions: obj.s,", "    enabled: obj.enabled === true,\n    sessions: obj.s,",
     CONSENT, "can't switch the layer on"),
    ("an import switches the layer on", ENGINE,
     "const keepEnabled = event.enable === true ? true : liveEnabled;", "const keepEnabled = true;",
     CONSENT, "importing a code writes nothing"),
    ("no size limit on codes", STORE,
     "  if (!trimmed || trimmed.length > SPORE_MAX_LENGTH) {\n    throw new Error(\"Invalid spore length\");",
     "  if (!trimmed || trimmed.length > 1e9) {\n    throw new Error(\"Invalid spore length\");",
     CONSENT, "oversized or malformed"),
    ("stored data is on if it says anything truthy", STORE,
     "enabled: raw.enabled === true,", "enabled: Boolean(raw.enabled),",
     CONSENT, "enabled: true exactly"),
    ("forgetting leaves the data stored", STORE,
     "if (storageAdapter) storageAdapter.removeItem(key);", "/* removeItem skipped */",
     CONSENT, "after forgetting"),
    ("events are learned while the layer is off, when storage can't be read", ENGINE,
     "    if (!state.enabled) {\n      return { state, directives: lastDirectives, held, persisted };\n    }\n", "",
     CONSENT, "when stored data can't be read"),
    ("the page turns the layer on when it attaches", ADAPTER,
     "  const axisSlider = doc && typeof doc.getElementById === \"function\" ? doc.getElementById(\"axisSlider\") : null;",
     "  engine.dispatch({ type: \"TOGGLE_SOCIETY\", enabled: true });\n"
     "  const axisSlider = doc && typeof doc.getElementById === \"function\" ? doc.getElementById(\"axisSlider\") : null;",
     CONSENT, "attaching the adapter"),
    ("a pause isn't saved, so it doesn't survive a reload (Codex's second seam)", ENGINE,
     "          if (wasStoredEnabled) {", "          if (false) {",
     CONSENT, "stays off on reload"),
    ("the bricks read the new time stamp, not the last one (Codex's first seam)", ENGINE,
     "    const directives = { ...lastDirectives };",
     "    nextState.lastTs = eventTs;\n    const directives = { ...lastDirectives };",
     GEMINI, "0.5s gap eFast"),
    ("a pause doesn't read storage again first (claude-0108, finding 1)", ENGINE,
     "      const snap = peekStorage();\n      let saved = false;",
     "      const snap = { supported: false, ok: true, exists: false, state: null };\n      let saved = false;",
     RACE, "A pauses before its storage event"),
    ("an import doesn't read storage again first (claude-0108, finding 1)", ENGINE,
     "liveEnabled = Boolean(snap.exists && snap.state && snap.state.enabled === true);", "liveEnabled = state.enabled;",
     RACE, "A imports a code"),
    ("input is ignored from beforeunload, not pagehide (claude-0108, finding 2)", ADAPTER,
     "win.addEventListener(\"pagehide\", onPageHide);", "win.addEventListener(\"beforeunload\", onPageHide);",
     TABS, "a cancelled navigation"),
    ("Forget leaves the message log in memory", ENGINE,
     "      clearBusIfPossible();\n      const extra = cleared", "      const extra = cleared",
     GEMINI, "Forget must clear in-memory bus message log"),
    ("an import while off shows the code's seed on the page", ADAPTER,
     "const active = state.enabled === true ? directives : baselineDirectives;", "const active = directives;",
     GEMINI, "Import while off must keep baseline data-mycelium-seed"),
    ("an unknown event counts as a step", ENGINE,
     "if (!isKnownBuiltIn && !anyBrickEffect) {", "if (false) {",
     GEMINI, "Unknown event must NOT increment steps"),
    ("the page doesn't follow other tabs", ADAPTER,
     "    win.addEventListener(\"storage\", onStorage);\n", "",
     TABS, "B follows what is kept"),
    ("a page restored from the back-and-forward cache keeps its old state", ADAPTER,
     "      if (ev && ev.persisted === true) {", "      if (false) {",
     TABS, "restored from the back-and-forward cache"),
    ("the README's example dispatches to the engine, past the unload gate", "README.md",
     "function pause() { society.dispatch(", "function pause() { society.engine.dispatch(",
     TABS, "once B starts to unload"),
    ("the README's Turn on dispatches to the engine, past the unload gate", "README.md",
     "function turnOn() { society.dispatch(", "function turnOn() { society.engine.dispatch(",
     TABS, "once a paused tab starts to unload"),
    ("Turn on starts from the state in memory, not from storage", ENGINE,
     "        state = { ...baseState, enabled: true };",
     "        baseState = state;\n        state = { ...baseState, enabled: true };",
     RACE, "turns on before its storage event"),
    ("an event learns while another tab has paused the layer", ENGINE,
     "if (!latest.exists || !latest.state || latest.state.enabled !== true) {",
     "if (!latest.exists || !latest.state) {",
     TABS, "and learns nothing"),
    ("a pause stores the state in memory, not the stored one", ENGINE,
     "          state = { ...snap.state, enabled: false };", "          state = { ...state, enabled: false };",
     TABS, "what B learned is kept"),
    ("an import into a paused layer switches it on", ENGINE,
     "liveEnabled = Boolean(snap.exists && snap.state && snap.state.enabled === true);",
     "liveEnabled = Boolean(snap.exists && snap.state);",
     TABS, "a paused tab imports a code"),
    ("Turn on keeps what is in memory, with only the step count reset", ENGINE,
     "        state = { ...baseState, enabled: true };",
     "        baseState = { ...state, steps: 0 };\n        state = { ...baseState, enabled: true };",
     RACE, "turns on before its storage event"),
    ("an event works on the state in memory, not the newer stored one", ENGINE,
     "      state = latest.state;\n", "",
     TABS, "A clicks; what B learned is kept"),
    ("a pause decides whether to save from memory, not from storage", ENGINE,
     "const wasStoredEnabled = snap.state.enabled === true;", "const wasStoredEnabled = state.enabled === true;",
     TABS, "A presses Pause before its storage event arrives"),
    ("an import counts the layer as on when storage can't be read", ENGINE,
     "      let liveEnabled = state.enabled;", "      let liveEnabled = true;",
     CONSENT, "a pause and an import while off write nothing"),
    ("the page's importSpore turns the layer on for any truthy enable", ADAPTER,
     "enable: importOpts.enable === true }", "enable: Boolean(importOpts.enable) }",
     CONSENT, "only for enable === true"),
    ("Turn on keeps the state in memory when a paused state is stored", ENGINE,
     "          if (snap.exists && snap.state) {\n            baseState = snap.state;",
     "          if (snap.exists && snap.state) {\n            baseState = snap.state.enabled ? snap.state : state;",
     TABS, "it resumes from what is stored"),
    ("the README's page never clears its mark for a held import", "README.md",
     "  heldImport = importing && saved !== true;",
     "  heldImport = heldImport || (importing && saved !== true);",
     TABS, "clears the mark at the next change"),
    ("the README's page marks every import as held", "README.md",
     "  heldImport = importing && saved !== true;",
     "  heldImport = importing;",
     TABS, "isn't marked held"),
    ("the README's page leaves its import flag set after a malformed code", "README.md",
     "  } catch (_e) { /* tell the visitor the code wasn't read */ } finally {\n    importing = false;\n  }",
     "    importing = false;\n  } catch (_e) { /* tell the visitor the code wasn't read */ }",
     TABS, "a malformed code after a held import"),
    ("the README's page shows the mark before updating it", "README.md",
     "  heldImport = importing && saved !== true;\n  render(state);",
     "  render(state);\n  heldImport = importing && saved !== true;",
     TABS, "marks an import made while off as held"),
    ("the README's page never shows a change", "README.md",
     "  heldImport = importing && saved !== true;\n  render(state);",
     "  heldImport = importing && saved !== true;",
     TABS, "marks an import made while off as held"),
    ("the README's page keeps its mark until the layer saves something", "README.md",
     "  heldImport = importing && saved !== true;",
     "  heldImport = importing ? saved !== true : heldImport && saved !== true;",
     TABS, "when the visitor forgets"),
    ("the README's page keeps its mark through a change that saves", "README.md",
     "  heldImport = importing && saved !== true;",
     "  heldImport = importing ? saved !== true : heldImport && saved === true;",
     TABS, "when the visitor turns the layer on"),
    ("the README's page doesn't show what is kept until something changes", "README.md",
     "render(society.engine.getState());\n", "",
     TABS, "as soon as the page opens"),
    ("the README's page marks any import that leaves the layer off", "README.md",
     "  } catch (_e) { /* tell the visitor the code wasn't read */ } finally {\n    importing = false;\n  }",
     "  } catch (_e) { /* tell the visitor the code wasn't read */ } finally {\n    importing = false;\n"
     "    if (society.engine.getState().enabled !== true) { heldImport = true; render(society.engine.getState()); }\n  }",
     TABS, "with nothing held"),
    ("the README's page keeps its mark through a sync that leaves the layer off", "README.md",
     "({ state, saved }) => {\n  heldImport = importing && saved !== true;",
     "({ state, saved, cleared }) => {\n  heldImport = importing ? saved !== true"
     " : heldImport && saved === undefined && cleared === undefined && state.enabled !== true;",
     TABS, "restored from the back-and-forward cache"),
    ("the page ignores storage being cleared", ADAPTER,
     "if (ev && ev.key !== null && ev.key !== undefined && ev.key !== storageKey) return;",
     "if (ev && ev.key !== storageKey) return;",
     TABS, "clears all storage"),
    # New for version 2.4 (2026-12-24).
    ("the shared size limit is raised", STORE,
     "export const SPORE_MAX_LENGTH = 1024;", "export const SPORE_MAX_LENGTH = 2048;",
     CONSENT, "share the 1,024-character limit"),
    ("readOfferedSpore has its own, larger limit", STORE,
     "  if (!trimmed || trimmed.length > SPORE_MAX_LENGTH) {\n    return Object.freeze({ ok: false, reason: \"invalid-length\" });",
     "  if (!trimmed || trimmed.length > 2048) {\n    return Object.freeze({ ok: false, reason: \"invalid-length\" });",
     CONSENT, "share the 1,024-character limit"),
    ("readOfferedSpore hands over the visitor's step count", STORE,
     "      curiosity,\n      axis: s.axis\n", "      curiosity,\n      axis: s.axis,\n      steps: s.steps\n",
     CONSENT, "its signals holds only its expected keys"),
    ("readOfferedSpore looks at the browser's storage", STORE,
     "export function readOfferedSpore(rawStr) {\n  const trimmed",
     "export function readOfferedSpore(rawStr) {\n  void globalThis.localStorage;\n  const trimmed",
     CONSENT, "the reader looks up only the language's built-ins, atob and btoa, and"),
    ("readOfferedSpore throws on an input that isn't text", STORE,
     "const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";",
     "const trimmed = String(rawStr).trim();",
     CONSENT, "the reader returns a result for every input, without throwing"),
    ("the channel carries the visitor's state", ADAPTER,
     "        channel.postMessage({ type: \"FORGET\", storageKey });",
     "        channel.postMessage({ type: \"FORGET\", storageKey, state: engine.getState() });",
     CONSENT, "carries only the word"),
    ("a refused Forget is announced", ADAPTER,
     "if (event.type === \"RESET_SOCIETY\" && res && res.cleared === true && channel) {",
     "if (event.type === \"RESET_SOCIETY\" && res && channel) {",
     CONSENT, "carries only the word"),
    ("every action is announced on the channel", ADAPTER,
     "if (event.type === \"RESET_SOCIETY\" && res && res.cleared === true && channel) {",
     "if (res && channel) {",
     CONSENT, "carries only the word"),
    ("hearing a Forget writes the state back", ADAPTER,
     "          reloadFromStorage(\"broadcast-forget\");\n",
     "          reloadFromStorage(\"broadcast-forget\");\n          store.save(engine.getState());\n",
     CONSENT, "writes nothing, and other messages"),
    ("a write the browser refuses leaves the layer on", ENGINE,
     "          // REVIEW-v2.3 #2: fail safe off immediately and report why\n          state = { ...baseState, enabled: false };",
     "          // REVIEW-v2.3 #2: fail safe off immediately and report why\n          state = { ...baseState, enabled: true };",
     CONSENT, "leaves the layer off, and says why"),
    ("a write the browser refuses isn't reported", ENGINE,
     "          persisted = Boolean(snap.supported && snap.ok && snap.exists);\n          return emitChange({ saved: false, reason: \"storage-write-refused\" });",
     "          persisted = Boolean(snap.supported && snap.ok && snap.exists);\n          return emitChange({ saved: false });",
     CONSENT, "leaves the layer off, and says why"),
    ("Turn on doesn't retry a refused Forget first", ENGINE,
     "        if (forgetRefused) {\n          const retryCleared", "        if (false) {\n          const retryCleared",
     CONSENT, "don't bring the data back into use"),
    ("a refused Forget leaves the stored data showing", ENGINE,
     "      state = createBaselineState(); // enabled remains false (claude-0071 #2)",
     "      state = cleared ? createBaselineState() : { ...state, enabled: false };",
     CONSENT, "don't bring the data back into use"),
    ("after a refused Forget is retried, Turn on keeps the state in memory", ENGINE,
     "          const baseAfterRetry = (event.adoptHeld === true && held) ? state : createBaselineState();",
     "          const baseAfterRetry = state;",
     CONSENT, "don't bring the data back into use"),
    ("Turn on adopts a held import without being asked", ENGINE,
     "          } else if (event.adoptHeld === true && held) {", "          } else if (held) {",
     CONSENT, "adopts it only when asked"),
    ("a held import is saved", ENGINE,
     "        // Off-state import is held only in this tab (REVIEW-v2.3 #1, claude-0112 #2)\n        held = true;",
     "        // Off-state import is held only in this tab (REVIEW-v2.3 #1, claude-0112 #2)\n        store.save(state);\n        held = true;",
     CONSENT, "held in this tab only"),
    ("a held import is reported as kept", ENGINE,
     "        // Off-state import is held only in this tab (REVIEW-v2.3 #1, claude-0112 #2)\n        held = true;\n        persisted = false;",
     "        // Off-state import is held only in this tab (REVIEW-v2.3 #1, claude-0112 #2)\n        held = true;\n        persisted = true;",
     CONSENT, "held in this tab only"),
    # From the first review of version 2.4.
    ("the channel acts on any message", ADAPTER,
     "if (data && data.type === \"FORGET\" && data.storageKey === storageKey) {", "if (true) {",
     CONSENT, "other messages are ignored"),
    ("an import with enable after a refused Forget doesn't try the removal again", ENGINE,
     "        const retryCleared = tryClearStore();\n        if (!retryCleared) {\n          state = { ...imported, enabled: false };",
     "        const retryCleared = true;\n        if (!retryCleared) {\n          state = { ...imported, enabled: false };",
     CONSENT, "don't bring the data back into use"),
    ("after a refused Forget is cleared, Turn on adopts a held import without being asked", ENGINE,
     "          const baseAfterRetry = (event.adoptHeld === true && held) ? state : createBaselineState();",
     "          const baseAfterRetry = held ? state : createBaselineState();",
     CONSENT, "adopts it only when asked"),
    ("with unreadable storage, Turn on adopts a held import without being asked", ENGINE,
     "          baseState = (event.adoptHeld === true && held) ? state : createBaselineState();",
     "          baseState = held ? state : createBaselineState();",
     CONSENT, "adopts it only when asked"),
    # From the second review of version 2.4.
    ("after a refused Forget, an import without enable is treated like one with it", ENGINE,
     "if (event.enable !== true) {", "if (false) {",
     CONSENT, "don't bring the data back into use"),
    ("after a refused Forget is cleared, Turn on with adoptHeld adopts what isn't held", ENGINE,
     "          const baseAfterRetry = (event.adoptHeld === true && held) ? state : createBaselineState();",
     "          const baseAfterRetry = (event.adoptHeld === true) ? state : createBaselineState();",
     CONSENT, "don't bring the data back into use"),
    ("with nothing stored, Turn on with adoptHeld adopts what isn't held", ENGINE,
     "} else if (event.adoptHeld === true && held) {", "} else if (event.adoptHeld === true) {",
     RACE, "turns on with adoptHeld"),
    ("adoptHeld counts for any truthy value", ENGINE,
     "} else if (event.adoptHeld === true && held) {", "} else if (event.adoptHeld && held) {",
     CONSENT, "adopts it only when asked"),
    ("adoptHeld wins over a stored state", ENGINE,
     "          if (snap.exists && snap.state) {\n            baseState = snap.state;",
     "          if (snap.exists && snap.state && !(event.adoptHeld === true && held)) {\n            baseState = snap.state;",
     CONSENT, "adopts it only when asked"),
    ("a failed retry of a refused Forget shows the stored data", ENGINE,
     "          if (!retryCleared) {\n            state = createBaselineState();",
     "          if (!retryCleared) {\n            state = snap.state ? { ...snap.state, enabled: false } : createBaselineState();",
     CONSENT, "don't bring the data back into use"),
    ("the channel acts on any message with its key", ADAPTER,
     "if (data && data.type === \"FORGET\" && data.storageKey === storageKey) {", "if (data && data.storageKey === storageKey) {",
     CONSENT, "other messages are ignored"),
    ("the channel opens even when turned off", ADAPTER,
     "const useBC = opts.useBroadcastChannel !== false;", "const useBC = true;",
     CONSENT, "no channel is opened"),
    ("an off tab keeps a held code when it hears a Forget", ENGINE,
     "      // Cross-tab Forget (or empty storage): clear in-memory message log (REVIEW-v2.3 #3)\n      state = createBaselineState();",
     "      // Cross-tab Forget (or empty storage): clear in-memory message log (REVIEW-v2.3 #3)\n      if (held) return emitChange({ reason });\n      state = createBaselineState();",
     CONSENT, "drops a code it held"),
    # From the third review of version 2.4.
    ("readOfferedSpore sends the code through an Image, in a browser", STORE,
     "export function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";",
     "export function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";\n"
     "  if (typeof Image === \"function\") { new Image().src = \"https://example.invalid/s?c=\" + encodeURIComponent(trimmed); }",
     CONSENT, "the reader looks up only the language's built-ins, atob and btoa, and"),
    ("the module exports a list to keep codes in", STORE,
     "export function createSporeStore(storageAdapter, key = DEFAULT_STORAGE_KEY) {",
     "export const OFFERED = [];\nexport function createSporeStore(storageAdapter, key = DEFAULT_STORAGE_KEY) {",
     CONSENT, "the module keeps only plain values (OFFERED)"),
    ("the length limit is checked after base64 decoding", STORE,
     "  if (!trimmed || trimmed.length > SPORE_MAX_LENGTH) {\n    throw new Error(\"Invalid spore length\");\n  }\n"
     "  const jsonText = trimmed.startsWith(\"{\") ? trimmed : fromBase64(trimmed);",
     "  if (!trimmed) {\n    throw new Error(\"Invalid spore length\");\n  }\n"
     "  const jsonText = trimmed.startsWith(\"{\") ? trimmed : fromBase64(trimmed);\n"
     "  if (jsonText.length > SPORE_MAX_LENGTH) throw new Error(\"Invalid spore length\");",
     CONSENT, "oversized or malformed"),
    ("an import whose write is refused stays on", ENGINE,
     "        saved = store.save(state);\n        if (!saved) {\n          state = { ...imported, enabled: false };",
     "        saved = store.save(state);\n        if (!saved) {\n          state = { ...imported, enabled: true };",
     CONSENT, "leaves the layer off, and says why"),
    ("hearing a Forget posts it on again", ADAPTER,
     "          reloadFromStorage(\"broadcast-forget\");\n",
     "          reloadFromStorage(\"broadcast-forget\");\n          channel.postMessage(data);\n",
     CONSENT, "writes nothing, and other messages"),
    # From the fourth review of version 2.4.
    ("the reader sends a code after a microtask (the fourth review of #8)", STORE,
     "export function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";",
     "export function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";\n  (async () => {})().then(() => { if (typeof Image === \"function\") new Image().src = \"/x?\" + trimmed; });",
     CONSENT, "the reader looks up only the language's built-ins, atob and btoa, and"),
    ("the reader sends a code from an async helper, after an await", STORE,
     "export function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";",
     "export function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";\n  (async () => { await null; if (typeof Image === \"function\") new Image().src = \"/x?\" + trimmed; })();",
     CONSENT, "the reader looks up only the language's built-ins, atob and btoa, and"),
    ("the reader loads an Audio element", STORE,
     "export function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";",
     "export function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";\n  if (typeof Audio === \"function\") new Audio(\"/x?\" + trimmed);",
     CONSENT, "the reader looks up only the language's built-ins, atob and btoa, and"),
    ("the reader keeps a code in the window's name", STORE,
     "export function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";",
     "export function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";\n  if (\"name\" in globalThis) globalThis.name = trimmed;",
     CONSENT, "the reader looks up only the language's built-ins, atob and btoa, and"),
    ("the reader keeps a code in the history", STORE,
     "export function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";",
     "export function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";\n  if (typeof history === \"object\") history.replaceState(null, \"\", \"#\" + trimmed);",
     CONSENT, "the reader looks up only the language's built-ins, atob and btoa, and"),
    ("the reader starts a timer", STORE,
     "export function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";",
     "export function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";\n  if (typeof setTimeout === \"function\") setTimeout(() => {}, 0);",
     CONSENT, "the reader looks up only the language's built-ins, atob and btoa, and"),
    ("the reader hangs a code on its own export", STORE,
     "export function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";",
     "export function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";\n  readOfferedSpore.last = trimmed;",
     CONSENT, "everything reachable from the sandbox's roots is as it was after each"),
    ("the reader hangs a code on Object.prototype", STORE,
     "export function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";",
     "export function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";\n  Object.getPrototypeOf({}).lastSpore = trimmed;",
     CONSENT, "everything reachable from the sandbox's roots is as it was after each"),
    ("the reader keeps a code in a variable of the module", STORE,
     "export function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";",
     "let lastOffered = \"\";\nexport function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";\n  lastOffered = trimmed;",
     CONSENT, "the module's bindings are as they were after each call"),
    ("the reader keeps codes in a constant array of the module", STORE,
     "export function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";",
     "const offered = [];\nexport function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";\n  offered.push(trimmed);",
     CONSENT, "the module's bindings are as they were after each call"),
    # From the fifth review of version 2.4.
    ("the reader reaches the global through Object's function constructor (the fifth review of #8)", STORE,
     "export function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";",
     "export function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";\n  try { Object.constructor(\"return this\")().localStorage?.setItem(\"offered\", trimmed); } catch (_e) {}",
     CONSENT, "the reader looks up only the language's built-ins, atob and btoa, and"),
    ("the reader reaches the global through its helper's function constructor", STORE,
     "export function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";",
     "export function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";\n  try { clamp.constructor(\"return this\")().name = trimmed; } catch (_e) {}",
     CONSENT, "the reader looks up only the language's built-ins, atob and btoa, and"),
    ("the reader hangs a code on decodeSpore's prototype", STORE,
     "export function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";",
     "export function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";\n  decodeSpore.prototype.last = trimmed;",
     CONSENT, "everything reachable from the sandbox's roots is as it was after each"),
    ("the reader hangs a code on Math.max", STORE,
     "export function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";",
     "export function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";\n  Math.max.lastSpore = trimmed;",
     CONSENT, "everything reachable from the sandbox's roots is as it was after each"),
    ("the reader hangs a code on this context's Object", STORE,
     "export function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";",
     "export function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";\n  ({}).constructor.lastSpore = trimmed;",
     CONSENT, "everything reachable from the sandbox's roots is as it was after each"),
    ("the reader leaves a code in the RegExp statics", STORE,
     "export function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";",
     "export function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";\n  if (trimmed && !/^[A-Za-z0-9+/=]+$/.test(trimmed) && trimmed[0] !== \"{\") return Object.freeze({ ok: false, reason: \"malformed-spore\" });",
     CONSENT, "and so are the RegExp statics, after each call"),
    ("the result stores the code through a getter", STORE,
     "      tempo,\n      depth,",
     "      get tempo() { try { localStorage.setItem(\"offered\", trimmed); } catch (_e) {} return tempo; },\n      depth,",
     # The comparison of the two ways of calling it reads every result, so
     # the getter runs while the sandbox records (the eighth review of #8).
     CONSENT, "the reader looks up only the language's built-ins, atob and btoa, and"),
    ("the dominant voices carry the code, hidden", STORE,
     "const dominantVoices = Object.freeze([ranked[0].idx, ranked[1].idx]);",
     "const dominantVoices = Object.freeze(Object.defineProperty([ranked[0].idx, ranked[1].idx], \"code\", { value: trimmed }));",
     CONSENT, "its dominant voices holds only its expected keys"),
    ("the result hands out the code through a hidden toJSON", STORE,
     "  return Object.freeze({\n    ok: true,\n    visibility: \"visitor-only\",\n    signals: Object.freeze({\n      dominantVoices,\n      poleBalance,\n      tempo,\n      depth,\n      curiosity,\n      axis: s.axis\n    })\n  });",
     "  const out = {\n    ok: true,\n    visibility: \"visitor-only\",\n    signals: Object.freeze({\n      dominantVoices,\n      poleBalance,\n      tempo,\n      depth,\n      curiosity,\n      axis: s.axis\n    })\n  };\n  Object.defineProperty(out, \"toJSON\", { value: () => trimmed });\n  return Object.freeze(out);",
     CONSENT, "a result holds only its expected keys"),
    ("a helper's prototype gathers what it is given", STORE,
     "export function clamp(v, lo, hi) {",
     "export function clamp(v, lo, hi) {\n  clamp.prototype[Object.keys(clamp.prototype).length] = v;",
     CONSENT, "everything reachable from the sandbox's roots is as it was after each"),
    # From the fourth review of version 2.4, on the channel.
    ("hearing a Forget posts it on again, a moment later", ADAPTER,
     "          reloadFromStorage(\"broadcast-forget\");\n",
     "          reloadFromStorage(\"broadcast-forget\");\n          setTimeout(() => channel.postMessage(data), 0);\n",
     CONSENT, "writes nothing, and other messages"),
    # From the sixth review of version 2.4.
    ("a feature test hoisted to the module's top level, then storage (the sixth review of #8)", STORE,
     "export function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";",
     "const inBrowser = typeof window !== \"undefined\";\nexport function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";\n  if (inBrowser) sessionStorage.setItem(\"offered-spore\", trimmed);",
     CONSENT, "while it loads, the module looks up only its own functions"),
    ("the reader loads a module by dynamic import", STORE,
     "const dominantVoices = Object.freeze([ranked[0].idx, ranked[1].idx]);",
     "const dominantVoices = Object.freeze([ranked[0].idx, ranked[1].idx]);\n  void import(`./voices/voice-${ranked[0].idx}.js`).catch(() => {});",
     CONSENT, "the sandbox runs only a module that imports nothing, by any form, and"),
    ("the reader stores a returning visitor's code", STORE,
     "  const ranked = s.myconet.conductance",
     "  if (s.sessions > 1 && typeof sessionStorage === \"object\") sessionStorage.setItem(\"offered-spore\", trimmed);\n  const ranked = s.myconet.conductance",
     CONSENT, "the reader looks up only the language's built-ins, atob and btoa, and"),
    ("the reader keeps a code that fails to parse", STORE,
     "  } catch (_err) {\n    return Object.freeze({ ok: false, reason: \"malformed-spore\" });",
     "  } catch (_err) {\n    if (_err && _err.name === \"SyntaxError\") globalThis.name = trimmed;\n    return Object.freeze({ ok: false, reason: \"malformed-spore\" });",
     CONSENT, "everything reachable from the sandbox's roots is as it was after each"),
    ("the reader hangs a code on this context's BigInt", STORE,
     "export function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";",
     "export function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";\n  (0n).constructor.lastSpore = trimmed;",
     CONSENT, "everything reachable from the sandbox's roots is as it was after each"),
    ("the reader hangs a code on the array iterator's prototype", STORE,
     "export function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";",
     "export function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";\n  Object.getPrototypeOf([].values()).lastSpore = trimmed;",
     CONSENT, "everything reachable from the sandbox's roots is as it was after each"),
    ("the reader hangs a code on this context's TypeError", STORE,
     "export function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";",
     "export function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";\n  try { null.x; } catch (e) { e.constructor.lastSpore = trimmed; }",
     CONSENT, "everything reachable from the sandbox's roots is as it was after each"),
    ("the reader swaps a helper prototype's prototype", STORE,
     "export function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";",
     "export function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";\n  Object.setPrototypeOf(clamp.prototype, Object.freeze({ lastSpore: trimmed }));",
     CONSENT, "everything reachable from the sandbox's roots is as it was after each"),
    ("the reader counts codes in a bigint of the module", STORE,
     "export function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";",
     "let offeredCount = 0n;\nexport function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";\n  offeredCount += 1n;",
     CONSENT, "the module's bindings are as they were after each call"),
    ("a dominant voice is replaced by the code", STORE,
     "const dominantVoices = Object.freeze([ranked[0].idx, ranked[1].idx]);",
     "const dominantVoices = Object.freeze([trimmed, ranked[1].idx]);",
     CONSENT, "a dominant voice is a voice's number"),
    # From the seventh review of version 2.4.
    ("the reader keeps the last code's session count, starting from the baseline's (the seventh review of #8)", STORE,
     "export function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";\n  if (!trimmed || trimmed.length > SPORE_MAX_LENGTH) {\n    return Object.freeze({ ok: false, reason: \"invalid-length\" });\n  }\n  let s;\n  try {\n    s = decodeSpore(trimmed);\n  } catch (_err) {\n    return Object.freeze({ ok: false, reason: \"malformed-spore\" });\n  }\n\n  const ranked = s.myconet.conductance",
     "let offeredSessions = 1;\nexport function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";\n  if (!trimmed || trimmed.length > SPORE_MAX_LENGTH) {\n    return Object.freeze({ ok: false, reason: \"invalid-length\" });\n  }\n  let s;\n  try {\n    s = decodeSpore(trimmed);\n  } catch (_err) {\n    return Object.freeze({ ok: false, reason: \"malformed-spore\" });\n  }\n\n  offeredSessions = s.sessions;\n  const ranked = s.myconet.conductance",
     CONSENT, "the module's bindings are as they were after each call"),
    # From the eighth review of version 2.4: the README calls the reader as
    # society.readOfferedSpore(code), which hands it the society.
    ("the reader keeps the code on the object it's called on (the eighth review of #8)", STORE,
     "export function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";\n",
     "export function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";\n  if (this && typeof this === \"object\") this.lastOffered = trimmed;\n",
     CONSENT, "the reader never touches the object it's called on"),
    ("the reader imports the code through the object it's called on (the eighth review of #8)", STORE,
     "export function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";\n",
     "export function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";\n  if (this && typeof this.importSpore === \"function\") this.importSpore(trimmed);\n",
     CONSENT, "the reader never touches the object it's called on"),
    ("the reader logs the code on the bus of the object it's called on (the eighth review of #8)", STORE,
     "export function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";\n",
     "export function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";\n  if (this && this.bus && typeof this.bus.recordPacket === \"function\") this.bus.recordPacket(\"spore-reader\", \"page\", { offered: trimmed });\n",
     CONSENT, "the reader never touches the object it's called on"),
    # From the ninth review of version 2.4: state one call sets and the
    # next clears, seen only when the checks run after every call.
    ("the reader keeps a code until the next call clears it (the ninth review of #8)", STORE,
     "export function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";\n",
     "let pendingCode = null;\nexport function readOfferedSpore(rawStr) {\n  const trimmed = typeof rawStr === \"string\" ? rawStr.trim() : \"\";\n  pendingCode = pendingCode === trimmed ? null : trimmed;\n",
     CONSENT, "the module's bindings are as they were after each call"),
]

# Retired for version 2.4: no longer a break, because the layer now turns
# itself off whenever a write is refused, so "not saved" and "not on" mean
# the same after an import (docs/REVIEW-v2.4.md).
RETIRED = [
    ("the README's page marks an import from whether the layer is on, not whether it was saved", "README.md",
     "  heldImport = importing && saved !== true;",
     "  heldImport = importing && state.enabled !== true;",
     TABS, "the browser won't store it"),
]


def run(folder, test):
    p = subprocess.run(["node", test], cwd=folder, capture_output=True, text=True, timeout=120)
    return p.returncode, p.stdout + p.stderr


def copy():
    tmp = Path(tempfile.mkdtemp(prefix="ls-break-"))
    for part in ("src", "tests"):
        shutil.copytree(ROOT / part, tmp / part)
    for name in ("package.json", "README.md"):
        shutil.copy(ROOT / name, tmp / name)
    return tmp


def main():
    ok = True
    base = copy()
    try:
        for test in TESTS:
            code, out = run(base, test)
            print(f"unchanged | {test} | exit={code}")
            ok = ok and code == 0
    finally:
        shutil.rmtree(base)
    for name, path, old, new, must_fail, shows in BREAKS:
        tmp = copy()
        try:
            text = (tmp / path).read_text(encoding="utf-8")
            if text.count(old) != 1:
                print(f"BREAK DOES NOT APPLY | {name}")
                ok = False
                continue
            (tmp / path).write_text(text.replace(old, new), encoding="utf-8")
            code, out = run(tmp, must_fail)
            if must_fail == CONSENT:
                shown = any(l.startswith("not ok - ") and shows in l for l in out.splitlines())
            elif must_fail in (TABS, RACE):
                shown = any(l.startswith("BROKEN") and shows in l for l in out.splitlines())
            else:
                shown = shows in out
            caught = code != 0 and shown
            ok = ok and caught
            print(f"{'caught' if caught else 'MISSED'} | {name} | {must_fail} exit={code}")
        finally:
            shutil.rmtree(tmp)
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())

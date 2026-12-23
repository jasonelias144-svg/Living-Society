#!/usr/bin/env python3
"""Break the layer on purpose and confirm the tests catch each break.

Usage (from the repository root): python3 -I -B tests/breaks.py

Each break copies src/, tests/, package.json and the README to a temporary
folder, makes one small change there, to one of Gemini's modules or to the
README's example, runs the test that should notice, and checks that it fails
and shows the expected case. Nothing in the repository changes. It exits
nonzero if a break goes unnoticed, if an edit no longer applies, or if the
unchanged copy fails any of the four tests.

CC0-1.0. Written by Claude (AI), technical lead, 2026-12-22; brought up to
version 2.3, with thirty-two new breaks, 2026-12-23.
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
     "      if (state.enabled) {\n        saved = store.save(state);\n      }\n      bus.recordPacket(\"MycoLink\"",
     "      saved = store.save(state);\n      bus.recordPacket(\"MycoLink\"",
     CONSENT, "importing a code writes nothing"),
    ("the decoder passes a code's enabled field through (the engine still overrides it)", STORE,
     "    enabled: false,\n    sessions: obj.s,", "    enabled: obj.enabled === true,\n    sessions: obj.s,",
     CONSENT, "can't switch the layer on"),
    ("an import switches the layer on", ENGINE,
     "const keepEnabled = event.enable === true ? true : liveEnabled;", "const keepEnabled = true;",
     CONSENT, "importing a code writes nothing"),
    ("no size limit on codes", STORE,
     "trimmed.length > 1024", "trimmed.length > 1e9",
     CONSENT, "oversized or malformed"),
    ("stored data is on if it says anything truthy", STORE,
     "enabled: raw.enabled === true,", "enabled: Boolean(raw.enabled),",
     CONSENT, "enabled: true exactly"),
    ("forgetting leaves the data stored", STORE,
     "if (storageAdapter) storageAdapter.removeItem(key);", "/* removeItem skipped */",
     CONSENT, "after forgetting"),
    ("events are learned while the layer is off, when storage can't be read", ENGINE,
     "    if (!state.enabled) {\n      return { state, directives: lastDirectives };\n    }\n", "",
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
     "        bus.clearPackets();\n", "",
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
     "        const baseState = (snap.supported && snap.ok)\n"
     "          ? (snap.exists && snap.state ? snap.state : createBaselineState())\n"
     "          : state;",
     "        const baseState = state;",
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
     "        const baseState = (snap.supported && snap.ok)\n"
     "          ? (snap.exists && snap.state ? snap.state : createBaselineState())\n"
     "          : state;",
     "        const baseState = { ...state, steps: 0 };",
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
     "          ? (snap.exists && snap.state ? snap.state : createBaselineState())",
     "          ? (snap.exists && snap.state ? (snap.state.enabled ? snap.state : state) : createBaselineState())",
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
    ("the README's page marks an import from whether the layer is on, not whether it was saved", "README.md",
     "  heldImport = importing && saved !== true;",
     "  heldImport = importing && state.enabled !== true;",
     TABS, "the browser won't store it"),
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

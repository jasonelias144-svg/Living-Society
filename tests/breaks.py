#!/usr/bin/env python3
"""Break the layer on purpose and confirm the tests catch each break.

Usage (from the repository root): python3 -I -B tests/breaks.py

Each break copies src/ and tests/ to a temporary folder, makes one small change
to one of Gemini's modules there, runs both test files, and checks that the
expected test fails. Nothing in the repository changes. It exits nonzero if a
break goes unnoticed, if an edit no longer applies, or if the unchanged copy
fails.

CC0-1.0. Written by Claude (AI), technical lead, 2026-12-22.
"""
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
GEMINI = "tests/test_living_society_layers.mjs"
CONSENT = "tests/consent_checks.mjs"

# (name, file, old text, new text, the test file that must fail, text its output must show)
BREAKS = [
    ("the layer starts switched on", "src/spore-store.js",
     "enabled: false, // Strictly opt-in", "enabled: true, // Strictly opt-in",
     CONSENT, "never turned on"),
    ("turning it off always writes", "src/organisms.js",
     "if (nextEnabled || wasEnabled) {", "if (true) {",
     CONSENT, "turning it off writes nothing"),
    ("an import is saved while the layer is off", "src/organisms.js",
     "      if (state.enabled) {\n        store.save(state);\n      }\n      bus.recordPacket(\"MycoLink\"",
     "      store.save(state);\n      bus.recordPacket(\"MycoLink\"",
     CONSENT, "importing a code writes nothing"),
    ("the decoder passes a code's enabled field through (the engine still overrides it)", "src/spore-store.js",
     "    enabled: false,\n    sessions: obj.s,", "    enabled: obj.enabled === true,\n    sessions: obj.s,",
     CONSENT, "can't switch the layer on"),
    ("an import switches the layer on", "src/organisms.js",
     "const keepEnabled = event.enable === true ? true : state.enabled;", "const keepEnabled = true;",
     CONSENT, "importing a code writes nothing"),
    ("no size limit on codes", "src/spore-store.js",
     "trimmed.length > 1024", "trimmed.length > 1e9",
     CONSENT, "oversized or malformed"),
    ("stored data is on if it says anything truthy", "src/spore-store.js",
     "enabled: raw.enabled === true,", "enabled: Boolean(raw.enabled),",
     CONSENT, "enabled: true exactly"),
    ("forgetting leaves the data stored", "src/spore-store.js",
     "if (storageAdapter) storageAdapter.removeItem(key);", "/* removeItem skipped */",
     CONSENT, "after forgetting"),
    ("events are learned while the layer is off", "src/organisms.js",
     "    if (!state.enabled) {\n      return { state, directives: lastDirectives };\n    }\n", "",
     CONSENT, "every kind of event"),
    ("the page turns the layer on when it attaches", "src/midpoint-adapter.js",
     "  const axisSlider = doc.getElementById(\"axisSlider\");",
     "  engine.dispatch({ type: \"TOGGLE_SOCIETY\", enabled: true });\n  const axisSlider = doc.getElementById(\"axisSlider\");",
     CONSENT, "attaching the adapter"),
    ("a pause isn't saved, so it doesn't survive a reload (Codex's second seam)", "src/organisms.js",
     "if (nextEnabled || wasEnabled) {", "if (nextEnabled) {",
     CONSENT, "stays off on reload"),
    ("the bricks read the new time stamp, not the last one (Codex's first seam)", "src/organisms.js",
     "    const directives = { ...lastDirectives };",
     "    nextState.lastTs = eventTs;\n    const directives = { ...lastDirectives };",
     GEMINI, "0.5s gap eFast"),
]


def run(folder, test):
    p = subprocess.run(["node", test], cwd=folder, capture_output=True, text=True, timeout=120)
    return p.returncode, p.stdout + p.stderr


def copy():
    tmp = Path(tempfile.mkdtemp(prefix="ls-break-"))
    for part in ("src", "tests"):
        shutil.copytree(ROOT / part, tmp / part)
    shutil.copy(ROOT / "package.json", tmp / "package.json")
    return tmp


def main():
    ok = True
    base = copy()
    try:
        for test in (GEMINI, CONSENT):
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

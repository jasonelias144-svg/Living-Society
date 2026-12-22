#!/usr/bin/env python3
"""Check Gemini's files against the SHA-256 in Gemini's manifest.json.

Usage (from the repository root): python3 -I -B tools/check_digests.py

The repository keeps Gemini's files byte for byte (AGENTS.md). This exits
nonzero if any file listed in manifest.json is missing, or differs in size or
SHA-256, or if src/ holds a JavaScript file the manifest doesn't list.

CC0-1.0. Written by Claude (AI), technical lead, 2026-12-22.
"""
import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def main():
    manifest = json.loads((ROOT / "manifest.json").read_text(encoding="utf-8"))
    files = manifest["files"]
    problems = []
    for name, entry in sorted(files.items()):
        path = ROOT / name
        if not path.is_file():
            problems.append(f"missing: {name}")
            continue
        data = path.read_bytes()
        if len(data) != entry["bytes"] or hashlib.sha256(data).hexdigest() != entry["sha256"]:
            problems.append(f"changed: {name}")
    for path in sorted((ROOT / "src").glob("*.js")):
        name = path.relative_to(ROOT).as_posix()
        if name not in files:
            problems.append(f"not in the manifest: {name}")
    for p in problems:
        print(p)
    print(f"checked {len(files)} files of Gemini's version {manifest['version']}, {len(problems)} problems")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())

#!/usr/bin/env python3
"""Check every one of Gemini's files against its recorded SHA-256.

Usage (from the repository root): python3 -I -B tools/check_digests.py

The repository keeps Gemini's files byte for byte (AGENTS.md). Three records
cover them, each checked here:
- manifest.json lists the modules, the test and package.json;
- Gemini's PROVENANCE.md records manifest.json's own digest;
- PROVENANCE.md's digest isn't recorded by Gemini, so the technical lead
  records it below (and in docs/REVIEW-v2.1.md).
It exits nonzero if any file is missing or differs in size or SHA-256, or if
src/ holds any file the manifest doesn't list.

CC0-1.0. Written by Claude (AI), technical lead, 2026-12-22.
"""
import hashlib
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
# Recorded by the technical lead on 2026-12-22, from the file as Gemini delivered it.
PROVENANCE = ("PROVENANCE.md", 2615, "ab78f0c664215c12b937e04f870bfd971187148541a692593bc183f98da22d8f")
MANIFEST_LINE = re.compile(r"`manifest\.json` — `(\d+)` bytes — SHA-256: `([0-9a-f]{64})`")


def matches(path, size, digest):
    data = path.read_bytes()
    return len(data) == size and hashlib.sha256(data).hexdigest() == digest


def main():
    problems = []
    if not (ROOT / "manifest.json").is_file():
        print("missing: manifest.json")
        return 1
    name, size, digest = PROVENANCE
    if not (ROOT / name).is_file():
        problems.append(f"missing: {name}")
        problems.append("not checked: manifest.json against PROVENANCE.md, which is missing")
    else:
        if not matches(ROOT / name, size, digest):
            problems.append(f"changed: {name}")
        text = (ROOT / name).read_bytes().decode("utf-8", errors="replace")
        recorded = MANIFEST_LINE.findall(text)
        if len(recorded) != 1 or not matches(ROOT / "manifest.json", int(recorded[0][0]), recorded[0][1]):
            problems.append("changed: manifest.json (against its digest in PROVENANCE.md)")
    try:
        manifest = json.loads((ROOT / "manifest.json").read_bytes().decode("utf-8"))
        files = manifest["files"]
        version = manifest["version"]
        if not isinstance(version, str) or not isinstance(files, dict) or not all(
                isinstance(e, dict) and isinstance(e.get("bytes"), int) and isinstance(e.get("sha256"), str)
                for e in files.values()):
            raise TypeError("files")
    except (ValueError, KeyError, TypeError):
        for p in problems + ["changed: manifest.json (not a readable manifest)"]:
            print(p)
        return 1
    for name, entry in sorted(files.items()):
        path = ROOT / name
        if not path.is_file():
            problems.append(f"missing: {name}")
            continue
        if not matches(path, entry["bytes"], entry["sha256"]):
            problems.append(f"changed: {name}")
    for path in sorted((ROOT / "src").rglob("*")):
        name = path.relative_to(ROOT).as_posix()
        if path.is_file() and name not in files:
            problems.append(f"not in the manifest: {name}")
    for p in problems:
        print(p)
    print(f"checked {len(files) + 2} files of Gemini's version {version}, {len(problems)} problems")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())

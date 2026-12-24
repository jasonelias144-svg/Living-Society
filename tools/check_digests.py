#!/usr/bin/env python3
"""Check every one of Gemini's files against its recorded SHA-256.

Usage (from the repository root): python3 -I -B tools/check_digests.py

The repository keeps Gemini's files byte for byte (AGENTS.md). Two records
cover them, each checked here:
- manifest.json lists the modules, the test and package.json, with their
  sizes and digests;
- manifest.json itself, and PROVENANCE.md, which Gemini's manifest doesn't
  fingerprint, are recorded by the technical lead below (and in the review
  record, docs/REVIEW-v2.4.md). Gemini delivered PROVENANCE.md as a Google
  Doc; the file here is its plain-text export, with the escapes Google Docs
  adds, trailing spaces and extra blank lines removed.
The manifest may list its files as a list of {path, bytes, sha256} (as
version 2.3's did) or as a map of path to {bytes, sha256} (as 2.4's does).
It exits nonzero if any file is missing or differs in size or SHA-256, or if
src/ holds any file the manifest doesn't list.

CC0-1.0. Written by Claude (AI), technical lead, 2026-12-22; brought up to
version 2.3, 2026-12-23, and to version 2.4, 2026-12-24.
"""
import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
# Recorded by the technical lead on 2026-12-24, from the files as Gemini delivered them.
RECORDED = [
    ("manifest.json", 1119, "add1040d694523598dd9e6a6a534f12ca34162af468d4d3ddb2790e15e76b488"),
    ("PROVENANCE.md", 2580, "f2848a047f0a4a87c57bd3ce40c0df78e16dbf87e8adab4d0cec88e06862bc30"),
]


def matches(path, size, digest):
    data = path.read_bytes()
    return len(data) == size and hashlib.sha256(data).hexdigest() == digest


def main():
    problems = []
    for name, size, digest in RECORDED:
        if not (ROOT / name).is_file():
            problems.append(f"missing: {name}")
        elif not matches(ROOT / name, size, digest):
            problems.append(f"changed: {name}")
    try:
        manifest = json.loads((ROOT / "manifest.json").read_bytes().decode("utf-8"))
        entries = manifest["files"]
        if isinstance(entries, dict):
            entries = [{"path": k, **v} if isinstance(v, dict) else None for k, v in entries.items()]
        version = manifest["version"]
        if not isinstance(version, str) or not isinstance(entries, list) or not all(
                isinstance(e, dict) and isinstance(e.get("path"), str) and isinstance(e.get("bytes"), int)
                and isinstance(e.get("sha256"), str) for e in entries):
            raise TypeError("files")
    except (OSError, ValueError, KeyError, TypeError):
        for p in problems + ["changed: manifest.json (not a readable manifest)"]:
            print(p)
        return 1
    files = {e["path"]: e for e in entries}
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
    print(f"checked {len(files) + len(RECORDED)} files of Gemini's version {version}, {len(problems)} problems")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())

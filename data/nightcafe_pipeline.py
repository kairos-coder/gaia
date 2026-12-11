#!/usr/bin/env python3
"""nightcafe_pipeline.py — run the NightCafe->Gaia stages, write a manifest.

The chain that makes the scripts a pipeline: palette -> divination seeds ->
archive report, each stage timed, counted, and recorded with status
ok|partial|failed in data/nightcafe-pipeline-manifest.json. The manifest is
the proof the pipeline ran, not just that the scripts exist.

Deliberately NOT in the chain:
- Face matcher (extension 1): Telos is all-pixel by Matthew's ruling
  (2026-12-11) — no premade faces, so no face slots to fill.
- Seam-tested tiles (extension 2): already implemented inside
  nightcafe_palette.py (edge-delta seam score, 50 tiles kept).
Run after every catalogue batch ingest + deck rebuild:
    python3 data/ingest_nightcafe.py catalogue-batch-NNN.json
    python3 data/build_decks.py
    python3 data/nightcafe_pipeline.py
"""
import json, subprocess, sys, time
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
MANIFEST = DATA / "nightcafe-pipeline-manifest.json"

STAGES = [
    ("palette", "nightcafe_palette.py", "data/nightcafe-palette.json", "count"),
    ("divination_seeds", "divination_seeds.py", "data/divination-seeds.json", None),
    ("archive_report", "archive_report.py", "data/archive-report.md", None),
]

def stage_output_count(name, rel):
    p = ROOT / rel
    if not p.exists():
        return None
    if name == "palette":
        return json.loads(p.read_text())["count"]
    if name == "divination_seeds":
        c = json.loads(p.read_text())["counts"]
        return {"celestial": c["celestial_seeds"], "chthonic": c["chthonic_seeds"]}
    return p.stat().st_size  # report: bytes written

def main():
    aph = json.loads((ROOT / "aphrodite" / "images.json").read_text())
    manifest = {
        "schema": "gaia-nightcafe-pipeline-manifest/1",
        "ran": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "input": {"nightcafe_images": len(aph["images"]),
                  "catalogue_batches": len(list(DATA.glob("catalogue-batch-*.json")))},
        "stages": [],
        "skipped": [
            {"stage": "face_matcher",
             "reason": "Telos all-pixel ruling 2026-12-11: no premade faces"},
            {"stage": "tile_seam",
             "reason": "already inside nightcafe_palette.py (seam-scored tiles)"},
        ],
    }
    warnings = []
    # Loud, never silent: no prompt corpus = seeds/anchors run on title proxy.
    if not any(im.get("prompt") for im in aph["images"]) and not any(
            (ROOT / c).exists() for c in
            ("metadata.csv", "data/metadata.csv", "nightcafe/metadata.csv")):
        warnings.append("PROMPT CORPUS MISSING: no metadata.csv / prompt "
                        "fields; divination seeds + anchors scored from "
                        "titles (second-best source)")
    failed = False
    for name, script, rel, _ in STAGES:
        t0 = time.time()
        proc = subprocess.run([sys.executable, str(DATA / script)],
                              capture_output=True, text=True, cwd=ROOT)
        entry = {
            "stage": name,
            "script": f"data/{script}",
            "status": "ok" if proc.returncode == 0 else "failed",
            "seconds": round(time.time() - t0, 2),
            "output": rel,
            "output_count": stage_output_count(name, rel) if proc.returncode == 0 else None,
            "stdout_tail": proc.stdout.strip().splitlines()[-1] if proc.stdout.strip() else "",
        }
        for line in (proc.stderr or "").splitlines():
            if "WARNING" in line and line.strip() not in warnings:
                warnings.append(line.strip())
        if proc.returncode != 0:
            entry["stderr_tail"] = proc.stderr.strip().splitlines()[-1] if proc.stderr.strip() else ""
            failed = True
        manifest["stages"].append(entry)
        print(f"{name}: {entry['status']} ({entry['seconds']}s) {entry['stdout_tail']}")
        if failed:
            break  # later stages read earlier outputs; don't chain on failure

    manifest["warnings"] = warnings
    manifest["status"] = "failed" if failed else ("partial" if warnings else "ok")
    MANIFEST.write_text(json.dumps(manifest, indent=1) + "\n")
    print(f"manifest -> {MANIFEST.relative_to(ROOT)} status={manifest['status']}")
    for w in warnings:
        print(f"WARNING: {w}")
    return 1 if failed else 0

if __name__ == "__main__":
    sys.exit(main())

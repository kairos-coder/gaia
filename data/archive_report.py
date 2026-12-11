#!/usr/bin/env python3
"""archive_report.py — one-page health report for the Gaia image archive.

Extension 4 of the nightcafe2gaia pipeline, adapted to what actually exists:
image deck (data/image-deck.json), NightCafe pool (aphrodite/images.json),
palette index (data/nightcafe-palette.json), divination seeds
(data/divination-seeds.json), catalogue batches, and on-disk sizes.

Gaps round (2026-12-11, council report-reading):
- Risk section: numbers with their consequence named, not just counts.
- Excluded-seed sample: 10 evenly-spaced excluded titles with reasons,
  so the exclusion rate is evidence, not a claim.
- Worst tapestry tile flagged by file/id/seam (visible-join risk).
- Prompt corpus missing = LOUD warning at top of report + stderr +
  pipeline manifest; titles are a second-best proxy, never silent.
- --diff: metrics snapshot per run in data/reports/; report shows delta
  vs the previous snapshot (latest prior file), so the monthly inventory
  is a trend, not a snapshot. Diff runs by default when a previous
  snapshot exists; --no-diff suppresses it.
- Standing decision recorded: the archive is a divination-seeds +
  tapestry source, NOT a Telos face source (6 portrait candidates,
  dark skew; Telos is all-pixel by ruling, faces from dedicated pass).

Writes data/archive-report.md + data/reports/archive-metrics-<date>.json.
"""
import argparse, json, sys
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
REPORTS = DATA / "reports"

def load(name):
    p = DATA / name
    return json.loads(p.read_text()) if p.exists() else None

def dir_mb(p):
    if not p.exists():
        return 0.0
    return sum(f.stat().st_size for f in p.rglob("*") if f.is_file()) / 1e6

def table(rows, head):
    out = [f"| {head[0]} | {head[1]} |", "|---|---|"]
    out += [f"| {a} | {b} |" for a, b in rows]
    return "\n".join(out)

def prompt_corpus(images):
    """(present, detail) — real prompts, not title proxy."""
    with_prompt = sum(1 for im in images if im.get("prompt"))
    for cand in (ROOT / "metadata.csv", DATA / "metadata.csv",
                 ROOT / "nightcafe" / "metadata.csv"):
        if cand.exists():
            return True, f"{cand.relative_to(ROOT)} present"
    if with_prompt:
        return True, f"{with_prompt}/{len(images)} images carry a prompt field"
    return False, "no metadata.csv and no prompt field on any image"

def previous_snapshot(today):
    if not REPORTS.exists():
        return None
    cands = sorted(p for p in REPORTS.glob("*.json")
                   if p.name != f"archive-metrics-{today}.json")
    if not cands:
        return None
    try:
        return cands[-1].name, json.loads(cands[-1].read_text())
    except Exception:
        return None

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--diff", action="store_true",
                    help="show delta vs previous snapshot in data/reports/ (default when one exists)")
    ap.add_argument("--no-diff", action="store_true", help="suppress diff section")
    args = ap.parse_args()

    deck = load("image-deck.json") or {"cards": [], "counts": {}}
    aph = json.loads((ROOT / "aphrodite" / "images.json").read_text())
    pal = load("nightcafe-palette.json")
    seeds = load("divination-seeds.json")
    batches = sorted(DATA.glob("catalogue-batch-*.json"))
    cards, images = deck["cards"], aph["images"]
    today = datetime.now(timezone.utc).date().isoformat()
    n = max(len(images), 1)

    has_prompt, prompt_detail = prompt_corpus(images)
    truncated = sum(1 for im in images if im.get("title", "").rstrip().endswith("..."))
    untitled = sum(1 for im in images if not im.get("title"))

    dims = aspect = lum = Counter()
    dupes, seams, worst_tile, portrait_c = {}, [], None, 0
    if pal:
        dims = Counter(f"{im['width']}x{im['height']}" for im in pal["images"])
        for im in pal["images"]:
            r = im["width"] / max(im["height"], 1)
            aspect["portrait" if r < 0.9 else "landscape" if r > 1.1 else "square"] += 1
        hashes = Counter(im["hash"] for im in pal["images"])
        dupes = {h: c for h, c in hashes.items() if c > 1}
        lum = Counter("dark" if im["luminance"] < 0.25 else
                      "mid" if im["luminance"] < 0.5 else "bright"
                      for im in pal["images"])
        seams = [t["seam"] for t in pal.get("tiles", [])]
        worst_tile = max(pal.get("tiles", []), key=lambda t: t["seam"], default=None)
        portrait_c = pal.get("portrait_candidates", 0)

    sc = (seeds or {}).get("counts", {})
    img_mb, thumb_mb = dir_mb(ROOT / "nightcafe" / "img"), dir_mb(ROOT / "nightcafe" / "thumb")
    per_image = (img_mb + thumb_mb) / n

    metrics = {
        "date": today,
        "deck_cards": len(cards),
        "nightcafe_images": len(images),
        "catalogue_batches": len(batches),
        "anchors": len(deck.get("anchors", {})),
        "truncated_titles": truncated,
        "portrait_candidates": portrait_c,
        "dark_images": lum.get("dark", 0),
        "bright_images": lum.get("bright", 0),
        "celestial_seeds": sc.get("celestial_seeds", 0),
        "chthonic_seeds": sc.get("chthonic_seeds", 0),
        "excluded_noise": sc.get("excluded_noise", 0),
        "unscored": sc.get("unscored", 0),
        "tiles_kept": len(seams),
        "worst_tile_seam": worst_tile["seam"] if worst_tile else None,
        "disk_mb": round(img_mb + thumb_mb, 1),
        "prompt_corpus_present": has_prompt,
    }

    lines = [f"# Gaia image archive — health report ({today})", ""]
    if not has_prompt:
        warn = (f"⚠️ **WARNING — PROMPT CORPUS MISSING** ({prompt_detail}). "
                "Seed phrases and anchors below are scored from titles/tags, "
                "the second-best source; full NightCafe prompts are the rich "
                "vocabulary and are not in this archive. Do not trust seed "
                "coverage as prompt coverage until a metadata export lands.")
        lines += [f"> {warn}", ""]
        print(f"WARNING: PROMPT CORPUS MISSING ({prompt_detail}) — "
              "report uses title proxy", file=sys.stderr)
    lines.append("Generated by `data/archive_report.py` (nightcafe pipeline). "
                 "The monthly inventory: read once, decide direction.")
    lines.append("")
    lines += ["> **Standing decision:** this archive is a source for "
              "**divination seeds and tapestry tiles**, not for Telos faces. "
              "Portrait candidates are too few and the pool skews dark; "
              "Telos is all-pixel by ruling and any future faces come from a "
              "dedicated generation pass. The archive is a world, not a cast.", ""]

    # --- Diff vs previous snapshot ---
    prev = None if args.no_diff else previous_snapshot(today)
    if prev:
        prev_name, prev_m = prev
        rows = []
        for k, v in metrics.items():
            if k == "date" or not isinstance(v, (int, float)) or isinstance(v, bool):
                continue
            pv = prev_m.get(k)
            if isinstance(pv, (int, float)):
                d = v - pv
                rows.append((k, f"{v} ({'+' if d > 0 else ''}{round(d, 2) if isinstance(d, float) else d} vs {pv})"))
        lines += [f"## Diff vs previous snapshot (`data/reports/{prev_name}`)", "",
                  table(rows, ("Metric", "Now (delta vs previous)")), ""]
    elif not args.no_diff:
        lines += ["## Diff vs previous snapshot", "",
                  "No previous snapshot in `data/reports/` yet — this run "
                  "writes the baseline; next run diffs against it.", ""]

    lines += ["## Counts", "",
              table([("Image deck cards", len(cards))] +
                    [(f"  source: {k}", v) for k, v in
                     deck.get("counts", {}).get("by_source", {}).items()] +
                    [("NightCafe pool (aphrodite/images.json)", len(images)),
                     ("Catalogue batches ingested", len(batches)),
                     ("Semantic anchors in deck", len(deck.get("anchors", {})))],
                    ("What", "Count")), ""]

    lines += ["## Title coverage (prompt proxy — see warning above)", "",
              table([("With title", len(images) - untitled),
                     ("Truncated grid titles (`...`)", truncated),
                     ("Untitled", untitled),
                     ("Prompt corpus present", "yes" if has_prompt else "NO — " + prompt_detail)],
                    ("Coverage", "Images")), ""]

    if pal:
        tile_cell = (f"{len(seams)} kept, seam {min(seams)}–{max(seams)}; "
                     f"⚠️ worst `{worst_tile['file']}` (id {worst_tile['id']}, "
                     f"seam {worst_tile['seam']}) — visible join at 3×3, "
                     "drop or replace" if seams else "none")
        lines += ["## NightCafe pool shape", "",
                  table([("Dimensions (top 5)", ", ".join(f"{d}×{c}" for d, c in dims.most_common(5))),
                         ("Aspect", ", ".join(f"{k} {v}" for k, v in aspect.most_common())),
                         ("Portrait candidates", portrait_c),
                         ("Content-hash duplicates", f"{len(dupes)} hashes, {sum(dupes.values())} images" if dupes else "none"),
                         ("Luminance", f"dark (<0.25) {lum.get('dark',0)}, mid (0.25-0.5) {lum.get('mid',0)}, bright (>0.5) {lum.get('bright',0)}"),
                         ("Color tokens", ", ".join(f"{k} {v}" for k, v in pal["color_token_counts"].items())),
                         ("Tapestry tiles (seam-tested)", tile_cell)],
                        ("Measure", "Value")), ""]

    anchors = Counter(c["semantic_anchor"]["anchor_id"] for c in cards)
    tokens = Counter(t for c in cards for t in c["semantic_anchor"]["tokens"])
    lines += ["## Anchors", "",
              table([("Largest anchors", ", ".join(f"{a}×{c}" for a, c in anchors.most_common(5))),
                     ("Top tokens", ", ".join(f"{t}×{c}" for t, c in tokens.most_common(10)))],
                    ("Measure", "Value")), ""]

    if seeds:
        lines += ["## Divination seeds", "",
                  table([("Celestial seeds", sc["celestial_seeds"]),
                         ("Chthonic seeds", sc["chthonic_seeds"]),
                         ("Excluded as noise (seals/political/broadcast)",
                          f"{sc['excluded_noise']} ({sc['excluded_noise']*100//n}% of pool)"),
                         ("Unscored", sc["unscored"])], ("Register", "Seeds")), ""]
        details = seeds.get("excluded_noise_details") or []
        if details:
            step = max(len(details) // 10, 1)
            sample = details[::step][:10]
            lines += ["### Excluded-seed sample (10, evenly spaced — judge the filter)", "",
                      table([(d["title"][:80], d["reason"]) for d in sample],
                            ("Excluded title", "Reason")), ""]

    # --- Risks: consequence, not just counts ---
    dark_pct = lum.get("dark", 0) * 100 // n
    excl_pct = sc.get("excluded_noise", 0) * 100 // n
    risks = [
        f"**Dark skew:** {lum.get('dark',0)}/{len(images)} images dark "
        f"({dark_pct}%, luminance <0.25), only {lum.get('bright',0)} bright. "
        "Against the reel law (readable at phone brightness, no crushed "
        "blacks): backgrounds drawn from this pool need exposure lift or a "
        "dark-token filter for text legibility, and it is the wrong source "
        "for any face/mask work.",
        f"**Portrait scarcity:** {portrait_c} portrait candidates. Not a "
        "cast; confirms the standing decision above (archive = divination/"
        "tapestry, Telos faces elsewhere). Square pool "
        f"({aspect.get('square',0)}) is unexamined for central-mass faces "
        "if that decision is ever revisited.",
        f"**Exclusion rate:** {sc.get('excluded_noise',0)} excluded "
        f"({excl_pct}% of pool). Either the archive is genuinely "
        "heraldic/political-heavy (batch 001 was) or the noise filter is "
        "too broad — sample above is the evidence; re-judge after batch 002 "
        "changes the mix.",
        f"**Truncated titles:** {truncated}/{len(images)} titles end in "
        "`...` — anchor/seed scoring on those is partial by construction.",
    ]
    if worst_tile:
        over = sum(1 for s in seams if s > 5)
        risks.append(
            f"**Worst tile:** `{worst_tile['file']}` seam {worst_tile['seam']} "
            f"({over} of {len(seams)} tiles seam >5). A seam that high shows "
            "a visible join tiled 3×3; drop/replace the worst before the "
            "tapestry ships, and note seam score alone favors centered "
            "seals over leaf material — filter green/earth tokens for Telos.")
    if not has_prompt:
        risks.append("**No prompt corpus:** see warning at top. Seed/anchor "
                     "quality is capped by title truncation until a "
                     "NightCafe metadata export is ingested.")
    risks.append(
        f"**Size:** {per_image*1000:.0f} KB/image → {per_image*3000:.0f} MB "
        "at full ~3,000. LFS vs thumb-only decision due around batch 5 "
        "(~1,000 images), before the repo gets heavy to clone.")
    lines += ["## Risks (what the numbers mean)", ""] + [f"- {r}" for r in risks] + [""]

    lines += ["## Size & projection", "",
              table([("nightcafe/img", f"{img_mb:.1f} MB"),
                     ("nightcafe/thumb", f"{thumb_mb:.1f} MB"),
                     ("Per image (img+thumb)", f"{per_image * 1000:.0f} KB"),
                     ("Projected at 1,000 images", f"{per_image * 1000:.0f} MB"),
                     ("Projected at ~3,000 (full NightCafe)", f"{per_image * 3000:.0f} MB")],
                    ("Measure", "Value")), "",
              "Decision due around batch 5 (~1,000 images): Git LFS vs "
              "thumb-only + Drive, per HARVEST-PACKET.", ""]

    out = DATA / "archive-report.md"
    out.write_text("\n".join(lines))
    REPORTS.mkdir(exist_ok=True)
    snap = REPORTS / f"archive-metrics-{today}.json"
    snap.write_text(json.dumps(metrics, indent=1) + "\n")
    print(f"archive report -> {out.relative_to(ROOT)} "
          f"({len(cards)} deck cards, {len(images)} NightCafe, "
          f"{img_mb + thumb_mb:.1f} MB on disk); snapshot -> {snap.relative_to(ROOT)}"
          + (f"; diff vs {prev[0]}" if prev else "; baseline snapshot"))

if __name__ == "__main__":
    main()

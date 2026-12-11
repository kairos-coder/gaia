#!/usr/bin/env python3
"""Rank existing Gaia reels and Maine catalog cells against trend signals.

The matcher does not invent a reel for every trend. It scores the reel deck /
experiment ledger and the three seeded Maine cells, returns the best existing
answers, and names a catalog gap when nothing scores.
"""

from __future__ import annotations

import argparse
import json
import re
from datetime import date
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]

# Trend language -> house subject language. This is the bridge: regional search
# terms rarely name a tarot card, a keep, or a sky directly.
EXPANSIONS: dict[str, list[str]] = {
    "bangor": ["maine", "river", "dawn", "sky", "city", "name", "pronounce"],
    "pronounce": ["name", "word", "voice", "sky"],
    "mispronounced": ["name", "word", "voice"],
    "doomscroll": ["dark", "night", "phone", "sky", "lantern", "hermit", "cards"],
    "doomscrolling": ["dark", "night", "phone", "sky", "lantern", "hermit", "cards"],
    "anxiety": ["dark", "lantern", "hermit", "moon", "weather"],
    "news": ["phone", "dark", "sky", "weather"],
    "festive": ["christmas", "advent", "candle", "lantern", "snow", "winter", "light", "feast"],
    "christmas": ["advent", "candle", "lantern", "snow", "winter", "light", "feast", "joy"],
    "holiday": ["advent", "candle", "lantern", "snow", "winter", "feast"],
    "advent": ["candle", "lantern", "door", "light", "joy", "winter"],
    "calendar": ["door", "countdown", "winter", "light"],
    "winter": ["snow", "frozen", "cabin", "forest", "season", "tribes"],
    "snow": ["winter", "cabin", "forest", "frozen", "season"],
    "market": ["village", "feast", "lantern", "door", "banner"],
    "winterization": ["tribes", "season", "cabin", "house", "wood", "winter"],
    "hunting": ["tribes", "herd", "spear", "forest", "season"],
    "maine": ["forest", "river", "bay", "lake", "sky", "winter", "snow"],
}

STOP = {
    "the", "and", "for", "with", "from", "that", "this", "into", "over",
    "maine", "state", "states", "search", "searches", "google", "trends",
}


def tokens(value: Any) -> set[str]:
    if value is None:
        return set()
    if isinstance(value, dict):
        out: set[str] = set()
        for item in value.values():
            out |= tokens(item)
        return out
    if isinstance(value, (list, tuple, set)):
        out = set()
        for item in value:
            out |= tokens(item)
        return out
    words = re.findall(r"[a-z0-9]+", str(value).lower().replace("-", " "))
    return {w for w in words if len(w) > 2 and w not in STOP}


def expanded(term: str, extra: list[str] | None = None) -> set[str]:
    base = tokens(term)
    out = set(base)
    for token in list(base):
        out.update(EXPANSIONS.get(token, []))
    if extra:
        out |= tokens(extra)
        for token in list(tokens(extra)):
            out.update(EXPANSIONS.get(token, []))
    return out


def load_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def reel_candidates(deck_path: Path, ledger_path: Path) -> list[dict[str, Any]]:
    deck = load_json(deck_path)
    ledger = load_json(ledger_path)
    hooks = {
        reel.get("video_id"): reel
        for reel in ledger.get("reels", [])
        if isinstance(reel, dict)
    }
    candidates: list[dict[str, Any]] = []
    for card in deck.get("cards", []):
        reel = hooks.get(card.get("id"), {})
        anchor = card.get("semantic_anchor") or {}
        text = {
            "title": card.get("title"),
            "slug": card.get("slug"),
            "family": card.get("family"),
            "hook": reel.get("hook_text"),
            "subject": reel.get("subject"),
            "anchor": anchor,
        }
        candidates.append(
            {
                "kind": "existing_reel",
                "id": card.get("id"),
                "title": card.get("title"),
                "family": card.get("family"),
                "hook": reel.get("hook_text", ""),
                "door_url": next((u for u in [card.get("door_url"), reel.get("door_url", "")] if isinstance(u, str) and u.startswith(("https://", "http://"))), ""),
                "links": card.get("links", {}),
                "thumb": card.get("thumb", ""),
                "status": card.get("status", ""),
                "views_current": card.get("views_current"),
                "_tokens": tokens(text),
            }
        )
    return candidates


def cell_candidates(cells_path: Path) -> list[dict[str, Any]]:
    data = load_json(cells_path)
    candidates: list[dict[str, Any]] = []
    for cell in data.get("cells", []):
        candidates.append(
            {
                "kind": "maine_catalog_cell",
                "id": cell.get("id"),
                "title": cell.get("title"),
                "family": cell.get("family"),
                "hook": cell.get("hook_caption", ""),
                "prompt": cell.get("prompt", ""),
                "door_url": cell.get("door_url", ""),
                "links": {},
                "thumb": "",
                "status": cell.get("status", "catalog_cell_not_generated"),
                "_tokens": tokens(cell),
            }
        )
    return candidates


def signal_terms(payload: dict[str, Any]) -> list[dict[str, Any]]:
    signals: list[dict[str, Any]] = []
    for signal in payload.get("signals", []):
        if isinstance(signal, dict):
            signals.append(signal)
    trending = payload.get("trending", [])
    if isinstance(trending, list):
        for item in trending:
            if isinstance(item, str):
                signals.append({"term": item, "source_kind": "live_trending"})
            elif isinstance(item, dict):
                term = item.get("term") or item.get("keyword") or item.get("title")
                if term:
                    signals.append({**item, "term": term, "source_kind": "live_trending"})
    regional = payload.get("regional", {})
    if isinstance(regional, dict):
        for keyword in regional:
            signals.append({"term": keyword, "source_kind": "regional_keyword"})
    # Preserve order, remove exact duplicate terms.
    seen: set[str] = set()
    unique: list[dict[str, Any]] = []
    for signal in signals:
        term = str(signal.get("term", "")).strip()
        if term and term.lower() not in seen:
            seen.add(term.lower())
            unique.append(signal)
    return unique


def rank(signal: dict[str, Any], candidates: list[dict[str, Any]], limit: int) -> dict[str, Any]:
    wanted = expanded(str(signal.get("term", "")), signal.get("match_terms"))
    scored: list[dict[str, Any]] = []
    for candidate in candidates:
        hits = sorted(wanted & candidate["_tokens"])
        if not hits:
            continue
        # Maine cells are exact regional answers; existing reels win ties when
        # they already have a publication and a door.
        score = len(hits) * 10
        if candidate["kind"] == "maine_catalog_cell":
            score += 3
        if candidate.get("links"):
            score += 2
        if candidate.get("status") == "published":
            score += 1
        scored.append(
            {
                **{k: v for k, v in candidate.items() if not k.startswith("_")},
                "score": score,
                "matched_terms": hits,
            }
        )
    scored.sort(key=lambda item: (-item["score"], item.get("title") or ""))
    return {
        "term": signal.get("term"),
        "signal": signal,
        "match_terms": sorted(wanted),
        "candidates": scored[:limit],
        "catalog_gap": not scored,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--trends", type=Path, default=ROOT / "trends/latest.json")
    parser.add_argument("--deck", type=Path, default=ROOT / "data/reel-deck.json")
    parser.add_argument(
        "--ledger",
        type=Path,
        default=ROOT / "data/reel-experiment-engine/reels-index.json",
    )
    parser.add_argument("--cells", type=Path, default=ROOT / "trends/maine-cells.json")
    parser.add_argument("--out", type=Path)
    parser.add_argument("--limit", type=int, default=3)
    args = parser.parse_args()

    payload = load_json(args.trends)
    candidates = reel_candidates(args.deck, args.ledger) + cell_candidates(args.cells)
    matches = [rank(signal, candidates, args.limit) for signal in signal_terms(payload)]
    result = {
        "schema": "gaia-trends-reel-candidates/1",
        "generated": date.today().isoformat(),
        "cadence": "weekly",
        "trends_source": str(args.trends),
        "candidate_pool": {
            "existing_reels": sum(c["kind"] == "existing_reel" for c in candidates),
            "maine_catalog_cells": sum(
                c["kind"] == "maine_catalog_cell" for c in candidates
            ),
        },
        "matches": matches,
        "catalog_gaps": [m["term"] for m in matches if m["catalog_gap"]],
    }
    text = json.dumps(result, indent=2, ensure_ascii=False) + "\n"
    if args.out:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(text, encoding="utf-8")
        print(f"wrote {args.out}: {len(matches)} signals, {len(result['catalog_gaps'])} gaps")
    else:
        print(text, end="")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

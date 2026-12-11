#!/usr/bin/env python3
"""Fetch regional trend signals for Gaia's trends-to-reel bridge.

Safety contract:
- Dry-run is the default and performs no network access.
- Live mode requires BOTH --live and TRENDSMCP_API_KEY in the environment.
- This script never signs up for an account, stores a key, or scrapes Google.
- The optional third-party ``trendsmcp`` package is imported only in live mode.

Examples:
  python3 trends/trends_fetch.py
  python3 trends/trends_fetch.py --out trends/dry-run.json
  TRENDSMCP_API_KEY=... python3 trends/trends_fetch.py --live \
      --out trends/2026-12-18.json
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from datetime import date
from pathlib import Path
from typing import Any

DEFAULT_KEYWORDS = [
    "Maine winter",
    "Bangor Maine",
    "doomscrolling",
    "Christmas market Maine",
    "snow Maine",
    "Advent calendar",
]


def planned_calls(keywords: list[str], limit: int) -> list[dict[str, Any]]:
    calls: list[dict[str, Any]] = [
        {"method": "get_top_trends", "type": "Google Trends", "limit": limit}
    ]
    calls.extend(
        {"method": "get_trends", "source": "google search", "keyword": keyword}
        for keyword in keywords
    )
    return calls


def dry_run_payload(keywords: list[str], limit: int, reason: str) -> dict[str, Any]:
    return {
        "schema": "gaia-trends/1",
        "status": "dry_run",
        "live": False,
        "generated": date.today().isoformat(),
        "cadence": "weekly",
        "region": "Maine / New England",
        "provider": "trendsmcp",
        "reason": reason,
        "planned_calls": planned_calls(keywords, limit),
        "signals": [],
        "trending": [],
        "regional": {},
        "note": (
            "No network call was made. Seeded published analyses live in "
            "trends/2026-12-11.json and trends/latest.json until a live weekly "
            "fetch replaces them."
        ),
    }


def jsonable(value: Any) -> Any:
    """Convert SDK objects into JSON-safe data without assuming one shape."""
    if value is None or isinstance(value, (str, int, float, bool)):
        return value
    if isinstance(value, dict):
        return {str(k): jsonable(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [jsonable(v) for v in value]
    if hasattr(value, "model_dump"):
        return jsonable(value.model_dump())
    if hasattr(value, "dict"):
        return jsonable(value.dict())
    if hasattr(value, "__dict__"):
        return jsonable(vars(value))
    return str(value)


def live_payload(keywords: list[str], limit: int, api_key: str) -> dict[str, Any]:
    try:
        from trendsmcp import TrendsMcpClient  # type: ignore
    except ImportError as exc:
        raise RuntimeError(
            "Live mode needs the optional trendsmcp package. Install it in the "
            "station environment, or keep using dry-run/seeded analyses."
        ) from exc

    client = TrendsMcpClient(api_key=api_key)
    trending = client.get_top_trends(type="Google Trends", limit=limit)
    regional: dict[str, Any] = {}
    for keyword in keywords:
        regional[keyword] = jsonable(
            client.get_trends(source="google search", keyword=keyword)
        )

    return {
        "schema": "gaia-trends/1",
        "status": "live",
        "live": True,
        "generated": date.today().isoformat(),
        "cadence": "weekly",
        "region": "Maine / New England",
        "provider": "trendsmcp",
        "planned_calls": planned_calls(keywords, limit),
        "signals": [],
        "trending": jsonable(trending),
        "regional": regional,
        "note": (
            "Provider response preserved in trending/regional. Normalize or "
            "annotate signals before publishing if the provider shape changes."
        ),
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--live", action="store_true", help="make provider calls")
    parser.add_argument("--out", type=Path, help="write JSON to this path")
    parser.add_argument("--limit", type=int, default=50)
    parser.add_argument(
        "--keyword",
        action="append",
        dest="keywords",
        help="regional keyword; repeatable (replaces defaults)",
    )
    args = parser.parse_args()

    keywords = args.keywords or DEFAULT_KEYWORDS
    api_key = os.environ.get("TRENDSMCP_API_KEY", "").strip()

    if not args.live:
        payload = dry_run_payload(keywords, args.limit, "--live was not supplied")
    elif not api_key:
        payload = dry_run_payload(
            keywords, args.limit, "TRENDSMCP_API_KEY is not set"
        )
    else:
        try:
            payload = live_payload(keywords, args.limit, api_key)
        except Exception as exc:  # keep the weekly job honest and non-destructive
            print(f"trends_fetch: live fetch failed: {exc}", file=sys.stderr)
            return 1

    text = json.dumps(payload, indent=2, ensure_ascii=False) + "\n"
    if args.out:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(text, encoding="utf-8")
        print(f"wrote {args.out} ({payload['status']})")
    else:
        print(text, end="")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

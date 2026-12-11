# Trends → Reel Bridge

Weekly Gaia scaffold that turns regional search signals into ranked reel
candidates and a public door page.

## Seed week

`2026-12-11.json` and `latest.json` contain **published analyses of search
data, not live Google Trends**:

- Maine #2 for doomscrolling-related search interest — EarthLink analysis,
  reported 2026-12-03.
- Bangor as Maine's most-searched mispronounced word — Unscramblerer Google
  Trends pronunciation-query analysis, Jan–Oct 2026.
- Maine #6 most festive state, with Advent calendars its leading holiday
  search — Innerbody Research Google search-trends analysis, 2026.

No provider account was created and no API key exists in this repo.

## Commands

Dry-run fetch plan (no network, no key):

```sh
python3 trends/trends_fetch.py --out trends/dry-run.json
```

Rank the seed signals against the reel deck, experiment ledger, and Maine
catalog cells:

```sh
python3 trends/trends_to_reels.py \
  --trends trends/latest.json \
  --out trends/reel-candidates-latest.json
```

Live fetch is intentionally gated. It requires both `--live` and
`TRENDSMCP_API_KEY` in the environment, plus the optional `trendsmcp`
package. Signup/key creation is Matthew's decision, not an automated step.

## Files

- `trends_fetch.py` — provider fetch scaffold; dry-run by default.
- `trends_to_reels.py` — keyword expansion and catalog ranking.
- `maine-cells.json` — Bangor, doomscroll, and festive catalog cells.
- `latest.json` — current weekly signal file read by `../trending.html`.
- `reel-candidates-latest.json` — matcher output read by the page.
- `../trending.html` — static weekly page; no backend.

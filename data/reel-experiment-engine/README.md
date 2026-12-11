# Ealdforn Reel Experiment Engine

**Closed-loop creative laboratory.** Every reel is an experiment with a traceable origin:
prompt → generated video → publication → same-age performance → prompt intelligence → next generation of prompts.

YouTube (`@Digital_Divination`) is the test bench: prompt → publish → numbers.
Winners get reposted to Facebook / Instagram / Threads / TikTok. Losers get killed, not re-argued.

## Files

| File | What it is |
|---|---|
| `videos.csv` | One row per reel. Permanent `video_id` (`EAL-####`), `prompt_id`, creative family, hook, subject, visual style, door, QC flags, cohort/experiment, status. |
| `ledger.csv` | One row per **publication** (reel × platform). URL, account, publish date, and blank 24h / 72h metric columns. This is the sheet you fill. |
| `ledger.json` | Same data nested, for scripts/agents. |
| `experiments.csv` | Retrospective cohorts from 2026-12-11 + the next planned 2×2 experiment. |
| `generate_ledger.py` | Regenerates the 2026-12-11 backfill. **Warning:** re-running overwrites filled metrics — after first metric entry, edit CSVs directly or extend the script to merge. |

Backfill 2026-12-11: **43 videos, 46 publications (36 YouTube, 3 Facebook, 3 TikTok, 2 Instagram, 2 Threads).**
Includes 6 Telos faces queued-not-posted and 1 procedural sky-chart on HOLD (Matthew: wrong, do not post).
Exact generation prompts were not preserved in the queue manifest, so `prompt_text` is honestly blank —
backfill from the 2026-12-11 prompt catalogs before drawing prompt-level conclusions. Do not invent prompt text.

## The record

INPUT (prompt: concept, wording, visual style, subject, hook) → PRODUCTION (10s reel, caption, door, date)
→ OBSERVATION (views, reach, retention, shares, comments, follows) → LEARNING (which creative
characteristics correlate with success) → next prompts.

Roles: Muse collects the training evidence. Mnemosyne preserves the lessons. Calliope develops new
creative directions. Matthew judges; the numbers argue.

## Metrics — three different things, never conflated

1. **Reach** — `views`, `reach`. Did the algorithm show it? Cheap, noisy.
2. **Engagement** — `retention_pct` / `avg_view_duration_s`, `shares`, `comments`, `saves`, `likes`.
   Did humans care? Shares + retention are the strongest creative signal.
3. **Conversion** — `follows_gained`, `profile_visits`, `door_clicks`, `charon_conversions`, `revenue_usd`.
   Did attention become audience, and audience find Charon's door? The ultimate objective.

Derived (compute, don't store): engagement rate = (likes+comments+shares+saves)/views;
share rate = shares/views; follow rate = follows_gained/views; door rate = door_clicks/views.

## Same-age rule

Compare videos only at the same age after publication. Fill `*_24h` on day+1 and `*_72h` on day+3
(for the 2026-12-11 backfill: 2026-12-12 and 2026-12-14). A 3-day-old reel beating a 3-hour-old reel
proves nothing. 24h = screen, 72h = confirm. Note exact publish time in `published_at_est` going forward.

## Four-video experiments

Test four related prompts changing one creative variable (or a 2×2 pair):

| | Curiosity hook | Dramatic hook |
|---|---|---|
| **Mythological imagery** | A | B |
| **Historical imagery** | C | D |

Hold constant: duration (10s), caption structure, door, posting window, platform (YouTube first).
Write the hypothesis in `experiments.csv` **before** generating. One variable at a time, or you learn nothing.

Retrospective cohorts already in the ledger (uncontrolled, still useful):
- `EXP-RETRO-SKY` — galactic-sunrise settings (boom constellations vs bay/lake vs pink vs forest vs glyph)
- `EXP-RETRO-BANNER` — hare-crest banner vs blank banner (near-duplicate pair)
- `EXP-RETRO-PETITIONER` — clean Keep petitioner vs grim kneeling petitioner
- `EXP-RETRO-TELOS-FACES` — face material: mask / porcelain / marble / hare

## Decision rules

- **Scale:** top-quartile 72h share rate + retention in its cohort → clone into variants, repost FB/IG/Threads/TikTok, record `repost_decision`.
- **Kill:** bottom-quartile on both reach and engagement at 72h → no variants, no repost. Max 3 prompt attempts per concept (existing prompt law).
- **Watch:** high reach / low engagement = hook works, payoff doesn't. Low reach / high engagement = good reel, weak opening frame — retest with new first frame before killing.
- Views alone never decide. A reel that converts one Charon beats a reel with 10× views and no door clicks.

## Weekly prompt-intelligence review

Aggregate by `creative_family`, `hook_type`, `subject`, `visual_style`, `opening_frame`, `caption_structure`:
highest-performing hooks, compositions, subjects, opening frames, caption structures, and combinations
that consistently outperform baseline. Write lessons to Mnemosyne's record; Calliope turns them into the
next chunk of prompts. Small samples lie — require repeat wins across cohorts before calling a law.

## Adding new reels

1. Next `EAL-####` + `PROMPT-####` in `videos.csv` **before** generation; paste exact `prompt_text`.
2. Tag `experiment_id` / `variant` / `variable_changed` if part of a 4-video test.
3. On publish, add a `ledger.csv` row per platform with URL + exact time.
4. Fill 24h, then 72h. Set `verdict` + `repost_decision`.

## Semantic anchors + big JSON index (2026-12-11 extension)

`reels-index.json` is the big linked index: `anchors` (20) → reel_ids, `families` (14) → reel_ids,
`reels` (43) each with local video file (all 43 verified on disk), publications + per-platform
`links`, `semantic_anchor`, and `prompt_variations`. `ledger.json` videos carry the same
`semantic_anchor` + `prompt_variations` fields; `videos.csv` gained anchor columns.

**Semantic anchor (Aphrodite):** `anchor_id` (e.g. `anchor:galactic-sunrise`, 11 reels;
`anchor:telos-face`, 12), label, family, shelf/door, entities, setting, action, mood,
palette_material, celestial, flat `tokens`, and `match_weights`. Aphrodite matching =
intersect a Gaia page's anchor tokens with reel tokens, score by match_weights
(anchor 5, entities/celestial 3, setting/family 2, action/mood/palette 1), draw from the
high-compatibility pool — same law as page↔image matching, now page↔reel.

**Prompt variations:** each reel has 1 realized variation (its distinguishing axis/value vs
its anchor, with sibling reel IDs + their axis=value) and 3 planned one-axis slots
(hook_type / setting / opening_frame) with blank prompt_text to fill before generation.
Exact prompt text is never invented. Re-run `extend_index.py` to regenerate (idempotent;
preserves publications/metrics). Note `generate_ledger.py` would overwrite this extension —
use `extend_index.py` after any regeneration.

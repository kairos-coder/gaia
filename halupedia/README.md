# The Ealdforn Halupedia — a self-growing invented archive

Live: https://kairos-coder.github.io/gaia/halupedia/

Forked in spirit from [BaderBC/halupedia](https://github.com/BaderBC/halupedia)
(GPL-3; Matthew's fork: kairos-coder/halupedia). Theirs hallucinates with an
LLM on Cloudflare; ours asks **Pollinations' free model**
(`text.pollinations.ai`, no key) to write each searched entry in the
reader's browser, and falls back to deterministic invention — same entry
every visit, no tokens burned — when the free tier is spent. Every entry is
labeled **INVENTION, never record**, and records its writer
(`pollinations`, `pollinations-browser`, `deterministic`, or
`deterministic-v2`). Where a real
record exists, the entry points at it and steps aside.

## The Petty Offices — whimsical entry mechanism

The deterministic press is no longer four fixed paragraphs. Every
hardcoded entry is filed by an invented petty office (Office of Tidal
Corrections, Bureau of Doors Left Ajar…), sponsored, curated, or
entered under protest by an invented guild, given a reliability rating
("Sound, except on Tuesdays"), charged an absurd filing fee, cast in
one of six forms — Guild Charter, Traveller's Advisory, Municipal
Ordinance, Natural History, Scholarly Dispute, Lost Property Notice —
bound by one petty bylaw, and closed with deadpan advice *For the
traveller* and a petty footnote. Original house mechanism in the
spirit of guilds, footnotes, petty bureaucracy, and traveller's-guide
deadpan; no borrowed names, phrases, characters, or text. The
Pollinations prompt and the Gateway packet ask model-written entries
for the same apparatus.

**Deterministic v2 (2026-12-24)** replaces the one-template-per-paragraph
press with a weighted frame grammar: 140 sentence-type frames
(attestation, dispute, practice, bylaw, link, decline, return, aside,
contradiction) recombine across the eight forms, selection is
integer-weighted by era band, region, office, certainty, and economy
column, and the text is written *from* the Halluciforn filing
(`world_of`) — era, attested year, certainty, site, toll, calendar —
instead of beside it. Contradictions are generated, attributed, and
never resolved; linked-term glosses are composed from the term itself
and its own filing. Pools grew (48 bylaws, 60 advice, 36 footnotes,
24 figures). Tables have one canonical source, `build_tables.py`,
which writes `tables.json` and injects the identical blob into
`crawler.py` and `index.html`; `generate_v2`/`generateV2` are mirrored
draw for draw (golden-vector parity, 50 slugs × 3 salts). New
deterministic entries record `writer: deterministic-v2`, `gen: 2`.
Pressed entries are never re-rolled, `invent_terms` is frozen, and
`HALUPEDIA_GEN=1` / `?gen=1` rolls unpressed slugs back to v1.

## Three linked terms

Every entry invents **exactly three linked terms** — new subjects woven
into its text, each worth an entry of its own. Consulting a term
generates a subsequent entry, which invents three terms more; the
index's frontier is the sum of every term awaiting its press. The
deterministic press derives its three terms from the entry's own name
(`invent_terms` in `crawler.py`, mirrored in `index.html`); Pollinations
and Gateway entries invent theirs in the writing, topped up to three
from the deterministic invention if a model gives fewer. Pressed
entries from before this law were retrofitted
(`crawler.py --retrofit-terms`): their links are now their three
invented terms, named in a *Doors left ajar* paragraph.

## How the archive grows

Three doors feed the crawler (`.github/workflows/halupedia-crawl.yml`):

1. **Search.** Seek an unpressed subject on the page: Pollinations writes
   a draft entry from your search, in your browser (deterministic entry
   stands in if the free tier — about one reply per 45s per network,
   100/day — is spent; drafts are cached locally). Tap *press it into the
   archive* and a GitHub issue titled `halupedia: <term>` opens carrying
   that exact draft as a `HALUPEDIA-POLLINATIONS-1` packet, for you to
   submit with your own account — **no token ever touches the browser**.
   The Action validates the packet (slug match, plain text, no URLs/HTML,
   length caps), commits the draft verbatim to Git, follows its
   three linked terms, and closes the issue with a link. An issue without a
   valid draft still presses: the crawler asks Pollinations server-side,
   then falls back to the deterministic press.
2. **Seed queue.** Add a term to `seeds.txt` and push. The Action presses
   everything queued.
3. **Daily crawl — slow law.** Every day at 09:17 UTC the crawler presses
   **one** entry from the seed/link frontier. No compound term-mining in
   silence (opt-in `--mine` only): the original grew too fast to maintain,
   so this press grows slow and sustainable, or not at all that day.

Per-run budget: 1/day scheduled, 3 per search (the term + up to two of
its three linked terms; the third waits on the frontier).

## Pollinations fallback ladder

Evaluated 2026-12-24: `gen.pollinations.ai` requires a key (401
anonymous); classic `text.pollinations.ai` is the only no-key route,
and its `/models` list names one anonymous model (`openai-fast`). The
browser caches that model list for a day and draft entries (cap 40);
failures join a persisted retry queue (backoff, GET/POST routes
alternating, max 6 attempts, processed on load/online/visible), and a
402 day-limit trips a circuit breaker until midnight UTC instead of
hammering a spent quota. Partial replies are salvaged — model
paragraphs stand, the Petty Offices supply any missing filing line or
traveller close, supplied by the v2 press — before the
deterministic v2 frame grammar takes over. The
crawler mirrors the ladder, opens its own circuit breaker on a
day-limit, and the daily run also upgrades the oldest deterministic
entry to a Pollinations rewrite when quota allows, keeping the old
text as an edition.

## Files

- `index.html` — the press. Serves pressed entries from `entries/` when
  they exist; otherwise Pollinations writes a browser draft from the
  search (toggle in the nav), the deterministic generator stands in on
  any failure, and the press door carries the draft into a GitHub issue.
- `crawler.py` — stdlib-only. Validates/commits browser drafts from the
  issue body, writes new entries with Pollinations server-side
  (`--no-pollinations` / `HALUPEDIA_NO_POLLINATIONS=1` to disable,
  `--pollinations-delay` between free-tier calls), and mirrors the
  browser deterministic generator exactly (FNV-1a + mulberry32 + same
  word pools) as the fallback that never stops.
  `python3 crawler.py --add "some term" --budget 3`
- `seeds.txt` — the queue, one term per line.
- `entries/<slug>.json` + `entries/<slug>.html` — pressed entries as JSON
  and as auto-generated static HTML reader pages (illustration plate,
  JSON-LD embedded, JSON twin linked), regenerated by GitHub Actions on
  every press so each entry stands alone without the SPA.
- `archive.json` — the register the page reads.
- `index.json` + `INDEX.md` — the Index of All Entries, regenerated by
  `crawler.py` on every run (`--index-only` to rebuild alone): every pressed
  entry with origin, date, its three linked terms and citation count, plus the frontier
  of linked-but-unpressed subjects. The live page's `#/index` register reads
  `index.json` and adds subjects searched/invented in the reader's browser,
  so the index grows with every search as well as every press.

## Station press — Ollama on the OptiPlex

The house model hallucinates entries too. `crawler.py --ollama` puts a
local Ollama server (default `http://127.0.0.1:11434`, model
`llama3.2:3b`; `HALUPEDIA_OLLAMA_URL` / `HALUPEDIA_OLLAMA_MODEL`
override) first in the writer ladder, under the identical prompt
contract and parser as Pollinations: Ollama -> Pollinations ->
deterministic. Writer is recorded as `ollama` with its model.

Ollama is tailnet/LAN only and never exposed publicly, so GitHub
Actions cannot reach it. Instead the OptiPlex runs
`~/devstation/halupedia-press/press.sh` on a systemd user timer
(`halupedia-press.timer`, every 6 hours): pull, press 1 new
seed/frontier entry + upgrade 1 deterministic entry with the house
model, commit, push. Slow law holds: ~4 new + 4 upgraded a day.

## The Halluciforn

The world the Halupedia files has a name: **The Halluciforn**, the Hall
of Invention. Swarm-built 2026-12-24 (historians, geography, economy,
factions, calendar, hall/atlas/museum seats; specs in
`workspace/proactivity/haluworld-2026-12-24/`).

Every entry carries a derived Halluciforn filing — era and attested
year against real anchors (1200 BC, 117 AD, 750, 874, 1852, 1917;
anchors RECORD, subjects INVENTION), region and site, Petty Office and
guild stance, currency and toll (grain and gold in separate columns,
never converted), Salt Ledger Calendar filing day. Each layer runs on
its own deterministic rng stream mirrored JS/Python, so no pressed
entry ever re-rolls. Contradictions are preserved, never merged:
retroactive filing is the normal case, and the register says so.

Doors: `#/halluciforn` (the Hall), `#/chronology`, `#/atlas`,
`#/offices`, `#/calendar`, plus static twins `halluciforn.html` and
`chronology.json` regenerated on every press. Backfill:
`crawler.py --retrofit-world`.

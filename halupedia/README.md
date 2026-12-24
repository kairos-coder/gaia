# The Ealdforn Halupedia — a self-growing invented archive

Live: https://kairos-coder.github.io/gaia/halupedia/

Forked in spirit from [BaderBC/halupedia](https://github.com/BaderBC/halupedia)
(GPL-3; Matthew's fork: kairos-coder/halupedia). Theirs hallucinates with an
LLM on Cloudflare; ours invents deterministically — same entry every visit,
no tokens burned — and labels every entry **INVENTION, never record**. Where
a real record exists, the entry points at it and steps aside.

## How the archive grows

Three doors feed the crawler (`.github/workflows/halupedia-crawl.yml`):

1. **Search.** Seek an unpressed subject on the page and tap *press it into
   the archive* — that opens a GitHub issue titled `halupedia: <term>`. The
   Action seeds the term, presses the entry, follows its invented
   cross-links, commits, and closes the issue with a link.
2. **Seed queue.** Add a term to `seeds.txt` and push. The Action presses
   everything queued.
3. **Daily crawl.** Every day at 09:17 UTC the crawler follows the link
   frontier further; when seeds and links are drained it mines compound
   terms from the link vocabulary, so the archive grows even in silence.

Per-run budget keeps growth gradual (12/day scheduled, 25 per search).

## Files

- `index.html` — the press. Serves pressed entries from `entries/` when
  they exist; otherwise invents in-browser (identical text) and offers the
  press door.
- `crawler.py` — stdlib-only. Mirrors the browser generator exactly
  (FNV-1a + mulberry32 + same word pools), so pressed == in-browser.
  `python3 crawler.py --add "some term" --budget 25`
- `seeds.txt` — the queue, one term per line.
- `entries/<slug>.json` — pressed entries: title, body, links, hints,
  origin (seed / crawl), date. All labeled INVENTION.
- `archive.json` — the register the page reads.

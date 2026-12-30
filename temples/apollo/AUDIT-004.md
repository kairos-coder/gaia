# Build Order 004 — Full Sanctuary Upgrade: Audit & Phases

Commissioning authority: Matthew Hogan. Temple: `temples/apollo/` in kairos-coder/gaia.
Prior state preserved: Build Order 001 temple, Commission 002 corpus/daemon,
Commission 003 mind archaeology (inspection only, `MIND-ARCHAEOLOGY.md`).
The older `apollo/` game sanctuary is untouched, as in every prior phase.

## Phase 0 — Audit of what stood before 004

- Five chambers live (Pronaos / Library / Adyton / Stoa / Sacred Grove),
  bottom nav, phone-first, static GitHub Pages, vanilla HTML/CSS/JS.
- Corpus: 13 sources in `corpus/index.json`, six core works with passage
  indexes, classified primary / later-tradition / scholarship, paraphrase only.
- Retrieval was source-level keyword matching; the daemon saw summaries, not
  passages, and the visitor could not inspect evidence before the answer.
- Adapters: Ollama (station/tailnet) + Kilo → Horde → Pollinations, first
  answer wins, credited; silence over stand-ins. Lanes were inline arrays.
- Archive: localStorage records with annotate/remove/export/import; no search,
  no count, passage provenance not recorded.
- Visuals (first half of 004): plain slabs and emoji nav replaced with a
  Delphi sanctuary scene — pediment with lyre tympanum, meander frieze, six
  fluted columns, Apollo with lyre in a dark cella, netted Omphalos on the
  steps, laurel and cypress beneath Parnassus — marble/gold system, Cinzel +
  Cormorant Garamond, dark Adyton inner room, SVG chamber icons, Greek-key
  dividers. Imagery was unattributed; that is fixed below.

## Phase 1 — Visual reconstruction & imagery attribution

- Sanctuary scene is an original house illustration (inline SVG), drawn for
  this temple. No photograph, museum image, or public-domain plate is
  reproduced, so no third-party image credit is owed. Stated in the scene
  figcaption and in an "Imagery & attribution" card in the Pronaos, with the
  architectural basis named (Pausanias 10.5–10.32, later tradition) and the
  arrangement labelled interpretation, not reconstruction of record.
- Fonts credited: Cinzel, Cormorant Garamond (Google Fonts, SIL OFL).
- Restrained motion only (slow sun rays, chamber fade), disabled under
  `prefers-reduced-motion`. No fantasy-RPG clutter, no nested grids.

## Phase 2 — Passage corpus

- `corpus/passages.json`: 18 passage-level entries across all 13 sources.
  Fields: id, source_id, locator, classification, themes, paraphrase.
- Paraphrase only — no ancient wording reproduced anywhere, same law as 002.
- Locators use standard numbering of the linked public-domain translations;
  where a precise sub-locator was not verified, the locator stays at
  book/section level. No invented precision.
- Library cards now expose their indexed passages in an inspectable
  disclosure; core-six cards carry the gold core treatment in render (the
  `core` class is now actually applied — it was defined but unused before).

## Phase 3 — Retrieval

- `retrievePassages()` scores passages by keyword + theme hits with a small
  core-six prior; top 4 go to the daemon with locator, classification and
  paraphrase, ahead of the source entries. Source-level `retrieve()` remains
  as the consulted-sources list and fallback.
- The Adyton shows the retrieved evidence in an open, inspectable panel
  before/with the answer — including when the oracle is silent, so a silent
  lane still leaves the visitor with the evidence.
- Boot prompt now instructs grounding in retrieved passages by author, work
  and locator, with class tags, and forbids quoting ancient wording.

## Phase 4 — Adapters

- Lanes refactored into an `ADAPTERS` registry (`ollama` / `cloud`) behind
  the same contract: OpenAI-shaped chat completions, first answer wins,
  credited by lane and model, no hardcoded key, Ollama local/tailnet only.
- Behaviour preserved exactly: Auto = Ollama then cloud; Ollama only;
  Cloud only. Model selection unchanged.

## Phase 5 — Consultation archive

- Stoa gains search (question, response, annotations, passage ids) and a
  showing/total count. Records now store `passages_consulted` alongside
  `sources_consulted`; pre-004 records render unchanged.
- Annotate / remove / export / import preserved. Search filtering keeps
  original record indexes, so annotate/remove act on the right record.

## Phase 6 — Testing

- `tests/validate.py`: schema and integrity checks — corpus/passage/boot
  JSON valid, every passage's source exists and classification matches its
  parent, ids unique, required DOM ids and chamber wiring present in
  `index.html`, no ancient-quotation markers, JS syntax via node when present.
- Headless Chrome screenshots at phone 390×844 and desktop 1280×900
  (Pronaos, Library, Adyton) checked visually before commit.
- `window.TempleApollo` exposes pure retrieval/state for inspection/testing
  with no side effects.

## Preservation

- No chamber, function, record format, lane, or boot rule removed.
  `apollo.boot.json`, `corpus/index.json`, records key
  (`temple-apollo-records-v1`) unchanged. Older `apollo/` untouched.
- Remaining, on Matthew's order only: doorway links temple ↔ old sanctuary,
  records bridge into `apollo_note_*`, ruling on unlinked flare/organism
  doors. No other temple begun.

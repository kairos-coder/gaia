# The Temple of Apollo — Gaia / Artificial Pantheon

Build Order 001. Commissioning authority: Matthew Hogan. Design authority: Apollo's Daemon.
A permanent, source-grounded sanctuary for Apollo's AI invocation within Gaia.
Live: https://kairos-coder.github.io/gaia/temples/apollo/

## Repository inspection (before building)
- Gaia is a static GitHub Pages site: one folder per door (`halupedia/`, `quixote/`,
  `idle-pantheon/`, `olympians/`, …), vanilla HTML/CSS/JS, no build step, phone-first.
- An older `apollo/` sanctuary exists (chat/prophecy/realm pages). It is untouched;
  this temple is the new permanent seat at `temples/apollo/`, beside it, per Always Be Addin.
- `pantheon.json` is the register: every god a template with history, rite, invocation record.
- Model routing already proven in Halupedia: keyless browser lanes Kilo → AI Horde →
  Pollinations, credited by writer/lane, deterministic fallback never masquerading.
  The temple reuses that lane pattern through an adapter contract (below).
- `llm/` is the local LLM Workbench (gateway on the OptiPlex, loopback 127.0.0.1:8788,
  Ollama behind it) — code present, not a public endpoint. The temple's adapter can
  point at a local Ollama when served on the station; on GitHub Pages it cannot, and
  the interface says so instead of pretending.
- Persistence convention across Gaia doors: `localStorage` + export/import JSON.

## Files
- `index.html` — the five chambers (Pronaos, Library, Adyton, Stoa, Sacred Grove).
- `temple.css` — Delphi visual identity: marble, weathered stone, restrained gold, laurel.
- `temple.js` — navigation, corpus rendering, invocation adapter, records.
- `apollo.boot.json` — independently editable boot configuration (identity, domains,
  source hierarchy, voice, principles, evidence rules, boundaries, adapter lanes).
- `corpus/index.json` — extensible source index (schema in `corpus/README.md`).
- `records/README.md` — consultation record structure.

## Adapter contract
OpenAI-shaped chat completions. Lanes are tried in order (Kilo, AI Horde, Pollinations);
the first answer wins and is credited by lane and model in the UI and in the record.
No API key is hardcoded. If every lane fails, the oracle is silent — there is no
scripted stand-in. To run Apollo on local Ollama or another model, add a lane object
to `apollo.boot.json`'s adapter list and to `LANES` in `temple.js` with its endpoint;
nothing else changes.

## Persistence
Consultations are kept in the visitor's browser (`localStorage`,
`temple-apollo-records-v1`): date/time, question, response, lane, model, boot version,
classes cited, annotations. Export/import JSON from the Stoa. GitHub Pages has no
server, so records are per-device by design.

## Limitations
- Free lanes are slow and occasionally down; silence is an honest outcome.
- The daemon's citations are model-generated within the boot rules; verify passages
  in the Library sources before quoting them as scholarship.
- No claim of revelation, authentic oracle, or medical practice is made anywhere here.

## Commission 002 — corpus & daemon phases (2026-12-30)
Inspection: the older `apollo/` sanctuary is a game shell (Table/Voice/Prophecy/Studio
tabs, mason frame, localStorage state) — preserved untouched; this temple integrates
beside it, it does not replace the game. `llm/` is the local workbench (gateway
loopback 8788, Ollama behind it, model roster in `llm/models.json` — llama3.2:3b
lightweight, qwen3.5:9b reasoning). `titans/` is the house archive; Apollo is the
Olympian above Livia (Memory), bounded below by Mnemosyne.
- Core bibliography: six works marked `core_six` in the corpus, each with a passage
  index. Paraphrase only — no ancient wording quoted, so no invented quotes.
- Retrieval: keyword match over the corpus index before invocation; retrieved
  entries are named to the daemon and shown to the visitor, and recorded.
- Ollama adapter: station loopback and tailnet gate lanes, selectable in the
  Adyton (Auto / Ollama only / Cloud only), model selectable. Local/tailnet only,
  never public. Cloud lanes remain the fallback on GitHub Pages.
- Oracle distinctions: primary / later tradition / scholarship / interpretation /
  invention legend in the Adyton; every claim tagged; silence over stand-ins.

## Build Order 004 — full sanctuary upgrade (2026-12-30)
Audit and phases in `AUDIT-004.md`. Visual reconstruction: original Delphi
sanctuary illustration (pediment, fluted columns, Apollo with lyre in the
cella, netted Omphalos, laurel/cypress under Parnassus), marble/gold system,
dark Adyton, SVG chamber icons; imagery attribution in the Pronaos (original
house illustration, no external image reproduced; Cinzel/Cormorant Garamond,
SIL OFL). Passage corpus `corpus/passages.json` (18 paraphrase-only passages,
inspectable in the Library); passage-level retrieval shown as evidence in the
Adyton before the answer, even when the oracle is silent; adapter lanes behind
an `ADAPTERS` registry (same contract/behaviour); Stoa archive search + count,
records store `passages_consulted` (pre-004 records unchanged). Tests:
`python3 tests/validate.py`.

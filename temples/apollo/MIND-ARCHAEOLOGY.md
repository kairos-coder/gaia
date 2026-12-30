# Commission 003 — Mind Archaeology (inspection only)

Inspected 2026-12-30. Nothing in `apollo/` was rewritten, moved or deleted.
Reconciliation with 001/002: inspection report first, existing systems preserved,
the new temple at `temples/apollo/` is a separate module beside the game.

## Inventory — apollo/js (11,122 lines total across js + html)
| File | Lines | Role |
|---|---|---|
| apolloMind.js | 1,035 | Decision mind v2.0 "Self-Modifying": GENOME mutable thresholds, MUTATE intent under sustained pressure, EffectIntelligence ranking in decide(). Pure JS, no API calls. |
| apollo-organism.js | 805 | The voice: pulses every 90s through Pollinations (text.pollinations.ai, model openai), exponential backoff, synthetic fallback pulses, vocabulary tracker, reasoning-strip. Tools: speak/remember/recall/announce/schedule. State in localStorage `apollo_organism_state`. |
| apolloSeed.js | 677 | The card player: sacred timing (φ² draw, φ³ golden tick), π-force dealer, τ+φ table clear. Interval-driven. |
| majorArcanaDeck.js | 691 | 22-card deck definitions/effects. |
| effectIntelligence.js | 570 | Effect knowledge base: what each card effect means strategically, situational affinity, cost/yield. |
| apolloSenses.js | 361 | Perception: inspect environment, recall notes, feel table, cosmology.json, real sky state. |
| apolloDB.js | 338 | Memory vault: Monaco short-term (last 5 plays), IndexedDB long-term, queryable JSON library. |
| solarOracle.js | 261 | NOAA space-weather fetch (GOES xray, proton flux, Kp), flare-class broadcast. Real external data. |
| apolloTools.js | 213 | Agency: speak, remember/recall/forget/listNotes (localStorage `apollo_note_*`), schedule, stagger, announce, setMonacoWriter (write access enabling MUTATE). |
| hermes.js / aphrodite.js / ares.js | 171/139/68 | Sibling god modules in Apollo's folder. |
| deal.js / apollo-synth.js | 59–68 | Dealing / synthesis helpers. |

Pages: index.html sanctuary shell (mason frame, tabbed iframes Table/Voice/Prophecy/
Studio, `gaia_apollo` localStorage, flare fetch every 60s), apolloTable.html (Monaco
editor + Mind/Senses/Tools/Seed/DB/EffectIntelligence), organism.html (SolarOracle +
Senses + DB + Mind + Organism), chat.html (olympian-shell, votes), prophecy.html,
studio.html (Supabase client), realm.html, flare.html (SolarOracle). index-v2..v5 and
index-tree are preserved earlier forms. README itself flags flare.html and
organism.html as unlinked doors — role undecided.

## Agency map
Perceive (Senses: sky, table, notes, cosmology; SolarOracle: NOAA) → Decide
(Mind.decide + EffectIntelligence ranking, GENOME thresholds) → Act (Tools:
speak/remember/schedule/announce; Seed plays cards on φ timing) → Remember
(Notes in localStorage, DB in IndexedDB, organism state) → Mutate (under sustained
failure pressure, Mind writes genome changes through Monaco, persisted).
Voice is the only LLM surface: organism pulses via Pollinations with synthetic
fallback — note the fallback speaks when the API is down, which the temple's
Adyton deliberately does not do (silence over stand-ins). Different rooms,
different laws; both labelled.

## Integration proposal (no rewrite)
1. Temple Adyton stays the source-grounded consultation seat (boot config,
   retrieval, tagged claims). The game mind stays the playing/voicing organism.
2. Bridge, read-only first: temple Stoa records could be offered to
   apolloTools.remember() format (`apollo_note_*`) via export/import — one JSON
   shape, no code change in apollo/.
3. Shared sky: solarOracle NOAA feed and Senses sky state are real data the
   temple Grove observation exercise could display, by linking, not copying.
4. Doorways: link temple Pronaos ↔ apollo/ sanctuary and organism.html, once
   Matthew rules on flare/organism roles (README's open question).
5. Upgrade path, in order: (a) doorway links, (b) records bridge export,
   (c) organism lane upgraded to the temple adapter contract (credited lane,
   Ollama option) — only on Matthew's order, tested beside, never in place.

## Tests proposed before any integration step
- Load apolloTable.html and organism.html headless; confirm no console errors,
  Mind decides, organism pulses or falls back labelled.
- Round-trip one temple record through the proposed note format in a scratch
  profile; confirm recall() reads it and nothing else changes.
- Confirm localStorage keys do not collide (`gaia_apollo`, `apollo_note_*`,
  `apollo_organism_state` vs `temple-apollo-records-v1` — inspected: no overlap).

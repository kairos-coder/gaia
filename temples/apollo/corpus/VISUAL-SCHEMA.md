# Visual corpus — schema (2026-12-31)

Layered, source-anchored visual corpus beside the documentary Book. The Book's
text stays intact (CHAPTERS/spans in `book-of-apollo.html`); this layer bridges
to it by stable IDs, never by copying text.

- `assets.json` — what an image IS: creator, date, collection, rights
  (status/basis/source_url/verified). Unverified rights = does not render.
- `anchors.json` — why an asset connects to a text: target
  {source_id, book_chapter, span_id, locator, passage_id, concept_id},
  relationship, evidence_class, note. Word-level anchors (edition + offsets,
  Greek and English separate) are reserved in schema, not yet populated.
- `concepts.json` — stable concept IDs (python, delphi, oracle, omphalos…).
  A concept is not evidence; anchors say where it is attested.
- `scenes.json` — compositions of anchored assets; every layer keeps its
  own provenance/evidence_class.
- `../injections/*.json` — named evidence bundles for the daemon: boot
  (`apollo.boot.json`) is identity/rules; an injection is task evidence.
  Apollo loads a bundle, not the whole archive.

Evidence classes: `ancient-evidence` | `later-artistic-reception` |
`modern-reconstruction`. A later painting is never proof of the archaic
sanctuary. First slice: `scenes/delphi/` + `injections/python-and-delphi.json`.
Validate: `python3 tests/validate_visual.py`.

## Fragment 2 — bridge hardening (2026-12-31)

- Book spans carry permanent HTML ids `hymn3-span-1` … `hymn3-span-23`
  with `data-locator`; anchors/injections citing them are validated against
  the Book HTML. IDs are retired, never renumbered or reused.
- Assets carry `rights_status`, `rights_source`, `derived_from` (crops point
  at full-work records), `period`, `collection_record_url`, `original_url`.
  Evidence classes now include `archaeological-documentation` (enum; no
  asset yet).
- Anchors carry `confidence` (attested|probable|conjectural) and
  `relationship_type`. Scene layers cite `anchor_ids`.
- First ancient-evidence asset: `asset-met-andokides-amphora-tripod`
  (Met 63.11.6, ca. 530 BCE, CC0/Open Access), anchored `associated-with`
  Hymn 3.440–461 (`hymn3-span-19`) — tripod centrality attested; the
  Herakles contest is not in Hymn 3 and is never presented as its story.
- `injections/python-and-delphi.json` (schema 1.1) includes that asset and
  anchor; `temple.js` resolves a selected injection at consultation time,
  shows it before invocation, injects it into the prompt, and records
  injection/assets/anchors/spans consulted. Boot stays separate.
- `tests/validate_visual.py` fails loudly on phantom/duplicated/malformed
  IDs and runs 8 in-memory negative tests that must be detected.

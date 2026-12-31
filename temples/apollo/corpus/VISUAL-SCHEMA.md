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

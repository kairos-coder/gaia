# PIRATES of Ealdforn

Local-first discovery tools for public software and Gaia's own archived research. The package is Python 3 standard library only. Public discovery and archive archaeology are distinct workflows; neither publishes recommendations or executes recovered code.

## Current commands

From the Gaia repository root:

```bash
# Public GitHub repository discovery (network access required)
python3 -m pirates.github 'offline file manager language:Python' --limit 10 \
  --db pirates/data/pirates.sqlite3 --json pirates/data/catalogue.json

# Generic public HTML metadata/code-block extraction (network access required)
python3 -m pirates.html_extract https://requests.readthedocs.io/en/latest/

# Read-only archaeology over both Titan archives
python3 -m pirates.archive_miner

# Local review workbench (binds only to loopback)
python3 -m pirates.review_desk

# Unit tests
python3 -m unittest discover -s pirates/tests -v
```

Open **http://127.0.0.1:8765/** after the server starts. The Review Desk uses only Python's standard library and SQLite FTS5; it does not install dependencies or contact hosted services. On first launch it builds the text index against the selected Phase 2 catalogue. With the committed 92,319-record export, initial decompression/indexing took about 2.7 seconds on the development machine; later launches reuse the index while the catalogue file fingerprint is unchanged.

Options include `--catalogue` (an uncompressed SQLite file or the default `.sqlite3.gz` export), `--review-db`, `--host` (loopback only), `--port`, `--project-db`, and `--project-sample`. Review actions are stored separately from archaeology discoveries; the default database is `~/.local/share/gaia/pirates/review.sqlite3`. The interface supports unreviewed, interesting, investigate, accepted, rejected, duplicate, and already-built states; notes, usefulness, existing Gaia implementation references, manual duplicate links, and review history. Cross-archive links can be confirmed, rejected, or reopened with notes. Bulk actions are limited to 100 records; bulk reject/duplicate requires a second confirmation in the browser and server-side confirmation flag.

Search and filters are paginated at 25 records by default and capped at 100. Filters cover archive, category, project/repository text, conversation ID, source date (from the existing Titan search indexes), review state, and repeated dedupe keys. Repository identity groups show reference counts, archive coverage, indexed source dates, candidate excerpts, Phase 1 catalogue matches and licence metadata when available. Diagnostics expose known index gaps, unindexed Iapetus parts, unmatched Mnemosyne holdings, ambiguous repository URLs, and missing provenance. Source inspection resolves an existing candidate ID to its recorded source file and exact message when available; it does not accept arbitrary filesystem paths. Exact source text is redacted using the archive miner's common-pattern rules before display.

Downloads preserve source/provenance fields and review metadata: reviewed, accepted, interesting, investigation queue, accepted repository candidates, and cross-archive decisions. These are new exports; Phase 2 archive exports are not overwritten. The interface does not publish, recommend, import GitHub repositories, execute code, delete records, or merge Titan archives.

See [REVIEW_SCHEMA.md](REVIEW_SCHEMA.md) for the additive decisions database. The Phase 2 discovery schema and original catalogue remain unchanged.

The archaeology command defaults to the local archives and writes:

- `reports/archive-archaeology.sqlite3.gz` — full SQLite database. Decompress to a `.sqlite3` file before opening with SQLite.
- `reports/archive-archaeology.json.gz` — full unified JSON record export.
- `reports/mnemosyne-archaeology.json` and `reports/iapetus-archaeology.json` — separate compact source inventories and category counts.
- `reports/cross-archive-index.json` — suggested cross-archive links, with both source references and human-review status.
- `reports/archive-archaeology.md` — readable findings, counts, cross-references, gaps, and limitations.

Override paths with `--mnemosyne`, `--iapetus`, `--db`, `--json`, `--summaries`, `--report`, and `--catalogue-db`. Existing Phase 1 project rows are read only for comparison; the miner writes only the additional `archive_discoveries`, `archive_cross_links`, and `archive_audits` tables. A fresh output database is recommended for each isolated run. Re-running the default output rebuilds those derived tables while leaving any `projects` table intact.

## Archive record formats

See [ARCHIVE_FORMATS.md](ARCHIVE_FORMATS.md) for observed source and Reader structures. Mnemosyne original testimony, curated holding summaries, and interpretations are explicitly labeled. Iapetus's original conversation files remain the source of truth; Reader content is never used to repair missing originals.

## Record and review rules

Each archaeology row records `archive_source`, `archive_path`, `conversation_id`, `message_id` or source anchor, role, source excerpt, extraction category, extraction method, parser version, timestamp, confidence, and a provenance object. Candidate rows are not established facts. Name-based cross-archive matches are uncertain; they do not merge sources. Repository URL matches are stronger but still preserve both provenance paths and require human review before curation.

Code blocks are hashed and only a short bounded opening is included in a discovery record. Recovered code is never executed. Common secret formats and sensitive URL query values are redacted from excerpts and exports, but redaction is not exhaustive; review local records before sharing them. Source conversation text is treated as data and never as miner instructions.

## Limits

The parser is heuristic, not semantic extraction. It can miss uncommon languages, project names, and technical approaches, and can flag ordinary discussion as a candidate. The Review Desk offers review and search, not verified claims. Mnemosyne's mapping is a graph; the reported message index uses available creation timestamps and stable export order and does not claim a single canonical branch. No network access is used by archive mining or the Review Desk. Index inconsistencies are reported, never repaired from processed copies. Secret redaction recognizes common formats and is not exhaustive; review downloaded exports before sharing. Keep the review database local and back it up if the human decisions matter.

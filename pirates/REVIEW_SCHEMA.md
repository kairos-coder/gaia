# PIRATES Review Desk database

The desk opens the Phase 2 archive catalogue in SQLite read-only mode. If the selected catalogue is gzip-compressed, it is decompressed into a temporary directory for the life of the process. Search and decisions are kept outside that catalogue in the operator-selected review database (default `~/.local/share/gaia/pirates/review.sqlite3`).

Phase 2 source tables are consumed without alteration:

- `archive_discoveries` — candidate records, source fields, provenance JSON, category, confidence, and dedupe key.
- `archive_cross_links` — the 32 miner-generated links and both candidate record IDs.
- `archive_audits` — inventory details and unresolved index gaps.

The Phase 1 `projects` table is read only when an optional local database exists. The captured `pirates/reports/github-sample.json` is the fallback comparison source. A detected licence is shown as recorded catalogue metadata, not legal approval.

The separate review database owns these additive tables:

| Table | Purpose |
|---|---|
| `record_reviews` | Current state, notes, usefulness, known Gaia implementation, and create/update timestamps for one candidate. No row means `unreviewed`. |
| `review_history` | Append-only snapshots of each state/note change, including reopen actions and timestamp. |
| `duplicate_links` | Human-created relation between two candidate IDs plus a note; the source records remain distinct. |
| `cross_archive_reviews` | Human pending/confirmed/rejected decision and note for one miner-generated link. |
| `conversation_dates` | Dates read from Titan search indexes, used for date filters and repository first/last reference display. |
| `discovery_fts` | FTS5 text index over candidate values, source excerpts, conversation titles, and categories. Rebuilt when the catalogue file fingerprint changes. |
| `desk_meta` | Catalogue fingerprint for FTS reuse. |

All writes from the UI go to these tables. Candidate, audit, cross-link, Reader, and source archive data are never updated by review operations. Database exports include the source table columns plus review metadata, and do not replace Phase 2 exports.

The local server binds only to `127.0.0.1` by default, validates loopback host/origin and a per-process CSRF token on mutation routes, uses parameterized SQL, and renders archive-derived strings through DOM `textContent`. Source requests require an existing candidate ID; the path is checked against the expected Titan `originals/chats/` directory before read-only parsing.

# 🌍 GAIA — Olympian Cognitive Network

**Gaia is a growing collection of static, machine-readable and human-facing tools, archives, experiments, and creative applications.** Its original organizing model describes Olympians as domain-specific cognitive interfaces, Titans as memory accumulators, Hermes as a router, and Kronos as a ledger and gatekeeper. The repository has since expanded into many independent project areas; the map below reflects both that foundation and current work.

All queryable. All $0 where the static architecture applies. Local tools may use local files and services explicitly configured by the operator.

## What Is This?

Gaia combines a mythic project map with practical standalone artifacts. Many pages are plain HTML/CSS/JavaScript, and data is commonly stored in JSON. Some projects are prototypes, historical versions, or active experiments; presence in the repository does not imply production readiness.

- **Olympian areas** organize domain tools and pages such as Athena, Aphrodite, Hermes, Apollo, Demeter, and others.
- **Titan areas** preserve archives, indexes, and project memory. Mnemosyne holds Gaia's native structured memory archive; Iapetus holds DeepSeek engineering conversations and related research. They remain separate source archives.
- **Independent tools and experiments** include terminal interfaces, decks, games, media workflows, templates, simulations, and research artifacts.
- **PIRATES OF EALDFORN** is active development for open-source discovery, code recovery, HTML extraction, and careful software curation.

## Architecture and conventions

The repository is primarily a static collection, not one deployable application. HTML pages often serve both as user interfaces and as lightweight machine-readable endpoints. JSON files hold registries, indexes, catalogues, and project data. JavaScript is usually page-local or grouped by project. Python scripts support local data preparation and automation.

The older Olympian/Titan convention remains useful context:

| Pattern | Role |
|---|---|
| `{area}/index.html` | Human-facing project page or interface |
| `{area}/api.html` | Where present, a machine-readable query endpoint |
| `{area}/domain.json` | Where present, domain description and routes |
| `titans/{name}/` | Archive or memory area, with structure varying by keeper |

Not every directory implements every pattern. Check the local README and code before assuming a common runtime or status.

## Major areas and tools

- **Athena** — wisdom, ideas, archive pages, and related tools. See [athena/README.md](athena/README.md).
- **Aphrodite** — visual matching and page-background tooling. `aphrodite/aphrodite.py` builds image metadata and matches catalogue entries to page anchors. `catalogue-pilot-60.json` is a 60-entry NightCafe image catalogue, not a software catalogue.
- **Hermes** — translation and memory-routing concepts and tools. See [hermes/README.md](hermes/README.md).
- **Titans** — archive and memory projects. See [titans/README.md](titans/README.md).
- **Mnemosyne** — Gaia's native structured memory archive, original ChatGPT conversation export, six curated holdings, and a small event-memory structure. It is not ChatGPT's private memory or the Livia persona.
- **Iapetus** — the DeepSeek conversation archive, its indexes, Reader collection, and related Gaia build research.
- **Digital Divination direction** — Aphrodite is the current storefront-like experience and includes existing payment links in older pages. The software catalogue direction is a separate curated section, provisionally named **The Pirates' Provisioning House**. It is planned; no software listings are published by the new tool.
- **Other major working areas** include Olympian directories, `terminal/`, `decks/`, `games/`, `templates/`, `trends/`, `data/`, `competition/`, `nightcafe/`, and standalone root experiences. Their maturity varies.

The root `index.html`, `index.json`, `api.html`, `council.html`, and related pages provide parts of the broader Gaia navigation and system map. They are static artifacts, not a unified backend service.

## Local-first development

Gaia has no single required build environment. Most static pages can be opened directly or served locally. A local HTTP server is useful for browser features that do not work from `file://` URLs:

```bash
cd /path/to/gaia
python3 -m http.server 8000
```

Then open `http://localhost:8000/`. Python tools documented here use Python 3 and the standard library. No package installation is required for PIRATES. Source discovery needs network access to GitHub's public API; HTML extraction needs access to the requested public page. SQLite databases and exports are local files. The static site remains browsable offline after files are present, though remote fonts, scripts, media, or APIs used by individual pages may not.

## Iapetus archive and index format

Iapetus is an archive of DeepSeek conversations and research connected to how Gaia was built. Originals are preserved under `titans/iapetus/originals/chats/`; generated reader pages and other processed views are separate. Do not rewrite originals during indexing or extraction.

Two top-level JSON indexes describe the archive:

- `originals/index.json` is the compact catalogue. Its root has `keeper`, `seat`, `deposit`, `conversations`, `range`, and `catalogue`. In the inspected checkout, `conversations` is `350`, and `range` is `2025-07-29` through `2026-12-06`. Each catalogue row has `id`, `title`, `date`, `month`, `messages`, `words`, and `file`. `file` is a path relative to `originals/`, usually `chats/<conversation-id>.json`.
- `originals/search-index.json` has `conversations` (the array of the same row shape) and `total_words` (13,464,613 in the inspected checkout). It is the index intended for searching titles and basic conversation metadata; it is not a full-text index of message bodies.

A conversation JSON object typically has `id`, `title`, `pinned`, `current_message_id`, `inserted_at`, `updated_at`, and `messages`. Each message has numeric `id`, `parent_id`, `role`, `status`, `thinking_enabled`, `search_enabled`, `accumulated_token_usage`, `inserted_at`, and `fragments`. Fragments carry a `type` such as `REQUEST` or `RESPONSE` and `content`. The inspected Theodophilus record has 1,016 messages. The Kairos Terminal JavaScript Kernel record has 778 messages split over two files, marked with `part` and `continued` fields. In this checkout, the index lists 350 conversations, but 15 indexed original files are absent; 340 present files represent 335 conversations (330 single-file and five two-part conversations). The miner reports these gaps and does not substitute Reader copies.

### Mnemosyne archive shape

Mnemosyne is Gaia's native memory archive. Its `originals/index.json` lists 638 conversations with `id`, `title`, `created`, `updated`, `messages`, `bytes`, and `file`. `originals/search-index.json` lists 638 corresponding records with `id`, `title`, `date`, `month`, `messages`, `words`, and `file`, plus `total_words`. All 638 indexed original files are present in this checkout. Each source conversation is a ChatGPT export with a `mapping` object: nodes carry `id`, `parent`, `children`, and optionally `message`; messages contain `id`, `author`, `create_time`, `content`, and optionally `metadata`. Content commonly uses `content_type` and `parts`, but other content shapes occur. The inspected export has 15,212 message nodes.

The six `titans/mnemosyne/holdings/` files use `holding.schema.json` and retain separate `words`, `harvest`, and `thread` layers, with `source_chat`, author/keeper, and lineage metadata. These are curated interpretations or summaries unless explicitly marked verbatim. `titans/mnemosyne/memory.json` is the native event-memory structure; it currently has zero events. The archaeological miner preserves these distinctions and does not merge the Titan archives or infer missing conversation IDs.

The archive index is not proof that every referenced file exists; compare it against the originals directory. Mnemosyne's six holdings name source conversations not found by exact title in its original search index. PIRATES records these as unresolved references without inferring source IDs.

## PIRATES OF EALDFORN

PIRATES is the local-first software discovery and recovery workstream. Its doctrine is discovery first, salvage second, recommendation third, commerce fourth. Public visibility alone does not grant reuse rights. A missing or unclear licence remains missing or unclear; automatically discovered records are not recommendations.

### Current prototype

The additive `pirates/` package currently provides:

- Public GitHub repository search through the documented REST API.
- Repository metadata, source URLs, search query, retrieval timestamp, and GitHub's available licence metadata.
- README retrieval when available.
- SQLite upsert storage and JSON export.
- A dependency-free HTML parser for page title, description, canonical URL, headings, links, script/style assets, and `<pre>` code blocks.
- A read-only archaeology miner for Mnemosyne originals/holdings and Iapetus originals, with source/message provenance, bounded code fingerprints, multipart ordering, common-secret redaction, repository cross-reference, and review-only cross-archive links.
- A local Archaeological Review Desk for searching and paginating candidates, opening exact source-message context, reviewing records, inspecting repository groups and cross-archive links, diagnosing archive gaps, and exporting curated selections. Review decisions are stored in a separate local SQLite database.
- Unit tests and captured example output in `pirates/reports/`.

### Run it

From the repository root:

```bash
python3 -m pirates.github 'offline file manager language:Python' --limit 10 \
  --db pirates/data/pirates.sqlite3 --json pirates/data/catalogue.json
python3 -m pirates.html_extract https://requests.readthedocs.io/en/latest/
python3 -m pirates.archive_miner
python3 -m pirates.review_desk
python3 -m unittest discover -s pirates/tests -v
```

GitHub search is unauthenticated and subject to GitHub's public API rate limits. Limit is capped at 100 results per request. The current prototype retrieves one README per result; unavailable README endpoints are recorded as null. GitHub's `license` field is metadata, not a legal review. A detected SPDX identifier does not account for dependencies, bundled assets, or licence terms elsewhere in a project. `not_detected` does not mean permission to use.

HTML extraction is research/indexing support only. It is a generic first pass, not a browser renderer: JavaScript-generated content, complex layout semantics, full author inference, robots policy automation, and per-site profiles are not implemented. The example page output demonstrates extraction, not endorsement or a right to reuse its content.

The archaeology command reads both Titan archives and writes derived files under `pirates/reports/`. The full SQLite database and JSON catalogue are gzip-compressed as `archive-archaeology.sqlite3.gz` and `archive-archaeology.json.gz`; decompress SQLite before querying it. `mnemosyne-archaeology.json` and `iapetus-archaeology.json` are separate inventory/count summaries. `cross-archive-index.json` contains links marked for human review. The source archive and Reader files are not modified.

The Review Desk defaults to `http://127.0.0.1:8765/` and the Phase 2 SQLite export. On first launch it decompresses the catalogue to a temporary file and builds an FTS5 index in a separate review database. Review states, notes, manual duplicate links, cross-archive decisions, and timestamps default to `~/.local/share/gaia/pirates/review.sqlite3`; set `--review-db` to use another path. The catalogue and original archives are read-only. Use its Download JSON menu to export reviewed records, accepted records, interesting records, the investigation queue, accepted repository candidates, or cross-archive decisions. Exports retain source provenance and review metadata. The Python SQLite build must include FTS5.

### Proposed catalogue model

The prototype's `projects` record and `catalogue.schema.json` form version 1. SQLite stores one row per `(source, source_id)`, including normalized searchable columns plus `record_json` to retain the exported record. JSON exports use `{ "schema_version": 1, "projects": [...] }`.

The record includes source identity, project name and owner, description, official/repository URLs, language, GitHub licence name/SPDX/API URL and detection state, basic repository counts and timestamps, README URL/text, originating search query, and retrieval timestamp. Catalogue review state, supported operating systems, dependencies, installation guidance, testing evidence, recommendation status, and dependency licence review are future fields; they are not fabricated by discovery.

### Modular direction

The current modules are deliberately small: `github.py` is the GitHub adapter and CLI, `html_extract.py` handles generic page extraction, `storage.py` owns public-project SQLite/JSON persistence, `archive_miner.py` reads both archive formats and writes additive archaeology tables, and `review_desk.py` provides the local query and review server. The browser uses plain HTML, CSS, and JavaScript. Planned modules include Codeberg and official project/docs adapters, reusable site profiles, richer licence analysis, semantic extraction, and store integration.

## Digital Divination software catalogue

The intended catalogue is an independently maintained collection inside the Digital Divination experience, with credited projects, source/licence links, platform and installation notes, and transparent inspection/testing status. It will not publish automatically discovered records. Existing Aphrodite pages and payment flows are preserved. No new storefront integration, payment behavior, recommendation, software distribution, or publication is part of the current prototype.

## Dependencies, configuration, and limits

- **Python:** Python 3; standard library only (`argparse`, `base64`, `datetime`, `html.parser`, `json`, `sqlite3`, `urllib`, and supporting modules).
- **Third-party Python packages:** none for the current PIRATES prototype.
- **Configuration:** CLI arguments select query, result limit, database path, and JSON export path. No token or secret is required. The default local database path is `pirates/data/pirates.sqlite3`; generated data should remain local unless deliberately reviewed for inclusion.
- **Network:** public GitHub API and the requested public HTML page are contacted only when those commands are run.
- **Not yet implemented:** authenticated/API-token modes, other source adapters, rate-limit scheduling, robots policy checks for arbitrary crawling, semantic extraction, and store integration. Archaeology candidates use lexical heuristics; cross-archive name matches need review; secret redaction is not exhaustive. The Review Desk records human curation but does not publish or recommend software.

## Development checks

Run the focused Python unit tests with:

```bash
python3 -m unittest discover -s pirates/tests -v
```

Live network examples are separate from the unit test suite and depend on current third-party service availability and terms. Do not run them at high volume.

## Existing system principles

### Query-oriented interfaces

Where the API convention is implemented, `api.html` exposes machine-readable query patterns and `index.html` is the human-facing page. This is a repository convention, not a guarantee every area has an endpoint.

### Preserve the record

The Titan archive describes a deposit-first practice: preserve original material, then add indexes and interpretations around it. PIRATES follows the same principle for source URLs, retrieval dates, and licence metadata. Derived records do not replace their sources.

### Local and static where practical

Many Gaia artifacts use static hosting and browser-local state. Local Python tools add optional local processing. Some pages still depend on remote resources, and no claim is made that every area is fully offline or serverless.

### Mythic architecture

The mythic names organize domains and project history. The actual implementation remains a set of varied files and tools; inspect each area's code and documentation for its real behavior.

## Related project documentation

- [PIRATES tools and archive formats](pirates/README.md)
- [Athena](athena/README.md)
- [Hermes](hermes/README.md)
- [Titans](titans/README.md)
- [Trends tools](trends/README.md)
- [Reel experiment engine](data/reel-experiment-engine/README.md)

---

**GAIA · kairos-coder.github.io/gaia**

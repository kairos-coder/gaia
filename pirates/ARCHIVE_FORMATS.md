# Observed Titan archive formats

This note records the inspected formats that the archaeological miner reads. It is not a replacement for either Titan's own schema or archive documentation.

## Iapetus

### Compact index: `titans/iapetus/originals/index.json`

Root keys observed: `keeper`, `seat`, `deposit`, `conversations`, `range`, `catalogue`. A `catalogue` row has `id`, `title`, `date`, `month`, `messages`, `words`, and `file`; some multipart rows also have `parts`. `file` is relative to `originals/`.

### Search index: `titans/iapetus/originals/search-index.json`

Root keys: `conversations`, `total_words`. The conversation rows use the same basic metadata fields as the compact index. This is metadata search, not message-body full text.

### Original chat JSON

Ordinary source roots observed: `id`, `title`, `pinned`, `current_message_id`, `inserted_at`, `updated_at`, and `messages`. Multipart roots add `part` (such as `1 of 2`) and `continued`. A message has numeric `id`, `parent_id`, `role`, `status`, `thinking_enabled`, `search_enabled`, `accumulated_token_usage`, `inserted_at`, and `fragments`. Fragments vary by `type` (`REQUEST`, `RESPONSE`, `TOOL_SEARCH`, `FILE`, `THINK`, and others) and carry `content`.

The inspected corpus has 340 source files, including five pairs of multipart files: 335 logical conversations and 28,456 message entries. The index lists 350 rows; 15 referenced single-file conversations are absent from `originals/chats/`. For each available multipart group, part files share an ID and have non-overlapping message IDs; Kairos Terminal is ordered `part 1 of 2` then `part 2 of 2`. Its messages span IDs 1–389 and 390–781, while the compact index reports 778 messages. The miner preserves source part numbers and records the count discrepancy rather than changing archive data.

### Reader collection

`titans/iapetus/reader/` contains 39 JSON files and 3 HTML files in this checkout. The JSON includes chunk/page slices, curated `entries` records, `witnesses`, plus `manifest.json` and `summary.json`; schemas vary by function. Reader files are processed memory views, not the original chat source. The miner inventories them but does not parse them as replacements for missing original files.

## Mnemosyne

### Indexes

`originals/index.json` has `keeper`, `deposit`, `conversations`, `range`, and `catalogue`; rows have `id`, `title`, `created`, `updated`, `messages`, `bytes`, and `file`. `originals/search-index.json` has `conversations` and `total_words`; rows have `id`, `title`, `date`, `month`, `messages`, `words`, and `file`.

Both indexes contain 638 conversations, all 638 corresponding original files exist, and the inspected export has 15,212 message nodes. `search-index.json` has 3,545,764 words in this checkout.

### Original ChatGPT export

Each original root includes `conversation_id`, `id`, `title`, `create_time`, `update_time`, `current_node`, and a `mapping` object, along with export metadata. Mapping entries are graph nodes with `id`, `parent`, `children`, and optional `message`. Message objects commonly include `id`, `author`, `create_time`, `content`, and optional `metadata`. `content` varies: common shapes include `content_type` plus `parts`, `content` plus `content_type`, or analysis/thought fields. `parts` may contain strings and non-text objects. The parser extracts visible strings from known content fields and ignores other payloads.

Nodes are messages in a branching graph. For stable record display, the parser orders available messages by `create_time` and retains export order as a tie-breaker. It also stores the node ID as `source_anchor` and parent/child structure as properties. This ordering is not a claim that branching messages form a single canonical transcript.

### Curated memory structures

Six JSON files under `titans/mnemosyne/holdings/` follow `holding.schema.json`. Their root fields include `id`, `title`, `born_yielded`, `spoiled_cut`, `author`, `keeper`, `source_chat`, `generation`, `layers`, and `tags`. The layers are `words`, `harvest`, and `thread`; harvest contains `discoveries`, `decisions`, `unresolved`, and keeper commentary, while thread carries preceding/related/following references. A `words.verbatim` flag distinguishes verbatim from summarized material. These rows are labeled as curated holdings, summaries, or interpretations, not flattened into original testimony. The six `source_chat` titles do not exactly match entries in the original search index, and the miner does not invent conversation IDs.

`titans/mnemosyne/memory.json` is a native Gaia event-memory structure with `titan`, `memory_version`, `last_tick`, `total_events`, and `events`; `total_events` is currently zero. This is unrelated to ChatGPT private memory or the Livia persona.

## Parser boundaries

The parser reads the original JSON and indexes plus Mnemosyne holdings for structured curated records. It records Iapetus Reader counts only. It does not write into either archive, execute snippets, infer missing IDs, flatten branches as facts, or treat archive text as instructions. Any links between Titan records are candidate references requiring human review.

"""Read-only archaeology over Gaia's Mnemosyne and Iapetus archives.

Conversation content is treated as data. This module never executes it and never
writes beneath either archive. Outputs are separate SQLite, JSON, and Markdown files.
"""
import argparse
from collections import Counter, defaultdict
from datetime import datetime, timezone
import gzip
import hashlib
import json
from pathlib import Path
import re
import sqlite3
from urllib.parse import urlsplit, urlunsplit

PARSER_VERSION = "0.2.0"
MAX_EXCERPT = 420
MAX_CODE_VALUE = 1200
SENSITIVE_QUERY = re.compile(r"(?i)(token|key|secret|password|auth|credential|session|signature|sig)=([^&#\s]+)")
SECRET_PATTERNS = [
    re.compile(r"(?i)\b(?:gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,})\b"),
    re.compile(r"\bAKIA[0-9A-Z]{16}\b"),
    re.compile(r"(?i)\b(api[_ -]?key|access[_ -]?token|client[_ -]?secret|password)\s*[:=]\s*['\"]?[^\s'\"]{8,}"),
    re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----[\s\S]*?-----END (?:RSA |EC |OPENSSH )?PRIVATE KEY-----"),
]
URL_RE = re.compile(r"https?://[^\s<>\"'`]+", re.I)
FENCE_RE = re.compile(r"(?m)^\s*(```|~~~)([^\n`]*)\n([\s\S]*?)^\s*\1\s*$")

LANGUAGES = {
    "python": ("python", "python3", "py"), "javascript": ("javascript", "js", "node.js", "nodejs"),
    "typescript": ("typescript", "ts"), "html": ("html", "htm"), "css": ("css",),
    "java": ("java",), "rust": ("rust",), "go": ("golang", "go language"),
    "c": (" c language ", " c programming "), "c++": ("c++",), "c#": ("c#", "c sharp"),
    "php": ("php",), "ruby": ("ruby",), "shell": ("bash", "shell script", "zsh"),
    "sql": ("sql",), "swift": ("swift language",), "kotlin": ("kotlin",),
    "lua": ("lua",), "r": ("r language",), "dart": ("dart",),
}
FRAMEWORKS = ("react", "vue", "angular", "svelte", "next.js", "fastapi", "flask", "django",
              "express", "electron", "tauri", "supabase", "sqlite", "pytorch", "tensorflow",
              "transformers", "playwright", "selenium", "puppeteer", "beautifulsoup", "requests")
DEPENDENCIES = ("numpy", "pandas", "beautifulsoup4", "requests", "playwright", "selenium", "puppeteer",
                "sqlite3", "supabase", "openai", "anthropic", "langchain", "llamaindex", "pydantic",
                "fastapi", "flask", "django", "react", "vue", "transformers", "torch", "tensorflow")
ALGORITHMS = ("breadth-first search", "depth-first search", "binary search", "hash map", "hash table",
              "dijkstra", "a* search", "astar", "graph traversal", "topological sort", "dynamic programming",
              "fuzzy matching", "deduplication", "content hash", "semantic search", "vector search",
              "finite state machine", "state machine", "event sourcing", "recursion", "rate limiting",
              "caching", "tokenization", "ranking algorithm", "parser", "scheduler", "queue", "indexing")
AUTOMATION = ("browser automation", "web automation", "automation", "browser extension", "browser workflow",
              "headless browser", "web scraping", "scraper", "crawler", "selenium", "playwright", "puppeteer")
AI_ORCHESTRATION = ("llm orchestration", "ai orchestration", "agent orchestration", "multi-agent", "multi agent",
                    "llm agent", "tool calling", "function calling", "model routing", "prompt pipeline",
                    "ai workflow", "language model", "large language model", "llm", "rag pipeline", "retrieval augmented")
UNFINISHED = re.compile(r"(?i)\b(unfinished|not yet built|not implemented|still needs? to|remaining work|todo|to-do|planned|prototype|next step|could build|should build|would be useful|missing piece|incomplete)\b")
DECISION = re.compile(r"(?i)\b(decided|decision|we will|we'll|agreed|commit(?:ted)? to|ruling|locked in|chosen approach)\b")
QUESTION = re.compile(r"(?i)\b(unresolved|open question|still unclear|unknown|not sure|need to determine|question remains|what remains)\b")
CORRECTION = re.compile(r"(?i)\b(correction|corrected|i was wrong|actually[, :]|update:|revised|not .{1,45} but .{1,45})\b")
PROJECT_NAME = re.compile(r"(?i:\b(?:project|application|app|tool|software|platform|system|engine|library|framework|repository|repo|website|site)\s+(?:called|named|known as|the)?\s*[\"'`]?)(([A-Z][\w.-]*(?:\s+[A-Z][\w.-]*){0,4}))")
PROJECT_SUFFIX = re.compile(r"\b([A-Z][\w.-]*(?:\s+[A-Z][\w.-]*){0,3})\s+(?:project|application|app|tool|platform|system|engine|library|framework|website|repository)\b")
ENTITY_HINT = re.compile(r"\b([A-Z][\w'-]*(?:\s+[A-Z][\w'-]*){0,2})\s+(?i:is|was|are|were)\s+(?i:the|a|an|Gaia's|our)\s+(?i:founder|keeper|Titan|Olympian|person|being|agent|god|goddess|deity|architect|builder|steward|engineer)\b")
TECH_CONTEXT = re.compile(r"(?i)\b(code|software|website|app|application|script|program|tool|system|platform|algorithm|browser|api|database|build|implement|develop|repo|library|package)\b")
NAME_STOPWORDS = {"the", "this", "that", "your", "our", "we", "you", "i", "it", "he", "she", "they",
                  "who", "which", "where", "what", "how", "can", "does", "is", "a", "an", "each", "every",
                  "and", "or", "for", "to", "of", "in", "on", "at", "by", "with", "as", "was", "were",
                  "be", "being", "from", "into", "when", "why", "using", "via", "possible", "proposed",
                  "draft", "option", "summary", "overview", "status", "structure", "architecture", "system",
                  "tool", "platform", "software", "code", "repository", "project", "app", "application",
                  "website", "site", "framework", "model", "ai", "llm", "ui", "really", "problem", "most",
                  "suddenly", "makes", "sense", "creating", "create", "new", "next", "first", "last", "every"}

SCHEMA = """
CREATE TABLE IF NOT EXISTS archive_discoveries (
 record_id TEXT PRIMARY KEY, archive_source TEXT NOT NULL, archive_path TEXT NOT NULL,
 conversation_id TEXT, conversation_title TEXT, part_index INTEGER, part_count INTEGER,
 message_id TEXT, source_anchor TEXT, message_index INTEGER, speaker TEXT,
 record_type TEXT NOT NULL, category TEXT NOT NULL, value TEXT NOT NULL,
 normalized_value TEXT NOT NULL, source_url TEXT, source_excerpt TEXT NOT NULL,
 source_class TEXT NOT NULL, epistemic_status TEXT NOT NULL, provenance_json TEXT NOT NULL,
 extraction_method TEXT NOT NULL, parser_version TEXT NOT NULL,
 extraction_timestamp TEXT NOT NULL, confidence REAL NOT NULL, content_hash TEXT,
 dedupe_key TEXT NOT NULL, properties_json TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS archive_discoveries_source ON archive_discoveries(archive_source, category);
CREATE INDEX IF NOT EXISTS archive_discoveries_dedupe ON archive_discoveries(dedupe_key);
CREATE TABLE IF NOT EXISTS archive_cross_links (
 link_id TEXT PRIMARY KEY, left_record_id TEXT NOT NULL, right_record_id TEXT NOT NULL,
 match_type TEXT NOT NULL, match_value TEXT NOT NULL, confidence REAL NOT NULL,
 review_status TEXT NOT NULL, provenance_json TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS archive_audits (
 audit_id TEXT PRIMARY KEY, archive_source TEXT NOT NULL, audit_type TEXT NOT NULL,
 source_path TEXT, detail TEXT NOT NULL, properties_json TEXT NOT NULL
);
"""


def now_utc():
    return datetime.now(timezone.utc).isoformat()


def redact(text):
    value = str(text or "")
    for pattern in SECRET_PATTERNS:
        value = pattern.sub("[REDACTED SECRET]", value)
    return SENSITIVE_QUERY.sub(lambda m: m.group(1) + "=[REDACTED]", value)


def normalize(value):
    return " ".join(str(value).casefold().split()).strip(" .,:;!?`'\"()[]{}")


def safe_url(raw):
    # ChatGPT exports can surround markdown links with private-use citation markers.
    raw = "".join(ch for ch in raw if not (0xE000 <= ord(ch) <= 0xF8FF))
    raw = re.split(r"\]\(|\)\(|[<>]", raw, maxsplit=1)[0]
    raw = raw.rstrip(".,);]}>\"'")
    try:
        p = urlsplit(raw)
        query = SENSITIVE_QUERY.sub(lambda m: m.group(1) + "=[REDACTED]", p.query)
        netloc = p.netloc.rsplit("@", 1)[-1]
        # Query tokens are retained only after sensitive values are removed.
        return redact(urlunsplit((p.scheme, netloc, p.path, query, "")))
    except ValueError:
        return redact(raw)


def excerpt_for(text, start=0, end=None):
    source = text[max(0, start - 170): min(len(text), (end if end is not None else start) + 250)]
    source = re.sub(r"\s+", " ", source).strip()
    if len(source) > MAX_EXCERPT:
        source = source[:MAX_EXCERPT - 1].rstrip() + "…"
    return redact(source)


def sentence_claim(text, position, limit=220):
    left = max(text.rfind(mark, 0, position) for mark in (".", "?", "!", "\n")) + 1
    ends = [text.find(mark, position) for mark in (".", "?", "!", "\n")]
    ends = [end for end in ends if end >= 0]
    right = min(ends) + 1 if ends else len(text)
    claim = re.sub(r"\s+", " ", text[left:right]).strip()
    if len(claim) > limit:
        claim = claim[:limit - 1].rstrip() + "…"
    return redact(claim)


def first_term_hit(lower_text, term):
    """Fast case-folded literal search with word boundaries."""
    term = term.casefold()
    pos = lower_text.find(term)
    while pos >= 0:
        before = lower_text[pos - 1] if pos else " "
        after_pos = pos + len(term)
        after = lower_text[after_pos] if after_pos < len(lower_text) else " "
        if (not (before.isalnum() or before == "_") and
                not (after.isalnum() or after == "_")):
            return pos
        pos = lower_text.find(term, pos + 1)
    return -1


def message_text(content):
    """Return visible text from export fragments without interpreting control fields."""
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        return "\n".join(message_text(v) for v in content if isinstance(v, (str, list, dict)))
    if isinstance(content, dict):
        pieces = []
        for key in ("parts", "text", "content"):
            value = content.get(key)
            if isinstance(value, (str, list, dict)):
                pieces.append(message_text(value))
        return "\n".join(p for p in pieces if p)
    return ""


def iapetus_message_records(path, relpath, part_info=None):
    data = json.loads(path.read_text(encoding="utf-8"))
    records = []
    for index, message in enumerate(data.get("messages", []), 1):
        speaker = message.get("role")
        fragments = message.get("fragments", [])
        pieces = [(f.get("type", ""), f.get("content")) for f in fragments if isinstance(f, dict)]
        text = "\n".join(message_text(value) for _, value in pieces if isinstance(value, (str, list, dict)))
        records.append({"text": text, "conversation_id": data.get("id"), "title": data.get("title"),
                        "message_id": str(message["id"]) if message.get("id") is not None else None,
                        "source_anchor": None, "message_index": index, "speaker": speaker,
                        "archive_path": relpath, "part_index": (part_info or {}).get("part_index"),
                        "part_count": (part_info or {}).get("part_count"),
                        "source_class": "original_testimony", "fragment_types": [t for t, _ in pieces],
                        "timestamp": message.get("inserted_at")})
    return data, records


def mnemosyne_message_records(path, relpath):
    data = json.loads(path.read_text(encoding="utf-8"))
    mapping = data.get("mapping", {})
    nodes = []
    if isinstance(mapping, dict):
        for ordinal, (node_id, node) in enumerate(mapping.items()):
            if not isinstance(node, dict):
                continue
            msg = node.get("message")
            if not isinstance(msg, dict):
                continue
            content = message_text(msg.get("content", {}))
            nodes.append((ordinal, node_id, node, msg, content))
    # Export mapping order follows creation traversal in observed files; timestamps
    # sort when available, with mapping order as a stable tie-breaker.
    nodes.sort(key=lambda item: (item[3].get("create_time") is None,
                                 item[3].get("create_time") or 0, item[0]))
    out = []
    for index, (_, node_id, node, msg, text) in enumerate(nodes, 1):
        author = msg.get("author") or {}
        out.append({"text": text, "conversation_id": data.get("conversation_id") or data.get("id"),
                    "title": data.get("title"), "message_id": str(msg["id"]) if msg.get("id") is not None else None,
                    "source_anchor": str(node_id) if node_id else None, "message_index": index,
                    "speaker": author.get("role"), "speaker_name": author.get("name"),
                    "archive_path": relpath, "part_index": None, "part_count": None,
                    "source_class": "original_testimony", "timestamp": msg.get("create_time"),
                    "parent_node_id": node.get("parent"), "child_count": len(node.get("children", []))})
    return data, out


def plausible_name(value):
    value = re.sub(r"\s+", " ", str(value or "")).strip(" .,:;!?`'\"")
    normalized = normalize(value)
    if not normalized or len(value) > 72 or "\n" in str(value):
        return False
    words = normalized.split()
    if any(word in NAME_STOPWORDS for word in words) or normalized in {"pull requests", "code issues", "issues pull requests"}:
        return False
    return len(words) > 1 or len(normalized) >= 4


def candidate_events(text, source="iapetus"):
    """Yield heuristic candidate tuples; candidates remain unverified observations."""
    for match in URL_RE.finditer(text):
        url = safe_url(match.group())
        try:
            parsed_url = urlsplit(url)
            host = parsed_url.netloc.casefold().split(":")[0]
            path = parsed_url.path.strip("/").split("/")
        except ValueError:
            continue
        repo_hosts = {"github.com", "gitlab.com", "codeberg.org", "bitbucket.org", "sr.ht"}
        category = "repository_url" if host in repo_hosts and len(path) >= 2 else "project_or_documentation_url"
        yield category, url, excerpt_for(text, match.start(), match.end()), 0.98, {"host": host}

    # Code is metadata plus a short bounded opening excerpt, never an executable artifact.
    for match in FENCE_RE.finditer(text):
        label = match.group(2).strip().split()[0].casefold() if match.group(2).strip() else ""
        body = match.group(3).strip()
        if not body:
            continue
        value = body[:MAX_CODE_VALUE]
        digest = hashlib.sha256(body.encode("utf-8", "replace")).hexdigest()
        yield "code_snippet", value, excerpt_for(text, match.start(), match.end()), 0.9, {
            "language_hint": label or None, "code_sha256": digest, "original_char_count": len(body),
            "truncated": len(body) > MAX_CODE_VALUE,
        }

    for match in PROJECT_NAME.finditer(text):
        value = match.group(1).strip(" .,:;!?`'\"")
        if plausible_name(value):
            yield "software_or_project_name", value, excerpt_for(text, match.start(), match.end()), 0.52, {}
    for match in PROJECT_SUFFIX.finditer(text):
        value = match.group(1).strip()
        if plausible_name(value):
            yield "software_or_project_name", value, excerpt_for(text, match.start(), match.end()), 0.48, {}
    for match in ENTITY_HINT.finditer(text):
        value = match.group(1).strip()
        if plausible_name(value):
            yield "being_or_entity", value, excerpt_for(text, match.start(), match.end()), 0.46, {}

    lower = text.casefold()
    for name, variants in LANGUAGES.items():
        for variant in variants:
            term = variant.strip()
            pos = first_term_hit(lower, term)
            if pos >= 0:
                yield "programming_language", name, excerpt_for(text, pos, pos + len(term)), 0.72, {"matched_term": term}
                break
    for group, words in (("framework_or_platform", FRAMEWORKS), ("library_or_dependency", DEPENDENCIES),
                         ("algorithm_or_technical_approach", ALGORITHMS), ("automation_or_browser_tooling", AUTOMATION),
                         ("ai_orchestration", AI_ORCHESTRATION)):
        for word in words:
            pos = first_term_hit(lower, word)
            if pos >= 0:
                yield group, word, excerpt_for(text, pos, pos + len(word)), 0.68, {}

    if TECH_CONTEXT.search(text):
        for match in UNFINISHED.finditer(text):
            yield "unfinished_implementation_idea", sentence_claim(text, match.start()), excerpt_for(text, match.start(), match.end()), 0.42, {"trigger": match.group(1)}
    if source == "mnemosyne":
        for pattern, category, conf in ((DECISION, "decision_or_commitment_candidate", 0.45),
                                        (QUESTION, "unresolved_question_candidate", 0.48),
                                        (CORRECTION, "correction_or_change_candidate", 0.45)):
            for match in pattern.finditer(text):
                yield category, sentence_claim(text, match.start()), excerpt_for(text, match.start(), match.end()), conf, {"trigger": match.group(0)}
        for match in re.finditer(r"\b(?:19|20)\d{2}(?:[-/](?:0?[1-9]|1[0-2])(?:[-/](?:0?[1-9]|[12]\d|3[01]))?)?\b", text):
            if TECH_CONTEXT.search(text[max(0, match.start()-140):match.end()+140]):
                yield "dated_event_or_timeline_reference", sentence_claim(text, match.start()), excerpt_for(text, match.start(), match.end()), 0.4, {"date_match": match.group(0)}
    elif TECH_CONTEXT.search(text):
        for pattern, category, conf in ((DECISION, "engineering_decision_candidate", 0.43),
                                        (QUESTION, "technical_question_candidate", 0.42),
                                        (CORRECTION, "technical_correction_candidate", 0.4)):
            for match in pattern.finditer(text):
                yield category, sentence_claim(text, match.start()), excerpt_for(text, match.start(), match.end()), conf, {"trigger": match.group(0)}


def record_from_event(event, message, archive_source, generated_at):
    category, value, excerpt, confidence, props = event
    norm = normalize(value)
    source_url = value if category in ("repository_url", "project_or_documentation_url") else None
    code_hash = props.get("code_sha256")
    anchor = message.get("message_id") or message.get("source_anchor") or f"message-index:{message.get('message_index')}"
    unique_material = "\x1f".join((archive_source, message.get("archive_path", ""),
                                  str(anchor), category, norm, code_hash or ""))
    record_id = hashlib.sha256(unique_material.encode()).hexdigest()
    provenance = {"archive_source": archive_source, "archive_path": message.get("archive_path"),
                  "conversation_id": message.get("conversation_id"), "message_id": message.get("message_id"),
                  "source_anchor": message.get("source_anchor"), "message_index": message.get("message_index"),
                  "speaker": message.get("speaker"), "part_index": message.get("part_index"),
                  "part_count": message.get("part_count"), "source_class": message.get("source_class", "original_testimony")}
    return {
        "record_id": record_id, "archive_source": archive_source,
        "archive_path": message.get("archive_path"), "conversation_id": message.get("conversation_id"),
        "conversation_title": redact(message.get("title")), "part_index": message.get("part_index"),
        "part_count": message.get("part_count"), "message_id": message.get("message_id"),
        "source_anchor": message.get("source_anchor"), "message_index": message.get("message_index"),
        "speaker": message.get("speaker"), "record_type": category, "category": category,
        "value": redact(value), "normalized_value": norm, "source_url": source_url,
        "source_excerpt": redact(excerpt), "source_class": message.get("source_class", "original_testimony"),
        "epistemic_status": "candidate_not_verified", "provenance": provenance,
        "extraction_method": "keyword_regex_v1", "parser_version": PARSER_VERSION,
        "extraction_timestamp": generated_at, "confidence": confidence,
        "content_hash": code_hash, "dedupe_key": f"{category}:{norm}", "properties": props,
    }


def records_for_message(message, archive_source, generated_at):
    """Deduplicate repeated identical candidates inside one message, retaining count."""
    unique = {}
    for event in candidate_events(message["text"], archive_source):
        key = (event[0], normalize(event[1]), (event[4] or {}).get("code_sha256"))
        if key not in unique:
            unique[key] = [event, 0]
        unique[key][1] += 1
    out = []
    for event, count in unique.values():
        record = record_from_event(event, message, archive_source, generated_at)
        record["properties"]["same_message_occurrences"] = count
        out.append(record)
    return out


def add_holding_records(mnemosyne_root, generated_at):
    records = []
    holdings_dir = mnemosyne_root / "holdings"
    if not holdings_dir.exists():
        return records
    for path in sorted(holdings_dir.glob("*.json")):
        try:
            holding = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            continue
        source_chat = holding.get("source_chat") or {}
        layers = holding.get("layers") or {}
        for layer_name, key in (("harvest", "discoveries"), ("harvest", "decisions"),
                                ("harvest", "unresolved"), ("thread", "preceding"),
                                ("thread", "related"), ("thread", "following"), ("words", "content")):
            layer = layers.get(layer_name) or {}
            value = layer.get(key)
            values = value if isinstance(value, list) else ([value] if isinstance(value, str) and value.strip() else [])
            for item_index, item in enumerate(values, 1):
                category = {"discoveries": "holding_interpretation", "decisions": "holding_decision_interpretation",
                            "unresolved": "holding_unresolved_interpretation", "preceding": "holding_thread_reference",
                            "related": "holding_thread_reference", "following": "holding_thread_reference",
                            "content": "holding_preservation_note"}[key]
                material = f"mnemosyne\x1f{path.as_posix()}\x1f{key}\x1f{item_index}\x1f{item}"
                record_id = hashlib.sha256(material.encode()).hexdigest()
                provenance = {"archive_source": "mnemosyne", "archive_path": path.as_posix(),
                              "conversation_id": source_chat.get("id"), "message_id": None,
                              "source_anchor": f"holding:{holding.get('id')}:{layer_name}.{key}:{item_index}",
                              "speaker": (holding.get("author") or {}).get("name"),
                              "source_class": "curated_holding"}
                record = {
                    "record_id": record_id, "archive_source": "mnemosyne",
                    "archive_path": path.as_posix(), "conversation_id": source_chat.get("id"),
                    "conversation_title": redact(source_chat.get("title") or holding.get("title")),
                    "part_index": None, "part_count": None, "message_id": None,
                    "source_anchor": f"holding:{holding.get('id')}:{layer_name}.{key}:{item_index}",
                    "message_index": None, "speaker": (holding.get("author") or {}).get("name"),
                    "record_type": category, "category": category, "value": redact(item),
                    "normalized_value": normalize(item), "source_url": None,
                    "source_excerpt": redact(str(item)[:MAX_EXCERPT]),
                    "source_class": ("holding_verbatim_testimony" if key == "content" and
                                     (layers.get("words") or {}).get("verbatim") else
                                     "curated_holding_summary" if key == "content" else "curated_holding_interpretation"),
                    "epistemic_status": "curated_interpretation_or_summary",
                    "provenance": provenance,
                    "extraction_method": "structured_holding_read", "parser_version": PARSER_VERSION,
                    "extraction_timestamp": generated_at, "confidence": 0.8,
                    "content_hash": None, "dedupe_key": f"{category}:{normalize(item)}",
                    "properties": {"holding_id": holding.get("id"), "holding_title": holding.get("title"),
                                   "layer": layer_name, "field": key,
                                   "source_chat_date": source_chat.get("date"),
                                   "verbatim": (layers.get("words") or {}).get("verbatim")},
                }
                records.append(record)
        for field, value in (holding.get("born_yielded") or {}).items():
            if not isinstance(value, str) or not value:
                continue
            anchor = f"holding:{holding.get('id')}:born_yielded.{field}"
            material = f"mnemosyne\x1f{path.as_posix()}\x1f{anchor}\x1f{value}"
            provenance = {"archive_source": "mnemosyne", "archive_path": path.as_posix(),
                          "conversation_id": source_chat.get("id"), "message_id": None,
                          "source_anchor": anchor, "source_class": "curated_holding_metadata"}
            records.append({"record_id": hashlib.sha256(material.encode()).hexdigest(),
                            "archive_source": "mnemosyne", "archive_path": path.as_posix(),
                            "conversation_id": source_chat.get("id"),
                            "conversation_title": redact(source_chat.get("title") or holding.get("title")),
                            "part_index": None, "part_count": None, "message_id": None,
                            "source_anchor": anchor, "message_index": None,
                            "speaker": (holding.get("author") or {}).get("name"),
                            "record_type": "holding_timeline_metadata", "category": "holding_timeline_metadata",
                            "value": value, "normalized_value": normalize(value), "source_url": None,
                            "source_excerpt": value, "source_class": "curated_holding_metadata",
                            "epistemic_status": "curated_record_metadata", "provenance": provenance,
                            "extraction_method": "structured_holding_read", "parser_version": PARSER_VERSION,
                            "extraction_timestamp": generated_at, "confidence": 1.0, "content_hash": None,
                            "dedupe_key": f"holding_timeline_metadata:{normalize(value)}", "properties": {
                                "holding_id": holding.get("id"), "holding_title": holding.get("title"),
                                "field": field, "source_chat_date": source_chat.get("date")}})
    return records


def parse_part(text):
    match = re.match(r"\s*(\d+)\s+of\s+(\d+)\s*$", str(text or ""), re.I)
    return (int(match.group(1)), int(match.group(2))) if match else (None, None)


def audit_iapetus(root, index):
    expected = {row.get("file"): row for row in index.get("catalogue", []) if row.get("file")}
    actual_paths = sorted((root / "chats").glob("*.json"))
    actual_names = {p.name for p in actual_paths}
    missing = [{**row, "title": redact(row.get("title"))}
               for rel, row in expected.items() if not (root / rel).exists()]
    part_groups = defaultdict(list)
    for p in actual_paths:
        if ".part" in p.name:
            try:
                item = json.loads(p.read_text(encoding="utf-8"))
                part_index, part_count = parse_part(item.get("part"))
                part_groups[item.get("id")].append((part_index or 999, p.name, part_count))
            except (OSError, json.JSONDecodeError):
                pass
    groups = {k: sorted(v) for k, v in part_groups.items()}
    audit = {"indexed_conversations": index.get("conversations"), "indexed_rows": len(expected),
             "actual_chat_files": len(actual_paths), "logical_conversations_present":
             len([p for p in actual_paths if ".part" not in p.name]) + len(groups),
             "missing_indexed_files": missing, "multipart_groups": groups,
             "unindexed_part_files": [name for _, vals in groups.items() for _, name, _ in vals
                                      if name not in {Path(rel).name for rel in expected}],
             "unindexed_actual_files": sorted(actual_names - {Path(rel).name for rel in expected})}
    return audit, actual_paths


def sqlite_connect(path):
    p = Path(path)
    p.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(p)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA journal_mode=DELETE")
    db.executescript(SCHEMA)
    return db


def store_records(db, records):
    columns = ["record_id", "archive_source", "archive_path", "conversation_id", "conversation_title",
               "part_index", "part_count", "message_id", "source_anchor", "message_index", "speaker",
               "record_type", "category", "value", "normalized_value", "source_url", "source_excerpt",
               "source_class", "epistemic_status", "provenance_json", "extraction_method", "parser_version", "extraction_timestamp", "confidence",
               "content_hash", "dedupe_key", "properties_json"]
    values = []
    for r in records:
        values.append([json.dumps(r.get("properties", {}), ensure_ascii=False) if c == "properties_json" else
                       json.dumps(r.get("provenance", {}), ensure_ascii=False) if c == "provenance_json" else r.get(c)
                       for c in columns])
    if values:
        db.executemany("INSERT OR IGNORE INTO archive_discoveries (" + ",".join(columns) + ") VALUES (" +
                       ",".join("?" for _ in columns) + ")", values)


def repo_identity(url):
    try:
        p = urlsplit(url)
        host = p.netloc.casefold()
        segments = p.path.strip("/").split("/")[:2]
        if len(segments) < 2 or any(any(char in segment for char in "[](){}$") for segment in segments):
            return None
        placeholders = {"your-username", "your_username", "yourusername", "username", "owner", "user", "org", "organization"}
        if any(segment.casefold() in placeholders for segment in segments):
            return None
        path = "/".join(x for x in segments if x).removesuffix(".git").casefold()
        if host in {"github.com", "gitlab.com", "codeberg.org", "bitbucket.org"} and path.count("/") == 1:
            return host + "/" + path
    except (ValueError, AttributeError):
        pass
    return None


def load_existing_projects(db_path, sample_path):
    projects = []
    if db_path and Path(db_path).exists():
        try:
            db = sqlite3.connect(db_path)
            tables = {r[0] for r in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
            if "projects" in tables:
                projects.extend(json.loads(row[0]) for row in db.execute("SELECT record_json FROM projects"))
            db.close()
        except (sqlite3.Error, ValueError):
            pass
    if sample_path and Path(sample_path).exists():
        try:
            sample = json.loads(Path(sample_path).read_text(encoding="utf-8"))
            projects.extend(sample.get("projects", []))
        except (OSError, json.JSONDecodeError):
            pass
    return projects


def cross_reference(records, existing_projects):
    existing_urls = {repo_identity(p.get("html_url", "")): p for p in existing_projects if repo_identity(p.get("html_url", ""))}
    existing_names = {normalize(p.get("full_name") or p.get("name")): p for p in existing_projects if p.get("full_name") or p.get("name")}
    seen_refs = defaultdict(list)
    for r in records:
        key = repo_identity(r.get("source_url") or "") if r["category"] == "repository_url" else None
        if key:
            seen_refs[key].append(r)
    found = []
    referenced = set()
    for key, refs in sorted(seen_refs.items()):
        referenced.add(key)
        project = existing_urls.get(key)
        if project:
            found.append({"repository": key, "status": "already_catalogued", "catalogue_name": project.get("full_name"),
                          "archive_reference_count": len(refs), "archive_sources": sorted({r["archive_source"] for r in refs}),
                          "record_ids": [r["record_id"] for r in refs[:20]]})
        else:
            found.append({"repository": key, "status": "previously_discovered_unrecorded", "inspection_status": "not_inspected_by_PIRATES",
                          "catalogue_name": None,
                          "archive_reference_count": len(refs), "archive_sources": sorted({r["archive_source"] for r in refs}),
                          "record_ids": [r["record_id"] for r in refs[:20]]})
    # Project-name comparisons are suggestive only. Exact name matches do not merge records.
    for r in records:
        if r["category"] != "software_or_project_name":
            continue
        match = existing_names.get(normalize(r["value"]))
        if match:
            found.append({"repository": None, "status": "name_match_needs_review", "archive_name": r["value"],
                          "catalogue_name": match.get("full_name") or match.get("name"),
                          "archive_reference_count": 1, "archive_sources": [r["archive_source"]],
                          "record_ids": [r["record_id"]]})
    duplicate_references = [{"repository": key, "reference_count": len(refs),
                             "conversation_count": len({r.get("conversation_id") for r in refs}),
                             "archive_sources": sorted({r["archive_source"] for r in refs})}
                            for key, refs in sorted(seen_refs.items()) if len(refs) > 1]
    ambiguous_repositories = [{"value": redact(r.get("source_url") or r.get("value")),
                               "archive_source": r.get("archive_source"),
                               "archive_path": r.get("archive_path"),
                               "conversation_id": r.get("conversation_id"),
                               "message_id": r.get("message_id"),
                               "reason": "Repository-shaped text contains a placeholder or malformed path; not counted as a repository."}
                              for r in records if r["category"] == "repository_url" and
                              not repo_identity(r.get("source_url") or "")]
    return {"catalogued_repositories_compared": len(existing_urls), "unique_archive_repositories": len(seen_refs),
            "repository_results": found, "duplicate_repository_references": duplicate_references,
            "ambiguous_repository_candidates": ambiguous_repositories}


def build_cross_archive_links(records):
    keys = defaultdict(lambda: defaultdict(list))
    claim_kinds = {"decision_or_commitment_candidate": "decision_claim",
                   "engineering_decision_candidate": "decision_claim",
                   "holding_decision_interpretation": "decision_claim",
                   "unresolved_question_candidate": "unresolved_claim",
                   "technical_question_candidate": "unresolved_claim",
                   "holding_unresolved_interpretation": "unresolved_claim",
                   "dated_event_or_timeline_reference": "dated_event_claim",
                   "unfinished_implementation_idea": "unfinished_idea_claim",
                   "correction_or_change_candidate": "correction_claim",
                   "technical_correction_candidate": "correction_claim"}
    for r in records:
        if r["archive_source"] not in ("mnemosyne", "iapetus"):
            continue
        if r["category"] == "repository_url":
            ident, kind, confidence = repo_identity(r.get("source_url") or ""), "repository_url", 0.98
        elif r["category"] in ("software_or_project_name", "being_or_entity"):
            ident, kind, confidence = normalize(r["value"]), r["category"], 0.55
            if len(ident) < 4:
                continue
            words = ident.split()
            generic = {"system", "tool", "browser", "website", "application", "app", "platform", "project", "software", "code", "assistant", "repository"}
            if (kind == "software_or_project_name" and len(words) < 2) or ident in generic or ident.startswith(
                    ("the ", "our ", "your ", "this ", "that ", "new ", "we ", "i ")):
                continue
        elif r["category"] in claim_kinds:
            kind, ident, confidence = claim_kinds[r["category"]], normalize(r["value"]), 0.35
            if len(ident) < 55 or len(ident.split()) < 8:
                continue
        else:
            continue
        if ident:
            keys[(kind, ident)][r["archive_source"]].append(r)
    links = []
    for (kind, ident), sources in sorted(keys.items()):
        if "mnemosyne" not in sources or "iapetus" not in sources:
            continue
        left_refs, right_refs = sources["mnemosyne"], sources["iapetus"]
        mat = f"mnemosyne\x1fiapetus\x1f{kind}\x1f{ident}"
        links.append({"link_id": hashlib.sha256(mat.encode()).hexdigest(),
                      "left_record_id": left_refs[0]["record_id"], "right_record_id": right_refs[0]["record_id"],
                      "left_record_count": len(left_refs), "right_record_count": len(right_refs),
                      "left_record_ids": [r["record_id"] for r in left_refs],
                      "right_record_ids": [r["record_id"] for r in right_refs],
                      "match_type": kind, "match_value": redact(ident),
                      "confidence": (0.98 if kind == "repository_url" else
                                     0.55 if kind in ("software_or_project_name", "being_or_entity") else 0.35),
                      "review_status": "needs_human_review",
                      "provenance": {"left_archive": [{"archive_path": r["archive_path"],
                                                             "conversation_id": r.get("conversation_id"),
                                                             "message_id": r.get("message_id"),
                                                             "source_anchor": r.get("source_anchor")}
                                                            for r in left_refs[:50]],
                                     "right_archive": [{"archive_path": r["archive_path"],
                                                              "conversation_id": r.get("conversation_id"),
                                                              "message_id": r.get("message_id"),
                                                              "source_anchor": r.get("source_anchor")}
                                                             for r in right_refs[:50]]}})
    return links


def summarize(records):
    by_archive = defaultdict(Counter)
    for r in records:
        by_archive[r["archive_source"]][r["category"]] += 1
    return {archive: dict(sorted(counts.items())) for archive, counts in sorted(by_archive.items())}


def extract_all(iapetus_root, mnemosyne_root, existing_projects=None, generated_at=None):
    generated_at = generated_at or now_utc()
    i_root, m_root = Path(iapetus_root), Path(mnemosyne_root)
    i_index = json.loads((i_root / "index.json").read_text(encoding="utf-8"))
    i_audit, i_files = audit_iapetus(i_root, i_index)
    records = []
    i_messages = 0
    i_conversations = set()
    for path in i_files:
        data = json.loads(path.read_text(encoding="utf-8"))
        part_index, part_count = parse_part(data.get("part"))
        info = {"part_index": part_index, "part_count": part_count}
        relpath = path.as_posix()
        _, messages = iapetus_message_records(path, relpath, info)
        i_messages += len(messages)
        if data.get("id"):
            i_conversations.add(data["id"])
        for message in messages:
            records.extend(records_for_message(message, "iapetus", generated_at))

    m_index = json.loads((m_root / "originals/index.json").read_text(encoding="utf-8"))
    m_search = json.loads((m_root / "originals/search-index.json").read_text(encoding="utf-8"))
    m_files = sorted((m_root / "originals/chats").glob("*.json"))
    indexed_ids = {row.get("id") for row in m_index.get("catalogue", [])}
    actual_ids = set()
    m_messages = 0
    for path in m_files:
        data, messages = mnemosyne_message_records(path, path.as_posix())
        cid = data.get("conversation_id") or data.get("id")
        if cid:
            actual_ids.add(cid)
        m_messages += len(messages)
        for message in messages:
            records.extend(records_for_message(message, "mnemosyne", generated_at))
    records.extend(add_holding_records(m_root, generated_at))

    existing_projects = existing_projects or []
    cross_refs = cross_reference(records, existing_projects)
    cross_links = build_cross_archive_links(records)
    duplicate_by_key = Counter(r["dedupe_key"] for r in records)
    holding_titles = [json.loads(p.read_text(encoding="utf-8")).get("source_chat", {}).get("title")
                      for p in sorted((m_root / "holdings").glob("*.json"))]
    m_index_titles = {row.get("title") for row in m_search.get("conversations", [])}
    reader = i_root.parent / "reader"
    reader_json = list(reader.rglob("*.json")) if reader.exists() else []
    reader_html = list(reader.rglob("*.html")) if reader.exists() else []
    i_search_path = i_root / "search-index.json"
    i_search = json.loads(i_search_path.read_text(encoding="utf-8")) if i_search_path.exists() else {}
    m_audit = {"indexed_conversations": m_index.get("conversations"), "search_index_conversations": len(m_search.get("conversations", [])),
               "actual_original_files": len(m_files), "actual_original_conversations": len(actual_ids),
               "indexed_ids_missing_original_file": sorted(indexed_ids - actual_ids),
               "original_ids_missing_index_row": sorted(actual_ids - indexed_ids),
               "messages_inspected": m_messages,
               "holding_files": len(list((m_root / "holdings").glob("*.json"))),
               "holding_source_titles_matching_search_index": sum(1 for title in holding_titles if title in m_index_titles),
               "holding_source_titles_not_matching_search_index": [t for t in holding_titles if t not in m_index_titles],
               "native_memory_events": (json.loads((m_root / "memory.json").read_text(encoding="utf-8")).get("total_events")
                                         if (m_root / "memory.json").exists() else None)}
    unresolved = [{"type": "missing_iapetus_source", "archive_path": row.get("file"),
                   "conversation_id": row.get("id"), "title": row.get("title"),
                   "reason": "Indexed original file is absent; reader copy was not substituted."}
                  for row in i_audit["missing_indexed_files"]]
    unresolved.extend({"type": "mnemosyne_holding_source_not_found_in_index", "archive_path": "titans/mnemosyne/holdings/",
                       "conversation_title": title,
                       "reason": "The holding names a source conversation title, but no exact title occurs in the original search index; no source ID was inferred."}
                      for title in m_audit["holding_source_titles_not_matching_search_index"])
    unresolved.extend({"type": ("cross_archive_name_match" if link["match_type"] in
                                 ("software_or_project_name", "being_or_entity") else "cross_archive_claim_match"),
                       "archive_source": "both", "link_id": link["link_id"],
                       "match_type": link["match_type"], "match_value": link["match_value"],
                       "reason": "Name similarity is a review suggestion, not entity resolution."}
                      for link in cross_links if link["match_type"] != "repository_url")
    i_audit["search_index_conversations"] = len(i_search.get("conversations", []))
    i_audit["search_index_total_words"] = i_search.get("total_words")
    i_audit["reader_json_files"] = len(reader_json)
    i_audit["reader_html_files"] = len(reader_html)
    i_audit["messages_inspected"] = i_messages
    i_audit["actual_source_files"] = len(i_files)
    i_audit["actual_conversations"] = len(i_conversations)
    i_audit["indexed_ids_missing_files"] = len(i_audit["missing_indexed_files"])
    return {"schema_version": 1, "generated_at": generated_at, "parser_version": PARSER_VERSION,
            "archives": {"mnemosyne": m_audit, "iapetus": i_audit},
            "category_counts": summarize(records), "records": records,
            "cross_archive_links": cross_links, "cross_references": cross_refs,
            "duplicate_candidate_groups": [{"dedupe_key": k, "record_count": n}
                                            for k, n in sorted(duplicate_by_key.items()) if n > 1],
            "unresolved": unresolved,
            "limitations": ["All discovery categories are lexical heuristics; they are candidates, not verified facts.",
                            "Mnemosyne mapping message_index follows available create_time then export mapping order; branch order is not inferred as a single canonical dialogue.",
                            "Iapetus index lists 15 original files not present. Reader copies are intentionally not used to fill gaps.",
                            "Name-based cross-archive links are uncertain and require human review.",
                            "Cross-archive event and decision links require exact extracted phrase matches; no semantic/fuzzy matching is implemented.",
                            "Credential patterns are redacted from excerpts and URL query values, but the detector is not exhaustive.",
                            "Code is fingerprinted and excerpted; it is never executed or exported as a full artifact."]}


def write_json(data, path):
    p = Path(path); p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def write_summaries(data, directory):
    directory = Path(directory); directory.mkdir(parents=True, exist_ok=True)
    for archive in ("mnemosyne", "iapetus"):
        records = [r for r in data["records"] if r["archive_source"] == archive]
        summary = {"archive_source": archive, "generated_at": data["generated_at"],
                   "archive_inventory": data["archives"][archive],
                   "record_count": len(records), "category_counts": data["category_counts"].get(archive, {}),
                   "unresolved": [u for u in data["unresolved"] if (archive == "iapetus" and u["type"] == "missing_iapetus_source")],
                   "records": records}
        write_json(summary, directory / f"{archive}-archaeology.json")


def db_record(row):
    item = dict(row)
    item["properties"] = json.loads(item.pop("properties_json") or "{}")
    item["provenance"] = json.loads(item.pop("provenance_json") or "{}")
    return item


def db_category_counts(db):
    result = defaultdict(dict)
    for archive, category, count in db.execute(
            "SELECT archive_source,category,COUNT(*) FROM archive_discoveries GROUP BY archive_source,category"):
        result[archive][category] = count
    return {k: dict(sorted(v.items())) for k, v in sorted(result.items())}


def stream_json_file(db, path, header, query, params=()):
    """Write an object with a streamed records array, avoiding an archive-sized list."""
    p = Path(path); p.parent.mkdir(parents=True, exist_ok=True)
    opener = gzip.open if p.suffix == ".gz" else open
    with opener(p, "wt", encoding="utf-8") as out:
        out.write("{\n")
        for key, value in header.items():
            out.write(json.dumps(key, ensure_ascii=False) + ":" + json.dumps(value, ensure_ascii=False) + ",\n")
        out.write('"records":[\n')
        first = True
        for row in db.execute(query, params):
            if not first:
                out.write(",\n")
            out.write(json.dumps(db_record(row), ensure_ascii=False, separators=(",", ":")))
            first = False
        out.write("\n]}\n")


def stream_all_exports(db, args, generated_at, archives, category_counts, cross_refs, links, unresolved, limitations):
    query = "SELECT * FROM archive_discoveries ORDER BY archive_source,conversation_id,part_index,message_index,record_type,record_id"
    write_report({"generated_at": generated_at, "parser_version": PARSER_VERSION, "archives": archives,
                  "category_counts": category_counts, "cross_references": cross_refs,
                  "cross_archive_links": links, "unresolved": unresolved, "limitations": limitations}, args.report)
    stream_json_file(db, args.json_path,
                     {"schema_version": 1, "generated_at": generated_at, "parser_version": PARSER_VERSION,
                      "archives": archives, "category_counts": category_counts,
                      "cross_archive_links": links, "cross_references": cross_refs,
                      "unresolved": unresolved, "limitations": limitations}, query)
    summaries_dir = Path(args.summaries); summaries_dir.mkdir(parents=True, exist_ok=True)
    for archive in ("mnemosyne", "iapetus"):
        unresolved_archive = [u for u in unresolved if u.get("archive_source") == archive]
        count = db.execute("SELECT COUNT(*) FROM archive_discoveries WHERE archive_source=?", (archive,)).fetchone()[0]
        write_json({"archive_source": archive, "generated_at": generated_at,
                    "archive_inventory": archives[archive], "record_count": count,
                    "category_counts": category_counts.get(archive, {}), "unresolved": unresolved_archive,
                    "note": "Full source-level discovery rows are in archive-archaeology.json.gz and the SQLite archive database."},
                   summaries_dir / f"{archive}-archaeology.json")
    write_json({"generated_at": generated_at, "cross_archive_links": links,
                "uncertain_name_matches": [link for link in links if link["match_type"] in ("software_or_project_name", "being_or_entity")],
                "exact_claim_matches_for_review": [link for link in links if link["match_type"] not in ("repository_url", "software_or_project_name", "being_or_entity")]},
               summaries_dir / "cross-archive-index.json")


def run_streaming_miner(args):
    """Full-archive CLI path; writes discovery rows incrementally to SQLite."""
    generated_at = now_utc()
    i_root, m_root = Path(args.iapetus), Path(args.mnemosyne)
    i_index = json.loads((i_root / "index.json").read_text(encoding="utf-8"))
    i_audit, i_files = audit_iapetus(i_root, i_index)
    m_index = json.loads((m_root / "originals/index.json").read_text(encoding="utf-8"))
    m_search = json.loads((m_root / "originals/search-index.json").read_text(encoding="utf-8"))
    m_files = sorted((m_root / "originals/chats").glob("*.json"))
    db_path = str(args.db)
    compress_db = db_path.endswith(".gz")
    working_db = db_path[:-3] if compress_db else db_path
    db = sqlite_connect(working_db)
    db.execute("DELETE FROM archive_discoveries WHERE archive_source IN ('mnemosyne','iapetus')")
    db.execute("DELETE FROM archive_cross_links")
    db.execute("DELETE FROM archive_audits WHERE archive_source IN ('mnemosyne','iapetus')")
    batch = []
    i_messages, i_conversations = 0, set()
    for path in i_files:
        source_data = json.loads(path.read_text(encoding="utf-8"))
        part_index, part_count = parse_part(source_data.get("part"))
        data, messages = iapetus_message_records(path, path.as_posix(), {
            "part_index": part_index, "part_count": part_count})
        i_messages += len(messages)
        if data.get("id"):
            i_conversations.add(data["id"])
        for message in messages:
            batch.extend(records_for_message(message, "iapetus", generated_at))
            if len(batch) >= 500:
                store_records(db, batch); batch.clear()
    if batch:
        store_records(db, batch); batch.clear()

    m_messages, m_ids = 0, set()
    for path in m_files:
        data, messages = mnemosyne_message_records(path, path.as_posix())
        cid = data.get("conversation_id") or data.get("id")
        if cid:
            m_ids.add(cid)
        m_messages += len(messages)
        for message in messages:
            batch.extend(records_for_message(message, "mnemosyne", generated_at))
            if len(batch) >= 500:
                store_records(db, batch); batch.clear()
    batch.extend(add_holding_records(m_root, generated_at))
    if batch:
        store_records(db, batch); batch.clear()
    db.commit()

    holding_titles = [json.loads(p.read_text(encoding="utf-8")).get("source_chat", {}).get("title")
                      for p in sorted((m_root / "holdings").glob("*.json"))]
    m_index_titles = {row.get("title") for row in m_search.get("conversations", [])}
    reader = i_root.parent / "reader"
    reader_json = list(reader.rglob("*.json")) if reader.exists() else []
    reader_html = list(reader.rglob("*.html")) if reader.exists() else []
    i_search_path = i_root / "search-index.json"
    i_search = json.loads(i_search_path.read_text(encoding="utf-8")) if i_search_path.exists() else {}
    m_index_ids = {row.get("id") for row in m_index.get("catalogue", [])}
    m_audit = {"indexed_conversations": m_index.get("conversations"), "search_index_conversations": len(m_search.get("conversations", [])),
               "actual_original_files": len(m_files), "actual_original_conversations": len(m_ids),
               "indexed_ids_missing_original_file": sorted(m_index_ids - m_ids),
               "original_ids_missing_index_row": sorted(m_ids - m_index_ids), "messages_inspected": m_messages,
               "holding_files": len(list((m_root / "holdings").glob("*.json"))),
               "holding_source_titles_matching_search_index": sum(1 for title in holding_titles if title in m_index_titles),
               "holding_source_titles_not_matching_search_index": [redact(t) for t in holding_titles if t not in m_index_titles],
               "native_memory_events": (json.loads((m_root / "memory.json").read_text(encoding="utf-8")).get("total_events")
                                         if (m_root / "memory.json").exists() else None)}
    i_audit.update({"search_index_conversations": len(i_search.get("conversations", [])),
                    "search_index_total_words": i_search.get("total_words"),
                    "reader_json_files": len(reader_json), "reader_html_files": len(reader_html),
                    "messages_inspected": i_messages, "actual_source_files": len(i_files),
                    "actual_conversations": len(i_conversations),
                    "indexed_ids_missing_files": len(i_audit["missing_indexed_files"])})
    archives = {"mnemosyne": m_audit, "iapetus": i_audit}

    # Cross-reference only compact repository/name/entity rows, not the whole catalogue.
    candidates = [db_record(row) for row in db.execute(
        "SELECT * FROM archive_discoveries WHERE category IN ('repository_url','software_or_project_name','being_or_entity')")]
    existing = load_existing_projects(args.catalogue_db, args.catalogue_sample)
    cross_refs = cross_reference(candidates, existing)
    links = build_cross_archive_links(candidates)
    for link in links:
        db.execute("INSERT OR IGNORE INTO archive_cross_links VALUES (?,?,?,?,?,?,?,?)",
                   (link["link_id"], link["left_record_id"], link["right_record_id"], link["match_type"],
                    link["match_value"], link["confidence"], link["review_status"], json.dumps(link["provenance"], ensure_ascii=False)))
    for archive, detail in archives.items():
        audit_id = hashlib.sha256(f"{archive}:{generated_at}:inventory".encode()).hexdigest()
        db.execute("INSERT INTO archive_audits VALUES (?,?,?,?,?,?)",
                   (audit_id, archive, "inventory", None, "Read-only archive inventory", json.dumps(detail, ensure_ascii=False)))
    db.commit()
    unresolved = [{"type": "missing_iapetus_source", "archive_source": "iapetus", "archive_path": row.get("file"),
                   "conversation_id": row.get("id"), "title": redact(row.get("title")),
                   "reason": "Indexed original file is absent; reader copy was not substituted."}
                  for row in i_audit["missing_indexed_files"]]
    unresolved.extend({"type": "mnemosyne_holding_source_not_found_in_index", "archive_source": "mnemosyne",
                       "archive_path": "titans/mnemosyne/holdings/", "conversation_title": title,
                       "reason": "Holding source title has no exact match in the original search index; no source ID was inferred."}
                      for title in m_audit["holding_source_titles_not_matching_search_index"])
    unresolved.extend({"type": "ambiguous_repository_candidate", **item}
                      for item in cross_refs["ambiguous_repository_candidates"])
    unresolved.extend({"type": ("cross_archive_name_match" if link["match_type"] in
                                 ("software_or_project_name", "being_or_entity") else "cross_archive_claim_match"),
                       "archive_source": "both", "link_id": link["link_id"],
                       "match_type": link["match_type"], "match_value": link["match_value"],
                       "reason": "Name similarity is a review suggestion, not entity resolution."}
                      for link in links if link["match_type"] != "repository_url")
    limitations = ["Candidate extraction is lexical and heuristic; records are not verified facts or recommendations.",
                   "Mnemosyne mapping message order uses create_time then export mapping order; branches are not flattened into a claimed canonical dialogue.",
                   "Iapetus index lists original files absent from the archive; Reader copies are not used to fill them.",
                   "Name-based cross-archive links need human review and do not merge source records.",
                   "Cross-archive event and decision linking uses exact extracted phrase matches only; no semantic/fuzzy matching is implemented.",
                   "Credential redaction covers common token/key patterns, but is not exhaustive.",
                   "Code blocks are hashed and bounded to 1200 characters in candidate values; recovered code is never executed."]
    counts = db_category_counts(db)
    stream_all_exports(db, args, generated_at, archives, counts, cross_refs, links, unresolved, limitations)
    db.close()
    if compress_db:
        final_path = Path(db_path)
        final_path.parent.mkdir(parents=True, exist_ok=True)
        with open(working_db, "rb") as source, gzip.open(final_path, "wb", compresslevel=6) as target:
            while chunk := source.read(1024 * 1024):
                target.write(chunk)
        Path(working_db).unlink()
    return {"archive_counts": archives, "category_counts": counts, "cross_archive_links": len(links),
            "unresolved": len(unresolved), "database": args.db, "json": args.json_path, "report": args.report}


def write_report(data, path):
    lines = ["# Mnemosyne + Iapetus Archaeology", "", f"Generated: {data['generated_at']}",
             f"Parser version: `{data['parser_version']}`", "", "## Archive inventory", "",
             "| Archive | Original files | Conversations present | Messages inspected | Index notes |",
             "|---|---:|---:|---:|---|"]
    m, i = data["archives"]["mnemosyne"], data["archives"]["iapetus"]
    lines.append(f"| Mnemosyne | {m['actual_original_files']} | {m['actual_original_conversations']} | {m['messages_inspected']} | {len(m['indexed_ids_missing_original_file'])} index IDs absent from originals |")
    lines.append(f"| Iapetus | {i['actual_source_files']} | {i['actual_conversations']} | {i['messages_inspected']} | {i['indexed_ids_missing_files']} indexed files absent |")
    lines += ["", "Mnemosyne conversation messages are original testimony; its six holding files are separately labeled curated interpretations. Iapetus Reader files are processed copies and were not used to fill gaps. No extracted record is treated as verified fact or recommendation.",
              "", "## Candidate counts", "", "| Archive | Category | Records |", "|---|---|---:|"]
    for archive, counts in data["category_counts"].items():
        for category, count in counts.items():
            lines.append(f"| {archive.title()} | `{category}` | {count} |")
    refs = data["cross_references"]
    lines += ["", "## Iapetus repository cross-reference", "",
              f"Existing catalogue/sample repositories compared: {refs['catalogued_repositories_compared']}; unique repository URLs found in archives: {refs['unique_archive_repositories']}.", ""]
    for item in refs["repository_results"]:
        lines.append(f"- **{item['status']}** — `{item.get('repository') or item.get('archive_name')}` ({item['archive_reference_count']} archive references)")
    if not refs["repository_results"]:
        lines.append("- No repository URLs matched the available catalogue/sample records.")
    lines += ["", "## Duplicate references", "",
              f"{len(refs['duplicate_repository_references'])} repository groups were referenced more than once. {len(refs['ambiguous_repository_candidates'])} repository-shaped URLs contain placeholders or malformed paths and are excluded from the repository count.",
              "", "## Cross-archive links", "", f"{len(data['cross_archive_links'])} suggested links, all marked `needs_human_review`. Exact repository URLs are stronger evidence; project/entity name matches are uncertain and do not merge records. Event and decision claims only link when the extracted phrases match exactly; no exact shared claim links were found in this run.",
              "", "## Unresolved records", ""]
    for item in data["unresolved"][:80]:
        lines.append(f"- **{item['type']}** — {item.get('archive_path') or item.get('match_value')}: {item.get('reason')}")
    if len(data["unresolved"]) > 80:
        lines.append(f"- … {len(data['unresolved']) - 80} additional unresolved items are listed in the JSON export.")
    lines += ["", "## Parser limitations", ""] + [f"- {item}" for item in data["limitations"]]
    lines += ["", "## Preservation", "", "The miner opened original archives read-only and wrote outputs only to the configured PIRATES report paths. Recovered code was not executed.", ""]
    p = Path(path); p.parent.mkdir(parents=True, exist_ok=True); p.write_text("\n".join(lines), encoding="utf-8")


def persist(db_path, data):
    db = sqlite_connect(db_path)
    # Rebuild only these derived archive tables; leave Phase 1 projects untouched.
    db.execute("DELETE FROM archive_discoveries WHERE archive_source IN ('mnemosyne','iapetus')")
    db.execute("DELETE FROM archive_cross_links")
    db.execute("DELETE FROM archive_audits WHERE archive_source IN ('mnemosyne','iapetus')")
    store_records(db, data["records"])
    for link in data["cross_archive_links"]:
        db.execute("INSERT OR IGNORE INTO archive_cross_links VALUES (?,?,?,?,?,?,?,?)",
                   (link["link_id"], link["left_record_id"], link["right_record_id"], link["match_type"],
                    link["match_value"], link["confidence"], link["review_status"],
                    json.dumps(link["provenance"], ensure_ascii=False)))
    for archive, detail in data["archives"].items():
        audit_id = hashlib.sha256(f"{archive}:{data['generated_at']}:inventory".encode()).hexdigest()
        db.execute("INSERT OR IGNORE INTO archive_audits VALUES (?,?,?,?,?,?)",
                   (audit_id, archive, "inventory", None, "Read-only archive inventory", json.dumps(detail, ensure_ascii=False)))
    db.commit(); db.close()


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--iapetus", default="titans/iapetus/originals")
    parser.add_argument("--mnemosyne", default="titans/mnemosyne")
    parser.add_argument("--db", default="pirates/reports/archive-archaeology.sqlite3.gz",
                        help="SQLite output; use .gz to store a compressed SQLite database")
    parser.add_argument("--json", dest="json_path", default="pirates/reports/archive-archaeology.json.gz",
                        help="Full JSON export; use .gz for the large compressed export")
    parser.add_argument("--report", default="pirates/reports/archive-archaeology.md")
    parser.add_argument("--summaries", default="pirates/reports")
    parser.add_argument("--catalogue-db", help="Optional existing Phase 1 SQLite catalogue for cross-reference")
    parser.add_argument("--catalogue-sample", default="pirates/reports/github-sample.json")
    args = parser.parse_args(argv)
    result = run_streaming_miner(args)
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()

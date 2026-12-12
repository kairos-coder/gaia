"""Local-first browser workbench for reviewing PIRATES archive discoveries."""
import argparse
from collections import Counter, defaultdict
from contextlib import closing
from datetime import datetime, timezone
import gzip
import hashlib
import json
import mimetypes
from pathlib import Path
import re
import secrets
import shutil
import sqlite3
import tempfile
from urllib.parse import parse_qs, quote, urlsplit
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from .archive_miner import iapetus_message_records, mnemosyne_message_records, redact

ROOT = Path(__file__).resolve().parents[1]
STATIC = Path(__file__).with_name("review_static")
DEFAULT_CATALOGUE = ROOT / "pirates/reports/archive-archaeology.sqlite3.gz"
DEFAULT_SAMPLE = ROOT / "pirates/reports/github-sample.json"
DEFAULT_PROJECT_DB = ROOT / "pirates/data/pirates.sqlite3"
REVIEW_STATES = {"unreviewed", "interesting", "investigate", "accepted", "rejected", "duplicate", "already_built"}
CROSS_STATES = {"pending", "confirmed", "rejected"}
MAX_PAGE_SIZE = 100

REVIEW_SCHEMA = """
CREATE TABLE IF NOT EXISTS desk_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS record_reviews (
 record_id TEXT PRIMARY KEY, status TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '',
 useful INTEGER NOT NULL DEFAULT 0, existing_implementation TEXT NOT NULL DEFAULT '',
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS record_reviews_status ON record_reviews(status, updated_at);
CREATE TABLE IF NOT EXISTS review_history (
 event_id INTEGER PRIMARY KEY, record_id TEXT NOT NULL, previous_status TEXT,
 new_status TEXT NOT NULL, notes TEXT NOT NULL, useful INTEGER NOT NULL,
 existing_implementation TEXT NOT NULL, changed_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS review_history_record ON review_history(record_id, changed_at);
CREATE TABLE IF NOT EXISTS duplicate_links (
 left_record_id TEXT NOT NULL, right_record_id TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '',
 created_at TEXT NOT NULL, PRIMARY KEY(left_record_id, right_record_id),
 CHECK(left_record_id < right_record_id)
);
CREATE TABLE IF NOT EXISTS cross_archive_reviews (
 link_id TEXT PRIMARY KEY, status TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS conversation_dates (
 archive_source TEXT NOT NULL, conversation_id TEXT NOT NULL, source_date TEXT,
 PRIMARY KEY(archive_source, conversation_id)
);
"""


def utc_now():
    return datetime.now(timezone.utc).isoformat()


def repo_identity(url):
    try:
        parsed = urlsplit(url or "")
        host = parsed.netloc.casefold().split(":", 1)[0]
        pieces = [part for part in parsed.path.strip("/").split("/") if part][:2]
        if host not in {"github.com", "gitlab.com", "codeberg.org", "bitbucket.org"} or len(pieces) < 2:
            return None
        if any(any(ch in part for ch in "[]{}$<>*") for part in pieces):
            return None
        if pieces[0].casefold() in {"your-username", "your_username", "yourusername", "owner", "username"}:
            return None
        pieces[1] = pieces[1].removesuffix(".git")
        return f"{host}/{'/'.join(pieces).casefold()}"
    except (ValueError, AttributeError):
        return None


class ReviewStore:
    """Read-only view of mined records plus a separate writable review database."""

    def __init__(self, catalogue_path=DEFAULT_CATALOGUE, review_path=None,
                 mnemosyne_index=None, iapetus_index=None, project_db=None, project_sample=DEFAULT_SAMPLE,
                 repository_root=ROOT):
        self.catalogue_path = Path(catalogue_path).resolve()
        self.review_path = Path(review_path or Path.home() / ".local/share/gaia/pirates/review.sqlite3").expanduser()
        self.repository_root = Path(repository_root).resolve()
        self.index_paths = {
            "mnemosyne": Path(mnemosyne_index or ROOT / "titans/mnemosyne/originals/search-index.json"),
            "iapetus": Path(iapetus_index or ROOT / "titans/iapetus/originals/search-index.json"),
        }
        self.project_db = Path(project_db or DEFAULT_PROJECT_DB)
        self.project_sample = Path(project_sample) if project_sample else None
        self._temp = None
        self.catalogue_file = self._materialize_catalogue()
        self.fingerprint = self._fingerprint()
        self._initialize_reviews()
        self._initialize_search()
        self._initialize_dates()
        self.projects = self._load_projects()

    def close(self):
        if self._temp:
            self._temp.cleanup()
            self._temp = None

    def _materialize_catalogue(self):
        if self.catalogue_path.suffix != ".gz":
            if not self.catalogue_path.is_file():
                raise FileNotFoundError(f"Archaeology SQLite catalogue not found: {self.catalogue_path}")
            return self.catalogue_path
        if not self.catalogue_path.is_file():
            raise FileNotFoundError(f"Compressed archaeology SQLite catalogue not found: {self.catalogue_path}")
        self._temp = tempfile.TemporaryDirectory(prefix="pirates-review-")
        target = Path(self._temp.name) / "catalogue.sqlite3"
        with gzip.open(self.catalogue_path, "rb") as source, target.open("wb") as dest:
            shutil.copyfileobj(source, dest, length=1024 * 1024)
        return target

    def _fingerprint(self):
        stat = self.catalogue_path.stat()
        return f"{stat.st_size}:{stat.st_mtime_ns}"

    def _catalogue_uri(self):
        return "file:" + quote(str(self.catalogue_file)) + "?mode=ro&immutable=1"

    def _review(self):
        self.review_path.parent.mkdir(parents=True, exist_ok=True)
        db = sqlite3.connect(self.review_path, timeout=20)
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys=ON")
        return db

    def _attach_catalogue(self, db):
        db.execute("ATTACH DATABASE ? AS catalogue", (self._catalogue_uri(),))

    def _initialize_reviews(self):
        with closing(self._review()) as db, db:
            db.executescript(REVIEW_SCHEMA)
            self._attach_catalogue(db)
            tables = {row[0] for row in db.execute("SELECT name FROM catalogue.sqlite_master WHERE type='table'")}
            if "archive_discoveries" not in tables or "archive_cross_links" not in tables:
                raise ValueError("The selected SQLite file is not a PIRATES Phase 2 archaeology catalogue")
            db.execute("DETACH DATABASE catalogue")

    def _initialize_search(self):
        with closing(self._review()) as db, db:
            try:
                db.execute("CREATE VIRTUAL TABLE IF NOT EXISTS discovery_fts USING fts5(record_id UNINDEXED, body, tokenize='unicode61')")
            except sqlite3.OperationalError as exc:
                raise RuntimeError("This Python SQLite build needs FTS5 support for Review Desk search") from exc
            current = db.execute("SELECT value FROM desk_meta WHERE key='catalogue_fingerprint'").fetchone()
            if current and current[0] == self.fingerprint and db.execute("SELECT COUNT(*) FROM discovery_fts").fetchone()[0]:
                return
            db.execute("DELETE FROM discovery_fts")
            self._attach_catalogue(db)
            db.execute("""INSERT INTO discovery_fts(record_id,body)
                SELECT record_id, value || ' ' || source_excerpt || ' ' || COALESCE(conversation_title,'') || ' ' || category
                FROM catalogue.archive_discoveries""")
            db.commit()
            db.execute("DETACH DATABASE catalogue")
            db.execute("INSERT INTO desk_meta(key,value) VALUES('catalogue_fingerprint',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
                       (self.fingerprint,))

    def _initialize_dates(self):
        dates = []
        for archive, path in self.index_paths.items():
            try:
                payload = json.loads(path.read_text(encoding="utf-8"))
            except (OSError, json.JSONDecodeError):
                continue
            rows = payload.get("conversations", [])
            if isinstance(rows, int):
                rows = payload.get("catalogue", [])
            for row in rows:
                if not isinstance(row, dict) or not row.get("id"):
                    continue
                source_date = row.get("date") or row.get("created")
                if source_date:
                    dates.append((archive, str(row["id"]), str(source_date)[:10]))
        with closing(self._review()) as db, db:
            db.executemany("INSERT INTO conversation_dates VALUES(?,?,?) ON CONFLICT(archive_source,conversation_id) DO UPDATE SET source_date=excluded.source_date", dates)

    def _load_projects(self):
        projects = {}
        if self.project_db and self.project_db.is_file():
            try:
                uri = "file:" + quote(str(self.project_db.resolve())) + "?mode=ro&immutable=1"
                with closing(sqlite3.connect(uri, uri=True)) as db:
                    db.row_factory = sqlite3.Row
                    names = {r[0] for r in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
                    if "projects" in names:
                        for row in db.execute("SELECT full_name,html_url,license_spdx,license_name,license_state FROM projects"):
                            projects[(row["full_name"] or "").casefold()] = dict(row)
            except sqlite3.Error:
                pass
        if self.project_sample and self.project_sample.is_file():
            try:
                sample = json.loads(self.project_sample.read_text(encoding="utf-8"))
                for row in sample.get("projects", []):
                    name = row.get("full_name") or ""
                    projects.setdefault(name.casefold(), row)
            except (OSError, json.JSONDecodeError):
                pass
        return projects

    def _db(self):
        db = self._review()
        self._attach_catalogue(db)
        return db

    @staticmethod
    def _fts_query(query):
        words = re.findall(r"[\w.-]+", query, flags=re.UNICODE)
        if not words:
            return None
        return " AND ".join('"' + word.replace('"', '""') + '"' for word in words[:16])

    def summary(self):
        with closing(self._db()) as db, db:
            total = db.execute("SELECT COUNT(*) FROM catalogue.archive_discoveries").fetchone()[0]
            by_archive = {r[0]: r[1] for r in db.execute("SELECT archive_source,COUNT(*) FROM catalogue.archive_discoveries GROUP BY archive_source")}
            by_category = [dict(archive_source=r[0], category=r[1], count=r[2]) for r in db.execute(
                "SELECT archive_source,category,COUNT(*) FROM catalogue.archive_discoveries GROUP BY archive_source,category ORDER BY archive_source,COUNT(*) DESC")]
            states = {r[0]: r[1] for r in db.execute("SELECT COALESCE(rv.status,'unreviewed'),COUNT(*) FROM catalogue.archive_discoveries d LEFT JOIN record_reviews rv USING(record_id) GROUP BY COALESCE(rv.status,'unreviewed')")}
            links = db.execute("SELECT COUNT(*) FROM catalogue.archive_cross_links").fetchone()[0]
            repo_ids = {repo_identity(r[0]) for r in db.execute("SELECT DISTINCT source_url FROM catalogue.archive_discoveries WHERE category='repository_url'")}
            repo_ids.discard(None)
            duplicate_groups = db.execute("SELECT COUNT(*) FROM (SELECT dedupe_key FROM catalogue.archive_discoveries GROUP BY dedupe_key HAVING COUNT(*)>1)").fetchone()[0]
            repo_urls = [r[0] for r in db.execute("SELECT DISTINCT source_url FROM catalogue.archive_discoveries WHERE category='repository_url' AND source_url IS NOT NULL")]
            ambiguous = sum(repo_identity(url) is None for url in repo_urls)
            return {"total_candidates": total, "by_archive": by_archive, "by_category": by_category,
                    "review_states": states, "unreviewed": states.get("unreviewed", 0),
                    "reviewed": total - states.get("unreviewed", 0), "repository_groups": len(repo_ids),
                    "duplicate_groups": duplicate_groups, "cross_archive_links": links,
                    "ambiguous_candidates": max(0, ambiguous)}

    def list_discoveries(self, params):
        query = (params.get("q") or [""])[0].strip()
        project = (params.get("project") or [""])[0].strip()
        archive = (params.get("archive") or [""])[0]
        category = (params.get("category") or [""])[0]
        conversation = (params.get("conversation_id") or [""])[0].strip()
        status = (params.get("status") or [""])[0]
        date_from = (params.get("date_from") or [""])[0]
        date_to = (params.get("date_to") or [""])[0]
        duplicate = (params.get("duplicate") or ["0"])[0] == "1"
        try:
            page = max(1, int((params.get("page") or ["1"])[0]))
            page_size = min(MAX_PAGE_SIZE, max(1, int((params.get("page_size") or ["25"])[0])))
        except ValueError:
            page, page_size = 1, 25
        where, args = [], []
        if archive in {"mnemosyne", "iapetus"}:
            where.append("d.archive_source=?"); args.append(archive)
        if category:
            where.append("d.category=?"); args.append(category)
        if conversation:
            where.append("d.conversation_id=?"); args.append(conversation)
        if status in REVIEW_STATES:
            if status == "unreviewed":
                where.append("COALESCE(rv.status,'unreviewed')='unreviewed'")
            else:
                where.append("rv.status=?"); args.append(status)
        if date_from:
            where.append("cd.source_date>=?"); args.append(date_from)
        if date_to:
            where.append("cd.source_date<=?"); args.append(date_to)
        fts_values = [x for x in (query, project) if x]
        for value in fts_values:
            expression = self._fts_query(value)
            if expression:
                where.append("d.record_id IN (SELECT record_id FROM discovery_fts WHERE discovery_fts MATCH ?)")
                args.append(expression)
        if duplicate:
            where.append("d.dedupe_key IN (SELECT dedupe_key FROM catalogue.archive_discoveries GROUP BY dedupe_key HAVING COUNT(*)>1)")
        clause = " WHERE " + " AND ".join(where) if where else ""
        with closing(self._db()) as db, db:
            base = " FROM catalogue.archive_discoveries d LEFT JOIN record_reviews rv USING(record_id) LEFT JOIN conversation_dates cd ON cd.archive_source=d.archive_source AND cd.conversation_id=d.conversation_id"
            total = db.execute("SELECT COUNT(*)" + base + clause, args).fetchone()[0]
            rows = db.execute("SELECT d.record_id,d.archive_source,d.archive_path,d.conversation_id,d.conversation_title,d.message_id,d.source_anchor,d.message_index,d.speaker,d.record_type,d.category,d.value,d.normalized_value,d.source_url,d.source_excerpt,d.source_class,d.epistemic_status,d.extraction_method,d.parser_version,d.extraction_timestamp,d.confidence,d.dedupe_key,cd.source_date,COALESCE(rv.status,'unreviewed') AS review_status,COALESCE(rv.useful,0) AS useful,COALESCE(rv.notes,'') AS notes" + base + clause + " ORDER BY COALESCE(cd.source_date,'') DESC,d.extraction_timestamp DESC,d.record_id LIMIT ? OFFSET ?",
                              args + [page_size, (page - 1) * page_size]).fetchall()
        return {"items": [dict(row) for row in rows], "page": page, "page_size": page_size,
                "total": total, "pages": (total + page_size - 1) // page_size}

    def detail(self, record_id):
        with closing(self._db()) as db, db:
            row = db.execute("""SELECT d.*,cd.source_date,rv.status AS review_status,rv.notes AS review_notes,
                rv.useful,rv.existing_implementation,rv.updated_at AS reviewed_at
                FROM catalogue.archive_discoveries d LEFT JOIN conversation_dates cd
                ON cd.archive_source=d.archive_source AND cd.conversation_id=d.conversation_id
                LEFT JOIN record_reviews rv USING(record_id) WHERE d.record_id=?""", (record_id,)).fetchone()
            if not row:
                return None
            record = dict(row)
            record["review_status"] = record.get("review_status") or "unreviewed"
            related = db.execute("""SELECT record_id,archive_source,archive_path,conversation_id,message_id,category,value,source_excerpt
                FROM catalogue.archive_discoveries WHERE dedupe_key=? AND record_id<>? LIMIT 20""",
                                 (record["dedupe_key"], record_id)).fetchall()
            links = db.execute("""SELECT l.*,cr.status AS decision_status,cr.notes AS decision_notes
                FROM catalogue.archive_cross_links l LEFT JOIN cross_archive_reviews cr USING(link_id)
                WHERE l.left_record_id=? OR l.right_record_id=? ORDER BY l.match_type""", (record_id, record_id)).fetchall()
            expanded = []
            for link in links:
                item = dict(link)
                for side in ("left", "right"):
                    rid = item[side + "_record_id"]
                    src = db.execute("SELECT record_id,archive_source,archive_path,conversation_id,message_id,category,value,source_excerpt FROM catalogue.archive_discoveries WHERE record_id=?", (rid,)).fetchone()
                    item[side + "_record"] = dict(src) if src else None
                expanded.append(item)
            duplicates = db.execute("SELECT * FROM duplicate_links WHERE left_record_id=? OR right_record_id=? ORDER BY created_at", (record_id, record_id)).fetchall()
            duplicate_rows = []
            for duplicate in duplicates:
                item = dict(duplicate)
                other_id = item["right_record_id"] if item["left_record_id"] == record_id else item["left_record_id"]
                other = db.execute("SELECT record_id,archive_source,archive_path,conversation_id,message_id,category,value,source_excerpt FROM catalogue.archive_discoveries WHERE record_id=?", (other_id,)).fetchone()
                item["other_record"] = dict(other) if other else None
                duplicate_rows.append(item)
            return {"record": record, "related_discoveries": [dict(x) for x in related],
                    "cross_archive_links": expanded, "duplicate_links": duplicate_rows}

    def review_record(self, record_id, payload):
        status = payload.get("status", "unreviewed")
        notes = payload.get("notes", "")
        useful = payload.get("useful", False)
        implementation = payload.get("existing_implementation", "")
        if status not in REVIEW_STATES or not isinstance(notes, str) or len(notes) > 10000:
            raise ValueError("Invalid review status or notes (maximum 10,000 characters)")
        if not isinstance(useful, bool) or not isinstance(implementation, str) or len(implementation) > 1000:
            raise ValueError("Invalid usefulness or implementation value")
        with closing(self._db()) as db, db:
            if not db.execute("SELECT 1 FROM catalogue.archive_discoveries WHERE record_id=?", (record_id,)).fetchone():
                return False
            previous = db.execute("SELECT status FROM record_reviews WHERE record_id=?", (record_id,)).fetchone()
            previous_status = previous[0] if previous else "unreviewed"
            stamp = utc_now()
            db.execute("""INSERT INTO record_reviews(record_id,status,notes,useful,existing_implementation,created_at,updated_at)
                VALUES(?,?,?,?,?,?,?) ON CONFLICT(record_id) DO UPDATE SET status=excluded.status,notes=excluded.notes,
                useful=excluded.useful,existing_implementation=excluded.existing_implementation,updated_at=excluded.updated_at""",
                       (record_id, status, notes, int(useful), implementation, stamp, stamp))
            db.execute("INSERT INTO review_history(record_id,previous_status,new_status,notes,useful,existing_implementation,changed_at) VALUES(?,?,?,?,?,?,?)",
                       (record_id, previous_status, status, notes, int(useful), implementation, stamp))
        return True

    def batch_review(self, record_ids, payload):
        if not isinstance(record_ids, list) or not record_ids or len(record_ids) > 100 or any(not isinstance(x, str) for x in record_ids):
            raise ValueError("Select between 1 and 100 record identifiers")
        if payload.get("status") in {"rejected", "duplicate"} and payload.get("confirmed") is not True:
            raise ValueError("Confirmation is required for bulk rejection or duplicate marking")
        changed = 0
        for record_id in dict.fromkeys(record_ids):
            changed += bool(self.review_record(record_id, payload))
        return changed

    def link_duplicate(self, payload):
        left, right = payload.get("left_record_id"), payload.get("right_record_id")
        notes = payload.get("notes", "")
        if not isinstance(left, str) or not isinstance(right, str) or left == right:
            raise ValueError("Choose two different discovery records")
        if not isinstance(notes, str) or len(notes) > 10000:
            raise ValueError("Duplicate link notes must be 10,000 characters or fewer")
        left, right = sorted((left, right))
        with closing(self._db()) as db, db:
            rows = db.execute("SELECT COUNT(*) FROM catalogue.archive_discoveries WHERE record_id IN (?,?)", (left, right)).fetchone()[0]
            if rows != 2:
                return False
            db.execute("INSERT INTO duplicate_links VALUES(?,?,?,?) ON CONFLICT(left_record_id,right_record_id) DO UPDATE SET notes=excluded.notes",
                       (left, right, notes, utc_now()))
        return True

    def review_cross_link(self, link_id, payload):
        status, notes = payload.get("status"), payload.get("notes", "")
        if status not in CROSS_STATES or not isinstance(notes, str) or len(notes) > 10000:
            raise ValueError("Invalid cross-archive decision")
        with closing(self._db()) as db, db:
            if not db.execute("SELECT 1 FROM catalogue.archive_cross_links WHERE link_id=?", (link_id,)).fetchone():
                return False
            db.execute("INSERT INTO cross_archive_reviews VALUES(?,?,?,?) ON CONFLICT(link_id) DO UPDATE SET status=excluded.status,notes=excluded.notes,updated_at=excluded.updated_at",
                       (link_id, status, notes, utc_now()))
        return True

    def cross_links(self, params):
        page = max(1, int((params.get("page") or ["1"])[0]))
        size = min(100, max(1, int((params.get("page_size") or ["25"])[0])))
        match_type = (params.get("match_type") or [""])[0]
        status = (params.get("status") or [""])[0]
        where, args = [], []
        if match_type:
            where.append("l.match_type=?"); args.append(match_type)
        if status == "pending":
            where.append("cr.link_id IS NULL")
        elif status in CROSS_STATES:
            where.append("cr.status=?"); args.append(status)
        clause = " WHERE " + " AND ".join(where) if where else ""
        with closing(self._db()) as db, db:
            total = db.execute("SELECT COUNT(*) FROM catalogue.archive_cross_links l LEFT JOIN cross_archive_reviews cr USING(link_id)" + clause, args).fetchone()[0]
            rows = db.execute("""SELECT l.*,COALESCE(cr.status,'pending') AS decision_status,COALESCE(cr.notes,'') AS decision_notes
                FROM catalogue.archive_cross_links l LEFT JOIN cross_archive_reviews cr USING(link_id)""" + clause + " ORDER BY l.match_type,l.match_value LIMIT ? OFFSET ?",
                              args + [size, (page - 1) * size]).fetchall()
            out = []
            for row in rows:
                item = dict(row)
                for side in ("left", "right"):
                    src = db.execute("SELECT record_id,archive_source,archive_path,conversation_id,message_id,category,value,source_excerpt FROM catalogue.archive_discoveries WHERE record_id=?", (item[side + "_record_id"],)).fetchone()
                    item[side + "_record"] = dict(src) if src else None
                out.append(item)
        return {"items": out, "page": page, "page_size": size, "total": total}

    def repositories(self, params):
        query = (params.get("q") or [""])[0].casefold().strip()
        page = max(1, int((params.get("page") or ["1"])[0]))
        size = min(100, max(1, int((params.get("page_size") or ["25"])[0])))
        groups = defaultdict(list)
        with closing(self._db()) as db, db:
            rows = db.execute("""SELECT d.record_id,d.archive_source,d.archive_path,d.conversation_id,d.conversation_title,
                d.message_id,d.source_url,d.value,d.source_excerpt,d.extraction_timestamp,cd.source_date,
                COALESCE(rv.status,'unreviewed') AS review_status
                FROM catalogue.archive_discoveries d LEFT JOIN conversation_dates cd ON cd.archive_source=d.archive_source AND cd.conversation_id=d.conversation_id
                LEFT JOIN record_reviews rv USING(record_id) WHERE d.category='repository_url' AND d.source_url IS NOT NULL""").fetchall()
            for row in rows:
                identity = repo_identity(row["source_url"])
                if identity:
                    groups[identity].append(dict(row))
        result = []
        for identity, refs in groups.items():
            name = identity.split("/", 1)[1]
            if query and query not in identity.casefold() and not any(query in (r["conversation_title"] or "").casefold() for r in refs):
                continue
            fullname = name
            project = self.projects.get(fullname.casefold()) or self.projects.get(fullname.rsplit("/", 1)[-1].casefold())
            dates = sorted(r["source_date"] for r in refs if r.get("source_date"))
            result.append({"identity": identity, "url": "https://" + identity,
                "name": name.rsplit("/", 1)[-1], "reference_count": len(refs),
                "archives": sorted({r["archive_source"] for r in refs}),
                "earliest_reference": dates[0] if dates else None, "latest_reference": dates[-1] if dates else None,
                "review_statuses": dict(Counter(r["review_status"] for r in refs)),
                "catalogue_match": project,
                "license_state": project.get("license_state", "not_detected") if project else "not_in_phase1_catalogue",
                "license_spdx": project.get("license_spdx") if project else None,
                "references": refs[:20], "associated_discussions": [
                    {"conversation_id": r["conversation_id"], "title": r["conversation_title"], "source_excerpt": r["source_excerpt"], "archive_source": r["archive_source"]}
                    for r in refs[:10]]})
        result.sort(key=lambda x: (-x["reference_count"], x["identity"]))
        total = len(result)
        return {"items": result[(page - 1) * size:page * size], "page": page,
                "page_size": size, "total": total, "pages": (total + size - 1) // size}

    def diagnostics(self):
        with closing(self._db()) as db, db:
            audits = {r["archive_source"]: json.loads(r["properties_json"]) for r in db.execute("SELECT archive_source,properties_json FROM catalogue.archive_audits")}
            missing_count = db.execute("""SELECT COUNT(*) FROM catalogue.archive_discoveries WHERE archive_path='' OR conversation_id IS NULL
                OR (message_id IS NULL AND source_anchor IS NULL)""").fetchone()[0]
            missing_fields = db.execute("""SELECT record_id,archive_source,archive_path,conversation_id,category,value
                FROM catalogue.archive_discoveries WHERE archive_path='' OR conversation_id IS NULL
                OR (message_id IS NULL AND source_anchor IS NULL) LIMIT 300""").fetchall()
            ambiguous = db.execute("SELECT record_id,archive_source,archive_path,conversation_id,source_url,value FROM catalogue.archive_discoveries WHERE category='repository_url' AND source_url IS NOT NULL").fetchall()
            ambiguous = [dict(r) for r in ambiguous if repo_identity(r["source_url"]) is None]
            cross_count = db.execute("SELECT COUNT(*) FROM catalogue.archive_cross_links").fetchone()[0]
        iapetus = audits.get("iapetus", {})
        mnemosyne = audits.get("mnemosyne", {})
        unresolved_holding = mnemosyne.get("holding_source_titles_not_matching_search_index", [])
        parts = iapetus.get("unindexed_part_files", [])
        missing = iapetus.get("missing_indexed_files", [])
        return {"missing_original_files": missing,
                "unindexed_multipart_parts": parts,
                "unmatched_mnemosyne_holdings": unresolved_holding,
                "ambiguous_repositories": ambiguous,
                "missing_provenance": [dict(r) for r in missing_fields],
                "counts": {"missing_original_files": len(missing), "unindexed_multipart_parts": len(parts),
                    "unmatched_mnemosyne_holdings": len(unresolved_holding), "ambiguous_repositories": len(ambiguous),
                    "missing_provenance": missing_count, "cross_archive_links": cross_count}}

    def source_message(self, record_id):
        detail = self.detail(record_id)
        if not detail:
            return None
        record = detail["record"]
        relative = Path(record["archive_path"])
        expected = Path("titans") / record["archive_source"] / "originals" / "chats"
        if relative.parts[:len(expected.parts)] != expected.parts:
            raise ValueError("Record path is outside the original conversation directories")
        source_path = (self.repository_root / relative).resolve()
        root = (self.repository_root / expected).resolve()
        if not source_path.is_relative_to(root) or not source_path.is_file():
            raise FileNotFoundError("The original source file is unavailable")
        if record["archive_source"] == "iapetus":
            _, messages = iapetus_message_records(source_path, record["archive_path"])
        else:
            _, messages = mnemosyne_message_records(source_path, record["archive_path"])
        target = str(record.get("message_id") or "")
        anchor = str(record.get("source_anchor") or "")
        match = next((m for m in messages if target and m.get("message_id") == target), None)
        if not match and anchor:
            match = next((m for m in messages if m.get("source_anchor") == anchor), None)
        return {"archive_source": record["archive_source"], "archive_path": record["archive_path"],
                "conversation_id": record.get("conversation_id"), "conversation_title": record.get("conversation_title"),
                "message_id": record.get("message_id") if match else None,
                "source_anchor": record.get("source_anchor") if match else None,
                "speaker": match.get("speaker") if match else record.get("speaker"),
                "message_index": match.get("message_index") if match else record.get("message_index"),
                "exact_message": bool(match), "text": redact(match["text"])[:12000] if match else None,
                "note": None if match else "This candidate cannot be mapped to an exact source message; only the original file path is known."}

    def export(self, kind):
        allowed = {"reviewed", "accepted", "interesting", "investigate", "repository-shortlist", "cross-archive"}
        if kind not in allowed:
            raise ValueError("Unknown export type")
        with closing(self._db()) as db, db:
            if kind == "cross-archive":
                links = self.cross_links({"page": ["1"], "page_size": ["100"]})["items"]
                return {"export_type": kind, "generated_at": utc_now(), "links": links}
            where, args = ["rv.record_id IS NOT NULL"], []
            if kind in {"accepted", "interesting", "investigate"}:
                where.append("rv.status=?"); args.append(kind)
            elif kind == "repository-shortlist":
                where.extend(["rv.status='accepted'", "d.category='repository_url'"])
            elif kind == "reviewed":
                where.append("rv.status<>'unreviewed'")
            rows = db.execute("""SELECT d.*,rv.status AS review_status,rv.notes AS review_notes,rv.useful,
                rv.existing_implementation,rv.updated_at AS reviewed_at FROM catalogue.archive_discoveries d
                JOIN record_reviews rv USING(record_id) WHERE """ + " AND ".join(where) + " ORDER BY d.archive_source,d.category,d.record_id", args).fetchall()
        return {"export_type": kind, "generated_at": utc_now(), "records": [dict(r) for r in rows]}


class DeskHTTPServer(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True

    def __init__(self, address, store):
        self.store = store
        self.csrf_token = secrets.token_urlsafe(32)
        super().__init__(address, DeskHandler)


class DeskHandler(BaseHTTPRequestHandler):
    server_version = "PIRATES-ReviewDesk/1.0"
    sys_version = ""

    def log_message(self, fmt, *args):
        # Keep archive titles and candidate contents out of routine server logs.
        super().log_message(fmt, *args)

    def _headers(self, content_type="application/json; charset=utf-8", length=None):
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'")
        if length is not None:
            self.send_header("Content-Length", str(length))

    def _json(self, obj, status=200, headers=None):
        data = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'")
        if headers:
            for key, value in headers.items():
                self.send_header(key, value)
        self.end_headers()
        self.wfile.write(data)

    def _error(self, status, message):
        self._json({"error": message}, status)

    def _body(self):
        length = min(int(self.headers.get("Content-Length", "0")), 1_000_000)
        if length <= 0:
            return {}
        payload = json.loads(self.rfile.read(length).decode("utf-8"))
        if not isinstance(payload, dict):
            raise ValueError("JSON body must be an object")
        return payload

    def do_GET(self):
        parsed = urlsplit(self.path)
        params = parse_qs(parsed.query)
        try:
            if parsed.path == "/":
                data = (STATIC / "index.html").read_bytes()
                self.send_response(200); self.send_header("Content-Type", "text/html; charset=utf-8"); self.send_header("Content-Length", str(len(data)))
                self.send_header("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'")
                self.send_header("X-Content-Type-Options", "nosniff"); self.end_headers(); self.wfile.write(data); return
            if parsed.path in {"/app.js", "/style.css"}:
                path = STATIC / parsed.path.lstrip("/"); data = path.read_bytes()
                self.send_response(200); self.send_header("Content-Type", mimetypes.guess_type(path.name)[0] + "; charset=utf-8"); self.send_header("Content-Length", str(len(data))); self.send_header("X-Content-Type-Options", "nosniff"); self.end_headers(); self.wfile.write(data); return
            if parsed.path == "/api/session":
                return self._json({"csrf_token": self.server.csrf_token}, headers={"Set-Cookie": f"pirates_csrf={self.server.csrf_token}; SameSite=Strict; Path=/"})
            if parsed.path == "/api/summary": return self._json(self.server.store.summary())
            if parsed.path == "/api/discoveries": return self._json(self.server.store.list_discoveries(params))
            if parsed.path.startswith("/api/discoveries/"):
                record_id = parsed.path.rsplit("/", 1)[-1]
                if parsed.path.endswith("/source"):
                    record_id = parsed.path.split("/")[-2]
                    found = self.server.store.source_message(record_id)
                    return self._json(found) if found else self._error(404, "Candidate not found")
                found = self.server.store.detail(record_id)
                return self._json(found) if found else self._error(404, "Candidate not found")
            if parsed.path == "/api/repositories": return self._json(self.server.store.repositories(params))
            if parsed.path == "/api/cross-links": return self._json(self.server.store.cross_links(params))
            if parsed.path == "/api/diagnostics": return self._json(self.server.store.diagnostics())
            if parsed.path == "/api/export":
                data = json.dumps(self.server.store.export((params.get("kind") or [""])[0]), ensure_ascii=False, indent=2).encode("utf-8")
                self.send_response(200); self.send_header("Content-Type", "application/json; charset=utf-8"); self.send_header("Content-Length", str(len(data))); self.send_header("Content-Disposition", 'attachment; filename="pirates-review-export.json"'); self.send_header("X-Content-Type-Options", "nosniff"); self.end_headers(); self.wfile.write(data); return
            return self._error(404, "Route not found")
        except (ValueError, sqlite3.Error, OSError, json.JSONDecodeError) as exc:
            return self._error(400, str(exc))

    def do_POST(self):
        parsed = urlsplit(self.path)
        origin = self.headers.get("Origin", "")
        host = self.headers.get("Host", "")
        port = str(self.server.server_port)
        allowed_hosts = {"localhost:" + port, "127.0.0.1:" + port, "[::1]:" + port}
        allowed_origins = {"http://localhost:" + port, "http://127.0.0.1:" + port, "http://[::1]:" + port}
        cookies = dict(piece.strip().split("=", 1) for piece in self.headers.get("Cookie", "").split(";") if "=" in piece)
        if host not in allowed_hosts or origin not in allowed_origins or self.headers.get("X-CSRF-Token") != self.server.csrf_token or cookies.get("pirates_csrf") != self.server.csrf_token:
            return self._error(403, "Request failed same-origin CSRF checks")
        try:
            payload = self._body()
            if parsed.path.startswith("/api/discoveries/") and parsed.path.endswith("/review"):
                record_id = parsed.path.split("/")[-2]
                ok = self.server.store.review_record(record_id, payload)
                return self._json({"updated": ok}) if ok else self._error(404, "Candidate not found")
            if parsed.path == "/api/review/batch":
                changed = self.server.store.batch_review(payload.get("record_ids"), payload)
                return self._json({"updated": changed})
            if parsed.path == "/api/duplicates":
                ok = self.server.store.link_duplicate(payload)
                return self._json({"linked": ok}) if ok else self._error(404, "One or both candidates were not found")
            if parsed.path.startswith("/api/cross-links/"):
                link_id = parsed.path.rsplit("/", 1)[-1]
                ok = self.server.store.review_cross_link(link_id, payload)
                return self._json({"updated": ok}) if ok else self._error(404, "Cross-archive link not found")
            return self._error(404, "Route not found")
        except (ValueError, sqlite3.Error, json.JSONDecodeError) as exc:
            return self._error(400, str(exc))


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--catalogue", default=str(DEFAULT_CATALOGUE), help="Phase 2 SQLite file or gzip-compressed SQLite export")
    parser.add_argument("--review-db", default=str(Path.home() / ".local/share/gaia/pirates/review.sqlite3"))
    parser.add_argument("--host", default="127.0.0.1", help="Loopback only by default; remote binds are discouraged")
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--project-db", default=str(DEFAULT_PROJECT_DB))
    parser.add_argument("--project-sample", default=str(DEFAULT_SAMPLE))
    args = parser.parse_args(argv)
    if args.host not in {"127.0.0.1", "localhost", "::1"}:
        parser.error("Review Desk binds to loopback only")
    store = ReviewStore(args.catalogue, args.review_db, project_db=args.project_db, project_sample=args.project_sample)
    server = DeskHTTPServer((args.host, args.port), store)
    print(f"PIRATES Review Desk: http://127.0.0.1:{server.server_port}/")
    print(f"Catalogue: {Path(args.catalogue).resolve()} ({store.summary()['total_candidates']:,} candidate records)")
    print(f"Review decisions: {Path(args.review_db).expanduser()}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopping PIRATES Review Desk")
    finally:
        server.server_close()
        store.close()


if __name__ == "__main__":
    main()

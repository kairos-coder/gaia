import gzip
import hashlib
import json
import shutil
import sqlite3
import tempfile
import threading
import time
import unittest
from http.server import ThreadingHTTPServer
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from pirates.archive_miner import SCHEMA as ARCHIVE_SCHEMA
from pirates.review_desk import DeskHandler, DeskHTTPServer, ReviewStore

ROOT = Path(__file__).resolve().parents[2]
FIXTURES = Path(__file__).parent / "fixtures"


def insert_record(db, *, record_id, archive, path, conversation, message, category, value,
                  source_url=None, excerpt="Short source context", dedupe=None):
    fields = {
        "record_id": record_id, "archive_source": archive, "archive_path": path,
        "conversation_id": conversation, "conversation_title": f"{archive.title()} fixture build",
        "part_index": None, "part_count": None, "message_id": message, "source_anchor": None,
        "message_index": 1, "speaker": "user", "record_type": category, "category": category,
        "value": value, "normalized_value": value.casefold(), "source_url": source_url,
        "source_excerpt": excerpt, "source_class": "original_testimony",
        "epistemic_status": "candidate_not_verified", "provenance_json": json.dumps({"archive_path": path}),
        "extraction_method": "fixture", "parser_version": "fixture-1", "extraction_timestamp": "2026-12-12T00:00:00+00:00",
        "confidence": 0.5, "content_hash": None, "dedupe_key": dedupe or f"{category}:{value.casefold()}",
        "properties_json": "{}",
    }
    columns = list(fields)
    db.execute(f"INSERT INTO archive_discoveries({','.join(columns)}) VALUES({','.join('?' for _ in columns)})",
               [fields[key] for key in columns])


class ReviewDeskTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.catalogue = self.root / "catalogue.sqlite3"
        self.review_db = self.root / "reviews.sqlite3"
        self._make_catalogue()
        self.store = ReviewStore(self.catalogue, self.review_db,
                                 mnemosyne_index=self.root / "mnemosyne.json",
                                 iapetus_index=self.root / "iapetus.json",
                                 project_db=self.root / "missing-projects.sqlite3",
                                 project_sample=self.root / "sample.json", repository_root=self.root)

    def tearDown(self):
        self.store.close()
        self.temp.cleanup()

    def _make_catalogue(self):
        db = sqlite3.connect(self.catalogue)
        db.executescript(ARCHIVE_SCHEMA)
        iapetus_rel = "titans/iapetus/originals/chats/ordinary.json"
        mnemosyne_rel = "titans/mnemosyne/originals/chats/conversation.json"
        iapetus_file = self.root / iapetus_rel
        mnemosyne_file = self.root / mnemosyne_rel
        iapetus_file.parent.mkdir(parents=True); mnemosyne_file.parent.mkdir(parents=True)
        shutil.copyfile(FIXTURES / "iapetus/ordinary.json", iapetus_file)
        shutil.copyfile(FIXTURES / "mnemosyne/conversation.json", mnemosyne_file)
        insert_record(db, record_id="repo-a", archive="iapetus", path=iapetus_rel,
                      conversation="11111111-1111-4111-8111-111111111111", message="1",
                      category="repository_url", value="https://github.com/example/tool",
                      source_url="https://github.com/example/tool", excerpt="A <script>alert(1)</script> demo repo",
                      dedupe="same-repository")
        insert_record(db, record_id="repo-b", archive="iapetus", path=iapetus_rel,
                      conversation="11111111-1111-4111-8111-111111111111", message="2",
                      category="repository_url", value="https://github.com/example/tool",
                      source_url="https://github.com/example/tool", excerpt="Repeated tool reference",
                      dedupe="same-repository")
        insert_record(db, record_id="mem-a", archive="mnemosyne", path=mnemosyne_rel,
                      conversation="33333333-3333-4333-8333-333333333333", message="user-message",
                      category="software_or_project_name", value="Cedar Archive", excerpt="Cedar Archive was planned.",
                      dedupe="cedar-archive")
        db.execute("INSERT INTO archive_cross_links VALUES(?,?,?,?,?,?,?,?)",
                   ("link-a", "repo-a", "mem-a", "software_or_project_name", "cedar archive", 0.5,
                    "needs_human_review", json.dumps({"provenance": "fixture"})))
        db.execute("INSERT INTO archive_audits VALUES(?,?,?,?,?,?)", ("audit-i", "iapetus", "inventory", None,
                   "Fixture inventory", json.dumps({"unindexed_part_files": ["part2.json"], "missing_indexed_files": [{"file": "gone.json"}]})))
        db.execute("INSERT INTO archive_audits VALUES(?,?,?,?,?,?)", ("audit-m", "mnemosyne", "inventory", None,
                   "Fixture inventory", json.dumps({"holding_source_titles_not_matching_search_index": ["Unmatched holding"]})))
        db.commit(); db.close()
        (self.root / "iapetus.json").write_text(json.dumps({"conversations": [{"id": "11111111-1111-4111-8111-111111111111", "date": "2026-12-02"}]}))
        (self.root / "mnemosyne.json").write_text(json.dumps({"conversations": [{"id": "33333333-3333-4333-8333-333333333333", "date": "2026-11-10"}]}))
        (self.root / "sample.json").write_text(json.dumps({"projects": [{"full_name": "example/tool", "html_url": "https://github.com/example/tool", "license_spdx": "MIT", "license_state": "identified"}]}))

    def test_summary_search_filter_pagination_and_dates(self):
        summary = self.store.summary()
        self.assertEqual(summary["total_candidates"], 3)
        self.assertEqual(summary["by_archive"], {"iapetus": 2, "mnemosyne": 1})
        page = self.store.list_discoveries({"q": ["repeated"], "page": ["1"], "page_size": ["1"]})
        self.assertEqual(page["total"], 1)
        self.assertEqual(len(page["items"]), 1)
        page = self.store.list_discoveries({"archive": ["mnemosyne"], "category": ["software_or_project_name"], "date_from": ["2026-11-01"]})
        self.assertEqual(page["total"], 1)
        self.assertEqual(page["items"][0]["source_date"], "2026-11-10")
        self.assertEqual(self.store.list_discoveries({"conversation_id": ["not-a-real-id"]})["total"], 0)
        self.assertEqual(self.store.list_discoveries({"duplicate": ["1"]})["total"], 2)

    def test_review_state_notes_reopen_history_and_batch_confirmation(self):
        payload = {"status": "accepted", "notes": "Useful pattern", "useful": True,
                   "existing_implementation": "pirates/review_desk.py"}
        self.assertTrue(self.store.review_record("repo-a", payload))
        detail = self.store.detail("repo-a")["record"]
        self.assertEqual(detail["review_status"], "accepted")
        self.assertEqual(detail["review_notes"], "Useful pattern")
        self.assertEqual(detail["useful"], 1)
        self.assertEqual(detail["existing_implementation"], "pirates/review_desk.py")
        self.store.review_record("repo-a", {"status": "unreviewed", "notes": "Reopened", "useful": False})
        db = sqlite3.connect(self.review_db)
        self.assertEqual(db.execute("SELECT COUNT(*) FROM review_history WHERE record_id='repo-a'").fetchone()[0], 2)
        db.close()
        with self.assertRaisesRegex(ValueError, "Confirmation"):
            self.store.batch_review(["repo-a", "mem-a"], {"status": "rejected"})
        self.assertEqual(self.store.batch_review(["repo-a", "mem-a"], {"status": "rejected", "confirmed": True}), 2)

    def test_cross_archive_review_duplicate_link_and_export(self):
        self.assertTrue(self.store.review_cross_link("link-a", {"status": "confirmed", "notes": "Same named project"}))
        self.assertTrue(self.store.link_duplicate({"left_record_id": "repo-a", "right_record_id": "repo-b", "notes": "Same URL"}))
        self.assertEqual(self.store.detail("repo-a")["duplicate_links"][0]["other_record"]["record_id"], "repo-b")
        self.assertEqual(self.store.cross_links({})["items"][0]["decision_status"], "confirmed")
        self.store.review_record("repo-a", {"status": "accepted", "notes": "Keep"})
        accepted = self.store.export("accepted")
        self.assertEqual(len(accepted["records"]), 1)
        self.assertIn("provenance_json", accepted["records"][0])
        reviewed = self.store.export("reviewed")
        self.assertEqual(len(reviewed["records"]), 1)
        self.assertEqual(len(self.store.export("cross-archive")["links"]), 1)
        self.assertEqual(self.store.repositories({})["total"], 1)
        repo = self.store.repositories({})["items"][0]
        self.assertEqual(repo["reference_count"], 2)
        self.assertEqual(repo["license_spdx"], "MIT")

    def test_sql_parameters_diagnostics_and_xss_safe_rendering(self):
        injected = self.store.list_discoveries({"conversation_id": ["' OR 1=1 --"]})
        self.assertEqual(injected["total"], 0)
        self.assertEqual(self.store.diagnostics()["counts"]["missing_original_files"], 1)
        self.assertEqual(self.store.diagnostics()["counts"]["unindexed_multipart_parts"], 1)
        self.assertEqual(self.store.diagnostics()["counts"]["unmatched_mnemosyne_holdings"], 1)
        app = (Path(__file__).parents[1] / "review_static/app.js").read_text()
        self.assertIn("node.textContent = String(value)", app)
        self.assertNotIn("innerHTML", app)

    def test_source_lookup_is_exact_redacted_and_does_not_mutate_original(self):
        path = self.root / "titans/iapetus/originals/chats/ordinary.json"
        before = hashlib.sha256(path.read_bytes()).hexdigest()
        source = self.store.source_message("repo-a")
        after = hashlib.sha256(path.read_bytes()).hexdigest()
        self.assertTrue(source["exact_message"])
        self.assertEqual(source["message_id"], "1")
        self.assertIn("github.com/example/quiet-tool", source["text"])
        self.assertEqual(before, after)

    def test_http_routes_csrf_batch_and_export(self):
        server = DeskHTTPServer(("127.0.0.1", 0), self.store)
        thread = threading.Thread(target=server.serve_forever, daemon=True); thread.start()
        base = f"http://127.0.0.1:{server.server_port}"
        try:
            with urlopen(base + "/api/session") as response:
                session = json.loads(response.read()); cookie = response.headers["Set-Cookie"].split(";", 1)[0]
            with urlopen(base + "/api/summary") as response:
                self.assertEqual(json.loads(response.read())["total_candidates"], 3)
            request = Request(base + "/api/discoveries/repo-a/review", data=json.dumps({"status": "interesting"}).encode(), method="POST",
                              headers={"Content-Type": "application/json", "Origin": base, "Cookie": cookie, "X-CSRF-Token": session["csrf_token"]})
            with urlopen(request) as response: self.assertTrue(json.loads(response.read())["updated"])
            unsafe = Request(base + "/api/discoveries/repo-b/review", data=b'{"status":"accepted"}', method="POST",
                             headers={"Content-Type": "application/json", "Origin": base})
            with self.assertRaises(HTTPError) as caught: urlopen(unsafe)
            self.assertEqual(caught.exception.code, 403)
            hostile = Request(base + "/api/discoveries/repo-b/review", data=b'{"status":"accepted"}', method="POST",
                              headers={"Content-Type": "application/json", "Origin": "http://attacker.test:" + str(server.server_port),
                                       "Host": "attacker.test:" + str(server.server_port), "Cookie": cookie,
                                       "X-CSRF-Token": session["csrf_token"]})
            with self.assertRaises(HTTPError) as caught: urlopen(hostile)
            self.assertEqual(caught.exception.code, 403)
            with urlopen(base + "/api/export?kind=interesting") as response:
                self.assertEqual(len(json.loads(response.read())["records"]), 1)
            with urlopen(base + "/") as response: self.assertIn(b"Review Desk", response.read())
        finally:
            server.shutdown(); thread.join(timeout=3); server.server_close()


class ActualCatalogueReviewTests(unittest.TestCase):
    def test_actual_catalogue_search_filters_and_startup_performance(self):
        with tempfile.TemporaryDirectory() as tmp:
            started = time.perf_counter()
            store = ReviewStore(review_path=Path(tmp) / "reviews.sqlite3")
            startup = time.perf_counter() - started
            try:
                summary = store.summary()
                self.assertEqual(summary["total_candidates"], 92319)
                self.assertEqual(summary["repository_groups"], 71)
                t0 = time.perf_counter()
                results = store.list_discoveries({"q": ["Playwright"], "page": ["1"], "page_size": ["25"]})
                search_seconds = time.perf_counter() - t0
                self.assertGreater(results["total"], 0)
                self.assertLessEqual(len(results["items"]), 25)
                t0 = time.perf_counter()
                filtered = store.list_discoveries({"archive": ["mnemosyne"], "category": ["repository_url"], "page": ["1"], "page_size": ["10"]})
                filter_seconds = time.perf_counter() - t0
                self.assertEqual(filtered["total"], 159)
                self.assertLessEqual(len(filtered["items"]), 10)
                print(f"REAL_CATALOGUE_METRICS startup_fts={startup:.3f}s fts_search={search_seconds:.3f}s filtered_page={filter_seconds:.3f}s hits={results['total']}")
            finally:
                store.close()


if __name__ == "__main__":
    unittest.main()

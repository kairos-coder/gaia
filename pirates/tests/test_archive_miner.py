import hashlib
import json
import shutil
import tempfile
import unittest
from pathlib import Path

from pirates.archive_miner import extract_all, iapetus_message_records, mnemosyne_message_records, persist

FIXTURES = Path(__file__).parent / "fixtures"


class ArchiveMinerTests(unittest.TestCase):
    def test_iapetus_provenance_urls_code_and_unrelated_message(self):
        path = FIXTURES / "iapetus/ordinary.json"
        data, messages = iapetus_message_records(path, "originals/chats/ordinary.json")
        self.assertEqual(data["id"], "11111111-1111-4111-8111-111111111111")
        self.assertEqual(len(messages), 4)
        self.assertEqual(messages[0]["message_id"], "1")
        self.assertEqual(messages[0]["speaker"], "USER")
        self.assertIn("github.com/example/quiet-tool", messages[0]["text"])
        self.assertIn("weather", messages[2]["text"])
        self.assertEqual(messages[2]["archive_path"], "originals/chats/ordinary.json")

    def test_mnemosyne_mapping_and_multistructure_content(self):
        path = FIXTURES / "mnemosyne/conversation.json"
        data, messages = mnemosyne_message_records(path, "originals/chats/conversation.json")
        self.assertEqual(data["conversation_id"], "33333333-3333-4333-8333-333333333333")
        self.assertEqual([m["message_id"] for m in messages], ["user-message", "assistant-message"])
        self.assertEqual(messages[0]["source_anchor"], "user-node")
        self.assertIn("Cedar Archive", messages[0]["text"])
        self.assertNotIn("ignored", messages[0]["text"])

    def test_fixture_mining_part_order_crosslink_and_source_preservation(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            iapetus = tmp / "iapetus"
            (iapetus / "chats").mkdir(parents=True)
            fixture_files = sorted((FIXTURES / "iapetus").glob("*.json"))
            before = {p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in fixture_files}
            for p in fixture_files:
                shutil.copyfile(p, iapetus / "chats" / p.name)
            iindex = {"conversations": 2, "catalogue": [
                {"id": "11111111-1111-4111-8111-111111111111", "title": "Fixture Tool Recovery",
                 "file": "chats/ordinary.json"},
                {"id": "22222222-2222-4222-8222-222222222222", "title": "Fixture Split Build",
                 "file": "chats/multipart.part1.json", "parts": 2},
            ]}
            (iapetus / "index.json").write_text(json.dumps(iindex))

            mnemosyne = tmp / "mnemosyne"
            (mnemosyne / "originals/chats").mkdir(parents=True)
            (mnemosyne / "holdings").mkdir()
            mfixture = FIXTURES / "mnemosyne/conversation.json"
            shutil.copyfile(mfixture, mnemosyne / "originals/chats/conversation.json")
            mrow = {"id": "33333333-3333-4333-8333-333333333333", "file": "chats/conversation.json"}
            for name, payload in (("index.json", {"conversations": 1, "catalogue": [mrow]}),
                                  ("search-index.json", {"conversations": [mrow], "total_words": 0})):
                (mnemosyne / "originals" / name).write_text(json.dumps(payload))
            (mnemosyne / "memory.json").write_text(json.dumps({"total_events": 0}))

            original_hashes = {p.name: hashlib.sha256((iapetus / "chats" / p.name).read_bytes()).hexdigest()
                               for p in fixture_files}
            result = extract_all(iapetus, mnemosyne, generated_at="2026-12-12T00:00:00+00:00")
            after_hashes = {p.name: hashlib.sha256((iapetus / "chats" / p.name).read_bytes()).hexdigest()
                            for p in fixture_files}
            self.assertEqual(original_hashes, after_hashes)
            split = [r for r in result["records"] if r["conversation_id"] == "22222222-2222-4222-8222-222222222222"]
            split = sorted(split, key=lambda r: r["part_index"] or 0)
            self.assertEqual({r["part_index"] for r in split}, {1, 2})
            self.assertEqual({r["part_count"] for r in split}, {2})
            self.assertEqual(result["archives"]["iapetus"]["actual_conversations"], 2)
            self.assertEqual(result["archives"]["iapetus"]["messages_inspected"], 6)
            repeated = [x for x in result["cross_references"]["duplicate_repository_references"]
                        if x["repository"] == "github.com/example/quiet-tool"]
            self.assertEqual(repeated[0]["reference_count"], 2)
            self.assertTrue(any(link["match_type"] == "software_or_project_name" and
                                link["match_value"] == "cedar archive" for link in result["cross_archive_links"]))
            self.assertTrue(any(link["match_type"] == "decision_claim" and
                                "playwright" in link["match_value"] for link in result["cross_archive_links"]))
            self.assertTrue(all(link["review_status"] == "needs_human_review" for link in result["cross_archive_links"]))
            db_path = tmp / "archive.sqlite3"
            persist(db_path, result)
            import sqlite3
            db = sqlite3.connect(db_path)
            row = db.execute("SELECT archive_source,conversation_id,message_id,provenance_json FROM archive_discoveries WHERE archive_source='iapetus' LIMIT 1").fetchone()
            self.assertEqual(row[0], "iapetus")
            self.assertTrue(row[1])
            self.assertTrue(row[2])
            self.assertEqual(json.loads(row[3])["archive_source"], "iapetus")
            before_count = db.execute("SELECT COUNT(*) FROM archive_discoveries").fetchone()[0]
            db.close()
            persist(db_path, result)
            db = sqlite3.connect(db_path)
            self.assertEqual(db.execute("SELECT COUNT(*) FROM archive_discoveries").fetchone()[0], before_count)
            db.close()

    def test_secrets_redacted_from_record_output(self):
        from pirates.archive_miner import records_for_message
        message = {"text": "Use https://github.com/example/repo?token=ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZ123456 and token=ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZ123456",
                   "conversation_id": "fixture", "title": "Fixture", "message_id": "5",
                   "source_anchor": None, "message_index": 1, "speaker": "USER",
                   "archive_path": "fixtures/secret.json", "part_index": None, "part_count": None,
                   "source_class": "original_testimony"}
        records = records_for_message(message, "iapetus", "2026-12-12T00:00:00+00:00")
        joined = json.dumps(records)
        self.assertNotIn("ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZ123456", joined)
        self.assertIn("[REDACTED]", joined)

    def test_malformed_url_like_text_is_skipped(self):
        from pirates.archive_miner import candidate_events, repo_identity
        events = list(candidate_events("Text with malformed link https://[invalid and valid https://github.com/example/repo](https://github.com/example/repo)"))
        self.assertEqual([event[1] for event in events if event[0] == "repository_url"],
                         ["https://github.com/example/repo"])
        self.assertIsNone(repo_identity("https://github.com/[your-username]/$repo"))
        self.assertIsNone(repo_identity("https://github.com/your-username/sample"))
        private_marker = "\ue201"
        marked = list(candidate_events(f"https://github.com/example/repo{private_marker}"))
        self.assertEqual(marked[0][1], "https://github.com/example/repo")


if __name__ == "__main__":
    unittest.main()

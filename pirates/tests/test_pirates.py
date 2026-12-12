import json
import tempfile
import unittest
from pathlib import Path

from pirates.github import to_record
from pirates.html_extract import extract_html
from pirates.storage import connect, export_json, save_project


class PiratesTests(unittest.TestCase):
    def test_repository_record_preserves_license_uncertainty(self):
        record = to_record({"id": 7, "name": "demo", "full_name": "a/demo",
                            "html_url": "https://github.com/a/demo", "license": None}, "demo")
        self.assertEqual(record["license_state"], "not_detected")
        self.assertIsNone(record["license_spdx"])

    def test_database_upsert_and_json_export(self):
        with tempfile.TemporaryDirectory() as tmp:
            db = connect(Path(tmp) / "catalogue.sqlite3")
            record = to_record({"id": 7, "name": "demo", "full_name": "a/demo",
                                "html_url": "https://github.com/a/demo"}, "demo")
            save_project(db, record)
            save_project(db, record)
            output = Path(tmp) / "catalogue.json"
            self.assertEqual(export_json(db, output), 1)
            self.assertEqual(json.loads(output.read_text())["projects"][0]["full_name"], "a/demo")
            db.close()

    def test_html_extraction(self):
        page = extract_html('''<html><head><title>Demo project</title>
          <meta name="description" content="A demo"><link rel="canonical" href="/home">
          <link rel="stylesheet" href="/style.css"></head><body><h1>Install</h1>
          <a href="/repo">Source</a><pre><code>print("ahoy")</code></pre></body></html>''',
          "https://example.org/project")
        self.assertEqual(page["title"], "Demo project")
        self.assertEqual(page["canonical_url"], "https://example.org/home")
        self.assertEqual(page["code_blocks"], ['print("ahoy")'])


if __name__ == "__main__":
    unittest.main()

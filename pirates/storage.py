"""SQLite and JSON persistence for discovered public repositories."""
import json
import sqlite3
from pathlib import Path


SCHEMA = """
CREATE TABLE IF NOT EXISTS projects (
  id INTEGER PRIMARY KEY,
  source TEXT NOT NULL,
  source_id TEXT NOT NULL,
  name TEXT NOT NULL,
  full_name TEXT NOT NULL,
  description TEXT,
  html_url TEXT NOT NULL,
  clone_url TEXT,
  homepage TEXT,
  owner TEXT,
  language TEXT,
  license_spdx TEXT,
  license_name TEXT,
  license_url TEXT,
  license_state TEXT NOT NULL,
  stars INTEGER,
  forks INTEGER,
  open_issues INTEGER,
  archived INTEGER NOT NULL DEFAULT 0,
  created_at TEXT,
  updated_at TEXT,
  pushed_at TEXT,
  default_branch TEXT,
  readme_url TEXT,
  readme TEXT,
  search_query TEXT NOT NULL,
  retrieved_at TEXT NOT NULL,
  record_json TEXT NOT NULL,
  UNIQUE(source, source_id)
);
CREATE INDEX IF NOT EXISTS projects_full_name ON projects(full_name);
CREATE INDEX IF NOT EXISTS projects_license ON projects(license_spdx);
"""


def connect(path):
    db_path = Path(path)
    db_path.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(db_path)
    db.row_factory = sqlite3.Row
    db.executescript(SCHEMA)
    return db


def save_project(db, record):
    keys = [
        "source", "source_id", "name", "full_name", "description", "html_url",
        "clone_url", "homepage", "owner", "language", "license_spdx", "license_name",
        "license_url", "license_state", "stars", "forks", "open_issues", "archived",
        "created_at", "updated_at", "pushed_at", "default_branch", "readme_url", "readme",
        "search_query", "retrieved_at",
    ]
    values = [record.get(key) for key in keys]
    values[keys.index("archived")] = int(bool(record.get("archived")))
    db.execute(
        "INSERT INTO projects (" + ",".join(keys) + ",record_json) VALUES (" +
        ",".join("?" for _ in range(len(keys) + 1)) + ") "
        "ON CONFLICT(source, source_id) DO UPDATE SET " +
        ",".join(f"{key}=excluded.{key}" for key in keys[2:]) + ",record_json=excluded.record_json",
        values + [json.dumps(record, ensure_ascii=False)],
    )
    db.commit()


def export_json(db, path):
    records = [json.loads(row[0]) for row in db.execute(
        "SELECT record_json FROM projects ORDER BY full_name COLLATE NOCASE")]
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    Path(path).write_text(json.dumps({"schema_version": 1, "projects": records},
                                     ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return len(records)

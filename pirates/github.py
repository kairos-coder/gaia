"""Unauthenticated public GitHub repository search using the REST API."""
import argparse
import base64
from datetime import datetime, timezone
import json
import urllib.error
import urllib.parse
import urllib.request

from .storage import connect, export_json, save_project

API = "https://api.github.com"


def get_json(url):
    request = urllib.request.Request(url, headers={
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "PIRATES-of-Ealdforn/0.1",
    })
    with urllib.request.urlopen(request, timeout=30) as response:
        return json.loads(response.read().decode("utf-8"))


def search_repositories(query, limit=10):
    params = urllib.parse.urlencode({"q": query, "per_page": min(max(limit, 1), 100), "sort": "updated"})
    result = get_json(f"{API}/search/repositories?{params}")
    return result.get("items", [])[:limit]


def readme_for(full_name):
    try:
        value = get_json(f"{API}/repos/{full_name}/readme")
        content = base64.b64decode(value.get("content", "")).decode("utf-8", "replace")
        return content, value.get("html_url") or value.get("download_url")
    except urllib.error.HTTPError as exc:
        if exc.code in (404, 403):
            return None, None
        raise


def to_record(repo, query, retrieved_at=None):
    license_data = repo.get("license") or {}
    license_spdx = license_data.get("spdx_id")
    return {
        "source": "github", "source_id": str(repo["id"]),
        "name": repo.get("name"), "full_name": repo.get("full_name"),
        "description": repo.get("description"), "html_url": repo.get("html_url"),
        "api_url": repo.get("url"), "clone_url": repo.get("clone_url"),
        "homepage": repo.get("homepage"), "owner": (repo.get("owner") or {}).get("login"),
        "language": repo.get("language"),
        "license_spdx": license_spdx if license_spdx not in (None, "NOASSERTION") else None,
        "license_name": license_data.get("name"), "license_url": license_data.get("url"),
        "license_state": "identified" if license_spdx and license_spdx != "NOASSERTION" else "not_detected",
        "stars": repo.get("stargazers_count"), "forks": repo.get("forks_count"),
        "open_issues": repo.get("open_issues_count"), "archived": repo.get("archived", False),
        "created_at": repo.get("created_at"), "updated_at": repo.get("updated_at"),
        "pushed_at": repo.get("pushed_at"), "default_branch": repo.get("default_branch"),
        "readme_url": None, "readme": None, "search_query": query,
        "retrieved_at": retrieved_at or datetime.now(timezone.utc).isoformat(),
    }


def discover(query, limit=10, db_path="pirates/data/pirates.sqlite3", json_path=None):
    db = connect(db_path)
    retrieved_at = datetime.now(timezone.utc).isoformat()
    records = []
    for repo in search_repositories(query, limit):
        record = to_record(repo, query, retrieved_at)
        record["readme"], record["readme_url"] = readme_for(record["full_name"])
        save_project(db, record)
        records.append(record)
    if json_path:
        export_json(db, json_path)
    db.close()
    return records


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("query", help='GitHub search query, e.g. "offline file manager language:Python"')
    parser.add_argument("--limit", type=int, default=10)
    parser.add_argument("--db", default="pirates/data/pirates.sqlite3")
    parser.add_argument("--json", dest="json_path", default="pirates/data/catalogue.json")
    args = parser.parse_args(argv)
    try:
        records = discover(args.query, args.limit, args.db, args.json_path)
    except urllib.error.HTTPError as exc:
        parser.error(f"GitHub API returned HTTP {exc.code}; respect API limits and retry later")
    print(json.dumps({"saved": len(records), "database": args.db, "json": args.json_path,
                      "projects": [r["full_name"] for r in records]}, indent=2))


if __name__ == "__main__":
    main()

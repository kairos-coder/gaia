#!/usr/bin/env python3
"""Operator CLI: register an agent or rotate a token, locally.

Usage: python3 scripts/register_agent.py <id> <display name>
       python3 scripts/register_agent.py --rotate <id>
Prints the new token once. Only its SHA-256 hash is stored in SQLite.
Run on the host that owns data/continuity.db; never commit the token.
"""
import hashlib, secrets, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from kernel import database

def main():
    database.init_db()
    if len(sys.argv) == 3 and sys.argv[1] == "--rotate":
        token = secrets.token_urlsafe(32)
        with database.connect() as conn:
            cur = conn.execute("UPDATE agents SET token_hash=? WHERE id=?",
                (hashlib.sha256(token.encode()).hexdigest(), sys.argv[2]))
            if cur.rowcount == 0:
                print("no such agent"); return 1
        print(token); return 0
    if len(sys.argv) == 3:
        print(database.register_agent(sys.argv[1], sys.argv[2], "operator-cli"))
        return 0
    print(__doc__); return 2

if __name__ == "__main__":
    raise SystemExit(main())

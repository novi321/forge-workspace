"""Stdlib sqlite3 persistent memory and JSON session state."""

import json
import sqlite3
import time
from pathlib import Path


class MemoryStore:
    def __init__(self, db_path: str = "forge_memory.db"):
        self.db_path = Path(db_path)
        self.conn = sqlite3.connect(str(self.db_path))
        self.conn.row_factory = sqlite3.Row
        self._init_schema()

    def _init_schema(self) -> None:
        with self.conn:
            self.conn.execute(
                """
                CREATE TABLE IF NOT EXISTS memories (
                    key TEXT PRIMARY KEY,
                    value TEXT NOT NULL,
                    tags TEXT DEFAULT '',
                    updated_at REAL NOT NULL
                )
                """
            )
            self.conn.execute(
                """
                CREATE TABLE IF NOT EXISTS sessions (
                    session_id TEXT PRIMARY KEY,
                    state_json TEXT NOT NULL,
                    updated_at REAL NOT NULL
                )
                """
            )

    def save_memory(self, key: str, value: str, tags: str = "") -> dict:
        now = time.time()
        with self.conn:
            self.conn.execute(
                """
                INSERT INTO memories (key, value, tags, updated_at)
                VALUES (?, ?, ?, ?)
                ON CONFLICT(key) DO UPDATE SET
                    value = excluded.value,
                    tags = excluded.tags,
                    updated_at = excluded.updated_at
                """,
                (key, value, tags, now),
            )
        return {"ok": True, "key": key, "updated_at": now}

    def search_memory(self, query: str = "", limit: int = 10) -> dict:
        q = f"%{query.strip()}%"
        cur = self.conn.execute(
            """
            SELECT key, value, tags, updated_at
            FROM memories
            WHERE key LIKE ? OR value LIKE ? OR tags LIKE ?
            ORDER BY updated_at DESC
            LIMIT ?
            """,
            (q, q, q, max(1, min(int(limit), 50))),
        )
        rows = [dict(r) for r in cur.fetchall()]
        return {"ok": True, "count": len(rows), "items": rows}

    def save_session(self, session_id: str, state: dict) -> None:
        with self.conn:
            self.conn.execute(
                """
                INSERT INTO sessions (session_id, state_json, updated_at)
                VALUES (?, ?, ?)
                ON CONFLICT(session_id) DO UPDATE SET
                    state_json = excluded.state_json,
                    updated_at = excluded.updated_at
                """,
                (session_id, json.dumps(state), time.time()),
            )

    def load_session(self, session_id: str) -> dict:
        cur = self.conn.execute(
            "SELECT state_json FROM sessions WHERE session_id = ?",
            (session_id,),
        )
        row = cur.fetchone()
        if not row:
            return {"messages": [], "turns": 0}
        try:
            return json.loads(row["state_json"])
        except Exception:
            return {"messages": [], "turns": 0}

    def close(self) -> None:
        self.conn.close()

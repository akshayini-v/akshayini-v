"""Append-only audit log of security-relevant and data-changing actions."""
from __future__ import annotations

import json
import sqlite3


def log(conn: sqlite3.Connection, action: str, *, user: dict | None = None, hospital_id: int | None = None,
        entity: str | None = None, entity_id=None, ip: str | None = None, details=None,
        user_email: str | None = None) -> None:
    if isinstance(details, (dict, list)):
        details = json.dumps(details, separators=(",", ":"))
    conn.execute(
        "INSERT INTO audit_logs (hospital_id, user_id, user_email, action, entity, entity_id, ip, details) "
        "VALUES (?,?,?,?,?,?,?,?)",
        (hospital_id if hospital_id is not None else (user or {}).get("hospital_id"),
         (user or {}).get("id"), user_email or (user or {}).get("email"), action, entity,
         None if entity_id is None else str(entity_id), ip, details or ""))


def list_logs(conn: sqlite3.Connection, hospital_id: int, limit: int = 200, offset: int = 0,
              action: str | None = None) -> dict:
    where, args = "hospital_id = ?", [hospital_id]
    if action:
        where += " AND action = ?"
        args.append(action)
    total = conn.execute(f"SELECT COUNT(*) FROM audit_logs WHERE {where}", args).fetchone()[0]
    items = conn.execute(f"SELECT * FROM audit_logs WHERE {where} ORDER BY id DESC LIMIT ? OFFSET ?",
                         args + [limit, offset]).fetchall()
    actions = [r[0] for r in conn.execute(
        "SELECT DISTINCT action FROM audit_logs WHERE hospital_id = ? ORDER BY action", (hospital_id,))]
    return {"total": total, "items": [dict(r) for r in items], "actions": actions}

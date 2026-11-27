"""Hospitals, staff accounts and login."""
from __future__ import annotations

import sqlite3
from datetime import datetime, timedelta, timezone

from .. import config
from ..security import hash_password, password_problems, verify_password


class ServiceError(Exception):
    """Raised for expected business-rule failures; carries an HTTP status."""

    def __init__(self, status: int, message: str, fields: dict | None = None):
        super().__init__(message)
        self.status, self.message, self.fields = status, message, fields or {}


USER_COLS = "u.id, u.hospital_id, u.email, u.full_name, u.role, u.is_active, u.created_at, u.last_login_at"


def _now() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _check_password(pw: str) -> None:
    probs = password_problems(pw)
    if probs:
        raise ServiceError(422, "Password is too weak.", {"password": "Password needs " + ", ".join(probs) + "."})


def get_user(conn: sqlite3.Connection, user_id: int) -> dict | None:
    r = conn.execute(f"SELECT {USER_COLS}, h.name AS hospital_name, h.city AS hospital_city "
                     "FROM users u JOIN hospitals h ON h.id = u.hospital_id WHERE u.id = ?", (user_id,)).fetchone()
    return dict(r) if r else None


def register_hospital(conn, hospital_name: str, city: str, admin_name: str, email: str, password: str) -> dict:
    _check_password(password)
    if conn.execute("SELECT 1 FROM hospitals WHERE name = ? COLLATE NOCASE", (hospital_name,)).fetchone():
        raise ServiceError(409, "A hospital with this name is already registered.",
                           {"hospital_name": "This hospital name is already registered."})
    if conn.execute("SELECT 1 FROM users WHERE email = ?", (email,)).fetchone():
        raise ServiceError(409, "This email is already in use.", {"email": "This email is already in use."})
    hid = conn.execute("INSERT INTO hospitals (name, city) VALUES (?, ?)", (hospital_name, city)).lastrowid
    uid = conn.execute("INSERT INTO users (hospital_id, email, full_name, role, password_hash) VALUES (?,?,?,?,?)",
                       (hid, email, admin_name, "admin", hash_password(password))).lastrowid
    return get_user(conn, uid)


def _recent_failures(conn, email: str) -> int:
    since = (datetime.now(timezone.utc) - timedelta(minutes=config.LOCKOUT_MINUTES)).strftime("%Y-%m-%dT%H:%M:%SZ")
    return conn.execute("SELECT COUNT(*) FROM login_failures WHERE email = ? AND ts >= ?", (email, since)).fetchone()[0]


def authenticate(conn, email: str, password: str) -> dict:
    """Return the user, or raise ServiceError. Same message for unknown email and wrong password."""
    email = email.strip().lower()
    if _recent_failures(conn, email) >= config.MAX_LOGIN_FAILURES:
        raise ServiceError(429, f"Too many failed attempts. Try again in {config.LOCKOUT_MINUTES} minutes.")
    r = conn.execute("SELECT id, password_hash, is_active FROM users WHERE email = ?", (email,)).fetchone()
    if not r or not verify_password(password, r["password_hash"]):
        conn.execute("INSERT INTO login_failures (email) VALUES (?)", (email,))
        conn.commit()   # keep the failure record even though the request ends with an error
        raise ServiceError(401, "Incorrect email or password.")
    if not r["is_active"]:
        raise ServiceError(403, "This account has been deactivated. Contact your hospital administrator.")
    conn.execute("DELETE FROM login_failures WHERE email = ?", (email,))
    conn.execute("UPDATE users SET last_login_at = ? WHERE id = ?", (_now(), r["id"]))
    return get_user(conn, r["id"])


def list_users(conn, hospital_id: int) -> list[dict]:
    return [dict(r) for r in conn.execute(
        f"SELECT {USER_COLS} FROM users u WHERE u.hospital_id = ? ORDER BY u.role, u.full_name", (hospital_id,))]


def create_user(conn, hospital_id: int, full_name: str, email: str, role: str, password: str) -> dict:
    _check_password(password)
    if conn.execute("SELECT 1 FROM users WHERE email = ?", (email,)).fetchone():
        raise ServiceError(409, "This email is already in use.", {"email": "This email is already in use."})
    uid = conn.execute("INSERT INTO users (hospital_id, email, full_name, role, password_hash) VALUES (?,?,?,?,?)",
                       (hospital_id, email, full_name, role, hash_password(password))).lastrowid
    return get_user(conn, uid)


def update_user(conn, actor: dict, user_id: int, is_active: bool | None, role: str | None) -> dict:
    target = conn.execute("SELECT * FROM users WHERE id = ? AND hospital_id = ?",
                          (user_id, actor["hospital_id"])).fetchone()
    if not target:
        raise ServiceError(404, "User not found.")
    if target["id"] == actor["id"] and (is_active is False or (role and role != "admin")):
        raise ServiceError(400, "You cannot deactivate your own account or remove your own admin role.")
    removing_admin = target["role"] == "admin" and target["is_active"] and (
        is_active is False or (role is not None and role != "admin"))
    if removing_admin:
        admins = conn.execute("SELECT COUNT(*) FROM users WHERE hospital_id = ? AND role = 'admin' AND is_active = 1",
                              (actor["hospital_id"],)).fetchone()[0]
        if admins <= 1:
            raise ServiceError(400, "A hospital must keep at least one active administrator.")
    if is_active is not None:
        conn.execute("UPDATE users SET is_active = ? WHERE id = ?", (1 if is_active else 0, user_id))
    if role is not None:
        conn.execute("UPDATE users SET role = ? WHERE id = ?", (role, user_id))
    return get_user(conn, user_id)

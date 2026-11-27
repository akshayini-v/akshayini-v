"""SQLite database: schema, connection helper.

Uses Python's built-in sqlite3 module (no ORM needed). Screening assessments and audit
logs are append-only: database triggers block UPDATE and DELETE on those tables, so a
past screening can never be overwritten, even by a bug in the application code.
"""
from __future__ import annotations

import sqlite3
from contextlib import contextmanager
from typing import Iterator

from . import config

SCHEMA = """
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS hospitals (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT NOT NULL UNIQUE,
    city        TEXT NOT NULL DEFAULT '',
    created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);

CREATE TABLE IF NOT EXISTS users (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    hospital_id    INTEGER NOT NULL REFERENCES hospitals(id),
    email          TEXT NOT NULL UNIQUE COLLATE NOCASE,
    full_name      TEXT NOT NULL,
    role           TEXT NOT NULL CHECK (role IN ('admin','doctor','staff')),
    password_hash  TEXT NOT NULL,
    is_active      INTEGER NOT NULL DEFAULT 1,
    created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
    last_login_at  TEXT
);

CREATE TABLE IF NOT EXISTS patients (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    hospital_id   INTEGER NOT NULL REFERENCES hospitals(id),
    reference_id  TEXT NOT NULL,
    sex           TEXT NOT NULL DEFAULT 'unspecified' CHECK (sex IN ('female','male','other','unspecified')),
    birth_year    INTEGER,
    notes         TEXT NOT NULL DEFAULT '',
    created_by    INTEGER REFERENCES users(id),
    created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
    UNIQUE (hospital_id, reference_id)
);

CREATE TABLE IF NOT EXISTS assessments (
    id                 INTEGER PRIMARY KEY AUTOINCREMENT,
    patient_id         INTEGER NOT NULL REFERENCES patients(id),
    hospital_id        INTEGER NOT NULL REFERENCES hospitals(id),
    created_by         INTEGER REFERENCES users(id),
    assessed_at        TEXT NOT NULL,
    created_at         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
    pregnancies        REAL NOT NULL,
    glucose            REAL NOT NULL,
    blood_pressure     REAL NOT NULL,
    skin_thickness     REAL NOT NULL,
    insulin            REAL NOT NULL,
    bmi                REAL NOT NULL,
    pedigree           REAL NOT NULL,
    age                REAL NOT NULL,
    probability        REAL NOT NULL,
    risk_band          TEXT NOT NULL,
    federated_probability REAL,
    model_version      TEXT NOT NULL,
    contributions_json TEXT NOT NULL,
    warnings_json      TEXT NOT NULL DEFAULT '[]',
    notes              TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS ix_assess_patient ON assessments(patient_id, assessed_at);
CREATE INDEX IF NOT EXISTS ix_assess_hospital ON assessments(hospital_id, assessed_at);

CREATE TABLE IF NOT EXISTS audit_logs (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    ts          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
    hospital_id INTEGER,
    user_id     INTEGER,
    user_email  TEXT,
    action      TEXT NOT NULL,
    entity      TEXT,
    entity_id   TEXT,
    ip          TEXT,
    details     TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS ix_audit_hospital ON audit_logs(hospital_id, ts);

CREATE TABLE IF NOT EXISTS login_failures (
    email      TEXT NOT NULL COLLATE NOCASE,
    ts         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);

-- Screening history is never overwritten or deleted.
CREATE TRIGGER IF NOT EXISTS assessments_no_update BEFORE UPDATE ON assessments
BEGIN SELECT RAISE(ABORT, 'assessments are append-only'); END;
CREATE TRIGGER IF NOT EXISTS assessments_no_delete BEFORE DELETE ON assessments
BEGIN SELECT RAISE(ABORT, 'assessments are append-only'); END;
CREATE TRIGGER IF NOT EXISTS audit_no_update BEFORE UPDATE ON audit_logs
BEGIN SELECT RAISE(ABORT, 'audit log is append-only'); END;
CREATE TRIGGER IF NOT EXISTS audit_no_delete BEFORE DELETE ON audit_logs
BEGIN SELECT RAISE(ABORT, 'audit log is append-only'); END;
"""


def connect(path=None) -> sqlite3.Connection:
    conn = sqlite3.connect(str(path or config.DB_PATH), timeout=10, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA journal_mode = WAL")
    return conn


def init_db(path=None) -> None:
    conn = connect(path)
    try:
        conn.executescript(SCHEMA)
        conn.commit()
    finally:
        conn.close()


@contextmanager
def session(path=None) -> Iterator[sqlite3.Connection]:
    """One connection per request; commit on success, roll back on error."""
    conn = connect(path)
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def get_db() -> Iterator[sqlite3.Connection]:
    """FastAPI dependency."""
    with session() as conn:
        yield conn


def row(r) -> dict | None:
    return dict(r) if r is not None else None


def rows(rs) -> list[dict]:
    return [dict(r) for r in rs]

"""Patients (pseudonymous reference IDs only) and their append-only screening history."""
from __future__ import annotations

import json
import sqlite3
from datetime import date, datetime, timezone

from ..ml import predictor
from .users import ServiceError

FACTOR_COLS = {"pregnancies": "pregnancies", "glucose": "glucose", "blood_pressure": "blood_pressure",
               "skin_thickness": "skin_thickness", "insulin": "insulin", "bmi": "bmi",
               "pedigree": "pedigree", "age": "age"}


# ------------------------------------------------------------------ patients
def list_patients(conn: sqlite3.Connection, hospital_id: int, search: str = "", band: str = "",
                  limit: int = 100, offset: int = 0) -> dict:
    """Patients with visit count and their latest + previous risk estimate."""
    base = """
      WITH ranked AS (
        SELECT a.*, ROW_NUMBER() OVER (PARTITION BY a.patient_id ORDER BY a.assessed_at DESC, a.id DESC) AS rn,
               COUNT(*) OVER (PARTITION BY a.patient_id) AS visits
        FROM assessments a WHERE a.hospital_id = :hid)
      SELECT p.id, p.reference_id, p.sex, p.birth_year, p.notes, p.created_at,
             COALESCE(l.visits, 0) AS visits, l.assessed_at AS last_assessed_at,
             l.probability AS last_probability, l.risk_band AS last_risk_band,
             l.glucose AS last_glucose, l.bmi AS last_bmi,
             pr.probability AS previous_probability
      FROM patients p
      LEFT JOIN ranked l  ON l.patient_id = p.id AND l.rn = 1
      LEFT JOIN ranked pr ON pr.patient_id = p.id AND pr.rn = 2
      WHERE p.hospital_id = :hid"""
    args = {"hid": hospital_id}
    if search:
        base += " AND p.reference_id LIKE :q"
        args["q"] = f"%{search.strip().upper()}%"
    if band == "none":
        base += " AND l.risk_band IS NULL"
    elif band:
        base += " AND l.risk_band = :band"
        args["band"] = band
    total = conn.execute(f"SELECT COUNT(*) FROM ({base})", args).fetchone()[0]
    items = conn.execute(base + " ORDER BY COALESCE(l.assessed_at, p.created_at) DESC LIMIT :lim OFFSET :off",
                         {**args, "lim": limit, "off": offset}).fetchall()
    out = []
    for r in items:
        d = dict(r)
        d["change"] = (round(d["last_probability"] - d["previous_probability"], 4)
                       if d["previous_probability"] is not None else None)
        out.append(d)
    return {"total": total, "items": out}


def get_patient(conn, hospital_id: int, reference_id: str) -> dict:
    r = conn.execute("SELECT p.*, u.full_name AS created_by_name FROM patients p LEFT JOIN users u ON u.id = p.created_by "
                     "WHERE p.hospital_id = ? AND p.reference_id = ?",
                     (hospital_id, reference_id.strip().upper())).fetchone()
    if not r:
        raise ServiceError(404, f"No patient with reference ID {reference_id.upper()} in your hospital.")
    return dict(r)


def create_patient(conn, user: dict, reference_id: str, sex: str, birth_year: int | None, notes: str) -> dict:
    if conn.execute("SELECT 1 FROM patients WHERE hospital_id = ? AND reference_id = ?",
                    (user["hospital_id"], reference_id)).fetchone():
        raise ServiceError(409, f"Patient {reference_id} already exists.",
                           {"reference_id": "This reference ID already exists in your hospital."})
    conn.execute("INSERT INTO patients (hospital_id, reference_id, sex, birth_year, notes, created_by) "
                 "VALUES (?,?,?,?,?,?)", (user["hospital_id"], reference_id, sex, birth_year, notes, user["id"]))
    return get_patient(conn, user["hospital_id"], reference_id)


def next_reference_id(conn, hospital_id: int) -> str:
    n = conn.execute("SELECT COUNT(*) FROM patients WHERE hospital_id = ?", (hospital_id,)).fetchone()[0] + 1
    while True:
        ref = f"GT-{n:05d}"
        if not conn.execute("SELECT 1 FROM patients WHERE hospital_id = ? AND reference_id = ?",
                            (hospital_id, ref)).fetchone():
            return ref
        n += 1


# ------------------------------------------------------------------ assessments
def serialize(r) -> dict:
    d = dict(r)
    d["factors"] = {k: d.pop(col) for k, col in FACTOR_COLS.items()}
    d["contributions"] = json.loads(d.pop("contributions_json"))
    d["warnings"] = json.loads(d.pop("warnings_json") or "[]")
    return d


ASSESS_SELECT = ("SELECT a.*, p.reference_id, u.full_name AS created_by_name FROM assessments a "
                 "JOIN patients p ON p.id = a.patient_id LEFT JOIN users u ON u.id = a.created_by ")


def run_prediction(factors: dict) -> predictor.Prediction:
    errors = predictor.validate(factors)
    if errors:
        raise ServiceError(422, "Some screening values are missing or out of range.", errors)
    return predictor.predict(factors)


def create_assessment(conn, user: dict, patient: dict, factors: dict, assessed_on: date | None, notes: str) -> dict:
    pred = run_prediction(factors)
    today = datetime.now(timezone.utc).date()
    if assessed_on and assessed_on > today:
        raise ServiceError(422, "The visit date cannot be in the future.", {"assessed_on": "Date cannot be in the future."})
    if assessed_on and assessed_on < date(2000, 1, 1):
        raise ServiceError(422, "The visit date is too far in the past.", {"assessed_on": "Use a date after 2000."})
    if assessed_on and assessed_on != today:
        assessed_at = f"{assessed_on.isoformat()}T12:00:00Z"
    else:
        assessed_at = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    aid = conn.execute(
        "INSERT INTO assessments (patient_id, hospital_id, created_by, assessed_at, pregnancies, glucose, blood_pressure, "
        "skin_thickness, insulin, bmi, pedigree, age, probability, risk_band, federated_probability, model_version, "
        "contributions_json, warnings_json, notes) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        (patient["id"], user["hospital_id"], user["id"], assessed_at,
         *[float(factors[k]) for k in FACTOR_COLS], pred.probability, pred.risk_band, pred.federated_probability,
         pred.model_version, json.dumps(pred.contributions), json.dumps(pred.warnings), notes)).lastrowid
    out = get_assessment(conn, user["hospital_id"], aid)
    out["explanation"] = pred.explanation
    return out


def get_assessment(conn, hospital_id: int, assessment_id: int) -> dict:
    r = conn.execute(ASSESS_SELECT + "WHERE a.id = ? AND a.hospital_id = ?", (assessment_id, hospital_id)).fetchone()
    if not r:
        raise ServiceError(404, "Screening record not found.")
    return serialize(r)


def patient_assessments(conn, hospital_id: int, patient_id: int) -> list[dict]:
    """Oldest first, so the history reads left to right."""
    rs = conn.execute(ASSESS_SELECT + "WHERE a.patient_id = ? AND a.hospital_id = ? ORDER BY a.assessed_at, a.id",
                      (patient_id, hospital_id)).fetchall()
    out = []
    for i, r in enumerate(rs, start=1):
        d = serialize(r)
        d["visit_number"] = i
        d["explanation"] = predictor.explain(d["probability"], d["risk_band"], d["contributions"])
        out.append(d)
    return out


def previous_assessment(conn, hospital_id: int, a: dict) -> dict | None:
    r = conn.execute(ASSESS_SELECT + "WHERE a.patient_id = ? AND a.hospital_id = ? AND "
                     "(a.assessed_at < ? OR (a.assessed_at = ? AND a.id < ?)) ORDER BY a.assessed_at DESC, a.id DESC LIMIT 1",
                     (a["patient_id"], hospital_id, a["assessed_at"], a["assessed_at"], a["id"])).fetchone()
    return serialize(r) if r else None


def visit_number(conn, hospital_id: int, a: dict) -> int:
    return conn.execute("SELECT COUNT(*) FROM assessments WHERE patient_id = ? AND hospital_id = ? AND "
                        "(assessed_at < ? OR (assessed_at = ? AND id <= ?))",
                        (a["patient_id"], hospital_id, a["assessed_at"], a["assessed_at"], a["id"])).fetchone()[0]


def list_assessments(conn, hospital_id: int, search: str = "", band: str = "", limit: int = 50, offset: int = 0) -> dict:
    where, args = "a.hospital_id = ?", [hospital_id]
    if search:
        where += " AND p.reference_id LIKE ?"
        args.append(f"%{search.strip().upper()}%")
    if band:
        where += " AND a.risk_band = ?"
        args.append(band)
    total = conn.execute(f"SELECT COUNT(*) FROM assessments a JOIN patients p ON p.id = a.patient_id WHERE {where}",
                         args).fetchone()[0]
    rs = conn.execute(ASSESS_SELECT + f"WHERE {where} ORDER BY a.assessed_at DESC, a.id DESC LIMIT ? OFFSET ?",
                      args + [limit, offset]).fetchall()
    return {"total": total, "items": [serialize(r) for r in rs]}

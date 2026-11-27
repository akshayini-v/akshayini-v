"""Synthetic demo data: two hospitals, staff accounts, and patients with several visits each.

All patients are synthetic. Starting values are drawn from complete rows of the public Pima
dataset and then changed over time with a random trend (improving, stable or worsening),
so the longitudinal charts have something realistic to show. No real person is represented.

Run directly to (re)create the demo data in an empty database:
    python -m app.seed
"""
from __future__ import annotations

import csv
import json
import random
from datetime import datetime, timedelta, timezone

from . import config, db
from .ml import predictor
from .security import hash_password

DEMO_PASSWORD = "GlucoDemo2026"
DEMO_HOSPITALS = [
    {"name": "Riverside General Hospital (Demo)", "city": "Hyderabad",
     "users": [("Dr. Asha Rao (Admin)", "admin@riverside.demo", "admin"),
               ("Dr. Vikram Menon", "doctor@riverside.demo", "doctor"),
               ("Nurse Priya Das", "staff@riverside.demo", "staff")],
     "patients": 16},
    {"name": "Lakeview Clinic (Demo)", "city": "Pune",
     "users": [("Dr. Kiran Shah (Admin)", "admin@lakeview.demo", "admin")],
     "patients": 5},
]

KEYS = predictor.ORDER
COLS = ["Pregnancies", "Glucose", "BloodPressure", "SkinThickness", "Insulin", "BMI", "DiabetesPedigreeFunction", "Age"]


def _complete_rows() -> list[list[float]]:
    path = config.BASE_DIR / "ml" / "data" / "pima_indians_diabetes.csv"
    with open(path) as f:
        rows = [[float(r[c]) for c in COLS] for r in csv.DictReader(f)]
    return [r for r in rows if all(r[i] > 0 for i in (1, 2, 3, 4, 5))]


def _clip(k: str, v: float) -> float:
    lo, hi = predictor.FIELDS[k][3], predictor.FIELDS[k][4]
    v = min(max(v, lo), hi)
    return round(v) if predictor.FIELDS[k][5] or k in ("glucose", "blood_pressure", "skin_thickness", "insulin") else round(v, 1 if k == "bmi" else 3)


def seed(conn, rng: random.Random) -> None:
    rows = _complete_rows()
    now = datetime.now(timezone.utc).replace(microsecond=0)
    for h in DEMO_HOSPITALS:
        hid = conn.execute("INSERT INTO hospitals (name, city) VALUES (?, ?)", (h["name"], h["city"])).lastrowid
        uids = []
        for name, email, role in h["users"]:
            uids.append(conn.execute("INSERT INTO users (hospital_id, email, full_name, role, password_hash) VALUES (?,?,?,?,?)",
                                     (hid, email, name, role, hash_password(DEMO_PASSWORD))).lastrowid)
        screeners = uids[1:] or uids
        prefix = "RGH" if "Riverside" in h["name"] else "LVC"
        for i in range(h["patients"]):
            base = rng.choice(rows)
            ref = f"{prefix}-{1001 + i}"
            n_visits = rng.choice([1, 2, 3, 3, 4, 4, 5, 6])
            trend = rng.choice(["improving", "stable", "worsening", "worsening", "improving"])
            g_step = {"improving": -rng.uniform(4, 10), "stable": rng.uniform(-2, 2), "worsening": rng.uniform(4, 11)}[trend]
            b_step = {"improving": -rng.uniform(0.3, 0.9), "stable": rng.uniform(-0.2, 0.2), "worsening": rng.uniform(0.3, 0.8)}[trend]
            start = now - timedelta(days=rng.randint(90 * n_visits, 120 * n_visits + 60))
            created = start - timedelta(days=rng.randint(0, 5))
            pid = conn.execute("INSERT INTO patients (hospital_id, reference_id, sex, birth_year, notes, created_by, created_at) "
                               "VALUES (?,?,?,?,?,?,?)",
                               (hid, ref, "female", now.year - int(base[7]), "Synthetic demo patient", rng.choice(screeners),
                                created.strftime("%Y-%m-%dT%H:%M:%SZ"))).lastrowid
            t = start
            vals = dict(zip(KEYS, base))
            for v in range(n_visits):
                if v:
                    gap = rng.randint(60, 150)
                    t += timedelta(days=gap)
                    vals["glucose"] += g_step + rng.gauss(0, 5)
                    vals["bmi"] += b_step + rng.gauss(0, 0.3)
                    vals["blood_pressure"] += rng.gauss(0.5 if trend == "worsening" else 0, 2.5)
                    vals["insulin"] += (g_step * 1.5) + rng.gauss(0, 12)
                    vals["skin_thickness"] += b_step * 0.8 + rng.gauss(0, 0.8)
                    vals["age"] = base[7] + (t - start).days / 365.25
                factors = {k: _clip(k, vals[k]) for k in KEYS}
                factors["age"] = int(vals["age"])
                pred = predictor.predict(factors)
                conn.execute(
                    "INSERT INTO assessments (patient_id, hospital_id, created_by, assessed_at, created_at, pregnancies, glucose, "
                    "blood_pressure, skin_thickness, insulin, bmi, pedigree, age, probability, risk_band, federated_probability, "
                    "model_version, contributions_json, warnings_json, notes) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                    (pid, hid, rng.choice(screeners), t.strftime("%Y-%m-%dT%H:%M:%SZ"), t.strftime("%Y-%m-%dT%H:%M:%SZ"),
                     *[float(factors[k]) for k in KEYS], pred.probability, pred.risk_band, pred.federated_probability,
                     pred.model_version, json.dumps(pred.contributions), json.dumps(pred.warnings),
                     "" if v else "Baseline screening (synthetic)"))
        conn.execute("INSERT INTO audit_logs (hospital_id, action, details) VALUES (?, 'system.seed', ?)",
                     (hid, f"Synthetic demo data created: {h['patients']} patients"))


def seed_if_empty(path=None) -> bool:
    with db.session(path) as conn:
        if conn.execute("SELECT COUNT(*) FROM hospitals").fetchone()[0]:
            return False
        seed(conn, random.Random(2026))
        return True


if __name__ == "__main__":
    db.init_db()
    print("Seeded demo data." if seed_if_empty() else "Database already has data; nothing changed.")
    print(f"Demo logins (password {DEMO_PASSWORD}):")
    for h in DEMO_HOSPITALS:
        for name, email, role in h["users"]:
            print(f"  {email:28s} {role:7s} {h['name']}")

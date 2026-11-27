"""Longitudinal analytics for one patient, and the hospital dashboard summary."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from ..ml.predictor import FIELDS
from .patients import FACTOR_COLS


def _slope_per_year(points: list[tuple[datetime, float]]) -> float | None:
    """Least-squares slope (units per year). None if fewer than 2 visits or all on one day."""
    if len(points) < 2:
        return None
    t0 = points[0][0]
    xs = [(t - t0).total_seconds() / (365.25 * 86400) for t, _ in points]
    ys = [v for _, v in points]
    mx, my = sum(xs) / len(xs), sum(ys) / len(ys)
    den = sum((x - mx) ** 2 for x in xs)
    if den == 0:
        return None
    return sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / den


def _dt(s: str) -> datetime:
    return datetime.strptime(s, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)


def patient_analytics(history: list[dict]) -> dict:
    """`history` is oldest first (from patients.patient_assessments)."""
    if not history:
        return {"visits": 0, "factors": [], "risk": None, "band_changes": [], "summary": "No screenings recorded yet."}
    first, last = history[0], history[-1]
    prev = history[-2] if len(history) > 1 else None

    factors = []
    for key in FACTOR_COLS:
        label, unit = FIELDS[key][1], FIELDS[key][2]
        vals = [h["factors"][key] for h in history]
        pts = [(_dt(h["assessed_at"]), h["factors"][key]) for h in history]
        factors.append({
            "key": key, "label": label, "unit": unit,
            "first": vals[0], "latest": vals[-1], "previous": prev["factors"][key] if prev else None,
            "change_since_first": round(vals[-1] - vals[0], 3),
            "change_since_previous": round(vals[-1] - prev["factors"][key], 3) if prev else None,
            "min": min(vals), "max": max(vals),
            "slope_per_year": (round(s, 3) if (s := _slope_per_year(pts)) is not None else None),
        })

    probs = [h["probability"] for h in history]
    risk = {
        "first": probs[0], "latest": probs[-1], "previous": prev["probability"] if prev else None,
        "change_since_first": round(probs[-1] - probs[0], 4),
        "change_since_previous": round(probs[-1] - prev["probability"], 4) if prev else None,
        "min": min(probs), "max": max(probs), "latest_band": last["risk_band"],
        "slope_per_year": (round(s, 4) if (s := _slope_per_year([(_dt(h["assessed_at"]), h["probability"]) for h in history])) is not None else None),
    }
    band_changes = [{"from": a["risk_band"], "to": b["risk_band"], "on": b["assessed_at"], "visit": b["visit_number"]}
                    for a, b in zip(history, history[1:]) if a["risk_band"] != b["risk_band"]]

    days = (_dt(last["assessed_at"]) - _dt(first["assessed_at"])).days
    if len(history) == 1:
        summary = f"One screening on record ({last['risk_band'].lower()} range, {round(probs[-1] * 100)}%)."
    else:
        d = risk["change_since_first"] * 100
        trend = "risen" if d > 2 else ("fallen" if d < -2 else "stayed about the same")
        g = next(f for f in factors if f["key"] == "glucose")
        b = next(f for f in factors if f["key"] == "bmi")
        summary = (f"{len(history)} screenings over {days} days. The risk estimate has {trend} "
                   f"({round(probs[0] * 100)}% to {round(probs[-1] * 100)}%). Glucose changed by "
                   f"{g['change_since_first']:+g} mg/dL and BMI by {b['change_since_first']:+.1f} kg/m² since the first visit.")
    return {"visits": len(history), "first_assessed_at": first["assessed_at"], "last_assessed_at": last["assessed_at"],
            "span_days": days, "factors": factors, "risk": risk, "band_changes": band_changes, "summary": summary}


def dashboard_summary(conn, hospital_id: int) -> dict:
    now = datetime.now(timezone.utc)
    d30 = (now - timedelta(days=30)).strftime("%Y-%m-%dT%H:%M:%SZ")
    q = lambda sql, *a: conn.execute(sql, a).fetchone()[0]
    patients = q("SELECT COUNT(*) FROM patients WHERE hospital_id = ?", hospital_id)
    assessments = q("SELECT COUNT(*) FROM assessments WHERE hospital_id = ?", hospital_id)
    last30 = q("SELECT COUNT(*) FROM assessments WHERE hospital_id = ? AND assessed_at >= ?", hospital_id, d30)

    latest = conn.execute("""
        SELECT risk_band, COUNT(*) AS n FROM (
          SELECT a.risk_band, ROW_NUMBER() OVER (PARTITION BY a.patient_id ORDER BY a.assessed_at DESC, a.id DESC) rn
          FROM assessments a WHERE a.hospital_id = ?) WHERE rn = 1 GROUP BY risk_band""", (hospital_id,)).fetchall()
    bands = {"Low": 0, "Moderate": 0, "High": 0}
    for r in latest:
        bands[r["risk_band"]] = r["n"]

    # screenings per month, last 12 months (including empty months)
    months = []
    y, m = now.year, now.month
    for _ in range(12):
        months.append(f"{y:04d}-{m:02d}")
        m -= 1
        if m == 0:
            y, m = y - 1, 12
    months.reverse()
    counts = {r[0]: r[1] for r in conn.execute(
        "SELECT substr(assessed_at,1,7) mon, COUNT(*) FROM assessments WHERE hospital_id = ? AND substr(assessed_at,1,7) >= ? "
        "GROUP BY mon", (hospital_id, months[0]))}
    monthly = [{"month": mo, "count": counts.get(mo, 0)} for mo in months]

    # patients whose estimate rose the most between their last two visits
    rising = [dict(r) for r in conn.execute("""
        WITH ranked AS (
          SELECT a.patient_id, a.probability, a.risk_band, a.assessed_at,
                 ROW_NUMBER() OVER (PARTITION BY a.patient_id ORDER BY a.assessed_at DESC, a.id DESC) rn
          FROM assessments a WHERE a.hospital_id = ?)
        SELECT p.reference_id, l.probability AS latest, pr.probability AS previous, l.risk_band, l.assessed_at,
               l.probability - pr.probability AS change
        FROM ranked l JOIN ranked pr ON pr.patient_id = l.patient_id AND pr.rn = 2
        JOIN patients p ON p.id = l.patient_id
        WHERE l.rn = 1 AND l.probability - pr.probability > 0.02
        ORDER BY change DESC LIMIT 6""", (hospital_id,))]

    avg = conn.execute("SELECT AVG(probability), AVG(glucose), AVG(bmi) FROM assessments WHERE hospital_id = ?",
                       (hospital_id,)).fetchone()
    return {"patients": patients, "assessments": assessments, "assessments_last_30_days": last30,
            "latest_band_counts": bands, "monthly": monthly, "rising": rising,
            "average_probability": round(avg[0], 4) if avg[0] is not None else None,
            "average_glucose": round(avg[1], 1) if avg[1] is not None else None,
            "average_bmi": round(avg[2], 1) if avg[2] is not None else None}

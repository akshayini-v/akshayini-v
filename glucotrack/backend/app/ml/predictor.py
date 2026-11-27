"""Diabetes risk estimate from the trained model (ml/artifacts/model.json).

Inference is plain NumPy-free Python arithmetic on the exported logistic-regression
parameters, so the API does not need scikit-learn or pickle files. `ml/train.py`
checks that this arithmetic matches scikit-learn exactly.
"""
from __future__ import annotations

import json
import math
from dataclasses import dataclass
from functools import lru_cache

from .. import config

# API field name -> (dataset feature, label, unit, hard min, hard max, integer?)
FIELDS = {
    "pregnancies":    ("Pregnancies", "Pregnancies", "count", 0, 20, True),
    "glucose":        ("Glucose", "Glucose (2-hour OGTT)", "mg/dL", 40, 400, False),
    "blood_pressure": ("BloodPressure", "Diastolic blood pressure", "mmHg", 30, 160, False),
    "skin_thickness": ("SkinThickness", "Triceps skin-fold thickness", "mm", 5, 100, False),
    "insulin":        ("Insulin", "2-hour serum insulin", "µU/mL", 5, 900, False),
    "bmi":            ("BMI", "Body mass index", "kg/m²", 12, 70, False),
    "pedigree":       ("DiabetesPedigreeFunction", "Diabetes pedigree function", "score", 0.05, 2.5, False),
    "age":            ("Age", "Age", "years", 18, 110, True),
}
ORDER = list(FIELDS.keys())
SHORT = {"pregnancies": "pregnancies", "glucose": "glucose", "blood_pressure": "blood pressure",
         "skin_thickness": "skin thickness", "insulin": "insulin", "bmi": "BMI", "pedigree": "pedigree score", "age": "age"}


@dataclass
class Prediction:
    probability: float
    risk_band: str
    federated_probability: float | None
    contributions: list[dict]
    warnings: list[str]
    explanation: str
    model_version: str


@lru_cache(maxsize=1)
def load_model() -> dict:
    with open(config.MODEL_PATH) as f:
        m = json.load(f)
    assert m["features"] == [FIELDS[k][0] for k in ORDER], "feature order mismatch"
    return m


def _sigmoid(x: float) -> float:
    return 1.0 / (1.0 + math.exp(-x)) if x >= 0 else math.exp(x) / (1.0 + math.exp(x))


def band_for(p: float, model: dict | None = None) -> str:
    for b in (model or load_model())["risk_bands"]:
        if p < b["max"]:
            return b["name"]
    return "High"


def validate(values: dict) -> dict[str, str]:
    """Return {field: error message}; empty dict means valid."""
    errors = {}
    for key, (_, label, unit, lo, hi, is_int) in FIELDS.items():
        v = values.get(key)
        if v is None or v == "":
            errors[key] = f"{label} is required."
            continue
        try:
            v = float(v)
        except (TypeError, ValueError):
            errors[key] = f"{label} must be a number."
            continue
        if math.isnan(v) or math.isinf(v):
            errors[key] = f"{label} must be a number."
        elif v < lo or v > hi:
            errors[key] = f"{label} must be between {lo:g} and {hi:g} {unit}."
        elif is_int and v != int(v):
            errors[key] = f"{label} must be a whole number."
    return errors


def predict(values: dict) -> Prediction:
    """`values` must already be validated (all eight fields present and in range)."""
    m = load_model()
    x = [float(values[k]) for k in ORDER]
    z = [(xi - mu) / s for xi, mu, s in zip(x, m["mean"], m["scale"])]
    contrib = [c * zi for c, zi in zip(m["coef"], z)]
    p = _sigmoid(m["intercept"] + sum(contrib))

    fed = m.get("federated_reference")
    p_fed = None
    if fed:
        zf = [(xi - mu) / s for xi, mu, s in zip(x, fed["mean"], fed["scale"])]
        p_fed = _sigmoid(fed["intercept"] + sum(c * zi for c, zi in zip(fed["coef"], zf)))

    warnings = []
    for k, xi in zip(ORDER, x):
        feat, label, unit = FIELDS[k][0], FIELDS[k][1], FIELDS[k][2]
        r = m["training_ranges"][feat]
        if xi < r["min"] or xi > r["max"]:
            warnings.append(f"{label} ({xi:g} {unit}) is outside the range seen in the training data "
                            f"({r['min']:g} to {r['max']:g}). The estimate is less reliable.")
    if x[ORDER.index("age")] < 21:
        warnings.append("The model was trained on adults aged 21 and over.")

    contributions = []
    for k, xi, ci, mu in zip(ORDER, x, contrib, m["mean"]):
        contributions.append({
            "field": k, "label": FIELDS[k][1], "unit": FIELDS[k][2], "value": xi,
            "dataset_mean": round(mu, 3), "log_odds": round(ci, 4),
            "direction": "raises" if ci > 0.05 else ("lowers" if ci < -0.05 else "neutral"),
        })
    contributions.sort(key=lambda c: abs(c["log_odds"]), reverse=True)
    band = band_for(p, m)
    return Prediction(round(p, 4), band, round(p_fed, 4) if p_fed is not None else None,
                      contributions, warnings, explain(p, band, contributions), m["model_version"])


def _lc(label: str) -> str:
    """Lower-case the first letter only, so acronyms such as OGTT and BMI stay intact."""
    return label if label[:3].isupper() else label[:1].lower() + label[1:]


def explain(p: float, band: str, contributions: list[dict]) -> str:
    """Short, plain-language explanation of one result."""
    pct = round(p * 100)
    advice = {
        "Low": "Continue routine check-ups.",
        "Moderate": "Consider follow-up testing with a clinician.",
        "High": "Confirmatory testing (HbA1c or fasting glucose) is recommended.",
    }[band]
    fmt = lambda c: f"{SHORT[c['field']]} {c['value']:g}" + ("" if c["unit"] in ("count", "score") else f" {c['unit']}")
    up = [fmt(c) for c in contributions if c["log_odds"] > 0.15][:2]
    down = [fmt(c) for c in contributions if c["log_odds"] < -0.15][:2]
    parts = [f"Estimated risk {pct}% ({band.lower()}). {advice}"]
    if up:
        parts.append("Raising the risk: " + ", ".join(up) + ".")
    if down:
        parts.append("Lowering the risk: " + ", ".join(down) + ".")
    return " ".join(parts)


def public_model_info() -> dict:
    m = load_model()
    keys = ["model_version", "model_type", "trained_at", "dataset", "split", "selected_C", "test_metrics",
            "cv5_roc_auc", "calibration_test", "features", "coef", "threshold", "risk_bands", "intended_use"]
    info = {k: m[k] for k in keys}
    fed = m.get("federated_reference") or {}
    info["federated_reference"] = {k: fed.get(k) for k in ("name", "source", "test_roc_auc", "test_accuracy", "epsilon", "delta")}
    info["fields"] = [{"key": k, "feature": f[0], "label": f[1], "unit": f[2], "min": f[3], "max": f[4],
                       "integer": f[5], "dataset_mean": round(m["mean"][i], 2),
                       "training_min": m["training_ranges"][f[0]]["min"],
                       "training_max": m["training_ranges"][f[0]]["max"]}
                      for i, (k, f) in enumerate(FIELDS.items())]
    return info

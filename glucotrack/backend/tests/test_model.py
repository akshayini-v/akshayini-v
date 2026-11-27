"""Model and service-level checks that need no web server."""
import json
import math

from app import config
from app.ml import predictor
from app.security import hash_password, verify_password

GOOD = {"pregnancies": 2, "glucose": 148, "blood_pressure": 72, "skin_thickness": 35, "insulin": 120,
        "bmi": 33.6, "pedigree": 0.627, "age": 50}


def test_model_file_is_complete():
    m = json.loads(config.MODEL_PATH.read_text())
    assert len(m["coef"]) == 8 and m["dataset"]["rows"] == 768
    assert m["test_metrics"]["roc_auc"] > 0.75


def test_prediction_matches_manual_logistic_formula():
    m = predictor.load_model()
    x = [GOOD[k] for k in predictor.ORDER]
    logit = m["intercept"] + sum(c * (xi - mu) / s for c, xi, mu, s in zip(m["coef"], x, m["mean"], m["scale"]))
    assert abs(predictor.predict(GOOD).probability - round(1 / (1 + math.exp(-logit)), 4)) < 1e-9


def test_contributions_sum_to_logit():
    m = predictor.load_model()
    p = predictor.predict(GOOD)
    total = m["intercept"] + sum(c["log_odds"] for c in p.contributions)
    assert abs(1 / (1 + math.exp(-total)) - p.probability) < 1e-3


def test_bands():
    assert predictor.band_for(0.1) == "Low" and predictor.band_for(0.3) == "Moderate"
    assert predictor.band_for(0.49) == "Moderate" and predictor.band_for(0.5) == "High"


def test_validation_messages():
    assert predictor.validate(GOOD) == {}
    e = predictor.validate({**GOOD, "glucose": 10, "pregnancies": 1.5, "bmi": None})
    assert set(e) == {"glucose", "pregnancies", "bmi"}


def test_out_of_training_range_warning():
    assert predictor.predict({**GOOD, "age": 19}).warnings


def test_password_hashing():
    h = hash_password("Secret-123456")
    assert h.startswith("pbkdf2_sha256$") and "Secret" not in h
    assert verify_password("Secret-123456", h) and not verify_password("secret-123456", h)

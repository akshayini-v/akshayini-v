"""Train the GlucoTrack screening model on the Pima Indians Diabetes dataset.

This is the same dataset used in the Federated Learning Colab project
(768 patients, 8 features, 268 with diabetes), with the same preprocessing:

* zeros in Glucose, BloodPressure, SkinThickness, Insulin and BMI mean "missing"
* missing values are filled with the median of the training rows
* features are standardised (z-scores)
* a logistic-regression model is fitted

The split is 70 / 15 / 15 (train / validation / test), stratified, seed 42.
The regularisation strength C is chosen on the validation set only.
The test set is used once, for the final metrics in the model card.

The trained model is exported as plain JSON (coefficients, medians, means,
scales), so the web app does not need scikit-learn or pickle files at run time.

Run from the backend folder:
    python ml/train.py
"""
from __future__ import annotations

import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.calibration import calibration_curve
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (accuracy_score, brier_score_loss, confusion_matrix, f1_score,
                             precision_score, recall_score, roc_auc_score)
from sklearn.model_selection import StratifiedKFold, cross_val_score, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

HERE = Path(__file__).resolve().parent
DATA = HERE / "data" / "pima_indians_diabetes.csv"
OUT = HERE / "artifacts" / "model.json"

FEATURES = ["Pregnancies", "Glucose", "BloodPressure", "SkinThickness",
            "Insulin", "BMI", "DiabetesPedigreeFunction", "Age"]
TARGET = "Outcome"
ZERO_AS_MISSING = ["Glucose", "BloodPressure", "SkinThickness", "Insulin", "BMI"]
SEED = 42

# Weights of the primary private model from the Colab project
# (FedAvg + DP-SGD sigma 2 + secure aggregation, 3 hospitals, 30 rounds, seed 42).
# Copied from results_bundle/models/federated_dp_secagg_model.npz and .json.
FEDERATED_REFERENCE = {
    "name": "Federated model (FedAvg + DP-SGD + secure aggregation)",
    "source": "Colab project Federated_Learning_Healthcare.ipynb, results_bundle.zip",
    "coef": [0.14656091035520277, 1.5881837382635662, 0.055859686827570976, 0.20435751813938183,
             0.3690740674401748, 0.6297139766934193, 0.4178997536352576, 0.28183297707688854],
    "intercept": -1.08748168484429,
    "mean": [3.7397769516728623, 122.12546468401487, 72.67657992565056, 28.813197026022305,
             138.7007434944238, 32.31254646840149, 0.4672918215613384, 33.072490706319705],
    "scale": [3.2753355551113508, 31.772828082151758, 12.057153617618605, 8.545850131089328,
              81.97931124110627, 6.947626404786003, 0.33521596873537335, 11.457061657603209],
    "test_roc_auc": 0.839, "test_accuracy": 0.800, "epsilon": 12.05, "delta": 1e-5,
}


def make_pipeline(C: float) -> Pipeline:
    return Pipeline([
        ("impute", SimpleImputer(strategy="median")),
        ("scale", StandardScaler()),
        ("clf", LogisticRegression(C=C, max_iter=2000)),
    ])


def metrics(y, p, thr=0.5):
    pred = (p >= thr).astype(int)
    tn, fp, fn, tp = confusion_matrix(y, pred).ravel()
    return {
        "roc_auc": round(float(roc_auc_score(y, p)), 4),
        "accuracy": round(float(accuracy_score(y, pred)), 4),
        "precision": round(float(precision_score(y, pred, zero_division=0)), 4),
        "recall_sensitivity": round(float(recall_score(y, pred)), 4),
        "specificity": round(float(tn / (tn + fp)), 4),
        "f1": round(float(f1_score(y, pred)), 4),
        "brier": round(float(brier_score_loss(y, p)), 4),
        "confusion": {"tn": int(tn), "fp": int(fp), "fn": int(fn), "tp": int(tp)},
        "n": int(len(y)),
    }


def main() -> None:
    raw = DATA.read_bytes()
    df = pd.read_csv(DATA)
    assert df.shape == (768, 9), df.shape
    assert df[TARGET].value_counts().to_dict() == {0: 500, 1: 268}

    X = df[FEATURES].astype(float).copy()
    X[ZERO_AS_MISSING] = X[ZERO_AS_MISSING].replace(0, np.nan)
    y = df[TARGET].to_numpy()

    X_tmp, X_test, y_tmp, y_test = train_test_split(X, y, test_size=0.15, stratify=y, random_state=SEED)
    X_train, X_val, y_train, y_val = train_test_split(X_tmp, y_tmp, test_size=0.15 / 0.85,
                                                      stratify=y_tmp, random_state=SEED)

    # choose C on the validation set
    grid = [0.01, 0.03, 0.1, 0.3, 1.0, 3.0]
    val_auc = {}
    for C in grid:
        m = make_pipeline(C).fit(X_train, y_train)
        val_auc[C] = roc_auc_score(y_val, m.predict_proba(X_val)[:, 1])
    best_C = max(val_auc, key=val_auc.get)

    # final model: fit on train + validation, evaluate once on test
    model = make_pipeline(best_C).fit(X_tmp, y_tmp)
    p_test = model.predict_proba(X_test)[:, 1]
    test_metrics = metrics(y_test, p_test)

    cv = cross_val_score(make_pipeline(best_C), X, y, cv=StratifiedKFold(5, shuffle=True, random_state=SEED),
                         scoring="roc_auc")
    frac_pos, mean_pred = calibration_curve(y_test, p_test, n_bins=5, strategy="quantile")

    imp, sc, clf = model.named_steps["impute"], model.named_steps["scale"], model.named_steps["clf"]

    # training ranges, used to warn when an input is outside what the model has seen
    ranges = {f: {"min": float(np.nanmin(X[f])), "p01": float(np.nanpercentile(X[f], 1)),
                  "p99": float(np.nanpercentile(X[f], 99)), "max": float(np.nanmax(X[f]))} for f in FEATURES}

    card = {
        "model_version": "glucotrack-lr-1.0",
        "model_type": "Logistic regression (scikit-learn), median imputation + standardisation",
        "trained_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "dataset": {
            "name": "Pima Indians Diabetes (NIDDK / UCI)",
            "rows": 768, "positives": 268, "file_sha256": hashlib.sha256(raw).hexdigest(),
            "population": "Female patients of Pima Indian heritage, aged 21 and over (Arizona, USA)",
            "same_as": "Dataset used in the Federated Learning Colab project",
        },
        "split": {"train": int(len(X_train)), "validation": int(len(X_val)), "test": int(len(X_test)),
                  "seed": SEED, "stratified": True},
        "selected_C": best_C,
        "validation_auc_by_C": {str(k): round(float(v), 4) for k, v in val_auc.items()},
        "test_metrics": test_metrics,
        "cv5_roc_auc": {"mean": round(float(cv.mean()), 4), "sd": round(float(cv.std()), 4)},
        "calibration_test": {"mean_predicted": [round(float(v), 3) for v in mean_pred],
                             "observed_rate": [round(float(v), 3) for v in frac_pos]},
        "features": FEATURES,
        "medians": [float(v) for v in imp.statistics_],
        "mean": [float(v) for v in sc.mean_],
        "scale": [float(v) for v in sc.scale_],
        "coef": [float(v) for v in clf.coef_[0]],
        "intercept": float(clf.intercept_[0]),
        "training_ranges": ranges,
        "threshold": 0.5,
        "risk_bands": [
            {"name": "Low", "max": 0.30},
            {"name": "Moderate", "max": 0.50},
            {"name": "High", "max": 1.01},
        ],
        "federated_reference": FEDERATED_REFERENCE,
        "intended_use": ("Screening support and education only. Not a medical diagnosis and not "
                         "validated for clinical use."),
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(card, indent=2))

    # self-check: our own numpy inference must equal scikit-learn's
    Xi = imp.transform(X_test)
    z = (Xi - np.array(card["mean"])) / np.array(card["scale"])
    p_np = 1 / (1 + np.exp(-(z @ np.array(card["coef"]) + card["intercept"])))
    assert np.allclose(p_np, p_test, atol=1e-12)

    print(f"Selected C = {best_C}  (validation AUC {val_auc[best_C]:.3f})")
    print("Test metrics:", {k: v for k, v in test_metrics.items() if k != "confusion"})
    print(f"5-fold CV ROC-AUC: {cv.mean():.3f} +/- {cv.std():.3f}")
    print("Saved", OUT)


if __name__ == "__main__":
    main()

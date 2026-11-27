"""Public screening, model card, dashboard summary, audit log, health check."""
from __future__ import annotations

import sqlite3
import time
from collections import defaultdict, deque

from fastapi import APIRouter, Depends, HTTPException, Request

from ..db import get_db
from ..deps import CAN_MANAGE, CAN_SCREEN, client_ip, require_roles
from ..ml import predictor
from ..schemas import Factors
from ..services import analytics, audit
from ..services.patients import run_prediction

router = APIRouter(prefix="/api", tags=["screening"])

# Simple per-IP rate limit for the public screening endpoint (60 requests per minute).
_hits: dict[str, deque] = defaultdict(deque)


def _rate_limit(ip: str, limit: int = 60, window: float = 60.0) -> None:
    now = time.monotonic()
    q = _hits[ip]
    while q and now - q[0] > window:
        q.popleft()
    if len(q) >= limit:
        raise HTTPException(status_code=429, detail="Too many requests. Please wait a minute and try again.")
    q.append(now)


@router.post("/screening/assess")
def assess(body: Factors, request: Request):
    """Calculate a risk estimate. Nothing is stored: this is used by the public screening portal and as a
    preview before a hospital saves a screening to a patient's record."""
    _rate_limit(client_ip(request))
    pred = run_prediction(body.model_dump())
    return {"probability": pred.probability, "risk_band": pred.risk_band, "explanation": pred.explanation,
            "contributions": pred.contributions, "warnings": pred.warnings,
            "federated_probability": pred.federated_probability, "model_version": pred.model_version,
            "saved": False}


@router.get("/model")
def model_info():
    return predictor.public_model_info()


@router.get("/dashboard/summary")
def dashboard(user: dict = Depends(require_roles(*CAN_SCREEN)), conn: sqlite3.Connection = Depends(get_db)):
    return analytics.dashboard_summary(conn, user["hospital_id"])


@router.get("/audit-logs")
def audit_logs(limit: int = 100, offset: int = 0, action: str = "", user: dict = Depends(require_roles(*CAN_MANAGE)),
               conn: sqlite3.Connection = Depends(get_db)):
    return audit.list_logs(conn, user["hospital_id"], max(1, min(limit, 500)), max(0, offset), action[:60] or None)


@router.get("/health")
def health():
    import os
    return {"status": "ok", "model_version": predictor.load_model()["model_version"],
            "demo": os.getenv("GLUCOTRACK_SEED_DEMO", "1").strip() != "0"}

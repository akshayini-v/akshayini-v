from __future__ import annotations

import sqlite3

from fastapi import APIRouter, Depends, Request

from ..db import get_db
from ..deps import CAN_SCREEN, client_ip, require_roles
from ..schemas import AssessmentCreate, PatientCreate
from ..services import analytics, audit
from ..services import patients as svc

router = APIRouter(prefix="/api/patients", tags=["patients"])
screener = require_roles(*CAN_SCREEN)


@router.get("")
def list_patients(q: str = "", band: str = "", limit: int = 100, offset: int = 0,
                  user: dict = Depends(screener), conn: sqlite3.Connection = Depends(get_db)):
    limit = max(1, min(limit, 500))
    return svc.list_patients(conn, user["hospital_id"], q[:40], band if band in ("Low", "Moderate", "High", "none") else "",
                             limit, max(0, offset))


@router.get("/next-reference")
def next_reference(user: dict = Depends(screener), conn: sqlite3.Connection = Depends(get_db)):
    return {"reference_id": svc.next_reference_id(conn, user["hospital_id"])}


@router.post("", status_code=201)
def create_patient(body: PatientCreate, request: Request, user: dict = Depends(screener),
                   conn: sqlite3.Connection = Depends(get_db)):
    p = svc.create_patient(conn, user, body.reference_id, body.sex, body.birth_year, body.notes)
    audit.log(conn, "patient.create", user=user, entity="patient", entity_id=p["reference_id"], ip=client_ip(request))
    return p


@router.get("/{reference_id}")
def get_patient(reference_id: str, request: Request, user: dict = Depends(screener),
                conn: sqlite3.Connection = Depends(get_db)):
    p = svc.get_patient(conn, user["hospital_id"], reference_id)
    history = svc.patient_assessments(conn, user["hospital_id"], p["id"])
    audit.log(conn, "patient.view", user=user, entity="patient", entity_id=p["reference_id"], ip=client_ip(request))
    return {"patient": p, "assessments": history, "analytics": analytics.patient_analytics(history)}


@router.get("/{reference_id}/assessments")
def patient_assessments(reference_id: str, user: dict = Depends(screener), conn: sqlite3.Connection = Depends(get_db)):
    p = svc.get_patient(conn, user["hospital_id"], reference_id)
    return svc.patient_assessments(conn, user["hospital_id"], p["id"])


@router.get("/{reference_id}/analytics")
def patient_analytics(reference_id: str, user: dict = Depends(screener), conn: sqlite3.Connection = Depends(get_db)):
    p = svc.get_patient(conn, user["hospital_id"], reference_id)
    return analytics.patient_analytics(svc.patient_assessments(conn, user["hospital_id"], p["id"]))


@router.post("/{reference_id}/assessments", status_code=201)
def create_assessment(reference_id: str, body: AssessmentCreate, request: Request, user: dict = Depends(screener),
                      conn: sqlite3.Connection = Depends(get_db)):
    p = svc.get_patient(conn, user["hospital_id"], reference_id)
    a = svc.create_assessment(conn, user, p, body.factors.model_dump(), body.assessed_on, body.notes)
    a["visit_number"] = svc.visit_number(conn, user["hospital_id"], a)
    audit.log(conn, "assessment.create", user=user, entity="assessment", entity_id=a["id"], ip=client_ip(request),
              details={"patient": p["reference_id"], "risk_band": a["risk_band"]})
    return a

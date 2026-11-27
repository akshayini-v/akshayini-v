from __future__ import annotations

import sqlite3

from fastapi import APIRouter, Depends, Request
from fastapi.responses import Response

from ..db import get_db
from ..deps import CAN_SCREEN, client_ip, require_roles
from ..services import audit, reports
from ..services import patients as svc

router = APIRouter(prefix="/api/assessments", tags=["assessments"])
screener = require_roles(*CAN_SCREEN)


@router.get("")
def list_assessments(q: str = "", band: str = "", limit: int = 50, offset: int = 0,
                     user: dict = Depends(screener), conn: sqlite3.Connection = Depends(get_db)):
    return svc.list_assessments(conn, user["hospital_id"], q[:40], band if band in ("Low", "Moderate", "High") else "",
                                max(1, min(limit, 200)), max(0, offset))


@router.get("/{assessment_id}")
def get_assessment(assessment_id: int, user: dict = Depends(screener), conn: sqlite3.Connection = Depends(get_db)):
    a = svc.get_assessment(conn, user["hospital_id"], assessment_id)
    a["previous"] = svc.previous_assessment(conn, user["hospital_id"], a)
    a["visit_number"] = svc.visit_number(conn, user["hospital_id"], a)
    return a


@router.get("/{assessment_id}/report.pdf")
def report(assessment_id: int, request: Request, user: dict = Depends(screener),
           conn: sqlite3.Connection = Depends(get_db)):
    a = svc.get_assessment(conn, user["hospital_id"], assessment_id)
    patient = conn.execute("SELECT * FROM patients WHERE id = ?", (a["patient_id"],)).fetchone()
    total = conn.execute("SELECT COUNT(*) FROM assessments WHERE patient_id = ?", (a["patient_id"],)).fetchone()[0]
    pdf = reports.build_report({"name": user["hospital_name"], "city": user["hospital_city"]}, dict(patient), a,
                               svc.previous_assessment(conn, user["hospital_id"], a),
                               svc.visit_number(conn, user["hospital_id"], a), total, user["full_name"])
    audit.log(conn, "report.generate", user=user, entity="assessment", entity_id=assessment_id, ip=client_ip(request),
              details={"patient": patient["reference_id"]})
    name = f"GlucoTrack_{patient['reference_id']}_{a['assessed_at'][:10]}.pdf"
    return Response(content=pdf, media_type="application/pdf",
                    headers={"Content-Disposition": f'attachment; filename="{name}"', "Cache-Control": "no-store"})

from __future__ import annotations

import sqlite3

from fastapi import APIRouter, Depends, Request

from ..db import get_db
from ..deps import client_ip, current_user
from ..schemas import Login, RegisterHospital
from ..security import create_token
from ..services import audit
from ..services import users as svc

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _session(user: dict) -> dict:
    token, expires = create_token(user)
    return {"access_token": token, "token_type": "bearer", "expires_in": expires, "user": user}


@router.post("/register", status_code=201)
def register(body: RegisterHospital, request: Request, conn: sqlite3.Connection = Depends(get_db)):
    user = svc.register_hospital(conn, body.hospital_name, body.city, body.admin_name, body.email, body.password)
    audit.log(conn, "hospital.register", user=user, entity="hospital", entity_id=user["hospital_id"],
              ip=client_ip(request), details={"hospital": body.hospital_name})
    return _session(user)


@router.post("/login")
def login(body: Login, request: Request, conn: sqlite3.Connection = Depends(get_db)):
    try:
        user = svc.authenticate(conn, body.email, body.password)
    except svc.ServiceError as e:
        r = conn.execute("SELECT hospital_id FROM users WHERE email = ?", (body.email.strip().lower(),)).fetchone()
        audit.log(conn, "auth.login_failed", hospital_id=r[0] if r else None, user_email=body.email.strip().lower()[:254],
                  ip=client_ip(request), details=e.message)
        conn.commit()
        raise
    audit.log(conn, "auth.login", user=user, ip=client_ip(request))
    return _session(user)


@router.get("/me")
def me(user: dict = Depends(current_user)):
    return user


@router.post("/logout")
def logout(request: Request, user: dict = Depends(current_user), conn: sqlite3.Connection = Depends(get_db)):
    audit.log(conn, "auth.logout", user=user, ip=client_ip(request))
    return {"ok": True}

from __future__ import annotations

import sqlite3

from fastapi import APIRouter, Depends, Request

from ..db import get_db
from ..deps import CAN_MANAGE, client_ip, require_roles
from ..schemas import UserCreate, UserUpdate
from ..services import audit
from ..services import users as svc

router = APIRouter(prefix="/api/users", tags=["users"])


@router.get("")
def list_users(user: dict = Depends(require_roles(*CAN_MANAGE)), conn: sqlite3.Connection = Depends(get_db)):
    return svc.list_users(conn, user["hospital_id"])


@router.post("", status_code=201)
def create_user(body: UserCreate, request: Request, user: dict = Depends(require_roles(*CAN_MANAGE)),
                conn: sqlite3.Connection = Depends(get_db)):
    new = svc.create_user(conn, user["hospital_id"], body.full_name, body.email, body.role, body.password)
    audit.log(conn, "user.create", user=user, entity="user", entity_id=new["id"], ip=client_ip(request),
              details={"email": new["email"], "role": new["role"]})
    return new


@router.patch("/{user_id}")
def update_user(user_id: int, body: UserUpdate, request: Request, user: dict = Depends(require_roles(*CAN_MANAGE)),
                conn: sqlite3.Connection = Depends(get_db)):
    updated = svc.update_user(conn, user, user_id, body.is_active, body.role)
    audit.log(conn, "user.update", user=user, entity="user", entity_id=user_id, ip=client_ip(request),
              details={k: v for k, v in {"is_active": body.is_active, "role": body.role}.items() if v is not None})
    return updated

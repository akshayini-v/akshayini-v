"""Shared FastAPI dependencies: current user and role checks."""
from __future__ import annotations

import sqlite3

import jwt
from fastapi import Depends, HTTPException, Request

from .db import get_db
from .security import decode_token
from .services.users import get_user


def client_ip(request: Request) -> str:
    return request.client.host if request.client else "unknown"


def current_user(request: Request, conn: sqlite3.Connection = Depends(get_db)) -> dict:
    auth = request.headers.get("authorization", "")
    if not auth.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Please sign in to continue.")
    try:
        payload = decode_token(auth[7:].strip())
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Your session has expired. Please sign in again.")
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Invalid session. Please sign in again.")
    user = get_user(conn, int(payload["sub"]))
    if not user or not user["is_active"]:
        raise HTTPException(status_code=401, detail="This account is not active.")
    # role and hospital always come from the database, never from the token alone
    return user


def require_roles(*roles: str):
    def checker(user: dict = Depends(current_user)) -> dict:
        if user["role"] not in roles:
            raise HTTPException(status_code=403, detail="Your role does not have permission for this action.")
        return user
    return checker


# Who can do what
CAN_SCREEN = ("admin", "doctor", "staff")        # submit screenings, create patients, view records
CAN_MANAGE = ("admin",)                          # manage staff accounts, view audit log

"""Password hashing and access tokens.

Passwords: PBKDF2-HMAC-SHA256 with a random 16-byte salt and 390,000 iterations
(Python standard library, OWASP-recommended parameters). Comparison is constant-time.
Tokens: signed JWT (HS256) with user id, hospital id, role and expiry.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import re
import secrets
from datetime import datetime, timedelta, timezone

import jwt

from . import config

_ITER = 390_000


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, _ITER)
    return "pbkdf2_sha256${}${}${}".format(
        _ITER, base64.b64encode(salt).decode(), base64.b64encode(dk).decode())


def verify_password(password: str, stored: str) -> bool:
    try:
        algo, it, salt_b64, dk_b64 = stored.split("$")
        if algo != "pbkdf2_sha256":
            return False
        dk = hashlib.pbkdf2_hmac("sha256", password.encode(), base64.b64decode(salt_b64), int(it))
        return hmac.compare_digest(dk, base64.b64decode(dk_b64))
    except Exception:
        return False


def password_problems(password: str) -> list[str]:
    """Return a list of reasons the password is too weak (empty list = acceptable)."""
    problems = []
    if len(password) < 10:
        problems.append("at least 10 characters")
    if not re.search(r"[A-Za-z]", password):
        problems.append("at least one letter")
    if not re.search(r"\d", password):
        problems.append("at least one number")
    return problems


def create_token(user: dict) -> tuple[str, int]:
    now = datetime.now(timezone.utc)
    exp = now + timedelta(minutes=config.ACCESS_TOKEN_MINUTES)
    payload = {"sub": str(user["id"]), "hid": user["hospital_id"], "role": user["role"],
               "iat": int(now.timestamp()), "exp": int(exp.timestamp())}
    return jwt.encode(payload, config.SECRET_KEY, algorithm=config.JWT_ALGORITHM), config.ACCESS_TOKEN_MINUTES * 60


def decode_token(token: str) -> dict:
    """Raises jwt.PyJWTError if the token is invalid or expired."""
    return jwt.decode(token, config.SECRET_KEY, algorithms=[config.JWT_ALGORITHM],
                      options={"require": ["exp", "sub"]})

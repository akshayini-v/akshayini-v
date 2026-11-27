"""Application settings, read from environment variables with safe local defaults."""
from __future__ import annotations

import os
import secrets
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent          # backend/
DATA_DIR = Path(os.getenv("GLUCOTRACK_DATA_DIR", BASE_DIR / "data"))
DATA_DIR.mkdir(parents=True, exist_ok=True)

DB_PATH = Path(os.getenv("GLUCOTRACK_DB", DATA_DIR / "glucotrack.db"))
MODEL_PATH = Path(os.getenv("GLUCOTRACK_MODEL", BASE_DIR / "ml" / "artifacts" / "model.json"))
FRONTEND_DIST = Path(os.getenv("GLUCOTRACK_FRONTEND", BASE_DIR.parent / "frontend" / "dist"))


def _secret_key() -> str:
    """Use GLUCOTRACK_SECRET if set; otherwise create one random key and keep it in data/."""
    env = os.getenv("GLUCOTRACK_SECRET")
    if env:
        return env
    f = DATA_DIR / ".secret_key"
    if not f.exists():
        f.write_text(secrets.token_urlsafe(48))
        try:
            f.chmod(0o600)
        except OSError:
            pass
    return f.read_text().strip()


SECRET_KEY = _secret_key()
JWT_ALGORITHM = "HS256"
ACCESS_TOKEN_MINUTES = int(os.getenv("GLUCOTRACK_TOKEN_MINUTES", "480"))   # one 8-hour shift

# Login protection: lock an email for LOCKOUT_MINUTES after MAX_LOGIN_FAILURES failures.
MAX_LOGIN_FAILURES = 5
LOCKOUT_MINUTES = 15

CORS_ORIGINS = [o.strip() for o in os.getenv(
    "GLUCOTRACK_CORS", "http://localhost:5173,http://127.0.0.1:5173").split(",") if o.strip()]

ROLES = ("admin", "doctor", "staff")

"""GlucoTrack API (FastAPI).

Run from the backend folder:
    uvicorn app.main:app --reload --port 8000
"""
from __future__ import annotations

import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.base import BaseHTTPMiddleware

from . import config, db
from .ml import predictor
from .routers import assessments, auth, misc, patients, users
from .services.users import ServiceError


@asynccontextmanager
async def lifespan(app):
    db.init_db()
    predictor.load_model()
    if os.getenv("GLUCOTRACK_SEED_DEMO", "1").strip() != "0":
        from .seed import seed_if_empty
        seed_if_empty()
    yield


app = FastAPI(title="GlucoTrack API", version="1.0.0", lifespan=lifespan,
              description="Diabetes risk screening and longitudinal patient monitoring for hospitals.")


class SecurityHeaders(BaseHTTPMiddleware):
    async def dispatch(self, request, call_next):
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
        if request.url.path.startswith("/api/"):
            response.headers["Cache-Control"] = "no-store"
        else:
            response.headers["Content-Security-Policy"] = (
                "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; "
                "script-src 'self'; connect-src 'self'; frame-ancestors 'none'")
        return response


app.add_middleware(SecurityHeaders)
app.add_middleware(CORSMiddleware, allow_origins=config.CORS_ORIGINS, allow_credentials=False,
                   allow_methods=["GET", "POST", "PATCH"], allow_headers=["Authorization", "Content-Type"])


@app.exception_handler(ServiceError)
async def service_error(request: Request, exc: ServiceError):
    return JSONResponse(status_code=exc.status, content={"detail": exc.message, "fields": exc.fields})


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, exc: RequestValidationError):
    fields = {}
    for e in exc.errors():
        loc = [str(p) for p in e.get("loc", []) if p not in ("body",)]
        key = loc[-1] if loc else "request"
        msg = str(e.get("msg", "Invalid value")).removeprefix("Value error, ")
        fields.setdefault(key, msg[:1].upper() + msg[1:])
    return JSONResponse(status_code=422, content={"detail": "Please check the highlighted fields.", "fields": fields})


for r in (auth.router, users.router, patients.router, assessments.router, misc.router):
    app.include_router(r)

# Serve the built React app (frontend/dist) from the same server, if it exists.
if (config.FRONTEND_DIST / "index.html").exists():
    if (config.FRONTEND_DIST / "assets").exists():
        app.mount("/assets", StaticFiles(directory=config.FRONTEND_DIST / "assets"), name="assets")

    @app.get("/", include_in_schema=False)
    def index():
        return FileResponse(config.FRONTEND_DIST / "index.html")

    @app.get("/favicon.svg", include_in_schema=False)
    def favicon():
        return FileResponse(config.FRONTEND_DIST / "favicon.svg")

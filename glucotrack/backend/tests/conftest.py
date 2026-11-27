import os
import sys
import tempfile
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

# Each test session uses a fresh temporary database with the synthetic demo data.
if not os.getenv("GLUCOTRACK_TEST_URL"):
    os.environ["GLUCOTRACK_DATA_DIR"] = tempfile.mkdtemp(prefix="glucotrack-test-")
    os.environ["GLUCOTRACK_SEED_DEMO"] = "1"


class _LiveClient:
    """Same interface as TestClient, but talks to an already running server (GLUCOTRACK_TEST_URL)."""

    def __init__(self, base):
        import requests
        self.base, self.s = base.rstrip("/"), requests.Session()

    def request(self, method, url, **kw):
        return self.s.request(method, self.base + url, **kw)

    def get(self, url, **kw): return self.request("GET", url, **kw)
    def post(self, url, **kw): return self.request("POST", url, **kw)
    def patch(self, url, **kw): return self.request("PATCH", url, **kw)
    def delete(self, url, **kw): return self.request("DELETE", url, **kw)


@pytest.fixture(scope="session")
def client():
    url = os.getenv("GLUCOTRACK_TEST_URL")
    if url:
        yield _LiveClient(url)
        return
    from fastapi.testclient import TestClient
    from app.main import app
    with TestClient(app) as c:
        yield c


def login(client, email, password="GlucoDemo2026"):
    r = client.post("/api/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


@pytest.fixture(scope="session")
def doctor(client):
    return login(client, "doctor@riverside.demo")


@pytest.fixture(scope="session")
def staff(client):
    return login(client, "staff@riverside.demo")


@pytest.fixture(scope="session")
def admin(client):
    return login(client, "admin@riverside.demo")


@pytest.fixture(scope="session")
def other_admin(client):
    return login(client, "admin@lakeview.demo")

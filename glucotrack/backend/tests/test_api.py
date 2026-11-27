"""End-to-end API tests for the main workflows."""
import uuid

from conftest import login

GOOD = {"pregnancies": 2, "glucose": 148, "blood_pressure": 72, "skin_thickness": 35, "insulin": 120,
        "bmi": 33.6, "pedigree": 0.627, "age": 50}


def uniq(prefix="T"):
    return f"{prefix}-{uuid.uuid4().hex[:8].upper()}"


def test_health_and_model(client):
    assert client.get("/api/health").json()["status"] == "ok"
    m = client.get("/api/model").json()
    assert len(m["fields"]) == 8 and m["test_metrics"]["roc_auc"] > 0.75
    assert "coef" in m and "medians" not in m


def test_public_screening_is_deterministic_and_not_saved(client, doctor):
    before = client.get("/api/dashboard/summary", headers=doctor).json()["assessments"]
    r1 = client.post("/api/screening/assess", json=GOOD).json()
    r2 = client.post("/api/screening/assess", json=GOOD).json()
    assert r1["probability"] == r2["probability"] and 0 < r1["probability"] < 1
    assert r1["saved"] is False and r1["risk_band"] in ("Low", "Moderate", "High")
    assert len(r1["contributions"]) == 8 and r1["contributions"][0]["field"] == "glucose"
    assert client.get("/api/dashboard/summary", headers=doctor).json()["assessments"] == before


def test_higher_glucose_raises_risk(client):
    lo = client.post("/api/screening/assess", json={**GOOD, "glucose": 90}).json()["probability"]
    hi = client.post("/api/screening/assess", json={**GOOD, "glucose": 190}).json()["probability"]
    assert hi > lo


def test_screening_validation(client):
    r = client.post("/api/screening/assess", json={**GOOD, "glucose": 900, "age": 30.5})
    assert r.status_code == 422
    f = r.json()["fields"]
    assert "glucose" in f and "age" in f
    r = client.post("/api/screening/assess", json={k: v for k, v in GOOD.items() if k != "bmi"})
    assert r.status_code == 422 and "bmi" in r.json()["fields"]
    r = client.post("/api/screening/assess", json={**GOOD, "insulin": "abc"})
    assert r.status_code == 422 and "insulin" in r.json()["fields"]


def test_auth_required_and_bad_token(client):
    assert client.get("/api/patients").status_code == 401
    assert client.get("/api/patients", headers={"Authorization": "Bearer nope"}).status_code == 401


def test_wrong_password(client):
    r = client.post("/api/auth/login", json={"email": "doctor@riverside.demo", "password": "wrong-password1"})
    assert r.status_code == 401 and r.json()["detail"] == "Incorrect email or password."


def test_register_hospital_and_weak_password(client):
    r = client.post("/api/auth/register", json={"hospital_name": "Weak Pw Hospital", "admin_name": "Ann",
                                                "email": "weak@example.org", "password": "short"})
    assert r.status_code == 422 and "password" in r.json()["fields"]
    name = f"Test Hospital {uuid.uuid4().hex[:6]}"
    email = f"{uuid.uuid4().hex[:6]}@example.org"
    r = client.post("/api/auth/register", json={"hospital_name": name, "city": "Chennai", "admin_name": "Dr Test",
                                                "email": email, "password": "Secure-pass-123"})
    assert r.status_code == 201, r.text
    body = r.json()
    assert body["user"]["role"] == "admin" and body["user"]["hospital_name"] == name
    h = {"Authorization": f"Bearer {body['access_token']}"}
    assert client.get("/api/patients", headers=h).json()["total"] == 0      # new hospital sees no one else's data
    r = client.post("/api/auth/register", json={"hospital_name": name, "admin_name": "Xavier", "email": "x" + email,
                                                "password": "Secure-pass-123"})
    assert r.status_code == 409


def test_full_longitudinal_workflow(client, staff, doctor):
    ref = uniq("GT")
    r = client.post("/api/patients", json={"reference_id": ref.lower(), "sex": "female", "birth_year": 1980}, headers=staff)
    assert r.status_code == 201 and r.json()["reference_id"] == ref
    assert client.post("/api/patients", json={"reference_id": ref}, headers=staff).status_code == 409

    r1 = client.post(f"/api/patients/{ref}/assessments",
                     json={"factors": {**GOOD, "glucose": 120, "bmi": 30}, "assessed_on": "2026-01-10"}, headers=staff)
    assert r1.status_code == 201, r1.text
    r2 = client.post(f"/api/patients/{ref}/assessments",
                     json={"factors": {**GOOD, "glucose": 160, "bmi": 32.5}, "notes": "follow-up"}, headers=doctor)
    assert r2.status_code == 201 and r2.json()["visit_number"] == 2

    d = client.get(f"/api/patients/{ref}", headers=doctor).json()
    assert [a["visit_number"] for a in d["assessments"]] == [1, 2]
    assert d["assessments"][0]["factors"]["glucose"] == 120          # first visit kept as it was
    an = d["analytics"]
    g = next(f for f in an["factors"] if f["key"] == "glucose")
    assert g["change_since_first"] == 40 and an["risk"]["change_since_first"] > 0

    a = client.get(f"/api/assessments/{r2.json()['id']}", headers=doctor).json()
    assert a["previous"]["id"] == r1.json()["id"]
    pdf = client.get(f"/api/assessments/{r2.json()['id']}/report.pdf", headers=doctor)
    assert pdf.status_code == 200 and pdf.content[:5] == b"%PDF-" and pdf.headers["content-type"] == "application/pdf"


def test_future_date_rejected(client, staff):
    ref = uniq("GT")
    client.post("/api/patients", json={"reference_id": ref}, headers=staff)
    r = client.post(f"/api/patients/{ref}/assessments", json={"factors": GOOD, "assessed_on": "2999-01-01"}, headers=staff)
    assert r.status_code == 422


def test_no_update_or_delete_routes_for_assessments(client, doctor):
    a = client.get("/api/assessments?limit=1", headers=doctor).json()["items"][0]
    assert client.patch(f"/api/assessments/{a['id']}", json={"glucose": 1}, headers=doctor).status_code in (404, 405)
    assert client.delete(f"/api/assessments/{a['id']}", headers=doctor).status_code in (404, 405)


def test_hospital_isolation(client, doctor, other_admin):
    p = client.get("/api/patients?limit=1", headers=doctor).json()["items"][0]
    assert client.get(f"/api/patients/{p['reference_id']}", headers=other_admin).status_code == 404
    a = client.get("/api/assessments?limit=1", headers=doctor).json()["items"][0]
    assert client.get(f"/api/assessments/{a['id']}", headers=other_admin).status_code == 404
    assert client.get(f"/api/assessments/{a['id']}/report.pdf", headers=other_admin).status_code == 404


def test_role_based_access(client, staff, doctor, admin):
    assert client.get("/api/users", headers=staff).status_code == 403
    assert client.get("/api/users", headers=doctor).status_code == 403
    assert client.get("/api/audit-logs", headers=doctor).status_code == 403
    assert client.get("/api/users", headers=admin).status_code == 200
    logs = client.get("/api/audit-logs", headers=admin).json()
    assert logs["total"] > 0 and "auth.login" in logs["actions"]


def test_admin_user_management(client, admin):
    email = f"{uuid.uuid4().hex[:6]}@riverside.demo"
    r = client.post("/api/users", json={"full_name": "New Nurse", "email": email, "role": "staff",
                                        "password": "Nurse-pass-2026"}, headers=admin)
    assert r.status_code == 201
    uid = r.json()["id"]
    h = login(client, email, "Nurse-pass-2026")
    assert client.get("/api/patients", headers=h).status_code == 200
    assert client.patch(f"/api/users/{uid}", json={"is_active": False}, headers=admin).json()["is_active"] == 0
    assert client.get("/api/patients", headers=h).status_code == 401          # deactivated immediately
    r = client.post("/api/auth/login", json={"email": email, "password": "Nurse-pass-2026"})
    assert r.status_code == 403
    me = client.get("/api/auth/me", headers=admin).json()
    assert client.patch(f"/api/users/{me['id']}", json={"is_active": False}, headers=admin).status_code == 400


def test_dashboard_summary(client, doctor):
    s = client.get("/api/dashboard/summary", headers=doctor).json()
    assert s["patients"] >= 16 and len(s["monthly"]) == 12 and set(s["latest_band_counts"]) == {"Low", "Moderate", "High"}


def test_login_lockout(client):
    email = f"lockout-{uuid.uuid4().hex[:6]}@nowhere.demo"
    codes = [client.post("/api/auth/login", json={"email": email, "password": "x"}).status_code for _ in range(6)]
    assert codes[:5] == [401] * 5 and codes[5] == 429

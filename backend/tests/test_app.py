import os
import tempfile
from pathlib import Path
from unittest.mock import patch

import numpy as np
import pytest
from fastapi.testclient import TestClient

# Configure isolated temporary database before importing app modules
_tmp_dir = tempfile.mkdtemp(prefix="faceid_test_")
os.environ["DATABASE_URL"] = f"sqlite:///{Path(_tmp_dir) / 'test.db'}"
os.environ["PRELOAD_FACE_MODEL"] = "false"

from app.main import app, seed_initial_data  # noqa: E402
from app.services.biometrics_service import (  # noqa: E402
    process_and_extract_embedding,
    verify_cosine_similarity,
)


@pytest.fixture(scope="module")
def client():
    seed_initial_data()
    with TestClient(app) as c:
        yield c


def _auth_header(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def _login(client: TestClient, identifier: str, password: str) -> dict:
    resp = client.post("/api/v1/auth/login", data={"identifier": identifier, "password": password})
    assert resp.status_code == 200, resp.text
    return resp.json()


def test_health_and_admin_login(client: TestClient):
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok"}

    login_data = _login(client, "admin", "admin123")
    token = login_data["access_token"]
    assert login_data["user"]["role"] == "ADMIN"

    me = client.get("/api/v1/auth/me", headers=_auth_header(token))
    assert me.status_code == 200
    assert me.json()["username"] == "admin"
    assert me.json()["has_biometrics"] is False


def test_org_crud_and_employee_lifecycle(client: TestClient):
    token = _login(client, "admin", "admin123")["access_token"]
    headers = _auth_header(token)

    # Create department & office
    dept_res = client.post("/api/v1/org/departments", data={"name": "Operations", "code": "OPS"}, headers=headers)
    assert dept_res.status_code == 200
    dept_id = dept_res.json()["id"]

    office_res = client.post(
        "/api/v1/org/offices",
        data={"name": "Branch Office", "latitude": "7.2906", "longitude": "80.6337", "radius_meters": "80"},
        headers=headers,
    )
    assert office_res.status_code == 200
    office_id = office_res.json()["id"]

    # Update office
    upd_office = client.put(
        f"/api/v1/org/offices/{office_id}",
        data={"name": "Kandy Branch", "latitude": "7.2906", "longitude": "80.6337", "radius_meters": "100"},
        headers=headers,
    )
    assert upd_office.status_code == 200

    # Enroll employee with mocked face embedding
    fake_vec = np.ones(512, dtype=np.float32)
    fake_vec = (fake_vec / np.linalg.norm(fake_vec)).tolist()

    with patch("app.api.v1.endpoints.employees.process_and_extract_embedding", return_value=fake_vec):
        emp_res = client.post(
            "/api/v1/employees/new",
            data={
                "username": "jane",
                "password": "password123",
                "employee_code": "EMP-002",
                "full_name": "Jane Doe",
                "email": "jane@company.com",
                "role": "EMPLOYEE",
                "department_id": dept_id,
                "office_location_id": office_id,
                "home_lat": "6.9000",
                "home_lon": "79.8500",
                "home_radius": "60",
                "address_text": "12 Palm St",
            },
            files={"face_image": ("face.jpg", b"fake-jpeg-bytes", "image/jpeg")},
            headers=headers,
        )
    assert emp_res.status_code == 200, emp_res.text
    jane_id = emp_res.json()["user_id"]

    # Cannot delete office or department while assigned
    assert client.delete(f"/api/v1/org/offices/{office_id}", headers=headers).status_code == 400
    assert client.delete(f"/api/v1/org/departments/{dept_id}", headers=headers).status_code == 400

    # List employees
    emp_list = client.get("/api/v1/employees", headers=headers)
    assert emp_list.status_code == 200
    jane_row = next(e for e in emp_list.json() if e["id"] == jane_id)
    assert jane_row["has_biometrics"] is True
    assert jane_row["has_home_location"] is True
    assert jane_row["address_text"] == "12 Palm St"

    # Re-enroll biometrics for admin
    admin_id = _login(client, "admin", "admin123")["user"]["id"]
    with patch("app.api.v1.endpoints.employees.process_and_extract_embedding", return_value=fake_vec):
        bio_res = client.post(
            f"/api/v1/employees/{admin_id}/biometrics",
            files={"face_image": ("face.jpg", b"fake-jpeg-bytes", "image/jpeg")},
            headers=headers,
        )
    assert bio_res.status_code == 200

    # Update home location for admin
    patch_admin = client.patch(
        f"/api/v1/employees/{admin_id}",
        data={"home_lat": "6.9100", "home_lon": "79.8600", "home_radius": "50"},
        headers=headers,
    )
    assert patch_admin.status_code == 200

    # Attendance punch as Jane: OFFICE check-in + REMOTE check-out + approval
    jane_token = _login(client, "jane", "password123")["access_token"]
    jane_headers = _auth_header(jane_token)

    # Employee cannot access employee directory
    assert client.get("/api/v1/employees", headers=jane_headers).status_code == 403

    with patch("app.api.v1.endpoints.attendance.process_and_extract_embedding", return_value=fake_vec):
        punch_in = client.post(
            "/api/v1/attendance/punch",
            data={"punch_type": "CHECK_IN", "latitude": "7.2906", "longitude": "80.6337"},
            files={"face_image": ("punch.jpg", b"fake-jpeg-bytes", "image/jpeg")},
            headers=jane_headers,
        )
    assert punch_in.status_code == 200, punch_in.text
    assert punch_in.json()["location_type"] == "OFFICE"
    assert punch_in.json()["approval_status"] == "AUTO_APPROVED"

    # Today endpoint reflects check-in
    today_res = client.get("/api/v1/attendance/today", headers=jane_headers)
    assert today_res.status_code == 200
    assert today_res.json()["today_log"]["check_in_type"] == "OFFICE"

    # Remote check-out triggers PENDING approval
    with (
        patch("app.api.v1.endpoints.attendance.process_and_extract_embedding", return_value=fake_vec),
        patch("app.api.v1.endpoints.attendance.resolve_remote_address_task"),
    ):
        punch_out = client.post(
            "/api/v1/attendance/punch",
            data={"punch_type": "CHECK_OUT", "latitude": "8.0000", "longitude": "81.0000"},
            files={"face_image": ("punch.jpg", b"fake-jpeg-bytes", "image/jpeg")},
            headers=jane_headers,
        )
    assert punch_out.status_code == 200, punch_out.text
    assert punch_out.json()["location_type"] == "REMOTE"
    assert punch_out.json()["approval_status"] == "PENDING"

    # Admin reviews and rejects remote check-out with custom reason
    pending = client.get("/api/v1/approvals", params={"status": "PENDING"}, headers=headers)
    assert pending.status_code == 200
    assert len(pending.json()) == 1
    approval_id = pending.json()[0]["approval_id"]

    dec_res = client.patch(
        f"/api/v1/approvals/{approval_id}/decision",
        data={"decision": "REJECTED", "rejection_reason": "Outside approved travel zone"},
        headers=headers,
    )
    assert dec_res.status_code == 200

    # Jane's history includes rejection reason
    hist = client.get("/api/v1/attendance/my-history", headers=jane_headers)
    assert hist.status_code == 200
    assert hist.json()[0]["check_out_status"] == "REJECTED"
    assert hist.json()[0]["check_out_rejection_reason"] == "Outside approved travel zone"


def test_change_password_and_biometric_validation(client: TestClient):
    token = _login(client, "admin", "admin123")["access_token"]
    headers = _auth_header(token)

    bad_pw = client.post(
        "/api/v1/auth/change-password",
        data={"current_password": "wrong", "new_password": "newpass123"},
        headers=headers,
    )
    assert bad_pw.status_code == 400

    ok_pw = client.post(
        "/api/v1/auth/change-password",
        data={"current_password": "admin123", "new_password": "newpass123"},
        headers=headers,
    )
    assert ok_pw.status_code == 200
    assert _login(client, "admin", "newpass123")["user"]["username"] == "admin"

    # Biometric unit validation
    with pytest.raises(ValueError, match="Empty image file"):
        process_and_extract_embedding(b"")
    with pytest.raises(ValueError, match="Invalid image file"):
        process_and_extract_embedding(b"not-an-image")

    sim = verify_cosine_similarity([1.0, 0.0], [1.0, 0.0])
    assert abs(sim - 1.0) < 1e-5
    assert verify_cosine_similarity([0.0, 0.0], [1.0, 0.0]) == 0.0

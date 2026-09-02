"""Applications API의 동작과 로그인 보호를 검사합니다."""

import unittest
from unittest.mock import Mock
from uuid import UUID

from fastapi.testclient import TestClient

from app.main import app
from app.routers.applications import get_applications_service

APPLICATION_ID = UUID("cccccccc-cccc-4ccc-8ccc-cccccccccccc")
USER_ID = UUID("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb")


def sample_application() -> dict:
    return {
        "id": str(APPLICATION_ID), "user_id": str(USER_ID), "job_id": None,
        "company_name": "JobFlow", "position": "Backend Developer",
        "current_stage": "preparing", "result": "pending",
        "started_at": "2026-08-31T12:00:00Z", "applied_at": None, "completed_at": None,
        "notes": None, "created_at": "2026-08-31T12:00:00Z", "updated_at": "2026-08-31T12:00:00Z",
    }


class ApplicationsApiTests(unittest.TestCase):
    def setUp(self) -> None:
        self.service = Mock()
        app.dependency_overrides[get_applications_service] = lambda: self.service
        self.client = TestClient(app)

    def tearDown(self) -> None:
        app.dependency_overrides.clear()

    def test_create_application(self) -> None:
        self.service.create.return_value = sample_application()
        response = self.client.post("/applications", json={"company_name": "JobFlow", "position": "Backend Developer"})
        self.assertEqual(response.status_code, 201)

    def test_list_applications(self) -> None:
        self.service.list.return_value = ([sample_application()], 1)
        response = self.client.get("/applications?current_stage=preparing&limit=10")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["total"], 1)

    def test_completed_stage_requires_result(self) -> None:
        response = self.client.post("/applications", json={
            "company_name": "JobFlow", "position": "Backend Developer",
            "current_stage": "completed", "result": "pending",
        })
        self.assertEqual(response.status_code, 422)

    def test_missing_application_returns_404(self) -> None:
        self.service.get.return_value = None
        response = self.client.get(f"/applications/{APPLICATION_ID}")
        self.assertEqual(response.status_code, 404)

    def test_delete_application(self) -> None:
        self.service.delete.return_value = True
        response = self.client.delete(f"/applications/{APPLICATION_ID}")
        self.assertEqual(response.status_code, 204)


class ApplicationsAuthenticationTests(unittest.TestCase):
    def test_applications_require_login(self) -> None:
        app.dependency_overrides.clear()
        response = TestClient(app).get("/applications")
        self.assertEqual(response.status_code, 401)


if __name__ == "__main__":
    unittest.main()

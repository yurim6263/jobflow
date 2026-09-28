"""Applications API의 동작과 로그인 보호를 검사합니다."""

import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import Mock
from uuid import UUID

from fastapi.testclient import TestClient

from app.main import app
from app.routers.applications import get_applications_service
from app.services.applications import ApplicationsService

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

    def test_start_application_from_job(self) -> None:
        self.service.start_from_job.return_value = sample_application()
        response = self.client.post("/applications/from-job/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa")
        self.assertEqual(response.status_code, 201)
        self.service.start_from_job.assert_called_once()

    def test_list_applications(self) -> None:
        self.service.list.return_value = ([sample_application()], 1)
        response = self.client.get("/applications?current_stage=preparing&sort=priority&order=asc&limit=10")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["total"], 1)
        self.assertEqual(self.service.list.call_args.kwargs["sort"], "priority")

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

    def test_application_detail_includes_workspace_summary(self) -> None:
        application = sample_application() | {
            "workspace_summary": {
                "todos_total": 4, "todos_completed": 2,
                "documents_total": 1, "documents_writing": 1,
                "interviews_total": 1, "next_interview_id": None,
                "next_interview_at": None,
            }
        }
        self.service.get.return_value = application
        response = self.client.get(f"/applications/{APPLICATION_ID}")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["workspace_summary"]["todos_completed"], 2)

    def test_delete_application(self) -> None:
        self.service.delete.return_value = True
        response = self.client.delete(f"/applications/{APPLICATION_ID}")
        self.assertEqual(response.status_code, 204)


class ApplicationsAuthenticationTests(unittest.TestCase):
    def test_applications_require_login(self) -> None:
        app.dependency_overrides.clear()
        response = TestClient(app).get("/applications")
        self.assertEqual(response.status_code, 401)


class ApplicationExecutionRuleTests(unittest.TestCase):
    def test_overdue_todo_is_the_single_next_action(self) -> None:
        service = ApplicationsService.__new__(ApplicationsService)
        application = {
            "id": str(APPLICATION_ID), "job_id": None, "current_stage": "preparing",
            "result": "pending", "job_deadline": None, "applied_at": None,
        }
        service._execution_summary(application, [{
            "id": "todo-1", "title": "자기소개서 마무리",
            "due_at": (datetime.now(timezone.utc) - timedelta(days=1)).isoformat(),
            "is_completed": False,
        }], [], [])
        self.assertEqual(application["next_action"]["kind"], "todo")
        self.assertEqual(application["next_action"]["urgency"], "danger")
        self.assertEqual(application["readiness"]["score"], 0)


if __name__ == "__main__":
    unittest.main()

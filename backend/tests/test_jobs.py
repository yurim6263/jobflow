"""Jobs API의 CRUD, 입력 검증, 사용자 토큰 적용을 검사합니다."""

import unittest
from types import SimpleNamespace
from unittest.mock import Mock
from uuid import UUID

from fastapi.testclient import TestClient

from app.core.supabase import get_user_supabase_client
from app.main import app
from app.routers.jobs import get_jobs_service
from app.services.jobs import JobsService

JOB_ID = UUID("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa")
USER_ID = UUID("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb")


def sample_job() -> dict:
    return {
        "id": str(JOB_ID),
        "user_id": str(USER_ID),
        "company_name": "JobFlow",
        "position": "Backend Developer",
        "location": "Seoul",
        "employment_type": "정규직",
        "experience_level": "junior",
        "description": "Build APIs",
        "required_skills": ["Python", "FastAPI"],
        "preferred_skills": ["Supabase"],
        "source_url": "https://example.com/job",
        "deadline": "2026-09-30",
        "is_favorite": True,
        "application_status": "interested",
        "created_at": "2026-08-30T12:00:00Z",
        "updated_at": "2026-08-30T12:00:00Z",
    }


class JobsApiTests(unittest.TestCase):
    def setUp(self) -> None:
        self.service = Mock()
        app.dependency_overrides[get_jobs_service] = lambda: self.service
        self.client = TestClient(app)

    def tearDown(self) -> None:
        app.dependency_overrides.clear()

    def test_create_job(self) -> None:
        self.service.create.return_value = sample_job()
        response = self.client.post(
            "/jobs",
            json={"company_name": " JobFlow ", "position": "Backend Developer"},
        )
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["company_name"], "JobFlow")

    def test_list_jobs_with_query_options(self) -> None:
        self.service.list.return_value = ([sample_job()], 1)
        response = self.client.get(
            "/jobs?search=Backend&application_status=interested&is_favorite=true"
            "&sort=deadline&order=asc&limit=10&offset=0"
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["total"], 1)
        self.service.list.assert_called_once_with(
            search="Backend",
            application_status="interested",
            is_favorite=True,
            sort="deadline",
            order="asc",
            limit=10,
            offset=0,
        )

    def test_get_missing_job_returns_404(self) -> None:
        self.service.get.return_value = None
        response = self.client.get(f"/jobs/{JOB_ID}")
        self.assertEqual(response.status_code, 404)

    def test_update_job(self) -> None:
        updated = sample_job()
        updated["application_status"] = "applied"
        self.service.update.return_value = updated
        response = self.client.patch(
            f"/jobs/{JOB_ID}", json={"application_status": "applied"}
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["application_status"], "applied")

    def test_delete_job(self) -> None:
        self.service.delete.return_value = True
        response = self.client.delete(f"/jobs/{JOB_ID}")
        self.assertEqual(response.status_code, 204)

    def test_invalid_status_is_rejected(self) -> None:
        response = self.client.post(
            "/jobs",
            json={
                "company_name": "JobFlow",
                "position": "Backend Developer",
                "application_status": "unknown",
            },
        )
        self.assertEqual(response.status_code, 422)


class JobsAuthenticationTests(unittest.TestCase):
    def test_jobs_require_login(self) -> None:
        app.dependency_overrides.clear()
        response = TestClient(app).get("/jobs")
        self.assertEqual(response.status_code, 401)

    def test_user_database_client_uses_request_token(self) -> None:
        client = get_user_supabase_client("test-user-token")
        self.assertEqual(
            client.postgrest.headers.get("authorization"),
            "Bearer test-user-token",
        )


class JobsServiceTests(unittest.TestCase):
    def test_deadline_sort_keeps_expired_jobs_after_upcoming_and_undated_jobs(self) -> None:
        upcoming_query = Mock()
        undated_query = Mock()
        expired_query = Mock()
        for query in (upcoming_query, undated_query, expired_query):
            query.gte.return_value = query
            query.is_.return_value = query
            query.lt.return_value = query
            query.order.return_value = query
            query.range.return_value = query

        upcoming_query.execute.return_value = SimpleNamespace(
            data=[{"id": "upcoming-2"}], count=2
        )
        undated_query.execute.return_value = SimpleNamespace(
            data=[{"id": "undated"}], count=1
        )
        expired_query.execute.return_value = SimpleNamespace(
            data=[{"id": "expired-1"}, {"id": "expired-2"}], count=2
        )

        service = object.__new__(JobsService)
        service._build_list_query = Mock(
            side_effect=[upcoming_query, undated_query, expired_query]
        )

        items, total = service._list_by_relevant_deadline(
            search=None,
            application_status=None,
            is_favorite=None,
            limit=4,
            offset=1,
        )

        self.assertEqual(
            [item["id"] for item in items],
            ["upcoming-2", "undated", "expired-1", "expired-2"],
        )
        self.assertEqual(total, 5)
        upcoming_query.gte.assert_called_once()
        undated_query.is_.assert_called_once_with("deadline", "null")
        expired_query.lt.assert_called_once()
        upcoming_query.order.assert_called_once_with(
            "deadline", desc=False, nullsfirst=False
        )
        expired_query.order.assert_called_once_with(
            "deadline", desc=True, nullsfirst=False
        )


if __name__ == "__main__":
    unittest.main()

"""Dashboard 요약 API 응답과 로그인 보호를 검사합니다."""

import unittest
from unittest.mock import Mock

from fastapi.testclient import TestClient

from app.main import app
from app.routers.dashboard import get_dashboard_service


class DashboardApiTests(unittest.TestCase):
    def setUp(self):
        self.service = Mock(); app.dependency_overrides[get_dashboard_service] = lambda: self.service
        self.client = TestClient(app)

    def tearDown(self):
        app.dependency_overrides.clear()

    def test_get_dashboard_summary(self):
        self.service.summary.return_value = {
            "counts": {"jobs": 2, "favorites": 1, "active_applications": 1, "incomplete_todos": 3, "upcoming_interviews": 1, "writing_documents": 1},
            "application_stage_counts": {"preparing": 1, "applied": 0, "screening": 0, "interview": 0, "completed": 0},
            "today_todos": [], "upcoming_events": [], "favorite_jobs": [], "recent_applications": [], "recent_interviews": [], "recent_documents": [],
        }
        response = self.client.get("/dashboard/summary")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["counts"]["jobs"], 2)

    def test_authenticated_get_supports_private_etag_revalidation(self):
        self.service.summary.return_value = {"counts": {"jobs": 2}}
        headers = {"Authorization": "Bearer cache-test"}

        first = self.client.get("/dashboard/summary", headers=headers)
        second = self.client.get(
            "/dashboard/summary",
            headers={**headers, "If-None-Match": first.headers["etag"]},
        )

        self.assertEqual(first.status_code, 200)
        self.assertEqual(first.headers["cache-control"], "private, max-age=0, must-revalidate")
        self.assertEqual(second.status_code, 304)
        self.assertEqual(second.content, b"")


class DashboardAuthenticationTests(unittest.TestCase):
    def test_dashboard_requires_login(self):
        app.dependency_overrides.clear()
        self.assertEqual(TestClient(app).get("/dashboard/summary").status_code, 401)


if __name__ == "__main__":
    unittest.main()

"""Analytics 집계 기준과 인증 API를 검증합니다."""

import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import Mock

from fastapi.testclient import TestClient

from app.main import app
from app.routers.analytics import get_analytics_service
from app.services.analytics import build_analytics

KST = timezone(timedelta(hours=9))


class AnalyticsTests(unittest.TestCase):
    def test_builds_conversion_time_trend_and_risk_metrics(self):
        now = datetime(2026, 9, 6, 12, tzinfo=KST); start = datetime(2026, 8, 1, tzinfo=KST); end = datetime(2026, 9, 7, tzinfo=KST)
        data = {
            "applications": [
                {"id": "a1", "current_stage": "completed", "result": "accepted", "started_at": "2026-08-01T00:00:00+09:00", "applied_at": "2026-08-03T00:00:00+09:00", "completed_at": "2026-08-13T00:00:00+09:00"},
                {"id": "a2", "current_stage": "interview", "result": "pending", "started_at": "2026-08-10T00:00:00+09:00", "applied_at": "2026-08-11T00:00:00+09:00", "completed_at": None},
                {"id": "a3", "current_stage": "completed", "result": "rejected", "started_at": "2026-08-15T00:00:00+09:00", "applied_at": "2026-08-16T00:00:00+09:00", "completed_at": "2026-08-20T00:00:00+09:00"},
                {"id": "a4", "current_stage": "preparing", "result": "pending", "started_at": "2026-08-20T00:00:00+09:00", "applied_at": None, "completed_at": None},
            ],
            "interviews": [{"id": "i1", "application_id": "a1", "interview_at": "2026-08-08T10:00:00+09:00", "status": "completed", "result": "passed"}],
            "todos": [{"id": "t1", "priority": "high", "due_at": "2026-09-05T10:00:00+09:00", "is_completed": False}],
            "jobs": [{"id": "j1", "deadline": "2026-09-10", "application_status": "interested"}],
            "documents": [{"id": "d1", "status": "writing"}],
        }

        result = build_analytics(data, start, end, now)

        self.assertEqual(result["summary"]["actual_applications"], 3)
        self.assertEqual(result["summary"]["interview"], 66.7)
        self.assertEqual(result["summary"]["acceptance"], 50.0)
        self.assertEqual(result["summary"]["average_result_days"], 7.0)
        self.assertEqual(result["risks"]["overdue_todos"], 1)
        self.assertEqual(result["risks"]["closing_jobs"], 1)
        self.assertTrue(result["trend"])


class AnalyticsApiTests(unittest.TestCase):
    def tearDown(self): app.dependency_overrides.clear()

    def test_overview_endpoint(self):
        service = Mock(); service.overview.return_value = {"summary": {"interview": 50.0}}
        app.dependency_overrides[get_analytics_service] = lambda: service
        response = TestClient(app).get("/analytics/overview?start_date=2026-08-01&end_date=2026-09-01")
        self.assertEqual(response.status_code, 200)
        service.overview.assert_called_once()

    def test_invalid_period(self):
        service = Mock(); app.dependency_overrides[get_analytics_service] = lambda: service
        response = TestClient(app).get("/analytics/overview?start_date=2026-09-02&end_date=2026-09-01")
        self.assertEqual(response.status_code, 422)

    def test_requires_login(self):
        app.dependency_overrides.clear()
        self.assertEqual(TestClient(app).get("/analytics/overview").status_code, 401)


if __name__ == "__main__": unittest.main()

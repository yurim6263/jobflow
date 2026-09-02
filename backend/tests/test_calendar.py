"""Calendar API와 개인 일정 입력 검증을 검사합니다."""

import unittest
from unittest.mock import Mock
from uuid import UUID

from fastapi.testclient import TestClient

from app.main import app
from app.routers.calendar import get_calendar_service

EVENT_ID = UUID("eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee")
USER_ID = UUID("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb")


def sample_personal_event() -> dict:
    return {
        "id": str(EVENT_ID), "user_id": str(USER_ID), "title": "모의 면접",
        "description": None, "start_at": "2026-09-03T10:00:00Z",
        "end_at": "2026-09-03T11:00:00Z", "is_all_day": False,
        "created_at": "2026-08-31T12:00:00Z", "updated_at": "2026-08-31T12:00:00Z",
    }


class CalendarApiTests(unittest.TestCase):
    def setUp(self) -> None:
        self.service = Mock()
        app.dependency_overrides[get_calendar_service] = lambda: self.service
        self.client = TestClient(app)

    def tearDown(self) -> None:
        app.dependency_overrides.clear()

    def test_list_calendar_events(self) -> None:
        self.service.list_events.return_value = [{
            "id": f"interview:{EVENT_ID}", "source_type": "interview", "source_id": str(EVENT_ID),
            "application_id": None, "title": "JobFlow · 실무 면접",
            "start_at": "2026-09-03T10:00:00Z", "is_all_day": False,
            "route": f"/interview/{EVENT_ID}", "interview_stage": "practical",
            "interview_status": "scheduled", "interview_result": "pending",
        }]
        response = self.client.get(
            "/calendar/events?start=2026-09-01T00:00:00Z&end=2026-10-01T00:00:00Z"
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["items"][0]["source_type"], "interview")
        self.assertEqual(response.json()["items"][0]["interview_status"], "scheduled")

    def test_invalid_calendar_range_is_rejected(self) -> None:
        response = self.client.get(
            "/calendar/events?start=2026-10-01T00:00:00Z&end=2026-09-01T00:00:00Z"
        )
        self.assertEqual(response.status_code, 400)

    def test_create_personal_event(self) -> None:
        self.service.create_personal.return_value = sample_personal_event()
        response = self.client.post("/calendar/personal-events", json={
            "title": "모의 면접", "start_at": "2026-09-03T10:00:00Z",
            "end_at": "2026-09-03T11:00:00Z",
        })
        self.assertEqual(response.status_code, 201)

    def test_invalid_personal_event_range_is_rejected(self) -> None:
        response = self.client.post("/calendar/personal-events", json={
            "title": "잘못된 일정", "start_at": "2026-09-03T11:00:00Z",
            "end_at": "2026-09-03T10:00:00Z",
        })
        self.assertEqual(response.status_code, 422)

    def test_update_missing_personal_event_returns_404(self) -> None:
        self.service.update_personal.return_value = None
        response = self.client.patch(
            f"/calendar/personal-events/{EVENT_ID}", json={"title": "변경"}
        )
        self.assertEqual(response.status_code, 404)

    def test_delete_personal_event(self) -> None:
        self.service.delete_personal.return_value = True
        response = self.client.delete(f"/calendar/personal-events/{EVENT_ID}")
        self.assertEqual(response.status_code, 204)


class CalendarAuthenticationTests(unittest.TestCase):
    def test_calendar_requires_login(self) -> None:
        app.dependency_overrides.clear()
        response = TestClient(app).get(
            "/calendar/events?start=2026-09-01T00:00:00Z&end=2026-10-01T00:00:00Z"
        )
        self.assertEqual(response.status_code, 401)


if __name__ == "__main__":
    unittest.main()

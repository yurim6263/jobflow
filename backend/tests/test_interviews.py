"""Interview API의 면접 복기·실제 질문 CRUD와 로그인 보호를 검사합니다."""

import unittest
from unittest.mock import Mock
from uuid import UUID

from fastapi.testclient import TestClient

from app.main import app
from app.routers.interviews import get_interviews_service

INTERVIEW_ID = UUID("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa")
QUESTION_ID = UUID("cccccccc-cccc-4ccc-8ccc-cccccccccccc")
APPLICATION_ID = UUID("dddddddd-dddd-4ddd-8ddd-dddddddddddd")


def sample_interview():
    return {
        "id": str(INTERVIEW_ID), "application_id": str(APPLICATION_ID),
        "interview_at": "2026-09-02T10:00:00+09:00", "stage": "practical",
        "format": "video", "status": "completed", "result": "pending",
        "questions": [], "application": {"company_name": "JobFlow", "position": "개발자"},
    }


class InterviewsApiTests(unittest.TestCase):
    def setUp(self):
        self.service = Mock()
        app.dependency_overrides[get_interviews_service] = lambda: self.service
        self.client = TestClient(app)

    def tearDown(self):
        app.dependency_overrides.clear()

    def test_list_interviews(self):
        self.service.list.return_value = ([sample_interview()], 1)
        response = self.client.get(f"/interviews?stage=practical&status=completed&application_id={APPLICATION_ID}")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["total"], 1)
        self.assertEqual(self.service.list.call_args.kwargs["application_id"], APPLICATION_ID)

    def test_create_interview(self):
        self.service.create.return_value = sample_interview()
        response = self.client.post("/interviews", json={
            "application_id": str(APPLICATION_ID), "interview_at": "2026-09-02T10:00:00+09:00",
        })
        self.assertEqual(response.status_code, 201)

    def test_rating_range_is_validated(self):
        response = self.client.post("/interviews", json={
            "application_id": str(APPLICATION_ID), "interview_at": "2026-09-02T10:00:00+09:00",
            "self_rating": 6,
        })
        self.assertEqual(response.status_code, 422)

    def test_add_actual_question(self):
        self.service.add_question.return_value = {"id": str(QUESTION_ID), "question": "실제로 받은 질문"}
        response = self.client.post(f"/interviews/{INTERVIEW_ID}/questions", json={"question": "실제로 받은 질문"})
        self.assertEqual(response.status_code, 201)

    def test_delete_missing_interview_returns_404(self):
        self.service.delete.return_value = False
        self.assertEqual(self.client.delete(f"/interviews/{INTERVIEW_ID}").status_code, 404)

    def test_generate_ai_mock(self):
        self.service.generate_mock.return_value = sample_interview()
        document_id = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee"
        response = self.client.post(f"/interviews/{INTERVIEW_ID}/ai-mock", json={"document_id": document_id, "question_count": 7})
        self.assertEqual(response.status_code, 200)
        self.service.generate_mock.assert_called_once_with(INTERVIEW_ID, UUID(document_id), 7)

    def test_generate_ai_feedback(self):
        self.service.generate_feedback.return_value = sample_interview()
        response = self.client.post(f"/interviews/{INTERVIEW_ID}/ai-feedback", json={})
        self.assertEqual(response.status_code, 200)
        self.service.generate_feedback.assert_called_once_with(INTERVIEW_ID, None)


class InterviewsAuthenticationTests(unittest.TestCase):
    def test_interviews_require_login(self):
        app.dependency_overrides.clear()
        self.assertEqual(TestClient(app).get("/interviews").status_code, 401)


if __name__ == "__main__":
    unittest.main()

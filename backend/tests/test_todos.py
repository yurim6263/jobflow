"""Todo API의 CRUD, 필터, 완료 처리와 로그인 보호를 검사합니다."""

import unittest
from unittest.mock import Mock
from uuid import UUID

from fastapi.testclient import TestClient

from app.main import app
from app.routers.todos import get_todos_service

TODO_ID = UUID("dddddddd-dddd-4ddd-8ddd-dddddddddddd")
USER_ID = UUID("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb")


def sample_todo() -> dict:
    return {
        "id": str(TODO_ID), "user_id": str(USER_ID), "job_id": None, "application_id": None,
        "title": "자기소개서 작성", "description": None, "priority": "high",
        "due_at": "2026-09-02T09:00:00Z", "is_completed": False, "completed_at": None,
        "created_at": "2026-08-31T12:00:00Z", "updated_at": "2026-08-31T12:00:00Z",
    }


class TodosApiTests(unittest.TestCase):
    def setUp(self) -> None:
        self.service = Mock()
        app.dependency_overrides[get_todos_service] = lambda: self.service
        self.client = TestClient(app)

    def tearDown(self) -> None:
        app.dependency_overrides.clear()

    def test_create_todo(self) -> None:
        self.service.create.return_value = sample_todo()
        response = self.client.post("/todos", json={"title": "자기소개서 작성", "priority": "high"})
        self.assertEqual(response.status_code, 201)

    def test_list_todos_with_filters(self) -> None:
        self.service.list.return_value = ([sample_todo()], 1)
        response = self.client.get("/todos?completed=false&period=today&priority=high")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["total"], 1)

    def test_group_view_can_request_up_to_500_todos(self) -> None:
        self.service.list.return_value = ([sample_todo()], 1)
        response = self.client.get("/todos?limit=500")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.service.list.call_args.kwargs["limit"], 500)

    def test_invalid_priority_is_rejected(self) -> None:
        response = self.client.post("/todos", json={"title": "테스트", "priority": "urgent"})
        self.assertEqual(response.status_code, 422)

    def test_missing_todo_returns_404(self) -> None:
        self.service.get.return_value = None
        response = self.client.get(f"/todos/{TODO_ID}")
        self.assertEqual(response.status_code, 404)

    def test_toggle_todo(self) -> None:
        completed = sample_todo()
        completed["is_completed"] = True
        completed["completed_at"] = "2026-08-31T13:00:00Z"
        self.service.update.return_value = completed
        response = self.client.patch(f"/todos/{TODO_ID}", json={"is_completed": True})
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.json()["is_completed"])

    def test_delete_todo(self) -> None:
        self.service.delete.return_value = True
        response = self.client.delete(f"/todos/{TODO_ID}")
        self.assertEqual(response.status_code, 204)


class TodosAuthenticationTests(unittest.TestCase):
    def test_todos_require_login(self) -> None:
        app.dependency_overrides.clear()
        response = TestClient(app).get("/todos")
        self.assertEqual(response.status_code, 401)


if __name__ == "__main__":
    unittest.main()

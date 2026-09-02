"""Career API의 통합 조회와 항목 CRUD, 로그인 보호를 검사합니다."""

import unittest
from unittest.mock import MagicMock, Mock, patch
from uuid import UUID

from fastapi.testclient import TestClient

from app.main import app
from app.routers.career import get_career_service
from app.services.career import CareerService

ITEM_ID = UUID("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa")


class CareerApiTests(unittest.TestCase):
    def setUp(self):
        self.service = Mock()
        app.dependency_overrides[get_career_service] = lambda: self.service
        self.client = TestClient(app)

    def tearDown(self):
        app.dependency_overrides.clear()

    def test_get_overview(self):
        self.service.overview.return_value = {
            "profile": None, "experiences": [], "projects": [], "educations": [],
            "certifications": [], "awards": [], "skills": [],
        }
        response = self.client.get("/career")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["awards"], [])

    def test_save_profile(self):
        self.service.save_profile.return_value = {"target_role": "프론트엔드 개발자"}
        response = self.client.put("/career/profile", json={"target_role": "프론트엔드 개발자", "interests": ["React"]})
        self.assertEqual(response.status_code, 200)

    def test_create_award(self):
        self.service.create.return_value = {"id": str(ITEM_ID), "title": "우수상"}
        response = self.client.post("/career/awards", json={"title": "우수상"})
        self.assertEqual(response.status_code, 201)
        self.service.create.assert_called_once()

    def test_delete_missing_skill_returns_404(self):
        self.service.delete.return_value = False
        response = self.client.delete(f"/career/skills/{ITEM_ID}")
        self.assertEqual(response.status_code, 404)


class CareerAuthenticationTests(unittest.TestCase):
    def test_career_requires_login(self):
        app.dependency_overrides.clear()
        self.assertEqual(TestClient(app).get("/career").status_code, 401)


class CareerServiceTests(unittest.TestCase):
    @patch("app.services.career.get_user_supabase_client")
    def test_overview_accepts_missing_profile(self, client_factory):
        client = MagicMock(); client_factory.return_value = client
        profile_query = MagicMock(); profile_query.select.return_value.eq.return_value.maybe_single.return_value.execute.return_value = None
        empty_query = MagicMock(); empty_query.select.return_value.order.return_value.execute.return_value.data = []
        client.table.side_effect = lambda table: profile_query if table == "career_profiles" else empty_query

        result = CareerService("token", "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb").overview()

        self.assertIsNone(result["profile"])
        self.assertEqual(result["skills"], [])


if __name__ == "__main__":
    unittest.main()

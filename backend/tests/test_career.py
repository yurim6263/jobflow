"""Career API의 통합 조회와 항목 CRUD, 로그인 보호를 검사합니다."""

import unittest
from unittest.mock import MagicMock, Mock, patch
from uuid import UUID

from fastapi.testclient import TestClient

from app.main import app
from app.routers.career import get_career_service
from app.services.career import CareerService
from app.services.career_pdf import make_html
from app.services.career_documents import make_markdown, render_docx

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
            "activities": [], "certifications": [], "awards": [], "skills": [],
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

    def test_create_activity(self):
        self.service.create.return_value = {"id": str(ITEM_ID), "name": "개발자 부트캠프"}
        response = self.client.post("/career/activities", json={
            "activity_type": "bootcamp", "name": "개발자 부트캠프", "organizer": "교육기관",
        })
        self.assertEqual(response.status_code, 201)
        self.service.create.assert_called_once_with("activities", {
            "activity_type": "bootcamp", "name": "개발자 부트캠프", "organizer": "교육기관",
            "start_date": None, "end_date": None, "role": None, "description": None,
            "achievements": None, "activity_url": None,
        })

    def test_add_certification_attachment(self):
        self.service.add_attachment.return_value = {"id": str(ITEM_ID), "file_name": "license.pdf"}
        response = self.client.post(f"/career/certifications/{ITEM_ID}/attachments", json={
            "file_name": "license.pdf", "storage_path": f"user/certifications/{ITEM_ID}/license.pdf",
            "mime_type": "application/pdf", "file_size": 1024,
        })
        self.assertEqual(response.status_code, 201)

    def test_missing_attachment_returns_404(self):
        self.service.delete_attachment.return_value = False
        response = self.client.delete(f"/career/awards/{ITEM_ID}/attachments/{ITEM_ID}")
        self.assertEqual(response.status_code, 404)

    @patch("app.routers.career.render_pdf", return_value=b"%PDF-test")
    def test_export_pdf(self, render):
        self.service.overview.return_value = {"profile": {"full_name": "홍길동"}, "experiences": [], "projects": [], "educations": [], "certifications": [], "awards": [], "skills": []}
        response = self.client.post("/career/exports/pdf", json={"document_type": "summary"})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.headers["content-type"], "application/pdf")
        self.assertTrue(response.content.startswith(b"%PDF"))

    @patch("app.routers.career.render_docx", return_value=b"PK\x03\x04-test")
    def test_export_word(self, render):
        self.service.overview.return_value = {"profile": {"full_name": "홍길동"}}
        response = self.client.post("/career/exports/word", json={"document_type": "integrated", "template": "modern"})
        self.assertEqual(response.status_code, 200)
        self.assertIn("wordprocessingml", response.headers["content-type"])
        self.assertTrue(response.content.startswith(b"PK\x03\x04"))

    def test_export_markdown(self):
        self.service.overview.return_value = {"profile": {"full_name": "홍길동"}}
        response = self.client.post("/career/exports/markdown", json={"document_type": "integrated"})
        self.assertEqual(response.status_code, 200)
        self.assertIn("text/markdown", response.headers["content-type"])
        self.assertIn("# 홍길동", response.text)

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

    def test_pdf_html_escapes_user_content(self):
        data = {"profile": {"full_name": "<script>"}, "experiences": [], "projects": [], "educations": [], "certifications": [], "awards": [], "skills": []}
        html = make_html(data, {"document_type": "summary", "profile_fields": []})
        self.assertIn("&lt;script&gt;", html)
        self.assertNotIn("<h1><script>", html)

    def test_pdf_combines_selected_address_fields_and_places_project_role_below_title(self):
        data = {
            "profile": {"full_name": "홍길동", "address": "서울시 강남구", "address_detail": "101동 202호"},
            "experiences": [], "educations": [], "certifications": [], "awards": [], "skills": [],
            "projects": [{"id": "project-1", "name": "채용 관리 서비스", "role": "프론트엔드 개발"}],
        }
        html = make_html(data, {
            "document_type": "integrated",
            "profile_fields": ["address", "address_detail"],
            "project_ids": ["project-1"],
        })

        self.assertIn("서울시 강남구 101동 202호", html)
        self.assertNotIn("상세 주소</b>", html)
        self.assertIn('<p class="project-role">프론트엔드 개발</p>', html)
        self.assertNotIn("position:fixed", html)

    def test_pdf_keeps_section_heading_and_items_together_across_pages(self):
        data = {
            "profile": {"full_name": "홍길동"}, "experiences": [], "projects": [],
            "educations": [], "activities": [], "certifications": [], "skills": [],
            "awards": [{"id": "award-1", "title": "우수논문상", "issuer": "한국학회"}],
        }
        html = make_html(data, {"document_type": "integrated", "award_ids": ["award-1"]})

        self.assertIn("break-after:avoid-page", html)
        self.assertIn("break-inside:avoid-page", html)
        self.assertIn("section>article:first-of-type", html)

    def test_markdown_and_word_are_text_based_documents(self):
        data = {
            "profile": {"full_name": "홍길동", "target_role": "백엔드 개발자"},
            "educations": [], "experiences": [], "projects": [], "activities": [],
            "skills": [], "certifications": [], "awards": [],
        }
        options = {"document_type": "integrated", "profile_fields": ["target_role"], "template": "bright"}

        markdown = make_markdown(data, options)
        word = render_docx(data, options)

        self.assertIn("# 홍길동", markdown)
        self.assertIn("희망 직무: 백엔드 개발자", markdown)
        self.assertTrue(word.startswith(b"PK\x03\x04"))


if __name__ == "__main__":
    unittest.main()

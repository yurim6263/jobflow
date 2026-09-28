"""Documents API와 문서 항목 생성 및 로그인 보호를 검사합니다."""

import unittest
from unittest.mock import Mock, patch
from uuid import UUID

from fastapi.testclient import TestClient

from app.main import app
from app.routers.documents import get_documents_service

DOC_ID = UUID("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa")
USER_ID = UUID("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb")
APPLICATION_ID = UUID("dddddddd-dddd-4ddd-8ddd-dddddddddddd")


def sample_document(detail=False):
    data = {"id": str(DOC_ID), "user_id": str(USER_ID), "job_id": None, "application_id": None,
            "source_document_id": None, "title": "ABC회사 지원서류", "document_type": "cover_letter",
            "status": "draft", "description": None, "item_count": 0,
            "created_at": "2026-09-01T00:00:00Z", "updated_at": "2026-09-01T00:00:00Z"}
    if detail: data.update({"items": [], "attachments": []})
    return data


class DocumentsApiTests(unittest.TestCase):
    def setUp(self):
        self.service = Mock(); app.dependency_overrides[get_documents_service] = lambda: self.service
        self.client = TestClient(app)

    def tearDown(self): app.dependency_overrides.clear()

    def test_list_documents(self):
        self.service.list.return_value = ([sample_document()], 1)
        response = self.client.get(f"/documents?document_type=cover_letter&sort=work_needed&order=asc&application_id={APPLICATION_ID}")
        self.assertEqual(response.status_code, 200); self.assertEqual(response.json()["total"], 1)
        self.assertEqual(self.service.list.call_args.args[3], "work_needed")
        self.assertEqual(self.service.list.call_args.args[7], APPLICATION_ID)

    def test_create_document(self):
        self.service.create.return_value = sample_document()
        response = self.client.post("/documents", json={"title": "ABC회사 지원서류", "document_type": "cover_letter"})
        self.assertEqual(response.status_code, 201)

    def test_get_document(self):
        self.service.get.return_value = sample_document(True)
        self.assertEqual(self.client.get(f"/documents/{DOC_ID}").status_code, 200)

    def test_add_item(self):
        self.service.add_item.return_value = {"id": "cccccccc-cccc-4ccc-8ccc-cccccccccccc", "document_id": str(DOC_ID),
          "user_id": str(USER_ID), "prompt": "지원 동기", "answer": "", "max_characters": 500, "sort_order": 0,
          "created_at": "2026-09-01T00:00:00Z", "updated_at": "2026-09-01T00:00:00Z"}
        response = self.client.post(f"/documents/{DOC_ID}/items", json={"prompt": "지원 동기", "max_characters": 500})
        self.assertEqual(response.status_code, 201)

    @patch("app.routers.documents.review_document_item")
    def test_review_item(self, review):
        self.service.get_item_context.return_value = (
            {"title": "ABC 지원서", "document_type": "cover_letter"},
            {"prompt": "지원 동기", "answer": "문제를 개선했습니다.", "max_characters": 500},
            {"company_name": "ABC", "position": "백엔드 개발자"},
            {"projects": [{"id": "project-1", "name": "JobFlow"}]},
        )
        review.return_value = {"summary": "핵심 경험이 분명합니다.", "strengths": ["간결함"], "improvements": ["성과 구체화"], "missing_information": [], "revised_answer": "문제를 분석해 개선했습니다.", "character_count": 15, "used_sources": []}
        response = self.client.post(f"/documents/{DOC_ID}/items/cccccccc-cccc-4ccc-8ccc-cccccccccccc/ai-review", json={"focus": "job_fit"})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["strengths"], ["간결함"])
        review.assert_called_once()

    def test_review_missing_item_returns_404(self):
        self.service.get_item_context.return_value = None
        response = self.client.post(f"/documents/{DOC_ID}/items/cccccccc-cccc-4ccc-8ccc-cccccccccccc/ai-review", json={})
        self.assertEqual(response.status_code, 404)


class DocumentsAuthenticationTests(unittest.TestCase):
    def test_documents_require_login(self):
        app.dependency_overrides.clear()
        self.assertEqual(TestClient(app).get("/documents").status_code, 401)


if __name__ == "__main__": unittest.main()

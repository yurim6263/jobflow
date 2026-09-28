"""문서 AI 첨삭 프롬프트와 응답 처리를 검증합니다."""

import json
import unittest
from unittest.mock import Mock, patch

from fastapi import HTTPException

from app.services.document_ai import REVIEW_SCHEMA, _select_relevant_career, review_document_item


class DocumentAiTests(unittest.TestCase):
    @patch("app.services.document_ai.settings")
    def test_requires_api_key(self, settings):
        settings.gemini_api_key = ""
        with self.assertRaises(HTTPException) as context:
            review_document_item({}, {"answer": "원문"}, None, {}, "overall")
        self.assertEqual(context.exception.status_code, 503)

    @patch("app.services.document_ai.httpx.post")
    @patch("app.services.document_ai.settings")
    def test_returns_structured_review_and_respects_limit(self, settings, post):
        settings.gemini_api_key = "test-key"; settings.gemini_model = "test-model"
        result = {"summary": "총평", "strengths": ["강점"], "improvements": ["개선"], "missing_information": [], "revised_answer": "123456789", "used_sources": []}
        response = Mock(); response.json.return_value = {"steps": [{"type": "thought"}, {"type": "model_output", "content": [{"type": "text", "text": json.dumps(result)}]}]}; post.return_value = response
        review = review_document_item({"title": "문서", "document_type": "cover_letter"}, {"prompt": "질문", "answer": "원문", "max_characters": 5}, None, {}, "overall")
        self.assertEqual(review["revised_answer"], "12345")
        self.assertEqual(review["character_count"], 5)
        request = post.call_args
        self.assertTrue(request.args[0].endswith("/interactions"))
        self.assertEqual(request.kwargs["headers"]["x-goog-api-key"], "test-key")
        self.assertEqual(request.kwargs["json"]["model"], "test-model")
        self.assertIs(request.kwargs["json"]["store"], False)
        self.assertEqual(request.kwargs["json"]["generation_config"]["max_output_tokens"], 8192)
        self.assertEqual(request.kwargs["json"]["response_format"]["mime_type"], "application/json")
        self.assertIn("칭찬이나 긍정 평가는 절대 포함하지 마세요", request.kwargs["json"]["input"])
        self.assertIn("글자 수 목표: 4~5자", request.kwargs["json"]["input"])
        self.assertIn("칭찬이나 이미 잘 적용되었다는 평가는 포함하지 않는다", REVIEW_SCHEMA["properties"]["improvements"]["description"])

    @patch("app.services.document_ai.httpx.post")
    @patch("app.services.document_ai.settings")
    def test_expands_short_answer_when_evidence_is_sufficient(self, settings, post):
        settings.gemini_api_key = "test-key"; settings.gemini_model = "test-model"
        first = {"summary": "총평", "strengths": [], "improvements": [], "missing_information": [], "revised_answer": "짧은 개선문", "used_sources": []}
        second = first | {"revised_answer": "구체적인 경험과 행동을 충분히 연결해 작성한 개선문입니다. " * 4}
        responses = []
        for result in (first, second):
            response = Mock(); response.json.return_value = {"steps": [{"type": "model_output", "content": [{"type": "text", "text": json.dumps(result)}]}]}; responses.append(response)
        post.side_effect = responses

        review = review_document_item(
            {"title": "문서", "document_type": "cover_letter"},
            {"prompt": "경험을 설명하세요", "answer": "프로젝트에서 사용자 요구사항을 분석하고 API를 구현한 뒤 테스트와 배포까지 담당했습니다." * 3, "max_characters": 120},
            None, {}, "overall",
        )

        self.assertEqual(post.call_count, 2)
        self.assertGreater(len(review["revised_answer"]), len(first["revised_answer"]))
        self.assertLessEqual(review["character_count"], 120)

    @patch("app.services.document_ai.time.sleep")
    @patch("app.services.document_ai.httpx.post")
    @patch("app.services.document_ai.settings")
    def test_retries_temporary_gemini_errors(self, settings, post, sleep):
        settings.gemini_api_key = "test-key"; settings.gemini_model = "test-model"
        failure = Mock(status_code=503); failure.json.return_value = {"error": {"code": "service_unavailable"}}
        success = Mock(); success.json.return_value = {"steps": [{"type": "model_output", "content": [{"type": "text", "text": json.dumps({"summary": "총평", "strengths": [], "improvements": [], "missing_information": [], "revised_answer": "개선문", "used_sources": []})}]}]}
        post.side_effect = [__import__("httpx").HTTPStatusError("busy", request=Mock(), response=failure), success]
        result = review_document_item({"title": "문서"}, {"prompt": "질문", "answer": "원문"}, None, {}, "overall")
        self.assertEqual(result["revised_answer"], "개선문")
        self.assertEqual(post.call_count, 2)
        sleep.assert_called_once()

    @patch("app.services.document_ai.time.sleep")
    @patch("app.services.document_ai.httpx.post")
    @patch("app.services.document_ai.settings")
    def test_quota_error_is_not_misreported_as_model_error(self, settings, post, sleep):
        settings.gemini_api_key = "test-key"; settings.gemini_model = "gemini-3.8-flash"
        response = Mock(status_code=429)
        response.json.return_value = {"error": {"code": "too_many_requests", "message": "Quota exceeded, model: gemini-3.8-flash"}}
        post.side_effect = __import__("httpx").HTTPStatusError("quota", request=Mock(), response=response)

        with self.assertRaises(HTTPException) as context:
            review_document_item({"title": "문서"}, {"prompt": "질문", "answer": "원문"}, None, {}, "overall")

        self.assertEqual(context.exception.status_code, 429)
        self.assertIn("무료 사용 한도", context.exception.detail)
        self.assertEqual(post.call_count, 1)

    @patch("app.services.document_ai.settings")
    def test_blank_answer_requires_career_data(self, settings):
        settings.gemini_api_key = "test-key"; settings.gemini_model = "test-model"
        with self.assertRaises(HTTPException) as context:
            review_document_item({"title": "문서"}, {"prompt": "기술 역량", "answer": ""}, None, {}, "overall")
        self.assertEqual(context.exception.status_code, 400)

    @patch("app.services.document_ai.httpx.post")
    @patch("app.services.document_ai.settings")
    def test_blank_answer_uses_career_data_for_draft(self, settings, post):
        settings.gemini_api_key = "test-key"; settings.gemini_model = "test-model"
        career = {"projects": [{"id": "project-1", "name": "JobFlow", "technologies": ["FastAPI"]}]}
        result = {"summary": "초안", "strengths": [], "improvements": [], "missing_information": ["성과 수치가 없습니다."], "revised_answer": "JobFlow를 개발했습니다.", "used_sources": [{"type": "project", "id": "project-1", "title": "임의 제목", "reason": "기술 경험 근거"}, {"type": "project", "id": "not-owned", "title": "없는 프로젝트", "reason": "잘못된 근거"}]}
        response = Mock(); response.json.return_value = {"steps": [{"type": "model_output", "content": [{"type": "text", "text": json.dumps(result)}]}]}; post.return_value = response

        review = review_document_item({"title": "문서"}, {"prompt": "기술 역량", "answer": ""}, None, career, "overall")

        self.assertEqual(review["used_sources"][0]["id"], "project-1")
        self.assertEqual(review["used_sources"][0]["title"], "JobFlow")
        self.assertEqual(len(review["used_sources"]), 1)
        self.assertIn("JobFlow", post.call_args.kwargs["json"]["input"])

    def test_selects_only_relevant_career_and_limits_each_section(self):
        career = {
            "projects": [{"id": str(index), "name": f"FastAPI 프로젝트 {index}", "technologies": ["FastAPI"]} for index in range(8)],
            "skills": [{"id": "skill-1", "name": "FastAPI"}, {"id": "skill-2", "name": "Photoshop"}],
        }
        selected = _select_relevant_career(career, {"title": "백엔드 지원서"}, {"prompt": "FastAPI 경험", "answer": ""}, {"required_skills": ["FastAPI"]})
        self.assertLessEqual(sum(len(entries) for entries in selected.values()), 10)
        self.assertEqual(len(selected["projects"]), 4)
        self.assertEqual([item["id"] for item in selected["skills"]], ["skill-1"])


if __name__ == "__main__": unittest.main()

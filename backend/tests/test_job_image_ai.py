"""이미지형 공고의 Gemini 구조화 분석 요청과 결과 정제를 검증합니다."""

import json
import unittest
from unittest.mock import Mock, patch

from app.services.job_image_ai import JobImageAiAnalyzer


class JobImageAiTests(unittest.TestCase):
    @patch("app.services.job_image_ai.JobImageOcrAnalyzer._get", return_value=b"image-bytes")
    @patch("app.services.job_image_ai.httpx.post")
    @patch("app.services.job_image_ai.settings")
    def test_sends_image_and_principles_to_gemini(self, settings, post, _get):
        settings.gemini_api_key = "test-key"
        settings.gemini_model = "test-model"
        result = {
            "company_name": "테스트사", "deadline": "2026-09-30", "common_requirements": None,
            "warnings": [], "positions": [{
                "position": "백엔드", "experience_level": "경력", "location": "서울",
                "employment_type": "정규직", "description": "API 개발", "required_skills": ["Python"],
                "preferred_skills": [], "confidence": 0.9, "evidence": "백엔드 경력",
            }],
        }
        response = Mock()
        response.json.return_value = {"steps": [{"type": "model_output", "content": [{"type": "text", "text": json.dumps(result)}]}]}
        post.return_value = response

        analyzed = JobImageAiAnalyzer().analyze(
            "https://file1.jobkorea.co.kr/posting.png", "OCR 본문", {"page_title": "통합 채용"}
        )

        request = post.call_args.kwargs["json"]
        self.assertEqual(request["input"][1]["type"], "image")
        self.assertEqual(request["input"][1]["mime_type"], "image/png")
        self.assertIn("없는 정보는 추측하지 말고", request["input"][0]["text"])
        self.assertIn("여러 직무·직군", request["input"][0]["text"])
        self.assertEqual(analyzed["positions"][0]["position"], "백엔드")

    @patch("app.services.job_image_ai.settings")
    def test_skips_ai_when_api_key_is_missing(self, settings):
        settings.gemini_api_key = ""
        self.assertIsNone(JobImageAiAnalyzer().analyze("https://file1.jobkorea.co.kr/a.png", "", {}))

    def test_drops_positions_without_evidence_and_invalid_values(self):
        result = JobImageAiAnalyzer._clean({
            "company_name": "회사", "deadline": "마감 미정", "common_requirements": None, "warnings": [],
            "positions": [
                {"position": "근거 없음", "evidence": "", "employment_type": "정규직", "confidence": 1},
                {"position": "개발", "evidence": "개발 직무", "employment_type": "아르바이트", "confidence": 2,
                 "required_skills": [], "preferred_skills": []},
            ],
        })
        self.assertEqual([item["position"] for item in result["positions"]], ["개발"])
        self.assertIsNone(result["positions"][0]["employment_type"])
        self.assertEqual(result["positions"][0]["confidence"], 1.0)
        self.assertIsNone(result["deadline"])


if __name__ == "__main__":
    unittest.main()

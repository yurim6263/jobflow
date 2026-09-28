"""AI 모의면접과 실제 답변 피드백의 구조화 요청·정제를 검증합니다."""

import json
import unittest
from unittest.mock import Mock, patch

from fastapi import HTTPException

from app.services.interview_ai import generate_interview_feedback, generate_mock_questions


def gemini_response(payload: dict) -> Mock:
    response = Mock()
    response.json.return_value = {
        "steps": [{"type": "model_output", "content": [{"type": "text", "text": json.dumps(payload, ensure_ascii=False)}]}]
    }
    return response


class InterviewAiTests(unittest.TestCase):
    @patch("app.services.interview_ai.httpx.post")
    @patch("app.services.interview_ai.settings")
    def test_generates_requested_mock_questions_from_job_and_document(self, settings, post):
        settings.gemini_api_key = "test-key"
        settings.gemini_model = "test-model"
        post.return_value = gemini_response({"questions": [
            {"question": f"질문 {index}", "intent": "검증 의도", "answer_guide": "근거와 행동을 설명"}
            for index in range(1, 8)
        ]})

        result = generate_mock_questions(
            {"stage": "practical", "format": "video"},
            {"company_name": "테스트사", "position": "백엔드", "required_skills": ["Python"]},
            {"title": "백엔드 자기소개서", "document_type": "cover_letter"},
            [{"prompt": "문제 해결 경험", "answer": "API 병목을 개선했습니다."}],
            7,
        )

        prompt = post.call_args.kwargs["json"]["input"]
        self.assertEqual(len(result), 7)
        self.assertIn("정확히 7개", prompt)
        self.assertIn("API 병목을 개선했습니다", prompt)

    @patch("app.services.interview_ai.settings")
    def test_requires_api_key(self, settings):
        settings.gemini_api_key = ""
        with self.assertRaises(HTTPException) as raised:
            generate_mock_questions({}, {}, {}, [], 7)
        self.assertEqual(raised.exception.status_code, 503)

    @patch("app.services.interview_ai.httpx.post")
    @patch("app.services.interview_ai.settings")
    def test_feedback_clamps_scores_and_drops_unknown_question_ids(self, settings, post):
        settings.gemini_api_key = "test-key"
        settings.gemini_model = "test-model"
        post.return_value = gemini_response({
            "summary": "구조는 좋지만 근거를 보강해야 합니다.",
            "scores": {"relevance": 110, "structure": 75, "specificity": -5, "job_fit": 80, "overall": 76},
            "strengths": ["결론이 명확함"],
            "improvements": ["성과 근거 보강"],
            "next_actions": ["답변 재작성"],
            "question_feedback": [
                {"question_id": "known", "score": 70, "feedback": "근거 보강", "improved_answer": "개선 답변"},
                {"question_id": "unknown", "score": 90, "feedback": "제외", "improved_answer": "제외"},
            ],
        })

        result = generate_interview_feedback(
            {"stage": "practical"}, None, None, [],
            [{"id": "known", "question": "어려웠던 점은?", "answer": "병목을 개선했습니다."}],
        )

        self.assertEqual(result["scores"]["relevance"], 100)
        self.assertEqual(result["scores"]["specificity"], 0)
        self.assertEqual(result["question_feedback"][0]["score"], 70)
        self.assertEqual([item["question_id"] for item in result["question_feedback"]], ["known"])


if __name__ == "__main__":
    unittest.main()

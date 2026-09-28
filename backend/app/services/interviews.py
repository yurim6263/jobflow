"""면접 복기와 실제 질문을 Supabase에 저장하고 지원 기록 정보를 함께 제공합니다."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any
from uuid import UUID

from fastapi import HTTPException

from app.core.supabase import get_user_supabase_client
from app.models.interview import InterviewCreate, InterviewQuestionCreate, InterviewQuestionUpdate, InterviewUpdate
from app.services.interview_ai import generate_interview_feedback, generate_mock_questions


class InterviewsService:
    def __init__(self, access_token: str, user_id: UUID | str) -> None:
        self.client = get_user_supabase_client(access_token)
        self.user_id = str(user_id)

    @staticmethod
    def _data(response) -> dict[str, Any] | None:
        return response.data if response is not None else None

    def _application(self, application_id: UUID | str) -> dict[str, Any] | None:
        response = self.client.table("applications").select("id,job_id,company_name,position,current_stage,result").eq(
            "id", str(application_id)
        ).maybe_single().execute()
        return self._data(response)

    def _attach_applications(self, items: list[dict[str, Any]]) -> list[dict[str, Any]]:
        ids = list({item["application_id"] for item in items})
        if not ids:
            return items
        applications = self.client.table("applications").select(
            "id,job_id,company_name,position,current_stage,result"
        ).in_("id", ids).execute().data
        by_id = {item["id"]: item for item in applications}
        for item in items:
            item["application"] = by_id.get(item["application_id"])
        return items

    def list(self, *, search: str | None, stage: str | None, status: str | None,
             result: str | None, application_id: UUID | None = None,
             limit: int, offset: int) -> tuple[list[dict[str, Any]], int]:
        query = self.client.table("interviews").select("*", count="exact")
        if application_id:
            query = query.eq("application_id", str(application_id))
        if search:
            safe = search.replace("%", "\\%").replace("_", "\\_")
            apps = self.client.table("applications").select("id").or_(
                f"company_name.ilike.%{safe}%,position.ilike.%{safe}%"
            ).execute().data
            app_ids = [item["id"] for item in apps]
            if not app_ids:
                return [], 0
            query = query.in_("application_id", app_ids)
        if stage:
            query = query.eq("stage", stage)
        if status:
            query = query.eq("status", status)
        if result:
            query = query.eq("result", result)
        response = query.order("interview_at", desc=True).range(offset, offset + limit - 1).execute()
        return self._attach_applications(response.data), response.count or 0

    def get(self, interview_id: UUID | str) -> dict[str, Any] | None:
        response = self.client.table("interviews").select("*").eq("id", str(interview_id)).maybe_single().execute()
        item = self._data(response)
        if item is None:
            return None
        item["application"] = self._application(item["application_id"])
        item["questions"] = self.client.table("interview_questions").select("*").eq(
            "interview_id", str(interview_id)
        ).order("sort_order").order("created_at").execute().data
        return item

    def create(self, payload: InterviewCreate) -> dict[str, Any]:
        if self._application(payload.application_id) is None:
            raise HTTPException(status_code=404, detail="연결할 지원 기록을 찾을 수 없습니다.")
        values = payload.model_dump(mode="json")
        values["user_id"] = self.user_id
        created = self.client.table("interviews").insert(values).execute().data[0]
        return self.get(created["id"])

    def update(self, interview_id: UUID, payload: InterviewUpdate) -> dict[str, Any] | None:
        if self.get(interview_id) is None:
            return None
        values = payload.model_dump(mode="json", exclude_unset=True)
        if values.get("application_id") and self._application(values["application_id"]) is None:
            raise HTTPException(status_code=404, detail="연결할 지원 기록을 찾을 수 없습니다.")
        if values:
            response = self.client.table("interviews").update(values).eq("id", str(interview_id)).select("id").execute()
            if not response.data:
                return None
        return self.get(interview_id)

    def delete(self, interview_id: UUID) -> bool:
        return bool(self.client.table("interviews").delete().eq("id", str(interview_id)).select("id").execute().data)

    def add_question(self, interview_id: UUID, payload: InterviewQuestionCreate) -> dict[str, Any] | None:
        if self.get(interview_id) is None:
            return None
        values = payload.model_dump(mode="json")
        values.update({"interview_id": str(interview_id), "user_id": self.user_id})
        return self.client.table("interview_questions").insert(values).execute().data[0]

    def update_question(self, interview_id: UUID, question_id: UUID, payload: InterviewQuestionUpdate) -> dict[str, Any] | None:
        values = payload.model_dump(mode="json", exclude_unset=True)
        query = self.client.table("interview_questions").update(values).eq("id", str(question_id)).eq(
            "interview_id", str(interview_id)
        ).select("*").execute()
        return query.data[0] if query.data else None

    def delete_question(self, interview_id: UUID, question_id: UUID) -> bool:
        response = self.client.table("interview_questions").delete().eq("id", str(question_id)).eq(
            "interview_id", str(interview_id)
        ).select("id").execute()
        return bool(response.data)

    def reorder_questions(self, interview_id: UUID, question_ids: list[UUID]) -> bool:
        detail = self.get(interview_id)
        if detail is None:
            return False
        existing = {item["id"] for item in detail["questions"]}
        if existing != {str(item_id) for item_id in question_ids}:
            raise HTTPException(status_code=400, detail="질문 목록이 일치하지 않습니다.")
        for order, question_id in enumerate(question_ids):
            self.client.table("interview_questions").update({"sort_order": order}).eq(
                "id", str(question_id)
            ).eq("interview_id", str(interview_id)).execute()
        return True

    def _ai_context(self, interview_id: UUID | str, document_id: UUID | str | None = None):
        interview = self.get(interview_id)
        if interview is None:
            return None
        application = interview.get("application") or {}
        job = None
        if application.get("job_id"):
            job = self.client.table("jobs").select(
                "id,company_name,position,description,required_skills,preferred_skills"
            ).eq("id", application["job_id"]).maybe_single().execute().data
        selected_document_id = document_id or interview.get("ai_document_id")
        document = None
        document_items = []
        if selected_document_id:
            document = self.client.table("documents").select(
                "id,title,document_type,job_id,application_id,status"
            ).eq("id", str(selected_document_id)).maybe_single().execute().data
            if document is None:
                raise HTTPException(status_code=404, detail="선택한 지원 문서를 찾을 수 없습니다.")
            document_items = self.client.table("document_items").select(
                "id,prompt,answer,sort_order"
            ).eq("document_id", str(selected_document_id)).order("sort_order").execute().data
        return interview, job, document, document_items

    def generate_mock(self, interview_id: UUID, document_id: UUID, question_count: int) -> dict[str, Any] | None:
        context = self._ai_context(interview_id, document_id)
        if context is None:
            return None
        interview, job, document, document_items = context
        if job is None:
            raise HTTPException(status_code=400, detail="AI 모의면접을 생성하려면 지원 기록에 채용공고를 연결해주세요.")
        if document is None or not any((item.get("answer") or "").strip() for item in document_items):
            raise HTTPException(status_code=400, detail="내용이 작성된 이력서 또는 자기소개서를 선택해주세요.")
        questions = generate_mock_questions(interview, job, document, document_items, question_count)
        self.client.table("interview_questions").delete().eq("interview_id", str(interview_id)).eq("source", "ai_mock").execute()
        rows = [{
            "interview_id": str(interview_id), "user_id": self.user_id,
            "question": item["question"], "answer": None, "notes": None, "sort_order": index,
            "source": "ai_mock", "ai_intent": item["intent"], "ai_answer_guide": item["answer_guide"],
        } for index, item in enumerate(questions)]
        self.client.table("interview_questions").insert(rows).execute()
        self.client.table("interviews").update({"ai_document_id": str(document_id)}).eq("id", str(interview_id)).execute()
        return self.get(interview_id)

    def generate_feedback(self, interview_id: UUID, document_id: UUID | None = None) -> dict[str, Any] | None:
        context = self._ai_context(interview_id, document_id)
        if context is None:
            return None
        interview, job, document, document_items = context
        actual_questions = [item for item in interview["questions"] if item.get("source", "actual") == "actual"]
        has_answer = any((item.get("answer") or "").strip() for item in actual_questions)
        has_reflection = any((interview.get(key) or "").strip() for key in ("interviewer_notes", "atmosphere", "strengths", "weaknesses", "improvements", "overall_notes"))
        if not has_answer and not has_reflection:
            raise HTTPException(status_code=400, detail="실제 면접 질문·답변 또는 면접 복기 내용을 먼저 기록해주세요.")
        feedback = generate_interview_feedback(interview, job, document, document_items, actual_questions)
        values = {"ai_feedback": feedback, "ai_feedback_generated_at": datetime.now(timezone.utc).isoformat()}
        if document_id:
            values["ai_document_id"] = str(document_id)
        self.client.table("interviews").update(values).eq("id", str(interview_id)).execute()
        return self.get(interview_id)

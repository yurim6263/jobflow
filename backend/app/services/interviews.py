"""면접 복기와 실제 질문을 Supabase에 저장하고 지원 기록 정보를 함께 제공합니다."""

from __future__ import annotations

from typing import Any
from uuid import UUID

from fastapi import HTTPException

from app.core.supabase import get_user_supabase_client
from app.models.interview import InterviewCreate, InterviewQuestionCreate, InterviewQuestionUpdate, InterviewUpdate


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
             result: str | None, limit: int, offset: int) -> tuple[list[dict[str, Any]], int]:
        query = self.client.table("interviews").select("*", count="exact")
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

"""지원 기록의 DB 처리와 Jobs 상태 연동 로직을 담당합니다."""

from typing import Any, Literal
from uuid import UUID

from fastapi import HTTPException

from app.core.supabase import get_user_supabase_client
from app.models.application import ApplicationCreate, ApplicationUpdate

SortField = Literal["created_at", "updated_at", "started_at", "applied_at", "company_name"]
SortOrder = Literal["asc", "desc"]


class ApplicationsService:
    def __init__(self, access_token: str, user_id: UUID | str) -> None:
        self.client = get_user_supabase_client(access_token)
        self.user_id = str(user_id)

    def create(self, payload: ApplicationCreate) -> dict[str, Any]:
        values = payload.model_dump(mode="json", exclude_none=True)
        values["user_id"] = self.user_id
        if payload.job_id:
            job = (
                self.client.table("jobs").select("id, company_name, position")
                .eq("id", str(payload.job_id)).maybe_single().execute().data
            )
            if job is None:
                raise HTTPException(status_code=404, detail="연결할 채용공고를 찾을 수 없습니다.")
            values["company_name"] = job["company_name"]
            values["position"] = job["position"]
        response = self.client.table("applications").insert(values).execute()
        return response.data[0]

    def list(self, *, search: str | None, current_stage: str | None, result: str | None,
             sort: SortField, order: SortOrder, limit: int, offset: int) -> tuple[list[dict[str, Any]], int]:
        query = self.client.table("applications").select("*", count="exact")
        if search:
            safe_search = search.replace("%", "\\%").replace("_", "\\_")
            query = query.or_(f"company_name.ilike.%{safe_search}%,position.ilike.%{safe_search}%")
        if current_stage:
            query = query.eq("current_stage", current_stage)
        if result:
            query = query.eq("result", result)
        query = query.order(sort, desc=order == "desc", nullsfirst=False)
        response = query.range(offset, offset + limit - 1).execute()
        return response.data, response.count or 0

    def get(self, application_id: UUID) -> dict[str, Any] | None:
        return (
            self.client.table("applications").select("*")
            .eq("id", str(application_id)).maybe_single().execute().data
        )

    def update(self, application_id: UUID, payload: ApplicationUpdate) -> dict[str, Any] | None:
        current = self.get(application_id)
        if current is None:
            return None
        values = payload.model_dump(mode="json", exclude_unset=True)
        next_stage = values.get("current_stage", current["current_stage"])
        next_result = values.get("result", current["result"])
        if next_stage == "completed" and next_result == "pending":
            raise HTTPException(status_code=400, detail="최종 결과를 선택해주세요.")
        if next_stage != "completed" and next_result != "pending":
            values["result"] = "pending"
        if not values:
            return current
        response = (
            self.client.table("applications").update(values)
            .eq("id", str(application_id)).select("*").execute()
        )
        return response.data[0] if response.data else None

    def delete(self, application_id: UUID) -> bool:
        current = self.get(application_id)
        if current is None:
            return False
        response = (
            self.client.table("applications").delete()
            .eq("id", str(application_id)).select("id").execute()
        )
        if response.data and current.get("job_id"):
            self.client.table("jobs").update({"application_status": "interested"}).eq(
                "id", current["job_id"]
            ).execute()
        return bool(response.data)

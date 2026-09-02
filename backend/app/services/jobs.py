"""채용공고 검색, 필터, 정렬과 CRUD의 DB 처리를 담당합니다."""

from typing import Any, Literal
from uuid import UUID

from app.core.supabase import get_user_supabase_client
from app.models.job import JobCreate, JobUpdate

SortField = Literal["created_at", "updated_at", "deadline", "company_name", "position"]
SortOrder = Literal["asc", "desc"]


class JobsService:
    def __init__(self, access_token: str, user_id: UUID | str) -> None:
        self.client = get_user_supabase_client(access_token)
        self.user_id = str(user_id)

    def create(self, payload: JobCreate) -> dict[str, Any]:
        values = payload.model_dump(mode="json")
        values["user_id"] = self.user_id
        response = self.client.table("jobs").insert(values).execute()
        return response.data[0]

    def list(
        self,
        *,
        search: str | None,
        application_status: str | None,
        is_favorite: bool | None,
        sort: SortField,
        order: SortOrder,
        limit: int,
        offset: int,
    ) -> tuple[list[dict[str, Any]], int]:
        query = self.client.table("jobs").select("*", count="exact")

        if search:
            safe_search = search.replace("%", "\\%").replace("_", "\\_")
            query = query.or_(
                f"company_name.ilike.%{safe_search}%,position.ilike.%{safe_search}%"
            )
        if application_status:
            query = query.eq("application_status", application_status)
        if is_favorite is not None:
            query = query.eq("is_favorite", is_favorite)

        query = query.order(sort, desc=order == "desc", nullsfirst=False)
        response = query.range(offset, offset + limit - 1).execute()
        return response.data, response.count or 0

    def get(self, job_id: UUID) -> dict[str, Any] | None:
        response = (
            self.client.table("jobs")
            .select("*")
            .eq("id", str(job_id))
            .maybe_single()
            .execute()
        )
        return response.data

    def update(self, job_id: UUID, payload: JobUpdate) -> dict[str, Any] | None:
        values = payload.model_dump(mode="json", exclude_unset=True)
        if not values:
            return self.get(job_id)
        response = (
            self.client.table("jobs")
            .update(values)
            .eq("id", str(job_id))
            .select("*")
            .execute()
        )
        return response.data[0] if response.data else None

    def delete(self, job_id: UUID) -> bool:
        response = (
            self.client.table("jobs")
            .delete()
            .eq("id", str(job_id))
            .select("id")
            .execute()
        )
        return bool(response.data)

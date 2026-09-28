"""채용공고 검색, 필터, 정렬과 CRUD의 DB 처리를 담당합니다."""

from __future__ import annotations

from datetime import date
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
        if sort == "deadline" and order == "asc":
            return self._list_by_relevant_deadline(
                search=search,
                application_status=application_status,
                is_favorite=is_favorite,
                limit=limit,
                offset=offset,
            )

        query = self._build_list_query(search, application_status, is_favorite)
        query = query.order(sort, desc=order == "desc", nullsfirst=False)
        response = query.range(offset, offset + limit - 1).execute()
        return response.data, response.count or 0

    def _build_list_query(
        self,
        search: str | None,
        application_status: str | None,
        is_favorite: bool | None,
    ):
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
        return query

    def _list_by_relevant_deadline(
        self,
        *,
        search: str | None,
        application_status: str | None,
        is_favorite: bool | None,
        limit: int,
        offset: int,
    ) -> tuple[list[dict[str, Any]], int]:
        today = date.today().isoformat()
        groups = (
            ("upcoming", "deadline", False),
            ("undated", "created_at", True),
            ("expired", "deadline", True),
        )
        items: list[dict[str, Any]] = []
        total = 0
        remaining_offset = offset

        for group, order_field, descending in groups:
            query = self._build_list_query(search, application_status, is_favorite)
            if group == "upcoming":
                query = query.gte("deadline", today)
            elif group == "undated":
                query = query.is_("deadline", "null")
            else:
                query = query.lt("deadline", today)

            query = query.order(order_field, desc=descending, nullsfirst=False)
            needed = limit - len(items)
            range_start = remaining_offset if needed else 0
            range_end = range_start + max(needed, 1) - 1
            response = query.range(range_start, range_end).execute()
            group_total = response.count or 0
            total += group_total

            if remaining_offset >= group_total:
                remaining_offset -= group_total
            elif needed:
                items.extend(response.data[:needed])
                remaining_offset = 0

        return items, total

    def get(self, job_id: UUID) -> dict[str, Any] | None:
        response = (
            self.client.table("jobs")
            .select("*")
            .eq("id", str(job_id))
            .maybe_single()
            .execute()
        )
        job = response.data
        if not job:
            return None
        position_response = (
            self.client.table("job_import_positions")
            .select("job_import_id")
            .eq("job_id", str(job_id))
            .limit(1)
            .maybe_single()
            .execute()
        )
        position = position_response.data if position_response is not None else None
        if position:
            import_response = (
                self.client.table("job_imports")
                .select("raw_data")
                .eq("id", position["job_import_id"])
                .maybe_single()
                .execute()
            )
            import_item = import_response.data if import_response is not None else None
            image_urls = (import_item or {}).get("raw_data", {}).get("image_urls", [])
            job["source_image_url"] = image_urls[0] if image_urls else None
        return job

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

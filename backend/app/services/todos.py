"""Todo 필터, 정렬, 완료 처리와 DB 접근 로직을 담당합니다."""

from datetime import datetime, timedelta, timezone
from typing import Any, Literal
from uuid import UUID

from app.core.supabase import get_user_supabase_client
from app.models.todo import TodoCreate, TodoUpdate

SortField = Literal["created_at", "updated_at", "due_at", "priority", "title"]
SortOrder = Literal["asc", "desc"]


class TodosService:
    def __init__(self, access_token: str, user_id: UUID | str) -> None:
        self.client = get_user_supabase_client(access_token)
        self.user_id = str(user_id)

    def create(self, payload: TodoCreate) -> dict[str, Any]:
        values = payload.model_dump(mode="json")
        values["user_id"] = self.user_id
        return self.client.table("todos").insert(values).execute().data[0]

    def list(self, *, search: str | None, completed: bool | None, priority: str | None,
             period: str | None, job_id: UUID | None, application_id: UUID | None,
             sort: SortField, order: SortOrder, limit: int, offset: int) -> tuple[list[dict[str, Any]], int]:
        query = self.client.table("todos").select("*", count="exact")
        if search:
            query = query.ilike("title", f"%{search.replace('%', '')}%")
        if completed is not None:
            query = query.eq("is_completed", completed)
        if priority:
            query = query.eq("priority", priority)
        if job_id:
            query = query.eq("job_id", str(job_id))
        if application_id:
            query = query.eq("application_id", str(application_id))

        # Korea Standard Time is UTC+9 and does not observe daylight saving time.
        now = datetime.now(timezone(timedelta(hours=9)))
        today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
        tomorrow_start = today_start + timedelta(days=1)
        if period == "today":
            query = query.gte("due_at", today_start.isoformat()).lt("due_at", tomorrow_start.isoformat())
        elif period == "upcoming":
            query = query.gte("due_at", tomorrow_start.isoformat())
        elif period == "overdue":
            query = query.lt("due_at", now.isoformat()).eq("is_completed", False)

        # Keep unfinished work above completed work, then apply the selected
        # ordering inside each group (the UI currently uses the due date).
        query = query.order("is_completed", desc=False)
        query = query.order(sort, desc=order == "desc", nullsfirst=False)
        response = query.range(offset, offset + limit - 1).execute()
        return response.data, response.count or 0

    def get(self, todo_id: UUID) -> dict[str, Any] | None:
        return self.client.table("todos").select("*").eq("id", str(todo_id)).maybe_single().execute().data

    def update(self, todo_id: UUID, payload: TodoUpdate) -> dict[str, Any] | None:
        values = payload.model_dump(mode="json", exclude_unset=True)
        if not values:
            return self.get(todo_id)
        response = self.client.table("todos").update(values).eq("id", str(todo_id)).select("*").execute()
        return response.data[0] if response.data else None

    def delete(self, todo_id: UUID) -> bool:
        response = self.client.table("todos").delete().eq("id", str(todo_id)).select("id").execute()
        return bool(response.data)

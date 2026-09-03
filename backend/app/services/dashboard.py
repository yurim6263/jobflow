"""Home Dashboard에 필요한 공고·지원·Todo·일정·문서·면접 데이터를 집계합니다."""

from datetime import datetime, timedelta, timezone
from typing import Any
from uuid import UUID

from app.core.supabase import get_user_supabase_client
from app.services.calendar import CalendarService

KST = timezone(timedelta(hours=9))


class DashboardService:
    def __init__(self, access_token: str, user_id: UUID | str) -> None:
        self.client = get_user_supabase_client(access_token)
        self.access_token = access_token
        self.user_id = str(user_id)

    def summary(self) -> dict[str, Any]:
        now = datetime.now(KST)
        today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
        tomorrow = today_start + timedelta(days=1)
        week_end = now + timedelta(days=7)

        jobs = self.client.table("jobs").select(
            "id,company_name,position,deadline,is_favorite,application_status,updated_at"
        ).execute().data
        applications = self.client.table("applications").select(
            "id,job_id,company_name,position,current_stage,result,updated_at"
        ).execute().data
        todos = self.client.table("todos").select(
            "id,title,priority,due_at,is_completed,job_id,application_id"
        ).eq("is_completed", False).order("due_at", nullsfirst=False).execute().data
        documents = self.client.table("documents").select(
            "id,title,document_type,status,updated_at"
        ).order("updated_at", desc=True).execute().data
        interviews = self.client.table("interviews").select(
            "id,application_id,interview_at,stage,status,result,updated_at"
        ).order("interview_at", desc=True).execute().data

        application_map = {item["id"]: item for item in applications}
        for interview in interviews:
            interview["application"] = application_map.get(interview["application_id"])

        today_todos = [item for item in todos if item.get("due_at") and today_start <= self._date(item["due_at"]) < tomorrow]
        upcoming_interviews = [item for item in interviews if item["status"] == "scheduled" and self._date(item["interview_at"]) >= now]
        favorite_jobs = sorted(
            (item for item in jobs if item["is_favorite"]),
            key=lambda item: (item.get("deadline") is None, item.get("deadline") or "9999-12-31"),
        )[:5]
        stage_counts = {stage: 0 for stage in ("preparing", "applied", "screening", "interview", "completed")}
        for item in applications:
            stage_counts[item["current_stage"]] = stage_counts.get(item["current_stage"], 0) + 1

        # Home의 예정 일정에는 오늘의 종일 일정도 포함합니다. 공고 마감처럼
        # 날짜만 있는 일정은 자정으로 저장되므로 현재 시각과 비교하면 누락됩니다.
        calendar_items = CalendarService(self.access_token, self.user_id).list_events(today_start, week_end)
        upcoming_events = [item for item in calendar_items if self._date(item["start_at"]) >= today_start]
        recent_applications = sorted(applications, key=lambda item: item["updated_at"], reverse=True)[:5]
        recent_interviews = sorted(interviews, key=lambda item: item["updated_at"], reverse=True)[:4]

        return {
            "counts": {
                "jobs": len(jobs), "favorites": sum(item["is_favorite"] for item in jobs),
                "active_applications": sum(item["current_stage"] != "completed" for item in applications),
                "incomplete_todos": len(todos), "upcoming_interviews": len(upcoming_interviews),
                "writing_documents": sum(item["status"] in ("draft", "writing") for item in documents),
            },
            "application_stage_counts": stage_counts,
            "list_counts": {
                "today_todos": len(today_todos), "upcoming_events": len(upcoming_events),
                "favorite_jobs": sum(item["is_favorite"] for item in jobs),
                "applications": len(applications), "interviews": len(interviews),
                "documents": len(documents),
            },
            "today_todos": today_todos[:5], "upcoming_events": upcoming_events[:8],
            "favorite_jobs": favorite_jobs, "recent_applications": recent_applications,
            "recent_interviews": recent_interviews, "recent_documents": documents[:5],
        }

    @staticmethod
    def _date(value: str | datetime) -> datetime:
        if isinstance(value, datetime):
            result = value
        else:
            result = datetime.fromisoformat(value.replace("Z", "+00:00"))
        return result.astimezone(KST)

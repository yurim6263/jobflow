"""Home Dashboard에 필요한 공고·지원·Todo·일정·문서·면접 데이터를 집계합니다."""

from datetime import datetime, time, timedelta, timezone
from typing import Any
from uuid import UUID

from app.core.supabase import get_user_supabase_client

KST = timezone(timedelta(hours=9))


class DashboardService:
    def __init__(self, access_token: str, user_id: UUID | str) -> None:
        self.client = get_user_supabase_client(access_token)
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
            "id,job_id,company_name,position,current_stage,result,started_at,applied_at,completed_at,updated_at"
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
        personal_events = (
            self.client.table("calendar_events")
            .select("id,title,description,start_at,end_at,is_all_day,job_id,application_id")
            .lt("start_at", week_end.isoformat())
            .or_(f"end_at.is.null,end_at.gte.{today_start.isoformat()}")
            .order("start_at")
            .execute()
            .data
        )

        application_map = {item["id"]: item for item in applications}
        application_by_job = {item["job_id"]: item for item in applications if item.get("job_id")}
        for interview in interviews:
            interview["application"] = application_map.get(interview["application_id"])
        for todo in todos:
            todo["application"] = application_map.get(todo.get("application_id")) or application_by_job.get(todo.get("job_id"))
        for job in jobs:
            linked_application = application_by_job.get(job["id"])
            job["application_id"] = linked_application["id"] if linked_application else None

        action_todos = [item for item in todos if item.get("due_at") and self._date(item["due_at"]) < tomorrow]
        action_todos.sort(key=lambda item: self._date(item["due_at"]))
        upcoming_interviews = [item for item in interviews if item["status"] == "scheduled" and self._date(item["interview_at"]) >= now]
        upcoming_interviews.sort(key=lambda item: self._date(item["interview_at"]))
        upcoming_deadline_jobs = sorted(
            (
                item for item in jobs
                if item.get("deadline")
                and item.get("application_status") != "applied"
                and datetime.fromisoformat(item["deadline"]).date() >= now.date()
            ),
            key=lambda item: item["deadline"],
        )
        favorite_jobs = sorted(
            (item for item in jobs if item["is_favorite"]),
            key=lambda item: (item.get("deadline") is None, item.get("deadline") or "9999-12-31"),
        )[:5]
        stage_counts = {stage: 0 for stage in ("preparing", "applied", "screening", "interview", "completed")}
        for item in applications:
            stage_counts[item["current_stage"]] = stage_counts.get(item["current_stage"], 0) + 1

        # 이미 조회한 데이터를 재사용해 홈 일정 목록을 구성합니다. 이전에는 CalendarService가
        # 공고·지원·Todo·면접을 다시 조회해 홈 한 번에 같은 테이블을 두 차례 읽었습니다.
        calendar_items: list[dict[str, Any]] = []
        for item in personal_events:
            if self._date(item["start_at"]) < today_start:
                continue
            route = None
            if item.get("application_id"):
                route = f"/applications/{item['application_id']}"
            elif item.get("job_id"):
                route = f"/jobs/{item['job_id']}"
            calendar_items.append({
                "id": f"personal:{item['id']}", "source_type": "personal", "source_id": item["id"],
                "title": item["title"], "description": item.get("description"),
                "start_at": item["start_at"], "end_at": item.get("end_at"),
                "is_all_day": item["is_all_day"], "route": route,
            })

        for item in jobs:
            if not item.get("deadline"):
                continue
            deadline_at = datetime.combine(datetime.fromisoformat(item["deadline"]).date(), time.min, timezone.utc)
            if today_start <= self._date(deadline_at) < week_end:
                route = f"/applications/{item['application_id']}" if item.get("application_id") else f"/jobs/{item['id']}"
                calendar_items.append({
                    "id": f"job:{item['id']}", "source_type": "job", "source_id": item["id"],
                    "title": f"{item['company_name']} · {item['position']} 마감",
                    "start_at": deadline_at.isoformat(), "is_all_day": True,
                    "route": route,
                })

        for item in todos:
            if item.get("due_at") and today_start <= self._date(item["due_at"]) < week_end:
                linked_application = item.get("application")
                route = f"/applications/{linked_application['id']}" if linked_application else (
                    f"/jobs/{item['job_id']}" if item.get("job_id") else "/todos"
                )
                calendar_items.append({
                    "id": f"todo:{item['id']}", "source_type": "todo", "source_id": item["id"],
                    "title": item["title"], "start_at": item["due_at"], "is_all_day": False,
                    "route": route,
                })

        application_dates = (("started_at", "준비 시작"), ("applied_at", "지원 완료"), ("completed_at", "최종 결과"))
        for item in applications:
            for field, label in application_dates:
                value = item.get(field)
                if value and today_start <= self._date(value) < week_end:
                    calendar_items.append({
                        "id": f"application:{item['id']}:{field}", "source_type": "application",
                        "source_id": item["id"], "title": f"{item['company_name']} · {label}",
                        "start_at": value, "is_all_day": False,
                        "route": f"/applications/{item['id']}",
                    })

        interview_stage_labels = {
            "practical": "실무 면접", "culture": "인성 면접", "executive": "임원 면접",
            "final": "최종 면접", "other": "기타 면접",
        }
        for item in interviews:
            if today_start <= self._date(item["interview_at"]) < week_end:
                application = application_map.get(item["application_id"], {})
                calendar_items.append({
                    "id": f"interview:{item['id']}", "source_type": "interview", "source_id": item["id"],
                    "title": f"{application.get('company_name', '회사 정보 없음')} · {interview_stage_labels.get(item['stage'], '면접')}",
                    "start_at": item["interview_at"], "is_all_day": False,
                    "route": f"/applications/{item['application_id']}",
                })

        upcoming_events = sorted(calendar_items, key=lambda item: self._date(item["start_at"]))
        recent_applications = sorted(applications, key=lambda item: item["updated_at"], reverse=True)[:5]
        recent_interviews = sorted(interviews, key=lambda item: item["updated_at"], reverse=True)[:4]
        writing_documents = [item for item in documents if item["status"] in ("draft", "writing")][:5]

        return {
            "counts": {
                "jobs": len(jobs), "favorites": sum(item["is_favorite"] for item in jobs),
                "active_applications": sum(item["current_stage"] != "completed" for item in applications),
                "incomplete_todos": len(todos), "upcoming_interviews": len(upcoming_interviews),
                "writing_documents": sum(item["status"] in ("draft", "writing") for item in documents),
            },
            "application_stage_counts": stage_counts,
            "list_counts": {
                "today_todos": len(action_todos), "upcoming_events": len(upcoming_events),
                "urgent_jobs": len(upcoming_deadline_jobs),
                "favorite_jobs": sum(item["is_favorite"] for item in jobs),
                "applications": len(applications), "interviews": len(interviews),
                "documents": len(documents),
            },
            "today_todos": action_todos[:5], "upcoming_events": upcoming_events[:8],
            "urgent_jobs": upcoming_deadline_jobs[:3],
            "next_interview": upcoming_interviews[0] if upcoming_interviews else None,
            "next_interviews": upcoming_interviews[:2],
            "favorite_jobs": favorite_jobs, "recent_applications": recent_applications,
            "recent_interviews": recent_interviews, "recent_documents": documents[:5],
            "writing_documents": writing_documents,
        }

    @staticmethod
    def _date(value: str | datetime) -> datetime:
        if isinstance(value, datetime):
            result = value
        else:
            result = datetime.fromisoformat(value.replace("Z", "+00:00"))
        return result.astimezone(KST)

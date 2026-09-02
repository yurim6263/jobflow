"""공고, 지원, Todo, 개인 일정을 캘린더 데이터로 통합합니다."""

from datetime import datetime, time, timedelta, timezone
from typing import Any
from uuid import UUID

from fastapi import HTTPException

from app.core.supabase import get_user_supabase_client
from app.models.calendar import PersonalEventCreate, PersonalEventUpdate


class CalendarService:
    def __init__(self, access_token: str, user_id: UUID | str) -> None:
        self.client = get_user_supabase_client(access_token)
        self.user_id = str(user_id)

    def list_events(self, start: datetime, end: datetime) -> list[dict[str, Any]]:
        events: list[dict[str, Any]] = []
        start_iso, end_iso = start.isoformat(), end.isoformat()

        personal = (
            self.client.table("calendar_events").select("*")
            .lt("start_at", end_iso).or_(f"end_at.is.null,end_at.gte.{start_iso}")
            .order("start_at").execute().data
        )
        for item in personal:
            route = None
            if item.get("application_id"):
                route = f"/applications/{item['application_id']}"
            elif item.get("job_id"):
                route = f"/jobs/{item['job_id']}"
            events.append({
                "id": f"personal:{item['id']}", "source_type": "personal", "source_id": item["id"],
                "job_id": item.get("job_id"), "application_id": item.get("application_id"),
                "title": item["title"], "description": item.get("description"),
                "start_at": item["start_at"], "end_at": item.get("end_at"),
                "is_all_day": item["is_all_day"], "route": route,
            })

        jobs = (
            self.client.table("jobs").select("id,company_name,position,deadline")
            .not_.is_("deadline", "null").gte("deadline", start.date().isoformat())
            .lt("deadline", end.date().isoformat()).execute().data
        )
        for item in jobs:
            events.append({
                "id": f"job:{item['id']}", "source_type": "job", "source_id": item["id"],
                "title": f"{item['company_name']} · {item['position']} 마감",
                "start_at": datetime.combine(datetime.fromisoformat(item["deadline"]).date(), time.min, timezone.utc),
                "is_all_day": True, "route": f"/jobs/{item['id']}",
            })

        todos = (
            self.client.table("todos").select("id,title,description,due_at,is_completed")
            .not_.is_("due_at", "null").gte("due_at", start_iso).lt("due_at", end_iso)
            .order("due_at").execute().data
        )
        for item in todos:
            events.append({
                "id": f"todo:{item['id']}", "source_type": "todo", "source_id": item["id"],
                "title": item["title"], "description": item.get("description"),
                "start_at": item["due_at"], "is_all_day": False, "route": "/todos",
            })

        applications = self.client.table("applications").select(
            "id,job_id,company_name,position,started_at,applied_at,completed_at"
        ).execute().data
        application_dates = (
            ("started_at", "준비 시작"), ("applied_at", "지원 완료"), ("completed_at", "최종 결과")
        )
        for item in applications:
            for field, label in application_dates:
                value = item.get(field)
                if value and start <= datetime.fromisoformat(value.replace("Z", "+00:00")) < end:
                    events.append({
                        "id": f"application:{item['id']}:{field}", "source_type": "application",
                        "source_id": item["id"], "title": f"{item['company_name']} · {label}",
                        "start_at": value, "is_all_day": False,
                        "route": f"/applications/{item['id']}",
                    })

        application_map = {item["id"]: item for item in applications}
        interviews = (
            self.client.table("interviews")
            .select("id,application_id,interview_at,duration_minutes,stage,status,result")
            .gte("interview_at", start_iso).lt("interview_at", end_iso)
            .order("interview_at").execute().data
        )
        stage_labels = {
            "practical": "실무 면접", "culture": "인성 면접", "executive": "임원 면접",
            "final": "최종 면접", "other": "기타 면접",
        }
        status_labels = {"scheduled": "진행 예정", "completed": "진행 완료", "cancelled": "진행 취소"}
        result_labels = {"pending": "결과 대기", "passed": "합격", "failed": "불합격", "on_hold": "보류"}
        for item in interviews:
            application = application_map.get(item["application_id"], {})
            stage_label = stage_labels.get(item["stage"], "면접")
            start_at = datetime.fromisoformat(item["interview_at"].replace("Z", "+00:00"))
            duration = item.get("duration_minutes")
            events.append({
                "id": f"interview:{item['id']}", "source_type": "interview", "source_id": item["id"],
                "application_id": item["application_id"], "job_id": application.get("job_id"),
                "title": f"{application.get('company_name', '회사 정보 없음')} · {stage_label}",
                "description": " · ".join(filter(None, [application.get("position"), status_labels.get(item["status"]), result_labels.get(item["result"])])),
                "start_at": item["interview_at"],
                "end_at": (start_at + timedelta(minutes=duration)).isoformat() if duration else None,
                "is_all_day": False, "route": f"/interview/{item['id']}",
                "interview_stage": item["stage"], "interview_status": item["status"],
                "interview_result": item["result"],
            })

        return sorted(events, key=lambda item: str(item["start_at"]))

    def create_personal(self, payload: PersonalEventCreate) -> dict[str, Any]:
        values = payload.model_dump(mode="json")
        values["user_id"] = self.user_id
        self._validate_links(values.get("job_id"), values.get("application_id"))
        return self.client.table("calendar_events").insert(values).execute().data[0]

    def get_personal(self, event_id: UUID) -> dict[str, Any] | None:
        return self.client.table("calendar_events").select("*").eq(
            "id", str(event_id)
        ).maybe_single().execute().data

    def update_personal(self, event_id: UUID, payload: PersonalEventUpdate) -> dict[str, Any] | None:
        current = self.get_personal(event_id)
        if current is None:
            return None
        values = payload.model_dump(mode="json", exclude_unset=True)
        self._validate_links(values.get("job_id"), values.get("application_id"))
        next_start = datetime.fromisoformat(values.get("start_at", current["start_at"]).replace("Z", "+00:00"))
        next_end_value = values.get("end_at", current.get("end_at"))
        if next_end_value and datetime.fromisoformat(next_end_value.replace("Z", "+00:00")) < next_start:
            raise HTTPException(status_code=400, detail="종료 일시는 시작 일시보다 빠를 수 없습니다.")
        if not values:
            return current
        response = self.client.table("calendar_events").update(values).eq(
            "id", str(event_id)
        ).select("*").execute()
        return response.data[0] if response.data else None

    def delete_personal(self, event_id: UUID) -> bool:
        response = self.client.table("calendar_events").delete().eq(
            "id", str(event_id)
        ).select("id").execute()
        return bool(response.data)

    def _validate_links(self, job_id: str | None, application_id: str | None) -> None:
        if job_id:
            job = self.client.table("jobs").select("id").eq("id", str(job_id)).maybe_single().execute().data
            if job is None:
                raise HTTPException(status_code=404, detail="연결할 채용공고를 찾을 수 없습니다.")
        if application_id:
            application = self.client.table("applications").select("id").eq(
                "id", str(application_id)
            ).maybe_single().execute().data
            if application is None:
                raise HTTPException(status_code=404, detail="연결할 지원 기록을 찾을 수 없습니다.")

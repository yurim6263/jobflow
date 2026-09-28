"""지원 기록의 DB 처리와 Jobs 상태 연동 로직을 담당합니다."""

from datetime import date, datetime, timedelta, timezone
from typing import Any, Literal
from uuid import UUID

from fastapi import HTTPException

from app.core.supabase import get_user_supabase_client
from app.models.application import ApplicationCreate, ApplicationUpdate

SortField = Literal["priority", "deadline", "created_at", "updated_at", "started_at", "applied_at", "company_name"]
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
        return self.get(UUID(response.data[0]["id"]))

    def start_from_job(self, job_id: UUID) -> dict[str, Any] | None:
        existing_rows = (
            self.client.table("applications").select("id")
            .eq("job_id", str(job_id)).limit(1).execute().data or []
        )
        if existing_rows:
            return self.get(UUID(existing_rows[0]["id"]))
        job = self.client.table("jobs").select("id,company_name,position").eq("id", str(job_id)).maybe_single().execute().data
        if job is None:
            return None
        created = self.create(ApplicationCreate(job_id=job_id, company_name=job["company_name"], position=job["position"]))
        return created

    @staticmethod
    def _as_datetime(value: str | None) -> datetime | None:
        if not value:
            return None
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
        return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)

    def _execution_summary(
        self,
        application: dict[str, Any],
        todos: list[dict[str, Any]],
        documents: list[dict[str, Any]],
        interviews: list[dict[str, Any]],
    ) -> None:
        now = datetime.now(timezone.utc)
        open_todos = [item for item in todos if not item.get("is_completed")]
        completed_documents = [item for item in documents if item.get("status") == "completed"]
        scheduled = []
        completed_interviews = []
        for interview in interviews:
            interview_at = self._as_datetime(interview.get("interview_at"))
            if interview.get("status") == "scheduled" and interview_at and interview_at >= now:
                scheduled.append((interview_at, interview))
            if interview.get("status") == "completed":
                completed_interviews.append(interview)
        scheduled.sort(key=lambda item: item[0])
        next_interview = scheduled[0][1] if scheduled else None

        application["workspace_summary"] = {
            "todos_total": len(todos),
            "todos_completed": sum(bool(item.get("is_completed")) for item in todos),
            "documents_total": len(documents),
            "documents_writing": sum(item.get("status") in ("draft", "writing") for item in documents),
            "interviews_total": len(interviews),
            "next_interview_id": next_interview.get("id") if next_interview else None,
            "next_interview_at": next_interview.get("interview_at") if next_interview else None,
        }

        stage = application.get("current_stage")
        if stage == "preparing":
            readiness_items = [
                ("job", "공고 연결", 15, bool(application.get("job_id"))),
                ("todos", "준비 할 일", 25, bool(todos) and not open_todos),
                ("document", "제출 문서", 45, bool(completed_documents)),
                ("deadline", "마감일 확인", 15, bool(application.get("job_deadline"))),
            ]
            description = "지원 전 제출 준비 근거를 기준으로 계산합니다."
        elif stage in ("applied", "screening"):
            readiness_items = [
                ("submitted", "지원 완료", 30, bool(application.get("applied_at"))),
                ("document", "제출 문서 보관", 30, bool(documents)),
                ("todos", "후속 할 일 정리", 20, not open_todos),
                ("interview", "면접 전환 준비", 20, bool(interviews)),
            ]
            description = "지원 후 기록과 후속 준비 상태를 기준으로 계산합니다."
        elif stage == "interview":
            has_questions = any(item.get("question_count", 0) for item in interviews)
            readiness_items = [
                ("document", "지원 문서 연결", 20, bool(documents)),
                ("schedule", "면접 일정", 25, bool(interviews)),
                ("questions", "질문·답변 준비", 35, has_questions),
                ("followup", "후속 할 일", 20, bool(todos)),
            ]
            description = "면접 일정과 질문·답변 준비 근거를 기준으로 계산합니다."
        else:
            reflected = any((item.get("improvements") or "").strip() for item in completed_interviews)
            readiness_items = [
                ("result", "최종 결과", 35, application.get("result") != "pending"),
                ("interview", "면접 기록", 25, bool(completed_interviews) or not interviews),
                ("reflection", "면접 회고", 30, reflected or not interviews),
                ("closed", "남은 할 일 정리", 10, not open_todos),
            ]
            description = "결과와 회고가 다음 지원에 남았는지 기준으로 계산합니다."

        readiness_rows = [
            {"key": key, "label": label, "score": weight if done else 0, "max_score": weight, "completed": done}
            for key, label, weight, done in readiness_items
        ]
        score = sum(item["score"] for item in readiness_rows)
        label = "준비 완료" if score >= 85 else "마무리 단계" if score >= 65 else "준비 진행 중" if score >= 35 else "준비 시작"
        application["readiness"] = {"score": score, "label": label, "description": description, "items": readiness_rows}

        overdue = sorted(
            (item for item in open_todos if self._as_datetime(item.get("due_at")) and self._as_datetime(item.get("due_at")) < now),
            key=lambda item: item["due_at"],
        )
        due_soon = sorted(
            (item for item in open_todos if self._as_datetime(item.get("due_at")) and now <= self._as_datetime(item.get("due_at")) <= now + timedelta(days=3)),
            key=lambda item: item["due_at"],
        )
        deadline_value = application.get("job_deadline")
        deadline = deadline_value if isinstance(deadline_value, date) else date.fromisoformat(deadline_value) if deadline_value else None
        days_to_deadline = (deadline - now.date()).days if deadline else None
        app_id = application["id"]
        if overdue:
            item = overdue[0]
            action = {"kind": "todo", "label": item["title"], "description": "기한이 지난 할 일을 먼저 처리하세요.", "route": "#application-todos", "urgency": "danger"}
        elif due_soon:
            item = due_soon[0]
            action = {"kind": "todo", "label": item["title"], "description": "3일 안에 마감되는 할 일입니다.", "route": "#application-todos", "urgency": "warning"}
        elif stage == "preparing" and days_to_deadline is not None and days_to_deadline < 0:
            action = {"kind": "deadline", "label": "지원 여부 결정", "description": "공고 마감일이 지났습니다. 지원 상태를 정리하세요.", "route": None, "urgency": "danger"}
        elif stage == "preparing" and not completed_documents:
            action = {"kind": "document", "label": "제출 문서 완성", "description": "지원 직무에 맞춘 문서를 작성하고 완료 상태로 바꾸세요.", "route": f"/documents?application_id={app_id}", "urgency": "warning" if days_to_deadline is not None and days_to_deadline <= 7 else "info"}
        elif stage == "preparing":
            action = {"kind": "apply", "label": "지원서 제출", "description": "핵심 준비가 갖춰졌습니다. 제출 후 단계를 지원 완료로 변경하세요.", "route": None, "urgency": "success"}
        elif stage in ("applied", "screening") and not interviews:
            action = {"kind": "followup", "label": "전형 결과 확인", "description": "지원 결과 확인 일정을 등록해 다음 확인 시점을 남기세요.", "route": None, "urgency": "info"}
        elif stage == "interview" and next_interview:
            action = {"kind": "interview", "label": "면접 질문·답변 준비", "description": "예정된 면접의 예상 질문과 답변을 점검하세요.", "route": f"/interview/{next_interview['id']}?application_id={app_id}", "urgency": "warning"}
        elif stage == "completed" and interviews and not any((item.get("improvements") or "").strip() for item in completed_interviews):
            action = {"kind": "reflection", "label": "면접 회고 작성", "description": "잘한 점과 개선점을 남겨 다음 지원에 활용하세요.", "route": f"/interview?application_id={app_id}", "urgency": "info"}
        else:
            action = {"kind": "complete", "label": "지원 기록 정리 완료", "description": "핵심 실행 기록이 정리되었습니다.", "route": None, "urgency": "success"}
        application["next_action"] = action

    def _attach_execution_data(self, applications: list[dict[str, Any]]) -> None:
        if not applications:
            return
        app_ids = [item["id"] for item in applications]
        job_ids = [item["job_id"] for item in applications if item.get("job_id")]
        todos = self.client.table("todos").select("id,job_id,application_id,title,due_at,is_completed").in_("application_id", app_ids).execute().data
        if job_ids:
            job_todos = self.client.table("todos").select("id,job_id,application_id,title,due_at,is_completed").in_("job_id", job_ids).execute().data
            todos = list({item["id"]: item for item in todos + job_todos}.values())
        documents = self.client.table("documents").select("id,application_id,status").in_("application_id", app_ids).execute().data
        interviews = self.client.table("interviews").select("id,application_id,status,interview_at,improvements,interview_questions(count)").in_("application_id", app_ids).execute().data
        for interview in interviews:
            counts = interview.pop("interview_questions", [])
            interview["question_count"] = counts[0].get("count", 0) if counts else 0
        for application in applications:
            related_todos = [item for item in todos if item.get("application_id") == application["id"] or item.get("job_id") == application.get("job_id")]
            self._execution_summary(
                application,
                related_todos,
                [item for item in documents if item.get("application_id") == application["id"]],
                [item for item in interviews if item.get("application_id") == application["id"]],
            )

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
        custom_sort = sort in ("priority", "deadline")
        query = query.order("updated_at" if custom_sort else sort, desc=True if custom_sort else order == "desc", nullsfirst=False)
        response = query.execute() if custom_sort else query.range(offset, offset + limit - 1).execute()
        items = response.data
        job_ids = {item["job_id"] for item in items if item.get("job_id")}
        deadline_by_job: dict[str, str | None] = {}
        if job_ids:
            jobs = self.client.table("jobs").select("id,deadline").in_("id", list(job_ids)).execute().data
            deadline_by_job = {item["id"]: item.get("deadline") for item in jobs}
        for item in items:
            item["job_deadline"] = deadline_by_job.get(item.get("job_id"))
        if custom_sort:
            if sort == "deadline":
                dated = [item for item in items if item.get("job_deadline")]
                undated = [item for item in items if not item.get("job_deadline")]
                dated.sort(key=lambda item: item["job_deadline"], reverse=order == "desc")
                items = dated + undated
            else:
                stage_rank = {"preparing": 0, "applied": 2, "screening": 2, "interview": 2, "completed": 3}
                items.sort(key=lambda item: (
                    stage_rank.get(item.get("current_stage"), 2),
                    item.get("job_deadline") is None if item.get("current_stage") == "preparing" else False,
                    item.get("job_deadline") or "9999-12-31",
                ))
            items = items[offset:offset + limit]
        self._attach_execution_data(items)
        return items, response.count or 0

    def get(self, application_id: UUID) -> dict[str, Any] | None:
        application = (
            self.client.table("applications").select("*")
            .eq("id", str(application_id)).maybe_single().execute().data
        )
        if application is None:
            return None

        if application.get("job_id"):
            job = self.client.table("jobs").select("deadline").eq(
                "id", application["job_id"]
            ).maybe_single().execute().data
            application["job_deadline"] = job.get("deadline") if job else None

        todo_query = self.client.table("todos").select("id,job_id,application_id,title,due_at,is_completed")
        if application.get("job_id"):
            todo_query = todo_query.or_(
                f"application_id.eq.{application['id']},job_id.eq.{application['job_id']}"
            )
        else:
            todo_query = todo_query.eq("application_id", application["id"])
        todos = todo_query.execute().data
        documents = self.client.table("documents").select("id,application_id,status").eq(
            "application_id", application["id"]
        ).execute().data
        interviews = self.client.table("interviews").select(
            "id,application_id,status,interview_at,improvements,interview_questions(count)"
        ).eq("application_id", application["id"]).execute().data
        for interview in interviews:
            counts = interview.pop("interview_questions", [])
            interview["question_count"] = counts[0].get("count", 0) if counts else 0
        self._execution_summary(application, todos, documents, interviews)
        application["stage_history"] = self.client.table("application_stage_history").select(
            "id,stage,result,changed_at"
        ).eq("application_id", application["id"]).order("changed_at").execute().data
        reflections = self.client.table("interviews").select(
            "id,application_id,interview_at,weaknesses,improvements,applications!inner(company_name,position)"
        ).eq("status", "completed").neq("application_id", application["id"]).order(
            "interview_at", desc=True
        ).limit(3).execute().data
        application["reusable_reflections"] = [
            {
                "interview_id": item["id"],
                "company_name": item["applications"]["company_name"],
                "position": item["applications"]["position"],
                "weaknesses": item.get("weaknesses"),
                "improvements": item.get("improvements"),
                "completed_at": item["interview_at"],
            }
            for item in reflections if item.get("weaknesses") or item.get("improvements")
        ]
        return application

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
        return self.get(application_id) if response.data else None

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

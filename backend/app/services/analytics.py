"""지원·면접·준비 데이터를 결합해 행동에 도움이 되는 분석 지표를 계산합니다."""

from collections import Counter
from datetime import date, datetime, timedelta, timezone
from typing import Any
from uuid import UUID

from app.core.supabase import get_user_supabase_client

KST = timezone(timedelta(hours=9))
STAGE_ORDER = ("preparing", "applied", "screening", "interview", "completed")


def _datetime(value: str | datetime | None) -> datetime | None:
    if not value: return None
    result = value if isinstance(value, datetime) else datetime.fromisoformat(value.replace("Z", "+00:00"))
    if result.tzinfo is None: result = result.replace(tzinfo=timezone.utc)
    return result.astimezone(KST)


def _percent(numerator: int, denominator: int) -> float | None:
    return round(numerator / denominator * 100, 1) if denominator else None


def _average(values: list[float]) -> float | None:
    return round(sum(values) / len(values), 1) if values else None


def _in_range(value: str | datetime | None, start: datetime | None, end: datetime) -> bool:
    parsed = _datetime(value)
    return bool(parsed and (start is None or parsed >= start) and parsed < end)


def _application_metrics(applications: list[dict], interviews: list[dict], start: datetime | None, end: datetime) -> dict:
    actual = [item for item in applications if item.get("current_stage") != "preparing" and _in_range(item.get("applied_at"), start, end)]
    interview_ids = {item["application_id"] for item in interviews if item.get("status") != "cancelled"}
    screening = [item for item in actual if item.get("current_stage") in ("screening", "interview") or item.get("id") in interview_ids or item.get("result") == "accepted"]
    reached_interview = [item for item in actual if item.get("current_stage") == "interview" or item.get("id") in interview_ids or item.get("result") == "accepted"]
    decided = [item for item in actual if item.get("result") in ("accepted", "rejected")]
    accepted = [item for item in decided if item.get("result") == "accepted"]
    durations = []
    preparation = []
    for item in actual:
        applied = _datetime(item.get("applied_at")); completed = _datetime(item.get("completed_at")); started = _datetime(item.get("started_at"))
        if applied and completed and completed >= applied: durations.append((completed - applied).total_seconds() / 86400)
        if started and applied and applied >= started: preparation.append((applied - started).total_seconds() / 86400)
    return {
        "applications": actual,
        "counts": {"applied": len(actual), "screening": len(screening), "interview": len(reached_interview), "decided": len(decided), "accepted": len(accepted)},
        "rates": {"screening": _percent(len(screening), len(actual)), "interview": _percent(len(reached_interview), len(actual)), "acceptance": _percent(len(accepted), len(decided))},
        "average_result_days": _average(durations), "average_preparation_days": _average(preparation),
    }


def _trend(applications: list[dict], start: datetime | None, end: datetime) -> list[dict]:
    actual_dates = [_datetime(item.get("applied_at")) for item in applications if item.get("current_stage") != "preparing"]
    actual_dates = [value for value in actual_dates if value and (start is None or value >= start) and value < end]
    effective_start = start or (min(actual_dates) if actual_dates else end - timedelta(days=84))
    days = max(1, (end - effective_start).days); monthly = days > 190
    counts = Counter()
    for value in actual_dates:
        key = value.strftime("%Y-%m") if monthly else (value - timedelta(days=value.weekday())).date().isoformat()
        counts[key] += 1
    points = []
    if monthly:
        cursor = effective_start.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
        while cursor < end:
            key = cursor.strftime("%Y-%m"); points.append({"key": key, "label": f"{cursor.month}월", "count": counts[key]})
            cursor = (cursor.replace(day=28) + timedelta(days=4)).replace(day=1)
    else:
        cursor = (effective_start - timedelta(days=effective_start.weekday())).replace(hour=0, minute=0, second=0, microsecond=0)
        while cursor < end:
            key = cursor.date().isoformat(); points.append({"key": key, "label": f"{cursor.month}/{cursor.day}", "count": counts[key]}); cursor += timedelta(days=7)
    return points[-18:]


def _competency_metrics(data: dict) -> list[dict[str, Any]]:
    skills = data.get("career_skills", [])
    experiences = data.get("career_experiences", [])
    projects = data.get("career_projects", [])
    educations = data.get("career_educations", [])
    certifications = data.get("career_certifications", [])
    activities = data.get("career_activities", [])
    awards = data.get("career_awards", [])
    documents = data.get("documents", [])
    interviews = data.get("interviews", [])
    questions = data.get("interview_questions", [])

    proficiency = {"beginner": 25, "basic": 45, "practical": 70, "advanced": 90}
    skill_score = round(min(100, (_average([proficiency.get(item.get("proficiency"), 25) for item in skills]) or 0) * .75 + min(25, len(skills) * 5)))

    experience_detail = sum(bool(item.get("responsibilities")) + bool(item.get("achievements")) for item in experiences)
    experience_score = min(100, len(experiences) * 24 + experience_detail * 10)

    project_detail = sum(
        bool(item.get("role")) + bool(item.get("description")) + bool(item.get("achievements")) + bool(item.get("technologies"))
        for item in projects
    )
    project_score = min(100, len(projects) * 20 + project_detail * 7)

    learning_count = len(educations) + len(certifications) + len(activities) + len(awards)
    learning_score = min(100, len(educations) * 20 + len(certifications) * 24 + len(activities) * 16 + len(awards) * 12)

    document_weights = {"draft": 25, "writing": 55, "completed": 85}
    document_score = round(min(100, (_average([document_weights.get(item.get("status"), 20) for item in documents]) or 0) + min(15, max(0, len(documents) - 1) * 5)))

    completed_interviews = sum(item.get("status") == "completed" for item in interviews)
    scheduled_interviews = sum(item.get("status") == "scheduled" for item in interviews)
    interview_score = min(100, completed_interviews * 28 + scheduled_interviews * 12 + min(32, len(questions) * 4))

    return [
        {"key": "skills", "label": "직무 기술", "score": skill_score, "needs_data": not skills, "evidence": f"등록 기술 {len(skills)}개" if skills else "경력 관리에 기술을 등록해주세요."},
        {"key": "experience", "label": "실무 경험", "score": experience_score, "needs_data": not experiences, "evidence": f"경력 {len(experiences)}개 · 상세 근거 {experience_detail}개" if experiences else "경력과 성과를 등록해주세요."},
        {"key": "projects", "label": "프로젝트", "score": project_score, "needs_data": not projects, "evidence": f"프로젝트 {len(projects)}개 · 상세 근거 {project_detail}개" if projects else "프로젝트와 사용 기술을 등록해주세요."},
        {"key": "learning", "label": "자격·교육", "score": learning_score, "needs_data": learning_count == 0, "evidence": f"학력·자격·교육·수상 {learning_count}개" if learning_count else "자격, 교육 또는 활동을 등록해주세요."},
        {"key": "documents", "label": "지원 문서", "score": document_score, "needs_data": not documents, "evidence": f"지원 문서 {len(documents)}개 · 완성 {sum(item.get('status') == 'completed' for item in documents)}개" if documents else "이력서나 자기소개서를 작성해주세요."},
        {"key": "interviews", "label": "면접 준비", "score": interview_score, "needs_data": not interviews and not questions, "evidence": f"완료 면접 {completed_interviews}개 · 기록 질문 {len(questions)}개" if interviews or questions else "면접 일정과 예상 질문을 등록해주세요."},
    ]


def _stage_timing(data: dict, applications: list[dict]) -> list[dict[str, Any]]:
    by_application: dict[str, list[dict]] = {}
    for item in data.get("stage_history", []):
        by_application.setdefault(item["application_id"], []).append(item)
    totals: dict[str, list[float]] = {stage: [] for stage in STAGE_ORDER}
    app_by_id = {item["id"]: item for item in applications}
    for application_id, history in by_application.items():
        history.sort(key=lambda item: item["changed_at"])
        application = app_by_id.get(application_id)
        if not application:
            continue
        for index, item in enumerate(history):
            started = _datetime(item.get("changed_at"))
            ended = _datetime(history[index + 1].get("changed_at")) if index + 1 < len(history) else _datetime(application.get("completed_at"))
            if started and ended and ended >= started:
                totals[item["stage"]].append((ended - started).total_seconds() / 86400)
    return [
        {"key": stage, "average_days": _average(totals[stage]), "sample_count": len(totals[stage])}
        for stage in STAGE_ORDER if totals[stage]
    ]


def build_analytics(data: dict, start: datetime | None, end: datetime, now: datetime) -> dict[str, Any]:
    applications = data["applications"]; interviews = data["interviews"]
    current = _application_metrics(applications, interviews, start, end)
    previous = None
    if start:
        duration = end - start; previous = _application_metrics(applications, interviews, start - duration, start)
    stage_counts = Counter(item.get("current_stage") for item in current["applications"])
    result_counts = Counter(item.get("result") for item in current["applications"])
    status_counts = Counter()
    for item in current["applications"]:
        result = item.get("result")
        stage = item.get("current_stage")
        if result in ("accepted", "rejected", "withdrawn"):
            status_counts[result] += 1
        elif stage == "completed":
            status_counts["pending"] += 1
        else:
            status_counts[stage] += 1
    counts = current["counts"]
    funnel = [
        {"key": "applied", "label": "실제 지원", "count": counts["applied"], "rate": 100.0 if counts["applied"] else None},
        {"key": "screening", "label": "서류 진행", "count": counts["screening"], "rate": current["rates"]["screening"]},
        {"key": "interview", "label": "면접 도달", "count": counts["interview"], "rate": current["rates"]["interview"]},
        {"key": "accepted", "label": "최종 합격", "count": counts["accepted"], "rate": _percent(counts["accepted"], counts["applied"])},
    ]
    today = now.date(); soon = today + timedelta(days=7)
    open_todos = [item for item in data["todos"] if not item.get("is_completed")]
    overdue = [item for item in open_todos if item.get("due_at") and (_datetime(item["due_at"])).date() < today]
    due_jobs = [item for item in data["jobs"] if item.get("deadline") and today <= date.fromisoformat(item["deadline"]) <= soon and item.get("application_status") != "applied"]
    upcoming_interviews = [item for item in interviews if item.get("status") == "scheduled" and (_datetime(item.get("interview_at")) or now) >= now]
    writing_documents = [item for item in data["documents"] if item.get("status") in ("draft", "writing")]
    risks = {"overdue_todos": len(overdue), "high_priority_todos": sum(item.get("priority") == "high" for item in open_todos), "closing_jobs": len(due_jobs), "upcoming_interviews": len(upcoming_interviews), "writing_documents": len(writing_documents)}
    insights = []
    if counts["applied"]:
        losses = [(funnel[index - 1]["count"] - funnel[index]["count"], funnel[index]["label"]) for index in range(1, len(funnel))]
        loss, label = max(losses)
        if loss > 0: insights.append(f"가장 큰 이탈 구간은 ‘{label}’ 전환 전으로, {loss}건이 다음 단계에 도달하지 못했습니다.")
    if current["average_result_days"] is not None: insights.append(f"지원 후 결과가 나오기까지 평균 {current['average_result_days']}일이 걸렸습니다.")
    if overdue: insights.append(f"기한이 지난 할 일이 {len(overdue)}개 있어 우선 정리가 필요합니다.")
    if not insights: insights.append("분석할 기록이 더 쌓이면 지원 병목과 소요 시간 인사이트를 보여드립니다.")
    recommendations = []
    if counts["applied"]:
        transitions = [
            (counts["applied"] - counts["screening"], "서류 전환", "지원 문서마다 공고 요구역량과 연결된 경력 근거를 확인하세요.", "/documents"),
            (counts["screening"] - counts["interview"], "면접 전환", "서류 결과를 확인하고 직무별 예상 질문을 미리 준비하세요.", "/interview"),
            (counts["interview"] - counts["accepted"], "최종 합격", "이전 면접 회고의 개선점을 다음 면접 할 일로 옮기세요.", "/interview"),
        ]
        loss, label, action, route = max(transitions, key=lambda item: item[0])
        if loss > 0:
            recommendations.append({"title": f"{label} 구간 {loss}건 이탈", "cause": "현재 기록에서 다음 단계 도달 건수가 가장 크게 줄어든 구간입니다.", "action": action, "route": route, "tone": "warning"})
    if overdue:
        recommendations.append({"title": f"기한이 지난 할 일 {len(overdue)}개", "cause": "미완료 작업이 지원 준비 흐름을 막고 있습니다.", "action": "기한이 가장 오래 지난 할 일부터 완료하거나 기한을 다시 정하세요.", "route": "/todos", "tone": "danger"})
    weakest = min(_competency_metrics(data), key=lambda item: item["score"])
    recommendations.append({"title": f"{weakest['label']} 근거 보강", "cause": weakest["evidence"], "action": "관련 기록을 추가한 뒤 지원 문서와 직접 연결하세요.", "route": "/career", "tone": "info"})
    return {
        "period": {"start": start.isoformat() if start else None, "end": end.isoformat()},
        "summary": {**current["rates"], "average_result_days": current["average_result_days"], "average_preparation_days": current["average_preparation_days"], "actual_applications": counts["applied"]},
        "comparison": None if not previous else {"applications_change": counts["applied"] - previous["counts"]["applied"], "interview_rate_change": None if current["rates"]["interview"] is None or previous["rates"]["interview"] is None else round(current["rates"]["interview"] - previous["rates"]["interview"], 1)},
        "trend": _trend(applications, start, end),
        "stages": [{"key": key, "count": stage_counts[key]} for key in STAGE_ORDER],
        "results": [{"key": key, "count": result_counts[key]} for key in ("pending", "accepted", "rejected", "withdrawn")],
        "status_distribution": [{"key": key, "count": status_counts[key]} for key in ("applied", "screening", "interview", "pending", "accepted", "rejected", "withdrawn")],
        "competencies": _competency_metrics(data),
        "funnel": funnel, "risks": risks, "insights": insights,
        "recommendations": recommendations,
        "stage_timing": _stage_timing(data, current["applications"]),
    }


class AnalyticsService:
    def __init__(self, access_token: str, user_id: UUID | str) -> None:
        self.client = get_user_supabase_client(access_token); self.user_id = str(user_id)

    def overview(self, start_date: date | None, end_date: date | None) -> dict[str, Any]:
        now = datetime.now(KST); end = datetime.combine((end_date or now.date()) + timedelta(days=1), datetime.min.time(), KST)
        start = datetime.combine(start_date, datetime.min.time(), KST) if start_date else None
        data = {
            "applications": self.client.table("applications").select("id,current_stage,result,started_at,applied_at,completed_at").execute().data,
            "interviews": self.client.table("interviews").select("id,application_id,interview_at,status,result").execute().data,
            "todos": self.client.table("todos").select("id,priority,due_at,is_completed").execute().data,
            "jobs": self.client.table("jobs").select("id,deadline,application_status").execute().data,
            "documents": self.client.table("documents").select("id,status").execute().data,
            "interview_questions": self.client.table("interview_questions").select("id").execute().data,
            "career_skills": self.client.table("career_skills").select("id,proficiency").execute().data,
            "career_experiences": self.client.table("career_experiences").select("id,responsibilities,achievements").execute().data,
            "career_projects": self.client.table("career_projects").select("id,role,description,achievements,technologies").execute().data,
            "career_educations": self.client.table("career_educations").select("id").execute().data,
            "career_certifications": self.client.table("career_certifications").select("id").execute().data,
            "career_activities": self.client.table("career_activities").select("id").execute().data,
            "career_awards": self.client.table("career_awards").select("id").execute().data,
            "stage_history": self.client.table("application_stage_history").select("application_id,stage,result,changed_at").execute().data,
        }
        return build_analytics(data, start, end, now)

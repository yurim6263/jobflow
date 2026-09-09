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
    screening = [item for item in actual if item.get("current_stage") in ("screening", "interview", "completed")]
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


def build_analytics(data: dict, start: datetime | None, end: datetime, now: datetime) -> dict[str, Any]:
    applications = data["applications"]; interviews = data["interviews"]
    current = _application_metrics(applications, interviews, start, end)
    previous = None
    if start:
        duration = end - start; previous = _application_metrics(applications, interviews, start - duration, start)
    stage_counts = Counter(item.get("current_stage") for item in current["applications"])
    result_counts = Counter(item.get("result") for item in current["applications"])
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
    return {
        "period": {"start": start.isoformat() if start else None, "end": end.isoformat()},
        "summary": {**current["rates"], "average_result_days": current["average_result_days"], "average_preparation_days": current["average_preparation_days"], "actual_applications": counts["applied"]},
        "comparison": None if not previous else {"applications_change": counts["applied"] - previous["counts"]["applied"], "interview_rate_change": None if current["rates"]["interview"] is None or previous["rates"]["interview"] is None else round(current["rates"]["interview"] - previous["rates"]["interview"], 1)},
        "trend": _trend(applications, start, end),
        "stages": [{"key": key, "count": stage_counts[key]} for key in STAGE_ORDER],
        "results": [{"key": key, "count": result_counts[key]} for key in ("pending", "accepted", "rejected", "withdrawn")],
        "funnel": funnel, "risks": risks, "insights": insights,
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
        }
        return build_analytics(data, start, end, now)

"""Verify presentation data counts and the new execution-management queries."""

import argparse
import sys
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.supabase import get_supabase_client, get_user_supabase_client
from app.services.analytics import AnalyticsService
from app.services.applications import ApplicationsService


EXPECTED_MONTHS = {"2026-04": 2, "2026-05": 2, "2026-06": 0, "2026-07": 1, "2026-08": 4, "2026-09": 1}


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("email")
    args = parser.parse_args()
    admin = get_supabase_client()
    generated = admin.auth.admin.generate_link({"type": "magiclink", "email": args.email})
    auth = admin.auth.verify_otp({"type": "magiclink", "token_hash": generated.properties.hashed_token})
    if not auth.session or not auth.user:
        raise RuntimeError("검증 계정 세션을 만들지 못했습니다.")
    token = auth.session.access_token
    client = get_user_supabase_client(token)

    counts = {}
    for table in ("jobs", "applications", "todos", "calendar_events", "documents", "interviews", "application_stage_history", "document_career_evidence", "career_profiles", "career_experiences", "career_projects", "career_educations", "career_activities", "career_certifications", "career_awards", "career_skills"):
        response = client.table(table).select("*", count="exact").limit(1).execute()
        counts[table] = response.count or 0
        print(f"{table}={counts[table]}")
    applications = client.table("applications").select("applied_at").execute().data
    todos = client.table("todos").select("due_at,is_completed").execute().data
    interviews = client.table("interviews").select("status,interview_at").execute().data
    months = Counter(item["applied_at"][:7] for item in applications if item.get("applied_at"))
    actual_months = {month: months[month] for month in EXPECTED_MONTHS}
    print(f"monthly={actual_months}")

    application_service = ApplicationsService(token, auth.user.id)
    items, total = application_service.list(search=None, current_stage=None, result=None, sort="priority", order="asc", limit=20, offset=0)
    detail = application_service.get(items[0]["id"])
    analytics = AnalyticsService(token, auth.user.id).overview(None, None)

    checks = {
        "jobs": counts["jobs"] == 16,
        "applications": total == 10,
        "monthly": actual_months == EXPECTED_MONTHS,
        "connected_todos": counts["todos"] == 11,
        "todo_workload": sum(not item["is_completed"] for item in todos) == 4,
        "no_overdue_todos": not any(
            not item["is_completed"] and item.get("due_at")
            and datetime.fromisoformat(item["due_at"].replace("Z", "+00:00")) < datetime.now(timezone.utc)
            for item in todos
        ),
        "connected_documents": counts["documents"] == 10,
        "interviews": counts["interviews"] == 6,
        "upcoming_interviews": sum(item["status"] == "scheduled" for item in interviews) == 2,
        "stage_history": counts["application_stage_history"] > counts["applications"],
        "career_evidence": counts["document_career_evidence"] >= 20,
        "career_profile": counts["career_profiles"] == 1,
        "career_sections": all(counts[table] > 0 for table in ("career_experiences", "career_projects", "career_educations", "career_activities", "career_certifications", "career_awards", "career_skills")),
        "readiness": detail.get("readiness") is not None,
        "next_action": detail.get("next_action") is not None,
        "analytics": bool(analytics.get("stage_timing")) and bool(analytics.get("recommendations")),
    }
    for key, passed in checks.items():
        print(f"check_{key}={'ok' if passed else 'failed'}")
    if not all(checks.values()):
        raise RuntimeError("발표용 데이터 검증에 실패했습니다.")


if __name__ == "__main__":
    main()

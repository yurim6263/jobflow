"""Add an idempotent, connected demo dataset to one JobFlow account."""

import argparse
import sys
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.supabase import get_supabase_client, get_user_supabase_client


MARKER = "[JOBFLOW-DEMO-20260904]"
KST = timezone(timedelta(hours=9))
TODAY = date(2026, 9, 4)


JOBS = [
    ("넥스트브레인랩", "AI 플랫폼 백엔드 개발자", "서울 강남구", "정규직", "경력 2~5년", -30, True, ["Python", "FastAPI", "PostgreSQL"], ["LLM", "Kubernetes"]),
    ("클라우드웨이브", "LLM 서비스 개발자", "서울 서초구", "정규직", "경력 3년 이상", -14, False, ["Python", "LangChain", "Redis"], ["RAG", "Vector DB"]),
    ("모빌리티코어", "차량 제어 CBM 엔지니어", "경기 성남시", "정규직", "신입·경력", -3, True, ["C++", "MATLAB", "CAN"], ["AUTOSAR", "Python"]),
    ("데이터포지", "MLOps 시스템 개발자", "서울 영등포구", "정규직", "경력 2년 이상", 0, True, ["Python", "Docker", "Kubernetes"], ["MLflow", "AWS"]),
    ("인사이트로보틱스", "AI 비전 시스템 개발자", "경기 수원시", "정규직", "신입", 5, False, ["Python", "PyTorch", "OpenCV"], ["CUDA", "C++"]),
    ("에이전틱소프트", "AI Agent 서비스 개발자", "서울 마포구", "정규직", "경력 1~4년", 10, True, ["Python", "FastAPI", "React"], ["LLM", "AWS"]),
    ("세이프팩토리", "설비 예지보전(CBM) 개발자", "경기 화성시", "정규직", "경력 3~7년", 18, False, ["Python", "Time Series", "SQL"], ["Kafka", "Anomaly Detection"]),
    ("오로라네트웍스", "분산 시스템 백엔드 개발자", "서울 송파구", "정규직", "경력 3년 이상", 32, False, ["Go", "Kubernetes", "Redis"], ["gRPC", "Observability"]),
    ("메디컬인텔리전스", "의료 AI 소프트웨어 엔지니어", "서울 종로구", "정규직", "경력 무관", 45, True, ["Python", "PyTorch", "FastAPI"], ["DICOM", "MLOps"]),
    ("그린에너지시스템즈", "에너지 관리 시스템 개발자", "대전 유성구", "정규직", "신입·경력", 75, False, ["Java", "Spring Boot", "PostgreSQL"], ["IoT", "Kafka"]),
    ("퀀텀서치", "검색·추천 AI 엔지니어", "서울 강남구", "정규직", "경력 2년 이상", None, True, ["Python", "Elasticsearch", "PyTorch"], ["RAG", "Spark"]),
]

APP_SPECS = [
    (0, "completed", "rejected", -48, -41, -25),
    (1, "completed", "accepted", -35, -28, -7),
    (2, "completed", "withdrawn", -20, -16, -2),
    (3, "interview", "pending", -15, -11, None),
    (4, "screening", "pending", -9, -5, None),
    (5, "applied", "pending", -6, -2, None),
    (6, "preparing", "pending", -4, None, None),
    (8, "preparing", "pending", -2, None, None),
]

TODO_TEMPLATES = [
    ("기업·서비스 핵심 정보 정리", "공식 홈페이지와 최근 사업 방향을 한 페이지로 요약", "medium", -2),
    ("채용공고 요구역량 매핑", "요구 기술별 경험과 프로젝트 근거 연결", "high", 1),
    ("맞춤 이력서와 경력기술서 검토", "직무 키워드와 정량 성과 중심으로 최종 점검", "high", 3),
    ("예상 면접 질문 답변 준비", "기술·협업·문제 해결 질문에 STAR 방식으로 답변 작성", "medium", 7),
]


def iso_day(offset: int, hour: int = 9) -> str:
    value = datetime.combine(TODAY + timedelta(days=offset), datetime.min.time(), KST)
    return value.replace(hour=hour).isoformat()


def count(client, table: str) -> int:
    response = client.table(table).select("id", count="exact").limit(1).execute()
    return response.count or 0


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("email")
    parser.add_argument("password")
    args = parser.parse_args()

    auth = get_supabase_client().auth.sign_in_with_password(
        {"email": args.email, "password": args.password}
    )
    if not auth.session or not auth.user:
        raise RuntimeError("로그인에 실패했습니다.")
    client = get_user_supabase_client(auth.session.access_token)
    user_id = str(auth.user.id)

    existing = client.table("jobs").select("id").ilike("description", f"%{MARKER}%").execute().data
    if existing:
        print(f"demo_seed=already_present ({len(existing)} jobs)")
        return

    jobs_payload = []
    for index, (company, position, location, employment, experience, deadline_offset, favorite, required, preferred) in enumerate(JOBS):
        jobs_payload.append({
            "user_id": user_id,
            "company_name": company,
            "position": position,
            "location": location,
            "employment_type": employment,
            "experience_level": experience,
            "description": f"{MARKER}\nAI·시스템 분야 데모 공고입니다. 서비스 설계, 안정적인 운영, 데이터 기반 문제 해결과 협업 역량을 중요하게 평가합니다.",
            "required_skills": required,
            "preferred_skills": preferred,
            "source_url": f"https://example.com/jobflow-demo/{index + 1}",
            "deadline": (TODAY + timedelta(days=deadline_offset)).isoformat() if deadline_offset is not None else None,
            "is_favorite": favorite,
            "application_status": "interested",
        })
    jobs = client.table("jobs").insert(jobs_payload).execute().data

    application_payload = []
    for job_index, stage, result, started, applied, completed in APP_SPECS:
        job = jobs[job_index]
        application_payload.append({
            "user_id": user_id,
            "job_id": job["id"],
            "company_name": job["company_name"],
            "position": job["position"],
            "current_stage": stage,
            "result": result,
            "started_at": iso_day(started),
            "applied_at": iso_day(applied) if applied is not None else None,
            "completed_at": iso_day(completed) if completed is not None else None,
            "notes": f"{MARKER} 화면 검증용 지원 기록입니다. 지원 동기, 기술 적합도, 다음 행동을 단계별로 확인합니다.",
        })
    applications = client.table("applications").insert(application_payload).execute().data

    todos_payload = []
    for app_index, application in enumerate(applications):
        for todo_index, (title, description, priority, due_offset) in enumerate(TODO_TEMPLATES):
            completed = todo_index < (app_index % 5)
            todos_payload.append({
                "user_id": user_id,
                "job_id": application["job_id"],
                "application_id": application["id"],
                "title": title,
                "description": f"{description} {MARKER}",
                "priority": priority,
                "due_at": iso_day(due_offset + app_index * 2, 18),
                "is_completed": completed,
            })
    for job_index, title, due_offset in ((7, "분산 시스템 포트폴리오 보강", 12), (9, "IoT 프로젝트 코드 정리", 28), (10, "검색 품질 개선 사례 정리", None)):
        todos_payload.append({
            "user_id": user_id, "job_id": jobs[job_index]["id"], "application_id": None,
            "title": title, "description": f"관심 공고 검토용 Todo {MARKER}", "priority": "medium",
            "due_at": iso_day(due_offset, 18) if due_offset is not None else None, "is_completed": False,
        })
    todos_payload.append({
        "user_id": user_id, "title": "공통 포트폴리오 소개 문구 업데이트",
        "description": f"모든 지원에 공통으로 사용할 소개 문구 점검 {MARKER}",
        "priority": "low", "due_at": iso_day(14, 18), "is_completed": False,
    })
    client.table("todos").insert(todos_payload).execute()

    document_specs = [
        (3, "데이터포지 MLOps 경력기술서", "resume", "completed"),
        (4, "인사이트로보틱스 지원동기", "cover_letter", "writing"),
        (5, "에이전틱소프트 프로젝트 포트폴리오", "portfolio", "writing"),
        (6, "세이프팩토리 CBM 자기소개서", "cover_letter", "draft"),
    ]
    documents = []
    for app_index, title, document_type, status in document_specs:
        app = applications[app_index]
        documents.append({
            "user_id": user_id, "job_id": app["job_id"], "application_id": app["id"],
            "title": title, "document_type": document_type, "status": status,
            "description": f"지원 회사와 직무에 맞춘 데모 문서 {MARKER}",
        })
    inserted_documents = client.table("documents").insert(documents).execute().data
    for document in inserted_documents:
        client.table("document_items").insert([
            {"document_id": document["id"], "user_id": user_id, "prompt": "지원 직무에 적합한 핵심 역량을 작성해주세요.", "answer": "AI 서비스 개발과 운영 과정에서 문제를 구조화하고 지표로 개선한 경험을 중심으로 작성했습니다.", "max_characters": 700, "sort_order": 0},
            {"document_id": document["id"], "user_id": user_id, "prompt": "가장 의미 있었던 프로젝트 성과를 작성해주세요.", "answer": "데이터 처리 파이프라인을 개선하여 처리 시간을 단축하고 운영 안정성을 높였습니다.", "max_characters": 700, "sort_order": 1},
        ]).execute()

    event_payload = []
    for app_index, title, offset in ((3, "실무 면접 사전 점검", 2), (4, "서류 결과 확인", 6), (5, "지원 후속 메일 확인", 9), (6, "지원서 최종 제출", 15)):
        app = applications[app_index]
        event_payload.append({
            "user_id": user_id, "job_id": app["job_id"], "application_id": app["id"],
            "title": title, "description": f"지원 과정 확인 일정 {MARKER}",
            "start_at": iso_day(offset, 10), "end_at": iso_day(offset, 11), "is_all_day": False,
        })
    client.table("calendar_events").insert(event_payload).execute()

    interview_payload = []
    for app_index, offset, stage, status, result, rating in (
        (0, -28, "practical", "completed", "failed", 3),
        (1, -12, "final", "completed", "passed", 4),
        (3, 3, "practical", "scheduled", "pending", None),
    ):
        app = applications[app_index]
        interview_payload.append({
            "user_id": user_id, "application_id": app["id"], "interview_at": iso_day(offset, 14),
            "duration_minutes": 60, "stage": stage, "format": "video", "status": status, "result": result,
            "atmosphere": "기술 경험을 구체적인 근거와 함께 설명하는 분위기였습니다." if status == "completed" else None,
            "difficulty": rating, "strengths": "문제를 구조화하고 대안을 비교해 설명했습니다." if status == "completed" else None,
            "weaknesses": "시스템 규모와 수치를 더 명확히 제시할 필요가 있습니다." if status == "completed" else None,
            "improvements": f"답변마다 상황·행동·결과와 정량 지표를 함께 준비합니다. {MARKER}" if status == "completed" else MARKER,
            "overall_notes": f"AI·시스템 직무 데모 면접 기록 {MARKER}", "self_rating": rating,
        })
    interviews = client.table("interviews").insert(interview_payload).execute().data
    for interview in interviews:
        client.table("interview_questions").insert([
            {"interview_id": interview["id"], "user_id": user_id, "question": "운영 중인 AI 서비스의 장애를 진단한 경험을 설명해주세요.", "answer": "로그와 지표로 병목 구간을 좁히고 재현 테스트 후 단계적으로 개선했습니다.", "sort_order": 0},
            {"interview_id": interview["id"], "user_id": user_id, "question": "모델 성능과 시스템 응답 속도 사이의 균형을 어떻게 결정하나요?", "answer": "사용자 요구 수준을 지표화하고 정확도·지연시간·비용을 함께 비교합니다.", "sort_order": 1},
        ]).execute()

    skill_payload = [
        ("Python", "언어", "advanced", 42), ("FastAPI", "백엔드", "practical", 20),
        ("PostgreSQL", "데이터베이스", "practical", 30), ("Docker", "인프라", "practical", 28),
        ("Kubernetes", "인프라", "basic", 12), ("PyTorch", "AI/ML", "practical", 18),
        ("LLM/RAG", "AI/ML", "practical", 14), ("C++", "언어", "basic", 10),
    ]
    existing_skills = {item["name"] for item in client.table("career_skills").select("name").execute().data}
    new_skills = [{
        "user_id": user_id, "name": name, "category": category, "proficiency": proficiency,
        "months_experience": months, "last_used_at": TODAY.isoformat(),
        "description": f"AI·시스템 개발 직무 준비용 기술 {MARKER}",
    } for name, category, proficiency, months in skill_payload if name not in existing_skills]
    if new_skills:
        client.table("career_skills").insert(new_skills).execute()

    print("demo_seed=created")
    for table in ("jobs", "applications", "todos", "calendar_events", "documents", "interviews", "career_skills"):
        print(f"{table}={count(client, table)}")


if __name__ == "__main__":
    main()

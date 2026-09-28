"""Back up and deterministically rebuild one account's JobFlow presentation data."""

import argparse
import json
import sys
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.supabase import get_supabase_client, get_user_supabase_client


KST = timezone(timedelta(hours=9))
TODAY = date(2026, 9, 27)
MARKER = "[JOBFLOW-PRESENTATION-20260927]"
ZERO_UUID = "00000000-0000-0000-0000-000000000000"

BACKUP_TABLES = (
    "job_import_positions", "job_imports",
    "application_stage_history", "document_career_evidence", "interview_questions",
    "interviews", "document_items", "document_attachments", "documents", "todos",
    "calendar_events", "applications", "jobs", "career_attachments", "career_experiences",
    "career_projects", "career_educations", "career_activities", "career_certifications",
    "career_awards", "career_skills", "career_profiles",
)

JOBS = [
    ("테크브릿지", "백엔드 플랫폼 개발자", "서울 강남구", "2026-04-30", ["Python", "FastAPI", "PostgreSQL"]),
    ("핀웨이브", "데이터 플랫폼 엔지니어", "서울 영등포구", "2026-05-08", ["Python", "Airflow", "SQL"]),
    ("클라우드웍스", "클라우드 백엔드 개발자", "서울 서초구", "2026-05-25", ["Java", "Spring Boot", "AWS"]),
    ("모빌리티코어", "차량 데이터 엔지니어", "경기 성남시", "2026-06-05", ["Python", "Kafka", "CAN"]),
    ("넥스트브레인랩", "AI 서비스 백엔드 개발자", "서울 강남구", "2026-07-20", ["Python", "FastAPI", "LLM"]),
    ("메디컬인텔리전스", "의료 AI 엔지니어", "서울 종로구", "2026-08-10", ["Python", "PyTorch", "MLOps"]),
    ("데이터포지", "MLOps 시스템 개발자", "서울 마포구", "2026-08-18", ["Python", "Docker", "Kubernetes"]),
    ("세이프팩토리", "설비 예지보전 개발자", "경기 화성시", "2026-08-27", ["Python", "Time Series", "SQL"]),
    ("오로라네트웍스", "분산 시스템 개발자", "서울 송파구", "2026-09-02", ["Go", "Redis", "Kubernetes"]),
    ("에이전틱소프트", "AI Agent 서비스 개발자", "서울 마포구", "2026-09-15", ["Python", "React", "LLM"]),
    ("그린에너지시스템즈", "에너지 플랫폼 개발자", "대전 유성구", "2026-09-30", ["Java", "Spring Boot", "IoT"]),
    ("퀀텀서치", "검색·추천 엔지니어", "서울 강남구", "2026-10-04", ["Python", "Elasticsearch", "PyTorch"]),
    ("로보틱스랩", "로봇 제어 소프트웨어 개발자", "경기 수원시", "2026-10-09", ["C++", "ROS2", "Python"]),
    ("커머스플로우", "커머스 플랫폼 백엔드 개발자", "서울 성동구", "2026-10-18", ["Java", "Kafka", "MySQL"]),
    ("인사이트웍스", "데이터 분석 플랫폼 개발자", "서울 구로구", "2026-11-02", ["Python", "React", "PostgreSQL"]),
    ("스페이스클라우드", "DevOps 엔지니어", "경기 판교", None, ["AWS", "Terraform", "Kubernetes"]),
]

# 공고 인덱스, 단계, 결과, 준비 시작일, 지원일, 완료일
APPLICATIONS = [
    (0, "completed", "rejected", "2026-04-03", "2026-04-08", "2026-04-24"),
    (1, "completed", "rejected", "2026-04-16", "2026-04-22", "2026-05-12"),
    (2, "completed", "withdrawn", "2026-05-01", "2026-05-06", "2026-05-09"),
    (3, "completed", "accepted", "2026-05-13", "2026-05-20", "2026-06-18"),
    (4, "completed", "rejected", "2026-07-07", "2026-07-14", "2026-07-29"),
    (5, "completed", "rejected", "2026-07-28", "2026-08-03", "2026-08-17"),
    (6, "interview", "pending", "2026-08-04", "2026-08-11", None),
    (7, "screening", "pending", "2026-08-13", "2026-08-19", None),
    (8, "completed", "rejected", "2026-08-20", "2026-08-26", "2026-09-17"),
    (9, "applied", "pending", "2026-09-03", "2026-09-09", None),
]


def timestamp(day: str, hour: int = 9) -> str:
    return datetime.fromisoformat(day).replace(hour=hour, tzinfo=KST).isoformat()


def backup(client, destination: Path) -> None:
    snapshot = {"created_at": datetime.now(KST).isoformat(), "tables": {}}
    for table in BACKUP_TABLES:
        snapshot["tables"][table] = client.table(table).select("*").execute().data
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text(json.dumps(snapshot, ensure_ascii=False, indent=2, default=str), encoding="utf-8")


def clear(client, user_id: str) -> None:
    for table in (
        "job_import_positions", "job_imports",
        "document_career_evidence", "application_stage_history", "interview_questions",
        "interviews", "document_items", "document_attachments", "documents", "todos",
        "calendar_events", "applications", "jobs", "career_attachments", "career_experiences",
        "career_projects", "career_educations", "career_activities", "career_certifications",
        "career_awards", "career_skills", "career_profiles",
    ):
        client.table(table).delete().eq("user_id", user_id).neq("user_id", ZERO_UUID).execute()


def seed(client, user_id: str) -> None:
    jobs = client.table("jobs").insert([{
        "user_id": user_id, "company_name": company, "position": position, "location": location,
        "employment_type": "정규직", "experience_level": "신입·경력",
        "description": f"{MARKER}\n서비스의 안정성과 사용자 문제 해결을 함께 중요하게 보는 발표용 공고입니다.",
        "required_skills": skills, "preferred_skills": ["협업", "문제 해결"],
        "source_url": f"https://example.com/jobflow-presentation/{index + 1}",
        "deadline": deadline, "is_favorite": index in (6, 7, 10, 11), "application_status": "interested",
    } for index, (company, position, location, deadline, skills) in enumerate(JOBS)]).execute().data

    applications = client.table("applications").insert([{
        "user_id": user_id, "job_id": jobs[job_index]["id"],
        "company_name": jobs[job_index]["company_name"], "position": jobs[job_index]["position"],
        "current_stage": stage, "result": result, "started_at": timestamp(started),
        "applied_at": timestamp(applied) if applied else None,
        "completed_at": timestamp(completed) if completed else None,
        "notes": f"{MARKER} 지원 과정의 판단과 다음 행동을 확인하는 발표용 기록입니다.",
    } for job_index, stage, result, started, applied, completed in APPLICATIONS]).execute().data

    client.table("application_stage_history").delete().eq("user_id", user_id).execute()
    history_rows = []
    for application, (_, stage, result, started, applied, completed) in zip(applications, APPLICATIONS):
        history_rows.append({"user_id": user_id, "application_id": application["id"], "stage": "preparing", "result": "pending", "changed_at": timestamp(started)})
        if applied:
            history_rows.append({"user_id": user_id, "application_id": application["id"], "stage": "applied", "result": "pending", "changed_at": timestamp(applied)})
        if stage in ("screening", "interview", "completed"):
            screening_day = (date.fromisoformat(applied) + timedelta(days=7)).isoformat()
            history_rows.append({"user_id": user_id, "application_id": application["id"], "stage": "screening", "result": "pending", "changed_at": timestamp(screening_day)})
        if stage == "interview" or (stage == "completed" and application in (applications[1], applications[3], applications[5], applications[8])):
            interview_day = (date.fromisoformat(applied) + timedelta(days=13)).isoformat()
            history_rows.append({"user_id": user_id, "application_id": application["id"], "stage": "interview", "result": "pending", "changed_at": timestamp(interview_day)})
        if completed:
            history_rows.append({"user_id": user_id, "application_id": application["id"], "stage": "completed", "result": result, "changed_at": timestamp(completed)})
    client.table("application_stage_history").insert(history_rows).execute()

    todo_specs = (
        (0, "테크브릿지 지원 회고 정리", "2026-04-25", "medium", True),
        (1, "핀웨이브 면접 피드백 반영", "2026-05-13", "medium", True),
        (2, "클라우드웍스 지원 철회 사유 기록", "2026-05-10", "low", True),
        (3, "모빌리티코어 합격 과정 회고", "2026-06-19", "medium", True),
        (4, "넥스트브레인랩 서류 피드백 정리", "2026-07-30", "medium", True),
        (5, "메디컬인텔리전스 면접 회고", "2026-08-18", "medium", True),
        (8, "오로라네트웍스 면접 개선점 기록", "2026-09-18", "medium", True),
        (6, "데이터포지 면접 답변 키워드 정리", "2026-09-27", "high", False),
        (6, "데이터포지 예상 질문 최종 점검", "2026-09-28", "high", False),
        (7, "세이프팩토리 서류 결과 확인", "2026-09-30", "medium", False),
        (9, "에이전틱소프트 지원 후속 메일 확인", "2026-10-02", "medium", False),
    )
    client.table("todos").insert([{
        "user_id": user_id, "job_id": applications[index]["job_id"], "application_id": applications[index]["id"],
        "title": title, "description": f"{MARKER} {applications[index]['company_name']} 지원 실행 항목",
        "priority": priority, "due_at": timestamp(day, 23), "is_completed": is_completed,
    } for index, title, day, priority, is_completed in todo_specs]).execute()

    document_rows = []
    for index, application in enumerate(applications):
        document_rows.append({
            "user_id": user_id, "job_id": application["job_id"], "application_id": application["id"],
            "title": f"{application['company_name']} 맞춤 자기소개서", "document_type": "cover_letter",
            "status": "completed" if index < 9 else "writing", "description": f"{MARKER} 공고 요구역량에 맞춘 지원 문서",
        })
    documents = client.table("documents").insert(document_rows).execute().data
    client.table("document_items").insert([{
        "user_id": user_id, "document_id": document["id"], "prompt": "직무에 적합한 핵심 경험을 작성해주세요.",
        "answer": "지원 직무와 연결되는 프로젝트에서 문제를 구조화하고 지표로 개선한 경험을 작성했습니다.",
        "max_characters": 700, "sort_order": 0,
    } for document in documents]).execute()

    interview_specs = ((1, "2026-05-06", "completed", "failed"), (3, "2026-06-05", "completed", "passed"), (5, "2026-08-13", "completed", "failed"), (6, "2026-09-29", "scheduled", "pending"), (7, "2026-10-01", "scheduled", "pending"), (8, "2026-09-10", "completed", "failed"))
    interviews = client.table("interviews").insert([{
        "user_id": user_id, "application_id": applications[index]["id"], "interview_at": timestamp(day, 14),
        "duration_minutes": 60, "stage": "practical", "format": "video", "status": status, "result": result,
        "strengths": "문제 상황과 선택한 해결 방식을 구조적으로 설명했습니다." if status == "completed" else None,
        "weaknesses": "성과 수치와 시스템 규모를 더 구체적으로 설명할 필요가 있습니다." if status == "completed" else None,
        "improvements": "답변마다 상황·행동·결과와 정량 지표를 한 문장씩 준비합니다." if status == "completed" else None,
        "overall_notes": f"{MARKER} 지원별 면접 준비와 회고", "self_rating": 4 if status == "completed" else None,
    } for index, day, status, result in interview_specs]).execute().data
    client.table("interview_questions").insert([{
        "user_id": user_id, "interview_id": interview["id"],
        "question": "운영 중 발생한 문제를 진단하고 개선한 경험을 설명해주세요.",
        "answer": "로그와 지표로 병목을 좁히고 재현 테스트 후 단계적으로 개선했습니다.", "sort_order": 0,
    } for interview in interviews]).execute()

    client.table("calendar_events").insert([{
        "user_id": user_id, "job_id": applications[index]["job_id"], "application_id": applications[index]["id"],
        "title": title, "description": f"{MARKER} 지원 실행 일정", "start_at": timestamp(day, hour),
        "end_at": timestamp(day, hour + 1), "is_all_day": False,
    } for index, title, day, hour in (
        (6, "데이터포지 실무 면접", "2026-09-29", 14),
        (7, "세이프팩토리 서류 결과 확인", "2026-09-30", 10),
        (9, "에이전틱소프트 지원 후속 확인", "2026-10-02", 11),
    )]).execute()

    client.table("career_profiles").insert({
        "user_id": user_id, "full_name": "김유림", "birth_date": "1999-05-14",
        "phone": "010-1234-5678", "email": "test1@example.com", "address": "서울특별시 마포구",
        "target_role": "AI 서비스 백엔드 개발자",
        "summary": "사용자의 실행 흐름을 데이터로 연결하고 안정적인 API로 구현하는 백엔드 개발자입니다.",
        "career_goal": "AI 기능을 실제 서비스 운영 환경에 안정적으로 연결하는 백엔드 엔지니어로 성장하고 싶습니다.",
        "interests": ["AI 서비스", "데이터 플랫폼", "업무 자동화"],
        "github_url": "https://github.com/jobflow-demo", "portfolio_url": "https://example.com/jobflow-portfolio",
    }).execute()
    experiences = client.table("career_experiences").insert([{
        "user_id": user_id, "company_name": "플랫폼 스타트업", "position": "백엔드 개발 인턴",
        "start_date": "2025-07-01", "end_date": "2025-12-31", "is_current": False,
        "responsibilities": "FastAPI 기반 API와 데이터 처리 파이프라인 개발",
        "achievements": "배치 처리 시간을 35% 단축하고 장애 알림 기준을 정비",
    }]).execute().data
    projects = client.table("career_projects").insert([{
        "user_id": user_id, "name": "JobFlow 취업 준비 워크스페이스", "role": "풀스택 개발",
        "start_date": "2026-03-01", "end_date": "2026-09-27", "description": "공고부터 지원·문서·면접·분석을 연결한 서비스",
        "achievements": "지원별 준비도와 다음 행동 규칙, 단계 이력 분석 구현", "technologies": ["React", "FastAPI", "Supabase"],
        "project_url": "https://github.com/jobflow-demo/jobflow",
    }, {
        "user_id": user_id, "name": "고객 문의 자동 분류 API", "role": "백엔드·모델 서빙",
        "start_date": "2025-09-01", "end_date": "2025-12-15", "description": "문의 텍스트를 분류하고 담당 팀에 전달하는 API 서비스",
        "achievements": "비동기 처리와 캐시 적용으로 평균 응답 시간을 42% 단축", "technologies": ["Python", "FastAPI", "Redis", "Docker"],
    }]).execute().data
    educations = client.table("career_educations").insert([{
        "user_id": user_id, "school_name": "한국대학교", "major": "컴퓨터공학과", "degree": "학사",
        "start_date": "2019-03-01", "end_date": "2024-02-20", "status": "graduated",
        "description": "자료구조, 데이터베이스, 운영체제와 소프트웨어 공학을 중심으로 학습",
    }]).execute().data
    activities = client.table("career_activities").insert([{
        "user_id": user_id, "activity_type": "bootcamp", "name": "클라우드 기반 AI 서비스 개발 과정",
        "organizer": "K-디지털 아카데미", "start_date": "2025-02-03", "end_date": "2025-07-31",
        "role": "백엔드 트랙", "description": "Python·FastAPI·React 기반 팀 프로젝트 수행",
        "achievements": "최종 프로젝트 우수팀 선정",
    }, {
        "user_id": user_id, "activity_type": "hackathon", "name": "생성형 AI 서비스 해커톤",
        "organizer": "테크커뮤니티", "start_date": "2025-11-08", "end_date": "2025-11-09",
        "role": "API 개발", "description": "LLM 기반 회의 요약 및 할 일 추출 서비스 개발",
        "achievements": "본선 진출 및 사용자 피드백 반영",
    }]).execute().data
    certifications = client.table("career_certifications").insert([{
        "user_id": user_id, "name": "정보처리기사", "issuer": "한국산업인력공단", "acquired_date": "2024-06-18",
    }, {
        "user_id": user_id, "name": "SQL 개발자(SQLD)", "issuer": "한국데이터산업진흥원", "acquired_date": "2024-09-20",
    }]).execute().data
    awards = client.table("career_awards").insert([{
        "user_id": user_id, "title": "AI 서비스 프로젝트 우수상", "issuer": "K-디지털 아카데미",
        "awarded_date": "2025-07-31", "description": "사용자 문제 정의와 서비스 완성도를 인정받아 우수상 수상",
    }]).execute().data
    skills = client.table("career_skills").insert([{
        "user_id": user_id, "name": name, "category": category, "proficiency": level,
        "months_experience": months, "last_used_at": TODAY.isoformat(), "description": f"{MARKER} 직무 근거 기술",
    } for name, category, level, months in (
        ("Python", "언어", "advanced", 30), ("FastAPI", "백엔드", "practical", 18),
        ("PostgreSQL", "데이터베이스", "practical", 24), ("React", "프론트엔드", "practical", 16),
        ("Docker", "인프라", "practical", 18), ("Kubernetes", "인프라", "basic", 8),
    )]).execute().data
    evidence = [
        {"user_id": user_id, "document_id": document["id"], "section": "experiences", "entry_id": experiences[0]["id"]}
        for document in documents
    ] + [
        {"user_id": user_id, "document_id": document["id"], "section": "projects", "entry_id": projects[0]["id"]}
        for document in documents
    ] + [
        {"user_id": user_id, "document_id": document["id"], "section": "educations", "entry_id": educations[0]["id"]}
        for document in documents[:3]
    ] + [
        {"user_id": user_id, "document_id": document["id"], "section": "activities", "entry_id": activities[0]["id"]}
        for document in documents[:5]
    ] + [
        {"user_id": user_id, "document_id": document["id"], "section": "certifications", "entry_id": certifications[0]["id"]}
        for document in documents[:5]
    ] + [
        {"user_id": user_id, "document_id": document["id"], "section": "awards", "entry_id": awards[0]["id"]}
        for document in documents[:2]
    ] + [
        {"user_id": user_id, "document_id": document["id"], "section": "skills", "entry_id": skill["id"]}
        for document in documents for skill in skills[:3]
    ]
    client.table("document_career_evidence").insert(evidence).execute()


def main() -> None:
    parser = argparse.ArgumentParser(description="JobFlow 발표 계정 데이터를 백업하고 재구성합니다.")
    parser.add_argument("email")
    parser.add_argument("password", nargs="?", help="생략하면 관리자 권한으로 일회성 세션을 발급합니다.")
    parser.add_argument("--apply", action="store_true", help="백업 후 실제 삭제·재구성을 수행합니다.")
    parser.add_argument("--backup-dir", default="backups")
    args = parser.parse_args()

    admin_client = get_supabase_client()
    if args.password:
        auth = admin_client.auth.sign_in_with_password({"email": args.email, "password": args.password})
    else:
        generated = admin_client.auth.admin.generate_link({"type": "magiclink", "email": args.email})
        auth = admin_client.auth.verify_otp({"type": "magiclink", "token_hash": generated.properties.hashed_token})
    if not auth.session or not auth.user:
        raise RuntimeError("로그인에 실패했습니다.")
    client = get_user_supabase_client(auth.session.access_token)
    user_id = str(auth.user.id)
    backup_path = Path(args.backup_dir) / f"jobflow-{datetime.now(KST).strftime('%Y%m%d-%H%M%S')}.json"
    backup(client, backup_path)
    print(f"backup={backup_path.resolve()}")
    if not args.apply:
        print("mode=dry-run (삭제·재구성하지 않음)")
        return
    clear(client, user_id)
    seed(client, user_id)
    print("rebuild=complete")
    print("jobs=16")
    print("applications=10 (4월 2, 5월 2, 6월 0, 7월 1, 8월 4, 9월 1)")


if __name__ == "__main__":
    main()

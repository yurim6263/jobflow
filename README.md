<!-- JobFlow Ver 1.1.0의 기능, 설치 방법, 환경변수와 실행 방법을 안내합니다. -->

# JobFlow

JobFlow는 채용공고부터 지원 과정, 할 일, 일정, 지원 문서와 면접 회고까지 한곳에서 관리하는 개인 취업 준비 워크스페이스입니다.

## 주요 기능

- 이메일 회원가입·로그인·로그아웃 및 계정 관리
- 사용자별 채용공고 CRUD, 검색·필터·정렬·즐겨찾기
- 채용공고 URL 자동 분석, 공고 수집함 검토 및 선택 공고 Jobs 저장
- 지원 기록과 전형 단계 관리
- 공고·지원 기록과 연결되는 Todo 관리
- 공고 마감·Todo·지원·개인 일정·면접을 통합한 Calendar
- 자기소개서·이력서·포트폴리오 문항/답변과 첨부파일 관리
- 커리어 프로필, 경력·프로젝트·학력·자격증·수상·기술 관리
- 실제 면접 질문·답변 및 면접 회고 관리
- 전체 취업 준비 현황을 보여주는 Home Dashboard
- Supabase RLS를 이용한 사용자별 데이터 접근 제한

Analytics와 AI 기반 예상 면접 질문 기능은 Ver 2.0 범위입니다.

## 기술 스택

- Frontend: React, Vite, React Router, Supabase JavaScript SDK
- Backend: FastAPI, Pydantic, Supabase Python SDK
- Database/Auth/Storage: Supabase
- Test: Python unittest, FastAPI TestClient

## 프로젝트 구조

```text
jobflow/
├─ backend/             FastAPI API, 서비스, 모델 및 테스트
├─ frontend/            React 화면과 공통 UI
├─ supabase/migrations/ DB 테이블, 트리거와 RLS SQL
└─ docs/                기획 및 UI 참고 자료
```

## 사전 준비

- Python 3.12 이상
- Node.js와 npm
- Supabase 프로젝트

## Supabase 설정

Supabase Dashboard의 SQL Editor에서 `supabase/migrations` 안의 SQL을 번호 순서대로 실행합니다.

```text
001_create_profiles_and_jobs.sql
002_add_display_name_constraint.sql
003_create_applications.sql
004_create_todos.sql
005_create_calendar_events.sql
006_link_calendar_events.sql
007_create_documents.sql
008_create_career.sql
009_create_interviews.sql
010_create_job_imports.sql
011_create_job_import_positions.sql
```

첨부파일 기능은 `007_create_documents.sql`에서 생성하는 Storage bucket과 정책을 사용합니다.

## 환경변수

예시 파일을 복사해 각 폴더에 `.env`를 만들고 실제 값을 입력합니다. `.env`와 서비스 역할 키는 Git에 올리지 않습니다.

```powershell
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env
```

Backend 환경변수:

```dotenv
APP_NAME=JobFlow API
FRONTEND_URL=http://localhost:5173
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_KEY=your-supabase-service-role-key
```

Frontend 환경변수:

```dotenv
VITE_API_URL=http://localhost:8000
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
```

`SUPABASE_SERVICE_KEY`는 백엔드에서만 사용해야 하며 브라우저 코드나 공개 저장소에 노출하면 안 됩니다.

## Backend 실행

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
uvicorn app.main:app --reload
```

API 문서는 `http://127.0.0.1:8000/docs`에서 확인할 수 있습니다.

## Frontend 실행

새 PowerShell 창에서 실행합니다.

```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```

브라우저에서 `http://localhost:5173`으로 접속합니다.

## 테스트와 빌드

```powershell
cd backend
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
```

```powershell
cd frontend
npm.cmd run build
```

## Ver 1.1.0 사용자 흐름

```text
회원가입 및 로그인
→ 채용공고 저장
→ 지원 기록 생성
→ Todo·일정·문서 연결
→ 면접 일정과 실제 면접 회고 기록
→ Home Dashboard에서 전체 현황 확인
```

## 보안 안내

- 실제 `.env` 파일은 `.gitignore`로 제외됩니다.
- Frontend에는 Supabase anon key만 사용합니다.
- Supabase service role key는 Backend `.env`에서만 관리합니다.
- 모든 주요 사용자 데이터 테이블에는 RLS 정책이 적용되어 있습니다.

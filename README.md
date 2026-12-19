# JobFlow

JobFlow는 채용공고를 하나의 **지원 프로젝트**로 전환해 준비, 실행, 회고와 다음 행동을 연결하는 개인 취업 준비 워크스페이스입니다.

```text
공고 URL 수집 → 관심 공고 검토 → 지원 시작 → 할 일·문서·면접 준비
      → 일정 확인 → 결과·회고 기록 → 분석에서 다음 행동 확인
```

## 화면

실제로 서버를 띄워 로그인한 화면입니다(가상 데모 데이터).

**홈**: 예정 일정, 마감 임박 공고, 다음 면접, 지원 단계별 현황, 작성 중인 문서를 한 화면에서 봅니다.

![JobFlow 홈 화면](docs/jobflow_home.png)

**지원 관리**: 공고를 지원 프로젝트로 전환한 목록입니다. 단계, 준비도, 다음 행동, 마감 D-day를 카드 하나에서 확인하고 단계·결과로 거를 수 있습니다.

![JobFlow 지원 관리 화면](docs/jobflow_applications.png)

## 핵심 기능

- 채용공고 URL·JSON-LD·HTML 분석과 이미지형 공고 OCR, 선택적 Gemini 보완
- 관심 공고 검색·필터·즐겨찾기와 공고별 지원 시작
- 지원 단계·결과 이력, 준비도, 다음 행동과 연결 기록 요약
- 지원에 연결된 할 일과 통합 캘린더
- 경력·프로젝트·학력·기술·증빙 관리와 PDF·Word·Markdown 내보내기
- 경력 근거를 연결한 지원 문서와 선택적 AI 첨삭
- 면접 예상·실제 질문, 모의면접 피드백과 회고 재사용
- 지원 전환, 단계 체류 시간, 위험 신호와 데이터 완성도 분석
- Supabase 인증·RLS·Storage를 통한 사용자별 데이터 분리

AI를 사용할 수 없어도 인증, CRUD, 캘린더, 분석과 로컬 OCR 기반 공고 수집은 유지됩니다. 자동 분석 결과는 사용자가 검토한 뒤 저장합니다.

## 기술 구성

| 영역 | 기술 |
| --- | --- |
| Frontend | React, Vite, React Router, TanStack Query, Supabase JavaScript SDK |
| Backend | FastAPI, Pydantic Settings, Supabase Python SDK |
| Data | Supabase PostgreSQL, Auth, Storage, RLS |
| Analysis | Beautiful Soup, PaddleOCR, Gemini API |
| Export | Playwright, python-docx |
| Test | Python `unittest`, FastAPI `TestClient`, Vite production build |

## 프로젝트 구조

```text
jobflow/
├─ backend/
│  ├─ app/{core,dependencies,models,routers,services}/
│  ├─ scripts/                 발표 데이터 점검·재구성 도구
│  └─ tests/
├─ frontend/src/
│  ├─ components/              공통·도메인 UI
│  ├─ contexts/                인증·페이지 헤더 상태
│  ├─ pages/                   라우트 단위 화면 조합
│  ├─ services/                API·Query·Supabase 연결
│  ├─ styles/                  토큰·공통·화면 스타일
│  └─ utils/                   부작용 없는 변환 로직
├─ supabase/migrations/        DB·함수·인덱스·Storage·RLS
└─ docs/                       기능 명세·디자인·발표 자료
```

백엔드는 Router에서 요청 계약과 HTTP 처리를, Service에서 비즈니스 규칙과 데이터 접근을 담당합니다. 프론트엔드는 TanStack Query의 사용자별 키로 서버 상태를 메모리에 캐시하며 DB를 원본으로 유지합니다. 화면은 라우트 단위로 지연 로딩합니다.

## 로컬 실행

### 요구 사항

- Python 3.12 이상
- Node.js와 npm
- Supabase 프로젝트
- 선택: Gemini API key, PDF 출력용 Playwright Chromium

### 1. 데이터베이스

Supabase SQL Editor에서 `supabase/migrations`를 번호 순서대로 실행합니다. 현재 마지막 파일은 `018_remove_job_competition_data.sql`입니다. 마이그레이션이 `document-files`, `career-files` Storage bucket과 RLS 정책도 구성합니다.

### 2. 환경변수

```powershell
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env
```

`backend/.env`:

```dotenv
APP_NAME=JobFlow API
FRONTEND_URL=http://localhost:5173
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_KEY=your-supabase-service-role-key
GEMINI_API_KEY=your-gemini-api-key
GEMINI_MODEL=gemini-3.5-flash-lite
```

`frontend/.env`:

```dotenv
VITE_API_URL=http://localhost:8000
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
```

### 3. 서버 실행

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
playwright install chromium
uvicorn app.main:app --reload
```

API는 `http://127.0.0.1:8000`, Swagger UI는 `/docs`, 상태 확인은 `/health`와 `/health/supabase`에서 제공합니다. PaddleOCR 모델은 최초 이미지 분석 때 준비되어 첫 요청이 오래 걸릴 수 있습니다.

새 PowerShell 창에서 프론트엔드를 실행합니다.

```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```

브라우저에서 `http://localhost:5173`으로 접속합니다.

## 검증

```powershell
cd backend
.\.venv\Scripts\python.exe -m unittest discover -s tests -v

cd ..\frontend
npm.cmd run build
```

자동화 UI 테스트는 아직 없습니다. UI 변경은 로그인, 홈, 목록, 상세, 모달과 1199px·900px·640px 반응형 경계에서 직접 확인합니다.

## 주요 경로

| 경로 | 역할 |
| --- | --- |
| `/` | 준비 현황과 다음 행동 |
| `/job-inbox` | 공고 URL 분석·검토·수집 |
| `/jobs` | 관심 공고 관리 |
| `/applications` | 지원 프로젝트와 전형 관리 |
| `/todos` | 할 일 관리 |
| `/calendar` | 마감·할 일·면접·개인 일정 통합 |
| `/career` | 경력 데이터와 문서 내보내기 |
| `/documents` | 지원 문서와 AI 첨삭 |
| `/interview` | 면접 준비·피드백·회고 |
| `/analytics` | 전환·체류 시간·위험 신호 분석 |
| `/mypage` | 프로필·비밀번호·계정 관리 |
| `/ui-guide` | 내부 디자인 시스템 기준 화면 |

## 문서 기준

- [기능 명세](docs/spec.md): 현재 제품 범위와 도메인별 완료 조건
- [개발 지침](AGENTS.md): 구조, 변경 원칙과 필수 검증
- [UI 디자인 가이드](docs/ui_design_guide.md): 시각·반응형 원칙
- [발표 자료](docs/presentation): 최종 사용자 흐름과 시연 대본
- [초기 기획 기록](docs/project_plan.md): 방향 전환 전후의 결정 이력

구현과 문서가 다르면 실제 동작을 확인한 뒤 코드와 해당 도메인 명세를 함께 갱신합니다.

## 보안

- `.env`, access token, service role key, Gemini key와 실제 사용자 데이터는 커밋하지 않습니다.
- 프론트엔드에는 Supabase anon key만 두고 비밀키는 백엔드에서만 사용합니다.
- 사용자 API는 Bearer token을 검증하고 요청 토큰 기반 DB 클라이언트로 RLS를 통과합니다.
- URL 수집은 사설망 접근, 과도한 응답 크기와 리디렉션을 제한합니다.
- 사용자 입력·파일 경로·AI 응답을 신뢰하지 않고 서버에서 검증합니다.

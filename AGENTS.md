# AGENTS.md

## 제품 목표

JobFlow는 공고를 하나의 지원 프로젝트로 전환하고 준비·실행·회고·분석을 연결한다. 기능 수보다 다음 흐름의 연속성을 우선한다.

`공고 수집 → 검토 → 지원 시작 → 할 일·문서·면접 → 일정 → 회고·분석 → 다음 행동`

준비도는 합격 가능성이 아니라 사용자가 등록한 준비 근거의 완성도다. 자동 분석과 AI 결과는 사용자가 검토·수정한 뒤 반영한다.

## 기준 문서

- 현재 기능 범위: `docs/spec.md`, `docs/specs/01_*.md`~`11_*.md`
- 실행·환경설정: `README.md`
- 디자인 토큰: `frontend/src/styles/tokens.css`
- 공통 UI 기준: `frontend/src/pages/UiGuidePage.jsx`
- 디자인 원칙: `docs/ui_design_guide.md`
- 최종 사용자 흐름: `docs/presentation/*.md`
- `docs/project_plan.md`은 결정 이력이며 현재 명세가 아니다.

작업 전 대상 도메인 명세를 읽는다. 코드와 문서가 다르면 실제 동작을 확인한 뒤 코드, 테스트와 명세를 함께 고친다. 구현하지 않은 아이디어는 완료 조건에 넣지 않는다.

## 구조와 책임

### Frontend

- `pages/`: 라우트 데이터 로딩과 화면 조합
- `components/ui/`: 도메인과 무관한 공통 UI
- `components/<domain>/`: 재사용하는 도메인 UI
- `services/api.js`: HTTP 계약, `queryClient.js`: 캐시 정책·키, `supabase.js`: 인증·Storage
- `data/`: 공유 라벨·옵션, `utils/`: 부작용 없는 변환
- `styles/tokens.css`: 토큰, `components.css`: 공통 UI, `global.css`: 레이아웃·화면 스타일

페이지가 데이터 흐름과 큰 화면 조각을 함께 가지면 도메인 컴포넌트로 분리한다. 한 번 쓰는 짧은 코드는 파일로 만들지 않는다. 페이지 라우트는 지연 로딩을 유지한다.

TanStack Query 키에는 사용자 ID와 필터·페이지·상세 ID를 포함한다. 변경 성공 후 관련 쿼리를 무효화하고 로그아웃·사용자 전환 시 캐시를 비운다. 인증·API 응답을 영구 브라우저 저장소에 보관하지 않는다.

비동기 상세 데이터를 폼에 복사할 때 현재 상세 ID의 초기화 완료 전에는 필드를 읽지 않고 로딩 상태를 표시한다.

### Backend

- `routers/`: 요청 검증, 의존성, HTTP 상태·응답
- `models/`: Pydantic 요청·응답 계약
- `services/`: 비즈니스 규칙, 외부 분석과 Supabase 쿼리
- `dependencies/auth.py`: 토큰 검증, `core/`: 설정·공통 연결, `tests/`: 규칙·계약 검증

라우터에 DB 접근을 넣지 않는다. 사용자 데이터는 요청 토큰이 설정된 Supabase 클라이언트로 조회해 RLS를 통과한다. 네트워크 수집, OCR 좌표 해석과 AI 구조화처럼 변경 이유가 다른 책임은 모듈로 분리한다.

### Database

- 기존 마이그레이션을 수정하지 않고 다음 번호 파일을 추가한다.
- 사용자 테이블과 Storage의 RLS를 유지한다.
- 외래키, 인덱스, 트리거와 삭제 연쇄 효과를 함께 검토한다.
- 스키마 변경이 필요하면 프론트엔드·백엔드보다 먼저 정의한다.

## 변경 원칙

- 의미 있는 기능, 검증, 보안 처리와 사용자 데이터 변환을 정리 목적으로 삭제하지 않는다.
- 삭제 전 라우트, import, 문자열, CSS 클래스와 테스트 참조를 검색한다.
- API 필드·상태값 변경 시 프론트엔드, 모델, 서비스, 테스트와 명세를 함께 수정한다.
- 인증 GET의 `304`는 기존 본문이 있어야 한다. 본문이 없으면 공통 API 클라이언트가 조건 없는 GET을 한 번만 재시도한다.
- 날짜는 API·DB에서 ISO 8601, 화면에서만 지역 형식으로 다룬다.
- 사용자 텍스트·파일 경로·외부 URL·AI 응답을 검증한다.
- Gemini가 없어도 비AI 핵심 기능과 OCR fallback을 유지한다.
- 외부 서비스 원문 오류, 비밀값과 실제 사용자 데이터를 노출하지 않는다.
- 기존 언어·따옴표·들여쓰기를 존중하고 관련 없는 포맷 변경을 섞지 않는다.
- 새 의존성은 표준 기능과 기존 패키지로 해결하기 어려울 때만 추가한다.

## UI 원칙

- 밝은 배경, 흰 표면, 보라색 Primary와 도메인 보조색을 유지한다.
- 새 값보다 토큰과 Card, Button, Input, Select, Modal, Badge, PageState를 우선한다.
- 같은 역할의 컨트롤은 높이·여백을 맞추고 상태는 색상과 텍스트·아이콘으로 함께 표현한다.
- 긴 회사·직무명, 한국어 본문, 로딩·빈·오류 상태를 확인한다.
- 1199px, 900px, 640px 경계에서 잘림과 고정 높이 문제를 확인한다.
- `/ui-guide`는 내부 기준 화면이며 일반 내비게이션에 노출하지 않는다.

## 필수 검증

Backend 변경 후:

```powershell
cd backend
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
```

Frontend 변경 후:

```powershell
cd frontend
npm.cmd run build
```

UI 변경은 로그인, 홈, 목록, 상세, 모달과 반응형 화면을 직접 확인한다. 실행하지 못한 검증과 범위는 명시한다.

## 저장소 위생

- 기존 미커밋 변경을 보존한다.
- `.env`, token, service role key, Gemini key와 사용자 데이터를 출력·커밋하지 않는다.
- `frontend/dist`, Python cache, 로컬 가상환경을 커밋하지 않는다.
- 삭제 작업은 소유권과 복구 불가능성을 확인한다.

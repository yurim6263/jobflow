# JobFlow UI Design Guide

JobFlow의 실제 디자인 기준은 다음 두 파일이다.

- `frontend/src/styles/tokens.css`: 색상, 간격, 모서리와 그림자 토큰
- `frontend/src/pages/UiGuidePage.jsx`: 공통 컴포넌트와 상태의 시각 예시

이 문서는 구현 의도를 짧게 설명하며, 값이 달라질 경우 위 두 파일과 함께 갱신한다.

## 방향

- 밝고 전문적인 개인 취업 관리 SaaS
- 흰색 표면과 낮은 대비의 배경
- 보라색 Primary와 도메인별 보조색
- 과한 장식보다 정보 위계와 읽기 흐름을 우선
- 상태는 색상과 텍스트를 함께 사용

## 핵심 토큰

| 용도 | 값 |
| --- | --- |
| Primary | `#686FE7` |
| Primary hover | `#555CDB` |
| Primary soft | `#F0F1FF` |
| Background | `#F6F8FD` |
| Surface | `#FFFFFF` |
| Border | `#DFE3F0` |
| Main text | `#252A44` |
| Secondary text | `#656B82` |
| Card radius | `15px` |
| Small radius | `10px` |
| Page padding | `24px` |
| Card padding | `18px` |

도메인 색상은 공고, 지원, 할 일, 개인 일정과 면접을 구분하는 데만 제한적으로 사용한다.

## 레이아웃

- 기본 구조: 64px Header + 230px Sidebar + Main Content
- 콘텐츠 최대 폭: 1400px
- 데스크톱 우선으로 구성하되 1199px, 900px, 640px에서 단계적으로 재배치
- 카드 그리드는 내용이 늘어날 때 잘리지 않도록 `minmax(0, 1fr)`와 자연 높이를 우선
- 절대 위치와 고정 높이는 장식 또는 크기가 보장된 요소에만 사용

## 타이포그래피

- 기본 글꼴: Pretendard, 시스템 UI 폰트 fallback
- 페이지 제목: 24~28px
- 카드 제목: 16~18px
- 본문: 14px
- 보조 정보: 12~13px
- 한국어 여러 줄 본문에는 충분한 line-height를 둔다.

## 컴포넌트

- Button, Input, Select, Card, Badge, Modal, PageState를 우선 재사용
- 같은 행의 입력·선택·버튼은 높이와 기준선을 맞춘다.
- 카드 제목, 본문과 동작 영역의 간격을 화면마다 임의로 바꾸지 않는다.
- 위험 동작은 Danger 스타일과 확인 절차를 사용한다.
- 로딩, 빈 상태와 오류 상태도 일반 카드 체계 안에서 표현한다.

## 반응형과 접근성

- 긴 회사명, 직무명, 파일명과 사용자 이메일에서 잘림을 확인한다.
- 640px 이하에서는 Sidebar를 overlay로 전환하고 주요 콘텐츠를 한 열로 배치한다.
- hover만으로 기능을 전달하지 않는다.
- 키보드 focus를 표시하고 아이콘 버튼에는 접근 가능한 이름을 제공한다.
- 상태 정보는 색상에만 의존하지 않는다.

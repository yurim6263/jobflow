<!-- JobFlow 화면의 색상, 글꼴, 간격, 컴포넌트 사용 규칙을 정리합니다. -->

# JobFlow — UI Design Guide

> **목적:** 화면별 디자인을 일관되게 유지하고, React/CSS 개발 시 색상·간격·크기 기준의 혼동을 줄이기 위한 기본 UI 규칙
> 

---

# 1. 기본 테마

### 디자인 방향

**Clean / Professional / Bright SaaS Dashboard**

- 밝고 깔끔한 취업 관리 워크스페이스
- 흰색과 연한 회색 배경 중심
- Blue / Sky Blue를 주요 포인트 색상으로 사용
- 과한 색상·Gradient·Shadow 사용 최소화

---

# 2. Color

| 용도 | 색상 |
| --- | --- |
| Primary | `#3B82F6` |
| Primary Hover | `#2563EB` |
| Primary Light | `#EFF6FF` |
| Sky Accent | `#60A5FA` |
| Background | `#F8FAFC` |
| Surface / Card | `#FFFFFF` |
| Border | `#E2E8F0` |
| Main Text | `#0F172A` |
| Secondary Text | `#64748B` |
| Muted Text | `#94A3B8` |
| Success | `#10B981` |
| Warning | `#F59E0B` |
| Danger | `#EF4444` |

### 색상 사용 원칙

- Blue → 버튼, 선택 메뉴, 주요 수치
- Sky Blue → 그래프, 진행 상태, 보조 강조
- Green → 완료 / 합격
- Orange → 마감 임박 / 주의
- Red → 긴급 / 불합격 / D-Day
- 전체 화면에 강한 색상을 넓게 사용하지 않는다.

---

# 3. Font

### 기본 Font

**Pretendard**

```
Pretendard
→ -apple-system
→ BlinkMacSystemFont
→ Segoe UI
→ sans-serif
```

### Font Size

| 요소 | 크기 | 굵기 |
| --- | --- | --- |
| Main Heading | 30~32px | 700 |
| Page Title | 26~28px | 700 |
| Section Title | 18px | 600 |
| Card Title | 15~16px | 600 |
| Body | 14px | 400 |
| Small Text | 13px | 400 |
| Caption | 12px | 400 |
| KPI Number | 28~32px | 700 |

기본 본문은 **14px**을 기준으로 한다.

---

# 4. 전체 Layout

```
┌──────────────┬───────────────────────────┐
│              │ Header                    │
│   Sidebar    ├───────────────────────────┤
│              │                           │
│              │ Main Content              │
│              │                           │
└──────────────┴───────────────────────────┘
```

| 영역 | 기준 |
| --- | --- |
| Sidebar | `220~240px` |
| Header | `64px` |
| Main Padding | `24~32px` |
| Content Max Width | 약 `1400px` |
| 기본 화면 | Desktop First |

---

# 5. Sidebar

### 크기

```
Width: 230px 내외
```

### 메뉴

```
Home

WORKSPACE
Jobs
Applications
Calendar

CAREER
Documents
Career
Interview

INSIGHTS
Analytics
```

- 선택 메뉴 → Primary Light Background
- 선택 Icon/Text → Primary Blue
- 일반 메뉴 → Main / Secondary Text

---

# 6. Card

### 기본 Card

```
Background: #FFFFFF
Border: 1px solid #E2E8F0
Border Radius: 12px
Padding: 20~24px
```

### Shadow

아주 약하게 사용한다.

```
0 2px 8px rgba(15, 23, 42, 0.04)
```

모든 카드를 강한 그림자로 띄우지 않는다.

---

# 7. Dashboard Card Size

실제 크기는 화면 너비에 따라 반응형으로 조정하되 다음 비율을 기준으로 한다.

### KPI Card

```
Height: 약 120~140px
4개 한 줄 배치
```

예:

```
관심 공고
12
+2 지난주 대비
```

### 일반 Dashboard Card

```
Height: 220~280px
```

사용 예:

- 지원 현황
- 이번 주 일정
- 마감 임박 공고
- 오늘의 할 일

### 큰 분석 Card

```
Height: 260~320px
```

사용 예:

- Chart
- Funnel
- Skill 분석
- Analytics

---

# 8. Grid

기본 Dashboard는 **12 Column Grid** 개념으로 구성한다.

예:

```
KPI
3 + 3 + 3 + 3

Main Content
6 + 6

또는
8 + 4
```

카드 사이 간격:

```
Gap: 16~20px
```

Section 간격:

```
24~32px
```

---

# 9. Button

### Primary Button

```
Background: #3B82F6
Text: White
Height: 40~44px
Border Radius: 8px
```

### Secondary Button

```
Background: White
Border: #E2E8F0
Text: #0F172A
```

### Hover

```
Primary
#3B82F6 → #2563EB
```

---

# 10. Input / Search / Filter

```
Height: 40~44px
Border: 1px solid #E2E8F0
Border Radius: 8px
Background: #FFFFFF
```

Focus:

```
Border: Primary Blue
```

Jobs 페이지의 Filter는 동일한 형태로 통일한다.

---

# 11. Badge / Status

상태는 카드 전체 색상이 아니라 **Badge로 표시**한다.

| 상태 | 색상 |
| --- | --- |
| 관심 | Gray |
| 지원 준비 | Blue |
| 지원 완료 | Sky Blue |
| 서류 합격 | Green |
| 면접 | Orange |
| 최종 합격 | Green |
| 불합격 | Red |
| 보류 | Gray |

예:

```
[ 면접 ]
[ D-2 ]
[ 서류 합격 ]
```

---

# 12. Icon

- Simple Line Icon 사용
- 기본 크기 `18~20px`
- KPI Icon은 `22~24px`
- Icon과 Text 사이 `8~10px`

Icon 자체에 너무 많은 색상을 사용하지 않는다.

---

# 13. Border Radius

| 요소 | Radius |
| --- | --- |
| Card | `12px` |
| Button | `8px` |
| Input | `8px` |
| Badge | `6~8px` |
| Modal / Drawer | `12~16px` |

---

# 14. Spacing 기준

기본 단위는 **4px 단위**로 사용한다.

```
4
8
12
16
20
24
32
40
```

주요 기준:

```
Icon ↔ Text       8px
Element 간격     12~16px
Card 내부        20~24px
Card 간격        16~20px
Section 간격     24~32px
```

---

# 15. Todo Drawer

Dashboard의 `오늘의 할 일 → 전체 보기` 선택 시 오른쪽에서 열린다.

```
Width: 약 380~420px
Height: 100vh
Background: White
```

구성:

```
오늘의 할 일

진행률

오늘
내일
이번 주

Todo List

+ 할 일 추가
```

별도 Todo 페이지는 만들지 않는다.

---

# 16. Responsive

### Desktop

기본 개발 기준

```
1440px 이상 최적화
```

### Tablet

- Sidebar 축소 또는 아이콘 형태
- 4개 KPI → 2 × 2

### Mobile

- Sidebar → Hamburger Menu
- 다중 Column → 1 Column
- Card Width → 100%

모바일 완성도보다 Desktop UI를 우선한다.

---

# 17. 개발 시 핵심 원칙

```
1. 동일한 기능은 동일한 UI Component 사용
2. 페이지마다 임의의 색상 추가 금지
3. Card / Button / Input 크기 통일
4. 상태 표현은 Badge 중심
5. Dashboard는 요약 화면
6. 실제 데이터 관리는 각 원본 페이지에서 수행
7. Blue / White 기반의 밝고 깔끔한 분위기 유지
```

---

# 최종 기준

**Theme**

`Light + Blue + White`

**Font**

`Pretendard`

**Layout**

`Sidebar + Header + Main`

**Style**

`Clean SaaS Dashboard`

**핵심 UI 기준**

```
Primary     #3B82F6
Background  #F8FAFC
Card        #FFFFFF
Text        #0F172A
Border      #E2E8F0

Card Radius 12px
Button      40~44px
Body Font   14px
Page Title  26~28px
Sidebar     약 230px
Header      64px
```

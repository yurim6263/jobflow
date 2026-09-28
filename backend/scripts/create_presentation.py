"""Create the editable JobFlow final presentation deck."""

from pathlib import Path

from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.util import Inches, Pt


ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / "docs" / "presentation" / "JobFlow_최종발표.pptx"

WIDE_W = Inches(13.333)
WIDE_H = Inches(7.5)
FONT = "Noto Sans KR"

NAVY = "20263A"
PURPLE = "7569E8"
PURPLE_DARK = "5C51CC"
PURPLE_SOFT = "EFEDFF"
BLUE = "4E8BEF"
BLUE_SOFT = "EAF3FF"
MINT = "4BAE91"
MINT_SOFT = "E8F7F2"
ORANGE = "E5A04B"
ORANGE_SOFT = "FFF3E3"
RED = "D86464"
RED_SOFT = "FDECEC"
BG = "F7F8FC"
WHITE = "FFFFFF"
TEXT = "242A3A"
SECONDARY = "667085"
MUTED = "98A2B3"
BORDER = "E3E6EF"


def rgb(value: str) -> RGBColor:
    return RGBColor.from_string(value)


def set_background(slide, color: str = BG) -> None:
    fill = slide.background.fill
    fill.solid()
    fill.fore_color.rgb = rgb(color)


def text_box(slide, x, y, w, h, text, size=18, color=TEXT, bold=False,
             align=PP_ALIGN.LEFT, valign=MSO_ANCHOR.MIDDLE, font=FONT):
    shape = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    frame = shape.text_frame
    frame.clear()
    frame.word_wrap = True
    frame.margin_left = frame.margin_right = Inches(0.02)
    frame.margin_top = frame.margin_bottom = Inches(0.01)
    frame.vertical_anchor = valign
    paragraph = frame.paragraphs[0]
    paragraph.alignment = align
    paragraph.space_after = Pt(0)
    run = paragraph.add_run()
    run.text = text
    run.font.name = font
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.color.rgb = rgb(color)
    return shape


def box(slide, x, y, w, h, fill=WHITE, line=BORDER, radius=True):
    shape_type = MSO_SHAPE.ROUNDED_RECTANGLE if radius else MSO_SHAPE.RECTANGLE
    shape = slide.shapes.add_shape(shape_type, Inches(x), Inches(y), Inches(w), Inches(h))
    shape.fill.solid()
    shape.fill.fore_color.rgb = rgb(fill)
    shape.line.color.rgb = rgb(line)
    shape.line.width = Pt(1)
    return shape


def circle(slide, x, y, d, fill, text, text_color=WHITE, size=14):
    shape = slide.shapes.add_shape(MSO_SHAPE.OVAL, Inches(x), Inches(y), Inches(d), Inches(d))
    shape.fill.solid()
    shape.fill.fore_color.rgb = rgb(fill)
    shape.line.color.rgb = rgb(fill)
    text_box(slide, x, y, d, d, text, size=size, color=text_color, bold=True, align=PP_ALIGN.CENTER)
    return shape


def pill(slide, x, y, w, text, fill=PURPLE_SOFT, color=PURPLE_DARK):
    box(slide, x, y, w, 0.36, fill=fill, line=fill)
    text_box(slide, x, y, w, 0.36, text, size=10, color=color, bold=True, align=PP_ALIGN.CENTER)


def header(slide, number: int, title: str, kicker: str | None = None):
    text_box(slide, 0.7, 0.32, 2.2, 0.3, "JOBFLOW", size=10, color=PURPLE, bold=True)
    text_box(slide, 11.95, 0.32, 0.65, 0.3, f"{number:02d}", size=10, color=MUTED, bold=True, align=PP_ALIGN.RIGHT)
    if kicker:
        text_box(slide, 0.7, 0.82, 4.0, 0.3, kicker, size=11, color=PURPLE, bold=True)
        title_y = 1.13
    else:
        title_y = 0.88
    text_box(slide, 0.7, title_y, 11.8, 0.65, title, size=27, color=TEXT, bold=True)
    line = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(0.7), Inches(7.13), Inches(11.93), Inches(0.012))
    line.fill.solid(); line.fill.fore_color.rgb = rgb(BORDER); line.line.fill.background()


def add_slide(prs, title, kicker=None):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    set_background(slide)
    header(slide, len(prs.slides), title, kicker)
    return slide


def card(slide, x, y, w, h, title, body="", accent=PURPLE, soft=PURPLE_SOFT, number=None):
    box(slide, x, y, w, h)
    if number is not None:
        circle(slide, x + 0.24, y + 0.24, 0.4, accent, str(number), size=11)
        title_x = x + 0.78
    else:
        marker = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(x + 0.25), Inches(y + 0.27), Inches(0.12), Inches(0.45))
        marker.fill.solid(); marker.fill.fore_color.rgb = rgb(accent); marker.line.fill.background()
        title_x = x + 0.52
    text_box(slide, title_x, y + 0.2, w - (title_x - x) - 0.22, 0.55, title, size=16, bold=True)
    if body:
        text_box(slide, x + 0.25, y + 0.82, w - 0.5, h - 1.02, body, size=11, color=SECONDARY, valign=MSO_ANCHOR.TOP)


def chevron(slide, x, y, w=0.34, h=0.5, color=BORDER):
    shape = slide.shapes.add_shape(MSO_SHAPE.CHEVRON, Inches(x), Inches(y), Inches(w), Inches(h))
    shape.fill.solid(); shape.fill.fore_color.rgb = rgb(color); shape.line.fill.background()


def build() -> None:
    prs = Presentation()
    prs.slide_width = WIDE_W
    prs.slide_height = WIDE_H
    prs.core_properties.title = "JobFlow 최종 발표"
    prs.core_properties.subject = "공고 발견부터 지원 분석까지 연결하는 취업 준비 워크스페이스"
    prs.core_properties.author = "JobFlow"

    # 1. Cover
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    set_background(slide, NAVY)
    circle(slide, 0.8, 0.72, 0.58, PURPLE, "JF", size=13)
    text_box(slide, 1.55, 0.76, 2.2, 0.45, "JOBFLOW", size=14, color=WHITE, bold=True)
    text_box(slide, 0.85, 2.05, 10.8, 0.95, "공고에서 합격까지,\n지원 과정을 하나의 흐름으로", size=34, color=WHITE, bold=True, valign=MSO_ANCHOR.TOP)
    text_box(slide, 0.88, 3.75, 8.8, 0.55, "개인 취업 준비 워크스페이스", size=18, color="B9C0D3")
    for i, (label, color) in enumerate((("수집", BLUE), ("실행", PURPLE), ("회고", MINT), ("분석", ORANGE))):
        pill(slide, 0.88 + i * 1.25, 4.55, 1.0, label, fill=color, color=WHITE)
    text_box(slide, 0.88, 6.65, 5.0, 0.3, "React · FastAPI · Supabase", size=10, color="98A2B3")
    # decorative workflow
    for i, color in enumerate((BLUE, PURPLE, MINT)):
        circle(slide, 9.65 + i * 0.75, 5.45 - i * 0.58, 0.38, color, "", size=1)

    # 2. Problem
    slide = add_slide(prs, "취업 준비 정보의 흩어짐", "PROBLEM")
    labels = (("채용 사이트", "공고"), ("메모", "할 일"), ("파일", "문서"), ("캘린더", "일정"), ("노트", "면접"))
    for i, (source, item) in enumerate(labels):
        x = 0.72 + i * 2.48
        box(slide, x, 2.15, 2.02, 1.35, fill=WHITE)
        text_box(slide, x, 2.42, 2.02, 0.3, source, size=11, color=MUTED, align=PP_ALIGN.CENTER)
        text_box(slide, x, 2.78, 2.02, 0.42, item, size=18, bold=True, align=PP_ALIGN.CENTER)
    text_box(slide, 1.1, 4.35, 11.1, 0.7, "“기록은 많지만, 지금 무엇을 해야 하는지는 알기 어렵다.”", size=24, color=PURPLE_DARK, bold=True, align=PP_ALIGN.CENTER)

    # 3. Development
    slide = add_slide(prs, "기능 중심 서비스의 시작", "DEVELOPMENT")
    stages = (("01", "공고 관리", BLUE, BLUE_SOFT), ("02", "할 일·일정", PURPLE, PURPLE_SOFT), ("03", "문서·면접", MINT, MINT_SOFT), ("04", "분석", ORANGE, ORANGE_SOFT))
    for i, (num, label, accent, soft) in enumerate(stages):
        x = 0.86 + i * 3.02
        circle(slide, x + 0.82, 2.12, 0.62, accent, num, size=11)
        box(slide, x, 2.9, 2.28, 1.1, fill=soft, line=soft)
        text_box(slide, x, 2.9, 2.28, 1.1, label, size=17, bold=True, align=PP_ALIGN.CENTER)
        if i < len(stages) - 1:
            chevron(slide, x + 2.5, 3.2)
    text_box(slide, 0.9, 5.15, 11.5, 0.55, "기능은 늘었지만, 서비스의 중심은 선명하지 않았습니다.", size=21, color=RED, bold=True, align=PP_ALIGN.CENTER)

    # 4. Pivot
    slide = add_slide(prs, "피드백을 통한 방향 전환", "TURNING POINT")
    box(slide, 0.85, 2.05, 5.15, 2.35, fill=RED_SOFT, line=RED_SOFT)
    text_box(slide, 1.18, 2.4, 4.5, 0.95, "“그래서 이 서비스로\n무엇을 하고 싶은가?”", size=25, color=RED, bold=True, align=PP_ALIGN.CENTER)
    chevron(slide, 6.28, 2.95, 0.55, 0.72, PURPLE)
    box(slide, 7.18, 2.05, 5.15, 2.35, fill=PURPLE_SOFT, line=PURPLE_SOFT)
    text_box(slide, 7.5, 2.38, 4.5, 0.95, "모든 기능의 중심을\n‘지원’으로 재정의", size=24, color=PURPLE_DARK, bold=True, align=PP_ALIGN.CENTER)
    text_box(slide, 1.1, 5.35, 11.1, 0.45, "페이지 모음  →  지원별 실행 관리", size=20, color=TEXT, bold=True, align=PP_ALIGN.CENTER)

    # 5. Direction
    slide = add_slide(prs, "하나의 공고, 하나의 지원 프로젝트", "DIRECTION")
    flow = (("공고", BLUE, BLUE_SOFT), ("지원", PURPLE, PURPLE_SOFT), ("준비", MINT, MINT_SOFT), ("회고", ORANGE, ORANGE_SOFT), ("개선", RED, RED_SOFT))
    for i, (label, accent, soft) in enumerate(flow):
        x = 0.72 + i * 2.5
        box(slide, x, 2.22, 2.0, 1.18, fill=soft, line=soft)
        text_box(slide, x, 2.22, 2.0, 1.18, label, size=20, color=accent, bold=True, align=PP_ALIGN.CENTER)
        if i < len(flow) - 1:
            chevron(slide, x + 2.08, 2.55, 0.3, 0.48)
    text_box(slide, 1.0, 4.42, 11.3, 0.65, "수집한 정보가 다음 행동과 다음 지원으로 이어지는 구조", size=23, color=TEXT, bold=True, align=PP_ALIGN.CENTER)
    pill(slide, 4.0, 5.52, 1.45, "연결", fill=PURPLE_SOFT)
    pill(slide, 5.9, 5.52, 1.45, "실행", fill=MINT_SOFT, color=MINT)
    pill(slide, 7.8, 5.52, 1.45, "개선", fill=ORANGE_SOFT, color=ORANGE)

    # 6. Journey
    slide = add_slide(prs, "하나의 흐름을 따르는 사용자 여정", "USER JOURNEY")
    journey = ("URL 수집", "공고 검토", "지원 시작", "문서·할 일", "면접·회고", "지원 분석")
    for i, label in enumerate(journey):
        x = 0.65 + i * 2.08
        circle(slide, x + 0.57, 2.08, 0.58, PURPLE if i == 2 else NAVY, str(i + 1), size=11)
        text_box(slide, x, 2.9, 1.72, 0.55, label, size=14, bold=True, align=PP_ALIGN.CENTER)
        if i < len(journey) - 1:
            chevron(slide, x + 1.76, 2.18, 0.27, 0.42)
    box(slide, 3.86, 4.45, 5.65, 1.05, fill=PURPLE_SOFT, line=PURPLE_SOFT)
    text_box(slide, 3.86, 4.45, 5.65, 1.05, "지원 관리가 모든 데이터의 중심", size=20, color=PURPLE_DARK, bold=True, align=PP_ALIGN.CENTER)

    # 7. Priorities
    slide = add_slide(prs, "개발의 세 가지 핵심 원칙", "PRINCIPLES")
    card(slide, 0.8, 2.0, 3.75, 2.65, "연결", "공고·할 일·문서·면접을\n지원별로 묶습니다.", PURPLE, PURPLE_SOFT, 1)
    card(slide, 4.8, 2.0, 3.75, 2.65, "실행", "준비도보다 중요한\n‘다음 행동’을 보여줍니다.", MINT, MINT_SOFT, 2)
    card(slide, 8.8, 2.0, 3.75, 2.65, "개선", "회고와 분석을\n다음 지원에 재사용합니다.", ORANGE, ORANGE_SOFT, 3)
    text_box(slide, 1.0, 5.45, 11.3, 0.42, "준비도는 합격 가능성이 아니라 등록된 준비 근거의 완성도입니다.", size=15, color=SECONDARY, align=PP_ALIGN.CENTER)

    # 8. Collection
    slide = add_slide(prs, "지원 프로젝트의 시작점, 공고", "CORE 01")
    items = (("URL", "입력"), ("HTML", "구조 분석"), ("OCR", "이미지 분석"), ("검토", "사용자 확인"), ("지원", "준비 시작"))
    colors = (BLUE, PURPLE, MINT, ORANGE, RED)
    for i, ((top, bottom), accent) in enumerate(zip(items, colors)):
        x = 0.72 + i * 2.48
        box(slide, x, 2.15, 2.0, 1.65)
        circle(slide, x + 0.73, 2.42, 0.54, accent, str(i + 1), size=11)
        text_box(slide, x, 3.02, 2.0, 0.28, top, size=14, bold=True, align=PP_ALIGN.CENTER)
        text_box(slide, x, 3.34, 2.0, 0.25, bottom, size=10, color=SECONDARY, align=PP_ALIGN.CENTER)
    text_box(slide, 1.0, 4.78, 11.3, 0.65, "자동 추출은 보조하고, 최종 저장은 사용자가 검토합니다.", size=21, color=TEXT, bold=True, align=PP_ALIGN.CENTER)

    # 9. Workspace
    slide = add_slide(prs, "실행의 중심, 지원 상세", "CORE 02")
    box(slide, 0.85, 1.9, 7.35, 4.65, fill=WHITE)
    pill(slide, 1.2, 2.2, 1.0, "면접 단계", fill=PURPLE_SOFT)
    text_box(slide, 1.2, 2.72, 5.8, 0.52, "데이터포지 · MLOps 시스템 개발자", size=21, bold=True)
    text_box(slide, 1.2, 3.35, 2.8, 0.34, "준비도 80%", size=16, color=PURPLE_DARK, bold=True)
    bar_bg = box(slide, 1.2, 3.82, 5.85, 0.18, fill=BORDER, line=BORDER)
    bar = box(slide, 1.2, 3.82, 4.68, 0.18, fill=PURPLE, line=PURPLE)
    box(slide, 1.2, 4.42, 5.85, 1.15, fill=ORANGE_SOFT, line=ORANGE_SOFT)
    text_box(slide, 1.45, 4.56, 5.3, 0.25, "다음 행동", size=10, color=ORANGE, bold=True)
    text_box(slide, 1.45, 4.9, 5.3, 0.35, "예상 질문 최종 점검", size=16, bold=True)
    card(slide, 8.55, 1.9, 3.9, 1.2, "할 일", "완료 2 / 전체 4", MINT, MINT_SOFT)
    card(slide, 8.55, 3.28, 3.9, 1.2, "지원 문서", "연결 문서 1개", BLUE, BLUE_SOFT)
    card(slide, 8.55, 4.66, 3.9, 1.2, "면접", "예정 면접 1개", PURPLE, PURPLE_SOFT)

    # 10. Evidence
    slide = add_slide(prs, "경험 기록의 재사용", "CORE 03")
    card(slide, 0.8, 2.0, 3.65, 2.65, "경력 근거", "프로젝트 · 기술 · 활동\n자격증 · 수상", BLUE, BLUE_SOFT)
    chevron(slide, 4.65, 2.95, 0.38, 0.58, PURPLE)
    card(slide, 5.16, 2.0, 3.65, 2.65, "지원 문서", "실제 근거 연결\nAI 초안·첨삭", PURPLE, PURPLE_SOFT)
    chevron(slide, 9.02, 2.95, 0.38, 0.58, MINT)
    card(slide, 9.52, 2.0, 3.0, 2.65, "면접 회고", "약점·개선점\n다음 지원에 재사용", MINT, MINT_SOFT)
    text_box(slide, 1.0, 5.35, 11.3, 0.45, "기록의 목적은 보관이 아니라 재사용입니다.", size=22, color=TEXT, bold=True, align=PP_ALIGN.CENTER)

    # 11. Analytics
    slide = add_slide(prs, "행동으로 이어지는 분석", "CORE 04")
    metrics = (("서류 진행률", "70%", BLUE), ("면접 도달률", "40%", PURPLE), ("최종 합격률", "20%", MINT), ("평균 결과", "18일", ORANGE))
    for i, (label, value, accent) in enumerate(metrics):
        x = 0.75 + i * 3.1
        box(slide, x, 1.9, 2.78, 1.4)
        text_box(slide, x + 0.25, 2.12, 2.28, 0.25, label, size=10, color=SECONDARY)
        text_box(slide, x + 0.25, 2.48, 2.28, 0.48, value, size=25, color=accent, bold=True)
    card(slide, 0.75, 3.75, 3.75, 1.65, "지원 현황", "단계와 결과 분포", BLUE, BLUE_SOFT)
    card(slide, 4.78, 3.75, 3.75, 1.65, "전환 흐름", "이탈 구간 확인", PURPLE, PURPLE_SOFT)
    card(slide, 8.8, 3.75, 3.75, 1.65, "바로 이어갈 행동", "관련 화면으로 이동", ORANGE, ORANGE_SOFT)

    # 12. Architecture
    slide = add_slide(prs, "단순한 흐름을 위한 역할 분리", "ARCHITECTURE")
    layers = (("React", "화면 · 사용자 입력", BLUE, BLUE_SOFT), ("FastAPI", "검증 · 비즈니스 규칙", PURPLE, PURPLE_SOFT), ("Supabase", "DB · Auth · Storage", MINT, MINT_SOFT))
    for i, (title, body, accent, soft) in enumerate(layers):
        x = 0.85 + i * 4.15
        box(slide, x, 2.05, 3.55, 2.05, fill=soft, line=soft)
        text_box(slide, x, 2.45, 3.55, 0.45, title, size=22, color=accent, bold=True, align=PP_ALIGN.CENTER)
        text_box(slide, x, 3.08, 3.55, 0.35, body, size=12, color=SECONDARY, align=PP_ALIGN.CENTER)
        if i < 2:
            chevron(slide, x + 3.72, 2.8, 0.3, 0.52)
    pill(slide, 2.22, 5.0, 2.25, "TanStack Query", fill=BLUE_SOFT, color=BLUE)
    pill(slide, 5.54, 5.0, 2.25, "Pydantic", fill=PURPLE_SOFT, color=PURPLE_DARK)
    pill(slide, 8.86, 5.0, 2.25, "RLS", fill=MINT_SOFT, color=MINT)

    # 13. Code flow
    slide = add_slide(prs, "지원 준비 시작 요청 처리 흐름", "CODE FLOW")
    code_flow = (("JobDetailPage", "버튼 클릭"), ("api.js", "POST 요청"), ("Router", "입력 검증"), ("Service", "지원 생성"), ("DB", "저장·이력"), ("UI", "화면 갱신"))
    for i, (title, body) in enumerate(code_flow):
        x = 0.55 + i * 2.12
        box(slide, x, 2.15, 1.75, 1.55, fill=WHITE)
        text_box(slide, x, 2.48, 1.75, 0.34, title, size=13, bold=True, align=PP_ALIGN.CENTER)
        text_box(slide, x, 2.92, 1.75, 0.3, body, size=9, color=SECONDARY, align=PP_ALIGN.CENTER)
        if i < len(code_flow) - 1:
            chevron(slide, x + 1.82, 2.7, 0.23, 0.4)
    box(slide, 2.65, 4.65, 8.0, 0.92, fill=PURPLE_SOFT, line=PURPLE_SOFT)
    text_box(slide, 2.65, 4.65, 8.0, 0.92, "Router는 요청, Service는 규칙, DB는 원본을 담당", size=18, color=PURPLE_DARK, bold=True, align=PP_ALIGN.CENTER)

    # 14. Data model
    slide = add_slide(prs, "페이지를 넘어선 데이터 연결", "DATA MODEL")
    box(slide, 4.72, 2.0, 3.9, 1.05, fill=PURPLE, line=PURPLE)
    text_box(slide, 4.72, 2.0, 3.9, 1.05, "지원 관리", size=19, color=WHITE, bold=True, align=PP_ALIGN.CENTER)
    children = (("공고", 0.8, BLUE), ("할 일", 3.35, MINT), ("문서", 5.9, PURPLE), ("면접", 8.45, ORANGE), ("단계 이력", 11.0, RED))
    for label, x, accent in children:
        line = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(x + 0.95), Inches(3.05), Inches(0.025), Inches(0.75))
        line.fill.solid(); line.fill.fore_color.rgb = rgb(BORDER); line.line.fill.background()
        box(slide, x, 3.8, 1.95, 1.0, fill=WHITE)
        text_box(slide, x, 3.8, 1.95, 1.0, label, size=13, color=accent, bold=True, align=PP_ALIGN.CENTER)
    text_box(slide, 1.0, 5.55, 11.3, 0.4, "모든 사용자 데이터는 Supabase RLS로 소유권을 확인합니다.", size=15, color=SECONDARY, align=PP_ALIGN.CENTER)

    # 15. Demo
    slide = add_slide(prs, "하나의 지원 이야기로 구성한 시연", "LIVE DEMO")
    demo = ("URL 수집", "공고 저장", "지원 시작", "할 일·문서", "면접·회고", "지원 분석")
    for i, label in enumerate(demo):
        row = 0 if i < 3 else 1
        col = i if i < 3 else i - 3
        x = 0.92 + col * 4.12
        y = 1.9 + row * 2.15
        box(slide, x, y, 3.55, 1.45, fill=WHITE)
        circle(slide, x + 0.25, y + 0.42, 0.58, PURPLE if i == 2 else NAVY, str(i + 1), size=11)
        text_box(slide, x + 1.02, y + 0.35, 2.2, 0.72, label, size=17, bold=True)
    text_box(slide, 1.0, 6.05, 11.3, 0.35, "기능별 설명보다 데이터가 이어지는 장면을 보여줍니다.", size=15, color=PURPLE_DARK, bold=True, align=PP_ALIGN.CENTER)

    # 16. Benefits
    slide = add_slide(prs, "관리를 넘어선 사용자의 확신", "VALUE")
    values = (("놓치지 않기", "마감·후속 작업", RED, RED_SOFT), ("헤매지 않기", "지금 할 한 가지", PURPLE, PURPLE_SOFT), ("다시 쓰기", "경력·문서·회고", MINT, MINT_SOFT), ("돌아보기", "지원 흐름·병목", ORANGE, ORANGE_SOFT))
    for i, (title, body, accent, soft) in enumerate(values):
        x = 0.72 + i * 3.12
        box(slide, x, 2.05, 2.75, 2.5, fill=soft, line=soft)
        circle(slide, x + 1.04, 2.4, 0.66, accent, str(i + 1), size=12)
        text_box(slide, x, 3.25, 2.75, 0.4, title, size=17, color=accent, bold=True, align=PP_ALIGN.CENTER)
        text_box(slide, x, 3.78, 2.75, 0.3, body, size=11, color=SECONDARY, align=PP_ALIGN.CENTER)
    text_box(slide, 1.0, 5.45, 11.3, 0.45, "저장한 정보를 실제 지원 행동으로 바꿉니다.", size=22, color=TEXT, bold=True, align=PP_ALIGN.CENTER)

    # 17. Closing
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    set_background(slide, NAVY)
    pill(slide, 0.88, 0.72, 1.35, "JOBFLOW", fill=PURPLE, color=WHITE)
    text_box(slide, 0.88, 2.0, 11.5, 0.7, "공고를 저장하는 서비스에서", size=23, color="B9C0D3", bold=True, align=PP_ALIGN.CENTER)
    text_box(slide, 0.88, 2.78, 11.5, 0.9, "지원 과정을 연결하는 서비스로", size=34, color=WHITE, bold=True, align=PP_ALIGN.CENTER)
    box(slide, 3.2, 4.35, 6.95, 0.95, fill=PURPLE, line=PURPLE)
    text_box(slide, 3.2, 4.35, 6.95, 0.95, "기록 → 실행 → 회고 → 개선", size=21, color=WHITE, bold=True, align=PP_ALIGN.CENTER)
    text_box(slide, 0.88, 6.35, 11.5, 0.35, "감사합니다", size=14, color="98A2B3", align=PP_ALIGN.CENTER)

    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    prs.save(OUTPUT)
    print(f"created={OUTPUT}")
    print(f"slides={len(prs.slides)}")


if __name__ == "__main__":
    build()

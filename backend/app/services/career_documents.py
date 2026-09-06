"""경력 데이터를 편집 가능한 Word와 AI 전달용 Markdown 문서로 변환합니다."""

from datetime import date
from io import BytesIO
from typing import Any

from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

from app.services.career_pdf import ACTIVITY_TYPES, LABELS, PROFICIENCY

GROUPS = (
    ("educations", "education_ids"), ("experiences", "experience_ids"),
    ("projects", "project_ids"), ("activities", "activity_ids"),
    ("skills", "skill_ids"), ("certifications", "certification_ids"),
    ("awards", "award_ids"),
)


def selected_data(data: dict, options: dict) -> dict:
    result = {"profile": data.get("profile") or {}}
    for group, option_key in GROUPS:
        selected = set(options.get(option_key, []))
        result[group] = [item for item in data.get(group, []) if str(item["id"]) in selected]
    return result


def _period(item: dict, start="start_date", end="end_date") -> str:
    finish = "현재" if item.get("is_current") else item.get(end)
    return " ~ ".join(str(value) for value in (item.get(start), finish) if value)


def _lines(value: Any) -> list[str]:
    return [line.strip().lstrip("-• ") for line in str(value or "").splitlines() if line.strip()]


def make_markdown(data: dict, options: dict) -> str:
    selected = selected_data(data, options); profile = selected["profile"]
    fields = set(options.get("profile_fields", []))
    result = [f'# {profile.get("full_name") or "이름 미입력"}']
    basics = []
    for key, label in (("target_role", "희망 직무"), ("birth_date", "생년월일"), ("phone", "휴대전화"), ("email", "이메일")):
        if key in fields and profile.get(key): basics.append(f'- {label}: {profile[key]}')
    address = " ".join(str(profile[key]) for key in ("address", "address_detail") if key in fields and profile.get(key))
    if address: basics.append(f'- 거주지: {address}')
    for key, label in (("github_url", "GitHub"), ("linkedin_url", "LinkedIn"), ("portfolio_url", "포트폴리오")):
        if key in fields and profile.get(key): basics.append(f'- {label}: {profile[key]}')
    if basics: result.extend(["", *basics])

    def section(title, items):
        if items: result.extend(["", f"## {title}", "", *items])

    section("학력", [f'### {x.get("school_name", "")}\n- 전공·학위: {" · ".join(v for v in (x.get("major"), x.get("degree")) if v)}\n- 기간: {_period(x)}' for x in selected["educations"]])
    exp_fields = set(options.get("experience_fields", [])); experiences = []
    for x in selected["experiences"]:
        block = [f'### {x.get("company_name", "")} — {x.get("position", "")}', f'- 기간: {_period(x)}']
        for field, label in (("responsibilities", "담당 업무"), ("achievements", "주요 성과")):
            if field in exp_fields and x.get(field): block.extend([f'- {label}:', *[f'  - {line}' for line in _lines(x[field])]])
        experiences.append("\n".join(block))
    section("경력", experiences)
    project_fields = set(options.get("project_fields", [])); projects = []
    for x in selected["projects"]:
        block = [f'### {x.get("name", "")}', f'- 담당 역할: {x.get("role") or ""}', f'- 기간: {_period(x)}']
        if "description" in project_fields and x.get("description"): block.append(f'- 설명: {x["description"]}')
        if "technologies" in project_fields and x.get("technologies"): block.append(f'- 사용 기술: {", ".join(x["technologies"])}')
        if "achievements" in project_fields and x.get("achievements"): block.extend(['- 주요 성과:', *[f'  - {line}' for line in _lines(x["achievements"]) ]])
        projects.append("\n".join(block))
    section("프로젝트", projects)
    activity_fields = set(options.get("activity_fields", [])); activities = []
    for x in selected["activities"]:
        block = [f'### {x.get("name", "")}', f'- 구분: {ACTIVITY_TYPES.get(x.get("activity_type"), "기타")}', f'- 주관 기관: {x.get("organizer") or ""}', f'- 기간: {_period(x)}']
        if x.get("role"): block.append(f'- 참여 역할: {x["role"]}')
        if "description" in activity_fields and x.get("description"): block.append(f'- 주요 내용: {x["description"]}')
        if "achievements" in activity_fields and x.get("achievements"): block.extend(['- 주요 성과:', *[f'  - {line}' for line in _lines(x["achievements"]) ]])
        activities.append("\n".join(block))
    section("교육·활동", activities)
    section("보유 기술", [f'- {x.get("name", "")}: {PROFICIENCY.get(x.get("proficiency"), "")}{f", {x["months_experience"]}개월" if x.get("months_experience") else ""}' for x in selected["skills"]])
    section("자격증", [f'- {x.get("name", "")} · {x.get("issuer") or ""} · {x.get("acquired_date") or ""}' for x in selected["certifications"]])
    section("수상", [f'- {x.get("title", "")} · {x.get("issuer") or ""} · {x.get("awarded_date") or ""}{f"\n  - {x["description"]}" if x.get("description") else ""}' for x in selected["awards"]])
    return "\n".join(result).strip() + "\n"


def _set_cell_shading(cell, color: str) -> None:
    shading = OxmlElement("w:shd"); shading.set(qn("w:fill"), color); cell._tc.get_or_add_tcPr().append(shading)


def render_docx(data: dict, options: dict, photo_bytes: bytes | None = None) -> bytes:
    selected = selected_data(data, options); profile = selected["profile"]; template = options.get("template", "basic")
    colors = {"basic": ("16324F", "FFFFFF"), "modern": ("2563EB", "EFF6FF"), "bright": ("0F766E", "F0FDFA")}
    accent, header_fill = colors[template]
    document = Document(); section = document.sections[0]
    section.top_margin = section.bottom_margin = Cm(1.5); section.left_margin = section.right_margin = Cm(1.6)
    styles = document.styles
    styles["Normal"].font.name = "맑은 고딕"; styles["Normal"]._element.rPr.rFonts.set(qn("w:eastAsia"), "맑은 고딕"); styles["Normal"].font.size = Pt(9.5)
    table = document.add_table(rows=1, cols=2); table.autofit = False; table.columns[0].width = Cm(14); table.columns[1].width = Cm(3)
    left, right = table.rows[0].cells; _set_cell_shading(left, header_fill); _set_cell_shading(right, header_fill)
    title = left.paragraphs[0]; run = title.add_run(profile.get("full_name") or "이름 미입력"); run.bold = True; run.font.size = Pt(24); run.font.color.rgb = RGBColor.from_string(accent)
    fields = set(options.get("profile_fields", []))
    if "target_role" in fields and profile.get("target_role"): left.add_paragraph(profile["target_role"]).runs[0].bold = True
    contact = []
    for key in ("phone", "email"):
        if key in fields and profile.get(key): contact.append(str(profile[key]))
    address = " ".join(str(profile[key]) for key in ("address", "address_detail") if key in fields and profile.get(key))
    if address: contact.append(address)
    if contact: left.add_paragraph(" · ".join(contact))
    links = [str(profile[key]) for key in ("github_url", "linkedin_url", "portfolio_url") if key in fields and profile.get(key)]
    if links: left.add_paragraph("\n".join(links))
    if "photo" in fields and photo_bytes:
        right.paragraphs[0].alignment = WD_ALIGN_PARAGRAPH.RIGHT
        right.paragraphs[0].add_run().add_picture(BytesIO(photo_bytes), width=Cm(3), height=Cm(4))

    def heading(text):
        paragraph = document.add_paragraph(); paragraph.paragraph_format.space_before = Pt(12); paragraph.paragraph_format.space_after = Pt(5); paragraph.paragraph_format.keep_with_next = True
        run = paragraph.add_run(text); run.bold = True; run.font.size = Pt(13); run.font.color.rgb = RGBColor.from_string(accent)
        border = OxmlElement("w:pBdr"); bottom = OxmlElement("w:bottom"); bottom.set(qn("w:val"), "single"); bottom.set(qn("w:color"), accent); bottom.set(qn("w:sz"), "6"); border.append(bottom); paragraph._p.get_or_add_pPr().append(border)

    def item_title(title, meta=""):
        paragraph = document.add_paragraph(); paragraph.paragraph_format.space_before = Pt(6); paragraph.paragraph_format.keep_together = True
        run = paragraph.add_run(title); run.bold = True
        if meta: paragraph.add_run(f"    {meta}").font.color.rgb = RGBColor(100, 116, 139)

    def bullets(value):
        for line in _lines(value): document.add_paragraph(line, style="List Bullet").paragraph_format.keep_together = True

    if selected["educations"]:
        heading("학력")
        for x in selected["educations"]: item_title(x.get("school_name", ""), " · ".join(v for v in (x.get("major"), x.get("degree"), _period(x)) if v))
    if selected["experiences"]:
        heading("경력")
        for x in selected["experiences"]:
            item_title(x.get("company_name", ""), " · ".join(v for v in (x.get("position"), _period(x)) if v))
            if "responsibilities" in options.get("experience_fields", []): bullets(x.get("responsibilities"))
            if "achievements" in options.get("experience_fields", []): bullets(x.get("achievements"))
    if selected["projects"]:
        heading("프로젝트")
        for x in selected["projects"]:
            item_title(x.get("name", ""), _period(x)); document.add_paragraph(x.get("role") or "")
            if "description" in options.get("project_fields", []) and x.get("description"): document.add_paragraph(x["description"])
            if "technologies" in options.get("project_fields", []) and x.get("technologies"): document.add_paragraph("사용 기술: " + ", ".join(x["technologies"]))
            if "achievements" in options.get("project_fields", []): bullets(x.get("achievements"))
    if selected["activities"]:
        heading("교육·활동")
        for x in selected["activities"]:
            item_title(x.get("name", ""), " · ".join(v for v in (ACTIVITY_TYPES.get(x.get("activity_type")), x.get("organizer"), _period(x)) if v))
            if "description" in options.get("activity_fields", []) and x.get("description"): document.add_paragraph(x["description"])
            if "achievements" in options.get("activity_fields", []): bullets(x.get("achievements"))
    if selected["skills"]:
        heading("보유 기술"); document.add_paragraph("   ·   ".join(f'{x.get("name", "")} ({PROFICIENCY.get(x.get("proficiency"), "")})' for x in selected["skills"]))
    if selected["certifications"]:
        heading("자격증")
        for x in selected["certifications"]: item_title(x.get("name", ""), " · ".join(str(v) for v in (x.get("issuer"), x.get("acquired_date")) if v))
    if selected["awards"]:
        heading("수상")
        for x in selected["awards"]:
            item_title(x.get("title", ""), " · ".join(str(v) for v in (x.get("issuer"), x.get("awarded_date")) if v))
            if x.get("description"): document.add_paragraph(x["description"])
    output = BytesIO(); document.save(output); return output.getvalue()


def document_filename(profile: dict | None, document_type: str, extension: str) -> str:
    name = (profile or {}).get("full_name") or "JobFlow"
    return f"{name}_{LABELS[document_type]}_{date.today():%Y%m%d}.{extension}"

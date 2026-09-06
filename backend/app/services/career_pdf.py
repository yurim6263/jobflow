"""경력 데이터를 일반적인 A4 이력서·경력기술서 PDF로 렌더링합니다."""

import base64
from datetime import date
from html import escape
from typing import Any

from playwright.sync_api import sync_playwright

LABELS = {"summary": "요약 이력서", "detailed": "상세 경력기술서", "integrated": "통합 이력서"}
PROFICIENCY = {"beginner": "입문", "basic": "기초", "practical": "실무 활용", "advanced": "고급"}
ACTIVITY_TYPES = {"education": "교육", "academy": "아카데미", "bootcamp": "부트캠프", "hackathon": "해커톤", "seminar": "세미나", "other": "기타"}


def e(value: Any) -> str:
    return escape(str(value or ""))


def period(item: dict, start="start_date", end="end_date") -> str:
    finish = "현재" if item.get("is_current") else item.get(end)
    return " ~ ".join(e(x) for x in (item.get(start), finish) if x)


def lines(value: Any) -> str:
    if not value: return ""
    parts = [x.strip().lstrip("-• ") for x in str(value).splitlines() if x.strip()]
    return "<ul>" + "".join(f"<li>{e(x)}</li>" for x in parts) + "</ul>"


def section(title: str, body: str) -> str:
    return f'<section><h2>{e(title)}</h2>{body}</section>' if body else ""


def skill_label(item: dict) -> str:
    duration = f" · {item['months_experience']}개월" if item.get("months_experience") else ""
    return f'<span><b>{e(item.get("name"))}</b> · {e(PROFICIENCY.get(item.get("proficiency"), ""))}{duration}</span>'


def make_html(data: dict, options: dict, photo_bytes: bytes | None = None) -> str:
    profile = data.get("profile") or {}; dtype = options["document_type"]
    template = options.get("template", "basic")
    template_styles = {
        "basic": "",
        "modern": "header{padding:14px;background:#eff6ff;border-radius:8px;border-bottom-color:#2563eb}h2{color:#1d4ed8;border-bottom-color:#93c5fd}",
        "bright": "header{padding:14px;background:#f0fdfa;border-radius:8px;border-bottom-color:#2dd4bf}h1{color:#0f766e}h2{color:#0f766e;border-bottom-color:#99f6e4}.role,.tags,a{color:#0d9488}",
    }[template]
    # Explicit mapping avoids irregular plurals.
    groups = {
        "experiences": [x for x in data.get("experiences", []) if str(x["id"]) in set(options.get("experience_ids", []))],
        "projects": [x for x in data.get("projects", []) if str(x["id"]) in set(options.get("project_ids", []))],
        "educations": [x for x in data.get("educations", []) if str(x["id"]) in set(options.get("education_ids", []))],
        "activities": [x for x in data.get("activities", []) if str(x["id"]) in set(options.get("activity_ids", []))],
        "certifications": [x for x in data.get("certifications", []) if str(x["id"]) in set(options.get("certification_ids", []))],
        "awards": [x for x in data.get("awards", []) if str(x["id"]) in set(options.get("award_ids", []))],
        "skills": [x for x in data.get("skills", []) if str(x["id"]) in set(options.get("skill_ids", []))],
    }
    fields = set(options.get("profile_fields", [])); exp_fields = set(options.get("experience_fields", [])); project_fields = set(options.get("project_fields", [])); activity_fields = set(options.get("activity_fields", []))
    contact = []
    for key, label in (("birth_date","생년월일"),("phone","연락처"),("email","이메일")):
        if key in fields and profile.get(key): contact.append(f'<span><b>{label}</b> {e(profile[key])}</span>')
    address_parts = []
    if "address" in fields and profile.get("address"):
        address_parts.append(profile["address"])
    if "address_detail" in fields and profile.get("address_detail"):
        address_parts.append(profile["address_detail"])
    if address_parts:
        contact.append(f'<span class="contact__address"><b>거주지</b> {" ".join(e(part) for part in address_parts)}</span>')
    links = []
    for key, label in (("github_url","GitHub"),("linkedin_url","LinkedIn"),("portfolio_url","Portfolio")):
        if key in fields and profile.get(key): links.append(f'<a href="{e(profile[key])}">{label}: {e(profile[key])}</a>')
    photo = ""
    if "photo" in fields and photo_bytes:
        mime = profile.get("photo_mime_type") or "image/jpeg"; src = base64.b64encode(photo_bytes).decode()
        photo = f'<img class="photo" src="data:{e(mime)};base64,{src}">'
    experience_html = "".join(f'''<article><div class="row"><h3>{e(x.get("company_name"))} <small>{e(x.get("position"))}</small></h3><time>{period(x)}</time></div>{lines(x.get("responsibilities")) if "responsibilities" in exp_fields else ""}{('<h4>주요 성과</h4>'+lines(x.get("achievements"))) if "achievements" in exp_fields and x.get("achievements") else ""}</article>''' for x in groups["experiences"])
    project_html = "".join(f'''<article><div class="row"><div><h3>{e(x.get("name"))}</h3>{f'<p class="project-role">{e(x.get("role"))}</p>' if x.get("role") else ""}</div><time>{period(x)}</time></div>{f'<p>{e(x.get("description"))}</p>' if "description" in project_fields and x.get("description") else ""}{('<p class="tags">'+" · ".join(e(t) for t in x.get("technologies", []))+"</p>") if "technologies" in project_fields and x.get("technologies") else ""}{('<h4>주요 성과</h4>'+lines(x.get("achievements"))) if "achievements" in project_fields and x.get("achievements") else ""}</article>''' for x in groups["projects"])
    education_html = "".join(f'<article><div class="row"><h3>{e(x.get("school_name"))} <small>{e(x.get("major"))} {e(x.get("degree"))}</small></h3><time>{period(x)}</time></div></article>' for x in groups["educations"])
    activity_html = "".join(f'''<article><div class="row"><div><h3>{e(x.get("name"))}</h3><p class="project-role">{" · ".join(e(value) for value in (ACTIVITY_TYPES.get(x.get("activity_type")), x.get("organizer"), x.get("role")) if value)}</p></div><time>{period(x)}</time></div>{f'<p>{e(x.get("description"))}</p>' if "description" in activity_fields and x.get("description") else ""}{('<h4>주요 성과</h4>'+lines(x.get("achievements"))) if "achievements" in activity_fields and x.get("achievements") else ""}</article>''' for x in groups["activities"])
    cert_html = "".join(f'<article class="compact"><b>{e(x.get("name"))}</b><span>{e(x.get("issuer"))} · {e(x.get("acquired_date"))}</span></article>' for x in groups["certifications"])
    award_html = "".join(f'<article class="compact"><b>{e(x.get("title"))}</b><span>{e(x.get("issuer"))} · {e(x.get("awarded_date"))}</span></article>' for x in groups["awards"])
    skill_html = '<div class="skills">'+"".join(skill_label(x) for x in groups["skills"])+"</div>" if groups["skills"] else ""
    body = section("학력", education_html)+section("경력", experience_html)+section("프로젝트", project_html)+section("교육·활동", activity_html)+section("보유 기술", skill_html)+section("자격증", cert_html)+section("수상", award_html)
    return f'''<!doctype html><html lang="ko"><head><meta charset="utf-8"><style>
    @page{{size:A4;margin:15mm 16mm}}*{{box-sizing:border-box}}body{{margin:0;color:#1f2937;font-family:"Malgun Gothic","Noto Sans KR",sans-serif;font-size:10.5pt;line-height:1.55}}header{{display:grid;grid-template-columns:1fr auto;gap:18px;padding-bottom:16px;border-bottom:2px solid #1e3a5f}}h1{{margin:0;color:#0f172a;font-size:25pt;letter-spacing:-1px}}.role{{margin:4px 0 10px;color:#315b87;font-size:12pt;font-weight:700}}.contact{{display:flex;flex-wrap:wrap;gap:4px 16px;color:#475569;font-size:9pt}}.contact b{{color:#334155}}.contact__address{{flex-basis:100%}}.links{{display:grid;margin-top:6px;font-size:8.5pt}}a{{color:#315b87;text-decoration:none}}.photo{{width:30mm;height:40mm;object-fit:cover;border:1px solid #d1d5db}}section{{margin-top:20px;break-inside:avoid-page;page-break-inside:avoid}}h2{{margin:0 0 10px;padding-bottom:6px;border-bottom:1px solid #64748b;color:#16324f;font-size:13pt;break-after:avoid-page;page-break-after:avoid}}article{{padding:10px 0;break-inside:avoid-page;page-break-inside:avoid}}section>article:first-of-type{{break-before:avoid-page;page-break-before:avoid}}.row{{display:flex;justify-content:space-between;gap:12px}}h3{{margin:0;font-size:10.5pt}}h3 small{{margin-left:8px;color:#475569;font-size:9pt;font-weight:500}}.project-role{{margin:2px 0 0;color:#475569;font-size:9pt}}time{{color:#64748b;font-size:8.5pt;white-space:nowrap}}h4{{margin:7px 0 2px;font-size:9pt}}p{{margin:5px 0;white-space:pre-wrap}}ul{{margin:5px 0;padding-left:18px}}li{{margin:2px 0}}.tags{{color:#315b87;font-size:9pt}}.compact{{display:flex;justify-content:space-between;border-bottom:1px solid #eef2f7}}.compact span{{color:#64748b}}.skills{{display:flex;flex-wrap:wrap;gap:7px;break-inside:avoid-page;page-break-inside:avoid}}.skills span{{padding:6px 10px;border:1px solid #cbd5e1;border-radius:4px;font-size:9pt}}
    {template_styles}</style></head><body><header><div><h1>{e(profile.get("full_name") or "JobFlow 사용자")}</h1>{f'<div class="role">{e(profile.get("target_role"))}</div>' if "target_role" in fields and profile.get("target_role") else ""}<div class="contact">{"".join(contact)}</div><div class="links">{"".join(links)}</div></div>{photo}</header>{body}</body></html>'''


def render_pdf(html: str) -> bytes:
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True)
        page = browser.new_page()
        page.set_content(html, wait_until="load")
        pdf = page.pdf(format="A4", print_background=True, prefer_css_page_size=True)
        browser.close()
        return pdf


def filename(profile: dict | None, document_type: str) -> str:
    name = (profile or {}).get("full_name") or "JobFlow"
    return f"{name}_{LABELS[document_type]}_{date.today():%Y%m%d}.pdf"

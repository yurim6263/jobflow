"""외부 공고 URL을 안전하게 요청하고 JSON-LD·HTML에서 Jobs 필드를 규칙 기반으로 추출합니다."""

import ipaddress
import json
import re
import socket
from datetime import date
from typing import Any
from urllib.parse import urljoin, urlsplit

import httpx
from bs4 import BeautifulSoup
from fastapi import HTTPException

from app.services.job_image_ai import JobImageAiAnalyzer
from app.services.job_image_ocr import JobImageOcrAnalyzer

MAX_HTML_BYTES = 2_000_000
MAX_REDIRECTS = 5
SKILLS = [
    "JavaScript", "TypeScript", "React", "Next.js", "Vue", "Angular", "HTML", "CSS",
    "Python", "Java", "Kotlin", "Spring", "Node.js", "FastAPI", "Django", "Flask",
    "C", "C++", "C#", ".NET", "Go", "Rust", "PHP", "Ruby", "Swift", "Flutter",
    "SQL", "MySQL", "PostgreSQL", "MongoDB", "Redis", "AWS", "GCP", "Azure",
    "Docker", "Kubernetes", "Git", "Linux", "Figma", "TensorFlow", "PyTorch",
]


class JobUrlAnalyzer:
    def analyze(self, url: str) -> dict[str, Any]:
        final_url, html = self._fetch(url)
        soup = BeautifulSoup(html, "html.parser")
        postings = self._find_job_postings(soup)
        positions = [self._from_posting(posting, soup, final_url) for posting in postings] if postings else [self._from_html(soup, final_url)]
        image_analysis = None
        try:
            image_analysis = JobImageOcrAnalyzer().analyze(final_url)
        except (httpx.HTTPError, OSError, ValueError, RuntimeError):
            image_analysis = None
        ai_analysis = None
        ai_error = None
        ai_rejected_reason = None
        if image_analysis:
            source_metadata = image_analysis.get("source_metadata") or {}
            ocr_details = image_analysis.get("position_details") or []
            if source_metadata.get("provider") == "posco":
                base = positions[0]
                active_dates = re.findall(r"\d{4}-\d{2}-\d{2}", source_metadata.get("active_date", ""))
                recruitment_type = source_metadata.get("recruitment_type", "")
                positions = [{
                    **base,
                    "source_name": "POSCO 채용",
                    "external_id": source_metadata.get("posting_id"),
                    "company_name": source_metadata.get("company_name") or "포스코",
                    "position": source_metadata.get("title") or "모집 직무 확인 필요",
                    "experience_level": "신입" if "신입" in recruitment_type else base.get("experience_level"),
                    "description": "이미지형 공고입니다. 아래 원본 공고 이미지에서 모집 직무와 지원 자격을 확인해주세요.",
                    "required_skills": [],
                    "preferred_skills": [],
                    "deadline": active_dates[-1] if active_dates else base.get("deadline"),
                    "analysis_warnings": ["POSCO 공식 데이터로 기본 정보를 가져왔습니다. 세부 내용은 원본 공고 이미지를 확인해주세요."],
                }]
            official_context = {
                **source_metadata,
                "page_company_name": positions[0].get("company_name"),
                "page_title": positions[0].get("position"),
                "page_deadline": positions[0].get("deadline"),
                "detected_position_rows": [detail.get("position") for detail in ocr_details if detail.get("position")],
            }
            try:
                ai_analysis = JobImageAiAnalyzer().analyze(
                    image_analysis["image_urls"][0],
                    image_analysis.get("ocr_text") or "",
                    official_context,
                )
            except (httpx.HTTPError, OSError, ValueError, KeyError, StopIteration, json.JSONDecodeError) as error:
                ai_error = type(error).__name__

            if ai_analysis and len(ocr_details) > 1 and len(ai_analysis.get("positions") or []) < len(ocr_details):
                ai_rejected_reason = (
                    f"AI가 {len(ocr_details)}개 모집 행 중 {len(ai_analysis.get('positions') or [])}개만 반환했습니다."
                )

            if ai_analysis and ai_analysis.get("positions") and not ai_rejected_reason:
                base = positions[0]
                positions = []
                official_company = source_metadata.get("company_name") or base.get("company_name")
                official_deadline = base.get("deadline") or ai_analysis.get("deadline")
                for detail in ai_analysis["positions"]:
                    warnings = [
                        *(base.get("analysis_warnings") or []),
                        "이미지형 공고를 AI로 분석했습니다. 저장 전에 원본 이미지와 비교해주세요.",
                    ]
                    if detail.get("confidence", 0) < 0.65:
                        warnings.append(f"'{detail['position']}' 직무의 AI 분석 신뢰도가 낮습니다.")
                    positions.append({
                        **base,
                        "position": detail["position"],
                        "location": detail.get("location") or base.get("location"),
                        "company_name": official_company or ai_analysis.get("company_name") or "회사명 확인 필요",
                        "employment_type": detail.get("employment_type") or base.get("employment_type"),
                        "experience_level": detail.get("experience_level") or base.get("experience_level"),
                        "description": detail.get("description") or None,
                        "required_skills": detail.get("required_skills") or [],
                        "preferred_skills": detail.get("preferred_skills") or [],
                        "deadline": official_deadline,
                        "analysis_warnings": warnings,
                    })
            else:
                details = ocr_details
                if details and source_metadata.get("provider") != "posco":
                    base = positions[0]
                    positions = []
                    for detail in details:
                        description = detail.get("description") or None
                        required, preferred = self._skills(description or "")
                        positions.append({
                            **base,
                            "position": detail["position"],
                            "location": detail.get("location") or base.get("location"),
                            "description": description,
                            "required_skills": required,
                            "preferred_skills": preferred,
                        })
            for position in positions:
                position["analysis_warnings"] = list(dict.fromkeys([
                    *(position.get("analysis_warnings") or []),
                    *([] if ai_analysis and ai_analysis.get("positions") and not ai_rejected_reason else [
                        "이미지형 공고를 OCR로 분석했습니다. 직무와 근무조건을 원본 공고와 비교해주세요."
                    ]),
                    *(["AI 이미지 분석을 사용할 수 없어 OCR 분석 결과를 표시했습니다."] if ai_error else []),
                    *([f"{ai_rejected_reason} 누락 방지를 위해 OCR 표 분석 결과를 표시했습니다."] if ai_rejected_reason else []),
                ]))
        candidate = {**positions[0], "positions": positions}
        candidate["analysis_warnings"] = list(dict.fromkeys(warning for position in positions for warning in position.get("analysis_warnings", [])))
        candidate["raw_data"] = {
            "structured_data_found": bool(postings), "position_count": len(positions),
            "page_title": soup.title.get_text(" ", strip=True)[:500] if soup.title else None,
            **(image_analysis or {}),
            "ai_analysis_used": bool(ai_analysis and ai_analysis.get("positions") and not ai_rejected_reason),
            "ai_analysis": ai_analysis or {},
            "ai_analysis_error": ai_error,
            "ai_analysis_rejected_reason": ai_rejected_reason,
        }
        return candidate

    def _fetch(self, url: str) -> tuple[str, str]:
        current = url
        headers = {"User-Agent": "JobFlow/1.0 personal job organizer (+URL import)"}
        with httpx.Client(timeout=httpx.Timeout(12.0), follow_redirects=False, headers=headers) as client:
            for _ in range(MAX_REDIRECTS + 1):
                self._validate_public_url(current)
                try:
                    with client.stream("GET", current) as response:
                        if response.status_code in (301, 302, 303, 307, 308):
                            location = response.headers.get("location")
                            if not location:
                                raise HTTPException(status_code=422, detail="이동할 주소가 없는 리다이렉트 응답입니다.")
                            current = urljoin(current, location)
                            continue
                        if response.status_code >= 400:
                            raise HTTPException(status_code=422, detail=f"공고 페이지를 불러오지 못했습니다. (HTTP {response.status_code})")
                        content_type = response.headers.get("content-type", "").lower()
                        if "html" not in content_type and "text/" not in content_type:
                            raise HTTPException(status_code=422, detail="HTML 웹페이지만 분석할 수 있습니다.")
                        chunks, size = [], 0
                        for chunk in response.iter_bytes():
                            size += len(chunk)
                            if size > MAX_HTML_BYTES:
                                raise HTTPException(status_code=422, detail="페이지 용량이 너무 커서 분석할 수 없습니다.")
                            chunks.append(chunk)
                        encoding = response.encoding or "utf-8"
                        return str(response.url), b"".join(chunks).decode(encoding, errors="replace")
                except HTTPException:
                    raise
                except (httpx.HTTPError, OSError) as error:
                    raise HTTPException(status_code=422, detail="공고 페이지에 연결할 수 없습니다.") from error
        raise HTTPException(status_code=422, detail="리다이렉트 횟수가 너무 많습니다.")

    @staticmethod
    def _validate_public_url(url: str) -> None:
        parsed = urlsplit(url)
        if parsed.scheme not in ("http", "https") or not parsed.hostname or parsed.username or parsed.password:
            raise HTTPException(status_code=400, detail="공개된 http 또는 https URL을 입력해주세요.")
        try:
            port = parsed.port or (443 if parsed.scheme == "https" else 80)
            addresses = socket.getaddrinfo(parsed.hostname, port, type=socket.SOCK_STREAM)
        except (OSError, ValueError) as error:
            raise HTTPException(status_code=422, detail="URL의 서버 주소를 확인할 수 없습니다.") from error
        for address in addresses:
            if not ipaddress.ip_address(address[4][0]).is_global:
                raise HTTPException(status_code=400, detail="내부 네트워크 주소는 분석할 수 없습니다.")

    @staticmethod
    def _find_job_postings(soup: BeautifulSoup) -> list[dict[str, Any]]:
        results = []
        def walk(value):
            if isinstance(value, dict):
                kind = value.get("@type")
                if kind == "JobPosting" or isinstance(kind, list) and "JobPosting" in kind:
                    results.append(value)
                for child in value.values():
                    walk(child)
            elif isinstance(value, list):
                for child in value:
                    walk(child)
        for script in soup.find_all("script", type="application/ld+json"):
            try:
                walk(json.loads(script.string or script.get_text()))
            except (json.JSONDecodeError, TypeError):
                continue
        unique = []
        for item in results:
            key = (str((item.get("hiringOrganization") or {}).get("name")), str(item.get("title")))
            if key not in [(str((value.get("hiringOrganization") or {}).get("name")), str(value.get("title"))) for value in unique]:
                unique.append(item)
        return unique

    @classmethod
    def _find_job_posting(cls, soup: BeautifulSoup) -> dict[str, Any] | None:
        items = cls._find_job_postings(soup)
        return items[0] if items else None

    def _from_posting(self, item: dict[str, Any], soup: BeautifulSoup, url: str) -> dict[str, Any]:
        organization = item.get("hiringOrganization") or {}
        location_text = self._location_from_posting(item.get("jobLocation")) or self._location_from_html(soup)
        description = self._clean_html(str(item.get("description") or ""))
        required, preferred = self._skills(description)
        deadline = self._date(item.get("validThrough"))
        warnings = []
        if not deadline: warnings.append("마감일을 자동으로 찾지 못했습니다.")
        return self._candidate(
            url=url, source_name=self._source_name(url, soup), company=str(organization.get("name") or ""),
            position=str(item.get("title") or ""), location=location_text,
            employment=self._normalize_employment(item.get("employmentType"), description), experience=self._text(item.get("experienceRequirements")),
            description=description, required=required, preferred=preferred, deadline=deadline, warnings=warnings,
            external_id=self._identifier(item.get("identifier")),
        )

    def _from_html(self, soup: BeautifulSoup, url: str) -> dict[str, Any]:
        for element in soup(["script", "style", "nav", "footer", "noscript", "svg"]): element.decompose()
        title = self._meta(soup, "property", "og:title") or (soup.title.get_text(" ", strip=True) if soup.title else "")
        site_name = self._meta(soup, "property", "og:site_name") or urlsplit(url).hostname.removeprefix("www.")
        main = soup.find("main") or soup.find("article") or soup.body
        text = re.sub(r"\n{3,}", "\n\n", main.get_text("\n", strip=True) if main else "")[:10_000]
        required, preferred = self._skills(text)
        warnings = ["구조화된 채용공고 정보가 없어 페이지 텍스트를 기준으로 분석했습니다.", "회사명과 직무명을 확인해주세요."]
        return self._candidate(url=url, source_name=site_name, company=site_name, position=title or "직무명 확인 필요",
                               location=self._location_from_html(soup), description=text,
                               required=required, preferred=preferred, warnings=warnings)

    @classmethod
    def _location_from_posting(cls, value: Any) -> str:
        """Build a display value from one or more Schema.org job locations."""
        locations = value if isinstance(value, list) else [value]
        results: list[str] = []
        for location in locations:
            if isinstance(location, str):
                address_text = location.strip()
            elif isinstance(location, dict):
                address = location.get("address", location)
                if isinstance(address, str):
                    address_text = address.strip()
                elif isinstance(address, dict):
                    parts = [
                        cls._text(address.get("addressCountry")),
                        cls._text(address.get("addressRegion")),
                        cls._text(address.get("addressLocality")),
                        cls._text(address.get("streetAddress")),
                    ]
                    address_text = " ".join(part.strip() for part in parts if part.strip())
                else:
                    address_text = ""
            else:
                address_text = ""
            if address_text and address_text not in results:
                results.append(address_text)
        return " / ".join(results)

    @staticmethod
    def _location_from_html(soup: BeautifulSoup) -> str:
        """Fall back to the visible text following JobKorea's workplace label."""
        label = "\uadfc\ubb34\uc9c0\uc8fc\uc18c"
        values = [re.sub(r"\s+", " ", value).strip() for value in soup.stripped_strings]
        for index, value in enumerate(values):
            if label not in value:
                continue
            inline = value.split(label, 1)[1].strip(" :")
            if inline:
                return re.sub(r"\s*\uc9c0\ub3c4\ubcf4\uae30\s*$", "", inline).strip()
            for candidate in values[index + 1:index + 5]:
                if candidate and candidate not in {"\uc9c0\ub3c4\ubcf4\uae30", "\uadfc\ubb34\uc9c0", "\uc8fc\uc18c"}:
                    return re.sub(r"\s*\uc9c0\ub3c4\ubcf4\uae30\s*$", "", candidate).strip()
        return ""

    def _candidate(self, *, url: str, source_name: str, company: str, position: str,
                   location: str = "", employment: str = "", experience: str = "", description: str = "",
                   required=None, preferred=None, deadline=None, warnings=None, external_id=None) -> dict[str, Any]:
        warnings = list(warnings or [])
        if not company.strip(): company = source_name or "회사명 확인 필요"; warnings.append("회사명을 자동으로 찾지 못했습니다.")
        if not position.strip(): position = "직무명 확인 필요"; warnings.append("직무명을 자동으로 찾지 못했습니다.")
        return {"source_type": "url", "source_name": source_name[:100], "source_url": url, "external_id": external_id,
                "company_name": company.strip()[:100], "position": position.strip()[:100], "location": location.strip()[:100] or None,
                "employment_type": (employment or "")[:50] or None, "experience_level": experience[:50] or None,
                "description": description[:10_000] or None, "required_skills": required or [], "preferred_skills": preferred or [],
                "deadline": deadline,
                "analysis_warnings": list(dict.fromkeys(warnings))}

    @staticmethod
    def _skills(text: str) -> tuple[list[str], list[str]]:
        found = [skill for skill in SKILLS if re.search(rf"(?<![A-Za-z0-9]){re.escape(skill)}(?![A-Za-z0-9])", text, re.I)]
        preferred_text = ""
        match = re.search(r"(?:우대사항|우대 조건|preferred)(.*)", text, re.I | re.S)
        if match: preferred_text = match.group(1)[:3000]
        preferred = [skill for skill in found if re.search(rf"(?<![A-Za-z0-9]){re.escape(skill)}(?![A-Za-z0-9])", preferred_text, re.I)]
        return [skill for skill in found if skill not in preferred], preferred

    @staticmethod
    def _clean_html(value: str) -> str: return BeautifulSoup(value, "html.parser").get_text("\n", strip=True)[:10_000]
    @staticmethod
    def _meta(soup, attribute, value):
        tag = soup.find("meta", attrs={attribute: value}); return tag.get("content", "").strip() if tag else ""
    @staticmethod
    def _source_name(url, soup): return JobUrlAnalyzer._meta(soup, "property", "og:site_name") or urlsplit(url).hostname.removeprefix("www.")
    @staticmethod
    def _text(value): return ", ".join(map(str, value)) if isinstance(value, list) else str(value or "")
    @staticmethod
    def _date(value):
        try: return date.fromisoformat(str(value)[:10]).isoformat() if value else None
        except ValueError: return None
    @staticmethod
    def _identifier(value):
        if isinstance(value, dict): return str(value.get("value") or value.get("name") or "")[:500] or None
        return str(value)[:500] if value else None

    @staticmethod
    def _normalize_employment(value, text: str = "") -> str | None:
        original = " ".join(map(str, value)) if isinstance(value, list) else str(value or "")
        combined = f"{original} {text[:2000]}".lower()
        mappings = [
            (("정규직", "permanent", "regular employee"), "정규직"),
            (("계약직", "contractor", "contract employee", "fixed term"), "계약직"),
            (("인턴", "internship", "intern"), "인턴"),
            (("프리랜서", "freelance"), "프리랜서"),
            (("파견직", "dispatch", "temporary agency"), "파견직"),
        ]
        for words, normalized in mappings:
            if any(word in combined for word in words):
                return normalized
        return None

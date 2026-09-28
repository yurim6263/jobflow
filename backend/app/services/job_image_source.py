"""허용된 채용 사이트에서 상세 이미지를 내려받아 OCR 입력을 준비합니다."""

import json
import re
import tempfile
import threading
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urljoin, urlsplit

import httpx
from bs4 import BeautifulSoup
from PIL import Image

MAX_IMAGE_BYTES = 15_000_000
MIN_DETAIL_WIDTH = 700
MIN_DETAIL_HEIGHT = 900


class JobImageSourceAnalyzer:
    _ocr = None
    _lock = threading.Lock()

    def analyze(self, url: str) -> dict[str, Any] | None:
        source_metadata = None
        image_url = self._find_jobkorea_detail_image(url)
        if not image_url:
            source_metadata, image_url = self._find_posco_detail_image(url)
        if not image_url:
            return None

        image_bytes, suffix = self._download_image(image_url)
        with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as file:
            file.write(image_bytes)
            image_path = Path(file.name)
        try:
            width, height = self._image_size(image_path)
            if width < MIN_DETAIL_WIDTH or height < MIN_DETAIL_HEIGHT:
                return None
            try:
                lines = self._recognize(image_path)
            except (ImportError, OSError, RuntimeError, ValueError):
                if not source_metadata:
                    raise
                lines = []
            position_details = (
                self._table_positions(lines)
                or self._four_column_positions(lines)
                or self._career_path_positions(lines)
            )
            result = {
                "image_type": True,
                "image_urls": [image_url],
                "image_width": width,
                "image_height": height,
                "ocr_text": "\n".join(line["text"] for line in lines)[:20_000],
                "ocr_line_count": len(lines),
                "ocr_available": bool(lines),
                "position_candidates": [item["position"] for item in position_details],
                "position_details": position_details,
            }
            if source_metadata:
                result["source_metadata"] = source_metadata
            return result
        finally:
            image_path.unlink(missing_ok=True)

    @staticmethod
    def _jobkorea_id(url: str) -> str | None:
        parsed = urlsplit(url)
        if not JobImageSourceAnalyzer._is_jobkorea_host(parsed.hostname):
            return None
        match = re.search(r"/GI_Read/(\d+)", parsed.path, re.I)
        if match:
            return match.group(1)
        values = parse_qs(parsed.query)
        value = (values.get("Gno") or values.get("gno") or [None])[0]
        return value if value and value.isdigit() else None

    def _find_jobkorea_detail_image(self, url: str) -> str | None:
        job_id = self._jobkorea_id(url)
        if not job_id:
            return None
        iframe_url = f"https://www.jobkorea.co.kr/Recruit/GI_Read_Comt_Ifrm?Gno={job_id}&isHiringCenter=false&hideMapView=false"
        html = self._get(iframe_url, MAX_IMAGE_BYTES).decode("utf-8", errors="replace")
        candidates = [
            urljoin(iframe_url, source)
            for image in BeautifulSoup(html, "html.parser").find_all("img")
            if (source := image.get("src") or image.get("data-src"))
        ]
        return next(
            (item for item in candidates if "file" in (urlsplit(item).hostname or "").lower()),
            candidates[0] if candidates else None,
        )

    @staticmethod
    def _posco_id(url: str) -> str | None:
        parsed = urlsplit(url)
        if not JobImageSourceAnalyzer._is_posco_host(parsed.hostname):
            return None
        value = (parse_qs(parsed.query).get("id") or [None])[0]
        return value if value and value.isdigit() else None

    def _find_posco_detail_image(self, url: str) -> tuple[dict[str, Any] | None, str | None]:
        posting_id = self._posco_id(url)
        if not posting_id:
            return None, None
        api_url = "https://recruit.posco.com/h22a01-recruit/H22A1000/find" f"?HR_AFTC_MRG_ADOP_NTIC_ID={posting_id}"
        data = self._get_json(api_url, referer=url)
        image = BeautifulSoup(str(data.get("DOC_CONT") or ""), "html.parser").find("img", src=True)
        metadata = {
            "provider": "posco",
            "posting_id": posting_id,
            "company_name": str(data.get("COMPANY_NAME") or "").strip(),
            "title": str(data.get("HR_AFTC_MRG_ADOP_NTIC_SUJX") or "").strip(),
            "active_date": str(data.get("ACTIVE_DATE") or "").strip(),
            "recruitment_type": str(data.get("HR_AFTC_MRG_ADOP_CLTA_TP_TP_NM") or "").strip(),
        }
        return metadata, urljoin(api_url, image["src"]) if image else None

    def _download_image(self, url: str) -> tuple[bytes, str]:
        content = self._get(url, MAX_IMAGE_BYTES)
        suffix = Path(urlsplit(url).path).suffix.lower()
        return content, suffix if suffix in {".png", ".jpg", ".jpeg", ".webp"} else ".png"

    @staticmethod
    def _get(url: str, max_bytes: int) -> bytes:
        parsed = urlsplit(url)
        if parsed.scheme != "https" or not (
            JobImageSourceAnalyzer._is_jobkorea_host(parsed.hostname)
            or JobImageSourceAnalyzer._is_posco_host(parsed.hostname)
        ):
            raise ValueError("허용되지 않은 상세공고 이미지 주소입니다.")
        referer = "https://recruit.posco.com/" if JobImageSourceAnalyzer._is_posco_host(parsed.hostname) else "https://www.jobkorea.co.kr/"
        headers = {"User-Agent": "Mozilla/5.0 JobFlow/1.0", "Referer": referer}
        with httpx.Client(timeout=30, follow_redirects=True, headers=headers) as client:
            response = client.get(url)
            response.raise_for_status()
            if len(response.content) > max_bytes:
                raise ValueError("상세공고 이미지 용량이 너무 큽니다.")
            return response.content

    @staticmethod
    def _get_json(url: str, referer: str) -> dict[str, Any]:
        parsed = urlsplit(url)
        if parsed.scheme != "https" or not JobImageSourceAnalyzer._is_posco_host(parsed.hostname):
            raise ValueError("허용되지 않은 POSCO 채용공고 API 주소입니다.")
        headers = {"User-Agent": "Mozilla/5.0 JobFlow/1.0", "Referer": referer, "AJAX": "true"}
        with httpx.Client(timeout=30, follow_redirects=True, headers=headers) as client:
            response = client.get(url)
            response.raise_for_status()
            if len(response.content) > MAX_IMAGE_BYTES:
                raise ValueError("POSCO 채용공고 응답 용량이 너무 큽니다.")
            return json.loads(response.content.decode("utf-8"))

    @staticmethod
    def _is_jobkorea_host(hostname: str | None) -> bool:
        host = (hostname or "").lower().rstrip(".")
        return host == "jobkorea.co.kr" or host.endswith(".jobkorea.co.kr")

    @staticmethod
    def _is_posco_host(hostname: str | None) -> bool:
        return (hostname or "").lower().rstrip(".") == "recruit.posco.com"

    @staticmethod
    def _image_size(path: Path) -> tuple[int, int]:
        with Image.open(path) as image:
            image.verify()
        with Image.open(path) as image:
            return image.size

    @classmethod
    def _engine(cls):
        if cls._ocr is None:
            with cls._lock:
                if cls._ocr is None:
                    from paddleocr import PaddleOCR

                    cls._ocr = PaddleOCR(
                        lang="korean",
                        use_doc_orientation_classify=False,
                        use_doc_unwarping=False,
                        use_textline_orientation=False,
                    )
        return cls._ocr

    @classmethod
    def _recognize(cls, path: Path) -> list[dict[str, Any]]:
        result = cls._engine().predict(str(path))[0].json.get("res", {})
        lines = []
        for text, box, score in zip(
            result.get("rec_texts", []),
            result.get("rec_boxes", []),
            result.get("rec_scores", []),
            strict=False,
        ):
            cleaned = re.sub(r"\s+", " ", str(text)).strip()
            if cleaned and float(score) >= 0.72:
                lines.append({"text": cleaned, "box": [int(value) for value in box], "score": float(score)})
        return lines

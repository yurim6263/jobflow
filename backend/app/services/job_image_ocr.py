"""잡코리아 이미지형 상세공고를 찾아 로컬 OCR로 텍스트와 직무 후보를 추출합니다."""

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


class JobImageOcrAnalyzer:
    _ocr = None
    _lock = threading.Lock()

    def analyze(self, url: str) -> dict[str, Any] | None:
        image_url = self._find_jobkorea_detail_image(url)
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
            lines = self._recognize(image_path)
            text = "\n".join(line["text"] for line in lines)
            position_details = self._table_positions(lines) or self._career_path_positions(lines)
            return {
                "image_type": True,
                "image_urls": [image_url],
                "image_width": width,
                "image_height": height,
                "ocr_text": text[:20_000],
                "ocr_line_count": len(lines),
                "position_candidates": [item["position"] for item in position_details],
                "position_details": position_details,
            }
        finally:
            image_path.unlink(missing_ok=True)

    @staticmethod
    def _jobkorea_id(url: str) -> str | None:
        parsed = urlsplit(url)
        if not JobImageOcrAnalyzer._is_jobkorea_host(parsed.hostname):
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
        soup = BeautifulSoup(html, "html.parser")
        candidates = []
        for image in soup.find_all("img"):
            source = image.get("src") or image.get("data-src")
            if source:
                candidates.append(urljoin(iframe_url, source))
        return next((item for item in candidates if "file" in urlsplit(item).hostname.lower()), candidates[0] if candidates else None)

    def _download_image(self, url: str) -> tuple[bytes, str]:
        content = self._get(url, MAX_IMAGE_BYTES)
        suffix = Path(urlsplit(url).path).suffix.lower()
        if suffix not in {".png", ".jpg", ".jpeg", ".webp"}:
            suffix = ".png"
        return content, suffix

    @staticmethod
    def _get(url: str, max_bytes: int) -> bytes:
        parsed = urlsplit(url)
        if parsed.scheme != "https" or not JobImageOcrAnalyzer._is_jobkorea_host(parsed.hostname):
            raise ValueError("허용되지 않은 상세공고 이미지 주소입니다.")
        headers = {"User-Agent": "Mozilla/5.0 JobFlow/1.0", "Referer": "https://www.jobkorea.co.kr/"}
        with httpx.Client(timeout=30, follow_redirects=True, headers=headers) as client:
            response = client.get(url)
            response.raise_for_status()
            if len(response.content) > max_bytes:
                raise ValueError("상세공고 이미지 용량이 너무 큽니다.")
            return response.content

    @staticmethod
    def _is_jobkorea_host(hostname: str | None) -> bool:
        host = (hostname or "").lower().rstrip(".")
        return host == "jobkorea.co.kr" or host.endswith(".jobkorea.co.kr")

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
            result.get("rec_texts", []), result.get("rec_boxes", []), result.get("rec_scores", []), strict=False
        ):
            cleaned = re.sub(r"\s+", " ", str(text)).strip()
            if cleaned and float(score) >= 0.72:
                lines.append({"text": cleaned, "box": [int(value) for value in box], "score": float(score)})
        return lines

    @staticmethod
    def _position_candidates(lines: list[dict[str, Any]]) -> list[str]:
        headers = JobImageOcrAnalyzer._table_headers(lines)
        if not headers:
            return []
        header = headers["모집분야"]
        left, top, right, _ = header["box"]
        candidates = []
        excluded = {"모집분야", "필수사항", "우대사항", "채용규모", "근무지", "지원자격", "전형절차"}
        for line in lines:
            text = line["text"].strip("·*-※ ")
            x1, y1, x2, _ = line["box"]
            # A merged group label is usually placed farther left than the actual role rows.
            if y1 <= top or y1 > top + 1100 or x1 < left - 15 or x2 > right + 35:
                continue
            if not text or text in excluded or text.startswith("※") or len(text) > 30 or re.search(r"\d", text):
                continue
            if text not in candidates:
                candidates.append(text)
        return candidates[:30]

    @staticmethod
    def _table_headers(lines: list[dict[str, Any]]) -> dict[str, dict[str, Any]] | None:
        names = ("모집분야", "필수사항", "우대사항", "채용규모", "근무지")
        role_headers = [line for line in lines if line["text"].replace(" ", "") == "모집분야"]
        for role_header in role_headers:
            role_y = (role_header["box"][1] + role_header["box"][3]) / 2
            headers = {"모집분야": role_header}
            for name in names[1:]:
                headers[name] = next((
                    line for line in lines
                    if name in line["text"].replace(" ", "")
                    and abs(((line["box"][1] + line["box"][3]) / 2) - role_y) <= 35
                ), None)
            if all(headers.values()):
                return headers
        return None

    @classmethod
    def _table_positions(cls, lines: list[dict[str, Any]]) -> list[dict[str, Any]]:
        """Reconstruct role-specific cells from a five-column recruitment table."""
        role_lines = cls._position_candidates(lines)
        if not role_lines:
            return []

        header_names = ("모집분야", "필수사항", "우대사항", "채용규모", "근무지")
        headers = cls._table_headers(lines)
        if not headers:
            return [{"position": position, "location": None, "description": None} for position in role_lines]

        centers = {
            name: (header["box"][0] + header["box"][2]) / 2
            for name, header in headers.items()
        }
        ordered_columns = list(header_names)
        boundaries = [
            (centers[ordered_columns[index]] + centers[ordered_columns[index + 1]]) / 2
            for index in range(len(ordered_columns) - 1)
        ]
        header_top = headers["모집분야"]["box"][1]
        role_entries = []
        for position in role_lines:
            line = next(
                item for item in lines
                if item["text"].strip("·*-※ ") == position
                and item["box"][1] > header_top
            )
            role_entries.append({"position": position, "line": line, "center_y": (line["box"][1] + line["box"][3]) / 2})
        role_entries.sort(key=lambda item: item["center_y"])

        footnote = next((
            line for line in lines
            if line["box"][1] > header_top and line["text"].lstrip().startswith("※")
        ), None)
        table_bottom = min(header_top + 1100, footnote["box"][1] if footnote else header_top + 1100)
        results = []
        for index, role in enumerate(role_entries):
            previous_y = role_entries[index - 1]["center_y"] if index else headers["모집분야"]["box"][3]
            next_y = role_entries[index + 1]["center_y"] if index + 1 < len(role_entries) else table_bottom
            row_top = (previous_y + role["center_y"]) / 2
            row_bottom = (role["center_y"] + next_y) / 2
            cells = {name: [] for name in ordered_columns[1:]}
            for line in lines:
                text = line["text"].strip()
                x1, y1, x2, y2 = line["box"]
                center_x, center_y = (x1 + x2) / 2, (y1 + y2) / 2
                if not row_top <= center_y < row_bottom or text == role["line"]["text"]:
                    continue
                if any(name in text.replace(" ", "") for name in header_names):
                    continue
                column_index = next((i for i, boundary in enumerate(boundaries) if center_x < boundary), len(boundaries))
                column = ordered_columns[column_index]
                if column in cells:
                    cells[column].append((y1, x1, cls._clean_cell_text(text)))
            values = {
                name: [text for _, _, text in sorted(items) if text]
                for name, items in cells.items()
            }
            location = cls._join_location(values["근무지"])
            description = cls._job_description(values)
            results.append({
                "position": role["position"],
                "location": location or None,
                "description": description or None,
            })
        return results

    @classmethod
    def _career_path_positions(cls, lines: list[dict[str, Any]]) -> list[dict[str, Any]]:
        """Extract roles from a simple two-column ``직무 | 직무소개`` table.

        Some image-based postings describe several possible career paths instead
        of using JobFlow's original five-column recruitment table.  OCR reads the
        contents correctly, but without this layout fallback they look like one
        combined posting.
        """
        normalized = lambda value: re.sub(r"\s+", "", value).lower()
        role_headers = [line for line in lines if normalized(line["text"]) == "직무"]
        header_pair = None
        for role_header in role_headers:
            role_y = (role_header["box"][1] + role_header["box"][3]) / 2
            description_header = next((
                line for line in lines
                if "직무소개" in normalized(line["text"])
                and line["box"][0] > role_header["box"][0]
                and abs(((line["box"][1] + line["box"][3]) / 2) - role_y) <= 40
            ), None)
            if description_header:
                header_pair = (role_header, description_header)
                break
        if not header_pair:
            return []

        role_header, description_header = header_pair
        header_bottom = max(role_header["box"][3], description_header["box"][3])
        boundary = (
            (role_header["box"][0] + role_header["box"][2]) / 2
            + (description_header["box"][0] + description_header["box"][2]) / 2
        ) / 2
        stop_markers = ("공통지원자격", "지원자격", "전형절차", "접수방법")
        stop_lines = [
            line for line in lines
            if line["box"][1] > header_bottom
            and any(marker in normalized(line["text"]) for marker in stop_markers)
        ]
        table_bottom = min((line["box"][1] for line in stop_lines), default=header_bottom + 1800)

        excluded = {"직무", "직무소개", "모집분야"}
        role_entries = []
        for line in lines:
            text = re.sub(r"\s+", " ", line["text"]).strip(" •*-·")
            x1, y1, x2, y2 = line["box"]
            center_x, center_y = (x1 + x2) / 2, (y1 + y2) / 2
            compact = normalized(text)
            if not header_bottom < center_y < table_bottom or center_x >= boundary:
                continue
            if not text or compact in excluded or len(text) > 30 or text.startswith(("※", "*", "-", "•")):
                continue
            # Long sentences can cross the left column after OCR merges them.
            if (
                re.search(r"[.!?。]|합니다|입니다", text)
                or (compact.endswith("직무") and len(compact) >= 8)
                or x2 - x1 > max(220, boundary - x1)
            ):
                continue
            if compact not in {normalized(item["position"]) for item in role_entries}:
                role_entries.append({"position": text, "line": line, "center_y": center_y})
        role_entries.sort(key=lambda item: item["center_y"])
        if len(role_entries) < 2:
            return []

        results = []
        for index, role in enumerate(role_entries):
            previous_y = role_entries[index - 1]["center_y"] if index else header_bottom
            next_y = role_entries[index + 1]["center_y"] if index + 1 < len(role_entries) else table_bottom
            row_top = (previous_y + role["center_y"]) / 2
            row_bottom = (role["center_y"] + next_y) / 2
            descriptions = []
            for line in lines:
                text = cls._clean_cell_text(line["text"])
                x1, y1, x2, y2 = line["box"]
                center_x, center_y = (x1 + x2) / 2, (y1 + y2) / 2
                compact_text = normalized(text)
                is_wrapped_description = compact_text.endswith("직무") and len(compact_text) >= 8
                if row_top <= center_y < row_bottom and (center_x >= boundary or is_wrapped_description) and text:
                    if "직무소개" not in normalized(text):
                        descriptions.append((y1, x1, text))
            contents = [text for _, _, text in sorted(descriptions)]
            description = "[직무소개]\n" + "\n".join(f"- {item}" for item in contents) if contents else None
            results.append({"position": role["position"], "location": None, "description": description})
        return results

    @staticmethod
    def _clean_cell_text(value: str) -> str:
        return re.sub(r"\s+", " ", value).strip(" ·*-※")

    @staticmethod
    def _join_location(values: list[str]) -> str:
        location = "".join(values).replace(" ", "")
        location = re.sub(r"/{2,}", "/", location).strip("/")
        return location

    @staticmethod
    def _job_description(values: dict[str, list[str]]) -> str:
        sections = []
        for column in ("필수사항", "우대사항", "채용규모"):
            contents = [item for item in values[column] if item and item != "-"]
            if contents:
                sections.append(f"[{column}]\n" + "\n".join(f"- {item}" for item in contents))
        return "\n\n".join(sections)

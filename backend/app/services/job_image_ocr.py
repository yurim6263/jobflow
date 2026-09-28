"""OCR 좌표에서 채용공고 표의 직무별 내용을 복원합니다."""

import re
from typing import Any

from app.services.job_image_source import JobImageSourceAnalyzer


class JobImageOcrAnalyzer(JobImageSourceAnalyzer):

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

    @classmethod
    def _four_column_positions(cls, lines: list[dict[str, Any]]) -> list[dict[str, Any]]:
        """Extract rows from ``직무 | 수행 업무 | 필수 자격 | 근무지`` image tables."""
        normalized = lambda value: re.sub(r"[\s|]", "", value)
        header_names = ("직무", "수행업무", "필수자격", "근무지")
        headers = {
            name: next((line for line in lines if normalized(line["text"]) == name), None)
            for name in header_names
        }
        if not all(headers.values()):
            return []

        header_bottom = max(header["box"][3] for header in headers.values())
        stop_line = next((
            line for line in lines
            if line["box"][1] > header_bottom
            and normalized(line["text"]) in {"유의사항", "전형절차", "기타사항"}
        ), None)
        table_bottom = stop_line["box"][1] if stop_line else header_bottom + 6000
        role_right = headers["직무"]["box"][2] + 35
        fragments = [
            line for line in lines
            if line["box"][1] > header_bottom
            and line["box"][3] < table_bottom
            and line["box"][2] <= role_right
            and not line["text"].lstrip().startswith(("·", "•", "|"))
        ]
        fragments.sort(key=lambda line: (line["box"][1], line["box"][0]))
        groups: list[list[dict[str, Any]]] = []
        for line in fragments:
            previous_bottom = max((item["box"][3] for item in groups[-1]), default=-1000) if groups else -1000
            if groups and line["box"][1] - previous_bottom <= 35:
                groups[-1].append(line)
            else:
                groups.append([line])
        if len(groups) < 2:
            return []

        roles = []
        for group in groups:
            name = re.sub(r"\s+", " ", " ".join(item["text"].strip() for item in group)).strip()
            name = name.replace("( ", "(").replace(" )", ")")
            roles.append({
                "position": name[:100],
                "center_y": sum((item["box"][1] + item["box"][3]) / 2 for item in group) / len(group),
                "lines": group,
            })

        centers = {name: (header["box"][0] + header["box"][2]) / 2 for name, header in headers.items()}
        boundaries = [
            (centers[header_names[index]] + centers[header_names[index + 1]]) / 2
            for index in range(len(header_names) - 1)
        ]
        role_line_ids = {id(line) for role in roles for line in role["lines"]}
        results = []
        for index, role in enumerate(roles):
            previous_y = roles[index - 1]["center_y"] if index else header_bottom
            next_y = roles[index + 1]["center_y"] if index + 1 < len(roles) else table_bottom
            row_top = (previous_y + role["center_y"]) / 2
            row_bottom = (role["center_y"] + next_y) / 2
            cells = {name: [] for name in header_names[1:]}
            for line in lines:
                if id(line) in role_line_ids:
                    continue
                text = cls._clean_cell_text(line["text"])
                x1, y1, x2, y2 = line["box"]
                center_x, center_y = (x1 + x2) / 2, (y1 + y2) / 2
                if not text or not row_top <= center_y < row_bottom:
                    continue
                column_index = next((i for i, boundary in enumerate(boundaries) if center_x < boundary), len(boundaries))
                column = header_names[column_index]
                if column in cells:
                    cells[column].append((y1, x1, text))
            values = {name: [text for _, _, text in sorted(items)] for name, items in cells.items()}
            sections = []
            for name in ("수행업무", "필수자격"):
                if values[name]:
                    sections.append(f"[{name}]\n" + "\n".join(f"- {item}" for item in values[name]))
            results.append({
                "position": role["position"],
                "location": cls._join_location(values["근무지"]) or None,
                "description": "\n\n".join(sections) or None,
            })
        return results

    @staticmethod
    def _clean_cell_text(value: str) -> str:
        return re.sub(r"\s+", " ", value).strip(" ·*-※")

    @staticmethod
    def _join_location(values: list[str]) -> str:
        locations = []
        for value in values:
            for location in value.replace(" ", "").strip("/").split("/"):
                if location and location not in locations:
                    locations.append(location)
        return "/".join(locations)

    @staticmethod
    def _job_description(values: dict[str, list[str]]) -> str:
        sections = []
        for column in ("필수사항", "우대사항", "채용규모"):
            contents = [item for item in values[column] if item and item != "-"]
            if contents:
                sections.append(f"[{column}]\n" + "\n".join(f"- {item}" for item in contents))
        return "\n\n".join(sections)

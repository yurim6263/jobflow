"""분석한 공고를 수집함에서 관리하고 선택된 항목을 기존 Jobs로 옮깁니다."""

from __future__ import annotations

from typing import Any
from uuid import UUID

from fastapi import HTTPException

from app.core.supabase import get_user_supabase_client
from app.models.job_import import JobImportCreate, JobImportPositionCreate, JobImportPositionUpdate, JobImportUpdate
from app.services.job_url_analyzer import JobUrlAnalyzer


class JobImportsService:
    def __init__(self, access_token: str, user_id: UUID | str) -> None:
        self.client = get_user_supabase_client(access_token)
        self.user_id = str(user_id)
        self.analyzer = JobUrlAnalyzer()

    def analyze(self, url: str) -> dict[str, Any]:
        existing = self.client.table("job_imports").select("id,status,job_id").eq(
            "source_url", url
        ).maybe_single().execute()
        result = self.analyzer.analyze(url)
        result["existing_import"] = existing.data if existing is not None else None
        return result

    def list(self, search: str | None, status: str | None, limit: int, offset: int) -> tuple[list[dict], int]:
        query = self.client.table("job_imports").select("*", count="exact")
        if search:
            safe = search.replace("%", "\\%").replace("_", "\\_")
            query = query.or_(f"company_name.ilike.%{safe}%,position.ilike.%{safe}%")
        if status:
            query = query.eq("status", status)
        response = query.order("collected_at", desc=True).range(offset, offset + limit - 1).execute()
        return self._attach_positions(response.data), response.count or 0

    def get(self, import_id: UUID | str) -> dict | None:
        response = self.client.table("job_imports").select("*").eq("id", str(import_id)).maybe_single().execute()
        return self._attach_positions([response.data])[0] if response is not None and response.data else None

    def _attach_positions(self, imports: list[dict]) -> list[dict]:
        if not imports: return imports
        positions = self.client.table("job_import_positions").select("*").in_(
            "job_import_id", [item["id"] for item in imports]
        ).order("sort_order").order("created_at").execute().data
        grouped: dict[str, list] = {}
        for position in positions: grouped.setdefault(position["job_import_id"], []).append(position)
        for item in imports: item["positions"] = grouped.get(item["id"], [])
        return imports

    def create(self, payload: JobImportCreate) -> dict:
        values = payload.model_dump(mode="json")
        positions = values.pop("positions", [])
        source_url = values["source_url"]
        existing = self.client.table("job_imports").select("*").eq("source_url", source_url).maybe_single().execute()
        if existing is not None and existing.data:
            raise HTTPException(status_code=409, detail="이미 공고 수집함에 등록된 URL입니다.")
        values["user_id"] = self.user_id
        created = self.client.table("job_imports").insert(values).execute().data[0]
        if not positions:
            positions = [{key: values.get(key) for key in ("company_name", "position", "location", "employment_type", "experience_level", "description", "required_skills", "preferred_skills", "deadline")}]
        rows = []
        for index, position in enumerate(positions):
            position.update({"job_import_id": created["id"], "user_id": self.user_id, "sort_order": index})
            rows.append(position)
        self.client.table("job_import_positions").insert(rows).execute()
        return self.get(created["id"])

    def update(self, import_id: UUID, payload: JobImportUpdate) -> dict | None:
        values = payload.model_dump(mode="json", exclude_unset=True)
        if values.get("status") == "saved":
            raise HTTPException(status_code=400, detail="Jobs에 담기 기능을 사용해주세요.")
        if not values:
            return self.get(import_id)
        response = self.client.table("job_imports").update(values).eq("id", str(import_id)).select("*").execute()
        return response.data[0] if response.data else None

    def delete(self, import_id: UUID) -> bool:
        return bool(self.client.table("job_imports").delete().eq("id", str(import_id)).select("id").execute().data)

    def create_position(self, import_id: UUID, payload: JobImportPositionCreate) -> dict | None:
        if self.get(import_id) is None: return None
        values = payload.model_dump(mode="json")
        values.update({"job_import_id": str(import_id), "user_id": self.user_id})
        return self.client.table("job_import_positions").insert(values).execute().data[0]

    def update_position(self, position_id: UUID, payload: JobImportPositionUpdate) -> dict | None:
        values = payload.model_dump(mode="json", exclude_unset=True)
        if values.get("status") == "saved": raise HTTPException(status_code=400, detail="Jobs에 담기 기능을 사용해주세요.")
        response = self.client.table("job_import_positions").update(values).eq("id", str(position_id)).select("*").execute()
        if not response.data: return None
        self._sync_parent(response.data[0]["job_import_id"])
        return response.data[0]

    def delete_position(self, position_id: UUID) -> bool:
        response = self.client.table("job_import_positions").delete().eq("id", str(position_id)).select("job_import_id").execute()
        if response.data:
            import_id = response.data[0]["job_import_id"]
            remaining = self.client.table("job_import_positions").select("id").eq(
                "job_import_id", import_id
            ).limit(1).execute().data
            if remaining:
                self._sync_parent(import_id)
            else:
                self.client.table("job_imports").delete().eq("id", import_id).execute()
        return bool(response.data)

    def save_to_jobs(self, import_id: UUID) -> dict:
        item = self.get(import_id)
        if item is None:
            raise HTTPException(status_code=404, detail="수집한 공고를 찾을 수 없습니다.")
        results = [self.save_position(position["id"]) for position in item["positions"] if position["status"] != "excluded"]
        return {"saved": results}

    def save_position(self, position_id: UUID | str) -> dict:
        response = self.client.table("job_import_positions").select("*").eq("id", str(position_id)).maybe_single().execute()
        position = response.data if response is not None else None
        if position is None: raise HTTPException(status_code=404, detail="모집 직무를 찾을 수 없습니다.")
        parent_response = self.client.table("job_imports").select("source_url,collected_at").eq("id", position["job_import_id"]).maybe_single().execute()
        parent = parent_response.data if parent_response is not None else None
        if parent is None: raise HTTPException(status_code=404, detail="수집 공고를 찾을 수 없습니다.")
        if position["status"] == "saved" and position.get("job_id"):
            job_response = self.client.table("jobs").select("*").eq("id", position["job_id"]).maybe_single().execute()
            if job_response is not None and job_response.data:
                return {"position": position, "job": job_response.data, "already_saved": True}
        values = {key: position.get(key) for key in (
            "company_name", "position", "location", "employment_type", "experience_level", "description",
            "required_skills", "preferred_skills", "deadline",
        )}
        values["source_url"] = parent["source_url"]
        values.update({"user_id": self.user_id, "is_favorite": False, "application_status": "interested"})
        job = self.client.table("jobs").insert(values).execute().data[0]
        updated = self.client.table("job_import_positions").update({"status": "saved", "job_id": job["id"]}).eq(
            "id", str(position_id)
        ).select("*").execute().data[0]
        self._sync_parent(position["job_import_id"])
        return {"position": updated, "job": job, "already_saved": False}

    def save_batch(self, position_ids: list[UUID]) -> dict[str, list]:
        saved, failed = [], []
        for position_id in position_ids:
            try:
                saved.append(self.save_position(position_id))
            except Exception as error:
                failed.append({"id": str(position_id), "message": getattr(error, "detail", "저장하지 못했습니다.")})
        return {"saved": saved, "failed": failed}

    def _sync_parent(self, import_id: UUID | str) -> None:
        positions = self.client.table("job_import_positions").select("status,job_id").eq("job_import_id", str(import_id)).execute().data
        if not positions: return
        if all(item["status"] == "saved" for item in positions):
            self.client.table("job_imports").update({"status": "saved", "job_id": positions[0]["job_id"]}).eq("id", str(import_id)).execute()
        elif all(item["status"] == "excluded" for item in positions):
            self.client.table("job_imports").update({"status": "excluded", "job_id": None}).eq("id", str(import_id)).execute()
        else:
            self.client.table("job_imports").update({"status": "new", "job_id": None}).eq("id", str(import_id)).execute()

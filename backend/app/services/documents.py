"""문서와 항목, 첨부파일의 DB 및 Storage 처리 로직을 담당합니다."""

from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from uuid import UUID

from fastapi import HTTPException

from app.core.supabase import get_user_supabase_client
from app.models.document import AttachmentCreate, DocumentCreate, DocumentItemCreate, DocumentItemUpdate, DocumentUpdate

ALLOWED_EXTENSIONS = {".pdf", ".hwp", ".hwpx", ".doc", ".docx", ".ppt", ".pptx"}
EVIDENCE_TABLES = {
    "experiences": ("career_experiences", "company_name,position"),
    "projects": ("career_projects", "name,role"),
    "educations": ("career_educations", "school_name,major"),
    "activities": ("career_activities", "name,organizer"),
    "certifications": ("career_certifications", "name,issuer"),
    "awards": ("career_awards", "title,issuer"),
    "skills": ("career_skills", "name,category"),
}


class DocumentsService:
    def __init__(self, access_token: str, user_id: UUID | str) -> None:
        self.client = get_user_supabase_client(access_token)
        self.user_id = str(user_id)

    def _validate_links(self, values: dict[str, Any]) -> None:
        for key, table, label in (("job_id", "jobs", "채용공고"), ("application_id", "applications", "지원 기록")):
            if values.get(key) and self.client.table(table).select("id").eq("id", str(values[key])).maybe_single().execute().data is None:
                raise HTTPException(status_code=404, detail=f"연결할 {label}을 찾을 수 없습니다.")

    def list(self, search: str | None, document_type: str | None, status: str | None,
             sort: str, order: str, limit: int, offset: int, application_id: UUID | None = None):
        query = self.client.table("documents").select("*,document_items(count)", count="exact")
        if search: query = query.ilike("title", f"%{search.replace('%', '')}%")
        if document_type: query = query.eq("document_type", document_type)
        if status: query = query.eq("status", status)
        if application_id: query = query.eq("application_id", str(application_id))
        work_needed = sort == "work_needed"
        response = (query.order("updated_at", desc=True).execute() if work_needed else
                    query.order(sort, desc=order == "desc").range(offset, offset + limit - 1).execute())
        items = []
        for row in response.data:
            counts = row.pop("document_items", [])
            row["item_count"] = counts[0].get("count", 0) if counts else 0
            items.append(row)
        if work_needed:
            status_rank = {"writing": 0, "draft": 1, "completed": 2}
            items.sort(key=lambda item: status_rank.get(item.get("status"), 3))
            items = items[offset:offset + limit]
        return items, response.count or 0

    def create(self, payload: DocumentCreate):
        values = payload.model_dump(mode="json")
        values["user_id"] = self.user_id
        self._validate_links(values)
        return self.client.table("documents").insert(values).execute().data[0] | {"item_count": 0}

    def get(self, document_id: UUID):
        document = self.client.table("documents").select("*").eq("id", str(document_id)).maybe_single().execute().data
        if document is None: return None
        items = self.client.table("document_items").select("*").eq("document_id", str(document_id)).order("sort_order").execute().data
        attachments = self.client.table("document_attachments").select("*").eq("document_id", str(document_id)).order("created_at", desc=True).execute().data
        evidence = self.client.table("document_career_evidence").select("id,section,entry_id").eq(
            "document_id", str(document_id)
        ).order("created_at").execute().data
        for link in evidence:
            table, fields = EVIDENCE_TABLES[link["section"]]
            entry = self.client.table(table).select(fields).eq("id", link["entry_id"]).maybe_single().execute().data
            link["entry"] = entry
        return document | {"item_count": len(items), "items": items, "attachments": attachments, "career_evidence": evidence}

    def set_career_evidence(self, document_id: UUID, items: list[dict[str, Any]]):
        if self.client.table("documents").select("id").eq("id", str(document_id)).maybe_single().execute().data is None:
            return None
        unique = {(item["section"], str(item["entry_id"])) for item in items}
        rows = []
        for section, entry_id in unique:
            table, _ = EVIDENCE_TABLES[section]
            if self.client.table(table).select("id").eq("id", entry_id).maybe_single().execute().data is None:
                raise HTTPException(status_code=404, detail="연결할 경력 근거를 찾을 수 없습니다.")
            rows.append({"user_id": self.user_id, "document_id": str(document_id), "section": section, "entry_id": entry_id})
        self.client.table("document_career_evidence").delete().eq("document_id", str(document_id)).execute()
        if rows:
            self.client.table("document_career_evidence").insert(rows).execute()
        return self.get(document_id)

    def update(self, document_id: UUID, payload: DocumentUpdate):
        values = payload.model_dump(mode="json", exclude_unset=True)
        self._validate_links(values)
        if values:
            response = self.client.table("documents").update(values).eq("id", str(document_id)).select("*").execute()
            if not response.data: return None
        return self.get(document_id)

    def delete(self, document_id: UUID) -> bool:
        current = self.get(document_id)
        if current is None: return False
        paths = [item["storage_path"] for item in current["attachments"]]
        if paths: self.client.storage.from_("document-files").remove(paths)
        return bool(self.client.table("documents").delete().eq("id", str(document_id)).select("id").execute().data)

    def duplicate(self, document_id: UUID):
        current = self.get(document_id)
        if current is None: return None
        values = {key: current.get(key) for key in ("job_id", "application_id", "document_type", "status", "description")}
        values.update({"user_id": self.user_id, "title": f"{current['title']} 복사본", "source_document_id": str(document_id)})
        copy = self.client.table("documents").insert(values).execute().data[0]
        if current["items"]:
            rows = [{"document_id": copy["id"], "user_id": self.user_id, "prompt": item["prompt"], "answer": item["answer"], "max_characters": item["max_characters"], "sort_order": item["sort_order"]} for item in current["items"]]
            self.client.table("document_items").insert(rows).execute()
        return self.get(UUID(copy["id"]))

    def add_item(self, document_id: UUID, payload: DocumentItemCreate):
        if self.get(document_id) is None: return None
        existing = self.client.table("document_items").select("sort_order").eq("document_id", str(document_id)).order("sort_order", desc=True).limit(1).execute().data
        values = payload.model_dump(mode="json") | {"document_id": str(document_id), "user_id": self.user_id, "sort_order": (existing[0]["sort_order"] + 1) if existing else 0}
        item = self.client.table("document_items").insert(values).execute().data[0]
        self.client.table("documents").update({"updated_at": datetime.now(timezone.utc).isoformat()}).eq("id", str(document_id)).execute()
        return item

    def update_item(self, document_id: UUID, item_id: UUID, payload: DocumentItemUpdate):
        values = payload.model_dump(mode="json", exclude_unset=True)
        response = self.client.table("document_items").update(values).eq("id", str(item_id)).eq("document_id", str(document_id)).select("*").execute()
        if response.data:
            self.client.table("documents").update({"updated_at": datetime.now(timezone.utc).isoformat()}).eq("id", str(document_id)).execute()
        return response.data[0] if response.data else None

    def delete_item(self, document_id: UUID, item_id: UUID) -> bool:
        return bool(self.client.table("document_items").delete().eq("id", str(item_id)).eq("document_id", str(document_id)).select("id").execute().data)

    def get_item_context(self, document_id: UUID, item_id: UUID):
        document = self.client.table("documents").select("id,title,document_type,job_id").eq("id", str(document_id)).maybe_single().execute().data
        if document is None: return None
        item = self.client.table("document_items").select("*").eq("id", str(item_id)).eq("document_id", str(document_id)).maybe_single().execute().data
        if item is None: return None
        job = None
        if document.get("job_id"):
            job = self.client.table("jobs").select("company_name,position,description,required_skills,preferred_skills").eq("id", document["job_id"]).maybe_single().execute().data
        career = {
            "experiences": self.client.table("career_experiences").select("id,company_name,position,start_date,end_date,is_current,responsibilities,achievements").execute().data,
            "projects": self.client.table("career_projects").select("id,name,role,start_date,end_date,description,achievements,technologies").execute().data,
            "educations": self.client.table("career_educations").select("id,school_name,major,degree,start_date,end_date,status,description").execute().data,
            "activities": self.client.table("career_activities").select("id,activity_type,name,organizer,start_date,end_date,role,description,achievements").execute().data,
            "certifications": self.client.table("career_certifications").select("id,name,issuer,acquired_date,expires_at").execute().data,
            "awards": self.client.table("career_awards").select("id,title,issuer,awarded_date,description").execute().data,
            "skills": self.client.table("career_skills").select("id,name,category,proficiency,months_experience,last_used_at,description").execute().data,
        }
        return document, item, job, career

    def reorder(self, document_id: UUID, item_ids: list[UUID]) -> bool:
        current = self.client.table("document_items").select("id").eq("document_id", str(document_id)).execute().data
        if {row["id"] for row in current} != {str(value) for value in item_ids}: raise HTTPException(status_code=400, detail="항목 순서 정보가 올바르지 않습니다.")
        for index, item_id in enumerate(item_ids): self.client.table("document_items").update({"sort_order": index}).eq("id", str(item_id)).execute()
        return True

    def add_attachment(self, document_id: UUID, payload: AttachmentCreate):
        if self.get(document_id) is None: return None
        if Path(payload.file_name).suffix.lower() not in ALLOWED_EXTENSIONS: raise HTTPException(status_code=400, detail="지원하지 않는 파일 형식입니다.")
        expected_prefix = f"{self.user_id}/{document_id}/"
        if not payload.storage_path.startswith(expected_prefix): raise HTTPException(status_code=400, detail="파일 저장 경로가 올바르지 않습니다.")
        values = payload.model_dump() | {"document_id": str(document_id), "user_id": self.user_id}
        return self.client.table("document_attachments").insert(values).execute().data[0]

    def delete_attachment(self, document_id: UUID, attachment_id: UUID) -> bool:
        response = self.client.table("document_attachments").select("*").eq("id", str(attachment_id)).eq("document_id", str(document_id)).maybe_single().execute().data
        if response is None: return False
        self.client.storage.from_("document-files").remove([response["storage_path"]])
        return bool(self.client.table("document_attachments").delete().eq("id", str(attachment_id)).select("id").execute().data)

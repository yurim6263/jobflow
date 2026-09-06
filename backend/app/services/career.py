"""Career 전체 조회와 각 영역의 공통 DB CRUD 처리를 담당합니다."""

from typing import Any
from uuid import UUID

from fastapi import HTTPException

from app.core.supabase import get_user_supabase_client

TABLES = {
    "experiences": "career_experiences", "projects": "career_projects",
    "educations": "career_educations", "activities": "career_activities", "certifications": "career_certifications",
    "awards": "career_awards", "skills": "career_skills",
}
ORDER_FIELDS = {
    "experiences": "start_date", "projects": "start_date", "educations": "start_date", "activities": "start_date",
    "certifications": "acquired_date", "awards": "awarded_date", "skills": "name",
}


class CareerService:
    def __init__(self, access_token: str, user_id: UUID | str) -> None:
        self.client = get_user_supabase_client(access_token)
        self.user_id = str(user_id)

    def overview(self) -> dict[str, Any]:
        profile_response = self.client.table("career_profiles").select("*").eq("user_id", self.user_id).maybe_single().execute()
        profile = profile_response.data if profile_response is not None else None
        result: dict[str, Any] = {"profile": profile}
        for section, table in TABLES.items():
            query = self.client.table(table).select("*")
            result[section] = query.order(ORDER_FIELDS[section], desc=section != "skills", nullsfirst=False).execute().data
        attachments = self.client.table("career_attachments").select("*").order("created_at", desc=True).execute().data
        for section in ("certifications", "awards", "activities"):
            grouped = {}
            for attachment in attachments:
                if attachment["section"] == section:
                    grouped.setdefault(attachment["entry_id"], []).append(attachment)
            for item in result[section]:
                item["attachments"] = grouped.get(item["id"], [])
        return result

    def save_profile(self, values: dict[str, Any]) -> dict[str, Any]:
        photo_path = values.get("photo_storage_path")
        if photo_path and not photo_path.startswith(f"{self.user_id}/profile/"):
            raise HTTPException(status_code=400, detail="사진 저장 경로가 올바르지 않습니다.")
        values["user_id"] = self.user_id
        return self.client.table("career_profiles").upsert(values, on_conflict="user_id").execute().data[0]

    def download_photo(self, profile: dict | None) -> bytes | None:
        path = (profile or {}).get("photo_storage_path")
        return self.client.storage.from_("career-files").download(path) if path else None

    def create(self, section: str, values: dict[str, Any]) -> dict[str, Any]:
        values["user_id"] = self.user_id
        return self.client.table(TABLES[section]).insert(values).execute().data[0]

    def update(self, section: str, item_id: UUID, values: dict[str, Any]) -> dict[str, Any] | None:
        response = self.client.table(TABLES[section]).update(values).eq("id", str(item_id)).select("*").execute()
        return response.data[0] if response.data else None

    def delete(self, section: str, item_id: UUID) -> bool:
        if section in ("certifications", "awards", "activities"):
            files = self.client.table("career_attachments").select("storage_path").eq("section", section).eq("entry_id", str(item_id)).execute().data
            if files: self.client.storage.from_("career-files").remove([item["storage_path"] for item in files])
            self.client.table("career_attachments").delete().eq("section", section).eq("entry_id", str(item_id)).execute()
        response = self.client.table(TABLES[section]).delete().eq("id", str(item_id)).select("id").execute()
        return bool(response.data)

    def add_attachment(self, section: str, item_id: UUID, values: dict[str, Any]) -> dict[str, Any] | None:
        if section not in ("certifications", "awards", "activities"): return None
        item = self.client.table(TABLES[section]).select("id").eq("id", str(item_id)).maybe_single().execute().data
        if not item: return None
        expected = f"{self.user_id}/{section}/{item_id}/"
        if not values["storage_path"].startswith(expected): raise HTTPException(status_code=400, detail="파일 저장 경로가 올바르지 않습니다.")
        values.update({"user_id": self.user_id, "section": section, "entry_id": str(item_id)})
        return self.client.table("career_attachments").insert(values).execute().data[0]

    def delete_attachment(self, section: str, item_id: UUID, attachment_id: UUID) -> bool:
        response = self.client.table("career_attachments").select("*").eq("id", str(attachment_id)).eq("section", section).eq("entry_id", str(item_id)).maybe_single().execute().data
        if not response: return False
        self.client.storage.from_("career-files").remove([response["storage_path"]])
        return bool(self.client.table("career_attachments").delete().eq("id", str(attachment_id)).select("id").execute().data)

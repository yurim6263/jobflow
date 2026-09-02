"""Career 전체 조회와 각 영역의 공통 DB CRUD 처리를 담당합니다."""

from typing import Any
from uuid import UUID

from app.core.supabase import get_user_supabase_client

TABLES = {
    "experiences": "career_experiences", "projects": "career_projects",
    "educations": "career_educations", "certifications": "career_certifications",
    "awards": "career_awards", "skills": "career_skills",
}
ORDER_FIELDS = {
    "experiences": "start_date", "projects": "start_date", "educations": "start_date",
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
        return result

    def save_profile(self, values: dict[str, Any]) -> dict[str, Any]:
        values["user_id"] = self.user_id
        return self.client.table("career_profiles").upsert(values, on_conflict="user_id").execute().data[0]

    def create(self, section: str, values: dict[str, Any]) -> dict[str, Any]:
        values["user_id"] = self.user_id
        return self.client.table(TABLES[section]).insert(values).execute().data[0]

    def update(self, section: str, item_id: UUID, values: dict[str, Any]) -> dict[str, Any] | None:
        response = self.client.table(TABLES[section]).update(values).eq("id", str(item_id)).select("*").execute()
        return response.data[0] if response.data else None

    def delete(self, section: str, item_id: UUID) -> bool:
        response = self.client.table(TABLES[section]).delete().eq("id", str(item_id)).select("id").execute()
        return bool(response.data)

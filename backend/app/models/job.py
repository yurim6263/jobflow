"""채용공고 API에서 사용하는 요청 및 응답 데이터 형태를 정의합니다."""

from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import AnyHttpUrl, BaseModel, ConfigDict, Field, field_validator

ApplicationStatus = Literal[
    "interested",
    "preparing",
    "applied",
]
EmploymentType = Literal["정규직", "계약직", "인턴", "프리랜서", "파견직", "기타"]


class JobBase(BaseModel):
    company_name: str = Field(min_length=1, max_length=100)
    position: str = Field(min_length=1, max_length=100)
    location: str | None = Field(default=None, max_length=100)
    employment_type: EmploymentType | None = None
    experience_level: str | None = Field(default=None, max_length=50)
    description: str | None = Field(default=None, max_length=10_000)
    required_skills: list[str] = Field(default_factory=list, max_length=50)
    preferred_skills: list[str] = Field(default_factory=list, max_length=50)
    source_url: AnyHttpUrl | None = None
    deadline: date | None = None
    is_favorite: bool = False
    application_status: ApplicationStatus = "interested"

    @field_validator("company_name", "position")
    @classmethod
    def strip_required_text(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("빈 값은 입력할 수 없습니다.")
        return value

    @field_validator("required_skills", "preferred_skills")
    @classmethod
    def normalize_skills(cls, values: list[str]) -> list[str]:
        result: list[str] = []
        for value in values:
            skill = value.strip()
            if skill and skill not in result:
                result.append(skill)
        return result


class JobCreate(JobBase):
    pass


class JobUpdate(BaseModel):
    company_name: str | None = Field(default=None, min_length=1, max_length=100)
    position: str | None = Field(default=None, min_length=1, max_length=100)
    location: str | None = Field(default=None, max_length=100)
    employment_type: EmploymentType | None = None
    experience_level: str | None = Field(default=None, max_length=50)
    description: str | None = Field(default=None, max_length=10_000)
    required_skills: list[str] | None = Field(default=None, max_length=50)
    preferred_skills: list[str] | None = Field(default=None, max_length=50)
    source_url: AnyHttpUrl | None = None
    deadline: date | None = None
    is_favorite: bool | None = None
    application_status: ApplicationStatus | None = None

    @field_validator("company_name", "position")
    @classmethod
    def validate_required_text(cls, value: str | None) -> str:
        if value is None or not value.strip():
            raise ValueError("빈 값은 입력할 수 없습니다.")
        return value.strip()

    @field_validator("required_skills", "preferred_skills")
    @classmethod
    def normalize_optional_skills(cls, values: list[str] | None) -> list[str] | None:
        if values is None:
            return None
        return JobBase.normalize_skills(values)


class JobResponse(JobBase):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    source_image_url: str | None = None
    created_at: datetime
    updated_at: datetime


class JobListResponse(BaseModel):
    items: list[JobResponse]
    total: int
    limit: int
    offset: int

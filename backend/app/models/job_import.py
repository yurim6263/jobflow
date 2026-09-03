"""공고 URL 분석 결과와 수집함 CRUD·Jobs 저장 API의 데이터 형식을 정의합니다."""

from datetime import date
from typing import Literal
from uuid import UUID

from pydantic import AnyHttpUrl, BaseModel, Field, field_validator

ImportStatus = Literal["new", "saved", "excluded"]
EmploymentType = Literal["정규직", "계약직", "인턴", "프리랜서", "파견직", "기타"]


class JobUrlAnalyzeRequest(BaseModel):
    url: AnyHttpUrl


class JobImportPositionCreate(BaseModel):
    company_name: str = Field(min_length=1, max_length=100)
    position: str = Field(min_length=1, max_length=100)
    location: str | None = Field(default=None, max_length=100)
    employment_type: EmploymentType | None = None
    experience_level: str | None = Field(default=None, max_length=50)
    description: str | None = Field(default=None, max_length=10_000)
    required_skills: list[str] = Field(default_factory=list, max_length=50)
    preferred_skills: list[str] = Field(default_factory=list, max_length=50)
    deadline: date | None = None
    sort_order: int = Field(default=0, ge=0)


class JobImportPositionUpdate(BaseModel):
    company_name: str | None = Field(default=None, min_length=1, max_length=100)
    position: str | None = Field(default=None, min_length=1, max_length=100)
    location: str | None = Field(default=None, max_length=100)
    employment_type: EmploymentType | None = None
    experience_level: str | None = Field(default=None, max_length=50)
    description: str | None = Field(default=None, max_length=10_000)
    required_skills: list[str] | None = Field(default=None, max_length=50)
    preferred_skills: list[str] | None = Field(default=None, max_length=50)
    deadline: date | None = None
    status: ImportStatus | None = None


class JobImportFields(BaseModel):
    source_type: Literal["url", "scheduled"] = "url"
    source_name: str | None = Field(default=None, max_length=100)
    source_url: AnyHttpUrl
    external_id: str | None = Field(default=None, max_length=500)
    company_name: str = Field(min_length=1, max_length=100)
    position: str = Field(min_length=1, max_length=100)
    location: str | None = Field(default=None, max_length=100)
    employment_type: EmploymentType | None = None
    experience_level: str | None = Field(default=None, max_length=50)
    description: str | None = Field(default=None, max_length=10_000)
    required_skills: list[str] = Field(default_factory=list, max_length=50)
    preferred_skills: list[str] = Field(default_factory=list, max_length=50)
    deadline: date | None = None
    analysis_warnings: list[str] = Field(default_factory=list, max_length=30)
    raw_data: dict = Field(default_factory=dict)

    @field_validator("company_name", "position")
    @classmethod
    def strip_required(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("회사명과 직무명을 입력해주세요.")
        return value


class JobImportCreate(JobImportFields):
    positions: list[JobImportPositionCreate] = Field(default_factory=list, max_length=200)


class JobImportUpdate(BaseModel):
    company_name: str | None = Field(default=None, min_length=1, max_length=100)
    position: str | None = Field(default=None, min_length=1, max_length=100)
    location: str | None = Field(default=None, max_length=100)
    employment_type: str | None = Field(default=None, max_length=50)
    experience_level: str | None = Field(default=None, max_length=50)
    description: str | None = Field(default=None, max_length=10_000)
    required_skills: list[str] | None = Field(default=None, max_length=50)
    preferred_skills: list[str] | None = Field(default=None, max_length=50)
    deadline: date | None = None
    status: ImportStatus | None = None


class JobImportBatchRequest(BaseModel):
    position_ids: list[UUID] = Field(min_length=1, max_length=100)

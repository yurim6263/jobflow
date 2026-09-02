"""Career 프로필과 경력·프로젝트·학력·자격증·수상·기술 입력 형태를 정의합니다."""

from datetime import date
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


class CareerProfileInput(BaseModel):
    target_role: str | None = Field(default=None, max_length=150)
    summary: str | None = Field(default=None, max_length=10_000)
    career_goal: str | None = Field(default=None, max_length=10_000)
    interests: list[str] = Field(default_factory=list, max_length=50)


class ExperienceInput(BaseModel):
    company_name: str = Field(min_length=1, max_length=100)
    position: str = Field(min_length=1, max_length=100)
    start_date: date
    end_date: date | None = None
    is_current: bool = False
    responsibilities: str | None = Field(default=None, max_length=20_000)
    achievements: str | None = Field(default=None, max_length=20_000)

    @model_validator(mode="after")
    def validate_dates(self):
        if self.is_current:
            self.end_date = None
        elif self.end_date and self.end_date < self.start_date:
            raise ValueError("종료일은 시작일보다 빠를 수 없습니다.")
        return self


class ProjectInput(BaseModel):
    name: str = Field(min_length=1, max_length=150)
    role: str | None = Field(default=None, max_length=150)
    start_date: date | None = None
    end_date: date | None = None
    description: str | None = Field(default=None, max_length=20_000)
    achievements: str | None = Field(default=None, max_length=20_000)
    technologies: list[str] = Field(default_factory=list, max_length=100)
    project_url: str | None = Field(default=None, max_length=2000)


class EducationInput(BaseModel):
    school_name: str = Field(min_length=1, max_length=150)
    major: str | None = Field(default=None, max_length=150)
    degree: str | None = Field(default=None, max_length=100)
    start_date: date | None = None
    end_date: date | None = None
    status: Literal["attending", "graduated", "completed", "leave", "withdrawn"] = "graduated"
    description: str | None = Field(default=None, max_length=10_000)


class CertificationInput(BaseModel):
    name: str = Field(min_length=1, max_length=150)
    issuer: str | None = Field(default=None, max_length=150)
    acquired_date: date | None = None
    expires_at: date | None = None
    credential_id: str | None = Field(default=None, max_length=200)
    credential_url: str | None = Field(default=None, max_length=2000)


class AwardInput(BaseModel):
    title: str = Field(min_length=1, max_length=150)
    issuer: str | None = Field(default=None, max_length=150)
    awarded_date: date | None = None
    description: str | None = Field(default=None, max_length=10_000)


class SkillInput(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    category: str | None = Field(default=None, max_length=100)
    proficiency: Literal["beginner", "basic", "practical", "advanced"] = "beginner"
    months_experience: int | None = Field(default=None, ge=0, le=1200)
    last_used_at: date | None = None
    description: str | None = Field(default=None, max_length=10_000)


class CareerOverview(BaseModel):
    model_config = ConfigDict(extra="allow")
    profile: dict | None
    experiences: list[dict]
    projects: list[dict]
    educations: list[dict]
    certifications: list[dict]
    awards: list[dict]
    skills: list[dict]

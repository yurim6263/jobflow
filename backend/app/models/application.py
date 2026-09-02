"""지원 기록 API의 입력값, 상태값, 응답 형태를 정의합니다."""

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

ApplicationStage = Literal["preparing", "applied", "screening", "interview", "completed"]
ApplicationResult = Literal["pending", "accepted", "rejected", "withdrawn"]


class ApplicationCreate(BaseModel):
    job_id: UUID | None = None
    company_name: str = Field(min_length=1, max_length=100)
    position: str = Field(min_length=1, max_length=100)
    current_stage: ApplicationStage = "preparing"
    result: ApplicationResult = "pending"
    started_at: datetime | None = None
    applied_at: datetime | None = None
    completed_at: datetime | None = None
    notes: str | None = Field(default=None, max_length=10_000)

    @field_validator("company_name", "position")
    @classmethod
    def strip_required_text(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("빈 값은 입력할 수 없습니다.")
        return value

    @model_validator(mode="after")
    def validate_stage_result(self):
        if self.current_stage == "completed" and self.result == "pending":
            raise ValueError("최종 결과 단계에서는 결과를 선택해야 합니다.")
        if self.current_stage != "completed" and self.result != "pending":
            raise ValueError("결과는 최종 결과 단계에서만 입력할 수 있습니다.")
        return self


class ApplicationUpdate(BaseModel):
    company_name: str | None = Field(default=None, min_length=1, max_length=100)
    position: str | None = Field(default=None, min_length=1, max_length=100)
    current_stage: ApplicationStage | None = None
    result: ApplicationResult | None = None
    started_at: datetime | None = None
    applied_at: datetime | None = None
    completed_at: datetime | None = None
    notes: str | None = Field(default=None, max_length=10_000)

    @field_validator("company_name", "position")
    @classmethod
    def validate_required_text(cls, value: str | None) -> str:
        if value is None or not value.strip():
            raise ValueError("빈 값은 입력할 수 없습니다.")
        return value.strip()


class ApplicationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    job_id: UUID | None
    company_name: str
    position: str
    current_stage: ApplicationStage
    result: ApplicationResult
    started_at: datetime
    applied_at: datetime | None
    completed_at: datetime | None
    notes: str | None
    created_at: datetime
    updated_at: datetime


class ApplicationListResponse(BaseModel):
    items: list[ApplicationResponse]
    total: int
    limit: int
    offset: int

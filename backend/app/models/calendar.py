"""캘린더 일정과 개인 일정 API의 데이터 형태를 정의합니다."""

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

CalendarSource = Literal["job", "application", "todo", "personal", "interview"]


class PersonalEventCreate(BaseModel):
    job_id: UUID | None = None
    application_id: UUID | None = None
    title: str = Field(min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=10_000)
    start_at: datetime
    end_at: datetime | None = None
    is_all_day: bool = False

    @field_validator("title")
    @classmethod
    def strip_title(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("일정 제목을 입력해주세요.")
        return value

    @model_validator(mode="after")
    def validate_range(self):
        if self.end_at is not None and self.end_at < self.start_at:
            raise ValueError("종료 일시는 시작 일시보다 빠를 수 없습니다.")
        return self


class PersonalEventUpdate(BaseModel):
    job_id: UUID | None = None
    application_id: UUID | None = None
    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=10_000)
    start_at: datetime | None = None
    end_at: datetime | None = None
    is_all_day: bool | None = None

    @field_validator("title")
    @classmethod
    def validate_title(cls, value: str | None) -> str | None:
        if value is None:
            return value
        value = value.strip()
        if not value:
            raise ValueError("일정 제목을 입력해주세요.")
        return value


class PersonalEventResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    job_id: UUID | None = None
    application_id: UUID | None = None
    title: str
    description: str | None
    start_at: datetime
    end_at: datetime | None
    is_all_day: bool
    created_at: datetime
    updated_at: datetime


class CalendarEventResponse(BaseModel):
    id: str
    source_type: CalendarSource
    source_id: UUID
    job_id: UUID | None = None
    application_id: UUID | None = None
    title: str
    description: str | None = None
    start_at: datetime
    end_at: datetime | None = None
    is_all_day: bool = False
    route: str | None = None
    interview_stage: str | None = None
    interview_status: str | None = None
    interview_result: str | None = None


class CalendarEventListResponse(BaseModel):
    items: list[CalendarEventResponse]

"""Todo API의 등록, 수정, 목록 응답 데이터 형태를 정의합니다."""

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

TodoPriority = Literal["low", "medium", "high"]


class TodoCreate(BaseModel):
    job_id: UUID | None = None
    application_id: UUID | None = None
    title: str = Field(min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=10_000)
    priority: TodoPriority = "medium"
    due_at: datetime | None = None
    is_completed: bool = False

    @field_validator("title")
    @classmethod
    def strip_title(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("제목을 입력해주세요.")
        return value


class TodoUpdate(BaseModel):
    job_id: UUID | None = None
    application_id: UUID | None = None
    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=10_000)
    priority: TodoPriority | None = None
    due_at: datetime | None = None
    is_completed: bool | None = None

    @field_validator("title")
    @classmethod
    def validate_title(cls, value: str | None) -> str:
        if value is None or not value.strip():
            raise ValueError("제목을 입력해주세요.")
        return value.strip()


class TodoResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    job_id: UUID | None
    application_id: UUID | None
    title: str
    description: str | None
    priority: TodoPriority
    due_at: datetime | None
    is_completed: bool
    completed_at: datetime | None
    created_at: datetime
    updated_at: datetime


class TodoListResponse(BaseModel):
    items: list[TodoResponse]
    total: int
    limit: int
    offset: int

"""면접 복기와 실제 질문·답변 API의 입력값 및 응답 형식을 정의합니다."""

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field, field_validator

InterviewStage = Literal["practical", "culture", "executive", "final", "other"]
InterviewFormat = Literal["in_person", "video", "phone", "other"]
InterviewStatus = Literal["scheduled", "completed", "cancelled"]
InterviewResult = Literal["pending", "passed", "failed", "on_hold"]


class InterviewCreate(BaseModel):
    application_id: UUID
    interview_at: datetime
    duration_minutes: int | None = Field(default=None, ge=1, le=1440)
    stage: InterviewStage = "practical"
    format: InterviewFormat = "in_person"
    status: InterviewStatus = "scheduled"
    result: InterviewResult = "pending"
    interviewer_notes: str | None = Field(default=None, max_length=10_000)
    atmosphere: str | None = Field(default=None, max_length=10_000)
    difficulty: int | None = Field(default=None, ge=1, le=5)
    strengths: str | None = Field(default=None, max_length=20_000)
    weaknesses: str | None = Field(default=None, max_length=20_000)
    improvements: str | None = Field(default=None, max_length=20_000)
    overall_notes: str | None = Field(default=None, max_length=20_000)
    self_rating: int | None = Field(default=None, ge=1, le=5)


class InterviewUpdate(BaseModel):
    application_id: UUID | None = None
    interview_at: datetime | None = None
    duration_minutes: int | None = Field(default=None, ge=1, le=1440)
    stage: InterviewStage | None = None
    format: InterviewFormat | None = None
    status: InterviewStatus | None = None
    result: InterviewResult | None = None
    interviewer_notes: str | None = Field(default=None, max_length=10_000)
    atmosphere: str | None = Field(default=None, max_length=10_000)
    difficulty: int | None = Field(default=None, ge=1, le=5)
    strengths: str | None = Field(default=None, max_length=20_000)
    weaknesses: str | None = Field(default=None, max_length=20_000)
    improvements: str | None = Field(default=None, max_length=20_000)
    overall_notes: str | None = Field(default=None, max_length=20_000)
    self_rating: int | None = Field(default=None, ge=1, le=5)


class InterviewQuestionCreate(BaseModel):
    question: str = Field(min_length=1, max_length=10_000)
    answer: str | None = Field(default=None, max_length=30_000)
    notes: str | None = Field(default=None, max_length=10_000)
    sort_order: int = Field(default=0, ge=0)

    @field_validator("question")
    @classmethod
    def strip_question(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("질문을 입력해주세요.")
        return value


class InterviewQuestionUpdate(BaseModel):
    question: str | None = Field(default=None, min_length=1, max_length=10_000)
    answer: str | None = Field(default=None, max_length=30_000)
    notes: str | None = Field(default=None, max_length=10_000)
    sort_order: int | None = Field(default=None, ge=0)

    @field_validator("question")
    @classmethod
    def strip_optional_question(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        if not value:
            raise ValueError("질문을 입력해주세요.")
        return value


class InterviewQuestionOrder(BaseModel):
    question_ids: list[UUID] = Field(max_length=200)


class InterviewMockRequest(BaseModel):
    document_id: UUID
    question_count: int = Field(default=7, ge=5, le=12)


class InterviewFeedbackRequest(BaseModel):
    document_id: UUID | None = None

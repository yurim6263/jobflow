"""문서, 항목, 첨부파일 API의 입력값과 응답 형태를 정의합니다."""

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

DocumentType = Literal["cover_letter", "resume", "portfolio", "other"]
DocumentStatus = Literal["draft", "writing", "completed"]


class DocumentCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    document_type: DocumentType
    status: DocumentStatus = "draft"
    description: str | None = Field(default=None, max_length=10_000)
    job_id: UUID | None = None
    application_id: UUID | None = None

    @field_validator("title")
    @classmethod
    def strip_title(cls, value: str) -> str:
        return value.strip()


class DocumentUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    document_type: DocumentType | None = None
    status: DocumentStatus | None = None
    description: str | None = Field(default=None, max_length=10_000)
    job_id: UUID | None = None
    application_id: UUID | None = None


class DocumentItemCreate(BaseModel):
    prompt: str = Field(min_length=1, max_length=500)
    answer: str = Field(default="", max_length=100_000)
    max_characters: int | None = Field(default=None, ge=1, le=100_000)


class DocumentItemUpdate(BaseModel):
    prompt: str | None = Field(default=None, min_length=1, max_length=500)
    answer: str | None = Field(default=None, max_length=100_000)
    max_characters: int | None = Field(default=None, ge=1, le=100_000)


class DocumentItemResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    document_id: UUID
    user_id: UUID
    prompt: str
    answer: str
    max_characters: int | None
    sort_order: int
    created_at: datetime
    updated_at: datetime


class AttachmentCreate(BaseModel):
    file_name: str = Field(min_length=1, max_length=255)
    storage_path: str = Field(min_length=1, max_length=1000)
    mime_type: str | None = Field(default=None, max_length=200)
    file_size: int = Field(ge=1, le=10_485_760)


class AttachmentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    document_id: UUID
    user_id: UUID
    file_name: str
    storage_path: str
    mime_type: str | None
    file_size: int
    created_at: datetime


class DocumentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    user_id: UUID
    job_id: UUID | None
    application_id: UUID | None
    source_document_id: UUID | None
    title: str
    document_type: DocumentType
    status: DocumentStatus
    description: str | None
    item_count: int = 0
    created_at: datetime
    updated_at: datetime


class DocumentDetailResponse(DocumentResponse):
    items: list[DocumentItemResponse] = Field(default_factory=list)
    attachments: list[AttachmentResponse] = Field(default_factory=list)
    career_evidence: list[dict] = Field(default_factory=list)


class DocumentCareerEvidenceItem(BaseModel):
    section: Literal["experiences", "projects", "educations", "activities", "certifications", "awards", "skills"]
    entry_id: UUID


class DocumentCareerEvidenceUpdate(BaseModel):
    items: list[DocumentCareerEvidenceItem] = Field(default_factory=list, max_length=100)


class DocumentListResponse(BaseModel):
    items: list[DocumentResponse]
    total: int
    limit: int
    offset: int


class ReorderItemsRequest(BaseModel):
    item_ids: list[UUID]


class DocumentReviewRequest(BaseModel):
    focus: Literal["overall", "clarity", "impact", "job_fit"] = "overall"


class DocumentReviewResponse(BaseModel):
    summary: str
    strengths: list[str]
    improvements: list[str]
    missing_information: list[str]
    revised_answer: str
    character_count: int
    used_sources: list[dict[str, str]] = Field(default_factory=list)

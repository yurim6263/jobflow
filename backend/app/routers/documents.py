"""문서, 문서 항목, 첨부파일을 관리하는 API 경로를 제공합니다."""

from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status

from app.dependencies.auth import AuthenticatedUser, get_current_user
from app.models.document import *
from app.services.documents import DocumentsService
from app.services.document_ai import review_document_item

router = APIRouter(prefix="/documents", tags=["documents"])


def get_documents_service(current_user: AuthenticatedUser = Depends(get_current_user)) -> DocumentsService:
    return DocumentsService(current_user.access_token, current_user.id)


@router.get("", response_model=DocumentListResponse)
def list_documents(service: DocumentsService = Depends(get_documents_service), search: str | None = None,
                   document_type: DocumentType | None = None, status: DocumentStatus | None = None,
                   application_id: UUID | None = None,
                   sort: Literal["work_needed", "updated_at", "title"] = "work_needed",
                   order: Literal["asc", "desc"] = "desc",
                   limit: Annotated[int, Query(ge=1, le=100)] = 20, offset: Annotated[int, Query(ge=0)] = 0):
    items, total = service.list(search.strip() if search else None, document_type, status, sort, order, limit, offset, application_id)
    return DocumentListResponse(items=items, total=total, limit=limit, offset=offset)


@router.post("", response_model=DocumentResponse, status_code=status.HTTP_201_CREATED)
def create_document(payload: DocumentCreate, service: DocumentsService = Depends(get_documents_service)):
    return service.create(payload)


@router.get("/{document_id}", response_model=DocumentDetailResponse)
def get_document(document_id: UUID, service: DocumentsService = Depends(get_documents_service)):
    result = service.get(document_id)
    if result is None: raise HTTPException(status_code=404, detail="문서를 찾을 수 없습니다.")
    return result


@router.patch("/{document_id}", response_model=DocumentDetailResponse)
def update_document(document_id: UUID, payload: DocumentUpdate, service: DocumentsService = Depends(get_documents_service)):
    result = service.update(document_id, payload)
    if result is None: raise HTTPException(status_code=404, detail="문서를 찾을 수 없습니다.")
    return result


@router.put("/{document_id}/career-evidence", response_model=DocumentDetailResponse)
def set_career_evidence(document_id: UUID, payload: DocumentCareerEvidenceUpdate,
                        service: DocumentsService = Depends(get_documents_service)):
    result = service.set_career_evidence(document_id, [item.model_dump(mode="json") for item in payload.items])
    if result is None: raise HTTPException(status_code=404, detail="문서를 찾을 수 없습니다.")
    return result


@router.delete("/{document_id}", status_code=204)
def delete_document(document_id: UUID, service: DocumentsService = Depends(get_documents_service)):
    if not service.delete(document_id): raise HTTPException(status_code=404, detail="문서를 찾을 수 없습니다.")
    return Response(status_code=204)


@router.post("/{document_id}/duplicate", response_model=DocumentDetailResponse, status_code=201)
def duplicate_document(document_id: UUID, service: DocumentsService = Depends(get_documents_service)):
    result = service.duplicate(document_id)
    if result is None: raise HTTPException(status_code=404, detail="문서를 찾을 수 없습니다.")
    return result


@router.post("/{document_id}/items", response_model=DocumentItemResponse, status_code=201)
def add_item(document_id: UUID, payload: DocumentItemCreate, service: DocumentsService = Depends(get_documents_service)):
    result = service.add_item(document_id, payload)
    if result is None: raise HTTPException(status_code=404, detail="문서를 찾을 수 없습니다.")
    return result


@router.patch("/{document_id}/items/{item_id}", response_model=DocumentItemResponse)
def update_item(document_id: UUID, item_id: UUID, payload: DocumentItemUpdate, service: DocumentsService = Depends(get_documents_service)):
    result = service.update_item(document_id, item_id, payload)
    if result is None: raise HTTPException(status_code=404, detail="항목을 찾을 수 없습니다.")
    return result


@router.post("/{document_id}/items/{item_id}/ai-review", response_model=DocumentReviewResponse)
def review_item(document_id: UUID, item_id: UUID, payload: DocumentReviewRequest, service: DocumentsService = Depends(get_documents_service)):
    context = service.get_item_context(document_id, item_id)
    if context is None: raise HTTPException(status_code=404, detail="첨삭할 항목을 찾을 수 없습니다.")
    document, item, job, career = context
    return review_document_item(document, item, job, career, payload.focus)


@router.delete("/{document_id}/items/{item_id}", status_code=204)
def delete_item(document_id: UUID, item_id: UUID, service: DocumentsService = Depends(get_documents_service)):
    if not service.delete_item(document_id, item_id): raise HTTPException(status_code=404, detail="항목을 찾을 수 없습니다.")
    return Response(status_code=204)


@router.put("/{document_id}/items/order", status_code=204)
def reorder_items(document_id: UUID, payload: ReorderItemsRequest, service: DocumentsService = Depends(get_documents_service)):
    service.reorder(document_id, payload.item_ids)
    return Response(status_code=204)


@router.post("/{document_id}/attachments", response_model=AttachmentResponse, status_code=201)
def add_attachment(document_id: UUID, payload: AttachmentCreate, service: DocumentsService = Depends(get_documents_service)):
    result = service.add_attachment(document_id, payload)
    if result is None: raise HTTPException(status_code=404, detail="문서를 찾을 수 없습니다.")
    return result


@router.delete("/{document_id}/attachments/{attachment_id}", status_code=204)
def delete_attachment(document_id: UUID, attachment_id: UUID, service: DocumentsService = Depends(get_documents_service)):
    if not service.delete_attachment(document_id, attachment_id): raise HTTPException(status_code=404, detail="첨부파일을 찾을 수 없습니다.")
    return Response(status_code=204)

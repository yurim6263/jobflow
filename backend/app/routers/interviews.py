"""면접 복기 목록·상세 CRUD와 실제 질문 관리 API 경로를 제공합니다."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status

from app.dependencies.auth import AuthenticatedUser, get_current_user
from app.models.interview import *
from app.services.interviews import InterviewsService

router = APIRouter(prefix="/interviews", tags=["interviews"])


def get_interviews_service(current_user: AuthenticatedUser = Depends(get_current_user)) -> InterviewsService:
    return InterviewsService(current_user.access_token, current_user.id)


@router.get("")
def list_interviews(search: str | None = None, stage: InterviewStage | None = None,
                    status_value: InterviewStatus | None = Query(default=None, alias="status"),
                    result: InterviewResult | None = None,
                    application_id: UUID | None = None,
                    limit: Annotated[int, Query(ge=1, le=100)] = 20,
                    offset: Annotated[int, Query(ge=0)] = 0,
                    service: InterviewsService = Depends(get_interviews_service)):
    items, total = service.list(search=search.strip() if search else None, stage=stage,
                                status=status_value, result=result, application_id=application_id,
                                limit=limit, offset=offset)
    return {"items": items, "total": total, "limit": limit, "offset": offset}


@router.post("", status_code=status.HTTP_201_CREATED)
def create_interview(payload: InterviewCreate, service: InterviewsService = Depends(get_interviews_service)):
    return service.create(payload)


@router.get("/{interview_id}")
def get_interview(interview_id: UUID, service: InterviewsService = Depends(get_interviews_service)):
    item = service.get(interview_id)
    if item is None:
        raise HTTPException(status_code=404, detail="면접 기록을 찾을 수 없습니다.")
    return item


@router.patch("/{interview_id}")
def update_interview(interview_id: UUID, payload: InterviewUpdate,
                     service: InterviewsService = Depends(get_interviews_service)):
    item = service.update(interview_id, payload)
    if item is None:
        raise HTTPException(status_code=404, detail="면접 기록을 찾을 수 없습니다.")
    return item


@router.delete("/{interview_id}", status_code=204)
def delete_interview(interview_id: UUID, service: InterviewsService = Depends(get_interviews_service)):
    if not service.delete(interview_id):
        raise HTTPException(status_code=404, detail="면접 기록을 찾을 수 없습니다.")
    return Response(status_code=204)


@router.post("/{interview_id}/questions", status_code=201)
def add_question(interview_id: UUID, payload: InterviewQuestionCreate,
                 service: InterviewsService = Depends(get_interviews_service)):
    item = service.add_question(interview_id, payload)
    if item is None:
        raise HTTPException(status_code=404, detail="면접 기록을 찾을 수 없습니다.")
    return item


@router.patch("/{interview_id}/questions/{question_id}")
def update_question(interview_id: UUID, question_id: UUID, payload: InterviewQuestionUpdate,
                    service: InterviewsService = Depends(get_interviews_service)):
    item = service.update_question(interview_id, question_id, payload)
    if item is None:
        raise HTTPException(status_code=404, detail="질문을 찾을 수 없습니다.")
    return item


@router.delete("/{interview_id}/questions/{question_id}", status_code=204)
def delete_question(interview_id: UUID, question_id: UUID,
                    service: InterviewsService = Depends(get_interviews_service)):
    if not service.delete_question(interview_id, question_id):
        raise HTTPException(status_code=404, detail="질문을 찾을 수 없습니다.")
    return Response(status_code=204)


@router.put("/{interview_id}/questions/order", status_code=204)
def reorder_questions(interview_id: UUID, payload: InterviewQuestionOrder,
                      service: InterviewsService = Depends(get_interviews_service)):
    if not service.reorder_questions(interview_id, payload.question_ids):
        raise HTTPException(status_code=404, detail="면접 기록을 찾을 수 없습니다.")
    return Response(status_code=204)


@router.post("/{interview_id}/ai-mock")
def generate_ai_mock(interview_id: UUID, payload: InterviewMockRequest,
                     service: InterviewsService = Depends(get_interviews_service)):
    item = service.generate_mock(interview_id, payload.document_id, payload.question_count)
    if item is None:
        raise HTTPException(status_code=404, detail="면접 기록을 찾을 수 없습니다.")
    return item


@router.post("/{interview_id}/ai-feedback")
def generate_ai_feedback(interview_id: UUID, payload: InterviewFeedbackRequest,
                         service: InterviewsService = Depends(get_interviews_service)):
    item = service.generate_feedback(interview_id, payload.document_id)
    if item is None:
        raise HTTPException(status_code=404, detail="면접 기록을 찾을 수 없습니다.")
    return item

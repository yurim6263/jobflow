"""지원 기록의 등록, 조회, 수정, 삭제 API 경로를 제공합니다."""

from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status

from app.dependencies.auth import AuthenticatedUser, get_current_user
from app.models.application import (
    ApplicationCreate, ApplicationListResponse, ApplicationResponse,
    ApplicationResult, ApplicationStage, ApplicationUpdate,
)
from app.services.applications import ApplicationsService

router = APIRouter(prefix="/applications", tags=["applications"])


def get_applications_service(current_user: AuthenticatedUser = Depends(get_current_user)) -> ApplicationsService:
    return ApplicationsService(current_user.access_token, current_user.id)


@router.post("", response_model=ApplicationResponse, status_code=status.HTTP_201_CREATED)
def create_application(payload: ApplicationCreate, service: ApplicationsService = Depends(get_applications_service)) -> dict:
    return service.create(payload)


@router.post("/from-job/{job_id}", response_model=ApplicationResponse, status_code=status.HTTP_201_CREATED)
def start_application_from_job(job_id: UUID, service: ApplicationsService = Depends(get_applications_service)) -> dict:
    application = service.start_from_job(job_id)
    if application is None:
        raise HTTPException(status_code=404, detail="지원할 채용공고를 찾을 수 없습니다.")
    return application


@router.get("", response_model=ApplicationListResponse)
def list_applications(
    service: ApplicationsService = Depends(get_applications_service),
    search: Annotated[str | None, Query(min_length=1, max_length=100)] = None,
    current_stage: ApplicationStage | None = None,
    result: ApplicationResult | None = None,
    sort: Literal["priority", "deadline", "created_at", "updated_at", "started_at", "applied_at", "company_name"] = "priority",
    order: Literal["asc", "desc"] = "desc",
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> ApplicationListResponse:
    if search and any(character in search for character in ",()"):
        raise HTTPException(status_code=400, detail="검색어에 사용할 수 없는 문자가 있습니다.")
    items, total = service.list(search=search.strip() if search else None, current_stage=current_stage,
                                result=result, sort=sort, order=order, limit=limit, offset=offset)
    return ApplicationListResponse(items=items, total=total, limit=limit, offset=offset)


@router.get("/{application_id}", response_model=ApplicationResponse)
def get_application(application_id: UUID, service: ApplicationsService = Depends(get_applications_service)) -> dict:
    application = service.get(application_id)
    if application is None:
        raise HTTPException(status_code=404, detail="지원 기록을 찾을 수 없습니다.")
    return application


@router.patch("/{application_id}", response_model=ApplicationResponse)
def update_application(application_id: UUID, payload: ApplicationUpdate,
                       service: ApplicationsService = Depends(get_applications_service)) -> dict:
    application = service.update(application_id, payload)
    if application is None:
        raise HTTPException(status_code=404, detail="지원 기록을 찾을 수 없습니다.")
    return application


@router.delete("/{application_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_application(application_id: UUID, service: ApplicationsService = Depends(get_applications_service)) -> Response:
    if not service.delete(application_id):
        raise HTTPException(status_code=404, detail="지원 기록을 찾을 수 없습니다.")
    return Response(status_code=status.HTTP_204_NO_CONTENT)

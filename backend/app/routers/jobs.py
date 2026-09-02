"""채용공고의 등록, 조회, 수정, 삭제 API 경로를 제공합니다."""

from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status

from app.dependencies.auth import AuthenticatedUser, get_current_user
from app.models.job import (
    ApplicationStatus,
    JobCreate,
    JobListResponse,
    JobResponse,
    JobUpdate,
)
from app.services.jobs import JobsService

router = APIRouter(prefix="/jobs", tags=["jobs"])


def get_jobs_service(
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> JobsService:
    return JobsService(current_user.access_token, current_user.id)


@router.post("", response_model=JobResponse, status_code=status.HTTP_201_CREATED)
def create_job(
    payload: JobCreate,
    service: JobsService = Depends(get_jobs_service),
) -> dict:
    return service.create(payload)


@router.get("", response_model=JobListResponse)
def list_jobs(
    service: JobsService = Depends(get_jobs_service),
    search: Annotated[str | None, Query(min_length=1, max_length=100)] = None,
    application_status: ApplicationStatus | None = None,
    is_favorite: bool | None = None,
    sort: Literal["created_at", "updated_at", "deadline", "company_name", "position"] = "created_at",
    order: Literal["asc", "desc"] = "desc",
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> JobListResponse:
    if search and any(character in search for character in ",()"):
        raise HTTPException(status_code=400, detail="검색어에 사용할 수 없는 문자가 있습니다.")

    items, total = service.list(
        search=search.strip() if search else None,
        application_status=application_status,
        is_favorite=is_favorite,
        sort=sort,
        order=order,
        limit=limit,
        offset=offset,
    )
    return JobListResponse(items=items, total=total, limit=limit, offset=offset)


@router.get("/{job_id}", response_model=JobResponse)
def get_job(
    job_id: UUID,
    service: JobsService = Depends(get_jobs_service),
) -> dict:
    job = service.get(job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="채용공고를 찾을 수 없습니다.")
    return job


@router.patch("/{job_id}", response_model=JobResponse)
def update_job(
    job_id: UUID,
    payload: JobUpdate,
    service: JobsService = Depends(get_jobs_service),
) -> dict:
    job = service.update(job_id, payload)
    if job is None:
        raise HTTPException(status_code=404, detail="채용공고를 찾을 수 없습니다.")
    return job


@router.delete("/{job_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_job(
    job_id: UUID,
    service: JobsService = Depends(get_jobs_service),
) -> Response:
    if not service.delete(job_id):
        raise HTTPException(status_code=404, detail="채용공고를 찾을 수 없습니다.")
    return Response(status_code=status.HTTP_204_NO_CONTENT)

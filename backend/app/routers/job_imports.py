"""공고 URL 분석, 수집함 CRUD와 선택 공고의 Jobs 저장 API 경로를 제공합니다."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status

from app.dependencies.auth import AuthenticatedUser, get_current_user
from app.models.job_import import *
from app.services.job_imports import JobImportsService

router = APIRouter(prefix="/job-imports", tags=["job-imports"])


def get_job_imports_service(current_user: AuthenticatedUser = Depends(get_current_user)) -> JobImportsService:
    return JobImportsService(current_user.access_token, current_user.id)


@router.post("/analyze")
def analyze_job_url(payload: JobUrlAnalyzeRequest, service: JobImportsService = Depends(get_job_imports_service)):
    return service.analyze(str(payload.url))


@router.get("")
def list_job_imports(search: str | None = None, status_value: ImportStatus | None = Query(default=None, alias="status"),
                     limit: Annotated[int, Query(ge=1, le=100)] = 50,
                     offset: Annotated[int, Query(ge=0)] = 0,
                     service: JobImportsService = Depends(get_job_imports_service)):
    items, total = service.list(search.strip() if search else None, status_value, limit, offset)
    return {"items": items, "total": total, "limit": limit, "offset": offset}


@router.post("", status_code=status.HTTP_201_CREATED)
def create_job_import(payload: JobImportCreate, service: JobImportsService = Depends(get_job_imports_service)):
    return service.create(payload)


@router.get("/{import_id}")
def get_job_import(import_id: UUID, service: JobImportsService = Depends(get_job_imports_service)):
    item = service.get(import_id)
    if item is None: raise HTTPException(status_code=404, detail="수집한 공고를 찾을 수 없습니다.")
    return item


@router.patch("/{import_id}")
def update_job_import(import_id: UUID, payload: JobImportUpdate,
                      service: JobImportsService = Depends(get_job_imports_service)):
    item = service.update(import_id, payload)
    if item is None: raise HTTPException(status_code=404, detail="수집한 공고를 찾을 수 없습니다.")
    return item


@router.delete("/{import_id}", status_code=204)
def delete_job_import(import_id: UUID, service: JobImportsService = Depends(get_job_imports_service)):
    if not service.delete(import_id): raise HTTPException(status_code=404, detail="수집한 공고를 찾을 수 없습니다.")
    return Response(status_code=204)


@router.post("/{import_id}/positions", status_code=201)
def create_position(import_id: UUID, payload: JobImportPositionCreate,
                    service: JobImportsService = Depends(get_job_imports_service)):
    item = service.create_position(import_id, payload)
    if item is None: raise HTTPException(status_code=404, detail="수집 공고를 찾을 수 없습니다.")
    return item


@router.patch("/positions/{position_id}")
def update_position(position_id: UUID, payload: JobImportPositionUpdate,
                    service: JobImportsService = Depends(get_job_imports_service)):
    item = service.update_position(position_id, payload)
    if item is None: raise HTTPException(status_code=404, detail="모집 직무를 찾을 수 없습니다.")
    return item


@router.delete("/positions/{position_id}", status_code=204)
def delete_position(position_id: UUID, service: JobImportsService = Depends(get_job_imports_service)):
    if not service.delete_position(position_id): raise HTTPException(status_code=404, detail="모집 직무를 찾을 수 없습니다.")
    return Response(status_code=204)


@router.post("/positions/{position_id}/save-to-jobs")
def save_position_to_jobs(position_id: UUID, service: JobImportsService = Depends(get_job_imports_service)):
    return service.save_position(position_id)


@router.post("/{import_id}/save-to-jobs")
def save_to_jobs(import_id: UUID, service: JobImportsService = Depends(get_job_imports_service)):
    return service.save_to_jobs(import_id)


@router.post("/save-to-jobs/batch")
def save_batch_to_jobs(payload: JobImportBatchRequest, service: JobImportsService = Depends(get_job_imports_service)):
    return service.save_batch(payload.position_ids)

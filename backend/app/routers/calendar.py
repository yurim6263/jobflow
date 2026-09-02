"""통합 캘린더 조회와 직접 등록한 일정의 CRUD API를 제공합니다."""

from datetime import datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status

from app.dependencies.auth import AuthenticatedUser, get_current_user
from app.models.calendar import (
    CalendarEventListResponse, PersonalEventCreate, PersonalEventResponse, PersonalEventUpdate,
)
from app.services.calendar import CalendarService

router = APIRouter(prefix="/calendar", tags=["calendar"])


def get_calendar_service(current_user: AuthenticatedUser = Depends(get_current_user)) -> CalendarService:
    return CalendarService(current_user.access_token, current_user.id)


@router.get("/events", response_model=CalendarEventListResponse)
def list_calendar_events(
    start: Annotated[datetime, Query()], end: Annotated[datetime, Query()],
    service: CalendarService = Depends(get_calendar_service),
) -> CalendarEventListResponse:
    if end <= start:
        raise HTTPException(status_code=400, detail="조회 종료일은 시작일보다 늦어야 합니다.")
    if (end - start).days > 93:
        raise HTTPException(status_code=400, detail="한 번에 최대 3개월까지 조회할 수 있습니다.")
    return CalendarEventListResponse(items=service.list_events(start, end))


@router.post("/personal-events", response_model=PersonalEventResponse, status_code=status.HTTP_201_CREATED)
def create_personal_event(
    payload: PersonalEventCreate, service: CalendarService = Depends(get_calendar_service),
) -> dict:
    return service.create_personal(payload)


@router.patch("/personal-events/{event_id}", response_model=PersonalEventResponse)
def update_personal_event(
    event_id: UUID, payload: PersonalEventUpdate, service: CalendarService = Depends(get_calendar_service),
) -> dict:
    event = service.update_personal(event_id, payload)
    if event is None:
        raise HTTPException(status_code=404, detail="개인 일정을 찾을 수 없습니다.")
    return event


@router.delete("/personal-events/{event_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_personal_event(
    event_id: UUID, service: CalendarService = Depends(get_calendar_service),
) -> Response:
    if not service.delete_personal(event_id):
        raise HTTPException(status_code=404, detail="개인 일정을 찾을 수 없습니다.")
    return Response(status_code=status.HTTP_204_NO_CONTENT)

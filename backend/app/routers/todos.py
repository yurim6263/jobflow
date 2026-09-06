"""Todo의 등록, 조회, 수정, 삭제 API 경로를 제공합니다."""

from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status

from app.dependencies.auth import AuthenticatedUser, get_current_user
from app.models.todo import TodoCreate, TodoListResponse, TodoPriority, TodoResponse, TodoUpdate
from app.services.todos import TodosService

router = APIRouter(prefix="/todos", tags=["todos"])


def get_todos_service(current_user: AuthenticatedUser = Depends(get_current_user)) -> TodosService:
    return TodosService(current_user.access_token, current_user.id)


@router.post("", response_model=TodoResponse, status_code=status.HTTP_201_CREATED)
def create_todo(payload: TodoCreate, service: TodosService = Depends(get_todos_service)) -> dict:
    return service.create(payload)


@router.get("", response_model=TodoListResponse)
def list_todos(
    service: TodosService = Depends(get_todos_service),
    search: Annotated[str | None, Query(min_length=1, max_length=100)] = None,
    completed: bool | None = None,
    priority: TodoPriority | None = None,
    period: Literal["today", "upcoming", "overdue"] | None = None,
    job_id: UUID | None = None,
    application_id: UUID | None = None,
    sort: Literal["created_at", "updated_at", "due_at", "priority", "title"] = "due_at",
    order: Literal["asc", "desc"] = "asc",
    limit: Annotated[int, Query(ge=1, le=500)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> TodoListResponse:
    items, total = service.list(search=search.strip() if search else None, completed=completed,
                                priority=priority, period=period, job_id=job_id,
                                application_id=application_id, sort=sort, order=order,
                                limit=limit, offset=offset)
    return TodoListResponse(items=items, total=total, limit=limit, offset=offset)


@router.get("/{todo_id}", response_model=TodoResponse)
def get_todo(todo_id: UUID, service: TodosService = Depends(get_todos_service)) -> dict:
    todo = service.get(todo_id)
    if todo is None:
        raise HTTPException(status_code=404, detail="Todo를 찾을 수 없습니다.")
    return todo


@router.patch("/{todo_id}", response_model=TodoResponse)
def update_todo(todo_id: UUID, payload: TodoUpdate, service: TodosService = Depends(get_todos_service)) -> dict:
    todo = service.update(todo_id, payload)
    if todo is None:
        raise HTTPException(status_code=404, detail="Todo를 찾을 수 없습니다.")
    return todo


@router.delete("/{todo_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_todo(todo_id: UUID, service: TodosService = Depends(get_todos_service)) -> Response:
    if not service.delete(todo_id):
        raise HTTPException(status_code=404, detail="Todo를 찾을 수 없습니다.")
    return Response(status_code=status.HTTP_204_NO_CONTENT)

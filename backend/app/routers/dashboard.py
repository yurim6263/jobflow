"""로그인 사용자의 Home Dashboard 통합 요약 API를 제공합니다."""

from fastapi import APIRouter, Depends

from app.dependencies.auth import AuthenticatedUser, get_current_user
from app.services.dashboard import DashboardService

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


def get_dashboard_service(current_user: AuthenticatedUser = Depends(get_current_user)) -> DashboardService:
    return DashboardService(current_user.access_token, current_user.id)


@router.get("/summary")
def get_dashboard_summary(service: DashboardService = Depends(get_dashboard_service)):
    return service.summary()

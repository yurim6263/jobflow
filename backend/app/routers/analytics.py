"""DB에 축적된 지원·준비 기록의 분석 API를 제공합니다."""

from datetime import date

from fastapi import APIRouter, Depends, HTTPException

from app.dependencies.auth import AuthenticatedUser, get_current_user
from app.services.analytics import AnalyticsService

router = APIRouter(prefix="/analytics", tags=["analytics"])


def get_analytics_service(current_user: AuthenticatedUser = Depends(get_current_user)) -> AnalyticsService:
    return AnalyticsService(current_user.access_token, current_user.id)


@router.get("/overview")
def get_overview(start_date: date | None = None, end_date: date | None = None, service: AnalyticsService = Depends(get_analytics_service)):
    if start_date and end_date and start_date > end_date:
        raise HTTPException(status_code=422, detail="시작일은 종료일보다 늦을 수 없습니다.")
    return service.overview(start_date, end_date)

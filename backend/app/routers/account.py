"""회원탈퇴 등 사용자 계정 관리 API 경로를 제공합니다."""

from typing import Any

from fastapi import APIRouter, Depends, Response, status

from app.core.supabase import get_supabase_client
from app.dependencies.auth import get_current_user

router = APIRouter(prefix="/account", tags=["account"])


@router.delete("", status_code=status.HTTP_204_NO_CONTENT)
def delete_account(current_user: Any = Depends(get_current_user)) -> Response:
    get_supabase_client().auth.admin.delete_user(str(current_user.id))
    return Response(status_code=status.HTTP_204_NO_CONTENT)

# 백엔드 서버가 정상 실행 중인지 알려주는 파일입니다.
# 프론트엔드와 서버의 연결 확인에 사용합니다.

from fastapi import APIRouter, HTTPException, status

from app.core.supabase import get_supabase_client

router = APIRouter(tags=["health"])


@router.get("/health/supabase")
def supabase_health_check() -> dict[str, str]:
    """Confirm that the backend can make a request to Supabase."""
    try:
        get_supabase_client().table("profiles").select("id").limit(1).execute()
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Supabase connection failed.",
        ) from exc

    return {"status": "ok", "service": "supabase"}


@router.get("/health")
async def health_check() -> dict[str, str]:
    return {"status": "ok", "message": "JobFlow API가 실행 중입니다."}

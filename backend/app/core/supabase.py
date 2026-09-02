# 백엔드에서 Supabase 데이터에 연결하는 파일입니다.
# 강한 권한의 비밀키는 이 파일을 통해서만 사용합니다.

from supabase import Client, create_client

from app.core.config import settings


def get_supabase_client() -> Client:
    if not settings.supabase_url or not settings.supabase_service_key:
        raise RuntimeError("백엔드 Supabase 설정값이 필요합니다.")
    return create_client(settings.supabase_url, settings.supabase_service_key)


def get_user_supabase_client(access_token: str) -> Client:
    """Create a request-scoped client whose PostgREST calls obey user RLS."""
    client = get_supabase_client()
    client.postgrest.auth(access_token)
    return client

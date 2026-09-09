# 백엔드 설정값을 읽고 관리하는 파일입니다.
# 비밀값을 코드에 직접 적지 않게 도와줍니다.

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "JobFlow API"
    frontend_url: str = "http://localhost:5173"
    supabase_url: str = ""
    supabase_service_key: str = ""
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


settings = Settings()

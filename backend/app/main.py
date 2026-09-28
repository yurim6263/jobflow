# FastAPI 백엔드가 시작되는 파일입니다.
# 주소 연결과 접속 허용 범위를 설정합니다.

import hashlib
import logging

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from postgrest.exceptions import APIError

from app.core.config import settings
from app.routers.account import router as account_router
from app.routers.analytics import router as analytics_router
from app.routers.applications import router as applications_router
from app.routers.calendar import router as calendar_router
from app.routers.career import router as career_router
from app.routers.documents import router as documents_router
from app.routers.dashboard import router as dashboard_router
from app.routers.health import router as health_router
from app.routers.jobs import router as jobs_router
from app.routers.job_imports import router as job_imports_router
from app.routers.interviews import router as interviews_router
from app.routers.todos import router as todos_router

logger = logging.getLogger("jobflow.api")

app = FastAPI(title=settings.app_name)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_url],
    allow_origin_regex=r"http://(localhost|127\.0\.0\.1|\[::1\]):\d+",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition", "ETag"],
)
app.include_router(health_router)
app.include_router(account_router)
app.include_router(analytics_router)
app.include_router(jobs_router)
app.include_router(applications_router)
app.include_router(todos_router)
app.include_router(calendar_router)
app.include_router(career_router)
app.include_router(documents_router)
app.include_router(interviews_router)
app.include_router(dashboard_router)
app.include_router(job_imports_router)


@app.middleware("http")
async def add_private_cache_validation(request: Request, call_next):
    """개인 GET 응답은 저장하되 ETag가 일치할 때 본문 전송을 생략합니다."""
    response = await call_next(request)
    content_type = response.headers.get("content-type", "")
    if (
        request.method != "GET"
        or response.status_code != 200
        or not request.headers.get("authorization")
        or not content_type.startswith("application/json")
    ):
        if request.method != "GET":
            response.headers["Cache-Control"] = "no-store"
        return response

    chunks = []
    async for chunk in response.body_iterator:
        chunks.append(chunk.encode() if isinstance(chunk, str) else chunk)
    body = b"".join(chunks)
    etag = f'"{hashlib.sha256(body).hexdigest()[:24]}"'
    headers = dict(response.headers)
    headers.update({"ETag": etag, "Cache-Control": "private, max-age=0, must-revalidate", "Vary": "Authorization"})
    if request.headers.get("if-none-match") == etag:
        return Response(status_code=304, headers={key: value for key, value in headers.items() if key.lower() not in ("content-length", "content-type")})
    return Response(content=body, status_code=response.status_code, headers=headers, media_type=response.media_type, background=response.background)


@app.exception_handler(APIError)
async def handle_supabase_error(request: Request, error: APIError) -> JSONResponse:
    logger.error(
        "Supabase API error: %s %s",
        request.method,
        request.url.path,
        exc_info=(type(error), error, error.__traceback__),
    )
    return JSONResponse(
        status_code=502,
        content={"message": "데이터베이스 요청을 처리하지 못했습니다."},
    )


@app.exception_handler(Exception)
async def handle_unexpected_error(request: Request, error: Exception) -> JSONResponse:
    logger.error(
        "Unexpected API error: %s %s",
        request.method,
        request.url.path,
        exc_info=(type(error), error, error.__traceback__),
    )
    return JSONResponse(status_code=500, content={"message": "서버에서 문제가 발생했습니다."})

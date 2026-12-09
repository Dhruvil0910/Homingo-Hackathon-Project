import logging
import os
import sys
from pathlib import Path

if __package__ in (None, ""):
    backend_dir = Path(__file__).resolve().parent.parent
    if str(backend_dir) not in sys.path:
        sys.path.insert(0, str(backend_dir))

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import IntegrityError, OperationalError, ProgrammingError, SQLAlchemyError

from app.api.analysis_routes import router as analysis_router
from app.api.routes import router as investigations_router
from app.config import settings

logger = logging.getLogger("uvicorn.error")

app = FastAPI(
    title="Pharma RCA API",
    version="0.1.0",
)

cors_origins = [
    origin.strip()
    for origin in settings.cors_origins.split(",")
    if origin.strip()
]
cors_origin_regex = (
    r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$"
    if settings.app_env == "development"
    else None
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_origin_regex=cors_origin_regex,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "PATCH", "OPTIONS"],
    allow_headers=["Content-Type", "X-Actor-Name", "Accept"],
)


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "no-referrer")
    return response


def describe_sqlalchemy_error(error: SQLAlchemyError) -> str:
    if isinstance(error, ProgrammingError):
        orig_text = str(getattr(error, "orig", "")).lower()
        if "does not exist" in orig_text:
            return "Database table or column is missing. Apply Alembic migrations to your Neon database."
        return "Database query failed due to a schema mismatch."

    if isinstance(error, IntegrityError):
        return "The request violated a database uniqueness or integrity constraint."

    orig_text = str(getattr(error, "orig", error)).lower()
    if "password authentication failed" in orig_text or "authentication" in orig_text:
        return "Database authentication failed. Verify the username and password in DATABASE_URL."
    if (
        "could not translate host name" in orig_text
        or "name or service not known" in orig_text
        or "getaddrinfo failed" in orig_text
    ):
        return "Database host could not be resolved. Check the hostname in DATABASE_URL and network access."
    if "timeout" in orig_text or "timed out" in orig_text:
        return "Database connection timed out. Neon may be waking up or unreachable on this network."
    if "channel_binding" in orig_text:
        return "Database channel_binding negotiation failed. Try removing channel_binding=require from DATABASE_URL."
    if "ssl" in orig_text or "certificate" in orig_text:
        return "Database SSL handshake failed. Ensure sslmode=require is set in DATABASE_URL."
    if isinstance(error, OperationalError) and "does not exist" in orig_text:
        return "The database specified in DATABASE_URL does not exist."
    return "Database connection failed. Check DATABASE_URL and database availability."


@app.exception_handler(SQLAlchemyError)
async def sqlalchemy_exception_handler(
    _request: Request,
    error: SQLAlchemyError,
) -> JSONResponse:
    detail = describe_sqlalchemy_error(error)
    orig = getattr(error, "orig", None)
    orig_name = type(orig).__name__
    if isinstance(error, ProgrammingError) and orig is not None:
        first_line = str(orig).splitlines()[0]
        logger.error("Database error (%s / %s): %s", type(error).__name__, orig_name, first_line)
    else:
        logger.error("Database error (%s / %s): %s", type(error).__name__, orig_name, detail)
    return JSONResponse(
        status_code=503,
        content={"detail": detail},
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(
    _request: Request,
    _error: Exception,
) -> JSONResponse:
    return JSONResponse(
        status_code=500,
        content={
            "detail": "Unexpected backend error. Check the FastAPI server terminal for details."
        },
    )


app.include_router(investigations_router)
app.include_router(analysis_router)


@app.get("/health", tags=["health"])
def health_check() -> dict[str, str]:
    return {
        "status": "ok",
        "environment": settings.app_env,
    }


def run_server() -> None:
    import uvicorn

    backend_dir = Path(__file__).resolve().parent.parent
    os.chdir(backend_dir)
    host = os.getenv("HOST", "127.0.0.1")
    port = int(os.getenv("PORT", "8000"))
    reload_enabled = "--reload" in sys.argv or os.getenv("UVICORN_RELOAD", "0") == "1"
    if reload_enabled:
        uvicorn.run("app.main:app", host=host, port=port, reload=True)
    else:
        uvicorn.run(app, host=host, port=port)


if __name__ == "__main__":
    run_server()

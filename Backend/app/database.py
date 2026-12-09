from functools import lru_cache

from sqlalchemy import Engine, create_engine

from app.config import settings


def normalize_database_url(database_url: str) -> str:
    cleaned = database_url.strip()
    if cleaned.lower().startswith("psql "):
        cleaned = cleaned[5:].strip()
    if len(cleaned) >= 2 and cleaned[0] == cleaned[-1] and cleaned[0] in ("'", '"'):
        cleaned = cleaned[1:-1].strip()
    if cleaned.startswith("postgres://"):
        return cleaned.replace("postgres://", "postgresql+psycopg://", 1)
    if cleaned.startswith("postgresql://"):
        return cleaned.replace("postgresql://", "postgresql+psycopg://", 1)
    if cleaned.startswith("postgresql+psycopg2://"):
        return cleaned.replace("postgresql+psycopg2://", "postgresql+psycopg://", 1)
    return cleaned


@lru_cache(maxsize=4)
def create_database_engine(database_url: str | None = None) -> Engine:
    resolved_url = database_url or settings.database_url
    if not resolved_url or not resolved_url.strip():
        raise RuntimeError("DATABASE_URL must be configured before using the database.")

    normalized = normalize_database_url(resolved_url)
    engine_kwargs: dict[str, object] = {
        "pool_pre_ping": True,
        "pool_recycle": 300,
    }
    if normalized.startswith("postgresql+psycopg://"):
        engine_kwargs["connect_args"] = {"connect_timeout": 15}

    return create_engine(normalized, **engine_kwargs)

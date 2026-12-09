import re
from collections.abc import Iterator

from fastapi import Header, HTTPException
from sqlalchemy.orm import Session

from app.database import create_database_engine

_HEADER_CONTROL_CHARS_RE = re.compile(r"[\x00-\x1f\x7f]")

def get_db_session() -> Iterator[Session]:
    try:
        engine = create_database_engine()
    except RuntimeError as error:
        raise HTTPException(
            status_code=503,
            detail="Database is not configured. Set DATABASE_URL to enable persistence.",
        ) from error

    with Session(engine) as session:
        yield session


def get_actor_name(
    actor_name: str = Header(..., alias="X-Actor-Name", max_length=255),
) -> str:
    cleaned = _HEADER_CONTROL_CHARS_RE.sub("", actor_name).strip()
    if not cleaned:
        raise HTTPException(status_code=422, detail="X-Actor-Name cannot be blank.")
    return cleaned

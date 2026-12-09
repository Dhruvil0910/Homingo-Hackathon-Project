from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.api.dependencies import get_db_session
from app.main import app
from app.models import Base


@pytest.fixture
def client() -> Iterator[TestClient]:
    engine = create_engine(
        "sqlite+pysqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    event.listen(
        engine,
        "connect",
        lambda connection, _: connection.execute("PRAGMA foreign_keys=ON"),
    )
    Base.metadata.create_all(engine)

    def override_database_session() -> Iterator[Session]:
        with Session(engine) as session:
            yield session

    app.dependency_overrides[get_db_session] = override_database_session
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.pop(get_db_session, None)
    engine.dispose()


@pytest.fixture
def actor_headers() -> dict[str, str]:
    return {"X-Actor-Name": "QA Reviewer"}


def create_investigation(
    client: TestClient,
    actor_headers: dict[str, str],
    deviation_code: str = "DEV-API-001",
    raw_input_text: str = "Dryer pressure dropped below the validated range.",
) -> dict:
    response = client.post(
        "/investigations",
        headers=actor_headers,
        json={
            "deviation_code": deviation_code,
            "title": "Dryer pressure excursion",
            "api_name": "API-Alpha",
            "batch_number": "B-2026-001",
            "source_type": "TEXT",
            "raw_input_text": raw_input_text,
        },
    )
    assert response.status_code == 201
    return response.json()

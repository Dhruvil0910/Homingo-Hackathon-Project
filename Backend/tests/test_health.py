from fastapi.testclient import TestClient
from sqlalchemy.exc import OperationalError, ProgrammingError

from app.api.dependencies import get_db_session
from app.main import app


def test_health_endpoint_reports_application_status() -> None:
    response = TestClient(app).get("/health")

    assert response.status_code == 200
    assert response.json()["status"] == "ok"
    assert response.headers.get("x-content-type-options") == "nosniff"
    assert response.headers.get("x-frame-options") == "DENY"
    assert response.headers.get("referrer-policy") == "no-referrer"


def test_dev_cors_allows_localhost_and_127_ports() -> None:
    client = TestClient(app)
    for origin in ("http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:5174"):
        response = client.get("/health", headers={"Origin": origin})
        assert response.status_code == 200
        assert response.headers.get("access-control-allow-origin") == origin


def test_database_errors_return_cors_enabled_503_json() -> None:
    def failing_session():
        raise OperationalError("SELECT 1", {}, Exception("connection refused"))

    app.dependency_overrides[get_db_session] = failing_session
    try:
        client = TestClient(app, raise_server_exceptions=False)
        response = client.get(
            "/investigations",
            headers={"Origin": "http://localhost:5173"},
        )
    finally:
        app.dependency_overrides.pop(get_db_session, None)

    assert response.status_code == 503
    assert response.headers.get("access-control-allow-origin") == "http://localhost:5173"
    assert "Database connection failed" in response.json()["detail"]


def test_missing_schema_error_reports_migration_hint() -> None:
    def missing_table_session():
        raise ProgrammingError(
            "SELECT * FROM investigations",
            {},
            Exception('relation "investigations" does not exist'),
        )

    app.dependency_overrides[get_db_session] = missing_table_session
    try:
        client = TestClient(app, raise_server_exceptions=False)
        response = client.get("/investigations")
    finally:
        app.dependency_overrides.pop(get_db_session, None)

    assert response.status_code == 503
    assert "Alembic migrations" in response.json()["detail"]

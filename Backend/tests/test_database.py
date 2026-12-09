import pytest

from app.database import normalize_database_url


@pytest.mark.parametrize(
    ("input_url", "expected_url"),
    [
        (
            "postgresql://user:pass@host/db?sslmode=require",
            "postgresql+psycopg://user:pass@host/db?sslmode=require",
        ),
        (
            "postgres://user:pass@host/db",
            "postgresql+psycopg://user:pass@host/db",
        ),
        (
            "  psql 'postgresql://user:pass@host/db?sslmode=require'  ",
            "postgresql+psycopg://user:pass@host/db?sslmode=require",
        ),
        (
            "postgresql+psycopg2://user:pass@host/db",
            "postgresql+psycopg://user:pass@host/db",
        ),
        ("sqlite+pysqlite:///:memory:", "sqlite+pysqlite:///:memory:"),
    ],
)
def test_database_url_uses_installed_psycopg_driver_only_for_postgres(
    input_url: str,
    expected_url: str,
) -> None:
    assert normalize_database_url(input_url) == expected_url

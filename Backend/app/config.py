from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_ENV_FILE = Path(__file__).resolve().parent.parent / ".env"


class Settings(BaseSettings):
    app_env: str = "development"
    database_url: str | None = None
    n8n_webhook_url: str | None = None
    n8n_webhook_token: str | None = None
    n8n_timeout_seconds: float = Field(default=60, gt=0, le=300)
    cors_origins: str = "http://localhost:5173"
    max_pdf_size_bytes: int = Field(
        default=10 * 1024 * 1024,
        gt=0,
        le=100 * 1024 * 1024,
    )
    max_incident_text_chars: int = Field(default=100_000, gt=0, le=100_000)

    model_config = SettingsConfigDict(
        env_file=(str(BACKEND_ENV_FILE), ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )


settings = Settings()

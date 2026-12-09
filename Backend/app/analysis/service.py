from __future__ import annotations

from typing import Any, Protocol

import httpx
from pydantic import ValidationError

from app.analysis.contracts import N8nAnalysisResponse, adapt_n8n_response_payload
from app.config import settings

MAX_N8N_RESPONSE_BYTES = 512 * 1024

class AnalysisUnavailableError(Exception):
    pass


class AnalysisServiceError(Exception):
    pass


class AnalysisService(Protocol):
    def analyze(self, payload: dict[str, Any]) -> N8nAnalysisResponse:
        ...


class N8nAnalysisService:
    def analyze(self, payload: dict[str, Any]) -> N8nAnalysisResponse:
        if not settings.n8n_webhook_url:
            raise AnalysisUnavailableError("The n8n webhook is not configured.")

        headers = {"Accept": "application/json"}
        if settings.n8n_webhook_token:
            headers["Authorization"] = f"Bearer {settings.n8n_webhook_token}"

        try:
            response = httpx.post(
                settings.n8n_webhook_url,
                json=payload,
                headers=headers,
                timeout=settings.n8n_timeout_seconds,
            )
            response.raise_for_status()
            if len(getattr(response, "content", b"")) > MAX_N8N_RESPONSE_BYTES:
                raise AnalysisServiceError("The n8n webhook response exceeded the size limit.")
            body = response.json()
        except httpx.ConnectTimeout as error:
            raise AnalysisServiceError(
                "Sorry, Server is not reachable. Please Try again later!"
            ) from error
        except httpx.TimeoutException as error:
            raise AnalysisServiceError("The n8n webhook timed out.") from error
        except httpx.HTTPStatusError as error:
            if error.response.status_code in (502, 503, 504):
                raise AnalysisServiceError(
                    "Sorry, Server is not reachable. Please Try again later!"
                ) from error
            raise AnalysisServiceError(
                f"The n8n webhook returned HTTP {error.response.status_code}."
            ) from error
        except httpx.RequestError as error:
            raise AnalysisServiceError(
                "Sorry, Server is not reachable. Please Try again later!"
            ) from error
        except ValueError as error:
            raise AnalysisServiceError("The n8n webhook did not return valid JSON.") from error

        try:
            adapted = adapt_n8n_response_payload(body)
            return N8nAnalysisResponse.model_validate(adapted)
        except (ValueError, ValidationError) as error:
            raise AnalysisServiceError(
                f"The n8n response does not match the RCA JSON contract: {error}"
            ) from error


def get_analysis_service() -> AnalysisService:
    return N8nAnalysisService()

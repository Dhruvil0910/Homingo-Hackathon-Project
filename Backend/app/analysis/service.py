from __future__ import annotations

from typing import Any, Protocol

import httpx
from pydantic import ValidationError

from app.analysis.contracts import (
    INVALID_USER_INPUT_MESSAGE,
    N8nAnalysisResponse,
    adapt_n8n_response_payload,
    looks_like_refusal_message,
)
from app.config import settings

MAX_N8N_RESPONSE_BYTES = 512 * 1024
SERVER_UNREACHABLE_MESSAGE = "Sorry, Server is not reachable. Please Try again later!"


class AnalysisUnavailableError(Exception):
    pass


class AnalysisInputError(Exception):
    pass


class AnalysisServiceError(Exception):
    pass


def _extract_error_message(response: httpx.Response) -> str | None:
    content_type = (response.headers.get("content-type") or "").lower()
    try:
        raw_body = response.content
    except Exception:
        return None
    if not raw_body:
        return None
    if "json" not in content_type and not raw_body.lstrip().startswith((b"{", b"[")):
        return None
    try:
        payload = response.json()
    except ValueError:
        return None
    if isinstance(payload, list) and len(payload) == 1:
        payload = payload[0]
    if not isinstance(payload, dict):
        return None
    for key in ("detail", "message", "error", "reason", "analysis_summary"):
        value = payload.get(key)
        if isinstance(value, str) and value.strip():
            return value.strip()
    return None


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
        except (httpx.ConnectTimeout, httpx.ConnectError) as error:
            raise AnalysisServiceError(SERVER_UNREACHABLE_MESSAGE) from error
        except httpx.TimeoutException as error:
            raise AnalysisServiceError("The n8n webhook timed out.") from error
        except httpx.HTTPStatusError as error:
            status_code = error.response.status_code
            extracted = _extract_error_message(error.response)
            if status_code in (400, 422):
                raise AnalysisInputError(extracted or INVALID_USER_INPUT_MESSAGE) from error
            if status_code in (502, 503, 504):
                if extracted:
                    if looks_like_refusal_message(extracted):
                        raise AnalysisInputError(extracted) from error
                    raise AnalysisServiceError(extracted) from error
                raise AnalysisServiceError(SERVER_UNREACHABLE_MESSAGE) from error
            if extracted and looks_like_refusal_message(extracted):
                raise AnalysisInputError(extracted) from error
            raise AnalysisServiceError(
                extracted or f"The n8n webhook returned HTTP {status_code}."
            ) from error
        except httpx.RequestError as error:
            raise AnalysisServiceError(
                "The connection to the analysis service was interrupted while processing your input. Please try again."
            ) from error
        except ValueError as error:
            raise AnalysisServiceError("The n8n webhook did not return valid JSON.") from error

        try:
            adapted = adapt_n8n_response_payload(body)
        except ValueError as error:
            raise AnalysisServiceError(
                f"The n8n response does not match the RCA JSON contract: {error}"
            ) from error

        try:
            return N8nAnalysisResponse.model_validate(adapted)
        except ValidationError as error:
            if isinstance(adapted, dict):
                for key in ("analysis_summary", "detail", "message", "error"):
                    candidate = adapted.get(key)
                    if isinstance(candidate, str) and looks_like_refusal_message(candidate):
                        raise AnalysisInputError(candidate.strip()) from error
            raise AnalysisServiceError(
                f"The n8n response does not match the RCA JSON contract: {error}"
            ) from error


def get_analysis_service() -> AnalysisService:
    return N8nAnalysisService()

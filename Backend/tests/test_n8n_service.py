from typing import Any

import httpx
import pytest

from app.analysis.service import AnalysisServiceError, N8nAnalysisService
from app.config import settings


def canonical_payload() -> dict[str, Any]:
    return {
        "investigation_fields": {
            "deviation_code": None,
            "title": "Excursion",
            "api_name": None,
            "batch_number": None,
            "equipment_id": None,
            "severity": None,
        },
        "selected_method": "BOTH",
        "analysis_summary": "Analysis complete.",
        "five_whys": [],
        "fishbone": {},
        "root_causes": [],
        "contributing_factors": [],
        "missing_evidence": [],
        "capa_items": [],
    }


class FakeResponse:
    def __init__(self, body: Any, content: bytes = b"{}") -> None:
        self._body = body
        self.content = content

    def raise_for_status(self) -> None:
        return None

    def json(self) -> Any:
        return self._body


def test_service_posts_to_configured_webhook_with_optional_bearer_auth(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "n8n_webhook_url", "https://n8n.example/webhook/test")
    monkeypatch.setattr(settings, "n8n_webhook_token", "test-token")
    calls: list[dict[str, Any]] = []

    def fake_post(url: str, **kwargs: Any) -> FakeResponse:
        calls.append({"url": url, **kwargs})
        return FakeResponse(canonical_payload())

    monkeypatch.setattr("app.analysis.service.httpx.post", fake_post)
    request_payload = {"event": "rca.analyze", "investigation": {"raw_input_text": "text"}}

    result = N8nAnalysisService().analyze(request_payload)

    assert result.analysis_summary == "Analysis complete."
    assert result.investigation_fields.title == "Excursion"
    assert calls[0]["url"] == "https://n8n.example/webhook/test"
    assert calls[0]["json"] == request_payload
    assert calls[0]["headers"]["Authorization"] == "Bearer test-token"


def test_service_unwraps_wrapped_n8n_output_and_surfaces_timeouts(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "n8n_webhook_url", "https://n8n.example/webhook/test")
    monkeypatch.setattr(settings, "n8n_webhook_token", None)

    monkeypatch.setattr(
        "app.analysis.service.httpx.post",
        lambda *args, **kwargs: FakeResponse([{"output": canonical_payload()}]),
    )
    unwrapped = N8nAnalysisService().analyze({})
    assert unwrapped.analysis_summary == "Analysis complete."

    def raise_timeout(*args: Any, **kwargs: Any) -> FakeResponse:
        raise httpx.ReadTimeout("timed out")

    monkeypatch.setattr("app.analysis.service.httpx.post", raise_timeout)
    with pytest.raises(AnalysisServiceError, match="timed out"):
        N8nAnalysisService().analyze({})


def test_service_rejects_oversized_response_payload(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "n8n_webhook_url", "https://n8n.example/webhook/test")
    monkeypatch.setattr(
        "app.analysis.service.httpx.post",
        lambda *args, **kwargs: FakeResponse(canonical_payload(), content=b"x" * (600 * 1024)),
    )

    with pytest.raises(AnalysisServiceError, match="size limit"):
        N8nAnalysisService().analyze({})


def test_service_fails_clearly_when_webhook_is_not_configured(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from app.analysis.service import AnalysisUnavailableError

    monkeypatch.setattr(settings, "n8n_webhook_url", None)

    with pytest.raises(AnalysisUnavailableError, match="not configured"):
        N8nAnalysisService().analyze({})


@pytest.mark.parametrize(
    "exc",
    [
        httpx.ConnectError("connection refused"),
        httpx.ConnectTimeout("connect timed out"),
    ],
)
def test_service_reports_friendly_message_when_webhook_is_unreachable(
    monkeypatch: pytest.MonkeyPatch,
    exc: Exception,
) -> None:
    monkeypatch.setattr(settings, "n8n_webhook_url", "https://n8n.example/webhook/test")

    def raise_unreachable(*args: Any, **kwargs: Any) -> FakeResponse:
        raise exc

    monkeypatch.setattr("app.analysis.service.httpx.post", raise_unreachable)

    with pytest.raises(
        AnalysisServiceError,
        match="Sorry, Server is not reachable. Please Try again later!",
    ):
        N8nAnalysisService().analyze({})


def test_service_raises_input_error_for_4xx_refusal_and_preserves_stream_interrupt_message(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from app.analysis.service import AnalysisInputError

    monkeypatch.setattr(settings, "n8n_webhook_url", "https://n8n.example/webhook/test")
    req = httpx.Request("POST", "https://n8n.example/webhook/test")

    resp_422 = httpx.Response(422, request=req, json={"detail": "Invalid user input supplied."})
    monkeypatch.setattr("app.analysis.service.httpx.post", lambda *args, **kwargs: resp_422)
    with pytest.raises(AnalysisInputError, match="Invalid user input"):
        N8nAnalysisService().analyze({})

    resp_200_refusal = FakeResponse({"analysis_summary": "Invalid input: no deviation present."})
    monkeypatch.setattr("app.analysis.service.httpx.post", lambda *args, **kwargs: resp_200_refusal)
    with pytest.raises(AnalysisInputError, match="Invalid input"):
        N8nAnalysisService().analyze({})

    def raise_protocol_error(*args: Any, **kwargs: Any) -> FakeResponse:
        raise httpx.RemoteProtocolError("peer closed connection", request=req)

    monkeypatch.setattr("app.analysis.service.httpx.post", raise_protocol_error)
    with pytest.raises(AnalysisServiceError, match="interrupted"):
        N8nAnalysisService().analyze({})


def test_service_reports_friendly_message_on_502_503_504_from_webhook(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "n8n_webhook_url", "https://n8n.example/webhook/test")

    req = httpx.Request("POST", "https://n8n.example/webhook/test")
    resp = httpx.Response(503, request=req)
    monkeypatch.setattr("app.analysis.service.httpx.post", lambda *args, **kwargs: resp)

    with pytest.raises(
        AnalysisServiceError,
        match="Sorry, Server is not reachable. Please Try again later!",
    ):
        N8nAnalysisService().analyze({})


def test_service_raises_input_error_for_4xx_refusal_and_preserves_stream_interrupt_message(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from app.analysis.service import AnalysisInputError

    monkeypatch.setattr(settings, "n8n_webhook_url", "https://n8n.example/webhook/test")
    req = httpx.Request("POST", "https://n8n.example/webhook/test")

    resp_422 = httpx.Response(422, request=req, json={"detail": "Invalid user input supplied."})
    monkeypatch.setattr("app.analysis.service.httpx.post", lambda *args, **kwargs: resp_422)
    with pytest.raises(AnalysisInputError, match="Invalid user input"):
        N8nAnalysisService().analyze({})

    resp_200_refusal = FakeResponse({"analysis_summary": "Invalid input: no deviation present."})
    monkeypatch.setattr("app.analysis.service.httpx.post", lambda *args, **kwargs: resp_200_refusal)
    with pytest.raises(AnalysisInputError, match="Invalid input"):
        N8nAnalysisService().analyze({})

    def raise_protocol_error(*args: Any, **kwargs: Any) -> FakeResponse:
        raise httpx.RemoteProtocolError("peer closed connection", request=req)

    monkeypatch.setattr("app.analysis.service.httpx.post", raise_protocol_error)
    with pytest.raises(AnalysisServiceError, match="interrupted"):
        N8nAnalysisService().analyze({})

from __future__ import annotations

from typing import Any

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.api.schemas import (
    BoundedNoteStr,
    CapaItemData,
    ExtractedInvestigationFields,
    FishboneDict,
    RootCauseItem,
    SanitizedStr,
    SelectedMethod,
    WhyItem,
)

_WRAPPER_KEYS = ("output", "data", "result", "response", "json", "body")


def adapt_n8n_response_payload(raw_body: Any) -> dict[str, Any]:
    """Unwrap common single-item or envelope wrappers around the canonical n8n JSON."""
    candidate = raw_body
    if isinstance(candidate, list):
        if len(candidate) != 1 or not isinstance(candidate[0], dict):
            raise ValueError(
                "The n8n webhook response list must contain exactly one JSON object."
            )
        candidate = candidate[0]

    if not isinstance(candidate, dict):
        raise ValueError("The n8n webhook response must be a JSON object.")

    if "investigation_fields" not in candidate and len(candidate) == 1:
        key, inner = next(iter(candidate.items()))
        if key in _WRAPPER_KEYS and isinstance(inner, dict):
            candidate = inner

    return candidate


class N8nAnalysisResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    investigation_fields: ExtractedInvestigationFields
    selected_method: SelectedMethod
    analysis_summary: SanitizedStr = Field(min_length=1, max_length=8_000)
    five_whys: list[WhyItem] = Field(max_length=25)
    fishbone: FishboneDict
    root_causes: list[RootCauseItem] = Field(max_length=25)
    contributing_factors: list[BoundedNoteStr] = Field(max_length=50)
    missing_evidence: list[BoundedNoteStr] = Field(max_length=50)
    capa_items: list[CapaItemData] = Field(max_length=25)

    @model_validator(mode="after")
    def require_ai_suggestions_to_be_unverified(self) -> N8nAnalysisResponse:
        if any(not cause.is_ai_suggested for cause in self.root_causes):
            raise ValueError("n8n root causes must be marked as AI suggested.")
        if any(cause.verification_status != "UNVERIFIED" for cause in self.root_causes):
            raise ValueError("n8n must return root causes as UNVERIFIED.")
        if any(not item.is_ai_suggested for item in self.capa_items):
            raise ValueError("n8n CAPA items must be marked as AI suggested.")
        return self

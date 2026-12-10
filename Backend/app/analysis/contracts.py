from __future__ import annotations

import re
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

INVALID_USER_INPUT_MESSAGE = (
    "Invalid user input. Please enter a clear pharmaceutical deviation, "
    "complaint, or incident description (at least a short sentence describing what happened)."
)

_ALPHA_WORD_RE = re.compile(r"[A-Za-z]{2,}")

REFUSAL_PHRASES = (
    "invalid input",
    "invalid user input",
    "not valid",
    "not a valid",
    "no valid deviation",
    "no deviation event",
    "no deviation details",
    "no deviation",
    "not a deviation",
    "not a pharmaceutical",
    "no factual extraction",
    "impossible to perform",
    "random characters",
    "meaningless",
    "nonsense",
    "unintelligible",
    "cannot extract",
    "cannot perform",
    "cannot analyze",
    "unable to analyze",
    "cannot determine",
    "cannot identify",
    "cannot generate",
    "insufficient information",
    "no incident details",
    "unable to perform",
    "does not describe",
    "does not contain",
    "no actionable",
    "please provide",
    "unrelated",
)


def validate_incident_source_text(text: str) -> str | None:
    """Return an error detail if typed/pasted incident text is clearly invalid input."""
    stripped = text.strip()
    if not stripped:
        return "Enter incident or email text before running analysis."
    alpha_words = _ALPHA_WORD_RE.findall(stripped)
    if len(stripped) < 10 or len(alpha_words) < 2:
        return INVALID_USER_INPUT_MESSAGE
    return None


def looks_like_refusal_message(text: str | None) -> bool:
    if not text:
        return False
    lowered = text.lower()
    return any(phrase in lowered for phrase in REFUSAL_PHRASES)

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

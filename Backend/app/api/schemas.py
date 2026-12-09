from __future__ import annotations

import json
import re
from datetime import date, datetime
from typing import Annotated, Any, Literal
from uuid import UUID, uuid4

from pydantic import (
    AfterValidator,
    BaseModel,
    BeforeValidator,
    ConfigDict,
    Field,
    StringConstraints,
    field_validator,
    model_validator,
)

from app.models import (
    CapaType,
    InvestigationStatus,
    SelectedMethod,
    SourceType,
)

_CONTROL_CHARS_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")
_PLACEHOLDER_DEVIATION_CODES = {
    "n/a",
    "na",
    "none",
    "null",
    "unknown",
    "tbd",
    "not specified",
    "not provided",
    "unavailable",
    "pending",
    "-",
}


def sanitize_text(value: str) -> str:
    return _CONTROL_CHARS_RE.sub("", value)


def _sanitize_if_str(value: Any) -> Any:
    return sanitize_text(value) if isinstance(value, str) else value


def normalize_optional_str(value: Any) -> str | None:
    if value is None:
        return None
    if not isinstance(value, str):
        raise ValueError("Expected a string or null.")
    stripped = sanitize_text(value).strip()
    return stripped or None


def validate_fishbone_payload(value: dict[str, Any]) -> dict[str, Any]:
    if len(value) > 20:
        raise ValueError("Fishbone cannot contain more than 20 categories.")
    cleaned: dict[str, Any] = {}
    for key, entry in value.items():
        if not isinstance(key, str) or not key.strip() or len(key.strip()) > 100:
            raise ValueError("Fishbone category keys must be non-empty strings (max 100 chars).")
        clean_key = sanitize_text(key).strip()
        if isinstance(entry, list):
            if len(entry) > 50:
                raise ValueError("Fishbone category lists cannot exceed 50 items.")
            cleaned[clean_key] = [
                sanitize_text(item) if isinstance(item, str) else item for item in entry
            ]
        elif isinstance(entry, str):
            cleaned[clean_key] = sanitize_text(entry)
        else:
            cleaned[clean_key] = entry
    if len(json.dumps(cleaned)) > 50_000:
        raise ValueError("Fishbone payload exceeds maximum allowed size.")
    return cleaned


SanitizedStr = Annotated[str, BeforeValidator(_sanitize_if_str)]
OptionalCleanStr = Annotated[str | None, BeforeValidator(normalize_optional_str)]
BoundedNoteStr = Annotated[
    str,
    BeforeValidator(_sanitize_if_str),
    StringConstraints(strip_whitespace=True, max_length=1_000),
]
FishboneDict = Annotated[dict[str, Any], AfterValidator(validate_fishbone_payload)]


class APIModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class InvestigationCreate(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    deviation_code: str = Field(min_length=1, max_length=255)
    title: str = Field(min_length=1, max_length=255)
    api_name: str | None = None
    batch_number: str | None = None
    equipment_id: str | None = None
    severity: str | None = None
    source_type: SourceType | None = None
    raw_input_text: SanitizedStr | None = Field(default=None, max_length=100_000)


class InvestigationUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    title: str | None = Field(default=None, min_length=1, max_length=255)
    api_name: str | None = None
    batch_number: str | None = None
    equipment_id: str | None = None
    severity: str | None = None
    source_type: SourceType | None = None
    raw_input_text: SanitizedStr | None = Field(default=None, max_length=100_000)


class InvestigationSummary(APIModel):
    id: UUID
    deviation_code: str
    title: str
    api_name: str | None
    batch_number: str | None
    severity: str | None
    status: InvestigationStatus
    source_type: SourceType | None
    created_at: datetime


class WhyItem(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    question: str = Field(min_length=1, max_length=2_000)
    answer: str = Field(min_length=1, max_length=4_000)
    evidence_ref: str | None = None


RootCauseStatus = Literal["UNVERIFIED", "VERIFIED", "REJECTED"]


class RootCauseItem(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    id: str = Field(default_factory=lambda: str(uuid4()), min_length=1, max_length=100)
    text: str = Field(min_length=1, max_length=4_000)
    evidence_ref: str | None = None
    is_ai_suggested: bool = True
    verification_status: RootCauseStatus = "UNVERIFIED"


class CapaItemData(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    capa_type: CapaType
    description: str = Field(min_length=1, max_length=4_000)
    rationale: str | None = None
    owner_name: str | None = None
    due_date: date | None = None
    effectiveness_criteria: str | None = None
    is_ai_suggested: bool = False


class CapaItemCreate(CapaItemData):
    pass


class CapaItemUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    capa_type: CapaType | None = None
    description: str | None = Field(default=None, min_length=1, max_length=4_000)
    rationale: str | None = None
    owner_name: str | None = None
    due_date: date | None = None
    effectiveness_criteria: str | None = None
    is_ai_suggested: bool | None = None

    @field_validator("description")
    @classmethod
    def reject_blank_description(cls, value: str | None) -> str | None:
        if value is not None and not value.strip():
            raise ValueError("Description cannot be blank.")
        return value


class CapaItemRead(APIModel):
    id: UUID
    investigation_id: UUID
    capa_type: CapaType
    description: str
    rationale: str | None
    owner_name: str | None
    due_date: date | None
    effectiveness_criteria: str | None
    is_ai_suggested: bool
    is_approved: bool


class RcaAnalysisUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    selected_method: SelectedMethod
    five_whys: list[WhyItem] = Field(default_factory=list, max_length=25)
    fishbone: FishboneDict = Field(default_factory=dict)
    root_causes: list[RootCauseItem] = Field(default_factory=list, max_length=25)
    contributing_factors: list[BoundedNoteStr] = Field(default_factory=list, max_length=50)
    missing_evidence: list[BoundedNoteStr] = Field(default_factory=list, max_length=50)


class RcaAnalysisRead(APIModel):
    id: UUID
    investigation_id: UUID
    selected_method: SelectedMethod | None
    five_whys: list[dict[str, Any]]
    fishbone: dict[str, Any]
    root_causes: list[dict[str, Any]]
    contributing_factors: list[Any]
    missing_evidence: list[Any]
    updated_at: datetime


class AuditLogRead(APIModel):
    id: UUID
    investigation_id: UUID
    actor_name: str
    action_type: str
    before_state: dict[str, Any] | None
    after_state: dict[str, Any] | None
    created_at: datetime


class InvestigationRead(InvestigationSummary):
    equipment_id: str | None
    raw_input_text: str | None
    ai_raw_output: dict[str, Any] | None
    reviewed_by: str | None
    approved_at: datetime | None
    rca_analysis: RcaAnalysisRead | None
    capa_items: list[CapaItemRead]
    audit_logs: list[AuditLogRead]


class AnalyzeInvestigationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    selected_method: SelectedMethod = SelectedMethod.BOTH


class ExtractedInvestigationFields(BaseModel):
    model_config = ConfigDict(extra="forbid")

    deviation_code: OptionalCleanStr = Field(default=None, max_length=255)
    title: OptionalCleanStr = Field(default=None, max_length=255)
    api_name: OptionalCleanStr = Field(default=None, max_length=255)
    batch_number: OptionalCleanStr = Field(default=None, max_length=255)
    equipment_id: OptionalCleanStr = Field(default=None, max_length=255)
    severity: OptionalCleanStr = Field(default=None, max_length=255)

    @field_validator("deviation_code")
    @classmethod
    def reject_placeholder_deviation_code(cls, value: str | None) -> str | None:
        if value is not None and value.lower() in _PLACEHOLDER_DEVIATION_CODES:
            return None
        return value


class AnalysisPreviewRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    source_type: SourceType
    selected_method: SelectedMethod = SelectedMethod.BOTH
    raw_input_text: SanitizedStr = Field(min_length=1, max_length=100_000)


class AnalysisPreviewResponse(BaseModel):
    source_type: SourceType
    raw_input_text: str
    investigation_fields: ExtractedInvestigationFields
    selected_method: SelectedMethod
    analysis_summary: str
    five_whys: list[WhyItem]
    fishbone: dict[str, Any]
    root_causes: list[RootCauseItem]
    contributing_factors: list[str]
    missing_evidence: list[str]
    capa_items: list[CapaItemData]
    ai_raw_output: dict[str, Any]


class ReviewedInvestigationCreate(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    deviation_code: SanitizedStr = Field(min_length=1, max_length=255)
    title: SanitizedStr = Field(min_length=1, max_length=255)
    api_name: OptionalCleanStr = Field(default=None, max_length=255)
    batch_number: OptionalCleanStr = Field(default=None, max_length=255)
    equipment_id: OptionalCleanStr = Field(default=None, max_length=255)
    severity: OptionalCleanStr = Field(default=None, max_length=255)
    source_type: SourceType
    raw_input_text: SanitizedStr = Field(min_length=1, max_length=100_000)
    selected_method: SelectedMethod
    five_whys: list[WhyItem] = Field(default_factory=list, max_length=25)
    fishbone: FishboneDict = Field(default_factory=dict)
    root_causes: list[RootCauseItem] = Field(default_factory=list, max_length=25)
    contributing_factors: list[BoundedNoteStr] = Field(default_factory=list, max_length=50)
    missing_evidence: list[BoundedNoteStr] = Field(default_factory=list, max_length=50)
    capa_items: list[CapaItemData] = Field(default_factory=list, max_length=25)
    ai_raw_output: dict[str, Any]

    @field_validator("ai_raw_output")
    @classmethod
    def validate_ai_raw_output(cls, value: dict[str, Any]) -> dict[str, Any]:
        from app.analysis.contracts import N8nAnalysisResponse

        validated = N8nAnalysisResponse.model_validate(value)
        return validated.model_dump(mode="json")

    @model_validator(mode="after")
    def enforce_unverified_ai_causes(self) -> ReviewedInvestigationCreate:
        if any(
            cause.is_ai_suggested and cause.verification_status != "UNVERIFIED"
            for cause in self.root_causes
        ):
            raise ValueError(
                "AI-suggested root causes must remain UNVERIFIED when saving a reviewed preview."
            )
        return self

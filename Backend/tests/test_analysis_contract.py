from copy import deepcopy

import pytest
from pydantic import ValidationError

from app.analysis.contracts import N8nAnalysisResponse, adapt_n8n_response_payload


def valid_n8n_result() -> dict:
    return {
        "investigation_fields": {
            "deviation_code": None,
            "title": "Dryer pressure drop during Batch B-2026-001",
            "api_name": "API-Alpha",
            "batch_number": "B-2026-001",
            "equipment_id": "DR-101",
            "severity": "Major",
        },
        "selected_method": "BOTH",
        "analysis_summary": "Review the process-control excursion.",
        "five_whys": [],
        "fishbone": {},
        "root_causes": [
            {
                "id": "cause-1",
                "text": "No alarm detected the pressure drop.",
                "evidence_ref": None,
                "is_ai_suggested": True,
                "verification_status": "UNVERIFIED",
            }
        ],
        "contributing_factors": [],
        "missing_evidence": [],
        "capa_items": [
            {
                "capa_type": "CORRECTIVE",
                "description": "Review the alarm configuration.",
                "rationale": None,
                "owner_name": None,
                "due_date": None,
                "effectiveness_criteria": None,
                "is_ai_suggested": True,
            }
        ],
    }


def test_n8n_contract_accepts_only_unverified_ai_suggestions() -> None:
    response = N8nAnalysisResponse.model_validate(valid_n8n_result())

    assert response.investigation_fields.deviation_code is None
    assert response.investigation_fields.title == "Dryer pressure drop during Batch B-2026-001"
    assert response.selected_method == "BOTH"
    assert response.root_causes[0].verification_status == "UNVERIFIED"
    assert response.capa_items[0].is_ai_suggested is True


def test_n8n_contract_normalizes_blank_and_placeholder_deviation_codes_to_none() -> None:
    for raw_code in ("   ", "N/A", "TBD", "unknown", "Not Provided", "NULL"):
        payload = valid_n8n_result()
        payload["investigation_fields"]["deviation_code"] = raw_code
        payload["investigation_fields"]["equipment_id"] = ""

        response = N8nAnalysisResponse.model_validate(payload)

        assert response.investigation_fields.deviation_code is None
        assert response.investigation_fields.equipment_id is None


def test_n8n_contract_rejects_oversized_fishbone_and_unbounded_lists() -> None:
    payload = valid_n8n_result()
    payload["fishbone"] = {f"Category-{i}": ["item"] for i in range(25)}
    with pytest.raises(ValidationError):
        N8nAnalysisResponse.model_validate(payload)

    long_factors = valid_n8n_result()
    long_factors["contributing_factors"] = [f"factor-{i}" for i in range(55)]
    with pytest.raises(ValidationError):
        N8nAnalysisResponse.model_validate(long_factors)


def test_adapter_unwraps_common_single_item_and_output_envelopes() -> None:
    canonical = valid_n8n_result()

    unwrapped_list = adapt_n8n_response_payload([canonical])
    unwrapped_output = adapt_n8n_response_payload({"output": canonical})

    assert N8nAnalysisResponse.model_validate(unwrapped_list).analysis_summary == canonical["analysis_summary"]
    assert N8nAnalysisResponse.model_validate(unwrapped_output).analysis_summary == canonical["analysis_summary"]


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("unexpected", True),
        ("selected_method", "INVALID"),
    ],
)
def test_n8n_contract_rejects_unknown_fields_and_methods(
    field: str,
    value: object,
) -> None:
    payload = valid_n8n_result()
    payload[field] = value
    with pytest.raises(ValidationError):
        N8nAnalysisResponse.model_validate(payload)


def test_n8n_contract_rejects_missing_required_sections() -> None:
    payload = valid_n8n_result()
    del payload["investigation_fields"]
    with pytest.raises(ValidationError):
        N8nAnalysisResponse.model_validate(payload)

    missing_causes = valid_n8n_result()
    del missing_causes["root_causes"]
    with pytest.raises(ValidationError):
        N8nAnalysisResponse.model_validate(missing_causes)


def test_n8n_contract_rejects_ai_preverification_and_unmarked_suggestions() -> None:
    payload = deepcopy(valid_n8n_result())
    payload["root_causes"][0]["verification_status"] = "VERIFIED"
    with pytest.raises(ValidationError):
        N8nAnalysisResponse.model_validate(payload)

    unmarked_cause = deepcopy(valid_n8n_result())
    unmarked_cause["root_causes"][0]["is_ai_suggested"] = False
    with pytest.raises(ValidationError):
        N8nAnalysisResponse.model_validate(unmarked_cause)

    unmarked_capa = deepcopy(valid_n8n_result())
    unmarked_capa["capa_items"][0]["is_ai_suggested"] = False
    with pytest.raises(ValidationError):
        N8nAnalysisResponse.model_validate(unmarked_capa)

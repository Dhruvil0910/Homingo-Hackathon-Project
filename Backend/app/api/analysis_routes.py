from __future__ import annotations

import hashlib
import json
from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.concurrency import run_in_threadpool
from pydantic import ValidationError
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.analysis.contracts import (
    N8nAnalysisResponse,
    adapt_n8n_response_payload,
    looks_like_refusal_message,
    validate_incident_source_text,
)
from app.analysis.service import (
    AnalysisInputError,
    AnalysisService,
    AnalysisServiceError,
    AnalysisUnavailableError,
    get_analysis_service,
)
from app.api.dependencies import get_actor_name, get_db_session
from app.api.routes import (
    add_audit_log,
    analysis_snapshot,
    capa_snapshot,
    get_investigation_or_404,
    investigation_snapshot,
)
from app.api.schemas import (
    AnalysisPreviewRequest,
    AnalysisPreviewResponse,
    AnalyzeInvestigationRequest,
    InvestigationRead,
    ReviewedInvestigationCreate,
    sanitize_text,
)
from app.config import settings
from app.intake.pdf import PDFValidationError, extract_validated_pdf_text
from app.models import (
    AuditAction,
    CapaItem,
    Investigation,
    InvestigationStatus,
    RcaAnalysis,
    SelectedMethod,
    SourceType,
)


router = APIRouter(prefix="/investigations", tags=["analysis"])


def method_scoped_rca_fields(
    selected_method: SelectedMethod,
    five_whys: Any,
    fishbone: Any,
) -> tuple[Any, Any]:
    """Ensure only the selected RCA methodology's structures are populated."""
    if selected_method is SelectedMethod.FIVE_WHYS:
        return five_whys, {}
    if selected_method is SelectedMethod.FISHBONE:
        return [], fishbone
    return five_whys, fishbone


def input_fingerprint(payload: dict[str, Any]) -> str:
    encoded = json.dumps(payload, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()


def build_n8n_request_payload(
    *,
    raw_input_text: str,
    source_type: SourceType | None,
    selected_method: SelectedMethod,
    investigation: Investigation | None = None,
) -> dict[str, Any]:
    return {
        "event": "rca.analyze",
        "investigation": {
            "id": str(investigation.id) if investigation else None,
            "deviation_code": investigation.deviation_code if investigation else None,
            "title": investigation.title if investigation else None,
            "api_name": investigation.api_name if investigation else None,
            "batch_number": investigation.batch_number if investigation else None,
            "equipment_id": investigation.equipment_id if investigation else None,
            "severity": investigation.severity if investigation else None,
            "source_type": source_type.value if source_type else None,
            "raw_input_text": raw_input_text,
            "selected_method": selected_method.value,
        },
        "response_contract": {
            "investigation_fields": {
                "deviation_code": "string|null",
                "title": "string|null",
                "api_name": "string|null",
                "batch_number": "string|null",
                "equipment_id": "string|null",
                "severity": "string|null",
            },
            "selected_method": "FIVE_WHYS | FISHBONE | BOTH",
            "analysis_summary": "string",
            "five_whys": [
                {"question": "string", "answer": "string", "evidence_ref": "string|null"}
            ],
            "fishbone": "object with category keys and JSON-compatible values",
            "root_causes": [
                {
                    "id": "string",
                    "text": "string",
                    "evidence_ref": "string|null",
                    "is_ai_suggested": True,
                    "verification_status": "UNVERIFIED",
                }
            ],
            "contributing_factors": ["string"],
            "missing_evidence": ["string"],
            "capa_items": [
                {
                    "capa_type": "CORRECTION | CORRECTIVE | PREVENTIVE",
                    "description": "string",
                    "rationale": "string|null",
                    "owner_name": "string|null",
                    "due_date": "YYYY-MM-DD|null",
                    "effectiveness_criteria": "string|null",
                    "is_ai_suggested": True,
                }
            ],
        },
    }


def has_actionable_rca_content(result: N8nAnalysisResponse) -> bool:
    fields = result.investigation_fields
    has_fields = any(
        getattr(fields, field_name) is not None
        for field_name in (
            "deviation_code",
            "title",
            "api_name",
            "batch_number",
            "equipment_id",
            "severity",
        )
    )
    if not has_fields and looks_like_refusal_message(result.analysis_summary):
        return False

    has_fishbone = any(
        (isinstance(val, list) and any(str(item).strip() for item in val))
        or (isinstance(val, str) and bool(val.strip()))
        for val in result.fishbone.values()
    )
    return bool(
        has_fields
        or result.five_whys
        or has_fishbone
        or result.root_causes
        or result.capa_items
    )


def invoke_n8n_analysis(
    service: AnalysisService,
    input_payload: dict[str, Any],
    expected_method: SelectedMethod,
) -> N8nAnalysisResponse:
    try:
        result = service.analyze(input_payload)
        if not isinstance(result, N8nAnalysisResponse):
            adapted = adapt_n8n_response_payload(result)
            result = N8nAnalysisResponse.model_validate(adapted)
    except AnalysisUnavailableError as error:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(error)
            or "Analysis is unavailable because N8N_WEBHOOK_URL is not configured.",
        ) from error
    except AnalysisInputError as error:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(error),
        ) from error
    except (AnalysisServiceError, ValidationError, ValueError) as error:
        detail = (
            str(error)
            if isinstance(error, AnalysisServiceError) and str(error)
            else "The n8n analysis failed or returned invalid JSON. No results were saved."
        )
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=detail,
        ) from error

    if result.selected_method is not expected_method:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="The n8n response selected_method does not match the request.",
        )
    if not has_actionable_rca_content(result):
        raise HTTPException(
            status_code=422,
            detail=result.analysis_summary,
        )
    return result


async def _parse_preview_input(
    request: Request,
) -> tuple[SourceType, SelectedMethod, str]:
    content_type = (request.headers.get("content-type") or "").lower()
    if "application/json" in content_type:
        try:
            body = await request.json()
        except ValueError as error:
            raise HTTPException(
                status_code=422, detail="Request body must be valid JSON."
            ) from error
        try:
            parsed = AnalysisPreviewRequest.model_validate(body)
        except ValidationError as error:
            raise HTTPException(
                status_code=422,
                detail=error.errors(include_url=False),
            ) from error
        if parsed.source_type is SourceType.PDF:
            raise HTTPException(
                status_code=422,
                detail="Upload a PDF file using multipart/form-data for PDF analysis.",
            )
        if len(parsed.raw_input_text) > settings.max_incident_text_chars:
            raise HTTPException(
                status_code=413,
                detail="Incident text exceeds the configured character limit.",
            )
        input_error = validate_incident_source_text(parsed.raw_input_text)
        if input_error:
            raise HTTPException(status_code=422, detail=input_error)
        return parsed.source_type, parsed.selected_method, parsed.raw_input_text

    if (
        "multipart/form-data" in content_type
        or "application/x-www-form-urlencoded" in content_type
    ):
        form = await request.form()
        raw_source_type = form.get("source_type")
        try:
            source_type = SourceType(str(raw_source_type or "").strip())
        except ValueError as error:
            raise HTTPException(
                status_code=422,
                detail="Select a valid source_type (TEXT, EMAIL, or PDF).",
            ) from error

        raw_method = form.get("selected_method") or SelectedMethod.BOTH.value
        try:
            selected_method = SelectedMethod(str(raw_method).strip())
        except ValueError as error:
            raise HTTPException(
                status_code=422,
                detail="Select a valid RCA method (FIVE_WHYS, FISHBONE, or BOTH).",
            ) from error

        if source_type is SourceType.PDF:
            uploaded = form.get("file")
            if (
                uploaded is None
                or not hasattr(uploaded, "file")
                or not hasattr(uploaded, "filename")
            ):
                raise HTTPException(
                    status_code=422,
                    detail="Upload a PDF file for PDF analysis.",
                )
            try:
                source_text = await run_in_threadpool(
                    extract_validated_pdf_text,
                    uploaded,
                    max_pdf_size_bytes=settings.max_pdf_size_bytes,
                    max_incident_text_chars=settings.max_incident_text_chars,
                )
            except PDFValidationError as error:
                raise HTTPException(
                    status_code=error.status_code, detail=error.detail
                ) from error
            return source_type, selected_method, source_text

        raw_text = form.get("raw_input_text")
        if not isinstance(raw_text, str):
            raise HTTPException(
                status_code=422,
                detail="Enter incident or email text before running analysis.",
            )
        source_text = sanitize_text(raw_text).strip()
        if len(source_text) > settings.max_incident_text_chars:
            raise HTTPException(
                status_code=413,
                detail="Incident text exceeds the configured character limit.",
            )
        input_error = validate_incident_source_text(source_text)
        if input_error:
            raise HTTPException(status_code=422, detail=input_error)
        return source_type, selected_method, source_text

    raise HTTPException(
        status_code=415,
        detail="Send application/json or multipart/form-data to preview analysis.",
    )


@router.post("/analysis-preview", response_model=AnalysisPreviewResponse)
async def preview_analysis(
    request: Request,
    service: AnalysisService = Depends(get_analysis_service),
) -> AnalysisPreviewResponse:
    source_type, selected_method, source_text = await _parse_preview_input(request)
    input_payload = build_n8n_request_payload(
        raw_input_text=source_text,
        source_type=source_type,
        selected_method=selected_method,
    )
    result = await run_in_threadpool(
        invoke_n8n_analysis,
        service,
        input_payload,
        selected_method,
    )
    result_data = result.model_dump(mode="json")
    scoped_five_whys, scoped_fishbone = method_scoped_rca_fields(
        result.selected_method,
        result.five_whys,
        result.fishbone,
    )
    return AnalysisPreviewResponse(
        source_type=source_type,
        raw_input_text=source_text,
        investigation_fields=result.investigation_fields,
        selected_method=result.selected_method,
        analysis_summary=result.analysis_summary,
        five_whys=scoped_five_whys,
        fishbone=scoped_fishbone,
        root_causes=result.root_causes,
        contributing_factors=result.contributing_factors,
        missing_evidence=result.missing_evidence,
        capa_items=result.capa_items,
        ai_raw_output=result_data,
    )


@router.post(
    "/reviewed",
    response_model=InvestigationRead,
    status_code=status.HTTP_201_CREATED,
)
def save_reviewed_investigation(
    payload: ReviewedInvestigationCreate,
    session: Session = Depends(get_db_session),
    actor_name: str = Depends(get_actor_name),
) -> Investigation:
    ai_raw_output_data = payload.ai_raw_output
    investigation = Investigation(
        deviation_code=payload.deviation_code,
        title=payload.title,
        api_name=payload.api_name,
        batch_number=payload.batch_number,
        equipment_id=payload.equipment_id,
        severity=payload.severity,
        status=InvestigationStatus.AI_POPULATED,
        source_type=payload.source_type,
        raw_input_text=payload.raw_input_text,
        ai_raw_output=ai_raw_output_data,
    )
    session.add(investigation)
    try:
        session.flush()
        analysis_data = payload.model_dump(
            mode="json",
            include={
                "five_whys",
                "fishbone",
                "root_causes",
                "contributing_factors",
                "missing_evidence",
            },
        )
        scoped_whys, scoped_fishbone = method_scoped_rca_fields(
            payload.selected_method,
            analysis_data["five_whys"],
            analysis_data["fishbone"],
        )
        analysis_data["five_whys"] = scoped_whys
        analysis_data["fishbone"] = scoped_fishbone
        analysis = RcaAnalysis(
            investigation_id=investigation.id,
            selected_method=payload.selected_method,
            **analysis_data,
        )
        session.add(analysis)

        created_capas: list[CapaItem] = []
        for item in payload.capa_items:
            capa = CapaItem(
                investigation_id=investigation.id,
                **item.model_dump(),
                is_approved=False,
            )
            session.add(capa)
            created_capas.append(capa)

        session.flush()
        add_audit_log(
            session,
            investigation.id,
            "n8n",
            AuditAction.AI_GENERATED,
            None,
            {"analysis": ai_raw_output_data},
        )
        add_audit_log(
            session,
            investigation.id,
            actor_name,
            AuditAction.USER_EDITED,
            {"ai_preview": ai_raw_output_data},
            {
                "investigation": investigation_snapshot(investigation),
                "rca_analysis": analysis_snapshot(analysis),
                "capa_items": [capa_snapshot(item) for item in created_capas],
            },
        )
        session.commit()
    except IntegrityError as error:
        session.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An investigation with this deviation code already exists.",
        ) from error

    return get_investigation_or_404(session, investigation.id)


@router.post("/{investigation_id}/analyze")
def analyze_investigation(
    investigation_id: UUID,
    payload: AnalyzeInvestigationRequest,
    session: Session = Depends(get_db_session),
    service: AnalysisService = Depends(get_analysis_service),
) -> dict[str, Any]:
    investigation = get_investigation_or_404(session, investigation_id)
    if investigation.status is InvestigationStatus.APPROVED:
        raise HTTPException(
            status_code=409, detail="Approved investigations cannot be analyzed."
        )
    if not investigation.raw_input_text or not investigation.raw_input_text.strip():
        raise HTTPException(
            status_code=422,
            detail="Add source text or upload a PDF before running the analysis.",
        )
    if investigation.source_type is not SourceType.PDF:
        input_error = validate_incident_source_text(investigation.raw_input_text)
        if input_error:
            raise HTTPException(status_code=422, detail=input_error)

    input_payload = build_n8n_request_payload(
        raw_input_text=investigation.raw_input_text,
        source_type=investigation.source_type,
        selected_method=payload.selected_method,
        investigation=investigation,
    )
    fingerprint = input_fingerprint(input_payload)
    session.rollback()

    result = invoke_n8n_analysis(service, input_payload, payload.selected_method)

    session.scalar(
        select(Investigation.id)
        .where(Investigation.id == investigation_id)
        .with_for_update()
    )
    current = get_investigation_or_404(session, investigation_id)
    current_payload = build_n8n_request_payload(
        raw_input_text=current.raw_input_text or "",
        source_type=current.source_type,
        selected_method=payload.selected_method,
        investigation=current,
    )
    if input_fingerprint(current_payload) != fingerprint:
        session.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Investigation input changed during analysis. Run the analysis again.",
        )

    before_state = {
        "ai_raw_output": current.ai_raw_output,
        "rca_analysis": analysis_snapshot(current.rca_analysis),
        "ai_capa_items": [
            capa_snapshot(item)
            for item in current.capa_items
            if item.is_ai_suggested
        ],
    }
    analysis = current.rca_analysis
    if analysis is None:
        analysis = RcaAnalysis(investigation_id=current.id)
        session.add(analysis)
    result_data = result.model_dump(mode="json")
    scoped_whys, scoped_fishbone = method_scoped_rca_fields(
        result.selected_method,
        result_data["five_whys"],
        result_data["fishbone"],
    )
    analysis.selected_method = result.selected_method
    analysis.five_whys = scoped_whys
    analysis.fishbone = scoped_fishbone
    analysis.root_causes = result_data["root_causes"]
    analysis.contributing_factors = result_data["contributing_factors"]
    analysis.missing_evidence = result_data["missing_evidence"]

    session.execute(
        delete(CapaItem).where(
            CapaItem.investigation_id == current.id,
            CapaItem.is_ai_suggested.is_(True),
            CapaItem.is_approved.is_(False),
        )
    )
    for item in result.capa_items:
        session.add(
            CapaItem(
                investigation_id=current.id,
                **item.model_dump(),
                is_approved=False,
            )
        )
    current.ai_raw_output = result_data
    current.status = InvestigationStatus.AI_POPULATED
    add_audit_log(
        session,
        current.id,
        "n8n",
        AuditAction.AI_GENERATED,
        before_state,
        {"analysis": result_data},
    )
    try:
        session.commit()
    except IntegrityError as error:
        session.rollback()
        raise HTTPException(
            status_code=409,
            detail="Analysis results conflicted with current investigation data.",
        ) from error

    saved = get_investigation_or_404(session, investigation_id)
    return {
        "analysis_summary": result.analysis_summary,
        "investigation": InvestigationRead.model_validate(saved).model_dump(
            mode="json"
        ),
    }

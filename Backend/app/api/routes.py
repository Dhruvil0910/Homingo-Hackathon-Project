from __future__ import annotations

from uuid import UUID

from fastapi import (
    APIRouter,
    Depends,
    File,
    HTTPException,
    Query,
    UploadFile,
    status,
)
from fastapi.encoders import jsonable_encoder
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from app.api.dependencies import get_actor_name, get_db_session
from app.api.schemas import (
    AuditLogRead,
    CapaItemCreate,
    CapaItemRead,
    CapaItemUpdate,
    InvestigationCreate,
    InvestigationRead,
    InvestigationSummary,
    InvestigationUpdate,
    RcaAnalysisRead,
    RcaAnalysisUpdate,
)
from app.intake.pdf import PDFValidationError, extract_validated_pdf_text
from app.models import (
    AuditAction,
    AuditLog,
    CapaItem,
    Investigation,
    InvestigationStatus,
    RcaAnalysis,
    SourceType,
)
from app.config import settings


router = APIRouter(prefix="/investigations", tags=["investigations"])


def investigation_detail_statement(investigation_id: UUID):
    return (
        select(Investigation)
        .where(Investigation.id == investigation_id)
        .options(
            selectinload(Investigation.rca_analysis),
            selectinload(Investigation.capa_items),
            selectinload(Investigation.audit_logs),
        )
    )


def get_investigation_or_404(session: Session, investigation_id: UUID) -> Investigation:
    investigation = session.scalar(investigation_detail_statement(investigation_id))
    if investigation is None:
        raise HTTPException(status_code=404, detail="Investigation not found.")
    return investigation


def get_capa_or_404(
    session: Session, investigation_id: UUID, capa_id: UUID
) -> CapaItem:
    item = session.scalar(
        select(CapaItem).where(
            CapaItem.id == capa_id,
            CapaItem.investigation_id == investigation_id,
        )
    )
    if item is None:
        raise HTTPException(status_code=404, detail="CAPA item not found.")
    return item


def ensure_editable(investigation: Investigation) -> None:
    if investigation.status is InvestigationStatus.APPROVED:
        raise HTTPException(
            status_code=409,
            detail="Approved investigations cannot be edited.",
        )


def add_audit_log(
    session: Session,
    investigation_id: UUID,
    actor_name: str,
    action_type: AuditAction,
    before_state: dict | None,
    after_state: dict | None,
) -> None:
    session.add(
        AuditLog(
            investigation_id=investigation_id,
            actor_name=actor_name,
            action_type=action_type,
            before_state=before_state,
            after_state=after_state,
        )
    )


def investigation_snapshot(investigation: Investigation) -> dict[str, object]:
    return {
        "deviation_code": investigation.deviation_code,
        "title": investigation.title,
        "api_name": investigation.api_name,
        "batch_number": investigation.batch_number,
        "equipment_id": investigation.equipment_id,
        "severity": investigation.severity,
        "status": investigation.status.value,
        "source_type": (
            investigation.source_type.value if investigation.source_type else None
        ),
        "raw_input_text": investigation.raw_input_text,
    }


def analysis_snapshot(analysis: RcaAnalysis | None) -> dict[str, object] | None:
    if analysis is None:
        return None
    return {
        "selected_method": (
            analysis.selected_method.value if analysis.selected_method else None
        ),
        "five_whys": analysis.five_whys,
        "fishbone": analysis.fishbone,
        "root_causes": analysis.root_causes,
        "contributing_factors": analysis.contributing_factors,
        "missing_evidence": analysis.missing_evidence,
    }


def capa_snapshot(item: CapaItem) -> dict[str, object]:
    return {
        "id": str(item.id),
        "capa_type": item.capa_type.value,
        "description": item.description,
        "rationale": item.rationale,
        "owner_name": item.owner_name,
        "due_date": item.due_date.isoformat() if item.due_date else None,
        "effectiveness_criteria": item.effectiveness_criteria,
        "is_ai_suggested": item.is_ai_suggested,
        "is_approved": item.is_approved,
    }


@router.post("", response_model=InvestigationRead, status_code=status.HTTP_201_CREATED)
def create_investigation(
    payload: InvestigationCreate,
    session: Session = Depends(get_db_session),
    actor_name: str = Depends(get_actor_name),
) -> Investigation:
    investigation = Investigation(**payload.model_dump())
    session.add(investigation)
    try:
        session.flush()
        add_audit_log(
            session,
            investigation.id,
            actor_name,
            AuditAction.USER_EDITED,
            None,
            investigation_snapshot(investigation),
        )
        session.commit()
    except IntegrityError as error:
        session.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An investigation with this deviation code already exists.",
        ) from error
    return get_investigation_or_404(session, investigation.id)


@router.get("", response_model=list[InvestigationSummary])
def list_investigations(
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    session: Session = Depends(get_db_session),
) -> list[Investigation]:
    statement = (
        select(Investigation)
        .order_by(Investigation.created_at.desc(), Investigation.id)
        .offset(offset)
        .limit(limit)
    )
    return list(session.scalars(statement))


@router.get("/{investigation_id}", response_model=InvestigationRead)
def read_investigation(
    investigation_id: UUID,
    session: Session = Depends(get_db_session),
) -> Investigation:
    return get_investigation_or_404(session, investigation_id)


@router.patch("/{investigation_id}", response_model=InvestigationRead)
def update_investigation(
    investigation_id: UUID,
    payload: InvestigationUpdate,
    session: Session = Depends(get_db_session),
    actor_name: str = Depends(get_actor_name),
) -> Investigation:
    investigation = get_investigation_or_404(session, investigation_id)
    ensure_editable(investigation)
    updates = payload.model_dump(exclude_unset=True)
    if not updates:
        raise HTTPException(status_code=422, detail="Provide at least one field to update.")
    if "title" in updates and updates["title"] is None:
        raise HTTPException(status_code=422, detail="Title cannot be cleared.")

    before_state = jsonable_encoder(
        {key: getattr(investigation, key) for key in updates}
    )
    for field_name, value in updates.items():
        setattr(investigation, field_name, value)
    after_state = jsonable_encoder(updates)
    add_audit_log(
        session,
        investigation.id,
        actor_name,
        AuditAction.USER_EDITED,
        before_state,
        after_state,
    )
    try:
        session.commit()
    except IntegrityError as error:
        session.rollback()
        raise HTTPException(status_code=409, detail="The update violated a database constraint.") from error
    return get_investigation_or_404(session, investigation.id)


@router.post(
    "/{investigation_id}/intake/pdf",
    response_model=InvestigationRead,
)
def intake_pdf(
    investigation_id: UUID,
    file: UploadFile = File(...),
    session: Session = Depends(get_db_session),
    actor_name: str = Depends(get_actor_name),
) -> Investigation:
    investigation = get_investigation_or_404(session, investigation_id)
    ensure_editable(investigation)
    try:
        extracted_text = extract_validated_pdf_text(
            file,
            max_pdf_size_bytes=settings.max_pdf_size_bytes,
            max_incident_text_chars=settings.max_incident_text_chars,
        )
    except PDFValidationError as error:
        raise HTTPException(status_code=error.status_code, detail=error.detail) from error

    before_state = {
        "source_type": investigation.source_type.value if investigation.source_type else None,
        "raw_input_text": investigation.raw_input_text,
    }
    investigation.source_type = SourceType.PDF
    investigation.raw_input_text = extracted_text
    add_audit_log(
        session,
        investigation.id,
        actor_name,
        AuditAction.USER_EDITED,
        before_state,
        {"source_type": "PDF", "raw_input_text": extracted_text},
    )
    session.commit()
    return get_investigation_or_404(session, investigation.id)


@router.put(
    "/{investigation_id}/analysis",
    response_model=InvestigationRead,
)
def update_rca_analysis(
    investigation_id: UUID,
    payload: RcaAnalysisUpdate,
    session: Session = Depends(get_db_session),
    actor_name: str = Depends(get_actor_name),
) -> Investigation:
    investigation = get_investigation_or_404(session, investigation_id)
    ensure_editable(investigation)
    analysis = investigation.rca_analysis
    before_state = analysis_snapshot(analysis)
    if analysis is None:
        analysis = RcaAnalysis(investigation_id=investigation.id)
        session.add(analysis)
    for field_name, value in payload.model_dump().items():
        setattr(analysis, field_name, value)
    if payload.selected_method.value == "FIVE_WHYS":
        analysis.fishbone = {}
    elif payload.selected_method.value == "FISHBONE":
        analysis.five_whys = []

    if investigation.status is InvestigationStatus.DRAFT:
        investigation.status = InvestigationStatus.UNDER_REVIEW
    after_state = analysis_snapshot(analysis)
    previous_causes = {
        item.get("id"): item.get("verification_status")
        for item in (before_state or {}).get("root_causes", [])
        if isinstance(item, dict)
    }
    cause_verified = any(
        cause.verification_status == "VERIFIED"
        and previous_causes.get(cause.id) != "VERIFIED"
        for cause in payload.root_causes
    )
    add_audit_log(
        session,
        investigation.id,
        actor_name,
        AuditAction.CAUSE_VERIFIED if cause_verified else AuditAction.USER_EDITED,
        {"rca_analysis": before_state},
        {"rca_analysis": after_state, "status": investigation.status.value},
    )
    session.commit()
    return get_investigation_or_404(session, investigation.id)


@router.post(
    "/{investigation_id}/capa-items",
    response_model=CapaItemRead,
    status_code=status.HTTP_201_CREATED,
)
def create_capa_item(
    investigation_id: UUID,
    payload: CapaItemCreate,
    session: Session = Depends(get_db_session),
    actor_name: str = Depends(get_actor_name),
) -> CapaItem:
    investigation = get_investigation_or_404(session, investigation_id)
    ensure_editable(investigation)
    item = CapaItem(investigation_id=investigation.id, **payload.model_dump())
    session.add(item)
    session.flush()
    add_audit_log(
        session,
        investigation.id,
        actor_name,
        AuditAction.USER_EDITED,
        None,
        {"capa_item": capa_snapshot(item)},
    )
    session.commit()
    session.refresh(item)
    return item


@router.put(
    "/{investigation_id}/capa-items/{capa_id}",
    response_model=CapaItemRead,
)
def update_capa_item(
    investigation_id: UUID,
    capa_id: UUID,
    payload: CapaItemUpdate,
    session: Session = Depends(get_db_session),
    actor_name: str = Depends(get_actor_name),
) -> CapaItem:
    investigation = get_investigation_or_404(session, investigation_id)
    ensure_editable(investigation)
    item = get_capa_or_404(session, investigation.id, capa_id)
    updates = payload.model_dump(exclude_unset=True)
    if not updates:
        raise HTTPException(status_code=422, detail="Provide at least one field to update.")
    before_state = capa_snapshot(item)
    for field_name, value in updates.items():
        setattr(item, field_name, value)
    add_audit_log(
        session,
        investigation.id,
        actor_name,
        AuditAction.USER_EDITED,
        {"capa_item": before_state},
        {"capa_item": capa_snapshot(item)},
    )
    session.commit()
    session.refresh(item)
    return item


@router.post("/{investigation_id}/submit-review", response_model=InvestigationRead)
def submit_for_review(
    investigation_id: UUID,
    session: Session = Depends(get_db_session),
    actor_name: str = Depends(get_actor_name),
) -> Investigation:
    investigation = get_investigation_or_404(session, investigation_id)
    if investigation.status is InvestigationStatus.APPROVED:
        raise HTTPException(status_code=409, detail="Investigation is already approved.")
    if investigation.rca_analysis is None:
        raise HTTPException(status_code=409, detail="Generate or save an RCA before review.")
    before_state = {"status": investigation.status.value, "reviewed_by": investigation.reviewed_by}
    investigation.status = InvestigationStatus.UNDER_REVIEW
    investigation.reviewed_by = actor_name
    add_audit_log(
        session,
        investigation.id,
        actor_name,
        AuditAction.USER_EDITED,
        before_state,
        {"status": investigation.status.value, "reviewed_by": actor_name},
    )
    session.commit()
    return get_investigation_or_404(session, investigation.id)


@router.get("/{investigation_id}/audit-logs", response_model=list[AuditLogRead])
def list_audit_logs(
    investigation_id: UUID,
    session: Session = Depends(get_db_session),
) -> list[AuditLog]:
    get_investigation_or_404(session, investigation_id)
    return list(
        session.scalars(
            select(AuditLog)
            .where(AuditLog.investigation_id == investigation_id)
            .order_by(AuditLog.created_at, AuditLog.id)
        )
    )

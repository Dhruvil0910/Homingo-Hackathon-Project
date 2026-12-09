from __future__ import annotations

import uuid
from datetime import date, datetime
from enum import Enum
from typing import Any

from sqlalchemy import (
    JSON,
    CheckConstraint,
    Date,
    DateTime,
    Enum as SqlEnum,
    ForeignKey,
    String,
    Text,
    Uuid,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


class Base(DeclarativeBase):
    pass


def json_type() -> JSON:
    return JSON().with_variant(JSONB(), "postgresql")


class InvestigationStatus(str, Enum):
    DRAFT = "DRAFT"
    AI_POPULATED = "AI_POPULATED"
    UNDER_REVIEW = "UNDER_REVIEW"
    APPROVED = "APPROVED"


class SourceType(str, Enum):
    PDF = "PDF"
    TEXT = "TEXT"
    EMAIL = "EMAIL"


class SelectedMethod(str, Enum):
    FIVE_WHYS = "FIVE_WHYS"
    FISHBONE = "FISHBONE"
    BOTH = "BOTH"


class CapaType(str, Enum):
    CORRECTION = "CORRECTION"
    CORRECTIVE = "CORRECTIVE"
    PREVENTIVE = "PREVENTIVE"


class AuditAction(str, Enum):
    AI_GENERATED = "AI_GENERATED"
    USER_EDITED = "USER_EDITED"
    CAUSE_VERIFIED = "CAUSE_VERIFIED"
    QA_APPROVED = "QA_APPROVED"


class Investigation(Base):
    __tablename__ = "investigations"
    __table_args__ = (
        CheckConstraint(
            "status IN ('DRAFT', 'AI_POPULATED', 'UNDER_REVIEW', 'APPROVED')",
            name="investigations_status_check",
        ),
        CheckConstraint(
            "source_type IS NULL OR source_type IN ('PDF', 'TEXT', 'EMAIL')",
            name="investigations_source_type_check",
        ),
        UniqueConstraint("deviation_code", name="investigations_deviation_code_key"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    deviation_code: Mapped[str] = mapped_column(String, nullable=False)
    title: Mapped[str] = mapped_column(String, nullable=False)
    api_name: Mapped[str | None] = mapped_column(String)
    batch_number: Mapped[str | None] = mapped_column(String)
    equipment_id: Mapped[str | None] = mapped_column(String)
    severity: Mapped[str | None] = mapped_column(String)
    status: Mapped[InvestigationStatus] = mapped_column(
        SqlEnum(
            InvestigationStatus,
            name="investigations_status_enum",
            native_enum=False,
            create_constraint=False,
            values_callable=lambda enum: [item.value for item in enum],
        ),
        nullable=False,
        default=InvestigationStatus.DRAFT,
        server_default=InvestigationStatus.DRAFT.value,
    )
    source_type: Mapped[SourceType | None] = mapped_column(
        SqlEnum(
            SourceType,
            name="investigations_source_type_enum",
            native_enum=False,
            create_constraint=False,
            values_callable=lambda enum: [item.value for item in enum],
        )
    )
    raw_input_text: Mapped[str | None] = mapped_column(Text)
    ai_raw_output: Mapped[dict[str, Any] | None] = mapped_column(json_type())
    reviewed_by: Mapped[str | None] = mapped_column(String)
    approved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    rca_analysis: Mapped[RcaAnalysis | None] = relationship(
        back_populates="investigation", uselist=False
    )
    capa_items: Mapped[list[CapaItem]] = relationship(back_populates="investigation")
    audit_logs: Mapped[list[AuditLog]] = relationship(
        back_populates="investigation", order_by="AuditLog.created_at"
    )


class RcaAnalysis(Base):
    __tablename__ = "rca_analyses"
    __table_args__ = (
        CheckConstraint(
            "selected_method IS NULL OR selected_method IN ('FIVE_WHYS', 'FISHBONE', 'BOTH')",
            name="rca_analyses_selected_method_check",
        ),
        UniqueConstraint(
            "investigation_id", name="rca_analyses_investigation_id_key"
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    investigation_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("investigations.id"), nullable=False
    )
    selected_method: Mapped[SelectedMethod | None] = mapped_column(
        SqlEnum(
            SelectedMethod,
            name="rca_analyses_selected_method_enum",
            native_enum=False,
            create_constraint=False,
            values_callable=lambda enum: [item.value for item in enum],
        )
    )
    five_whys: Mapped[list[dict[str, Any]]] = mapped_column(
        json_type(), nullable=False, default=list, server_default="[]"
    )
    fishbone: Mapped[dict[str, Any]] = mapped_column(
        json_type(), nullable=False, default=dict, server_default="{}"
    )
    root_causes: Mapped[list[dict[str, Any]]] = mapped_column(
        json_type(), nullable=False, default=list, server_default="[]"
    )
    contributing_factors: Mapped[list[Any]] = mapped_column(
        json_type(), nullable=False, default=list, server_default="[]"
    )
    missing_evidence: Mapped[list[Any]] = mapped_column(
        json_type(), nullable=False, default=list, server_default="[]"
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )

    investigation: Mapped[Investigation] = relationship(back_populates="rca_analysis")


class CapaItem(Base):
    __tablename__ = "capa_items"
    __table_args__ = (
        CheckConstraint(
            "capa_type IN ('CORRECTION', 'CORRECTIVE', 'PREVENTIVE')",
            name="capa_items_capa_type_check",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    investigation_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("investigations.id"), nullable=False
    )
    capa_type: Mapped[CapaType] = mapped_column(
        SqlEnum(
            CapaType,
            name="capa_items_capa_type_enum",
            native_enum=False,
            create_constraint=False,
            values_callable=lambda enum: [item.value for item in enum],
        ),
        nullable=False,
    )
    description: Mapped[str] = mapped_column(Text, nullable=False)
    rationale: Mapped[str | None] = mapped_column(Text)
    owner_name: Mapped[str | None] = mapped_column(String)
    due_date: Mapped[date | None] = mapped_column(Date)
    effectiveness_criteria: Mapped[str | None] = mapped_column(Text)
    is_ai_suggested: Mapped[bool] = mapped_column(
        nullable=False, default=False, server_default="false"
    )
    is_approved: Mapped[bool] = mapped_column(
        nullable=False, default=False, server_default="false"
    )

    investigation: Mapped[Investigation] = relationship(back_populates="capa_items")


class AuditLog(Base):
    __tablename__ = "audit_logs"
    __table_args__ = (
        CheckConstraint(
            "action_type IN ('AI_GENERATED', 'USER_EDITED', 'CAUSE_VERIFIED', 'QA_APPROVED')",
            name="audit_logs_action_type_check",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    investigation_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("investigations.id"), nullable=False
    )
    actor_name: Mapped[str] = mapped_column(String, nullable=False)
    action_type: Mapped[AuditAction] = mapped_column(
        SqlEnum(
            AuditAction,
            name="audit_logs_action_type_enum",
            native_enum=False,
            create_constraint=False,
            values_callable=lambda enum: [item.value for item in enum],
        ),
        nullable=False,
    )
    before_state: Mapped[dict[str, Any] | None] = mapped_column(json_type())
    after_state: Mapped[dict[str, Any] | None] = mapped_column(json_type())
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    investigation: Mapped[Investigation] = relationship(back_populates="audit_logs")

"""baseline for the four-table Neon RCA schema

Revision ID: 100000000000
Revises:
Create Date: 2026-12-06
"""

from typing import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql


revision: str = "100000000000"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "investigations",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column("deviation_code", sa.String(), nullable=False),
        sa.Column("title", sa.String(), nullable=False),
        sa.Column("api_name", sa.String(), nullable=True),
        sa.Column("batch_number", sa.String(), nullable=True),
        sa.Column("equipment_id", sa.String(), nullable=True),
        sa.Column("severity", sa.String(), nullable=True),
        sa.Column(
            "status",
            sa.String(),
            server_default=sa.text("'DRAFT'"),
            nullable=False,
        ),
        sa.Column("source_type", sa.String(), nullable=True),
        sa.Column("raw_input_text", sa.Text(), nullable=True),
        sa.Column("ai_raw_output", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("reviewed_by", sa.String(), nullable=True),
        sa.Column("approved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "status IN ('DRAFT', 'AI_POPULATED', 'UNDER_REVIEW', 'APPROVED')",
            name="investigations_status_check",
        ),
        sa.CheckConstraint(
            "source_type IS NULL OR source_type IN ('PDF', 'TEXT', 'EMAIL')",
            name="investigations_source_type_check",
        ),
        sa.PrimaryKeyConstraint("id", name="investigations_pkey"),
        sa.UniqueConstraint(
            "deviation_code", name="investigations_deviation_code_key"
        ),
    )
    op.create_table(
        "rca_analyses",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column("investigation_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("selected_method", sa.String(), nullable=True),
        sa.Column(
            "five_whys",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'[]'::jsonb"),
            nullable=False,
        ),
        sa.Column(
            "fishbone",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'{}'::jsonb"),
            nullable=False,
        ),
        sa.Column(
            "root_causes",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'[]'::jsonb"),
            nullable=False,
        ),
        sa.Column(
            "contributing_factors",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'[]'::jsonb"),
            nullable=False,
        ),
        sa.Column(
            "missing_evidence",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'[]'::jsonb"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "selected_method IS NULL OR selected_method IN ('FIVE_WHYS', 'FISHBONE', 'BOTH')",
            name="rca_analyses_selected_method_check",
        ),
        sa.ForeignKeyConstraint(
            ["investigation_id"],
            ["investigations.id"],
            name="rca_analyses_investigation_id_fkey",
        ),
        sa.PrimaryKeyConstraint("id", name="rca_analyses_pkey"),
        sa.UniqueConstraint(
            "investigation_id", name="rca_analyses_investigation_id_key"
        ),
    )
    op.create_table(
        "capa_items",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column("investigation_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("capa_type", sa.String(), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("rationale", sa.Text(), nullable=True),
        sa.Column("owner_name", sa.String(), nullable=True),
        sa.Column("due_date", sa.Date(), nullable=True),
        sa.Column("effectiveness_criteria", sa.Text(), nullable=True),
        sa.Column(
            "is_ai_suggested",
            sa.Boolean(),
            server_default=sa.text("false"),
            nullable=False,
        ),
        sa.Column(
            "is_approved",
            sa.Boolean(),
            server_default=sa.text("false"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "capa_type IN ('CORRECTION', 'CORRECTIVE', 'PREVENTIVE')",
            name="capa_items_capa_type_check",
        ),
        sa.ForeignKeyConstraint(
            ["investigation_id"],
            ["investigations.id"],
            name="capa_items_investigation_id_fkey",
        ),
        sa.PrimaryKeyConstraint("id", name="capa_items_pkey"),
    )
    op.create_table(
        "audit_logs",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column("investigation_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("actor_name", sa.String(), nullable=False),
        sa.Column("action_type", sa.String(), nullable=False),
        sa.Column(
            "before_state", postgresql.JSONB(astext_type=sa.Text()), nullable=True
        ),
        sa.Column(
            "after_state", postgresql.JSONB(astext_type=sa.Text()), nullable=True
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "action_type IN ('AI_GENERATED', 'USER_EDITED', 'CAUSE_VERIFIED', 'QA_APPROVED')",
            name="audit_logs_action_type_check",
        ),
        sa.ForeignKeyConstraint(
            ["investigation_id"],
            ["investigations.id"],
            name="audit_logs_investigation_id_fkey",
        ),
        sa.PrimaryKeyConstraint("id", name="audit_logs_pkey"),
    )


def downgrade() -> None:
    op.drop_table("audit_logs")
    op.drop_table("capa_items")
    op.drop_table("rca_analyses")
    op.drop_table("investigations")

"""Add certificate correction issues, snapshot version diff metadata, and extended lifecycle statuses.

Revision ID: 20261204_0003
Revises: 20261201_0002
Create Date: 2026-12-04
"""

from __future__ import annotations

from typing import Sequence, Union
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "20261204_0003"
down_revision: Union[str, Sequence[str], None] = "20261201_0002"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 1. Extend certificate lifecycle status check constraint
    op.drop_constraint("ck_cert_status", "certificates", type_="check")
    op.create_check_constraint(
        "ck_cert_status",
        "certificates",
        "status IN ('draft', 'data_complete', 'generated', 'correction_required', 'pending_ca_review', 'approved', 'exported')",
    )

    # 2. Add version audit metadata columns to certificate_snapshots
    op.add_column(
        "certificate_snapshots",
        sa.Column("created_by", sa.String(length=150), server_default="", nullable=False),
    )
    op.add_column(
        "certificate_snapshots",
        sa.Column("correction_reason", sa.String(length=500), server_default="", nullable=False),
    )
    op.add_column(
        "certificate_snapshots",
        sa.Column(
            "changed_fields_json",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'[]'::jsonb"),
            nullable=False,
        ),
    )
    op.add_column(
        "certificate_snapshots",
        sa.Column(
            "validation_result_json",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'{}'::jsonb"),
            nullable=False,
        ),
    )

    # 3. Create certificate_correction_issues table with strict tenant RLS
    op.create_table(
        "certificate_correction_issues",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "certificate_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("certificates.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("user_profiles.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("description", sa.Text(), server_default="", nullable=False),
        sa.Column("affected_section", sa.String(length=64), server_default="applicant_details", nullable=False),
        sa.Column("severity", sa.String(length=20), server_default="medium", nullable=False),
        sa.Column("status", sa.String(length=32), server_default="open", nullable=False),
        sa.Column("field_hint", sa.String(length=120), server_default="", nullable=False),
        sa.Column("created_by", sa.String(length=150), server_default="", nullable=False),
        sa.Column("resolved_by", sa.String(length=150), server_default="", nullable=False),
        sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.CheckConstraint("severity IN ('low', 'medium', 'high', 'critical')", name="ck_issue_severity"),
        sa.CheckConstraint("status IN ('open', 'in_progress', 'resolved', 'dismissed')", name="ck_issue_status"),
    )
    op.create_index(
        "ix_correction_issues_user_cert",
        "certificate_correction_issues",
        ["user_id", "certificate_id"],
    )

    op.execute("ALTER TABLE certificate_correction_issues ENABLE ROW LEVEL SECURITY;")
    op.execute("ALTER TABLE certificate_correction_issues FORCE ROW LEVEL SECURITY;")
    op.execute(
        """
        CREATE POLICY certificate_correction_issues_tenant_isolation
        ON certificate_correction_issues
        USING (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid)
        WITH CHECK (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
        """
    )
    op.execute("GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE certificate_correction_issues TO app_user;")
    op.execute(
        """
        DO $$
        BEGIN
          IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
            GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE certificate_correction_issues TO authenticated;
          END IF;
        END $$;
        """
    )


def downgrade() -> None:
    op.execute("DROP POLICY IF EXISTS certificate_correction_issues_tenant_isolation ON certificate_correction_issues;")
    op.drop_index("ix_correction_issues_user_cert", table_name="certificate_correction_issues")
    op.drop_table("certificate_correction_issues")

    op.drop_column("certificate_snapshots", "validation_result_json")
    op.drop_column("certificate_snapshots", "changed_fields_json")
    op.drop_column("certificate_snapshots", "correction_reason")
    op.drop_column("certificate_snapshots", "created_by")

    op.drop_constraint("ck_cert_status", "certificates", type_="check")
    op.create_check_constraint(
        "ck_cert_status",
        "certificates",
        "status IN ('draft', 'data_complete', 'pending_ca_review', 'approved', 'generated')",
    )

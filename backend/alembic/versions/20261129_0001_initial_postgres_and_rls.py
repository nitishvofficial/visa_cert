"""Initial normalized PostgreSQL schema with UUID primary keys and Row-Level Security (RLS).

Revision ID: 20261129_0001
Revises:
Create Date: 2026-11-29
"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "20261129_0001"
down_revision: Union[str, Sequence[str], None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

RLS_USER_TABLES = (
    "ca_profiles",
    "clients",
    "certificates",
    "certificate_snapshots",
    "annexures",
    "financial_entries",
    "documents",
    "audit_logs",
)


def upgrade() -> None:
    op.create_table(
        "user_profiles",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("email", sa.String(255), nullable=False, unique=True),
        sa.Column("full_name", sa.String(160), nullable=False),
        sa.Column("terms_accepted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("legacy_sqlite_user_id", sa.String(80), nullable=True, unique=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_user_profiles_email", "user_profiles", ["email"])

    op.create_table(
        "ca_profiles",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("user_profiles.id", ondelete="CASCADE"), nullable=False, unique=True),
        sa.Column("ca_name", sa.String(120), nullable=False, server_default=""),
        sa.Column("capacity", sa.String(24), nullable=False, server_default="individual"),
        sa.Column("membership_number", sa.String(20), nullable=False, server_default=""),
        sa.Column("firm_name", sa.String(200), nullable=False, server_default=""),
        sa.Column("firm_registration_number", sa.String(40), nullable=False, server_default=""),
        sa.Column("registered_address", sa.Text(), nullable=False, server_default=""),
        sa.Column("place", sa.String(120), nullable=False, server_default=""),
        sa.Column("data_json", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("capacity IN ('individual', 'partner')", name="ck_ca_capacity"),
    )

    op.create_table(
        "clients",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("user_profiles.id", ondelete="CASCADE"), nullable=False),
        sa.Column("external_client_key", sa.String(80), nullable=False),
        sa.Column("display_name", sa.String(200), nullable=False),
        sa.Column("primary_passport", sa.String(40), nullable=False, server_default=""),
        sa.Column("city_or_address", sa.String(500), nullable=False, server_default=""),
        sa.Column("preferred_certificate_type", sa.String(32), nullable=False, server_default="student_visa"),
        sa.Column("email_or_contact_note", sa.String(300), nullable=False, server_default=""),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("user_id", "external_client_key", name="uq_clients_user_ext_key"),
        sa.CheckConstraint("preferred_certificate_type IN ('student_visa', 'tourist_visa')", name="ck_client_pref_cert_type"),
    )
    op.create_index("ix_clients_user_updated", "clients", ["user_id", "updated_at"])

    op.create_table(
        "certificates",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("user_profiles.id", ondelete="CASCADE"), nullable=False),
        sa.Column("client_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("clients.id", ondelete="CASCADE"), nullable=False),
        sa.Column("external_cert_key", sa.String(80), nullable=False),
        sa.Column("title", sa.String(250), nullable=False),
        sa.Column("certificate_type", sa.String(32), nullable=False),
        sa.Column("status", sa.String(32), nullable=False, server_default="draft"),
        sa.Column("currency_code", sa.String(6), nullable=False, server_default="USD"),
        sa.Column("currency_symbol", sa.String(8), nullable=False, server_default="$"),
        sa.Column("exchange_rate_inr", sa.Numeric(14, 4), nullable=False, server_default="85.0000"),
        sa.Column("total_assets_inr", sa.Numeric(18, 2), nullable=False, server_default="0.00"),
        sa.Column("total_assets_fc", sa.Numeric(18, 2), nullable=False, server_default="0.00"),
        sa.Column("snapshot_json", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("user_id", "external_cert_key", name="uq_certs_user_ext_key"),
        sa.CheckConstraint("certificate_type IN ('student_visa', 'tourist_visa')", name="ck_cert_type"),
        sa.CheckConstraint("status IN ('draft', 'data_complete', 'pending_ca_review', 'approved', 'generated')", name="ck_cert_status"),
        sa.CheckConstraint("total_assets_inr >= 0", name="ck_cert_total_inr_nonneg"),
        sa.CheckConstraint("total_assets_fc >= 0", name="ck_cert_total_fc_nonneg"),
    )
    op.create_index("ix_certs_user_updated", "certificates", ["user_id", "updated_at"])

    op.create_table(
        "certificate_snapshots",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("certificate_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("certificates.id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("user_profiles.id", ondelete="CASCADE"), nullable=False),
        sa.Column("version_no", sa.Integer(), nullable=False),
        sa.Column("snapshot_json", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("certificate_id", "version_no", name="uq_snapshot_cert_version"),
    )
    op.create_index("ix_snapshots_user_cert", "certificate_snapshots", ["user_id", "certificate_id"])

    op.create_table(
        "annexures",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("certificate_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("certificates.id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("user_profiles.id", ondelete="CASCADE"), nullable=False),
        sa.Column("annexure_key", sa.String(32), nullable=False),
        sa.Column("total_inr", sa.Numeric(18, 2), nullable=False, server_default="0.00"),
        sa.Column("total_fc", sa.Numeric(18, 2), nullable=False, server_default="0.00"),
        sa.Column("row_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("certificate_id", "annexure_key", name="uq_annexure_cert_key"),
        sa.CheckConstraint(
            "annexure_key IN ('immovableProperties', 'bankBalances', 'annualIncomes', 'educationLoans', 'familySavings')",
            name="ck_annexure_key",
        ),
    )

    op.create_table(
        "financial_entries",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("annexure_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("annexures.id", ondelete="CASCADE"), nullable=False),
        sa.Column("certificate_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("certificates.id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("user_profiles.id", ondelete="CASCADE"), nullable=False),
        sa.Column("external_row_key", sa.String(80), nullable=False),
        sa.Column("label", sa.String(200), nullable=False, server_default=""),
        sa.Column("amount_inr", sa.Numeric(18, 2), nullable=False, server_default="0.00"),
        sa.Column("ownership_percentage", sa.Numeric(5, 2), nullable=False, server_default="100.00"),
        sa.Column("effective_inr", sa.Numeric(18, 2), nullable=False, server_default="0.00"),
        sa.Column("amount_fc", sa.Numeric(18, 2), nullable=False, server_default="0.00"),
        sa.Column("payload_json", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("amount_inr >= 0", name="ck_entry_amount_inr_nonneg"),
        sa.CheckConstraint("ownership_percentage >= 0 AND ownership_percentage <= 100", name="ck_entry_ownership_pct"),
    )
    op.create_index("ix_fin_entries_cert_annex", "financial_entries", ["certificate_id", "annexure_id"])

    op.create_table(
        "documents",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("user_profiles.id", ondelete="CASCADE"), nullable=False),
        sa.Column("certificate_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("certificates.id", ondelete="CASCADE"), nullable=False),
        sa.Column("annexure_key", sa.String(32), nullable=False),
        sa.Column("annexure_row_id", sa.String(80), nullable=False),
        sa.Column("document_category", sa.String(48), nullable=False),
        sa.Column("file_name", sa.String(255), nullable=False),
        sa.Column("mime_type", sa.String(120), nullable=False),
        sa.Column("file_size_bytes", sa.BigInteger(), nullable=False),
        sa.Column("s3_bucket", sa.String(128), nullable=False),
        sa.Column("s3_key", sa.String(512), nullable=False, unique=True),
        sa.Column("encryption_mode", sa.String(32), nullable=False, server_default="AES256"),
        sa.Column("verification_status", sa.String(32), nullable=False, server_default="pending_verification"),
        sa.Column("ca_remarks", sa.Text(), nullable=False, server_default=""),
        sa.Column("upload_confirmed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("verification_status IN ('missing', 'pending_verification', 'verified', 'rejected')", name="ck_doc_verif_status"),
        sa.CheckConstraint("file_size_bytes > 0", name="ck_doc_size_pos"),
    )
    op.create_index("ix_docs_user_cert", "documents", ["user_id", "certificate_id"])

    op.create_table(
        "audit_logs",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("user_profiles.id", ondelete="CASCADE"), nullable=False),
        sa.Column("actor", sa.String(120), nullable=False),
        sa.Column("action", sa.String(80), nullable=False),
        sa.Column("entity_type", sa.String(60), nullable=False),
        sa.Column("entity_id", sa.String(80), nullable=False),
        sa.Column("summary", sa.String(300), nullable=False),
        sa.Column("timestamp", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_audit_user_ts", "audit_logs", ["user_id", "timestamp"])

    # Enable PostgreSQL Row-Level Security (RLS) on user_profiles and every tenant-scoped table
    op.execute("ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;")
    op.execute(
        """
        CREATE POLICY user_profiles_self_isolation ON user_profiles
        USING (id = NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid)
        WITH CHECK (id = NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid);
        """
    )

    for tbl in RLS_USER_TABLES:
        op.execute(f"ALTER TABLE {tbl} ENABLE ROW LEVEL SECURITY;")
        op.execute(
            f"""
            CREATE POLICY {tbl}_tenant_isolation ON {tbl}
            USING (user_id = NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid)
            WITH CHECK (user_id = NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid);
            """
        )


def downgrade() -> None:
    for tbl in reversed(RLS_USER_TABLES):
        op.execute(f"DROP POLICY IF EXISTS {tbl}_tenant_isolation ON {tbl};")
        op.execute(f"ALTER TABLE {tbl} DISABLE ROW LEVEL SECURITY;")
        op.drop_table(tbl)

    op.execute("DROP POLICY IF EXISTS user_profiles_self_isolation ON user_profiles;")
    op.execute("ALTER TABLE user_profiles DISABLE ROW LEVEL SECURITY;")
    op.drop_table("user_profiles")

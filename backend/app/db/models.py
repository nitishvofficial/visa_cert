"""Normalized PostgreSQL SQLAlchemy 2 ORM Models for VisaCert Studio."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.types import JSON

from app.db.base import Base

JSON_VARIANT = JSON().with_variant(JSONB, "postgresql")


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class UserProfile(Base):
    """Practitioner profile linked 1:1 with Supabase auth.users.id (zero local password storage)."""

    __tablename__ = "user_profiles"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    full_name: Mapped[str] = mapped_column(String(160), nullable=False)
    terms_accepted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    legacy_sqlite_user_id: Mapped[str | None] = mapped_column(String(80), unique=True, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, server_default=func.now(), nullable=False
    )

    ca_profile: Mapped["CAProfile | None"] = relationship(
        back_populates="user", cascade="all, delete-orphan", uselist=False
    )
    clients: Mapped[list["Client"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )


class CAProfile(Base):
    """Practitioner CA registration & letterhead defaults."""

    __tablename__ = "ca_profiles"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("user_profiles.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    ca_name: Mapped[str] = mapped_column(String(120), default="", nullable=False)
    capacity: Mapped[str] = mapped_column(
        String(24),
        CheckConstraint("capacity IN ('individual', 'partner')", name="ck_ca_capacity"),
        default="individual",
        nullable=False,
    )
    membership_number: Mapped[str] = mapped_column(String(20), default="", nullable=False)
    firm_name: Mapped[str] = mapped_column(String(200), default="", nullable=False)
    firm_registration_number: Mapped[str] = mapped_column(String(40), default="", nullable=False)
    registered_address: Mapped[str] = mapped_column(Text, default="", nullable=False)
    place: Mapped[str] = mapped_column(String(120), default="", nullable=False)
    data_json: Mapped[dict[str, Any]] = mapped_column(JSON_VARIANT, default=dict, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, server_default=func.now(), nullable=False
    )

    user: Mapped["UserProfile"] = relationship(back_populates="ca_profile")


class Client(Base):
    """Visa applicant / family client profile owned strictly by one authenticated practitioner."""

    __tablename__ = "clients"
    __table_args__ = (
        UniqueConstraint("user_id", "external_client_key", name="uq_clients_user_ext_key"),
        Index("ix_clients_user_updated", "user_id", "updated_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("user_profiles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    external_client_key: Mapped[str] = mapped_column(String(80), nullable=False)
    display_name: Mapped[str] = mapped_column(String(200), nullable=False)
    primary_passport: Mapped[str] = mapped_column(String(40), default="", nullable=False)
    city_or_address: Mapped[str] = mapped_column(String(500), default="", nullable=False)
    preferred_certificate_type: Mapped[str] = mapped_column(
        String(32),
        CheckConstraint(
            "preferred_certificate_type IN ('student_visa', 'tourist_visa')",
            name="ck_client_pref_cert_type",
        ),
        default="student_visa",
        nullable=False,
    )
    email_or_contact_note: Mapped[str] = mapped_column(String(300), default="", nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, server_default=func.now(), nullable=False
    )

    user: Mapped["UserProfile"] = relationship(back_populates="clients")
    certificates: Mapped[list["Certificate"]] = relationship(
        back_populates="client", cascade="all, delete-orphan", passive_deletes=True
    )


class Certificate(Base):
    """Visa Financial Capacity / Net Worth certificate record owned by one practitioner."""

    __tablename__ = "certificates"
    __table_args__ = (
        UniqueConstraint("user_id", "external_cert_key", name="uq_certs_user_ext_key"),
        Index("ix_certs_user_updated", "user_id", "updated_at"),
        CheckConstraint("total_assets_inr >= 0", name="ck_cert_total_inr_nonneg"),
        CheckConstraint("total_assets_fc >= 0", name="ck_cert_total_fc_nonneg"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("user_profiles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    client_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("clients.id", ondelete="CASCADE"), nullable=False, index=True
    )
    external_cert_key: Mapped[str] = mapped_column(String(80), nullable=False)
    title: Mapped[str] = mapped_column(String(250), nullable=False)
    certificate_type: Mapped[str] = mapped_column(
        String(32),
        CheckConstraint("certificate_type IN ('student_visa', 'tourist_visa')", name="ck_cert_type"),
        nullable=False,
    )
    status: Mapped[str] = mapped_column(
        String(32),
        CheckConstraint(
            "status IN ('draft', 'data_complete', 'generated', 'correction_required', 'pending_ca_review', 'approved', 'exported')",
            name="ck_cert_status",
        ),
        default="draft",
        nullable=False,
    )
    currency_code: Mapped[str] = mapped_column(String(6), default="USD", nullable=False)
    currency_symbol: Mapped[str] = mapped_column(String(8), default="$", nullable=False)
    exchange_rate_inr: Mapped[Decimal] = mapped_column(Numeric(14, 4), default=Decimal("85.0000"), nullable=False)
    total_assets_inr: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=Decimal("0.00"), nullable=False)
    total_assets_fc: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=Decimal("0.00"), nullable=False)
    snapshot_json: Mapped[dict[str, Any]] = mapped_column(JSON_VARIANT, default=dict, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, server_default=func.now(), nullable=False
    )

    client: Mapped["Client"] = relationship(back_populates="certificates")
    snapshots: Mapped[list["CertificateSnapshot"]] = relationship(
        back_populates="certificate", cascade="all, delete-orphan", passive_deletes=True
    )
    correction_issues: Mapped[list["CertificateCorrectionIssue"]] = relationship(
        back_populates="certificate", cascade="all, delete-orphan", passive_deletes=True
    )
    annexures: Mapped[list["Annexure"]] = relationship(
        back_populates="certificate", cascade="all, delete-orphan", passive_deletes=True
    )
    documents: Mapped[list["DocumentRecord"]] = relationship(
        back_populates="certificate", cascade="all, delete-orphan", passive_deletes=True
    )


class CertificateSnapshot(Base):
    """Historical point-in-time JSONB snapshots for certificate auditability and rollback."""

    __tablename__ = "certificate_snapshots"
    __table_args__ = (
        UniqueConstraint("certificate_id", "version_no", name="uq_snapshot_cert_version"),
        Index("ix_snapshots_user_cert", "user_id", "certificate_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    certificate_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("certificates.id", ondelete="CASCADE"), nullable=False
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("user_profiles.id", ondelete="CASCADE"), nullable=False
    )
    version_no: Mapped[int] = mapped_column(Integer, nullable=False)
    created_by: Mapped[str] = mapped_column(String(150), default="", nullable=False)
    correction_reason: Mapped[str] = mapped_column(String(500), default="", nullable=False)
    changed_fields_json: Mapped[list[dict[str, Any]]] = mapped_column(JSON_VARIANT, default=list, nullable=False)
    validation_result_json: Mapped[dict[str, Any]] = mapped_column(JSON_VARIANT, default=dict, nullable=False)
    snapshot_json: Mapped[dict[str, Any]] = mapped_column(JSON_VARIANT, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, server_default=func.now(), nullable=False
    )

    certificate: Mapped["Certificate"] = relationship(back_populates="snapshots")


class CertificateCorrectionIssue(Base):
    """Structured correction issues linked to a certificate for review & targeted editing."""

    __tablename__ = "certificate_correction_issues"
    __table_args__ = (
        Index("ix_correction_issues_user_cert", "user_id", "certificate_id"),
        CheckConstraint(
            "severity IN ('low', 'medium', 'high', 'critical')",
            name="ck_issue_severity",
        ),
        CheckConstraint(
            "status IN ('open', 'in_progress', 'resolved', 'dismissed')",
            name="ck_issue_status",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    certificate_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("certificates.id", ondelete="CASCADE"), nullable=False
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("user_profiles.id", ondelete="CASCADE"), nullable=False
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    affected_section: Mapped[str] = mapped_column(String(64), default="applicant_details", nullable=False)
    severity: Mapped[str] = mapped_column(String(20), default="medium", nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="open", nullable=False)
    field_hint: Mapped[str] = mapped_column(String(120), default="", nullable=False)
    created_by: Mapped[str] = mapped_column(String(150), default="", nullable=False)
    resolved_by: Mapped[str] = mapped_column(String(150), default="", nullable=False)
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, server_default=func.now(), nullable=False
    )

    certificate: Mapped["Certificate"] = relationship(back_populates="correction_issues")


class Annexure(Base):
    """Relational annexure summary bucket (I..V) per certificate."""

    __tablename__ = "annexures"
    __table_args__ = (
        UniqueConstraint("certificate_id", "annexure_key", name="uq_annexure_cert_key"),
        CheckConstraint(
            "annexure_key IN ('immovableProperties', 'bankBalances', 'annualIncomes', 'educationLoans', 'familySavings')",
            name="ck_annexure_key",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    certificate_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("certificates.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("user_profiles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    annexure_key: Mapped[str] = mapped_column(String(32), nullable=False)
    total_inr: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=Decimal("0.00"), nullable=False)
    total_fc: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=Decimal("0.00"), nullable=False)
    row_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, server_default=func.now(), nullable=False
    )

    certificate: Mapped["Certificate"] = relationship(back_populates="annexures")
    entries: Mapped[list["FinancialEntry"]] = relationship(
        back_populates="annexure", cascade="all, delete-orphan"
    )


class FinancialEntry(Base):
    """Normalized asset, bank, income, loan, or savings row under an Annexure."""

    __tablename__ = "financial_entries"
    __table_args__ = (
        Index("ix_fin_entries_cert_annex", "certificate_id", "annexure_id"),
        CheckConstraint("amount_inr >= 0", name="ck_entry_amount_inr_nonneg"),
        CheckConstraint("ownership_percentage >= 0 AND ownership_percentage <= 100", name="ck_entry_ownership_pct"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    annexure_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("annexures.id", ondelete="CASCADE"), nullable=False
    )
    certificate_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("certificates.id", ondelete="CASCADE"), nullable=False
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("user_profiles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    external_row_key: Mapped[str] = mapped_column(String(80), nullable=False)
    label: Mapped[str] = mapped_column(String(200), default="", nullable=False)
    amount_inr: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=Decimal("0.00"), nullable=False)
    ownership_percentage: Mapped[Decimal] = mapped_column(Numeric(5, 2), default=Decimal("100.00"), nullable=False)
    effective_inr: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=Decimal("0.00"), nullable=False)
    amount_fc: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=Decimal("0.00"), nullable=False)
    payload_json: Mapped[dict[str, Any]] = mapped_column(JSON_VARIANT, default=dict, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, server_default=func.now(), nullable=False
    )

    annexure: Mapped["Annexure"] = relationship(back_populates="entries")


class DocumentRecord(Base):
    """Metadata for supporting evidence files stored encrypted inside a private Amazon S3 bucket."""

    __tablename__ = "documents"
    __table_args__ = (
        Index("ix_docs_user_cert", "user_id", "certificate_id"),
        CheckConstraint(
            "verification_status IN ('missing', 'pending_verification', 'verified', 'rejected')",
            name="ck_doc_verif_status",
        ),
        CheckConstraint("file_size_bytes > 0", name="ck_doc_size_pos"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("user_profiles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    certificate_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("certificates.id", ondelete="CASCADE"), nullable=False
    )
    annexure_key: Mapped[str] = mapped_column(String(32), nullable=False)
    annexure_row_id: Mapped[str] = mapped_column(String(80), nullable=False)
    document_category: Mapped[str] = mapped_column(String(48), nullable=False)
    file_name: Mapped[str] = mapped_column(String(255), nullable=False)
    mime_type: Mapped[str] = mapped_column(String(120), nullable=False)
    file_size_bytes: Mapped[int] = mapped_column(BigInteger, nullable=False)
    s3_bucket: Mapped[str] = mapped_column(String(128), nullable=False)
    s3_key: Mapped[str] = mapped_column(String(512), unique=True, nullable=False)
    encryption_mode: Mapped[str] = mapped_column(String(32), default="AES256", nullable=False)
    verification_status: Mapped[str] = mapped_column(String(32), default="pending_verification", nullable=False)
    ca_remarks: Mapped[str] = mapped_column(Text, default="", nullable=False)
    upload_confirmed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, server_default=func.now(), nullable=False
    )

    certificate: Mapped["Certificate"] = relationship(back_populates="documents")


class AuditEventRecord(Base):
    """Practitioner action audit log scoped strictly by user_id."""

    __tablename__ = "audit_logs"
    __table_args__ = (Index("ix_audit_user_ts", "user_id", "timestamp"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("user_profiles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    actor: Mapped[str] = mapped_column(String(120), nullable=False)
    action: Mapped[str] = mapped_column(String(80), nullable=False)
    entity_type: Mapped[str] = mapped_column(String(60), nullable=False)
    entity_id: Mapped[str] = mapped_column(String(80), nullable=False)
    summary: Mapped[str] = mapped_column(String(300), nullable=False)
    timestamp: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, server_default=func.now(), nullable=False
    )

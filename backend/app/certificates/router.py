"""Certificates, Certificate Snapshots & Unified Workspace Hydration Router."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.annexures.router import sync_normalized_annexures_from_snapshot
from app.audit.router import serialize_audit
from app.auth.jwt_verifier import AuthenticatedSupabaseUser, get_current_user
from app.calculations.service import (
    aggregate_certificate_annexures,
    parse_positive_finite_decimal,
    validate_icai_udin,
)
from app.clients.router import resolve_client_by_key_or_uuid, serialize_client
from app.db.models import (
    AuditEventRecord,
    CAProfile,
    Certificate,
    CertificateCorrectionIssue,
    CertificateSnapshot,
    Client,
    DocumentRecord,
)
from app.db.session import get_db

router = APIRouter(tags=["certificates"])


class CertificateUpsertRequest(BaseModel):
    clientId: str = Field(min_length=1, max_length=80)
    title: str = Field(min_length=1, max_length=250)
    certificateType: Literal["student_visa", "tourist_visa"]
    status: Literal[
        "draft",
        "data_complete",
        "generated",
        "correction_required",
        "pending_ca_review",
        "approved",
        "exported",
    ]
    totalAssetsINR: float = Field(ge=0)
    totalAssetsFC: float = Field(ge=0)
    currencyCode: str = Field(min_length=3, max_length=6)
    currencySymbol: str = Field(max_length=8)
    snapshot: dict[str, Any]


class CertificateFinalizeRequest(BaseModel):
    udin: str | None = None


class CorrectionIssueCreateRequest(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str = Field(default="", max_length=2000)
    affectedSection: str = Field(default="applicant_details", max_length=64)
    severity: Literal["low", "medium", "high", "critical"] = "medium"
    status: Literal["open", "in_progress", "resolved", "dismissed"] = "open"
    fieldHint: str = Field(default="", max_length=120)


class CorrectionIssueUpdateRequest(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=2000)
    affectedSection: str | None = Field(default=None, max_length=64)
    severity: Literal["low", "medium", "high", "critical"] | None = None
    status: Literal["open", "in_progress", "resolved", "dismissed"] | None = None
    fieldHint: str | None = Field(default=None, max_length=120)


class RequestCorrectionPayload(BaseModel):
    reason: str = Field(default="", max_length=500)
    issue: CorrectionIssueCreateRequest | None = None


class SaveCorrectionRequest(BaseModel):
    title: str = Field(min_length=1, max_length=250)
    certificateType: Literal["student_visa", "tourist_visa"]
    currencyCode: str = Field(min_length=3, max_length=6)
    currencySymbol: str = Field(max_length=8)
    correctionReason: str = Field(min_length=1, max_length=500)
    snapshot: dict[str, Any]
    resolvedIssueIds: list[str] = Field(default_factory=list)


class ApproveCertificateRequest(BaseModel):
    reviewedBy: str = Field(min_length=1, max_length=150)
    notes: str = Field(default="", max_length=2000)
    checklistConfirmed: bool = True
    statutoryWordingConfirmed: bool = True
    roundingPolicyConfirmed: bool = False


def serialize_issue(issue: CertificateCorrectionIssue) -> dict[str, Any]:
    return {
        "id": str(issue.id),
        "title": issue.title,
        "description": issue.description,
        "affectedSection": issue.affected_section,
        "severity": issue.severity,
        "status": issue.status,
        "fieldHint": issue.field_hint,
        "createdBy": issue.created_by,
        "resolvedBy": issue.resolved_by or None,
        "resolvedAt": issue.resolved_at.isoformat() if issue.resolved_at else None,
        "createdAt": issue.created_at.isoformat(),
    }


def serialize_version(snap: CertificateSnapshot) -> dict[str, Any]:
    return {
        "id": str(snap.id),
        "versionNo": snap.version_no,
        "createdAt": snap.created_at.isoformat(),
        "createdBy": snap.created_by or "Practitioner",
        "correctionReason": snap.correction_reason or "",
        "changedFields": snap.changed_fields_json or [],
        "validationResult": snap.validation_result_json or {"valid": True, "issues": []},
        "snapshot": snap.snapshot_json,
    }


def compute_snapshot_field_diff(
    prev_snapshot: dict[str, Any] | None,
    next_snapshot: dict[str, Any],
) -> list[dict[str, str]]:
    """Compute a deterministic field-level diff between two certificate snapshots."""
    if not prev_snapshot:
        return []

    changes: list[dict[str, str]] = []

    def _compare(section: str, field: str, label: str, old_val: Any, new_val: Any) -> None:
        old_s = "" if old_val is None else str(old_val).strip()
        new_s = "" if new_val is None else str(new_val).strip()
        if old_s != new_s:
            changes.append(
                {
                    "section": section,
                    "field": field,
                    "label": label,
                    "previousValue": old_s or "—",
                    "newValue": new_s or "—",
                }
            )

    prev_ca = prev_snapshot.get("caDetails") if isinstance(prev_snapshot.get("caDetails"), dict) else {}
    next_ca = next_snapshot.get("caDetails") if isinstance(next_snapshot.get("caDetails"), dict) else {}
    for key, lbl in (
        ("caName", "CA Name"),
        ("membershipNumber", "Membership Number"),
        ("firmName", "Firm Name"),
        ("dateOfReport", "Date of Report"),
        ("place", "Place"),
        ("udin", "UDIN"),
    ):
        _compare("ca_details", f"caDetails.{key}", lbl, prev_ca.get(key), next_ca.get(key))

    prev_cur = prev_snapshot.get("currencyDetails") if isinstance(prev_snapshot.get("currencyDetails"), dict) else {}
    next_cur = next_snapshot.get("currencyDetails") if isinstance(next_snapshot.get("currencyDetails"), dict) else {}
    for key, lbl in (
        ("proposedCountryOfVisit", "Proposed Country of Visit"),
        ("currencyCode", "Currency Code"),
        ("exchangeRateINR", "Exchange Rate (INR)"),
    ):
        _compare("currency_fx", f"currencyDetails.{key}", lbl, prev_cur.get(key), next_cur.get(key))

    prev_stu = prev_snapshot.get("studentClientDetails") if isinstance(prev_snapshot.get("studentClientDetails"), dict) else {}
    next_stu = next_snapshot.get("studentClientDetails") if isinstance(next_snapshot.get("studentClientDetails"), dict) else {}
    for key, lbl in (
        ("applicantName", "Student Applicant Name"),
        ("passportNumber", "Student Passport No."),
        ("residentialAddress", "Residential Address"),
    ):
        _compare("applicant_details", f"studentClientDetails.{key}", lbl, prev_stu.get(key), next_stu.get(key))

    prev_tour = prev_snapshot.get("touristClientDetails") if isinstance(prev_snapshot.get("touristClientDetails"), dict) else {}
    next_tour = next_snapshot.get("touristClientDetails") if isinstance(next_snapshot.get("touristClientDetails"), dict) else {}
    _compare("applicant_details", "touristClientDetails.inviterName", "Inviter Name", prev_tour.get("inviterName"), next_tour.get("inviterName"))
    _compare("applicant_details", "touristClientDetails.permanentAddress", "Permanent Address", prev_tour.get("permanentAddress"), next_tour.get("permanentAddress"))
    if prev_tour.get("applicants") != next_tour.get("applicants"):
        prev_apps = prev_tour.get("applicants") if isinstance(prev_tour.get("applicants"), list) else []
        next_apps = next_tour.get("applicants") if isinstance(next_tour.get("applicants"), list) else []
        _compare(
            "applicant_details",
            "touristClientDetails.applicants",
            "Tourist Applicants",
            "; ".join(f"{a.get('fullName', '')} ({a.get('passportNumber', '')})" for a in prev_apps if isinstance(a, dict)),
            "; ".join(f"{a.get('fullName', '')} ({a.get('passportNumber', '')})" for a in next_apps if isinstance(a, dict)),
        )

    prev_ann = prev_snapshot.get("annexures") if isinstance(prev_snapshot.get("annexures"), dict) else {}
    next_ann = next_snapshot.get("annexures") if isinstance(next_snapshot.get("annexures"), dict) else {}
    annex_map = (
        ("immovableProperties", "annexure_1", "Annexure I (Properties)"),
        ("bankBalances", "annexure_2", "Annexure II (Bank Balances)"),
        ("annualIncomes", "annexure_3", "Annexure III (Annual Income)"),
        ("educationLoans", "annexure_4", "Annexure IV (Education Loans)"),
        ("familySavings", "annexure_5", "Annexure V (Family Savings)"),
    )
    for key, sec, lbl in annex_map:
        p_rows = prev_ann.get(key) if isinstance(prev_ann.get(key), list) else []
        n_rows = next_ann.get(key) if isinstance(next_ann.get(key), list) else []
        if p_rows != n_rows:
            p_sum = sum(Decimal(str(r.get("amountINR") or 0)) for r in p_rows if isinstance(r, dict))
            n_sum = sum(Decimal(str(r.get("amountINR") or 0)) for r in n_rows if isinstance(r, dict))
            _compare(
                sec,
                f"annexures.{key}",
                lbl,
                f"{len(p_rows)} row(s), INR {p_sum:,.2f}",
                f"{len(n_rows)} row(s), INR {n_sum:,.2f}",
            )

    if prev_snapshot.get("customNotes") != next_snapshot.get("customNotes"):
        _compare(
            "certificate_notes",
            "customNotes",
            "Certificate Notes",
            " | ".join(prev_snapshot.get("customNotes") or ["Default Statutory Notes"]),
            " | ".join(next_snapshot.get("customNotes") or ["Default Statutory Notes"]),
        )

    return changes


def _get_owned_cert(db: Session, user_id: uuid.UUID, cert_id: str) -> Certificate:
    cert = db.scalar(
        select(Certificate).where(
            Certificate.user_id == user_id,
            Certificate.external_cert_key == cert_id,
        )
    )
    if cert is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Certificate not found or access denied.",
        )
    return cert


def serialize_certificate(cert: Certificate, client_external_key: str) -> dict[str, Any]:
    return {
        "id": cert.external_cert_key,
        "uuid": str(cert.id),
        "clientId": client_external_key,
        "title": cert.title,
        "certificateType": cert.certificate_type,
        "status": cert.status,
        "exchangeRateINR": float(cert.exchange_rate_inr),
        "totalAssetsINR": float(cert.total_assets_inr),
        "totalAssetsFC": float(cert.total_assets_fc),
        "currencyCode": cert.currency_code,
        "currencySymbol": cert.currency_symbol,
        "isDemoProfile": False,
        "updatedAt": cert.updated_at.isoformat(),
        "snapshot": cert.snapshot_json,
    }


def serialize_document_meta(doc: DocumentRecord, cert_external_key: str) -> dict[str, Any]:
    return {
        "id": str(doc.id),
        "certificateId": cert_external_key,
        "annexureKey": doc.annexure_key,
        "annexureRowId": doc.annexure_row_id,
        "documentName": doc.file_name,
        "documentCategory": doc.document_category,
        "mimeType": doc.mime_type,
        "fileSizeBytes": doc.file_size_bytes,
        "uploadDate": doc.created_at.date().isoformat(),
        "verificationStatus": doc.verification_status,
        "caRemarks": doc.ca_remarks,
        "hasBinaryBlob": bool(doc.upload_confirmed_at),
        "storageBackend": "s3",
        "encryptionMode": doc.encryption_mode,
        "s3Key": doc.s3_key,
    }


@router.get("/api/workspace")
def get_workspace(
    user: AuthenticatedSupabaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    ca_row = db.scalar(select(CAProfile).where(CAProfile.user_id == user.id))
    client_rows = db.scalars(
        select(Client).where(Client.user_id == user.id).order_by(Client.updated_at.desc())
    ).all()
    client_key_by_uuid = {c.id: c.external_client_key for c in client_rows}

    cert_rows = db.scalars(
        select(Certificate).where(Certificate.user_id == user.id).order_by(Certificate.updated_at.desc())
    ).all()
    cert_key_by_uuid = {c.id: c.external_cert_key for c in cert_rows}

    doc_rows = db.scalars(
        select(DocumentRecord)
        .where(DocumentRecord.user_id == user.id)
        .order_by(DocumentRecord.created_at.desc())
    ).all()

    audit_rows = db.scalars(
        select(AuditEventRecord)
        .where(AuditEventRecord.user_id == user.id)
        .order_by(AuditEventRecord.timestamp.desc())
        .limit(200)
    ).all()

    return {
        "caProfile": ca_row.data_json if ca_row else None,
        "clients": [serialize_client(c) for c in client_rows],
        "certificates": [
            serialize_certificate(c, client_key_by_uuid.get(c.client_id, str(c.client_id)))
            for c in cert_rows
        ],
        "documents": [
            serialize_document_meta(d, cert_key_by_uuid.get(d.certificate_id, str(d.certificate_id)))
            for d in doc_rows
        ],
        "auditTrail": [serialize_audit(a) for a in audit_rows],
    }


@router.get("/api/certificates/{cert_id}")
def get_certificate(
    cert_id: str,
    user: AuthenticatedSupabaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    cert = db.scalar(
        select(Certificate).where(
            Certificate.user_id == user.id,
            Certificate.external_cert_key == cert_id,
        )
    )
    if cert is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Certificate not found or access denied.",
        )
    client = db.get(Client, cert.client_id)
    client_ext = client.external_client_key if client else str(cert.client_id)
    return {"certificate": serialize_certificate(cert, client_ext)}


@router.put("/api/certificates/{cert_id}")
def upsert_certificate(
    cert_id: str,
    body: CertificateUpsertRequest,
    user: AuthenticatedSupabaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    client = resolve_client_by_key_or_uuid(db, user.id, body.clientId)
    if client is None:
        # Auto-provision client row inside same user scope when saving fresh wizard certificate
        client = Client(
            user_id=user.id,
            external_client_key=body.clientId,
            display_name=body.title.split("—")[0].strip() or "Client",
            preferred_certificate_type=body.certificateType,
        )
        db.add(client)
        db.flush()

    sanitized_snapshot = {
        **body.snapshot,
        "isDemoProfile": False,
        "certificateId": cert_id,
        "clientId": client.external_client_key,
    }

    currency_obj = sanitized_snapshot.get("currencyDetails")
    if isinstance(currency_obj, dict) and "exchangeRateINR" in currency_obj and currency_obj.get("exchangeRateINR") is not None:
        try:
            validated_rate = parse_positive_finite_decimal(currency_obj.get("exchangeRateINR"), "Exchange rate")
        except ValueError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    else:
        validated_rate = None

    review_decision = sanitized_snapshot.get("reviewDecision")
    review_status = str(review_decision.get("status") or "").strip().lower() if isinstance(review_decision, dict) else "pending"
    ca_details = sanitized_snapshot.get("caDetails")
    raw_udin = (
        str(sanitized_snapshot.get("udin") or "")
        or (str(ca_details.get("udin") or "") if isinstance(ca_details, dict) else "")
    )
    wants_final = (
        body.status == "exported"
        or bool(sanitized_snapshot.get("isFinalized"))
        or sanitized_snapshot.get("exportMode") == "final"
    )
    if wants_final:
        try:
            normalized_udin = validate_icai_udin(raw_udin)
        except ValueError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
        if review_status != "approved":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Certificate must be explicitly CA-approved before final export.",
            )
        sanitized_snapshot["udin"] = normalized_udin
        sanitized_snapshot["isFinalized"] = True
        sanitized_snapshot["exportMode"] = "final"
        if isinstance(ca_details, dict):
            sanitized_snapshot["caDetails"] = {**ca_details, "udin": normalized_udin}
    elif body.status == "approved" and review_status != "approved":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Certificate cannot be marked approved without an approved CA review decision.",
        )

    cert = db.scalar(
        select(Certificate).where(
            Certificate.user_id == user.id,
            Certificate.external_cert_key == cert_id,
        )
    )
    previous_rate = cert.exchange_rate_inr if cert is not None else None
    if cert is None:
        cert = Certificate(
            user_id=user.id,
            client_id=client.id,
            external_cert_key=cert_id,
            title=body.title.strip(),
            certificate_type=body.certificateType,
            status=body.status,
            currency_code=body.currencyCode.upper(),
            currency_symbol=body.currencySymbol,
            exchange_rate_inr=validated_rate if validated_rate is not None else Decimal("85.0000"),
            total_assets_inr=Decimal("0.00"),
            total_assets_fc=Decimal("0.00"),
            snapshot_json=sanitized_snapshot,
        )
        db.add(cert)
        db.flush()
    else:
        cert.client_id = client.id
        cert.title = body.title.strip()
        cert.certificate_type = body.certificateType
        cert.status = body.status
        cert.currency_code = body.currencyCode.upper()
        cert.currency_symbol = body.currencySymbol
        cert.snapshot_json = sanitized_snapshot

    # Server-recompute normalized Annexures & FinancialEntries cleanly using Decimal rate
    computed = sync_normalized_annexures_from_snapshot(db, user.id, cert, sanitized_snapshot)
    if wants_final and computed["total_assets_inr"] <= 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Certificate must contain positive confirmed net worth before final export.",
        )

    if previous_rate is not None and previous_rate != cert.exchange_rate_inr:
        fx_meta = sanitized_snapshot.get("exchangeRateMeta")
        fx_source = str(fx_meta.get("source") or "Manual Entry") if isinstance(fx_meta, dict) else "Manual Entry"
        fx_date = str(fx_meta.get("effectiveDate") or "") if isinstance(fx_meta, dict) else ""
        db.add(
            AuditEventRecord(
                user_id=user.id,
                actor=user.full_name or user.email,
                action="UPDATE_EXCHANGE_RATE",
                entity_type="certificate",
                entity_id=cert_id,
                summary=f"Updated {cert.currency_code} rate from {previous_rate} to {cert.exchange_rate_inr} INR ({fx_source}{f', effective {fx_date}' if fx_date else ''})",
            )
        )

    # Record point-in-time snapshot history
    max_ver = db.scalar(
        select(func.coalesce(func.max(CertificateSnapshot.version_no), 0)).where(
            CertificateSnapshot.certificate_id == cert.id
        )
    ) or 0
    latest_snap = db.scalar(
        select(CertificateSnapshot)
        .where(CertificateSnapshot.certificate_id == cert.id)
        .order_by(CertificateSnapshot.version_no.desc())
        .limit(1)
    )
    field_diffs = compute_snapshot_field_diff(
        latest_snap.snapshot_json if latest_snap else None,
        sanitized_snapshot,
    )
    db.add(
        CertificateSnapshot(
            certificate_id=cert.id,
            user_id=user.id,
            version_no=int(max_ver) + 1,
            created_by=user.full_name or user.email,
            correction_reason="Workspace save" if max_ver > 0 else "Initial certificate draft",
            changed_fields_json=field_diffs,
            validation_result_json={
                "valid": computed["total_assets_inr"] > 0,
                "totalAssetsINR": float(computed["total_assets_inr"]),
                "totalAssetsFC": float(computed["total_assets_fc"]),
            },
            snapshot_json=sanitized_snapshot,
        )
    )

    db.commit()
    db.refresh(cert)
    return {
        "saved": True,
        "id": cert.external_cert_key,
        "uuid": str(cert.id),
        "status": cert.status,
        "exchangeRateINR": float(cert.exchange_rate_inr),
        "totalAssetsINR": float(cert.total_assets_inr),
        "totalAssetsFC": float(cert.total_assets_fc),
        "updatedAt": cert.updated_at.isoformat(),
    }


def _evaluate_export_gate(
    cert: Certificate,
    db: Session,
    user_id: Any,
    candidate_udin: str | None = None,
) -> dict[str, Any]:
    """Evaluate mandatory blockers, non-blocking warnings, and optional document notices for final export."""
    snapshot = dict(cert.snapshot_json or {})
    annexures_payload = snapshot.get("annexures") if isinstance(snapshot.get("annexures"), dict) else {}
    student_details = snapshot.get("studentClientDetails") if isinstance(snapshot.get("studentClientDetails"), dict) else {}
    calc_summary = aggregate_certificate_annexures(
        annexures_payload=annexures_payload,
        exchange_rate_inr=cert.exchange_rate_inr,
        education_loan_availed=bool(student_details.get("educationLoanAvailed", False)),
    )

    ca_details = dict(snapshot.get("caDetails") or {}) if isinstance(snapshot.get("caDetails"), dict) else {}
    review_decision = snapshot.get("reviewDecision") if isinstance(snapshot.get("reviewDecision"), dict) else {}
    review_status = str(review_decision.get("status") or "").strip().lower()

    checklist_confirmed = bool(review_decision.get("checklistConfirmed", False))
    statutory_confirmed = bool(review_decision.get("statutoryWordingConfirmed", False))
    rounding_confirmed = (
        True if not calc_summary["has_rounding_discrepancy"] else bool(review_decision.get("roundingPolicyConfirmed"))
    )

    open_issues_count = db.scalar(
        select(func.count(CertificateCorrectionIssue.id)).where(
            CertificateCorrectionIssue.user_id == user_id,
            CertificateCorrectionIssue.certificate_id == cert.id,
            CertificateCorrectionIssue.status.in_(("open", "in_progress")),
        )
    ) or 0

    doc_count = db.scalar(
        select(func.count(DocumentRecord.id)).where(
            DocumentRecord.certificate_id == cert.id,
        )
    ) or 0

    mandatory_blockers: list[dict[str, str]] = []
    warnings: list[dict[str, str]] = []
    optional_documents_notice: list[dict[str, str]] = []

    ca_approved_flag = (cert.status in ("approved", "exported") or review_status == "approved")
    if not ca_approved_flag:
        mandatory_blockers.append({
            "code": "CERT_NOT_CA_APPROVED",
            "message": "Certificate must be explicitly CA-approved before final export.",
        })
    if not checklist_confirmed:
        mandatory_blockers.append({
            "code": "CHECKLIST_INCOMPLETE",
            "message": "CA review checklist confirmation is required before final export.",
        })
    if not statutory_confirmed:
        mandatory_blockers.append({
            "code": "UNRES-NOTE-001",
            "message": "Statutory wording adaptation (UNRES-NOTE-001 / UNRES-NOTE-002) is pending CA approval.",
        })
    if calc_summary["has_rounding_discrepancy"] and not rounding_confirmed:
        mandatory_blockers.append({
            "code": "UNRES-ROUND-001",
            "message": (
                f"Unresolved subtotal rounding discrepancy (UNRES-ROUND-001): "
                f"row sum {calc_summary['displayed_rows_sum_fc']} differs from aggregate "
                f"{calc_summary['converted_aggregate_fc']} by {calc_summary['rounding_discrepancy_delta_fc']}."
            ),
        })
    elif calc_summary["has_rounding_discrepancy"] and rounding_confirmed:
        warnings.append({
            "code": "UNRES-ROUND-001_CONFIRMED",
            "message": (
                f"Subtotal rounding delta ({calc_summary['rounding_discrepancy_delta_fc']}) disclosed under CA-confirmed rounding policy."
            ),
        })
    if open_issues_count > 0:
        mandatory_blockers.append({
            "code": "OPEN_CORRECTION_ISSUES",
            "message": f"{open_issues_count} open correction issue(s) must be resolved before final export.",
        })
    if cert.total_assets_inr <= 0:
        mandatory_blockers.append({
            "code": "ZERO_NET_WORTH",
            "message": "Certificate must contain positive confirmed net worth before final export.",
        })

    raw_udin = (
        (candidate_udin if candidate_udin is not None else "")
        or str(ca_details.get("udin") or "")
        or str(snapshot.get("udin") or "")
    )
    normalized_udin: str | None = None
    try:
        normalized_udin = validate_icai_udin(raw_udin)
    except ValueError as exc:
        mandatory_blockers.append({
            "code": "UDIN_SYNTAX_INVALID",
            "message": f"{exc} (Syntax check only — does not verify ICAI portal registration.)",
        })

    if doc_count == 0:
        optional_documents_notice.append({
            "code": "OPTIONAL_SUPPORTING_DOCS",
            "message": "No supporting evidence files uploaded to S3 yet (optional unless required by CA engagement policy).",
        })

    effective_ca_approved = (
        ca_approved_flag
        and checklist_confirmed
        and statutory_confirmed
        and rounding_confirmed
        and open_issues_count == 0
    )

    return {
        "allowed": len(mandatory_blockers) == 0,
        "mandatoryBlockers": mandatory_blockers,
        "warnings": warnings,
        "optionalDocumentsNotice": optional_documents_notice,
        "normalizedUdin": normalized_udin,
        "udinVerificationMode": "syntax_only",
        "caApproved": effective_ca_approved,
        "hasRoundingDiscrepancy": calc_summary["has_rounding_discrepancy"],
        "roundingPolicyConfirmed": rounding_confirmed,
        "statutoryWordingConfirmed": statutory_confirmed,
        "checklistConfirmed": checklist_confirmed,
        "openIssuesCount": open_issues_count,
    }


@router.post("/api/certificates/{cert_id}/export-eligibility")
def check_certificate_export_eligibility(
    cert_id: str,
    body: CertificateFinalizeRequest | None = None,
    user: AuthenticatedSupabaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Verify server-side whether a certificate satisfies all mandatory CA approval & export gates."""
    cert = db.scalar(
        select(Certificate).where(
            Certificate.user_id == user.id,
            Certificate.external_cert_key == cert_id,
        )
    )
    if cert is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Certificate not found or access denied.",
        )
    return _evaluate_export_gate(
        cert=cert,
        db=db,
        user_id=user.id,
        candidate_udin=body.udin if body else None,
    )


@router.post("/api/certificates/{cert_id}/finalize")
def finalize_certificate_export(
    cert_id: str,
    body: CertificateFinalizeRequest | None = None,
    user: AuthenticatedSupabaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Validate mandatory UDIN and CA approval server-side before marking a certificate finalized."""
    cert = db.scalar(
        select(Certificate).where(
            Certificate.user_id == user.id,
            Certificate.external_cert_key == cert_id,
        )
    )
    if cert is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Certificate not found or access denied.",
        )

    gate = _evaluate_export_gate(
        cert=cert,
        db=db,
        user_id=user.id,
        candidate_udin=body.udin if body else None,
    )
    if not gate["allowed"]:
        first_blocker = gate["mandatoryBlockers"][0]
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=first_blocker["message"],
        )

    snapshot = dict(cert.snapshot_json or {})
    ca_details = dict(snapshot.get("caDetails") or {}) if isinstance(snapshot.get("caDetails"), dict) else {}
    normalized_udin = str(gate["normalizedUdin"])

    finalized_at = datetime.now(timezone.utc).isoformat()
    ca_details["udin"] = normalized_udin
    snapshot["caDetails"] = ca_details
    snapshot["udin"] = normalized_udin
    snapshot["isFinalized"] = True
    snapshot["exportMode"] = "final"
    snapshot["finalizedAt"] = finalized_at
    snapshot["hasBeenGenerated"] = True

    cert.status = "exported"
    cert.snapshot_json = snapshot

    max_ver = db.scalar(
        select(func.coalesce(func.max(CertificateSnapshot.version_no), 0)).where(
            CertificateSnapshot.certificate_id == cert.id
        )
    ) or 0
    db.add(
        CertificateSnapshot(
            certificate_id=cert.id,
            user_id=user.id,
            version_no=int(max_ver) + 1,
            created_by=user.full_name or user.email,
            correction_reason="Final PDF export",
            changed_fields_json=[],
            validation_result_json={"valid": True, "exported": True},
            snapshot_json=snapshot,
        )
    )
    db.add(
        AuditEventRecord(
            user_id=user.id,
            actor=user.full_name or user.email,
            action="FINALIZE_CERTIFICATE",
            entity_type="certificate",
            entity_id=cert_id,
            summary=f"Finalized {cert.certificate_type} certificate with syntax-validated manual UDIN {normalized_udin} (not verified via ICAI API)",
        )
    )
    db.commit()
    db.refresh(cert)

    client = db.get(Client, cert.client_id)
    client_ext = client.external_client_key if client else str(cert.client_id)
    return {
        "finalized": True,
        "udin": normalized_udin,
        "finalizedAt": finalized_at,
        "certificate": serialize_certificate(cert, client_ext),
    }


@router.get("/api/certificates/{cert_id}/snapshots")
def list_certificate_snapshots(
    cert_id: str,
    user: AuthenticatedSupabaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    cert = db.scalar(
        select(Certificate).where(
            Certificate.user_id == user.id,
            Certificate.external_cert_key == cert_id,
        )
    )
    if cert is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Certificate not found.")

    rows = db.scalars(
        select(CertificateSnapshot)
        .where(
            CertificateSnapshot.user_id == user.id,
            CertificateSnapshot.certificate_id == cert.id,
        )
        .order_by(CertificateSnapshot.version_no.desc())
    ).all()
    return {
        "certificateId": cert.external_cert_key,
        "snapshots": [serialize_version(s) for s in rows],
    }


@router.get("/api/certificates/{cert_id}/versions")
def list_certificate_versions(
    cert_id: str,
    user: AuthenticatedSupabaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    cert = _get_owned_cert(db, user.id, cert_id)
    rows = db.scalars(
        select(CertificateSnapshot)
        .where(
            CertificateSnapshot.user_id == user.id,
            CertificateSnapshot.certificate_id == cert.id,
        )
        .order_by(CertificateSnapshot.version_no.desc())
    ).all()
    return {
        "certificateId": cert.external_cert_key,
        "currentVersion": rows[0].version_no if rows else 1,
        "versions": [serialize_version(s) for s in rows],
    }


@router.get("/api/certificates/{cert_id}/versions/compare")
def compare_certificate_versions(
    cert_id: str,
    from_version: int,
    to_version: int,
    user: AuthenticatedSupabaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    cert = _get_owned_cert(db, user.id, cert_id)
    snap_from = db.scalar(
        select(CertificateSnapshot).where(
            CertificateSnapshot.user_id == user.id,
            CertificateSnapshot.certificate_id == cert.id,
            CertificateSnapshot.version_no == from_version,
        )
    )
    snap_to = db.scalar(
        select(CertificateSnapshot).where(
            CertificateSnapshot.user_id == user.id,
            CertificateSnapshot.certificate_id == cert.id,
            CertificateSnapshot.version_no == to_version,
        )
    )
    if snap_from is None or snap_to is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="One or both requested certificate versions were not found.",
        )
    diff = compute_snapshot_field_diff(snap_from.snapshot_json, snap_to.snapshot_json)
    return {
        "certificateId": cert.external_cert_key,
        "fromVersion": serialize_version(snap_from),
        "toVersion": serialize_version(snap_to),
        "changedFields": diff,
    }


@router.get("/api/certificates/{cert_id}/versions/{version_no}")
def get_certificate_version(
    cert_id: str,
    version_no: int,
    user: AuthenticatedSupabaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    cert = _get_owned_cert(db, user.id, cert_id)
    snap = db.scalar(
        select(CertificateSnapshot).where(
            CertificateSnapshot.user_id == user.id,
            CertificateSnapshot.certificate_id == cert.id,
            CertificateSnapshot.version_no == version_no,
        )
    )
    if snap is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Certificate version not found.")
    return {"version": serialize_version(snap)}


@router.get("/api/certificates/{cert_id}/issues")
def list_correction_issues(
    cert_id: str,
    user: AuthenticatedSupabaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    cert = _get_owned_cert(db, user.id, cert_id)
    rows = db.scalars(
        select(CertificateCorrectionIssue)
        .where(
            CertificateCorrectionIssue.user_id == user.id,
            CertificateCorrectionIssue.certificate_id == cert.id,
        )
        .order_by(CertificateCorrectionIssue.created_at.desc())
    ).all()
    return {"issues": [serialize_issue(i) for i in rows]}


@router.post("/api/certificates/{cert_id}/issues", status_code=status.HTTP_201_CREATED)
def create_correction_issue(
    cert_id: str,
    body: CorrectionIssueCreateRequest,
    user: AuthenticatedSupabaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    cert = _get_owned_cert(db, user.id, cert_id)
    issue = CertificateCorrectionIssue(
        certificate_id=cert.id,
        user_id=user.id,
        title=body.title.strip(),
        description=body.description.strip(),
        affected_section=body.affectedSection.strip(),
        severity=body.severity,
        status=body.status,
        field_hint=body.fieldHint.strip(),
        created_by=user.full_name or user.email,
    )
    db.add(issue)
    if body.status in ("open", "in_progress") and cert.status in ("approved", "generated", "exported", "data_complete"):
        cert.status = "correction_required"
        snap = dict(cert.snapshot_json or {})
        snap["isFinalized"] = False
        review = dict(snap.get("reviewDecision") or {}) if isinstance(snap.get("reviewDecision"), dict) else {}
        if review.get("status") == "approved":
            review["status"] = "correction_requested"
            review["checklistConfirmed"] = False
        snap["reviewDecision"] = review
        cert.snapshot_json = snap

    db.add(
        AuditEventRecord(
            user_id=user.id,
            actor=user.full_name or user.email,
            action="ADD_CORRECTION_ISSUE",
            entity_type="review",
            entity_id=cert_id,
            summary=f"Logged correction issue ({body.severity}): {body.title.strip()}",
        )
    )
    db.commit()
    db.refresh(issue)
    return {"issue": serialize_issue(issue), "certificateStatus": cert.status}


@router.patch("/api/certificates/{cert_id}/issues/{issue_id}")
def update_correction_issue(
    cert_id: str,
    issue_id: str,
    body: CorrectionIssueUpdateRequest,
    user: AuthenticatedSupabaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    cert = _get_owned_cert(db, user.id, cert_id)
    try:
        issue_uuid = uuid.UUID(issue_id)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Issue not found.") from exc

    issue = db.scalar(
        select(CertificateCorrectionIssue).where(
            CertificateCorrectionIssue.id == issue_uuid,
            CertificateCorrectionIssue.certificate_id == cert.id,
            CertificateCorrectionIssue.user_id == user.id,
        )
    )
    if issue is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Issue not found or access denied.")

    if body.title is not None:
        issue.title = body.title.strip()
    if body.description is not None:
        issue.description = body.description.strip()
    if body.affectedSection is not None:
        issue.affected_section = body.affectedSection.strip()
    if body.severity is not None:
        issue.severity = body.severity
    if body.fieldHint is not None:
        issue.field_hint = body.fieldHint.strip()
    if body.status is not None:
        issue.status = body.status
        if body.status in ("resolved", "dismissed"):
            issue.resolved_by = user.full_name or user.email
            issue.resolved_at = datetime.now(timezone.utc)
        else:
            issue.resolved_by = ""
            issue.resolved_at = None

    db.commit()
    db.refresh(issue)
    return {"issue": serialize_issue(issue)}


@router.post("/api/certificates/{cert_id}/corrections/request")
def request_certificate_correction(
    cert_id: str,
    body: RequestCorrectionPayload | None = None,
    user: AuthenticatedSupabaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    cert = _get_owned_cert(db, user.id, cert_id)
    reason = (body.reason if body else "").strip() or "Correction requested during certificate review"

    snapshot = dict(cert.snapshot_json or {})
    review = dict(snapshot.get("reviewDecision") or {}) if isinstance(snapshot.get("reviewDecision"), dict) else {}
    review["status"] = "correction_requested"
    review["checklistConfirmed"] = False
    review["notes"] = reason
    snapshot["reviewDecision"] = review
    snapshot["isFinalized"] = False
    snapshot["exportMode"] = "draft"

    cert.status = "correction_required"
    cert.snapshot_json = snapshot

    created_issue = None
    if body and body.issue:
        created_issue = CertificateCorrectionIssue(
            certificate_id=cert.id,
            user_id=user.id,
            title=body.issue.title.strip(),
            description=body.issue.description.strip(),
            affected_section=body.issue.affectedSection.strip(),
            severity=body.issue.severity,
            status="open",
            field_hint=body.issue.fieldHint.strip(),
            created_by=user.full_name or user.email,
        )
        db.add(created_issue)

    db.add(
        AuditEventRecord(
            user_id=user.id,
            actor=user.full_name or user.email,
            action="REQUEST_CORRECTION",
            entity_type="review",
            entity_id=cert_id,
            summary=f"Correction requested: {reason}",
        )
    )
    db.commit()
    db.refresh(cert)
    if created_issue is not None:
        db.refresh(created_issue)

    client = db.get(Client, cert.client_id)
    client_ext = client.external_client_key if client else str(cert.client_id)
    return {
        "certificate": serialize_certificate(cert, client_ext),
        "issue": serialize_issue(created_issue) if created_issue else None,
    }


@router.post("/api/certificates/{cert_id}/corrections/save")
def save_certificate_correction(
    cert_id: str,
    body: SaveCorrectionRequest,
    user: AuthenticatedSupabaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Transactionally save certificate corrections, recompute Decimal totals, invalidate prior approval on material edits, and create a new immutable version."""
    cert = _get_owned_cert(db, user.id, cert_id)
    prev_snapshot = dict(cert.snapshot_json or {})

    client = db.get(Client, cert.client_id)
    client_ext = client.external_client_key if client else str(cert.client_id)

    sanitized_snapshot = {
        **body.snapshot,
        "isDemoProfile": False,
        "certificateId": cert_id,
        "clientId": client_ext,
        "isFinalized": False,
        "exportMode": "draft",
        "finalizedAt": None,
    }

    diff_entries = compute_snapshot_field_diff(prev_snapshot, sanitized_snapshot)
    material_sections = {
        "applicant_details",
        "annexure_1",
        "annexure_2",
        "annexure_3",
        "annexure_4",
        "annexure_5",
        "currency_fx",
        "certificate_notes",
        "ca_details",
    }
    has_material_change = any(c["section"] in material_sections for c in diff_entries)

    review = dict(sanitized_snapshot.get("reviewDecision") or {}) if isinstance(sanitized_snapshot.get("reviewDecision"), dict) else {}
    if has_material_change and review.get("status") == "approved":
        review["status"] = "pending"
        review["checklistConfirmed"] = False
    sanitized_snapshot["reviewDecision"] = review

    # Resolve any explicitly marked issues inside the same transaction
    for raw_issue_id in body.resolvedIssueIds:
        try:
            issue_uuid = uuid.UUID(raw_issue_id)
        except ValueError:
            continue
        issue = db.scalar(
            select(CertificateCorrectionIssue).where(
                CertificateCorrectionIssue.id == issue_uuid,
                CertificateCorrectionIssue.certificate_id == cert.id,
                CertificateCorrectionIssue.user_id == user.id,
            )
        )
        if issue is not None:
            issue.status = "resolved"
            issue.resolved_by = user.full_name or user.email
            issue.resolved_at = datetime.now(timezone.utc)

    db.flush()
    open_issues_count = db.scalar(
        select(func.count(CertificateCorrectionIssue.id)).where(
            CertificateCorrectionIssue.user_id == user.id,
            CertificateCorrectionIssue.certificate_id == cert.id,
            CertificateCorrectionIssue.status.in_(("open", "in_progress")),
        )
    ) or 0

    next_status = "correction_required" if open_issues_count > 0 else "pending_ca_review"

    cert.title = body.title.strip()
    cert.certificate_type = body.certificateType
    cert.currency_code = body.currencyCode.upper()
    cert.currency_symbol = body.currencySymbol
    cert.status = next_status
    cert.snapshot_json = sanitized_snapshot

    computed = sync_normalized_annexures_from_snapshot(db, user.id, cert, sanitized_snapshot)
    validation_issues: list[str] = []
    if computed["total_assets_inr"] <= 0:
        validation_issues.append("Confirmed Net Worth must be greater than zero.")

    max_ver = db.scalar(
        select(func.coalesce(func.max(CertificateSnapshot.version_no), 0)).where(
            CertificateSnapshot.certificate_id == cert.id
        )
    ) or 0
    next_ver_no = int(max_ver) + 1
    new_version = CertificateSnapshot(
        certificate_id=cert.id,
        user_id=user.id,
        version_no=next_ver_no,
        created_by=user.full_name or user.email,
        correction_reason=body.correctionReason.strip(),
        changed_fields_json=diff_entries,
        validation_result_json={
            "valid": len(validation_issues) == 0,
            "issues": validation_issues,
            "totalAssetsINR": float(computed["total_assets_inr"]),
            "totalAssetsFC": float(computed["total_assets_fc"]),
        },
        snapshot_json=sanitized_snapshot,
    )
    db.add(new_version)
    db.add(
        AuditEventRecord(
            user_id=user.id,
            actor=user.full_name or user.email,
            action="SAVE_CORRECTION_VERSION",
            entity_type="certificate",
            entity_id=cert_id,
            summary=f"Saved correction v{next_ver_no}: {body.correctionReason.strip()} ({len(diff_entries)} field change(s))",
        )
    )
    db.commit()
    db.refresh(cert)
    db.refresh(new_version)

    return {
        "certificate": serialize_certificate(cert, client_ext),
        "version": serialize_version(new_version),
        "changedFields": diff_entries,
        "approvalInvalidated": has_material_change,
    }


@router.post("/api/certificates/{cert_id}/approve")
def approve_certificate(
    cert_id: str,
    body: ApproveCertificateRequest,
    user: AuthenticatedSupabaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    cert = _get_owned_cert(db, user.id, cert_id)
    if cert.total_assets_inr <= 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot approve certificate with zero confirmed net worth.",
        )

    snapshot = dict(cert.snapshot_json or {})
    annexures_payload = snapshot.get("annexures") if isinstance(snapshot.get("annexures"), dict) else {}
    student_details = snapshot.get("studentClientDetails") if isinstance(snapshot.get("studentClientDetails"), dict) else {}
    calc_summary = aggregate_certificate_annexures(
        annexures_payload=annexures_payload,
        exchange_rate_inr=cert.exchange_rate_inr,
        education_loan_availed=bool(student_details.get("educationLoanAvailed", False)),
    )
    if calc_summary["has_rounding_discrepancy"] and not body.roundingPolicyConfirmed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Unresolved subtotal rounding discrepancy (UNRES-ROUND-001): "
                f"row sum {calc_summary['displayed_rows_sum_fc']} differs from aggregate "
                f"{calc_summary['converted_aggregate_fc']} by {calc_summary['rounding_discrepancy_delta_fc']}. "
                "CA must explicitly confirm the rounding policy before approval."
            ),
        )
    if not body.checklistConfirmed or not body.statutoryWordingConfirmed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="CA checklist and statutory wording confirmation are required before approval.",
        )

    open_issues_count = db.scalar(
        select(func.count(CertificateCorrectionIssue.id)).where(
            CertificateCorrectionIssue.user_id == user.id,
            CertificateCorrectionIssue.certificate_id == cert.id,
            CertificateCorrectionIssue.status.in_(("open", "in_progress")),
        )
    ) or 0
    if open_issues_count > 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Resolve all {open_issues_count} open correction issue(s) before approving.",
        )

    snapshot["reviewDecision"] = {
        "status": "approved",
        "reviewedBy": body.reviewedBy.strip(),
        "reviewedAt": datetime.now(timezone.utc).isoformat(),
        "notes": body.notes.strip(),
        "checklistConfirmed": True,
        "statutoryWordingConfirmed": True,
        "roundingPolicyConfirmed": bool(body.roundingPolicyConfirmed or not calc_summary["has_rounding_discrepancy"]),
    }
    cert.status = "approved"
    cert.snapshot_json = snapshot

    db.add(
        AuditEventRecord(
            user_id=user.id,
            actor=body.reviewedBy.strip(),
            action="CA_APPROVE",
            entity_type="review",
            entity_id=cert_id,
            summary=f"Explicitly approved {cert.certificate_type} certificate",
        )
    )
    db.commit()
    db.refresh(cert)
    client = db.get(Client, cert.client_id)
    client_ext = client.external_client_key if client else str(cert.client_id)
    return {"certificate": serialize_certificate(cert, client_ext)}


@router.delete("/api/certificates/{cert_id}")
def delete_certificate(
    cert_id: str,
    user: AuthenticatedSupabaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    cert = db.scalar(
        select(Certificate).where(
            Certificate.user_id == user.id,
            Certificate.external_cert_key == cert_id,
        )
    )
    if cert is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Certificate not found or access denied.",
        )

    db.delete(cert)
    audit_rows = db.scalars(
        select(AuditEventRecord).where(
            AuditEventRecord.user_id == user.id,
            AuditEventRecord.entity_id == cert_id,
        )
    ).all()
    for a in audit_rows:
        a.summary = "[Redacted — deleted certificate record]"

    db.commit()
    return {"deleted": True}

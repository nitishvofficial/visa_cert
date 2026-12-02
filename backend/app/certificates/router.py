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
from app.calculations.service import parse_positive_finite_decimal, validate_icai_udin
from app.clients.router import resolve_client_by_key_or_uuid, serialize_client
from app.db.models import (
    AuditEventRecord,
    CAProfile,
    Certificate,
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
    status: Literal["draft", "data_complete", "pending_ca_review", "approved", "generated"]
    totalAssetsINR: float = Field(ge=0)
    totalAssetsFC: float = Field(ge=0)
    currencyCode: str = Field(min_length=3, max_length=6)
    currencySymbol: str = Field(max_length=8)
    snapshot: dict[str, Any]


class CertificateFinalizeRequest(BaseModel):
    udin: str | None = None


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
        body.status == "generated"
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
    db.add(
        CertificateSnapshot(
            certificate_id=cert.id,
            user_id=user.id,
            version_no=int(max_ver) + 1,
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

    snapshot = dict(cert.snapshot_json or {})
    ca_details = dict(snapshot.get("caDetails") or {}) if isinstance(snapshot.get("caDetails"), dict) else {}
    review_decision = snapshot.get("reviewDecision") if isinstance(snapshot.get("reviewDecision"), dict) else {}
    review_status = str(review_decision.get("status") or "").strip().lower()

    if cert.status not in ("approved", "generated") and review_status != "approved":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Certificate must be explicitly CA-approved before final export.",
        )

    if cert.total_assets_inr <= 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Certificate must contain positive confirmed net worth before final export.",
        )

    candidate_udin = (
        (body.udin if body and body.udin is not None else "")
        or str(ca_details.get("udin") or "")
        or str(snapshot.get("udin") or "")
    )
    try:
        normalized_udin = validate_icai_udin(candidate_udin)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    finalized_at = datetime.now(timezone.utc).isoformat()
    ca_details["udin"] = normalized_udin
    snapshot["caDetails"] = ca_details
    snapshot["udin"] = normalized_udin
    snapshot["isFinalized"] = True
    snapshot["exportMode"] = "final"
    snapshot["finalizedAt"] = finalized_at
    snapshot["hasBeenGenerated"] = True

    cert.status = "generated"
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
        "snapshots": [
            {
                "id": str(s.id),
                "versionNo": s.version_no,
                "createdAt": s.created_at.isoformat(),
                "snapshot": s.snapshot_json,
            }
            for s in rows
        ],
    }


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

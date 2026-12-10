"""Authorized Document Metadata & Private Amazon S3 Presigned Upload/Download Router."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.auth.jwt_verifier import AuthenticatedSupabaseUser, get_current_user
from app.certificates.router import serialize_document_meta
from app.core.config import Settings, get_settings
from app.db.models import Annexure, AuditEventRecord, CAProfile, Certificate, Client, DocumentRecord, FinancialEntry
from app.db.session import get_db
from app.storage.s3 import (
    S3PrivateStorageService,
    build_scoped_s3_key,
    validate_upload_metadata,
)

router = APIRouter(prefix="/api/documents", tags=["documents"])


class PresignUploadRequest(BaseModel):
    certificateId: str = Field(min_length=1, max_length=80)
    annexureKey: Literal[
        "immovableProperties",
        "bankBalances",
        "annualIncomes",
        "educationLoans",
        "familySavings",
    ]
    annexureRowId: str = Field(min_length=1, max_length=80)
    documentCategory: str = Field(min_length=1, max_length=48)
    fileName: str = Field(min_length=1, max_length=255)
    mimeType: str = Field(default="application/pdf", max_length=120)
    fileSizeBytes: int = Field(gt=0)


class VerifyDocumentRequest(BaseModel):
    verificationStatus: Literal["missing", "pending_verification", "verified", "rejected"]
    caRemarks: str = Field(default="", max_length=1000)


def _get_owned_document(db: Session, user_id: uuid.UUID, doc_id: str) -> tuple[DocumentRecord, Certificate]:
    try:
        doc_uuid = uuid.UUID(doc_id)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.") from exc

    doc = db.scalar(
        select(DocumentRecord).where(DocumentRecord.id == doc_uuid, DocumentRecord.user_id == user_id)
    )
    if doc is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found or access denied.")

    cert = db.get(Certificate, doc.certificate_id)
    if cert is None or cert.user_id != user_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Certificate not found.")
    return doc, cert


@router.get("")
def list_documents(
    certificateId: str | None = None,
    includeUnconfirmed: bool = False,
    user: AuthenticatedSupabaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    stmt = select(DocumentRecord).where(DocumentRecord.user_id == user.id)
    if not includeUnconfirmed:
        stmt = stmt.where(DocumentRecord.upload_confirmed_at.is_not(None))
    certs = db.scalars(select(Certificate).where(Certificate.user_id == user.id)).all()
    cert_key_by_uuid = {c.id: c.external_cert_key for c in certs}
    uuid_by_cert_key = {c.external_cert_key: c.id for c in certs}

    if certificateId:
        target_uuid = uuid_by_cert_key.get(certificateId)
        if target_uuid is None:
            return {"documents": []}
        stmt = stmt.where(DocumentRecord.certificate_id == target_uuid)

    docs = db.scalars(stmt.order_by(DocumentRecord.created_at.desc())).all()
    return {
        "documents": [
            serialize_document_meta(d, cert_key_by_uuid.get(d.certificate_id, str(d.certificate_id)))
            for d in docs
        ]
    }


@router.post("/presign-upload", status_code=status.HTTP_201_CREATED)
def presign_document_upload(
    body: PresignUploadRequest,
    user: AuthenticatedSupabaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> dict:
    validate_upload_metadata(body.fileName, body.mimeType, body.fileSizeBytes)

    cert = db.scalar(
        select(Certificate).where(
            Certificate.user_id == user.id,
            Certificate.external_cert_key == body.certificateId,
        )
    )
    if cert is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Save certificate draft to workspace before uploading supporting documents to S3.",
        )

    client = db.scalar(
        select(Client).where(Client.id == cert.client_id, Client.user_id == user.id)
    )
    if client is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Referenced client record is missing or does not belong to the authenticated practitioner.",
        )

    # Strict entry-linked validation: financial entry must belong to THIS certificate AND specified annexureKey
    entry_row = db.scalar(
        select(FinancialEntry)
        .join(Annexure, FinancialEntry.annexure_id == Annexure.id)
        .where(
            FinancialEntry.user_id == user.id,
            FinancialEntry.certificate_id == cert.id,
            FinancialEntry.external_row_key == body.annexureRowId,
            Annexure.annexure_key == body.annexureKey,
        )
    )
    if entry_row is None:
        snap_annex = (cert.snapshot_json or {}).get("annexures") or {}
        snap_rows = snap_annex.get(body.annexureKey) if isinstance(snap_annex, dict) else []
        in_snapshot = any(
            isinstance(r, dict) and str(r.get("id") or "") == body.annexureRowId
            for r in (snap_rows or [])
        )
        if not in_snapshot:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Selected financial entry does not exist on this certificate under the specified annexure.",
            )

    clean_file_name = body.fileName.strip()[:255]
    duplicate_doc = db.scalar(
        select(DocumentRecord).where(
            DocumentRecord.user_id == user.id,
            DocumentRecord.certificate_id == cert.id,
            DocumentRecord.annexure_key == body.annexureKey,
            DocumentRecord.annexure_row_id == body.annexureRowId,
            DocumentRecord.file_name == clean_file_name,
            DocumentRecord.file_size_bytes == body.fileSizeBytes,
            DocumentRecord.upload_confirmed_at.is_not(None),
        )
    )
    if duplicate_doc is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Duplicate supporting document already uploaded for this financial entry.",
        )

    s3 = S3PrivateStorageService(settings)
    doc_id = uuid.uuid4()
    s3_key = build_scoped_s3_key(user.id, cert.id, doc_id, body.fileName)
    presigned = s3.create_presigned_upload_url(s3_key, body.mimeType)

    doc = DocumentRecord(
        id=doc_id,
        user_id=user.id,
        certificate_id=cert.id,
        annexure_key=body.annexureKey,
        annexure_row_id=body.annexureRowId,
        document_category=body.documentCategory,
        file_name=body.fileName.strip()[:255],
        mime_type=body.mimeType.strip()[:120],
        file_size_bytes=body.fileSizeBytes,
        s3_bucket=s3.bucket,
        s3_key=s3_key,
        encryption_mode=s3.encryption_mode,
        verification_status="pending_verification",
        ca_remarks="",
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)

    return {
        "document": serialize_document_meta(doc, cert.external_cert_key),
        **presigned,
    }


@router.post("/{doc_id}/confirm")
def confirm_document_upload(
    doc_id: str,
    user: AuthenticatedSupabaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> dict:
    doc, cert = _get_owned_document(db, user.id, doc_id)
    s3 = S3PrivateStorageService(settings)
    details = s3.verify_object_details(doc.s3_key)
    actual_bytes = int(details.get("content_length") or 0)
    actual_sse = str(details.get("server_side_encryption") or "").strip()
    doc.file_size_bytes = actual_bytes or doc.file_size_bytes
    if actual_sse:
        doc.encryption_mode = actual_sse
    doc.upload_confirmed_at = datetime.now(timezone.utc)
    db.add(
        AuditEventRecord(
            user_id=user.id,
            actor=user.full_name or user.email,
            action="ATTACH_EVIDENCE_S3",
            entity_type="evidence",
            entity_id=str(doc.id),
            summary=f'Uploaded encrypted S3 evidence "{doc.file_name}" ({doc.document_category})',
        )
    )
    try:
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        try:
            s3.delete_object(doc.s3_key)
        except Exception:
            pass
        raise
    db.refresh(doc)
    return {"document": serialize_document_meta(doc, cert.external_cert_key)}


@router.get("/{doc_id}/presign-download")
def presign_document_download(
    doc_id: str,
    user: AuthenticatedSupabaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> dict:
    doc, _ = _get_owned_document(db, user.id, doc_id)
    s3 = S3PrivateStorageService(settings)
    return s3.create_presigned_download_url(doc.s3_key, doc.file_name)


@router.patch("/{doc_id}/verification")
def update_document_verification(
    doc_id: str,
    body: VerifyDocumentRequest,
    user: AuthenticatedSupabaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    doc, cert = _get_owned_document(db, user.id, doc_id)
    new_remarks = body.caRemarks.strip()
    old_status = doc.verification_status
    old_remarks = doc.ca_remarks

    if body.verificationStatus == "verified":
        if doc.upload_confirmed_at is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot mark an unconfirmed upload as verified. Complete upload confirmation first.",
            )
        ca_profile = db.scalar(select(CAProfile).where(CAProfile.user_id == user.id))
        ca_data = ca_profile.data_json if ca_profile and isinstance(ca_profile.data_json, dict) else {}
        if not str(ca_data.get("caName") or "").strip() or not str(ca_data.get("membershipNumber") or "").strip():
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Authorized CA practitioner profile with ICAI membership number is required to verify supporting evidence.",
            )

    status_changed = old_status != body.verificationStatus
    remarks_changed = old_remarks != new_remarks
    if not status_changed and not remarks_changed:
        return {"document": serialize_document_meta(doc, cert.external_cert_key)}

    doc.verification_status = body.verificationStatus
    doc.ca_remarks = new_remarks

    if status_changed:
        db.add(
            AuditEventRecord(
                user_id=user.id,
                actor=user.full_name or user.email,
                action="VERIFY_EVIDENCE",
                entity_type="evidence",
                entity_id=str(doc.id),
                summary=f"Changed evidence {doc.id} status from {old_status} to {body.verificationStatus}",
            )
        )
    elif remarks_changed:
        db.add(
            AuditEventRecord(
                user_id=user.id,
                actor=user.full_name or user.email,
                action="UPDATE_EVIDENCE_REMARKS",
                entity_type="evidence",
                entity_id=str(doc.id),
                summary=f"Updated CA remarks for evidence {doc.id}",
            )
        )

    db.commit()
    db.refresh(doc)
    return {"document": serialize_document_meta(doc, cert.external_cert_key)}


@router.delete("/{doc_id}")
def delete_document(
    doc_id: str,
    user: AuthenticatedSupabaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> dict:
    doc, _ = _get_owned_document(db, user.id, doc_id)
    delete_report: dict[str, Any] = {"deleted": True}
    if settings.s3_configured:
        s3 = S3PrivateStorageService(settings)
        delete_report.update(s3.delete_object(doc.s3_key))
    elif doc.upload_confirmed_at is not None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Cannot securely delete S3 object while S3 credentials are unconfigured.",
        )

    db.delete(doc)
    db.add(
        AuditEventRecord(
            user_id=user.id,
            actor=user.full_name or user.email,
            action="DELETE_EVIDENCE_S3",
            entity_type="evidence",
            entity_id=doc_id,
            summary=f"Deleted evidence record {doc_id}",
        )
    )
    db.commit()
    return delete_report

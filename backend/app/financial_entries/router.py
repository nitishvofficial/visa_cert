"""Normalized Financial Entries read/query router."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.jwt_verifier import AuthenticatedSupabaseUser, get_current_user
from app.db.models import Certificate, FinancialEntry
from app.db.session import get_db

router = APIRouter(prefix="/api/certificates", tags=["financial_entries"])


@router.get("/{cert_id}/entries")
def list_financial_entries(
    cert_id: str,
    user: AuthenticatedSupabaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    cert = db.scalar(
        select(Certificate).where(Certificate.user_id == user.id, Certificate.external_cert_key == cert_id)
    )
    if cert is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Certificate not found.")

    entries = db.scalars(
        select(FinancialEntry).where(
            FinancialEntry.user_id == user.id,
            FinancialEntry.certificate_id == cert.id,
        )
    ).all()
    return {
        "certificateId": cert.external_cert_key,
        "entries": [
            {
                "id": str(e.id),
                "externalRowKey": e.external_row_key,
                "label": e.label,
                "amountINR": float(e.amount_inr),
                "ownershipPercentage": float(e.ownership_percentage),
                "effectiveINR": float(e.effective_inr),
                "amountFC": float(e.amount_fc),
                "payload": e.payload_json,
            }
            for e in entries
        ],
    }

"""Annexures & Relational Financial Entries Sync Service + Router."""

from __future__ import annotations

import uuid
from decimal import Decimal
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.jwt_verifier import AuthenticatedSupabaseUser, get_current_user
from app.calculations.service import aggregate_certificate_annexures, parse_positive_finite_decimal
from app.db.models import Annexure, Certificate, FinancialEntry
from app.db.session import get_db

router = APIRouter(prefix="/api/certificates", tags=["annexures"])


def sync_normalized_annexures_from_snapshot(
    db: Session,
    user_id: uuid.UUID,
    cert: Certificate,
    snapshot: dict[str, Any],
) -> dict[str, Any]:
    """Derive relational Annexure and FinancialEntry rows cleanly from a certificate snapshot using Decimal precision."""
    annexures_payload = snapshot.get("annexures") if isinstance(snapshot.get("annexures"), dict) else {}
    currency = snapshot.get("currencyDetails") if isinstance(snapshot.get("currencyDetails"), dict) else {}
    student_details = (
        snapshot.get("studentClientDetails")
        if isinstance(snapshot.get("studentClientDetails"), dict)
        else {}
    )
    if "exchangeRateINR" in currency and currency.get("exchangeRateINR") is not None:
        try:
            rate = parse_positive_finite_decimal(currency.get("exchangeRateINR"), "Exchange rate")
        except ValueError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    else:
        rate_fallback = cert.exchange_rate_inr or Decimal("85.0000")
        rate = parse_positive_finite_decimal(rate_fallback, "Exchange rate")
    loan_availed = bool(
        cert.certificate_type == "student_visa" and student_details.get("educationLoanAvailed")
    )

    computed = aggregate_certificate_annexures(
        annexures_payload=annexures_payload,
        exchange_rate_inr=rate,
        education_loan_availed=loan_availed,
    )

    cert.exchange_rate_inr = rate
    cert.total_assets_inr = computed["total_assets_inr"]
    cert.total_assets_fc = computed["total_assets_fc"]

    # Replace child annexures & entries atomically inside current DB transaction
    for existing_annex in list(cert.annexures):
        db.delete(existing_annex)
    db.flush()

    for key, bucket in computed["annexures"].items():
        annex_row = Annexure(
            certificate_id=cert.id,
            user_id=user_id,
            annexure_key=key,
            total_inr=bucket["total_inr"],
            total_fc=bucket["total_fc"],
            row_count=bucket["row_count"],
        )
        db.add(annex_row)
        db.flush()

        for entry_data in bucket["rows"]:
            db.add(
                FinancialEntry(
                    annexure_id=annex_row.id,
                    certificate_id=cert.id,
                    user_id=user_id,
                    external_row_key=entry_data["external_row_key"],
                    label=entry_data["label"],
                    amount_inr=entry_data["amount_inr"],
                    ownership_percentage=entry_data["ownership_percentage"],
                    effective_inr=entry_data["effective_inr"],
                    amount_fc=entry_data["amount_fc"],
                    payload_json=entry_data["payload_json"],
                )
            )

    return computed


@router.get("/{cert_id}/annexures")
def list_certificate_annexures(
    cert_id: str,
    user: AuthenticatedSupabaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    cert = db.scalar(
        select(Certificate).where(Certificate.user_id == user.id, Certificate.external_cert_key == cert_id)
    )
    if cert is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Certificate not found.")

    rows = db.scalars(
        select(Annexure).where(Annexure.user_id == user.id, Annexure.certificate_id == cert.id)
    ).all()
    return {
        "certificateId": cert.external_cert_key,
        "annexures": [
            {
                "id": str(a.id),
                "annexureKey": a.annexure_key,
                "totalINR": float(a.total_inr),
                "totalFC": float(a.total_fc),
                "rowCount": a.row_count,
                "updatedAt": a.updated_at.isoformat(),
            }
            for a in rows
        ],
    }

"""CA Profile routes (normalized + full draft defaults JSON)."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends
from pydantic import BaseModel, ConfigDict
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.jwt_verifier import AuthenticatedSupabaseUser, get_current_user
from app.db.models import CAProfile
from app.db.session import get_db

router = APIRouter(prefix="/api/ca-profile", tags=["ca_profiles"])


class CAProfilePayload(BaseModel):
    model_config = ConfigDict(extra="allow")

    caName: str = ""
    capacity: str = "individual"
    membershipNumber: str = ""
    firmName: str = ""
    firmRegistrationNumber: str = ""
    registeredAddress: str = ""
    place: str = ""


@router.get("")
def get_ca_profile(
    user: AuthenticatedSupabaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    row = db.scalar(select(CAProfile).where(CAProfile.user_id == user.id))
    return {"caProfile": row.data_json if row else None}


@router.put("")
def upsert_ca_profile(
    body: CAProfilePayload,
    user: AuthenticatedSupabaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    raw = body.model_dump()
    row = db.scalar(select(CAProfile).where(CAProfile.user_id == user.id))
    capacity_val = body.capacity if body.capacity in ("individual", "partner") else "individual"

    if row is None:
        row = CAProfile(
            user_id=user.id,
            ca_name=body.caName.strip()[:120],
            capacity=capacity_val,
            membership_number=body.membershipNumber.strip()[:20],
            firm_name=body.firmName.strip()[:200],
            firm_registration_number=body.firmRegistrationNumber.strip()[:40],
            registered_address=body.registeredAddress.strip(),
            place=body.place.strip()[:120],
            data_json=raw,
        )
        db.add(row)
    else:
        row.ca_name = body.caName.strip()[:120]
        row.capacity = capacity_val
        row.membership_number = body.membershipNumber.strip()[:20]
        row.firm_name = body.firmName.strip()[:200]
        row.firm_registration_number = body.firmRegistrationNumber.strip()[:40]
        row.registered_address = body.registeredAddress.strip()
        row.place = body.place.strip()[:120]
        row.data_json = raw

    db.commit()
    db.refresh(row)
    return {"saved": True, "updatedAt": row.updated_at.isoformat()}

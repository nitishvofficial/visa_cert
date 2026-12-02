"""User Profile FastAPI router."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.auth.jwt_verifier import AuthenticatedSupabaseUser, get_current_user
from app.db.models import UserProfile
from app.db.session import get_db

router = APIRouter(prefix="/api/users", tags=["users"])


@router.get("/me")
def get_my_profile(
    user: AuthenticatedSupabaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    profile = db.get(UserProfile, user.id)
    return {
        "id": str(user.id),
        "email": user.email,
        "fullName": profile.full_name if profile else user.full_name,
        "termsAcceptedAt": profile.terms_accepted_at.isoformat() if profile and profile.terms_accepted_at else None,
        "createdAt": profile.created_at.isoformat() if profile else None,
    }

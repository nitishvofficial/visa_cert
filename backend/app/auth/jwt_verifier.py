"""Supabase JWT cryptographic verifier and FastAPI authentication dependency."""

from __future__ import annotations

import uuid
from dataclasses import dataclass
from functools import lru_cache
from typing import Any

import jwt
from fastapi import Cookie, Depends, Header, HTTPException, Request, status
from jwt import PyJWKClient
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.db.models import UserProfile
from app.db.session import apply_postgres_rls_context, get_db


@dataclass(frozen=True)
class AuthenticatedSupabaseUser:
    id: uuid.UUID
    email: str
    full_name: str
    email_verified: bool
    role: str


@lru_cache
def _get_jwks_client(jwks_url: str) -> PyJWKClient:
    return PyJWKClient(jwks_url, cache_keys=True)


def verify_supabase_jwt(token: str, settings: Settings) -> AuthenticatedSupabaseUser:
    """Cryptographically verify a Supabase access JWT using JWKS (RS256/ES256) or configured HS256 secret."""
    if not token or not token.strip():
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication token missing.",
        )

    if not settings.supabase_url.strip() and not settings.supabase_jwt_secret.strip():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Supabase Auth verification is not configured (SUPABASE_URL / SUPABASE_JWT_SECRET missing).",
        )

    unverified_header: dict[str, Any]
    try:
        unverified_header = jwt.get_unverified_header(token)
    except jwt.PyJWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Malformed authentication token.",
        ) from exc

    alg = str(unverified_header.get("alg") or "HS256")
    decode_kwargs: dict[str, Any] = {
        "audience": settings.supabase_jwt_audience or "authenticated",
    }
    if settings.supabase_url.strip():
        decode_kwargs["issuer"] = f"{settings.supabase_url.rstrip('/')}/auth/v1"

    try:
        if alg.startswith(("RS", "ES")):
            if not settings.supabase_url.strip():
                raise HTTPException(
                    status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                    detail="SUPABASE_URL is required to fetch JWKS public signing keys.",
                )
            jwks_url = f"{settings.supabase_url.rstrip('/')}/auth/v1/.well-known/jwks.json"
            signing_key = _get_jwks_client(jwks_url).get_signing_key_from_jwt(token).key
            payload = jwt.decode(token, signing_key, algorithms=[alg], **decode_kwargs)
        elif alg == "HS256":
            if not settings.supabase_jwt_secret.strip():
                raise HTTPException(
                    status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                    detail="SUPABASE_JWT_SECRET is required to verify HS256 Supabase tokens.",
                )
            payload = jwt.decode(
                token,
                settings.supabase_jwt_secret,
                algorithms=["HS256"],
                **decode_kwargs,
            )
        else:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Unsupported JWT signing algorithm.",
            )
    except HTTPException:
        raise
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session token has expired. Please refresh or sign in again.",
        ) from exc
    except jwt.PyJWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or untrusted Supabase authentication token.",
        ) from exc

    sub = payload.get("sub")
    if not sub:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token missing authenticated subject (sub).",
        )
    try:
        user_uuid = uuid.UUID(str(sub))
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authenticated subject is not a valid UUID.",
        ) from exc

    email = str(payload.get("email") or "").strip().lower()
    user_meta = payload.get("user_metadata") if isinstance(payload.get("user_metadata"), dict) else {}
    full_name = str(user_meta.get("full_name") or email or "CA Practitioner").strip()
    email_verified = bool(
        payload.get("email_confirmed_at")
        or (payload.get("app_metadata", {}) or {}).get("email_verified", False)
        or payload.get("email_verified", False)
        or user_meta.get("email_verified", False)
    )
    role = str(payload.get("role") or "authenticated")

    return AuthenticatedSupabaseUser(
        id=user_uuid,
        email=email,
        full_name=full_name,
        email_verified=email_verified,
        role=role,
    )


def ensure_user_profile_and_rls(
    db: Session,
    auth_user: AuthenticatedSupabaseUser,
) -> UserProfile:
    """Bind PostgreSQL RLS user context and upsert the user_profiles record lazily for foreign-key integrity."""
    apply_postgres_rls_context(db, auth_user.id)

    profile = db.get(UserProfile, auth_user.id)
    if profile is None:
        profile = UserProfile(
            id=auth_user.id,
            email=auth_user.email,
            full_name=auth_user.full_name,
        )
        db.add(profile)
        db.commit()
        db.refresh(profile)
    else:
        changed = False
        if auth_user.email and profile.email != auth_user.email:
            profile.email = auth_user.email
            changed = True
        if auth_user.full_name and profile.full_name != auth_user.full_name:
            profile.full_name = auth_user.full_name
            changed = True
        if changed:
            db.commit()
            db.refresh(profile)
    return profile


def require_authenticated_jwt(
    request: Request,
    authorization: str | None = Header(default=None),
    sb_access_token: str | None = Cookie(default=None),
    settings: Settings = Depends(get_settings),
) -> AuthenticatedSupabaseUser:
    """Validate Bearer/cookie Supabase JWT before touching DB pool (prevents unauthenticated DB connection exhaustion)."""
    token: str | None = None
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization[7:].strip()
    elif sb_access_token:
        token = sb_access_token.strip()

    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Unauthorized: Valid Supabase session required.",
        )

    auth_user = verify_supabase_jwt(token, settings)
    request.state.user_id = str(auth_user.id)
    return auth_user


def get_current_user(
    auth_user: AuthenticatedSupabaseUser = Depends(require_authenticated_jwt),
    db: Session = Depends(get_db),
) -> AuthenticatedSupabaseUser:
    """Bind PostgreSQL RLS context and ensure user_profiles row exists for verified JWT."""
    ensure_user_profile_and_rls(db, auth_user)
    return auth_user

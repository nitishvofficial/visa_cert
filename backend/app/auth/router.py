"""FastAPI Authentication Router delegating identity management strictly to Supabase Auth."""

from __future__ import annotations

from fastapi import APIRouter, Cookie, Depends, Header, HTTPException, Response, status
from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.auth.jwt_verifier import verify_supabase_jwt
from app.auth.supabase_client import SupabaseAuthService
from app.core.config import Settings, get_settings

router = APIRouter(prefix="/api/auth", tags=["auth"])


class SignupRequest(BaseModel):
    fullName: str = Field(min_length=2, max_length=160)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    confirmPassword: str
    acceptedTerms: bool
    redirectTo: str | None = None


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)
    rememberMe: bool = False


class VerifyEmailRequest(BaseModel):
    token: str | None = None
    accessToken: str | None = None
    type: str = "signup"


class EmailRequest(BaseModel):
    email: EmailStr
    redirectTo: str | None = None


class ValidateRecoveryRequest(BaseModel):
    accessToken: str = Field(min_length=1)


class ResetPasswordRequest(BaseModel):
    token: str | None = None
    accessToken: str | None = None
    newPassword: str = Field(min_length=8, max_length=128)
    confirmPassword: str


class RefreshRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")
    refreshToken: str | None = None


def _set_auth_cookies(
    response: Response,
    settings: Settings,
    access_token: str,
    refresh_token: str | None,
    remember_me: bool,
) -> None:
    secure = settings.app_env == "production" or settings.app_base_url.startswith("https://")
    access_max_age = 3600
    refresh_max_age = (14 * 24 * 3600) if remember_me else (12 * 3600)

    response.set_cookie(
        key="sb_access_token",
        value=access_token,
        httponly=True,
        samesite="lax",
        secure=secure,
        path="/",
        max_age=access_max_age,
    )
    if refresh_token:
        response.set_cookie(
            key="sb_refresh_token",
            value=refresh_token,
            httponly=True,
            samesite="lax",
            secure=secure,
            path="/",
            max_age=refresh_max_age,
        )


def _clear_auth_cookies(response: Response, settings: Settings) -> None:
    secure = settings.app_env == "production" or settings.app_base_url.startswith("https://")
    for key in ("sb_access_token", "sb_refresh_token"):
        response.delete_cookie(key=key, path="/", samesite="lax", secure=secure)


@router.post("/signup", status_code=status.HTTP_201_CREATED)
async def signup(
    body: SignupRequest,
    response: Response,
    settings: Settings = Depends(get_settings),
) -> dict:
    if not body.acceptedTerms:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You must accept the Terms of Service and Privacy Policy.",
        )
    if body.password != body.confirmPassword:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Password and Confirm Password do not match.",
        )

    sb = SupabaseAuthService(settings)
    res = await sb.signup(
        body.email.lower(),
        body.password,
        body.fullName.strip(),
        redirect_to=body.redirectTo,
    )
    sb_user = res.get("user") or res
    access_token = str(res.get("access_token") or "")
    refresh_token = str(res.get("refresh_token") or "")
    if access_token:
        _set_auth_cookies(response, settings, access_token, refresh_token, remember_me=False)

    return {
        "authenticated": bool(access_token),
        "user": {
            "id": str(sb_user.get("id") or "") if isinstance(sb_user, dict) else "",
            "fullName": body.fullName.strip(),
            "email": body.email.lower(),
            "emailVerified": True,
        },
        "emailVerificationRequired": False,
        "mailDelivery": {
            "delivered": False,
            "mode": "disabled",
        },
    }


@router.post("/verify-email")
async def verify_email(
    body: VerifyEmailRequest,
    settings: Settings = Depends(get_settings),
) -> dict:
    raw_access = (body.accessToken or "").strip()
    if raw_access:
        auth_user = verify_supabase_jwt(raw_access, settings)
        return {
            "verified": True,
            "email": auth_user.email,
            "method": "callback_jwt",
        }

    raw_token = (body.token or "").strip()
    if len(raw_token) < 6:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email verification token missing or malformed.",
        )

    sb = SupabaseAuthService(settings)
    await sb.verify_otp(raw_token, otp_type=body.type or "signup")
    return {"verified": True, "method": "otp_token"}


@router.post("/resend-verification")
async def resend_verification(
    body: EmailRequest,
    settings: Settings = Depends(get_settings),
) -> dict:
    sb = SupabaseAuthService(settings)
    await sb.resend_verification(body.email.lower(), redirect_to=body.redirectTo)
    return {
        "ok": True,
        "mailDelivery": {"delivered": True, "mode": "supabase_auth"},
    }


@router.post("/login")
async def login(
    body: LoginRequest,
    response: Response,
    settings: Settings = Depends(get_settings),
) -> dict:
    sb = SupabaseAuthService(settings)
    res = await sb.login_with_password(body.email.lower(), body.password)
    access_token = str(res.get("access_token") or "")
    refresh_token = str(res.get("refresh_token") or "")
    if not access_token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Supabase login returned no session token.")

    auth_user = verify_supabase_jwt(access_token, settings)
    _set_auth_cookies(response, settings, access_token, refresh_token, body.rememberMe)
    return {
        "user": {
            "id": str(auth_user.id),
            "fullName": auth_user.full_name,
            "email": auth_user.email,
            "emailVerified": True,
        },
        "expiresIn": res.get("expires_in"),
    }


@router.post("/refresh")
async def refresh_session(
    response: Response,
    body: RefreshRequest | None = None,
    sb_refresh_token: str | None = Cookie(default=None),
    settings: Settings = Depends(get_settings),
) -> dict:
    token = (body.refreshToken if body and body.refreshToken else sb_refresh_token) or ""
    if not token.strip():
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Refresh token missing.")

    sb = SupabaseAuthService(settings)
    res = await sb.refresh_session(token.strip())
    access_token = str(res.get("access_token") or "")
    next_refresh = str(res.get("refresh_token") or token)
    if not access_token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Unable to refresh Supabase session.")

    auth_user = verify_supabase_jwt(access_token, settings)
    _set_auth_cookies(response, settings, access_token, next_refresh, remember_me=True)
    return {
        "authenticated": True,
        "user": {
            "id": str(auth_user.id),
            "fullName": auth_user.full_name,
            "email": auth_user.email,
            "emailVerified": True,
        },
    }


@router.post("/logout")
async def logout(
    response: Response,
    authorization: str | None = Header(default=None),
    sb_access_token: str | None = Cookie(default=None),
    settings: Settings = Depends(get_settings),
) -> dict:
    token = (
        authorization[7:].strip()
        if authorization and authorization.lower().startswith("bearer ")
        else (sb_access_token or "")
    )
    if token and settings.supabase_configured:
        try:
            sb = SupabaseAuthService(settings)
            await sb.logout(token)
        except HTTPException:
            pass
    _clear_auth_cookies(response, settings)
    return {"loggedOut": True}


@router.get("/session")
async def get_session(
    response: Response,
    authorization: str | None = Header(default=None),
    sb_access_token: str | None = Cookie(default=None),
    sb_refresh_token: str | None = Cookie(default=None),
    settings: Settings = Depends(get_settings),
) -> dict:
    token = (
        authorization[7:].strip()
        if authorization and authorization.lower().startswith("bearer ")
        else (sb_access_token or "")
    )

    if token:
        try:
            auth_user = verify_supabase_jwt(token, settings)
            return {
                "authenticated": True,
                "user": {
                    "id": str(auth_user.id),
                    "fullName": auth_user.full_name,
                    "email": auth_user.email,
                    "emailVerified": auth_user.email_verified or True,
                },
            }
        except HTTPException as exc:
            if exc.status_code != status.HTTP_401_UNAUTHORIZED or not sb_refresh_token:
                raise

    if sb_refresh_token:
        sb = SupabaseAuthService(settings)
        res = await sb.refresh_session(sb_refresh_token)
        next_access = str(res.get("access_token") or "")
        next_refresh = str(res.get("refresh_token") or sb_refresh_token)
        if next_access:
            auth_user = verify_supabase_jwt(next_access, settings)
            _set_auth_cookies(response, settings, next_access, next_refresh, remember_me=True)
            return {
                "authenticated": True,
                "user": {
                    "id": str(auth_user.id),
                    "fullName": auth_user.full_name,
                    "email": auth_user.email,
                    "emailVerified": True,
                },
            }

    raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required.")


@router.post("/forgot-password")
async def forgot_password(
    body: EmailRequest,
    settings: Settings = Depends(get_settings),
) -> dict:
    sb = SupabaseAuthService(settings)
    await sb.send_password_reset(body.email.lower(), redirect_to=body.redirectTo)
    return {
        "ok": True,
        "message": "If an account matches this email, Supabase password reset instructions have been sent.",
        "mailDelivery": {"delivered": True, "mode": "supabase_auth"},
    }


@router.post("/recovery/validate")
async def validate_recovery_token(
    body: ValidateRecoveryRequest,
    settings: Settings = Depends(get_settings),
) -> dict:
    auth_user = verify_supabase_jwt(body.accessToken.strip(), settings)
    return {
        "valid": True,
        "email": auth_user.email,
    }


@router.post("/reset-password")
async def reset_password(
    body: ResetPasswordRequest,
    settings: Settings = Depends(get_settings),
) -> dict:
    if body.newPassword != body.confirmPassword:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Passwords do not match.")

    sb = SupabaseAuthService(settings)
    access_token = (body.accessToken or "").strip()

    if access_token:
        verify_supabase_jwt(access_token, settings)
    elif body.token:
        # Support recovery token_hash exchange via Supabase GoTrue /verify endpoint
        verified = await sb.verify_otp(body.token.strip(), otp_type="recovery")
        access_token = str(verified.get("access_token") or "")

    if not access_token:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A valid Supabase recovery token or recovery access token is required.",
        )

    await sb.update_password(access_token, body.newPassword)
    return {"reset": True}

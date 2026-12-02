"""Supabase GoTrue Auth REST API client (strictly uses anon key, never service role credentials)."""

from __future__ import annotations

from typing import Any
from urllib.parse import urlparse, urlunparse

import httpx
from fastapi import HTTPException, status

from app.core.config import Settings


def _normalize_origin(raw_url: str) -> str | None:
    candidate = raw_url.strip()
    if not candidate or any(ch in candidate for ch in ("\\", "\r", "\n", "\t")):
        return None
    parsed = urlparse(candidate)
    if parsed.scheme.lower() not in ("http", "https"):
        return None
    if not parsed.netloc or parsed.username is not None or parsed.password is not None or "@" in parsed.netloc:
        return None
    return f"{parsed.scheme.lower()}://{parsed.netloc.lower()}"


def validate_redirect_destination(redirect_to: str, settings: Settings) -> str:
    """Validate that an auth callback URL belongs strictly to an allowlisted application origin."""
    candidate = redirect_to.strip()
    if (
        not candidate
        or candidate.startswith("//")
        or any(ch in candidate for ch in ("\\", "\r", "\n", "\t", " "))
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid authentication redirect destination.",
        )

    parsed = urlparse(candidate)
    origin = _normalize_origin(candidate)
    if origin is None or not parsed.hostname:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid authentication redirect URL scheme or host.",
        )

    allowed_origins = {
        norm
        for raw in (settings.app_base_url, *settings.cors_origin_list)
        if (norm := _normalize_origin(raw)) is not None
    }
    if origin not in allowed_origins:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Untrusted authentication redirect destination.",
        )

    safe_path = parsed.path or "/"
    return urlunparse((parsed.scheme.lower(), parsed.netloc.lower(), safe_path, "", parsed.query, ""))


class SupabaseAuthService:
    """Thin client delegating signup, login, refresh, logout, and recovery strictly to Supabase Auth."""

    def __init__(self, settings: Settings) -> None:
        if not settings.supabase_configured:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Supabase Auth is not configured (SUPABASE_URL / SUPABASE_ANON_KEY missing).",
            )
        self.settings = settings
        self.base_url = f"{settings.supabase_url.rstrip('/')}/auth/v1"
        self.anon_key = settings.supabase_anon_key.strip()
        self.redirect_url = settings.app_base_url.rstrip("/")

    def _headers(self, access_token: str | None = None) -> dict[str, str]:
        headers = {
            "apikey": self.anon_key,
            "Content-Type": "application/json",
        }
        if access_token:
            headers["Authorization"] = f"Bearer {access_token}"
        return headers

    async def _post(
        self,
        path: str,
        payload: dict[str, Any],
        access_token: str | None = None,
        params: dict[str, str] | None = None,
    ) -> dict[str, Any]:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(
                f"{self.base_url}{path}",
                params=params,
                json=payload,
                headers=self._headers(access_token),
            )
        data = resp.json() if resp.content else {}
        if resp.status_code >= 400:
            msg = (
                data.get("msg")
                or data.get("error_description")
                or data.get("error")
                or "Supabase authentication request failed."
            )
            raise HTTPException(status_code=resp.status_code, detail=str(msg))
        return data if isinstance(data, dict) else {}

    async def _put(
        self,
        path: str,
        payload: dict[str, Any],
        access_token: str,
    ) -> dict[str, Any]:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.put(
                f"{self.base_url}{path}",
                json=payload,
                headers=self._headers(access_token),
            )
        data = resp.json() if resp.content else {}
        if resp.status_code >= 400:
            msg = data.get("msg") or data.get("error_description") or "Supabase password update failed."
            raise HTTPException(status_code=resp.status_code, detail=str(msg))
        return data if isinstance(data, dict) else {}

    async def signup(
        self,
        email: str,
        password: str,
        full_name: str,
        redirect_to: str | None = None,
    ) -> dict[str, Any]:
        target_redirect = validate_redirect_destination(
            redirect_to or f"{self.redirect_url}/?mode=verify-email",
            self.settings,
        )
        return await self._post(
            "/signup",
            {
                "email": email,
                "password": password,
                "data": {"full_name": full_name},
            },
            params={"redirect_to": target_redirect},
        )

    async def verify_otp(self, token_hash: str, otp_type: str = "signup") -> dict[str, Any]:
        return await self._post(
            "/verify",
            {
                "token_hash": token_hash,
                "type": otp_type,
            },
        )

    async def resend_verification(self, email: str, redirect_to: str | None = None) -> dict[str, Any]:
        target_redirect = validate_redirect_destination(
            redirect_to or f"{self.redirect_url}/?mode=verify-email",
            self.settings,
        )
        return await self._post(
            "/resend",
            {
                "type": "signup",
                "email": email,
            },
            params={"redirect_to": target_redirect},
        )

    async def login_with_password(self, email: str, password: str) -> dict[str, Any]:
        return await self._post(
            "/token?grant_type=password",
            {"email": email, "password": password},
        )

    async def refresh_session(self, refresh_token: str) -> dict[str, Any]:
        return await self._post(
            "/token?grant_type=refresh_token",
            {"refresh_token": refresh_token},
        )

    async def logout(self, access_token: str) -> None:
        async with httpx.AsyncClient(timeout=10.0) as client:
            await client.post(
                f"{self.base_url}/logout",
                headers=self._headers(access_token),
            )

    async def send_password_reset(self, email: str, redirect_to: str | None = None) -> dict[str, Any]:
        target_redirect = validate_redirect_destination(
            redirect_to or f"{self.redirect_url}/?mode=reset-password",
            self.settings,
        )
        return await self._post(
            "/recover",
            {"email": email},
            params={"redirect_to": target_redirect},
        )

    async def update_password(self, access_token: str, new_password: str) -> dict[str, Any]:
        return await self._put("/user", {"password": new_password}, access_token=access_token)

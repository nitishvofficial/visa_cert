"""Server-side Lyzr V3 Agent API client for the strictly read-only VisaCert AI Guide."""

from __future__ import annotations

import logging
import re
import uuid
from typing import Any

import httpx

from app.core.config import Settings

logger = logging.getLogger("visacert.ai_guide")


class AiGuideServiceError(Exception):
    """Structured error carrying HTTP status, sanitized message, and machine code."""

    def __init__(self, status_code: int, detail: str, code: str) -> None:
        super().__init__(detail)
        self.status_code = status_code
        self.detail = detail
        self.code = code

SESSION_TOKEN_RE = re.compile(r"^[A-Za-z0-9_-]{1,64}$")

SAFE_SECTION_LABELS: dict[str, str] = {
    "dashboard": "CA Practice Dashboard",
    "clients": "Client Directory",
    "certificates": "7-Step Certificate Wizard",
    "financial_records": "Financial Records & Evidence Register",
    "review": "Review & Approval Workspace",
    "templates": "Statutory Certificate Templates",
    "settings": "Security & Storage Settings",
    "ai_guide": "VisaCert AI Guide",
}


def resolve_scoped_session_tokens(
    user_id: uuid.UUID,
    raw_session_id: str | None,
) -> tuple[str, str]:
    """Return (client_session_token, tenant_scoped_lyzr_session_id) bound to user_id."""
    cleaned = (raw_session_id or "").strip()
    if cleaned:
        if not SESSION_TOKEN_RE.fullmatch(cleaned):
            raise AiGuideServiceError(
                400,
                "Invalid AI Guide sessionId format. Use 1-64 alphanumeric, hyphen, or underscore characters.",
                "AI_GUIDE_INVALID_SESSION",
            )
        client_token = cleaned
    else:
        client_token = str(uuid.uuid4())

    scoped_id = f"visacert:{user_id}:{client_token}"
    return client_token, scoped_id


def _extract_text_from_value(value: Any) -> str:
    """Recursively extract readable text from Lyzr V3 string, dict, or list fields."""
    if isinstance(value, str):
        return value.strip()

    if isinstance(value, list):
        parts = [_extract_text_from_value(item) for item in value]
        joined = "\n".join(p for p in parts if p)
        return joined.strip()

    if isinstance(value, dict):
        for key in (
            "response",
            "agent_response",
            "text",
            "content",
            "message",
            "answer",
            "output",
            "final_response",
        ):
            if key in value:
                extracted = _extract_text_from_value(value[key])
                if extracted:
                    return extracted
        if "data" in value:
            extracted = _extract_text_from_value(value["data"])
            if extracted:
                return extracted
    return ""


def extract_lyzr_reply_text(payload: Any) -> str:
    """Extract reply text from any documented Lyzr V3 response shape without assuming plain strings."""
    if isinstance(payload, str):
        return payload.strip()

    if not isinstance(payload, dict):
        return ""

    for key in (
        "response",
        "agent_response",
        "output",
        "message",
        "text",
        "answer",
        "data",
    ):
        if key in payload:
            extracted = _extract_text_from_value(payload[key])
            if extracted:
                return extracted

    module_outputs = payload.get("module_outputs")
    if isinstance(module_outputs, dict):
        extracted = _extract_text_from_value(module_outputs)
        if extracted:
            return extracted

    return ""


def extract_lyzr_error_detail(response: httpx.Response) -> str:
    """Parse error details from Lyzr HTTP error responses safely without leaking secrets."""
    try:
        data = response.json()
    except ValueError:
        return f"Upstream HTTP {response.status_code}"

    if isinstance(data, dict):
        detail = data.get("detail")
        if isinstance(detail, str) and detail.strip():
            return detail.strip()[:300]
        if isinstance(detail, list) and detail:
            msgs: list[str] = []
            for item in detail[:3]:
                if isinstance(item, dict) and item.get("msg"):
                    loc = ".".join(str(x) for x in (item.get("loc") or []))
                    msgs.append(f"{loc}: {item['msg']}" if loc else str(item["msg"]))
                elif isinstance(item, str):
                    msgs.append(item)
            if msgs:
                return "; ".join(msgs)[:300]
        for key in ("error", "message", "msg"):
            val = data.get(key)
            if isinstance(val, str) and val.strip():
                return val.strip()[:300]
    return f"Upstream HTTP {response.status_code}"


async def query_lyzr_ai_guide(
    *,
    settings: Settings,
    user_id: uuid.UUID,
    message: str,
    raw_session_id: str | None = None,
    context_section: str | None = None,
) -> dict[str, str]:
    """Forward a read-only conversational query to the configured Lyzr V3 Agent endpoint."""
    if not settings.lyzr_configured:
        raise AiGuideServiceError(
            503,
            "VisaCert AI Guide is not configured on the server (LYZR_API_KEY or LYZR_AGENT_ID missing).",
            "AI_GUIDE_NOT_CONFIGURED",
        )

    client_token, scoped_session_id = resolve_scoped_session_tokens(user_id, raw_session_id)
    scoped_user_id = f"visacert:{user_id}"

    # Only allow safe UI navigation section name as optional orientation (zero PII or financial data)
    clean_message = message.strip()
    if context_section and context_section in SAFE_SECTION_LABELS:
        composed_message = (
            f"[User is currently viewing: {SAFE_SECTION_LABELS[context_section]}]\n"
            f"{clean_message}"
        )
    else:
        composed_message = clean_message

    request_payload = {
        "user_id": scoped_user_id,
        "agent_id": settings.lyzr_agent_id.strip(),
        "session_id": scoped_session_id,
        "message": composed_message,
    }
    headers = {
        "Content-Type": "application/json",
        "Accept": "application/json",
        "x-api-key": settings.lyzr_api_key.strip(),
    }

    timeout_sec = max(5.0, min(60.0, float(settings.lyzr_timeout_seconds or 30.0)))

    try:
        async with httpx.AsyncClient(
            timeout=httpx.Timeout(timeout_sec, connect=10.0),
            follow_redirects=True,
        ) as client:
            resp = await client.post(
                settings.lyzr_api_url.strip(),
                headers=headers,
                json=request_payload,
            )
    except httpx.TimeoutException as exc:
        logger.warning("Lyzr AI Guide request timed out after %.1fs", timeout_sec)
        raise AiGuideServiceError(
            504,
            "VisaCert AI Guide timed out waiting for a response. Please retry.",
            "AI_GUIDE_TIMEOUT",
        ) from exc
    except httpx.RequestError as exc:
        logger.warning("Lyzr AI Guide network error: %s", type(exc).__name__)
        raise AiGuideServiceError(
            502,
            "Unable to reach the Lyzr AI Guide service right now. Please try again.",
            "AI_GUIDE_UNREACHABLE",
        ) from exc

    if resp.status_code in (401, 403):
        logger.error("Lyzr AI Guide upstream authentication rejected (%s)", resp.status_code)
        raise AiGuideServiceError(
            502,
            "Lyzr AI Guide server authentication failed. Verify server LYZR_API_KEY configuration.",
            "AI_GUIDE_AUTH_FAILED",
        )

    if resp.status_code == 429:
        raise AiGuideServiceError(
            429,
            "Lyzr AI Guide rate limit reached. Please wait a moment and retry.",
            "AI_GUIDE_RATE_LIMITED",
        )

    if resp.status_code >= 400:
        err_msg = extract_lyzr_error_detail(resp)
        logger.warning("Lyzr AI Guide upstream returned HTTP %s: %s", resp.status_code, err_msg)
        raise AiGuideServiceError(
            502,
            f"Lyzr AI Guide returned an upstream error ({resp.status_code}). Please retry.",
            "AI_GUIDE_UPSTREAM_ERROR",
        )

    try:
        data = resp.json()
    except ValueError as exc:
        raise AiGuideServiceError(
            502,
            "Lyzr AI Guide returned an unreadable non-JSON response.",
            "AI_GUIDE_INVALID_RESPONSE",
        ) from exc

    if isinstance(data, dict) and str(data.get("status") or "").strip().lower() == "error":
        raise AiGuideServiceError(
            502,
            extract_lyzr_error_detail(resp),
            "AI_GUIDE_UPSTREAM_ERROR",
        )

    reply_text = extract_lyzr_reply_text(data)
    if not reply_text:
        raise AiGuideServiceError(
            502,
            "Lyzr AI Guide returned an empty response. Please rephrase or retry.",
            "AI_GUIDE_EMPTY_RESPONSE",
        )

    return {
        "reply": reply_text,
        "sessionId": client_token,
        "status": "ok",
    }

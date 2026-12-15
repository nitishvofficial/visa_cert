"""Authenticated, Read-Only AI Guide Router proxying conversational queries to Lyzr."""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field

from app.ai_guide.service import AiGuideServiceError, query_lyzr_ai_guide
from app.auth.jwt_verifier import AuthenticatedSupabaseUser, get_current_user
from app.core.config import Settings, get_settings

router = APIRouter(prefix="/api/ai-guide", tags=["ai-guide"])


class AiGuideChatRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    message: str = Field(min_length=1, max_length=2000)
    sessionId: str | None = Field(default=None, max_length=64)
    contextSection: (
        Literal[
            "dashboard",
            "clients",
            "certificates",
            "financial_records",
            "review",
            "templates",
            "settings",
            "ai_guide",
        ]
        | None
    ) = None


@router.get("/status")
def get_ai_guide_status(
    _user: AuthenticatedSupabaseUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> dict[str, object]:
    """Return read-only VisaCert AI Guide readiness without exposing secrets or agent credentials."""
    return {
        "configured": settings.lyzr_configured,
        "readOnly": True,
        "knowledgeBase": "VisaCert Studio RAG Knowledge Base",
    }


@router.post("/chat")
async def chat_with_ai_guide(
    body: AiGuideChatRequest,
    user: AuthenticatedSupabaseUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
):
    """Proxy an authenticated practitioner's question to Lyzr Agent V3 in strictly read-only mode."""
    cleaned = body.message.strip()
    if not cleaned:
        return JSONResponse(
            status_code=400,
            content={
                "detail": "Question message cannot be empty.",
                "code": "AI_GUIDE_EMPTY_MESSAGE",
            },
        )

    try:
        return await query_lyzr_ai_guide(
            settings=settings,
            user_id=user.id,
            message=cleaned,
            raw_session_id=body.sessionId,
            context_section=body.contextSection,
        )
    except AiGuideServiceError as exc:
        return JSONResponse(
            status_code=exc.status_code,
            content={"detail": exc.detail, "code": exc.code},
        )

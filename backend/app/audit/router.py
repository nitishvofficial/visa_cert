"""Audit events API router strictly scoped to user_id."""

from __future__ import annotations

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.jwt_verifier import AuthenticatedSupabaseUser, get_current_user
from app.db.models import AuditEventRecord
from app.db.session import get_db

router = APIRouter(prefix="/api/audit-logs", tags=["audit"])


class AuditLogCreateRequest(BaseModel):
    actor: str = Field(min_length=1, max_length=120)
    action: str = Field(min_length=1, max_length=80)
    entityType: str = Field(min_length=1, max_length=60)
    entityId: str = Field(min_length=1, max_length=80)
    summary: str = Field(min_length=1, max_length=300)


def serialize_audit(a: AuditEventRecord) -> dict:
    return {
        "id": str(a.id),
        "actor": a.actor,
        "action": a.action,
        "entityType": a.entity_type,
        "entityId": a.entity_id,
        "summary": a.summary,
        "timestamp": a.timestamp.isoformat(),
    }


@router.get("")
def list_audit_logs(
    user: AuthenticatedSupabaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    rows = db.scalars(
        select(AuditEventRecord)
        .where(AuditEventRecord.user_id == user.id)
        .order_by(AuditEventRecord.timestamp.desc())
        .limit(200)
    ).all()
    return {"auditTrail": [serialize_audit(a) for a in rows]}


@router.post("", status_code=status.HTTP_201_CREATED)
def append_audit_log(
    body: AuditLogCreateRequest,
    user: AuthenticatedSupabaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    row = AuditEventRecord(
        user_id=user.id,
        actor=body.actor.strip(),
        action=body.action.strip(),
        entity_type=body.entityType.strip(),
        entity_id=body.entityId.strip(),
        summary=body.summary.strip(),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return {"event": serialize_audit(row)}

"""Clients CRUD router strictly isolated by user_id."""

from __future__ import annotations

import uuid
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.jwt_verifier import AuthenticatedSupabaseUser, get_current_user
from app.db.models import AuditEventRecord, Certificate, Client
from app.db.session import get_db

router = APIRouter(prefix="/api/clients", tags=["clients"])


class ClientUpsertRequest(BaseModel):
    id: str | None = Field(default=None, max_length=80)
    displayName: str = Field(min_length=1, max_length=200)
    primaryPassport: str = Field(default="", max_length=40)
    cityOrAddress: str = Field(default="", max_length=500)
    preferredCertificateType: Literal["student_visa", "tourist_visa"] = "student_visa"
    emailOrContactNote: str = Field(default="", max_length=300)


def serialize_client(c: Client) -> dict:
    return {
        "id": c.external_client_key,
        "uuid": str(c.id),
        "displayName": c.display_name,
        "primaryPassport": c.primary_passport,
        "cityOrAddress": c.city_or_address,
        "preferredCertificateType": c.preferred_certificate_type,
        "emailOrContactNote": c.email_or_contact_note or None,
        "createdAt": c.created_at.isoformat(),
        "updatedAt": c.updated_at.isoformat(),
    }


def resolve_client_by_key_or_uuid(db: Session, user_id: uuid.UUID, raw_id: str) -> Client | None:
    client = db.scalar(
        select(Client).where(Client.user_id == user_id, Client.external_client_key == raw_id)
    )
    if client is not None:
        return client
    try:
        parsed_uuid = uuid.UUID(raw_id)
        return db.scalar(select(Client).where(Client.user_id == user_id, Client.id == parsed_uuid))
    except ValueError:
        return None


@router.get("")
def list_clients(
    user: AuthenticatedSupabaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    rows = db.scalars(
        select(Client).where(Client.user_id == user.id).order_by(Client.updated_at.desc())
    ).all()
    return {"clients": [serialize_client(c) for c in rows]}


@router.post("")
def upsert_client(
    body: ClientUpsertRequest,
    response: Response,
    user: AuthenticatedSupabaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    ext_key = (body.id or f"cli_{uuid.uuid4().hex[:12]}").strip()
    existing = resolve_client_by_key_or_uuid(db, user.id, ext_key)

    if existing is None:
        existing = Client(
            user_id=user.id,
            external_client_key=ext_key,
            display_name=body.displayName.strip(),
            primary_passport=body.primaryPassport.strip(),
            city_or_address=body.cityOrAddress.strip(),
            preferred_certificate_type=body.preferredCertificateType,
            email_or_contact_note=body.emailOrContactNote.strip(),
        )
        db.add(existing)
        response.status_code = status.HTTP_201_CREATED
    else:
        existing.display_name = body.displayName.strip()
        existing.primary_passport = body.primaryPassport.strip()
        existing.city_or_address = body.cityOrAddress.strip()
        existing.preferred_certificate_type = body.preferredCertificateType
        existing.email_or_contact_note = body.emailOrContactNote.strip()
        response.status_code = status.HTTP_200_OK

    db.commit()
    db.refresh(existing)
    return {"client": serialize_client(existing)}


@router.delete("/{client_id}")
def delete_client(
    client_id: str,
    user: AuthenticatedSupabaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    client = resolve_client_by_key_or_uuid(db, user.id, client_id)
    if client is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Client record not found.")

    cert_keys = [
        c.external_cert_key
        for c in db.scalars(
            select(Certificate).where(Certificate.user_id == user.id, Certificate.client_id == client.id)
        ).all()
    ]
    ext_key = client.external_client_key
    db.delete(client)

    redacted_targets = {ext_key, client_id, *cert_keys}
    audit_rows = db.scalars(
        select(AuditEventRecord).where(
            AuditEventRecord.user_id == user.id,
            AuditEventRecord.entity_id.in_(list(redacted_targets)),
        )
    ).all()
    for a in audit_rows:
        a.summary = "[Redacted — deleted client/snapshot]"

    db.commit()
    return {"deleted": True}

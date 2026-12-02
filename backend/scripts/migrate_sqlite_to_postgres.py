"""Recoverable SQLite-to-PostgreSQL data migration & pre-migration backup utility."""

from __future__ import annotations

import argparse
import json
import shutil
import sqlite3
import uuid
from datetime import datetime, timezone
from decimal import Decimal
from pathlib import Path
from typing import Any

from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from app.annexures.router import sync_normalized_annexures_from_snapshot
from app.core.config import get_settings
from app.db.models import (
    AuditEventRecord,
    CAProfile,
    Certificate,
    CertificateSnapshot,
    Client,
    UserProfile,
)

LEGACY_UUID_NS = uuid.uuid5(uuid.NAMESPACE_URL, "https://project-bala.local/legacy-sqlite-user")


def deterministic_user_uuid(legacy_id: str, email: str, supabase_uid_map: dict[str, str]) -> uuid.UUID:
    if email.lower() in supabase_uid_map:
        return uuid.UUID(supabase_uid_map[email.lower()])
    if legacy_id in supabase_uid_map:
        return uuid.UUID(supabase_uid_map[legacy_id])
    return uuid.uuid5(LEGACY_UUID_NS, legacy_id)


def backup_sqlite_database(sqlite_path: Path, backup_dir: Path) -> Path:
    backup_dir.mkdir(parents=True, exist_ok=True)
    ts = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    raw_copy = backup_dir / f"{sqlite_path.stem}.{ts}.sqlite.bak"
    shutil.copy2(sqlite_path, raw_copy)

    conn = sqlite3.connect(str(sqlite_path))
    conn.row_factory = sqlite3.Row
    try:
        dump: dict[str, list[dict[str, Any]]] = {}
        for table in ("users", "ca_profiles", "clients", "certificates", "audit_logs"):
            rows = conn.execute(f"SELECT * FROM {table}").fetchall()
            # Never export password_hash into plaintext recovery JSON
            sanitized_rows: list[dict[str, Any]] = []
            for r in rows:
                d = dict(r)
                d.pop("password_hash", None)
                sanitized_rows.append(d)
            dump[table] = sanitized_rows
    finally:
        conn.close()

    json_backup = backup_dir / f"{sqlite_path.stem}.{ts}.export.json"
    json_backup.write_text(json.dumps(dump, indent=2), encoding="utf-8")
    return json_backup


def migrate_sqlite_to_postgres(
    sqlite_path: Path,
    database_url: str,
    backup_dir: Path,
    uid_map_path: Path | None = None,
    dry_run: bool = False,
) -> dict[str, Any]:
    if not sqlite_path.exists():
        raise FileNotFoundError(f"SQLite database not found: {sqlite_path}")

    backup_json = backup_sqlite_database(sqlite_path, backup_dir)
    supabase_uid_map: dict[str, str] = {}
    if uid_map_path and uid_map_path.exists():
        raw_map = json.loads(uid_map_path.read_text(encoding="utf-8"))
        supabase_uid_map = {str(k).lower(): str(v) for k, v in raw_map.items()}

    conn = sqlite3.connect(str(sqlite_path))
    conn.row_factory = sqlite3.Row
    users = [dict(r) for r in conn.execute("SELECT id, full_name, email, terms_accepted_at FROM users").fetchall()]
    ca_profiles = [dict(r) for r in conn.execute("SELECT * FROM ca_profiles").fetchall()]
    clients = [dict(r) for r in conn.execute("SELECT * FROM clients").fetchall()]
    certs = [dict(r) for r in conn.execute("SELECT * FROM certificates").fetchall()]
    audits = [dict(r) for r in conn.execute("SELECT * FROM audit_logs").fetchall()]
    conn.close()

    summary = {
        "backupJson": str(backup_json),
        "users": len(users),
        "caProfiles": len(ca_profiles),
        "clients": len(clients),
        "certificates": len(certs),
        "auditLogs": len(audits),
        "dryRun": dry_run,
    }
    if dry_run:
        return summary

    engine = create_engine(database_url)
    user_uuid_by_legacy: dict[str, uuid.UUID] = {}
    client_uuid_by_pair: dict[tuple[uuid.UUID, str], uuid.UUID] = {}

    with Session(engine) as db:
        for u in users:
            uid = deterministic_user_uuid(u["id"], u["email"], supabase_uid_map)
            user_uuid_by_legacy[u["id"]] = uid
            profile = db.get(UserProfile, uid)
            if profile is None:
                db.add(
                    UserProfile(
                        id=uid,
                        email=str(u["email"]).lower(),
                        full_name=str(u["full_name"]),
                        legacy_sqlite_user_id=u["id"],
                    )
                )
        db.flush()

        for cp in ca_profiles:
            uid = user_uuid_by_legacy.get(cp["user_id"])
            if not uid:
                continue
            data_json = json.loads(cp["data_json"])
            row = db.scalar(select(CAProfile).where(CAProfile.user_id == uid))
            if row is None:
                db.add(
                    CAProfile(
                        user_id=uid,
                        ca_name=str(data_json.get("caName") or ""),
                        capacity=data_json.get("capacity") if data_json.get("capacity") in ("individual", "partner") else "individual",
                        membership_number=str(data_json.get("membershipNumber") or ""),
                        firm_name=str(data_json.get("firmName") or ""),
                        firm_registration_number=str(data_json.get("firmRegistrationNumber") or ""),
                        registered_address=str(data_json.get("registeredAddress") or ""),
                        place=str(data_json.get("place") or ""),
                        data_json=data_json,
                    )
                )

        for cl in clients:
            uid = user_uuid_by_legacy.get(cl["user_id"])
            if not uid:
                continue
            existing = db.scalar(
                select(Client).where(Client.user_id == uid, Client.external_client_key == cl["id"])
            )
            if existing is None:
                existing = Client(
                    user_id=uid,
                    external_client_key=cl["id"],
                    display_name=cl["display_name"],
                    primary_passport=cl["primary_passport"],
                    city_or_address=cl["city_or_address"],
                    preferred_certificate_type=cl["preferred_certificate_type"],
                    email_or_contact_note=cl.get("email_or_contact_note") or "",
                )
                db.add(existing)
                db.flush()
            client_uuid_by_pair[(uid, cl["id"])] = existing.id

        for ct in certs:
            uid = user_uuid_by_legacy.get(ct["user_id"])
            if not uid:
                continue
            cid = client_uuid_by_pair.get((uid, ct["client_id"]))
            if not cid:
                fallback = Client(
                    user_id=uid,
                    external_client_key=ct["client_id"],
                    display_name=str(ct["title"]).split("—")[0].strip() or "Migrated Client",
                    preferred_certificate_type=ct["certificate_type"],
                )
                db.add(fallback)
                db.flush()
                cid = fallback.id
                client_uuid_by_pair[(uid, ct["client_id"])] = cid

            snap = json.loads(ct["snapshot_json"])
            cert_row = db.scalar(
                select(Certificate).where(Certificate.user_id == uid, Certificate.external_cert_key == ct["id"])
            )
            if cert_row is None:
                cert_row = Certificate(
                    user_id=uid,
                    client_id=cid,
                    external_cert_key=ct["id"],
                    title=ct["title"],
                    certificate_type=ct["certificate_type"],
                    status=ct["status"],
                    currency_code=ct["currency_code"],
                    currency_symbol=ct["currency_symbol"],
                    total_assets_inr=Decimal(str(ct["total_assets_inr"])),
                    total_assets_fc=Decimal(str(ct["total_assets_fc"])),
                    snapshot_json=snap,
                )
                db.add(cert_row)
                db.flush()
                sync_normalized_annexures_from_snapshot(db, uid, cert_row, snap)
                db.add(
                    CertificateSnapshot(
                        certificate_id=cert_row.id,
                        user_id=uid,
                        version_no=1,
                        snapshot_json=snap,
                    )
                )

        for au in audits:
            uid = user_uuid_by_legacy.get(au["user_id"])
            if not uid:
                continue
            db.add(
                AuditEventRecord(
                    user_id=uid,
                    actor=au["actor"],
                    action=au["action"],
                    entity_type=au["entity_type"],
                    entity_id=au["entity_id"],
                    summary=au["summary"],
                )
            )

        db.commit()
    return summary


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Backup and migrate legacy Project Bala SQLite DB to PostgreSQL.")
    parser.add_argument("--sqlite-path", default="data/project_bala.sqlite")
    parser.add_argument("--backup-dir", default="backups")
    parser.add_argument("--uid-map", default="")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    settings = get_settings()
    if not settings.database_configured and not args.dry_run:
        raise SystemExit("DATABASE_URL must be configured before executing PostgreSQL migration.")

    result = migrate_sqlite_to_postgres(
        sqlite_path=Path(args.sqlite_path),
        database_url=settings.database_url,
        backup_dir=Path(args.backup_dir),
        uid_map_path=Path(args.uid_map) if args.uid_map else None,
        dry_run=args.dry_run,
    )
    print(json.dumps(result, indent=2))

"""Unit and API-contract tests for Project Bala FastAPI backend (clearly distinct from live cloud E2E)."""

from __future__ import annotations

import json
import sqlite3
import tempfile
import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from pathlib import Path

import jwt
import pytest
from alembic.config import Config as AlembicConfig
from alembic.script import ScriptDirectory
from botocore.exceptions import ClientError
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.calculations.service import aggregate_certificate_annexures, compute_effective_inr, convert_inr_to_fc
from app.core.config import ROOT_ENV_FILE, Settings, detect_postgres_connection_mode, normalize_psycopg_url
from app.db.base import Base
from app.db.models import Annexure, CertificateSnapshot, FinancialEntry
from app.db.session import get_db
from app.main import create_app
from app.storage.s3 import S3PrivateStorageService, build_scoped_s3_key, sanitize_filename, validate_upload_metadata
from scripts.migrate_sqlite_to_postgres import backup_sqlite_database, migrate_sqlite_to_postgres

TEST_JWT_SECRET = "unit-test-only-hs256-secret-32bytes-minimum!"


def _make_settings(**overrides) -> Settings:
    defaults = {
        "APP_ENV": "test",
        "APP_BASE_URL": "http://localhost:3000",
        "DATABASE_URL": "",
        "MIGRATION_DATABASE_URL": "",
        "SUPABASE_URL": "https://example-unit-test.supabase.co",
        "SUPABASE_ANON_KEY": "anon-test-placeholder",
        "SUPABASE_JWT_SECRET": TEST_JWT_SECRET,
        "SUPABASE_JWT_AUDIENCE": "authenticated",
        "AWS_REGION": "",
        "AWS_ACCESS_KEY_ID": "",
        "AWS_SECRET_ACCESS_KEY": "",
        "S3_BUCKET_NAME": "",
        "S3_KMS_KEY_ID": "",
    }
    defaults.update(overrides)
    return Settings(**defaults)


def _sign_test_supabase_jwt(
    user_id: uuid.UUID,
    email: str,
    full_name: str,
    expired: bool = False,
    secret: str = TEST_JWT_SECRET,
) -> str:
    now = datetime.now(timezone.utc)
    exp = now - timedelta(minutes=5) if expired else now + timedelta(minutes=30)
    payload = {
        "sub": str(user_id),
        "email": email,
        "aud": "authenticated",
        "iss": "https://example-unit-test.supabase.co/auth/v1",
        "role": "authenticated",
        "email_verified": True,
        "user_metadata": {"full_name": full_name},
        "iat": int(now.timestamp()),
        "exp": int(exp.timestamp()),
    }
    return jwt.encode(payload, secret, algorithm="HS256")


def test_healthcheck_reports_unconfigured_cloud_services_honestly():
    app = create_app(_make_settings(SUPABASE_URL="", SUPABASE_ANON_KEY="", SUPABASE_JWT_SECRET=""))
    client = TestClient(app)
    res = client.get("/api/health")
    assert res.status_code == 200
    body = res.json()
    assert body["backend"] == "fastapi"
    assert body["database"] == "not_configured"
    assert body["supabaseAuthConfigured"] is False
    assert body["s3StorageConfigured"] is False
    assert body["redisConfigured"] is False


def test_decimal_financial_calculations_mirror_frontend_rules():
    # Ownership scaling: 50% of 8,500,000 = 4,250,000 -> / 85 = 50,000.00
    eff = compute_effective_inr(8500000, 50)
    assert eff == Decimal("4250000.00")
    assert convert_inr_to_fc(eff, Decimal("85")) == Decimal("50000.00")

    # Ownership boundary parity with frontend (strictly 0 < ownershipPercentage <= 100)
    assert compute_effective_inr(1000000, Decimal("0.01")) == Decimal("100.00")
    assert compute_effective_inr(1000000, 100) == Decimal("1000000.00")
    for invalid_pct in (0, -1, Decimal("-0.01"), Decimal("100.01"), 150):
        with pytest.raises(ValueError, match="greater than 0 and at most 100"):
            compute_effective_inr(1000000, invalid_pct)

    agg = aggregate_certificate_annexures(
        {
            "immovableProperties": [{"id": "p1", "propertyType": "Flat", "amountINR": 8500000, "ownershipPercentage": 100}],
            "bankBalances": [{"id": "b1", "bankName": "SBI", "amountINR": 850000, "ownershipPercentage": 100}],
            "annualIncomes": [{"id": "i1", "earnedBy": "Father", "amountINR": 1200000}],
            "educationLoans": [{"id": "l1", "bankName": "BOB", "amountINR": 2500000}],
            "familySavings": [{"id": "s1", "category": "GOLD", "amountINR": 850000, "ownershipPercentage": 100}],
        },
        exchange_rate_inr=100,
        education_loan_availed=True,
    )
    assert agg["total_assets_inr"] == Decimal("10200000.00")
    assert agg["total_assets_fc"] == Decimal("102000.00")
    assert agg["annual_income_inr"] == Decimal("1200000.00")
    assert agg["loan_total_inr"] == Decimal("2500000.00")


def test_s3_validation_and_tenant_scoped_key_generation():
    uid = uuid.uuid4()
    cid = uuid.uuid4()
    did = uuid.uuid4()

    assert sanitize_filename("../../etc/passwd?token=1.pdf") == "etc_passwd_token_1.pdf"
    key = build_scoped_s3_key(uid, cid, did, "My Bank Statement (Final).pdf")
    assert key.startswith(f"users/{uid}/certificates/{cid}/documents/{did}/")
    assert key.endswith("My_Bank_Statement_Final_.pdf")

    validate_upload_metadata("proof.pdf", "application/pdf", 1024)
    with pytest.raises(Exception):
        validate_upload_metadata("script.exe", "application/octet-stream", 1024)
    with pytest.raises(Exception):
        validate_upload_metadata("huge.pdf", "application/pdf", 15 * 1024 * 1024)


def test_s3_uses_sse_s3_aes256_and_never_requests_kms_when_kms_key_blank():
    svc = S3PrivateStorageService(
        _make_settings(
            AWS_REGION="ap-southeast-2",
            AWS_ACCESS_KEY_ID="AKIATESTDUMMY123456",
            AWS_SECRET_ACCESS_KEY="dummy-secret-key-for-local-presign-unit-test",
            S3_BUCKET_NAME="example-private-bucket",
            S3_KMS_KEY_ID="   ",
        )
    )
    assert svc.encryption_mode == "AES256"
    s3_key = build_scoped_s3_key(uuid.uuid4(), uuid.uuid4(), uuid.uuid4(), "evidence.pdf")
    presign = svc.create_presigned_upload_url(s3_key, "application/pdf")
    assert presign["requiredHeaders"]["x-amz-server-side-encryption"] == "AES256"
    assert "x-amz-server-side-encryption-aws-kms-key-id" not in presign["requiredHeaders"]
    assert "s3.ap-southeast-2.amazonaws.com" in presign["uploadUrl"]
    assert "aws%3Akms" not in presign["uploadUrl"].lower()
    assert "ssekms" not in presign["uploadUrl"].lower()


def test_startup_config_validation_rejects_malformed_urls_without_exposing_values():
    assert ROOT_ENV_FILE.name == ".env"
    bad_settings = _make_settings(
        DATABASE_URL="https://example.supabase.co/rest/v1/",
        S3_BUCKET_NAME="=invalid-leading-equals-bucket",
    )
    report = bad_settings.validate_startup_config()
    assert report["databaseConfigured"] is False
    assert report["s3StorageConfigured"] is False
    assert report["allRequiredValid"] is False
    assert any("DATABASE_URL" in item for item in report["invalidVars"])
    assert any("S3_BUCKET_NAME" in item for item in report["invalidVars"])
    serialized = json.dumps(report)
    assert "example.supabase.co/rest" not in serialized
    assert "=invalid-leading-equals" not in serialized


def test_s3_delete_verification_distinguishes_404_from_403_indeterminate():
    svc = S3PrivateStorageService(
        _make_settings(
            AWS_REGION="ap-southeast-2",
            AWS_ACCESS_KEY_ID="AKIATESTDUMMY123456",
            AWS_SECRET_ACCESS_KEY="dummy-secret-key-for-local-presign-unit-test",
            S3_BUCKET_NAME="example-private-bucket",
        )
    )

    class _FakeS3Client:
        def __init__(self, post_head_code: str, post_head_status: int):
            self.post_head_code = post_head_code
            self.post_head_status = post_head_status

        def delete_object(self, **_kwargs):
            return {"ResponseMetadata": {"HTTPStatusCode": 204}}

        def head_object(self, **_kwargs):
            raise ClientError(
                {
                    "Error": {"Code": self.post_head_code, "Message": "Probe"},
                    "ResponseMetadata": {"HTTPStatusCode": self.post_head_status},
                },
                "HeadObject",
            )

    svc.client = _FakeS3Client("404", 404)
    res_404 = svc.delete_object("users/u/certificates/c/documents/d/file.pdf")
    assert res_404["deletionVerified"] is True
    assert res_404["verificationStatus"] == "verified_not_found_404"

    svc.client = _FakeS3Client("403", 403)
    res_403 = svc.delete_object("users/u/certificates/c/documents/d/file.pdf")
    assert res_403["deletionVerified"] is False
    assert res_403["verificationStatus"] == "delete_accepted_204_head_403_indeterminate"


def test_alembic_script_revision_tree_loads_cleanly():
    ini_path = Path(__file__).resolve().parents[1] / "alembic.ini"
    cfg = AlembicConfig(str(ini_path))
    cfg.set_main_option("script_location", str(ini_path.parent / "alembic"))
    script = ScriptDirectory.from_config(cfg)
    heads = script.get_heads()
    assert heads == ["20261204_0003"]


def test_supabase_transaction_pooler_url_and_migration_url_detection():
    tx_url = "postgresql://postgres.projref:pass@aws-0-ap-southeast-2.pooler.supabase.com:6543/postgres?sslmode=require"
    raw_at_pw_url = "postgresql://postgres.projref:pwPart@2006@aws-1-ap-northeast-1.pooler.supabase.com:6543/postgres"
    mig_url = "postgresql+psycopg://postgres.projref:pass@aws-0-ap-southeast-2.pooler.supabase.com:5432/postgres?sslmode=require"
    assert normalize_psycopg_url(tx_url).startswith("postgresql+psycopg://")
    assert normalize_psycopg_url(raw_at_pw_url) == "postgresql+psycopg://postgres.projref:pwPart%402006@aws-1-ap-northeast-1.pooler.supabase.com:6543/postgres"

    tx_info = detect_postgres_connection_mode(tx_url)
    assert tx_info["mode"] == "transaction_pooler"
    assert tx_info["port"] == 6543
    assert tx_info["driver"] == "psycopg"

    sess_info = detect_postgres_connection_mode(mig_url)
    assert sess_info["mode"] == "session_pooler"
    assert sess_info["port"] == 5432

    s = _make_settings(DATABASE_URL=tx_url, MIGRATION_DATABASE_URL=mig_url)
    assert s.effective_database_url.startswith("postgresql+psycopg://")
    assert s.effective_migration_database_url.startswith("postgresql+psycopg://")
    assert ":5432/" in s.effective_migration_database_url
    report = s.validate_startup_config()
    assert report["databaseConnectionMode"] == "transaction_pooler"
    assert report["migrationUrlConfigured"] is True


def test_sqlite_backup_and_dry_run_migration_excludes_password_hashes():
    with tempfile.TemporaryDirectory() as tmp:
        tmp_path = Path(tmp)
        sq = tmp_path / "legacy.sqlite"
        conn = sqlite3.connect(str(sq))
        conn.executescript(
            """
            CREATE TABLE users (id TEXT PRIMARY KEY, full_name TEXT, email TEXT, password_hash TEXT, email_verified INT, terms_accepted_at TEXT, created_at TEXT, updated_at TEXT);
            CREATE TABLE ca_profiles (user_id TEXT PRIMARY KEY, data_json TEXT, updated_at TEXT);
            CREATE TABLE clients (id TEXT, user_id TEXT, display_name TEXT, primary_passport TEXT, city_or_address TEXT, preferred_certificate_type TEXT, email_or_contact_note TEXT, created_at TEXT, updated_at TEXT);
            CREATE TABLE certificates (id TEXT, user_id TEXT, client_id TEXT, title TEXT, certificate_type TEXT, status TEXT, total_assets_inr REAL, total_assets_fc REAL, currency_code TEXT, currency_symbol TEXT, snapshot_json TEXT, created_at TEXT, updated_at TEXT);
            CREATE TABLE audit_logs (id TEXT PRIMARY KEY, user_id TEXT, actor TEXT, action TEXT, entity_type TEXT, entity_id TEXT, summary TEXT, timestamp TEXT);
            INSERT INTO users VALUES ('usr_1', 'CA Tester', 'ca@example.com', 'scrypt$salt$secret', 1, '2026-01-01', '2026-01-01', '2026-01-01');
            """
        )
        conn.commit()
        conn.close()

        summary = migrate_sqlite_to_postgres(
            sqlite_path=sq,
            database_url="",
            backup_dir=tmp_path / "backups",
            dry_run=True,
        )
        assert summary["users"] == 1
        assert summary["dryRun"] is True
        backup_json = Path(summary["backupJson"])
        assert backup_json.exists()
        raw = json.loads(backup_json.read_text(encoding="utf-8"))
        assert "password_hash" not in raw["users"][0]


def test_fastapi_jwt_auth_and_tenant_isolation_api_contract():
    """Tests FastAPI JWT verification, normalized certificate writes, and strict User A vs User B 404 isolation using an in-memory SQLAlchemy test DB (NOT cloud Postgres verification)."""
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    TestingSessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)

    app = create_app(_make_settings())

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    client = TestClient(app)

    user_a = uuid.uuid4()
    user_b = uuid.uuid4()
    token_a = _sign_test_supabase_jwt(user_a, "ca.a@example.com", "CA User A")
    token_b = _sign_test_supabase_jwt(user_b, "ca.b@example.com", "CA User B")
    expired_token = _sign_test_supabase_jwt(user_a, "ca.a@example.com", "CA User A", expired=True)
    forged_token = _sign_test_supabase_jwt(user_a, "ca.a@example.com", "CA User A", secret="wrong-secret-key-not-valid-32chars!")

    # Reject missing, expired, or forged JWTs
    assert client.get("/api/workspace").status_code == 401
    assert client.get("/api/workspace", headers={"Authorization": f"Bearer {expired_token}"}).status_code == 401
    assert client.get("/api/workspace", headers={"Authorization": f"Bearer {forged_token}"}).status_code == 401

    headers_a = {"Authorization": f"Bearer {token_a}"}
    headers_b = {"Authorization": f"Bearer {token_b}"}

    # User A saves CA profile, client, and certificate snapshot
    res_ca = client.put(
        "/api/ca-profile",
        headers=headers_a,
        json={"caName": "CA. User A", "capacity": "partner", "membershipNumber": "123456", "firmRegistrationNumber": "019876S"},
    )
    assert res_ca.status_code == 200

    res_cli = client.post(
        "/api/clients",
        headers=headers_a,
        json={"id": "cli-a1", "displayName": "Aarav Student", "primaryPassport": "M1234567", "preferredCertificateType": "student_visa"},
    )
    assert res_cli.status_code == 201

    res_cert = client.put(
        "/api/certificates/cert-a1",
        headers=headers_a,
        json={
            "clientId": "cli-a1",
            "title": "Aarav Student — Student Financial Capacity",
            "certificateType": "student_visa",
            "status": "draft",
            "totalAssetsINR": 0,
            "totalAssetsFC": 0,
            "currencyCode": "USD",
            "currencySymbol": "$",
            "snapshot": {
                "currencyDetails": {"currencyCode": "USD", "exchangeRateINR": 85},
                "studentClientDetails": {"educationLoanAvailed": True},
                "annexures": {
                    "immovableProperties": [{"id": "p1", "propertyType": "Flat", "amountINR": 8500000, "ownershipPercentage": 100}],
                    "bankBalances": [{"id": "b1", "bankName": "HDFC", "amountINR": 850000, "ownershipPercentage": 100}],
                    "annualIncomes": [{"id": "i1", "earnedBy": "Parent", "amountINR": 1200000}],
                    "educationLoans": [{"id": "l1", "bankName": "SBI", "amountINR": 2500000}],
                    "familySavings": [],
                },
            },
        },
    )
    assert res_cert.status_code == 200

    # Verify normalized SQLAlchemy tables populated cleanly
    with TestingSessionLocal() as check_db:
        annexes = check_db.scalars(select(Annexure)).all()
        entries = check_db.scalars(select(FinancialEntry)).all()
        snaps = check_db.scalars(select(CertificateSnapshot)).all()
        assert len(annexes) == 5
        assert len(entries) == 4
        assert len(snaps) == 1

    # User A workspace reflects server-verified Decimal totals (8.5M + 850k = 9.35M INR = $110,000 USD)
    ws_a = client.get("/api/workspace", headers=headers_a).json()
    assert len(ws_a["clients"]) == 1
    assert len(ws_a["certificates"]) == 1
    assert ws_a["certificates"][0]["totalAssetsINR"] == 9350000.0
    assert ws_a["certificates"][0]["totalAssetsFC"] == 110000.0

    # User B receives zero User A data and 404 on cross-user access
    ws_b = client.get("/api/workspace", headers=headers_b).json()
    assert ws_b["clients"] == []
    assert ws_b["certificates"] == []
    assert client.get("/api/certificates/cert-a1", headers=headers_b).status_code == 404
    assert client.delete("/api/certificates/cert-a1", headers=headers_b).status_code == 404
    assert client.delete("/api/clients/cli-a1", headers=headers_b).status_code == 404


def test_supabase_redirect_to_uses_query_param_and_enforces_allowlist(monkeypatch):
    import asyncio
    import httpx
    from fastapi import HTTPException
    from app.auth.supabase_client import SupabaseAuthService, validate_redirect_destination

    settings = _make_settings(
        APP_BASE_URL="http://localhost:3000",
        CORS_ORIGINS="http://localhost:3000,http://127.0.0.1:3000",
    )

    # Valid allowlisted callback destinations are canonicalized cleanly
    assert validate_redirect_destination("http://localhost:3000/?mode=verify-email", settings) == (
        "http://localhost:3000/?mode=verify-email"
    )
    assert validate_redirect_destination("http://127.0.0.1:3000/?mode=reset-password", settings) == (
        "http://127.0.0.1:3000/?mode=reset-password"
    )

    # Open redirects / untrusted external hosts / scheme tricks are rejected
    for bad_target in (
        "https://evil.example.com/steal",
        "//evil.example.com/steal",
        "javascript:alert(1)",
        "http://localhost:3000@evil.example.com/?mode=verify-email",
        "http://localhost:3000\\@evil.example.com",
        "",
    ):
        with pytest.raises(HTTPException) as exc_info:
            validate_redirect_destination(bad_target, settings)
        assert exc_info.value.status_code == 400

    captured_calls: list[dict] = []

    class _MockAsyncClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def post(self, url, params=None, json=None, headers=None):
            req = httpx.Request("POST", url, params=params, json=json, headers=headers)
            captured_calls.append({"url": str(req.url), "params": params, "json": json})
            return httpx.Response(200, json={"user": {"id": str(uuid.uuid4())}})

    monkeypatch.setattr("app.auth.supabase_client.httpx.AsyncClient", _MockAsyncClient)
    svc = SupabaseAuthService(settings)

    asyncio.run(svc.signup("ca.new@example.com", "StrongPw#2026", "CA New"))
    asyncio.run(svc.send_password_reset("ca.new@example.com"))
    asyncio.run(svc.resend_verification("ca.new@example.com"))

    assert len(captured_calls) == 3
    signup_call, recover_call, resend_call = captured_calls

    assert signup_call["params"] == {"redirect_to": "http://localhost:3000/?mode=verify-email"}
    assert "redirect_to=http%3A%2F%2Flocalhost%3A3000%2F%3Fmode%3Dverify-email" in signup_call["url"]
    assert "options" not in signup_call["json"]
    assert "redirect_to" not in signup_call["json"]

    assert recover_call["params"] == {"redirect_to": "http://localhost:3000/?mode=reset-password"}
    assert "redirect_to=http%3A%2F%2Flocalhost%3A3000%2F%3Fmode%3Dreset-password" in recover_call["url"]
    assert recover_call["json"] == {"email": "ca.new@example.com"}

    assert resend_call["params"] == {"redirect_to": "http://localhost:3000/?mode=verify-email"}
    assert "options" not in resend_call["json"]
    assert "redirect_to" not in resend_call["json"]

    # FastAPI endpoints reject arbitrary external redirectTo overrides with 400
    client = TestClient(create_app(settings))
    bad_signup = client.post(
        "/api/auth/signup",
        json={
            "fullName": "CA External",
            "email": "ca.ext@example.com",
            "password": "StrongPw#2026",
            "confirmPassword": "StrongPw#2026",
            "acceptedTerms": True,
            "redirectTo": "https://attacker.example/callback",
        },
    )
    assert bad_signup.status_code == 400

    bad_forgot = client.post(
        "/api/auth/forgot-password",
        json={"email": "ca.ext@example.com", "redirectTo": "https://attacker.example/reset"},
    )
    assert bad_forgot.status_code == 400


def test_auth_callback_endpoints_validate_valid_invalid_expired_and_missing_tokens(monkeypatch):
    from app.auth.supabase_client import SupabaseAuthService

    settings = _make_settings()
    app = create_app(settings)
    client = TestClient(app)

    uid = uuid.uuid4()
    valid_jwt = _sign_test_supabase_jwt(uid, "ca.verify@example.com", "CA Verify")
    expired_jwt = _sign_test_supabase_jwt(uid, "ca.verify@example.com", "CA Verify", expired=True)
    forged_jwt = _sign_test_supabase_jwt(uid, "ca.verify@example.com", "CA Verify", secret="wrong-secret-32bytes-minimum-key!!")

    # Signup callback verification via accessToken
    ok_verify = client.post("/api/auth/verify-email", json={"accessToken": valid_jwt, "type": "signup"})
    assert ok_verify.status_code == 200
    assert ok_verify.json()["verified"] is True
    assert ok_verify.json()["email"] == "ca.verify@example.com"

    assert client.post("/api/auth/verify-email", json={"accessToken": forged_jwt, "type": "signup"}).status_code == 401
    assert client.post("/api/auth/verify-email", json={"accessToken": expired_jwt, "type": "signup"}).status_code == 401
    assert client.post("/api/auth/verify-email", json={"type": "signup"}).status_code == 400

    # Recovery callback token validation
    ok_rec = client.post("/api/auth/recovery/validate", json={"accessToken": valid_jwt})
    assert ok_rec.status_code == 200
    assert ok_rec.json() == {"valid": True, "email": "ca.verify@example.com"}

    assert client.post("/api/auth/recovery/validate", json={"accessToken": forged_jwt}).status_code == 401
    assert client.post("/api/auth/recovery/validate", json={"accessToken": expired_jwt}).status_code == 401
    assert client.post("/api/auth/recovery/validate", json={"accessToken": ""}).status_code == 422

    # Password reset with existing accessToken requires no separate OTP token, and rejects invalid/expired tokens
    updated_calls: list[tuple[str, str]] = []

    async def _mock_update_password(self, access_token: str, new_password: str):
        updated_calls.append((access_token, new_password))
        return {"id": str(uid)}

    monkeypatch.setattr(SupabaseAuthService, "update_password", _mock_update_password)

    assert (
        client.post(
            "/api/auth/reset-password",
            json={"accessToken": forged_jwt, "newPassword": "NewStrong#2026", "confirmPassword": "NewStrong#2026"},
        ).status_code
        == 401
    )
    assert (
        client.post(
            "/api/auth/reset-password",
            json={"accessToken": expired_jwt, "newPassword": "NewStrong#2026", "confirmPassword": "NewStrong#2026"},
        ).status_code
        == 401
    )
    assert updated_calls == []

    ok_reset = client.post(
        "/api/auth/reset-password",
        json={"accessToken": valid_jwt, "newPassword": "NewStrong#2026", "confirmPassword": "NewStrong#2026"},
    )
    assert ok_reset.status_code == 200
    assert ok_reset.json() == {"reset": True}
    assert len(updated_calls) == 1


def test_udin_mandatory_and_icai_format_at_final_export():
    from app.db.models import AuditEventRecord, Certificate, CertificateSnapshot

    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    TestingSessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)

    app = create_app(_make_settings())

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    client = TestClient(app)

    user_a = uuid.uuid4()
    user_b = uuid.uuid4()
    headers_a = {"Authorization": f"Bearer {_sign_test_supabase_jwt(user_a, 'ca.udin@example.com', 'CA UDIN')}"}
    headers_b = {"Authorization": f"Bearer {_sign_test_supabase_jwt(user_b, 'ca.other@example.com', 'CA Other')}"}

    base_snapshot = {
        "certificateType": "student_visa",
        "caDetails": {
            "caName": "CA. UDIN Tester",
            "capacity": "individual",
            "membershipNumber": "123456",
            "firmName": "UDIN & Co.",
            "registeredAddress": "Hyderabad",
            "dateOfReport": "2026-12-02",
            "place": "Hyderabad",
            "udin": "",
        },
        "currencyDetails": {"currencyCode": "USD", "exchangeRateINR": 85},
        "studentClientDetails": {"educationLoanAvailed": False},
        "annexures": {
            "immovableProperties": [],
            "bankBalances": [{"id": "b1", "bankName": "SBI", "amountINR": 850000, "ownershipPercentage": 100}],
            "annualIncomes": [],
            "educationLoans": [],
            "familySavings": [],
        },
        "reviewDecision": {"status": "pending", "reviewedBy": "", "notes": "", "checklistConfirmed": False},
    }

    # 1. Save draft without UDIN -> PASS
    draft_res = client.put(
        "/api/certificates/cert-udin-1",
        headers=headers_a,
        json={
            "clientId": "cli-udin-1",
            "title": "UDIN Draft Cert",
            "certificateType": "student_visa",
            "status": "draft",
            "totalAssetsINR": 850000,
            "totalAssetsFC": 10000,
            "currencyCode": "USD",
            "currencySymbol": "$",
            "snapshot": base_snapshot,
        },
    )
    assert draft_res.status_code == 200

    # 2. Bypass attempt via PUT status='generated' without UDIN -> rejected 400
    bypass_no_udin = client.put(
        "/api/certificates/cert-udin-1",
        headers=headers_a,
        json={
            "clientId": "cli-udin-1",
            "title": "UDIN Draft Cert",
            "certificateType": "student_visa",
            "status": "generated",
            "totalAssetsINR": 850000,
            "totalAssetsFC": 10000,
            "currencyCode": "USD",
            "currencySymbol": "$",
            "snapshot": {**base_snapshot, "isFinalized": True, "exportMode": "final"},
        },
    )
    assert bypass_no_udin.status_code == 400
    assert "UDIN is mandatory for final certificate export." in bypass_no_udin.json()["detail"]

    # 2b. Draft-generated save (status='generated') without UDIN -> PASS (200)
    draft_generated = client.put(
        "/api/certificates/cert-udin-1",
        headers=headers_a,
        json={
            "clientId": "cli-udin-1",
            "title": "UDIN Draft Cert",
            "certificateType": "student_visa",
            "status": "generated",
            "totalAssetsINR": 850000,
            "totalAssetsFC": 10000,
            "currencyCode": "USD",
            "currencySymbol": "$",
            "snapshot": {**base_snapshot, "hasBeenGenerated": True, "isFinalized": False, "exportMode": "draft"},
        },
    )
    assert draft_generated.status_code == 200

    # 3. Bypass attempt via PUT status='exported' with valid UDIN while unapproved -> rejected 400
    bypass_unapproved = client.put(
        "/api/certificates/cert-udin-1",
        headers=headers_a,
        json={
            "clientId": "cli-udin-1",
            "title": "UDIN Draft Cert",
            "certificateType": "student_visa",
            "status": "exported",
            "totalAssetsINR": 850000,
            "totalAssetsFC": 10000,
            "currencyCode": "USD",
            "currencySymbol": "$",
            "snapshot": {
                **base_snapshot,
                "udin": "26123456AAAA123456",
                "caDetails": {**base_snapshot["caDetails"], "udin": "26123456AAAA123456"},
            },
        },
    )
    assert bypass_unapproved.status_code == 400
    assert "CA-approved" in bypass_unapproved.json()["detail"]

    # 4. Approve certificate without UDIN -> allowed in approved stage
    approved_res = client.put(
        "/api/certificates/cert-udin-1",
        headers=headers_a,
        json={
            "clientId": "cli-udin-1",
            "title": "UDIN Draft Cert",
            "certificateType": "student_visa",
            "status": "approved",
            "totalAssetsINR": 850000,
            "totalAssetsFC": 10000,
            "currencyCode": "USD",
            "currencySymbol": "$",
            "snapshot": {
                **base_snapshot,
                "reviewDecision": {
                    "status": "approved",
                    "reviewedBy": "CA. UDIN Tester",
                    "notes": "Verified",
                    "checklistConfirmed": True,
                    "statutoryWordingStatus": "confirmed",
                    "statutoryWordingConfirmed": True,
                    "documentWaiverAuthorized": True,
                    "documentWaiverReason": "Originals verified in CA office",
                },
            },
        },
    )
    assert approved_res.status_code == 200

    # 5. Finalize without UDIN -> rejected 400
    fin_missing = client.post("/api/certificates/cert-udin-1/finalize", headers=headers_a, json={"udin": ""})
    assert fin_missing.status_code == 400
    assert "UDIN is mandatory for final certificate export." in fin_missing.json()["detail"]

    # 6. Finalize with malformed UDIN -> rejected 400
    fin_bad = client.post("/api/certificates/cert-udin-1/finalize", headers=headers_a, json={"udin": "BAD123"})
    assert fin_bad.status_code == 400
    assert "18-character ICAI format" in fin_bad.json()["detail"]

    # 7. Cross-user finalize attempt -> 404
    assert (
        client.post(
            "/api/certificates/cert-udin-1/finalize",
            headers=headers_b,
            json={"udin": "26123456AAAA123456"},
        ).status_code
        == 404
    )

    # 8. Valid finalize with lowercase ICAI UDIN -> normalizes uppercase, stores snapshot & audit log
    fin_ok = client.post(
        "/api/certificates/cert-udin-1/finalize",
        headers=headers_a,
        json={"udin": "26123456aaaa123456"},
    )
    assert fin_ok.status_code == 200
    fin_body = fin_ok.json()
    assert fin_body["finalized"] is True
    assert fin_body["udin"] == "26123456AAAA123456"
    assert fin_body["certificate"]["status"] == "exported"
    assert fin_body["certificate"]["snapshot"]["isFinalized"] is True
    assert fin_body["certificate"]["snapshot"]["caDetails"]["udin"] == "26123456AAAA123456"

    with TestingSessionLocal() as db:
        cert_row = db.scalar(select(Certificate).where(Certificate.external_cert_key == "cert-udin-1"))
        assert cert_row is not None and cert_row.status == "exported"
        audit_row = db.scalar(
            select(AuditEventRecord).where(
                AuditEventRecord.entity_id == "cert-udin-1",
                AuditEventRecord.action == "FINALIZE_CERTIFICATE",
            )
        )
        assert audit_row is not None
        assert "26123456AAAA123456" in audit_row.summary
        snap_count = len(db.scalars(select(CertificateSnapshot).where(CertificateSnapshot.certificate_id == cert_row.id)).all())
        assert snap_count >= 2


def test_manual_exchange_rate_persistence_decimal_calc_and_audit():
    from app.db.models import AuditEventRecord

    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    TestingSessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)

    app = create_app(_make_settings())

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    client = TestClient(app)

    uid = uuid.uuid4()
    headers = {"Authorization": f"Bearer {_sign_test_supabase_jwt(uid, 'ca.fx@example.com', 'CA FX')}"}

    # Invalid manual exchange rate rejected
    bad_fx = client.put(
        "/api/certificates/cert-fx-1",
        headers=headers,
        json={
            "clientId": "cli-fx-1",
            "title": "FX Cert",
            "certificateType": "student_visa",
            "status": "draft",
            "totalAssetsINR": 1,
            "totalAssetsFC": 1,
            "currencyCode": "GBP",
            "currencySymbol": "£",
            "snapshot": {
                "currencyDetails": {"currencyCode": "GBP", "exchangeRateINR": 0},
                "annexures": {},
            },
        },
    )
    assert bad_fx.status_code == 400

    # Save with manual GBP rate 108.425 and intentionally wrong frontend totals -> backend uses stored Decimal rate
    res_save = client.put(
        "/api/certificates/cert-fx-1",
        headers=headers,
        json={
            "clientId": "cli-fx-1",
            "title": "FX Cert",
            "certificateType": "student_visa",
            "status": "draft",
            "totalAssetsINR": 999,
            "totalAssetsFC": 999,
            "currencyCode": "GBP",
            "currencySymbol": "£",
            "snapshot": {
                "currencyDetails": {"currencyCode": "GBP", "exchangeRateINR": "108.425"},
                "exchangeRateMeta": {
                    "currencyCode": "GBP",
                    "exchangeRateINR": 108.425,
                    "rateDirection": "INR_PER_FC",
                    "effectiveDate": "2026-12-02",
                    "source": "Manual Entry",
                },
                "annexures": {
                    "immovableProperties": [],
                    "bankBalances": [{"id": "b1", "bankName": "SBI", "amountINR": 1084250, "ownershipPercentage": 100}],
                    "annualIncomes": [{"id": "i1", "earnedBy": "Father", "amountINR": 1084250}],
                    "educationLoans": [{"id": "l1", "bankName": "BOB", "amountINR": 542125}],
                    "familySavings": [],
                },
                "studentClientDetails": {"educationLoanAvailed": True},
            },
        },
    )
    assert res_save.status_code == 200
    body_save = res_save.json()
    assert body_save["exchangeRateINR"] == 108.425
    assert body_save["totalAssetsINR"] == 1084250.0
    assert body_save["totalAssetsFC"] == 10000.0

    # Update manual GBP rate to 110.00 -> recomputes and logs UPDATE_EXCHANGE_RATE audit event
    res_update = client.put(
        "/api/certificates/cert-fx-1",
        headers=headers,
        json={
            "clientId": "cli-fx-1",
            "title": "FX Cert",
            "certificateType": "student_visa",
            "status": "draft",
            "totalAssetsINR": 1,
            "totalAssetsFC": 1,
            "currencyCode": "GBP",
            "currencySymbol": "£",
            "snapshot": {
                "currencyDetails": {"currencyCode": "GBP", "exchangeRateINR": 110.0},
                "exchangeRateMeta": {
                    "currencyCode": "GBP",
                    "exchangeRateINR": 110.0,
                    "rateDirection": "INR_PER_FC",
                    "effectiveDate": "2026-12-02",
                    "source": "Manual Entry",
                },
                "annexures": {
                    "immovableProperties": [],
                    "bankBalances": [{"id": "b1", "bankName": "SBI", "amountINR": 1084250, "ownershipPercentage": 100}],
                    "annualIncomes": [],
                    "educationLoans": [],
                    "familySavings": [],
                },
                "studentClientDetails": {"educationLoanAvailed": False},
            },
        },
    )
    assert res_update.status_code == 200
    assert res_update.json()["totalAssetsFC"] == 9856.82

    fetched = client.get("/api/certificates/cert-fx-1", headers=headers).json()["certificate"]
    assert fetched["exchangeRateINR"] == 110.0
    assert fetched["snapshot"]["exchangeRateMeta"]["source"] == "Manual Entry"

    with TestingSessionLocal() as db:
        fx_audit = db.scalar(
            select(AuditEventRecord).where(
                AuditEventRecord.entity_id == "cert-fx-1",
                AuditEventRecord.action == "UPDATE_EXCHANGE_RATE",
            )
        )
        assert fx_audit is not None
        assert "110" in fx_audit.summary

    ref = client.get("/api/calculations/reference-rate/GBP", headers=headers)
    assert ref.status_code == 200
    assert ref.json()["indicativeAvailable"] is True
    assert ref.json()["referenceRateINR"] == "108.20"

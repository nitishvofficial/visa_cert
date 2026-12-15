"""Tests for Read-Only VisaCert AI Guide FastAPI proxy, Lyzr V3 schema compatibility, and tenant isolation."""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

import httpx
import jwt
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.ai_guide import service as ai_service
from app.core.config import Settings
from app.db.base import Base
from app.db.session import get_db
from app.main import create_app

TEST_JWT_SECRET = "unit-test-only-hs256-secret-32bytes-minimum!"


def _make_settings(**overrides: Any) -> Settings:
    defaults: dict[str, Any] = {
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
        "LYZR_API_URL": "https://agent-prod.studio.lyzr.ai/v3/inference/chat/",
        "LYZR_API_KEY": "lyzr-test-only-secret-key",
        "LYZR_AGENT_ID": "6b1fd8333a09477b3b03f682",
        "LYZR_TIMEOUT_SECONDS": 15.0,
    }
    defaults.update(overrides)
    return Settings(**defaults)


def _make_test_client(**overrides: Any) -> TestClient:
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    TestingSessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)

    app = create_app(_make_settings(**overrides))

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    return TestClient(app)


def _auth_headers(user_id: uuid.UUID, email: str = "ca@example.com") -> dict[str, str]:
    now = datetime.now(timezone.utc)
    token = jwt.encode(
        {
            "sub": str(user_id),
            "email": email,
            "aud": "authenticated",
            "iss": "https://example-unit-test.supabase.co/auth/v1",
            "role": "authenticated",
            "user_metadata": {"full_name": "CA Test"},
            "iat": int(now.timestamp()),
            "exp": int((now + timedelta(minutes=30)).timestamp()),
        },
        TEST_JWT_SECRET,
        algorithm="HS256",
    )
    return {"Authorization": f"Bearer {token}"}


def test_ai_guide_requires_authentication_and_never_exposes_key_in_health():
    client = _make_test_client()

    health = client.get("/api/health")
    assert health.status_code == 200
    assert health.json()["aiGuideConfigured"] is True
    assert "lyzr-test-only-secret-key" not in health.text

    assert client.get("/api/ai-guide/status").status_code == 401
    assert client.post("/api/ai-guide/chat", json={"message": "How do I add property?"}).status_code == 401


def test_ai_guide_status_and_unconfigured_503():
    user_id = uuid.uuid4()
    client = _make_test_client(LYZR_API_KEY="")

    st = client.get("/api/ai-guide/status", headers=_auth_headers(user_id))
    assert st.status_code == 200
    assert st.json() == {
        "configured": False,
        "readOnly": True,
        "knowledgeBase": "VisaCert Studio RAG Knowledge Base",
    }

    res = client.post(
        "/api/ai-guide/chat",
        headers=_auth_headers(user_id),
        json={"message": "Explain Annexure III"},
    )
    assert res.status_code == 503
    assert res.json()["code"] == "AI_GUIDE_NOT_CONFIGURED"


def test_lyzr_v3_proxy_payload_response_variants_and_tenant_session_isolation(monkeypatch):
    user_a = uuid.uuid4()
    user_b = uuid.uuid4()
    captured: list[dict[str, Any]] = []

    class FakeResponse:
        def __init__(self, status_code: int, body: Any):
            self.status_code = status_code
            self._body = body

        def json(self) -> Any:
            return self._body

    responses = [
        FakeResponse(200, {"response": "Annexure III income is excluded from Net Worth.", "session_id": "ignored"}),
        FakeResponse(200, {"response": {"text": "Approach B divides unrounded INR by FX rate."}}),
        FakeResponse(200, {"response": [{"text": "First paragraph"}, {"content": "Second paragraph"}]}),
        FakeResponse(200, {"module_outputs": {"answer": "CAProfile is required for Verified status."}}),
    ]

    class FakeAsyncClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def post(self, url: str, headers: dict[str, str], json: dict[str, Any]):
            captured.append({"url": url, "headers": headers, "json": json})
            return responses.pop(0)

    monkeypatch.setattr(ai_service.httpx, "AsyncClient", FakeAsyncClient)

    client = _make_test_client()

    # 1. String response + User A scoped session
    r1 = client.post(
        "/api/ai-guide/chat",
        headers=_auth_headers(user_a, "a@example.com"),
        json={"message": "Why is Annexure III excluded?", "sessionId": "thread-1", "contextSection": "review"},
    )
    assert r1.status_code == 200
    assert r1.json() == {
        "reply": "Annexure III income is excluded from Net Worth.",
        "sessionId": "thread-1",
        "status": "ok",
    }
    assert captured[0]["url"] == "https://agent-prod.studio.lyzr.ai/v3/inference/chat/"
    assert captured[0]["headers"]["x-api-key"] == "lyzr-test-only-secret-key"
    assert captured[0]["json"]["user_id"] == f"visacert:{user_a}"
    assert captured[0]["json"]["agent_id"] == "6b1fd8333a09477b3b03f682"
    assert captured[0]["json"]["session_id"] == f"visacert:{user_a}:thread-1"
    assert "Review & Approval Workspace" in captured[0]["json"]["message"]

    # 2. Same client sessionId from User B gets strictly isolated Lyzr session_id & user_id
    r2 = client.post(
        "/api/ai-guide/chat",
        headers=_auth_headers(user_b, "b@example.com"),
        json={"message": "Explain Approach B", "sessionId": "thread-1"},
    )
    assert r2.status_code == 200
    assert r2.json()["reply"] == "Approach B divides unrounded INR by FX rate."
    assert captured[1]["json"]["user_id"] == f"visacert:{user_b}"
    assert captured[1]["json"]["session_id"] == f"visacert:{user_b}:thread-1"
    assert captured[1]["json"]["session_id"] != captured[0]["json"]["session_id"]

    # 3. List response variant
    r3 = client.post(
        "/api/ai-guide/chat",
        headers=_auth_headers(user_a, "a@example.com"),
        json={"message": "Another question"},
    )
    assert r3.status_code == 200
    assert r3.json()["reply"] == "First paragraph\nSecond paragraph"
    assert r3.json()["sessionId"]  # Server generated UUID token

    # 4. module_outputs dict fallback variant
    r4 = client.post(
        "/api/ai-guide/chat",
        headers=_auth_headers(user_a, "a@example.com"),
        json={"message": "Why 403?"},
    )
    assert r4.status_code == 200
    assert r4.json()["reply"] == "CAProfile is required for Verified status."


def test_lyzr_error_mapping_timeout_auth_ratelimit_and_validation(monkeypatch):
    user_id = uuid.uuid4()

    class MockErrorResponse:
        def __init__(self, status_code: int, payload: Any):
            self.status_code = status_code
            self._payload = payload

        def json(self) -> Any:
            if isinstance(self._payload, Exception):
                raise self._payload
            return self._payload

    outcomes: list[Any] = [
        httpx.ReadTimeout("timeout"),
        MockErrorResponse(401, {"detail": "Invalid API key"}),
        MockErrorResponse(429, {"detail": "Rate limit exceeded"}),
        MockErrorResponse(422, {"detail": [{"loc": ["body", "message"], "msg": "field required"}]}),
        MockErrorResponse(200, {"response": ""}),
    ]

    class FakeErrorClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def post(self, url: str, headers: dict[str, str], json: dict[str, Any]):
            nxt = outcomes.pop(0)
            if isinstance(nxt, Exception):
                raise nxt
            return nxt

    monkeypatch.setattr(ai_service.httpx, "AsyncClient", FakeErrorClient)
    client = _make_test_client()
    hdrs = _auth_headers(user_id)

    # Timeout -> 504
    r_to = client.post("/api/ai-guide/chat", headers=hdrs, json={"message": "hi"})
    assert r_to.status_code == 504
    assert r_to.json()["code"] == "AI_GUIDE_TIMEOUT"

    # Upstream 401 -> 502 without leaking secret
    r_401 = client.post("/api/ai-guide/chat", headers=hdrs, json={"message": "hi"})
    assert r_401.status_code == 502
    assert r_401.json()["code"] == "AI_GUIDE_AUTH_FAILED"
    assert "lyzr-test-only-secret-key" not in r_401.text

    # Upstream 429 -> 429
    r_429 = client.post("/api/ai-guide/chat", headers=hdrs, json={"message": "hi"})
    assert r_429.status_code == 429
    assert r_429.json()["code"] == "AI_GUIDE_RATE_LIMITED"

    # Upstream 422 -> 502
    r_422 = client.post("/api/ai-guide/chat", headers=hdrs, json={"message": "hi"})
    assert r_422.status_code == 502
    assert r_422.json()["code"] == "AI_GUIDE_UPSTREAM_ERROR"

    # Empty AI reply -> 502
    r_empty = client.post("/api/ai-guide/chat", headers=hdrs, json={"message": "hi"})
    assert r_empty.status_code == 502
    assert r_empty.json()["code"] == "AI_GUIDE_EMPTY_RESPONSE"

    # Invalid sessionId -> 400
    r_bad_sess = client.post(
        "/api/ai-guide/chat",
        headers=hdrs,
        json={"message": "hi", "sessionId": "bad:session/with$chars"},
    )
    assert r_bad_sess.status_code == 400
    assert r_bad_sess.json()["code"] == "AI_GUIDE_INVALID_SESSION"

    # Rejects unknown payload fields (e.g., attempts to inject client financial data or user_id) -> 422
    r_extra = client.post(
        "/api/ai-guide/chat",
        headers=hdrs,
        json={"message": "hi", "passportNumber": "Z123456", "user_id": "spoof"},
    )
    assert r_extra.status_code == 422

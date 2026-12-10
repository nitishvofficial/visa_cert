"""Regression tests for Certificate Review, Correction, Versioning, and Issue Tracking APIs."""

from __future__ import annotations

import uuid
from decimal import Decimal
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.auth.jwt_verifier import AuthenticatedSupabaseUser, get_current_user
from app.core.config import Settings
from app.db.base import Base
from app.db.models import UserProfile
from app.db.session import get_db
from app.main import create_app


def _make_test_app():
    engine = create_engine(
        "sqlite+pysqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )

    @event.listens_for(engine, "connect")
    def _enable_sqlite_fk(dbapi_connection, _connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    Base.metadata.create_all(bind=engine)
    SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)

    user_a = AuthenticatedSupabaseUser(
        id=uuid.uuid4(),
        email="ca.alpha@example.com",
        full_name="CA Alpha",
        email_verified=True,
        role="authenticated",
    )
    user_b = AuthenticatedSupabaseUser(
        id=uuid.uuid4(),
        email="ca.beta@example.com",
        full_name="CA Beta",
        email_verified=True,
        role="authenticated",
    )
    active_user = {"current": user_a}

    with SessionLocal() as db:
        db.add(UserProfile(id=user_a.id, email=user_a.email, full_name=user_a.full_name))
        db.add(UserProfile(id=user_b.id, email=user_b.email, full_name=user_b.full_name))
        db.commit()

    settings = Settings(APP_ENV="test")
    app = create_app(settings)

    def _override_db():
        with SessionLocal() as db:
            yield db

    def _override_user():
        return active_user["current"]

    app.dependency_overrides[get_db] = _override_db
    app.dependency_overrides[get_current_user] = _override_user
    return app, active_user, user_a, user_b


def _sample_snapshot(passport="P1234567", bank_inr=1500000, rate=84.5, approved=False):
    return {
        "certificateType": "tourist_visa",
        "caDetails": {
            "caName": "CA Alpha",
            "capacity": "individual",
            "membershipNumber": "123456",
            "firmName": "Alpha & Co",
            "firmRegistrationNumber": "",
            "registeredAddress": "Hyderabad",
            "dateOfReport": "2026-12-04",
            "place": "Hyderabad",
            "udin": "26123456AAAA123456",
        },
        "currencyDetails": {
            "proposedCountryOfVisit": "United States",
            "currencyCode": "USD",
            "currencyName": "US Dollar",
            "currencySymbol": "$",
            "exchangeRateINR": rate,
        },
        "touristClientDetails": {
            "certificateType": "tourist_visa",
            "applicants": [
                {
                    "id": "a1",
                    "fullName": "Suresh Kumar",
                    "relationshipToInviter": "Father",
                    "passportNumber": passport,
                },
                {
                    "id": "a2",
                    "fullName": "Lakshmi Kumar",
                    "relationshipToInviter": "Mother",
                    "passportNumber": "M9988776",
                },
            ],
            "permanentAddress": "Visakhapatnam",
            "inviterName": "Aarav Kumar",
            "inviterGender": "male",
            "inviterForeignAddress": "Austin, TX",
            "purposeOfVisit": "tourist_visa",
            "inviterStatus": "employed",
        },
        "annexures": {
            "immovableProperties": [{"id": "p1", "amountINR": 6000000, "ownershipPercentage": 100}],
            "bankBalances": [{"id": "b1", "amountINR": bank_inr, "ownershipPercentage": 100}],
            "annualIncomes": [{"id": "i1", "amountINR": 1200000}],
            "educationLoans": [],
            "familySavings": [{"id": "s1", "amountINR": 3500000, "ownershipPercentage": 100}],
        },
        "reviewDecision": {
            "status": "approved" if approved else "pending",
            "reviewedBy": "CA Alpha" if approved else "",
            "notes": "",
            "checklistConfirmed": approved,
            "statutoryWordingConfirmed": approved,
        },
    }


def test_correction_versioning_issues_approval_invalidation_and_isolation():
    app, active_user, user_a, user_b = _make_test_app()
    client = TestClient(app)

    # 1. Create initial certificate (v1)
    put_res = client.put(
        "/api/certificates/cert-corr-1",
        json={
            "clientId": "cli-1",
            "title": "Suresh Kumar — Tourist Visa",
            "certificateType": "tourist_visa",
            "status": "data_complete",
            "totalAssetsINR": 11000000,
            "totalAssetsFC": 130177.51,
            "currencyCode": "USD",
            "currencySymbol": "$",
            "snapshot": _sample_snapshot(),
        },
    )
    assert put_res.status_code == 200

    # 2. Approve explicitly -> status becomes approved
    app_res = client.post(
        "/api/certificates/cert-corr-1/approve",
        json={
            "reviewedBy": "CA Alpha",
            "notes": "Verified",
            "checklistConfirmed": True,
            "statutoryWordingStatus": "confirmed",
            "statutoryWordingConfirmed": True,
            "roundingPolicyConfirmed": True,
            "fxDateConfirmed": True,
            "documentWaiverAuthorized": True,
            "documentWaiverReason": "Originals verified in CA office",
        },
    )
    assert app_res.status_code == 200
    assert app_res.json()["certificate"]["status"] == "approved"

    # 3. Request correction + log issue -> status returns to correction_required and approval is invalidated
    req_res = client.post(
        "/api/certificates/cert-corr-1/corrections/request",
        json={
            "reason": "Passport number and bank balance need correction",
            "issue": {
                "title": "Incorrect applicant passport number",
                "description": "Update passport for Suresh Kumar",
                "affectedSection": "applicant_details",
                "severity": "high",
            },
        },
    )
    assert req_res.status_code == 200
    assert req_res.json()["certificate"]["status"] == "correction_required"
    issue_id = req_res.json()["issue"]["id"]

    # Cannot approve or finalize while open issue remains
    blocked_approve = client.post(
        "/api/certificates/cert-corr-1/approve",
        json={
            "reviewedBy": "CA Alpha",
            "notes": "Try premature approve",
            "checklistConfirmed": True,
            "statutoryWordingConfirmed": True,
        },
    )
    assert blocked_approve.status_code == 400

    # 4. Save correction v2 with updated passport, bank balance, FX rate & resolve issue
    save_res = client.post(
        "/api/certificates/cert-corr-1/corrections/save",
        json={
            "title": "Suresh Kumar — Tourist Visa",
            "certificateType": "tourist_visa",
            "currencyCode": "USD",
            "currencySymbol": "$",
            "correctionReason": "Corrected passport number, bank balance, and FX rate",
            "snapshot": _sample_snapshot(passport="P7654321", bank_inr=2000000, rate=85.0, approved=True),
            "resolvedIssueIds": [issue_id],
        },
    )
    assert save_res.status_code == 200
    save_body = save_res.json()
    assert save_body["version"]["versionNo"] == 2
    assert save_body["approvalInvalidated"] is True
    assert save_body["certificate"]["status"] == "pending_ca_review"
    assert Decimal(str(save_body["certificate"]["totalAssetsINR"])) == Decimal("11500000.0")
    changed_fields = {c["field"] for c in save_body["changedFields"]}
    assert "touristClientDetails.applicants" in changed_fields
    assert "annexures.bankBalances" in changed_fields
    assert "currencyDetails.exchangeRateINR" in changed_fields

    # 5. Verify v1 remains preserved and comparable with v2
    vers_res = client.get("/api/certificates/cert-corr-1/versions")
    assert vers_res.status_code == 200
    assert len(vers_res.json()["versions"]) == 2

    v1_res = client.get("/api/certificates/cert-corr-1/versions/1")
    assert v1_res.status_code == 200
    assert v1_res.json()["version"]["snapshot"]["touristClientDetails"]["applicants"][0]["passportNumber"] == "P1234567"

    cmp_res = client.get("/api/certificates/cert-corr-1/versions/compare?from_version=1&to_version=2")
    assert cmp_res.status_code == 200
    assert len(cmp_res.json()["changedFields"]) >= 3

    # 6. Re-approve and finalize -> status becomes exported
    reapprove = client.post(
        "/api/certificates/cert-corr-1/approve",
        json={
            "reviewedBy": "CA Alpha",
            "notes": "Re-approved after v2 correction",
            "checklistConfirmed": True,
            "statutoryWordingStatus": "confirmed",
            "statutoryWordingConfirmed": True,
            "roundingPolicyConfirmed": True,
            "fxDateConfirmed": True,
            "documentWaiverAuthorized": True,
            "documentWaiverReason": "Originals verified in CA office",
        },
    )
    assert reapprove.status_code == 200
    assert reapprove.json()["certificate"]["status"] == "approved"

    fin_res = client.post(
        "/api/certificates/cert-corr-1/finalize",
        json={"udin": "26123456AAAA123456"},
    )
    assert fin_res.status_code == 200
    assert fin_res.json()["certificate"]["status"] == "exported"

    # 7. Cross-tenant isolation: User B cannot access User A's versions, issues, or corrections
    active_user["current"] = user_b
    assert client.get("/api/certificates/cert-corr-1/versions").status_code == 404
    assert client.get("/api/certificates/cert-corr-1/issues").status_code == 404
    assert (
        client.post(
            "/api/certificates/cert-corr-1/corrections/request",
            json={"reason": "Unauthorized"},
        ).status_code
        == 404
    )
    assert (
        client.post(
            "/api/certificates/cert-corr-1/approve",
            json={
                "reviewedBy": "CA Beta",
                "notes": "Unauthorized",
                "checklistConfirmed": True,
                "statutoryWordingConfirmed": True,
            },
        ).status_code
        == 404
    )


def test_backend_rounding_discrepancy_consistency_and_approval_gate():
    app, active_user, _user_a, _user_b = _make_test_app()
    client = TestClient(app)

    # Exact $71,005.92 + $17,751.48 + $41,420.12 = $130,177.52 vs $130,177.51 aggregate
    eval_res = client.post(
        "/api/calculations/evaluate",
        json={
            "exchangeRateINR": 84.5,
            "educationLoanAvailed": False,
            "annexures": {
                "immovableProperties": [{"id": "p1", "amountINR": 6000000, "ownershipPercentage": 100}],
                "bankBalances": [{"id": "b1", "amountINR": 1500000, "ownershipPercentage": 100}],
                "annualIncomes": [{"id": "i1", "amountINR": 1200000}],
                "educationLoans": [],
                "familySavings": [{"id": "s1", "amountINR": 3500000, "ownershipPercentage": 100}],
            },
        },
    )
    assert eval_res.status_code == 200
    data = eval_res.json()
    assert data["totalAssetsINR"] == 11000000.0
    assert data["totalAssetsFC"] == 130177.51
    assert data["displayedRowsSumFC"] == 130177.52
    assert data["convertedAggregateFC"] == 130177.51
    assert data["hasRoundingDiscrepancy"] is True
    assert data["roundingDiscrepancyDeltaFC"] == 0.01
    assert data["annualIncomeINR"] == 1200000.0

    # Save certificate with the $0.01 discrepancy
    put_res = client.put(
        "/api/certificates/cert-round-1",
        json={
            "clientId": "cli-round-1",
            "title": "Rounding Test Cert",
            "certificateType": "tourist_visa",
            "status": "data_complete",
            "totalAssetsINR": 11000000,
            "totalAssetsFC": 130177.51,
            "currencyCode": "USD",
            "currencySymbol": "$",
            "snapshot": _sample_snapshot(bank_inr=1500000, rate=84.5),
        },
    )
    assert put_res.status_code == 200

    # Approval blocked when roundingPolicyConfirmed is False
    blocked = client.post(
        "/api/certificates/cert-round-1/approve",
        json={
            "reviewedBy": "CA Alpha",
            "notes": "Approve without rounding confirmation",
            "checklistConfirmed": True,
            "statutoryWordingStatus": "confirmed",
            "statutoryWordingConfirmed": True,
            "roundingPolicyConfirmed": False,
            "fxDateConfirmed": True,
            "documentWaiverAuthorized": True,
            "documentWaiverReason": "Originals verified in CA office",
        },
    )
    assert blocked.status_code == 400
    assert "UNRES-ROUND-001" in blocked.json()["detail"]

    # Approval succeeds when CA explicitly confirms Approach B rounding policy
    ok = client.post(
        "/api/certificates/cert-round-1/approve",
        json={
            "reviewedBy": "CA Alpha",
            "notes": "Approach B confirmed",
            "checklistConfirmed": True,
            "statutoryWordingStatus": "confirmed",
            "statutoryWordingConfirmed": True,
            "roundingPolicyConfirmed": True,
            "fxDateConfirmed": True,
            "documentWaiverAuthorized": True,
            "documentWaiverReason": "Originals verified in CA office",
        },
    )
    assert ok.status_code == 200
    assert ok.json()["certificate"]["status"] == "approved"


def test_export_eligibility_gate_client_cascade_and_multi_cert_isolation():
    app, active_user, user_a, user_b = _make_test_app()
    client = TestClient(app)

    # Create two isolated certificates under two clients
    for cid, cert_id, bank_amt in [
        ("cli-iso-1", "cert-1fc1e7f9", 1500000),
        ("cli-iso-2", "cert-17c9dd08", 2500000),
    ]:
        res = client.put(
            f"/api/certificates/{cert_id}",
            json={
                "clientId": cid,
                "title": f"Cert {cert_id}",
                "certificateType": "tourist_visa",
                "status": "generated",
                "totalAssetsINR": 9500000 + bank_amt,
                "totalAssetsFC": 112000,
                "currencyCode": "USD",
                "currencySymbol": "$",
                "snapshot": _sample_snapshot(bank_inr=bank_amt, rate=84.5),
            },
        )
        assert res.status_code == 200
        assert res.json()["status"] == "generated"

    # Export eligibility returns mandatory blockers and syntax-only UDIN mode when unapproved
    gate_res = client.post(
        "/api/certificates/cert-1fc1e7f9/export-eligibility",
        json={"udin": "26123456AAAA123456"},
    )
    assert gate_res.status_code == 200
    gate = gate_res.json()
    assert gate["allowed"] is False
    assert gate["udinVerificationMode"] == "syntax_only"
    assert gate["caApproved"] is False
    blocker_codes = {b["code"] for b in gate["mandatoryBlockers"]}
    assert "CERT_NOT_CA_APPROVED" in blocker_codes
    assert "UNRES-NOTE-001" in blocker_codes
    assert "MISSING_SUPPORTING_DOCUMENTS" in blocker_codes

    # Multi-cert isolation: cert-1fc1e7f9 and cert-17c9dd08 keep distinct snapshots and clientIds
    c1 = client.get("/api/certificates/cert-1fc1e7f9").json()["certificate"]
    c2 = client.get("/api/certificates/cert-17c9dd08").json()["certificate"]
    assert c1["clientId"] == "cli-iso-1"
    assert c2["clientId"] == "cli-iso-2"
    assert c1["snapshot"]["annexures"]["bankBalances"][0]["amountINR"] == 1500000
    assert c2["snapshot"]["annexures"]["bankBalances"][0]["amountINR"] == 2500000

    # Cross-tenant check returns 404
    active_user["current"] = user_b
    assert client.post("/api/certificates/cert-1fc1e7f9/export-eligibility", json={"udin": ""}).status_code == 404

    # Deleting client cli-iso-1 cascades cleanly without ORM loading snapshots
    active_user["current"] = user_a
    del_res = client.delete("/api/clients/cli-iso-1")
    assert del_res.status_code == 200
    assert client.get("/api/certificates/cert-1fc1e7f9").status_code == 404
    assert client.get("/api/certificates/cert-17c9dd08").status_code == 200


def test_end_to_end_authoritative_approval_lifecycle_and_blockers():
    app, active_user, user_a, user_b = _make_test_app()
    client = TestClient(app)

    snap = _sample_snapshot(bank_inr=1500000, rate=84.5)
    snap["caDetails"] = {"dateOfReport": "2026-12-01", "udin": ""}
    snap["exchangeRateMeta"] = {"effectiveDate": "2026-12-02", "source": "RBI"}

    put_res = client.put(
        "/api/certificates/cert-17c9dd08",
        json={
            "clientId": "cli-17c9",
            "title": "Aarav Kumar — Tourist Visa",
            "certificateType": "tourist_visa",
            "status": "generated",
            "totalAssetsINR": 11000000,
            "totalAssetsFC": 130177.51,
            "currencyCode": "USD",
            "currencySymbol": "$",
            "snapshot": snap,
        },
    )
    assert put_res.status_code == 200

    # 1. Authoritative GET /approval-eligibility returns blockers for missing docs, wording, rounding, FX date
    eval_res = client.get("/api/certificates/cert-17c9dd08/approval-eligibility")
    assert eval_res.status_code == 200
    eval_data = eval_res.json()
    assert eval_data["eligible"] is False
    assert eval_data["current_status"] == "generated"
    blocker_codes = {b["code"] for b in eval_data["blockers"]}
    assert "MISSING_SUPPORTING_DOCUMENTS" in blocker_codes
    assert "UNRES-NOTE-001" in blocker_codes
    assert "UNRES-ROUND-001" in blocker_codes
    assert "FX_DATE_AFTER_REPORT_DATE" in blocker_codes
    assert eval_data["rounding_summary"]["provisional_total_fc"] == 130177.51
    assert eval_data["rounding_summary"]["confirmed_total_fc"] is None

    # 2. Confirmation checkbox alone cannot override missing documents -> 400 & status unchanged
    bad_docs = client.post(
        "/api/certificates/cert-17c9dd08/approve",
        json={
            "reviewedBy": "CA. Nitesh",
            "notes": "Trying without doc waiver",
            "checklistConfirmed": True,
            "statutoryWordingStatus": "confirmed",
            "statutoryWordingConfirmed": True,
            "roundingPolicyConfirmed": True,
            "fxDateConfirmed": True,
            "documentWaiverAuthorized": False,
            "documentWaiverReason": "",
        },
    )
    assert bad_docs.status_code == 400
    assert any(b["code"] == "MISSING_SUPPORTING_DOCUMENTS" for b in bad_docs.json()["blockers"])
    assert client.get("/api/certificates/cert-17c9dd08").json()["certificate"]["status"] == "generated"

    # 3. Pending statutory wording ('changes_pending') blocks approval -> 400
    bad_wording = client.post(
        "/api/certificates/cert-17c9dd08/approve",
        json={
            "reviewedBy": "CA. Nitesh",
            "notes": "Wording still pending",
            "checklistConfirmed": True,
            "statutoryWordingStatus": "changes_pending",
            "statutoryWordingConfirmed": True,
            "roundingPolicyConfirmed": True,
            "fxDateConfirmed": True,
            "documentWaiverAuthorized": True,
            "documentWaiverReason": "Physical originals verified",
        },
    )
    assert bad_wording.status_code == 400
    assert any(b["code"] == "UNRES-NOTE-001" for b in bad_wording.json()["blockers"])

    # 4. Unconfirmed future FX date (2026-12-02 > 2026-12-01) blocks approval & never mutates dates -> 400
    bad_fx = client.post(
        "/api/certificates/cert-17c9dd08/approve",
        json={
            "reviewedBy": "CA. Nitesh",
            "notes": "FX not confirmed",
            "checklistConfirmed": True,
            "statutoryWordingStatus": "confirmed",
            "statutoryWordingConfirmed": True,
            "roundingPolicyConfirmed": True,
            "fxDateConfirmed": False,
            "documentWaiverAuthorized": True,
            "documentWaiverReason": "Physical originals verified",
        },
    )
    assert bad_fx.status_code == 400
    assert any(b["code"] == "FX_DATE_AFTER_REPORT_DATE" for b in bad_fx.json()["blockers"])

    # 5. Valid explicit CA approval succeeds transactionally and clears persisted blockers
    ok_res = client.post(
        "/api/certificates/cert-17c9dd08/approve",
        json={
            "reviewedBy": "CA. Nitesh",
            "notes": "All checks verified",
            "checklistConfirmed": True,
            "statutoryWordingStatus": "confirmed",
            "statutoryWordingConfirmed": True,
            "roundingPolicyConfirmed": True,
            "fxDateConfirmed": True,
            "documentWaiverAuthorized": True,
            "documentWaiverReason": "Physical originals verified",
        },
    )
    assert ok_res.status_code == 200
    ok_body = ok_res.json()
    assert ok_body["certificate"]["status"] == "approved"
    assert ok_body["eligibility"]["rounding_summary"]["confirmed_total_fc"] == 130177.51
    assert ok_body["certificate"]["snapshot"]["caDetails"]["dateOfReport"] == "2026-12-01"
    assert ok_body["certificate"]["snapshot"]["exchangeRateMeta"]["effectiveDate"] == "2026-12-02"

    # 6. Repeated approval returns 409 and does NOT create duplicate CA_APPROVE audit events
    dup_res = client.post(
        "/api/certificates/cert-17c9dd08/approve",
        json={
            "reviewedBy": "CA. Nitesh",
            "notes": "Duplicate click",
            "checklistConfirmed": True,
            "statutoryWordingStatus": "confirmed",
            "statutoryWordingConfirmed": True,
            "roundingPolicyConfirmed": True,
            "fxDateConfirmed": True,
            "documentWaiverAuthorized": True,
            "documentWaiverReason": "Physical originals verified",
        },
    )
    assert dup_res.status_code == 409
    audit_rows = client.get("/api/workspace").json()["auditTrail"]
    ca_approve_events = [a for a in audit_rows if a["action"] == "CA_APPROVE" and a["entityId"] == "cert-17c9dd08"]
    assert len(ca_approve_events) == 1

    # 7. Final export remains separately gated by UDIN
    no_udin_gate = client.post("/api/certificates/cert-17c9dd08/export-eligibility", json={"udin": ""}).json()
    assert no_udin_gate["allowed"] is False

    fin_res = client.post("/api/certificates/cert-17c9dd08/finalize", json={"udin": "26123456AAAA123456"})
    assert fin_res.status_code == 200
    assert fin_res.json()["certificate"]["status"] == "exported"

    # 8. Exported certificate cannot be approved again (409) or overwritten via PUT (409)
    re_approve_exported = client.post(
        "/api/certificates/cert-17c9dd08/approve",
        json={
            "reviewedBy": "CA. Nitesh",
            "notes": "Attempt on exported",
            "checklistConfirmed": True,
            "statutoryWordingStatus": "confirmed",
            "statutoryWordingConfirmed": True,
            "roundingPolicyConfirmed": True,
            "fxDateConfirmed": True,
            "documentWaiverAuthorized": True,
            "documentWaiverReason": "Physical originals verified",
        },
    )
    assert re_approve_exported.status_code == 409

    # 9. Cross-tenant isolation -> 404
    active_user["current"] = user_b
    assert client.get("/api/certificates/cert-17c9dd08/approval-eligibility").status_code == 404


def test_review_notes_persistence_refresh_and_waiver_rules():
    app, active_user, user_a, user_b = _make_test_app()
    client = TestClient(app)

    snap = _sample_snapshot(bank_inr=1500000, rate=84.5)
    snap["caDetails"] = {"caName": "CA. Profile Name", "dateOfReport": "2026-12-07", "udin": ""}
    snap["exchangeRateMeta"] = {"effectiveDate": "2026-12-07", "source": "RBI"}

    put_res = client.put(
        "/api/certificates/cert-14b5d4cd",
        json={
            "clientId": "cli-14b5",
            "title": "Venkata Suresh Rao — Tourist Visa",
            "certificateType": "tourist_visa",
            "status": "data_complete",
            "totalAssetsINR": 11000000,
            "totalAssetsFC": 130177.51,
            "currencyCode": "USD",
            "currencySymbol": "$",
            "snapshot": snap,
        },
    )
    assert put_res.status_code == 200

    # 1. Before saving review notes, caDetails.caName does NOT satisfy REVIEWER_NAME_REQUIRED
    initial_eval = client.get("/api/certificates/cert-14b5d4cd/approval-eligibility").json()
    initial_codes = {b["code"] for b in initial_eval["blockers"]}
    assert "REVIEWER_NAME_REQUIRED" in initial_codes
    assert "CHECKLIST_UNCONFIRMED" in initial_codes
    assert "MISSING_SUPPORTING_DOCUMENTS" in initial_codes
    assert "UNRES-NOTE-001" in initial_codes
    assert "UNRES-ROUND-001" in initial_codes

    # 2. Save review notes with populated reviewer name, checklist, wording, and rounding (without doc waiver)
    save_notes = client.post(
        "/api/certificates/cert-14b5d4cd/review-notes",
        json={
            "reviewedBy": "CA. Nitesh Tiwari",
            "notes": "Verified calculations and rounding",
            "checklistConfirmed": True,
            "statutoryWordingStatus": "confirmed",
            "statutoryWordingConfirmed": True,
            "roundingPolicyConfirmed": True,
            "fxDateConfirmed": False,
            "documentWaiverAuthorized": False,
            "documentWaiverReason": "",
        },
    )
    assert save_notes.status_code == 200
    body = save_notes.json()
    assert body["certificate"]["status"] == "data_complete"
    elig = body["eligibility"]
    assert elig["required_confirmations"]["checklistConfirmed"] is True
    assert elig["required_confirmations"]["statutoryWordingConfirmed"] is True
    assert elig["required_confirmations"]["roundingPolicyConfirmed"] is True
    remaining_codes = {b["code"] for b in elig["blockers"]}
    assert "REVIEWER_NAME_REQUIRED" not in remaining_codes
    assert "CHECKLIST_UNCONFIRMED" not in remaining_codes
    assert "UNRES-NOTE-001" not in remaining_codes
    assert "UNRES-ROUND-001" not in remaining_codes
    # Missing documents MUST remain a blocker!
    assert "MISSING_SUPPORTING_DOCUMENTS" in remaining_codes

    # 3. Simulated page refresh: re-fetching certificate & approval-eligibility preserves saved state
    refetched_cert = client.get("/api/certificates/cert-14b5d4cd").json()["certificate"]
    assert refetched_cert["snapshot"]["reviewDecision"]["reviewedBy"] == "CA. Nitesh Tiwari"
    assert refetched_cert["snapshot"]["reviewDecision"]["checklistConfirmed"] is True
    refetched_eval = client.get("/api/certificates/cert-14b5d4cd/approval-eligibility").json()
    assert refetched_eval["persisted_review_decision"]["reviewedBy"] == "CA. Nitesh Tiwari"
    assert refetched_eval["required_confirmations"]["checklistConfirmed"] is True

    # 4. Empty reviewer name or short waiver reason is rejected by /approve
    empty_reviewer = client.post(
        "/api/certificates/cert-14b5d4cd/approve",
        json={
            "reviewedBy": "   ",
            "notes": "Empty name",
            "checklistConfirmed": True,
            "statutoryWordingStatus": "confirmed",
            "statutoryWordingConfirmed": True,
            "roundingPolicyConfirmed": True,
            "fxDateConfirmed": False,
            "documentWaiverAuthorized": True,
            "documentWaiverReason": "Originals verified",
        },
    )
    assert empty_reviewer.status_code == 400
    assert any(b["code"] == "REVIEWER_NAME_REQUIRED" for b in empty_reviewer.json()["blockers"])

    short_waiver = client.post(
        "/api/certificates/cert-14b5d4cd/approve",
        json={
            "reviewedBy": "CA. Nitesh Tiwari",
            "notes": "Short waiver reason",
            "checklistConfirmed": True,
            "statutoryWordingStatus": "confirmed",
            "statutoryWordingConfirmed": True,
            "roundingPolicyConfirmed": True,
            "fxDateConfirmed": False,
            "documentWaiverAuthorized": True,
            "documentWaiverReason": "ok",
        },
    )
    assert short_waiver.status_code == 400
    assert any(b["code"] == "MISSING_SUPPORTING_DOCUMENTS" for b in short_waiver.json()["blockers"])

    # 5. Another tenant cannot modify review notes or approve -> 404
    active_user["current"] = user_b
    assert (
        client.post(
            "/api/certificates/cert-14b5d4cd/review-notes",
            json={"reviewedBy": "Attacker", "notes": "Hijack"},
        ).status_code
        == 404
    )


def test_evidence_attachment_validation_reload_and_verification_separation(monkeypatch):
    from app.documents import router as docs_router

    class _FakeS3:
        bucket = "unit-test-bucket"
        encryption_mode = "AES256"

        def __init__(self, _settings):
            pass

        def create_presigned_upload_url(self, s3_key: str, mime_type: str):
            return {
                "uploadUrl": f"https://s3.local/{s3_key}",
                "expiresInSeconds": 300,
                "requiredHeaders": {"Content-Type": mime_type},
            }

        def verify_object_details(self, _s3_key: str):
            return {"content_length": 28436, "server_side_encryption": "AES256"}

        def delete_object(self, _s3_key: str):
            return {"s3Deleted": True}

    monkeypatch.setattr(docs_router, "S3PrivateStorageService", _FakeS3)

    app, active_user, user_a, user_b = _make_test_app()
    client = TestClient(app)

    put_res = client.put(
        "/api/certificates/cert-4ac8c53f",
        json={
            "clientId": "client-f3d2378c",
            "title": "JALUMURI PADMAJA — Student Financial Capacity",
            "certificateType": "student_visa",
            "status": "data_complete",
            "totalAssetsINR": 11000000,
            "totalAssetsFC": 130177.51,
            "currencyCode": "GBP",
            "currencySymbol": "£",
            "snapshot": _sample_snapshot(bank_inr=1500000, rate=108.2),
        },
    )
    assert put_res.status_code == 200

    # 1. Invalid certificate reference -> 404
    bad_cert = client.post(
        "/api/documents/presign-upload",
        json={
            "certificateId": "cert-nonexistent",
            "annexureKey": "immovableProperties",
            "annexureRowId": "p1",
            "documentCategory": "property_document",
            "fileName": "propertyevidence.pdf",
            "mimeType": "application/pdf",
            "fileSizeBytes": 28436,
        },
    )
    assert bad_cert.status_code == 404

    # 2. Invalid financial entry reference -> 400
    bad_entry = client.post(
        "/api/documents/presign-upload",
        json={
            "certificateId": "cert-4ac8c53f",
            "annexureKey": "immovableProperties",
            "annexureRowId": "nonexistent-row-id",
            "documentCategory": "property_document",
            "fileName": "propertyevidence.pdf",
            "mimeType": "application/pdf",
            "fileSizeBytes": 28436,
        },
    )
    assert bad_entry.status_code == 400
    assert "financial entry" in bad_entry.json()["detail"].lower()

    # 3. Valid presign creates unconfirmed record (hidden from Evidence Register until confirmed)
    presign_res = client.post(
        "/api/documents/presign-upload",
        json={
            "certificateId": "cert-4ac8c53f",
            "annexureKey": "immovableProperties",
            "annexureRowId": "p1",
            "documentCategory": "property_document",
            "fileName": "propertyevidence.pdf",
            "mimeType": "application/pdf",
            "fileSizeBytes": 28436,
        },
    )
    assert presign_res.status_code == 201
    doc_id = presign_res.json()["document"]["id"]
    assert presign_res.json()["document"]["verificationStatus"] == "pending_verification"
    assert client.get("/api/documents?certificateId=cert-4ac8c53f").json()["documents"] == []

    # 4. Confirm upload -> appears in Evidence Register & Workspace reload, still pending_verification (not auto-verified)
    confirm_res = client.post(f"/api/documents/{doc_id}/confirm")
    assert confirm_res.status_code == 200
    assert confirm_res.json()["document"]["verificationStatus"] == "pending_verification"
    assert confirm_res.json()["document"]["hasBinaryBlob"] is True

    reloaded_docs = client.get("/api/documents?certificateId=cert-4ac8c53f").json()["documents"]
    assert len(reloaded_docs) == 1
    assert reloaded_docs[0]["id"] == doc_id
    assert reloaded_docs[0]["verificationStatus"] == "pending_verification"

    # 5. Invalid verification status rejected (422)
    bad_status = client.patch(
        f"/api/documents/{doc_id}/verification",
        json={"verificationStatus": "auto_approved", "caRemarks": ""},
    )
    assert bad_status.status_code == 422

    # 6. CAProfile authorization required for 'verified' (403 without profile, 200 with profile)
    unauth_verify = client.patch(
        f"/api/documents/{doc_id}/verification",
        json={"verificationStatus": "verified", "caRemarks": "Original sale deed checked"},
    )
    assert unauth_verify.status_code == 403

    ca_prof_res = client.put(
        "/api/ca-profile",
        json={
            "caName": "CA. Alpha Partner",
            "membershipNumber": "123456",
            "firmName": "Alpha & Co.",
            "registeredAddress": "Hyderabad",
        },
    )
    assert ca_prof_res.status_code == 200

    verify_res = client.patch(
        f"/api/documents/{doc_id}/verification",
        json={"verificationStatus": "verified", "caRemarks": "Original sale deed checked"},
    )
    assert verify_res.status_code == 200
    assert verify_res.json()["document"]["verificationStatus"] == "verified"

    # 7. Cross-tenant isolation -> 404
    active_user["current"] = user_b
    assert client.patch(
        f"/api/documents/{doc_id}/verification",
        json={"verificationStatus": "rejected", "caRemarks": "Unauthorized"},
    ).status_code == 404


def test_phase1_strict_entry_matching_duplicates_statuses_and_audit_split(monkeypatch):
    from app.documents import router as docs_router

    class _FakeS3:
        bucket = "unit-test-bucket"
        encryption_mode = "AES256"

        def __init__(self, _settings):
            pass

        def create_presigned_upload_url(self, s3_key: str, mime_type: str):
            return {
                "uploadUrl": f"https://s3.local/{s3_key}",
                "expiresInSeconds": 300,
                "requiredHeaders": {"Content-Type": mime_type},
            }

        def verify_object_details(self, _s3_key: str):
            return {"content_length": 15000, "server_side_encryption": "AES256"}

        def delete_object(self, _s3_key: str):
            return {"s3Deleted": True}

    monkeypatch.setattr(docs_router, "S3PrivateStorageService", _FakeS3)

    app, active_user, user_a, _user_b = _make_test_app()
    client = TestClient(app)

    # Setup CAProfile for authorized verification checks
    assert (
        client.put(
            "/api/ca-profile",
            json={"caName": "CA. Strict Reviewer", "membershipNumber": "654321"},
        ).status_code
        == 200
    )

    # Certificate with TWO bank rows (b1 savings, b2 fixed deposit) + 1 property (p1)
    snap = _sample_snapshot(bank_inr=1500000, rate=84.5)
    snap["annexures"]["bankBalances"] = [
        {"id": "b1", "accountType": "savings_account", "bankName": "SBI", "amountINR": 1000000, "ownershipPercentage": 100},
        {"id": "b2", "accountType": "fixed_deposit", "bankName": "HDFC FD", "amountINR": 500000, "ownershipPercentage": 100},
    ]
    assert (
        client.put(
            "/api/certificates/cert-phase1",
            json={
                "clientId": "cli-phase1",
                "title": "Phase 1 Cert",
                "certificateType": "tourist_visa",
                "status": "data_complete",
                "totalAssetsINR": 11000000,
                "totalAssetsFC": 130177.51,
                "currencyCode": "USD",
                "currencySymbol": "$",
                "snapshot": snap,
            },
        ).status_code
        == 200
    )

    # 1. Cross-annexure row ID rejected (b1 is in bankBalances, NOT immovableProperties) -> 400
    cross_annex = client.post(
        "/api/documents/presign-upload",
        json={
            "certificateId": "cert-phase1",
            "annexureKey": "immovableProperties",
            "annexureRowId": "b1",
            "documentCategory": "property_document",
            "fileName": "wrong_annex.pdf",
            "mimeType": "application/pdf",
            "fileSizeBytes": 15000,
        },
    )
    assert cross_annex.status_code == 400

    # 2. Presign on b1 (unconfirmed) -> attempting to mark verified before confirm rejected (400)
    p1 = client.post(
        "/api/documents/presign-upload",
        json={
            "certificateId": "cert-phase1",
            "annexureKey": "bankBalances",
            "annexureRowId": "b1",
            "documentCategory": "bank_statement",
            "fileName": "sbi_stmt.pdf",
            "mimeType": "application/pdf",
            "fileSizeBytes": 15000,
        },
    )
    assert p1.status_code == 201
    doc_b1 = p1.json()["document"]["id"]
    assert (
        client.patch(
            f"/api/documents/{doc_b1}/verification",
            json={"verificationStatus": "verified", "caRemarks": "Premature"},
        ).status_code
        == 400
    )

    # 3. Confirm b1 -> duplicate upload on same entry returns 409 Conflict
    assert client.post(f"/api/documents/{doc_b1}/confirm").status_code == 200
    dup = client.post(
        "/api/documents/presign-upload",
        json={
            "certificateId": "cert-phase1",
            "annexureKey": "bankBalances",
            "annexureRowId": "b1",
            "documentCategory": "bank_statement",
            "fileName": "sbi_stmt.pdf",
            "mimeType": "application/pdf",
            "fileSizeBytes": 15000,
        },
    )
    assert dup.status_code == 409

    # 4. Strict entry matching in /approval-eligibility: b1 is pending_verification, b2 is STILL evidence_missing!
    elig = client.get("/api/certificates/cert-phase1/approval-eligibility").json()
    by_row = {e["rowId"]: e for e in elig["supporting_documents"]}
    assert by_row["b1"]["evidenceStatus"] == "pending_verification"
    assert len(by_row["b1"]["linkedDocuments"]) == 1
    assert by_row["b1"]["defaultCategory"] == "bank_statement"
    assert by_row["b2"]["evidenceStatus"] == "evidence_missing"
    assert len(by_row["b2"]["linkedDocuments"]) == 0
    assert by_row["b2"]["defaultCategory"] == "fd_statement"
    assert "FD Certificate" in by_row["b2"]["requiredEvidenceLabel"]

    # 5. Rejecting b1's document does NOT satisfy missing-evidence gate (evidenceStatus == 'rejected', missing_count increases)
    assert (
        client.patch(
            f"/api/documents/{doc_b1}/verification",
            json={"verificationStatus": "rejected", "caRemarks": "Statement blurry"},
        ).status_code
        == 200
    )
    elig_rej = client.get("/api/certificates/cert-phase1/approval-eligibility").json()
    by_row_rej = {e["rowId"]: e for e in elig_rej["supporting_documents"]}
    assert by_row_rej["b1"]["evidenceStatus"] == "rejected"
    assert elig_rej["missing_document_count"] == elig["missing_document_count"] + 1

    # 6. Verify b1, then edit remarks only, then send no-op -> check accurate audit split (no duplicate VERIFY_EVIDENCE!)
    assert (
        client.patch(
            f"/api/documents/{doc_b1}/verification",
            json={"verificationStatus": "verified", "caRemarks": "Clear copy verified"},
        ).status_code
        == 200
    )
    assert (
        client.patch(
            f"/api/documents/{doc_b1}/verification",
            json={"verificationStatus": "verified", "caRemarks": "Clear copy verified — updated note"},
        ).status_code
        == 200
    )
    # No-op (identical status + remarks) -> zero new audit row
    assert (
        client.patch(
            f"/api/documents/{doc_b1}/verification",
            json={"verificationStatus": "verified", "caRemarks": "Clear copy verified — updated note"},
        ).status_code
        == 200
    )

    audits = client.get("/api/workspace").json()["auditTrail"]
    doc_audits = [a for a in audits if a["entityId"] == doc_b1]
    verify_events = [a for a in doc_audits if a["action"] == "VERIFY_EVIDENCE"]
    remark_events = [a for a in doc_audits if a["action"] == "UPDATE_EVIDENCE_REMARKS"]
    assert len(verify_events) == 2  # pending->rejected and rejected->verified
    assert len(remark_events) == 1  # only the remarks-only update (no-op skipped!)

    elig_ver = client.get("/api/certificates/cert-phase1/approval-eligibility").json()
    by_row_ver = {e["rowId"]: e for e in elig_ver["supporting_documents"]}
    assert by_row_ver["b1"]["evidenceStatus"] == "verified"

    # 7. Deleting b1 reverts b1 back to evidence_missing
    assert client.delete(f"/api/documents/{doc_b1}").status_code == 200
    elig_del = client.get("/api/certificates/cert-phase1/approval-eligibility").json()
    by_row_del = {e["rowId"]: e for e in elig_del["supporting_documents"]}
    assert by_row_del["b1"]["evidenceStatus"] == "evidence_missing"
    assert len(by_row_del["b1"]["linkedDocuments"]) == 0

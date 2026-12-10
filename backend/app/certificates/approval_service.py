"""Authoritative server-side CA approval & export eligibility evaluator."""

from __future__ import annotations

from datetime import date
from decimal import Decimal
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.calculations.service import (
    aggregate_certificate_annexures,
    validate_icai_udin,
)
from app.db.models import (
    Certificate,
    CertificateCorrectionIssue,
    DocumentRecord,
)

VALID_LIFECYCLE_STATUSES = (
    "draft",
    "data_complete",
    "generated",
    "pending_ca_review",
    "correction_required",
    "approved",
    "exported",
)


def _parse_iso_date(raw: Any) -> date | None:
    if not raw or not isinstance(raw, str):
        return None
    text_val = raw.strip()[:10]
    try:
        return date.fromisoformat(text_val)
    except ValueError:
        return None


def _build_supporting_documents_status(
    annexures_payload: dict[str, Any],
    doc_rows: list[Any],
    waiver_authorized: bool,
    waiver_reason: str,
) -> tuple[list[dict[str, Any]], int, int]:
    """Classify each financial entry's supporting document status without silently waiving missing files."""
    docs_by_row: dict[str, list[Any]] = {}
    docs_by_annexure: dict[str, list[Any]] = {}
    for d in doc_rows:
        annex_key = d[0] if isinstance(d, tuple) else d.annexure_key
        row_id = d[1] if isinstance(d, tuple) else d.annexure_row_id
        ver_status = d[2] if isinstance(d, tuple) else d.verification_status
        rec = (annex_key, row_id, ver_status)
        if row_id:
            docs_by_row.setdefault(row_id, []).append(rec)
        docs_by_annexure.setdefault(annex_key, []).append(rec)

    section_map = [
        ("annexure_1", "Annexure I", "immovableProperties"),
        ("annexure_2", "Annexure II", "bankBalances"),
        ("annexure_3", "Annexure III", "annualIncomes"),
        ("annexure_5", "Annexure V", "familySavings"),
    ]

    entries: list[dict[str, Any]] = []
    missing_count = 0
    unreviewed_uploaded_count = 0
    has_valid_waiver = bool(waiver_authorized and len(waiver_reason.strip()) >= 5)

    for annex_key, annex_label, payload_key in section_map:
        rows = annexures_payload.get(payload_key) or []
        for idx, row in enumerate(rows):
            if not isinstance(row, dict):
                continue
            row_id = str(row.get("id") or f"{payload_key}-{idx + 1}")
            label = str(
                row.get("propertyType")
                or row.get("bankName")
                or row.get("earnedBy")
                or row.get("particulars")
                or row.get("category")
                or row_id
            )[:120]

            matched_docs = docs_by_row.get(row_id) or docs_by_annexure.get(annex_key) or []
            if any(d[2] == "verified" for d in matched_docs):
                doc_status = "reviewed_by_ca"
            elif len(matched_docs) > 0:
                doc_status = "uploaded_available"
                unreviewed_uploaded_count += 1
            elif has_valid_waiver:
                doc_status = "waived"
            else:
                doc_status = "missing"
                missing_count += 1

            entries.append(
                {
                    "annexureKey": annex_key,
                    "annexureLabel": annex_label,
                    "rowId": row_id,
                    "label": label,
                    "status": doc_status,
                    "documentCount": len(matched_docs),
                    "waiverReason": waiver_reason.strip() if doc_status == "waived" else "",
                }
            )

    return entries, missing_count, unreviewed_uploaded_count


def evaluate_certificate_approval_eligibility(
    cert: Certificate,
    db: Session,
    user_id: Any,
    candidate_review: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Single authoritative backend evaluator for CA approval prerequisites and allowed lifecycle actions."""
    snapshot = dict(cert.snapshot_json or {})
    annexures_payload = snapshot.get("annexures") if isinstance(snapshot.get("annexures"), dict) else {}
    student_details = snapshot.get("studentClientDetails") if isinstance(snapshot.get("studentClientDetails"), dict) else {}
    ca_details = snapshot.get("caDetails") if isinstance(snapshot.get("caDetails"), dict) else {}
    fx_meta = snapshot.get("exchangeRateMeta") if isinstance(snapshot.get("exchangeRateMeta"), dict) else {}

    persisted_review = (
        dict(snapshot.get("reviewDecision") or {})
        if isinstance(snapshot.get("reviewDecision"), dict)
        else {}
    )
    effective_review = dict(persisted_review)
    if candidate_review:
        effective_review.update(candidate_review)

    calc_summary = aggregate_certificate_annexures(
        annexures_payload=annexures_payload,
        exchange_rate_inr=cert.exchange_rate_inr,
        education_loan_availed=bool(student_details.get("educationLoanAvailed", False)),
    )

    doc_rows = [
        tuple(r)
        for r in db.execute(
            select(
                DocumentRecord.annexure_key,
                DocumentRecord.annexure_row_id,
                DocumentRecord.verification_status,
            ).where(
                DocumentRecord.user_id == user_id,
                DocumentRecord.certificate_id == cert.id,
                DocumentRecord.upload_confirmed_at.is_not(None),
            )
        ).all()
    ]

    waiver_authorized = bool(effective_review.get("documentWaiverAuthorized", False))
    waiver_reason = str(effective_review.get("documentWaiverReason") or "").strip()
    supporting_docs, missing_doc_count, unreviewed_uploaded_count = _build_supporting_documents_status(
        annexures_payload=annexures_payload,
        doc_rows=list(doc_rows),
        waiver_authorized=waiver_authorized,
        waiver_reason=waiver_reason,
    )

    open_issues_count = (
        db.scalar(
            select(func.count(CertificateCorrectionIssue.id)).where(
                CertificateCorrectionIssue.user_id == user_id,
                CertificateCorrectionIssue.certificate_id == cert.id,
                CertificateCorrectionIssue.status.in_(("open", "in_progress")),
            )
        )
        or 0
    )

    # Statutory wording 3-state tracking
    raw_wording_status = str(effective_review.get("statutoryWordingStatus") or "").strip().lower()
    if raw_wording_status not in ("not_reviewed", "changes_pending", "confirmed"):
        raw_wording_status = "confirmed" if effective_review.get("statutoryWordingConfirmed") is True else "changes_pending"
    statutory_confirmed = raw_wording_status == "confirmed" and bool(
        effective_review.get("statutoryWordingConfirmed", False)
    )

    # Rounding policy tracking (Approach B)
    has_rounding_discrepancy = bool(calc_summary["has_rounding_discrepancy"])
    rounding_confirmed = (
        True if not has_rounding_discrepancy else bool(effective_review.get("roundingPolicyConfirmed", False))
    )

    # FX date check (never mutates either date)
    report_date_str = str(ca_details.get("dateOfReport") or "").strip()
    fx_date_str = str(fx_meta.get("effectiveDate") or "").strip()
    report_dt = _parse_iso_date(report_date_str)
    fx_dt = _parse_iso_date(fx_date_str)
    is_future_fx = bool(report_dt and fx_dt and fx_dt > report_dt)
    fx_date_confirmed = (not is_future_fx) or bool(effective_review.get("fxDateConfirmed", False))
    fx_date_status = (
        "aligned"
        if not is_future_fx
        else ("future_fx_confirmed" if fx_date_confirmed else "future_fx_pending_confirmation")
    )

    checklist_confirmed = bool(effective_review.get("checklistConfirmed", False))
    reviewer_name = str(effective_review.get("reviewedBy") or "").strip()

    blockers: list[dict[str, str]] = []
    warnings: list[dict[str, str]] = []

    current_status = cert.status if cert.status in VALID_LIFECYCLE_STATUSES else "draft"

    if current_status == "exported":
        blockers.append(
            {
                "code": "ALREADY_EXPORTED",
                "category": "lifecycle",
                "message": "Certificate is already Exported (finalized) and cannot be approved again. Request a correction to open a new draft version.",
            }
        )
    elif current_status == "approved":
        blockers.append(
            {
                "code": "ALREADY_APPROVED",
                "category": "lifecycle",
                "message": "Certificate is already CA-approved. Proceed to PDF Export or Request Correction.",
            }
        )

    if cert.total_assets_inr <= Decimal("0"):
        blockers.append(
            {
                "code": "ZERO_NET_WORTH",
                "category": "calculation",
                "message": "Confirmed Net Worth (Annexures I + II + V) must be greater than zero.",
            }
        )

    if open_issues_count > 0:
        blockers.append(
            {
                "code": "OPEN_CORRECTION_ISSUES",
                "category": "corrections",
                "message": f"{open_issues_count} open correction issue(s) must be resolved before CA approval.",
            }
        )

    if not reviewer_name:
        blockers.append(
            {
                "code": "REVIEWER_NAME_REQUIRED",
                "category": "review",
                "message": "Reviewing Chartered Accountant name is required.",
            }
        )

    if not checklist_confirmed:
        blockers.append(
            {
                "code": "CHECKLIST_UNCONFIRMED",
                "category": "review",
                "message": "CA review checklist confirmation is required.",
            }
        )

    if missing_doc_count > 0:
        blockers.append(
            {
                "code": "MISSING_SUPPORTING_DOCUMENTS",
                "category": "documents",
                "message": (
                    f"{missing_doc_count} annexure entry/entries have missing supporting documents. "
                    "Upload & verify supporting evidence or record an explicit authorized CA waiver with reason."
                ),
            }
        )
    elif unreviewed_uploaded_count > 0:
        warnings.append(
            {
                "code": "UPLOADED_DOCS_PENDING_VERIFICATION",
                "category": "documents",
                "message": f"{unreviewed_uploaded_count} uploaded document(s) are available but not yet marked Verified by CA.",
            }
        )

    if not statutory_confirmed:
        blockers.append(
            {
                "code": "UNRES-NOTE-001",
                "category": "statutory_wording",
                "message": (
                    "Statutory wording adaptation (UNRES-NOTE-001 / UNRES-NOTE-002) is not confirmed by CA "
                    f"(current state: {raw_wording_status})."
                ),
            }
        )

    if has_rounding_discrepancy and not rounding_confirmed:
        blockers.append(
            {
                "code": "UNRES-ROUND-001",
                "category": "rounding",
                "message": (
                    f"Subtotal rounding discrepancy (UNRES-ROUND-001): displayed row sum "
                    f"{calc_summary['displayed_rows_sum_fc']} differs from aggregate "
                    f"{calc_summary['converted_aggregate_fc']} by {calc_summary['rounding_discrepancy_delta_fc']}. "
                    "Explicit CA confirmation of Approach B rounding policy is required."
                ),
            }
        )
    elif has_rounding_discrepancy and rounding_confirmed:
        warnings.append(
            {
                "code": "ROUNDING_POLICY_CONFIRMED",
                "category": "rounding",
                "message": (
                    f"Approach B rounding policy confirmed by CA for {calc_summary['rounding_discrepancy_delta_fc']} delta."
                ),
            }
        )

    if is_future_fx and not fx_date_confirmed:
        blockers.append(
            {
                "code": "FX_DATE_AFTER_REPORT_DATE",
                "category": "exchange_rate",
                "message": (
                    f"FX effective date ({fx_date_str}) is later than Certificate Report Date ({report_date_str}). "
                    "Explicit CA FX-date confirmation is required before approval (dates are never auto-modified)."
                ),
            }
        )
    elif is_future_fx and fx_date_confirmed:
        warnings.append(
            {
                "code": "FX_DATE_CONFIRMED",
                "category": "exchange_rate",
                "message": f"CA confirmed FX effective date ({fx_date_str}) vs Report Date ({report_date_str}).",
            }
        )

    if current_status == "exported":
        allowed_actions = ["view_certificate", "request_correction"]
    elif current_status == "approved":
        allowed_actions = ["view_certificate", "request_correction", "finalize_export"]
    else:
        allowed_actions = ["save_review_notes", "request_correction"]
        if len(blockers) == 0:
            allowed_actions.append("approve")

    return {
        "eligible": len(blockers) == 0 and current_status not in ("approved", "exported"),
        "current_status": current_status,
        "allowed_actions": allowed_actions,
        "blockers": blockers,
        "warnings": warnings,
        "required_confirmations": {
            "checklistConfirmed": checklist_confirmed,
            "statutoryWordingStatus": raw_wording_status,
            "statutoryWordingConfirmed": statutory_confirmed,
            "roundingPolicyConfirmed": rounding_confirmed,
            "roundingPolicy": "approach_b",
            "fxDateStatus": fx_date_status,
            "fxDateConfirmed": fx_date_confirmed,
            "documentWaiverAuthorized": waiver_authorized,
            "documentWaiverReason": waiver_reason,
        },
        "rounding_summary": {
            "has_discrepancy": has_rounding_discrepancy,
            "displayed_rows_sum_fc": float(calc_summary["displayed_rows_sum_fc"]),
            "converted_aggregate_fc": float(calc_summary["converted_aggregate_fc"]),
            "discrepancy_delta_fc": float(calc_summary["rounding_discrepancy_delta_fc"]),
            "provisional_total_fc": float(calc_summary["converted_aggregate_fc"]),
            "confirmed_total_fc": float(calc_summary["converted_aggregate_fc"]) if rounding_confirmed else None,
            "policy": "approach_b",
        },
        "fx_date_check": {
            "report_date": report_date_str,
            "fx_effective_date": fx_date_str,
            "is_future_fx": is_future_fx,
            "rule_mode": "explicit_ca_confirmation_required",
            "confirmed": fx_date_confirmed,
        },
        "supporting_documents": supporting_docs,
        "missing_document_count": missing_doc_count,
        "open_issues_count": open_issues_count,
        "persisted_review_decision": persisted_review,
    }


def evaluate_certificate_export_gate(
    cert: Certificate,
    db: Session,
    user_id: Any,
    candidate_udin: str | None = None,
) -> dict[str, Any]:
    """Authoritative backend gate for Final PDF Export, reusing approval evaluator plus UDIN syntax check."""
    approval_eval = evaluate_certificate_approval_eligibility(cert=cert, db=db, user_id=user_id)
    snapshot = dict(cert.snapshot_json or {})
    ca_details = snapshot.get("caDetails") if isinstance(snapshot.get("caDetails"), dict) else {}

    mandatory_blockers: list[dict[str, str]] = []
    if approval_eval["current_status"] not in ("approved", "exported"):
        mandatory_blockers.append(
            {
                "code": "CERT_NOT_CA_APPROVED",
                "message": "Certificate must be explicitly CA-approved before final export.",
            }
        )

    # Include any underlying prerequisite blockers except ALREADY_APPROVED/ALREADY_EXPORTED
    for b in approval_eval["blockers"]:
        if b["code"] not in ("ALREADY_APPROVED", "ALREADY_EXPORTED", "REVIEWER_NAME_REQUIRED"):
            mandatory_blockers.append({"code": b["code"], "message": b["message"]})

    raw_udin = (
        (candidate_udin if candidate_udin is not None else "")
        or str(ca_details.get("udin") or "")
        or str(snapshot.get("udin") or "")
    )
    normalized_udin: str | None = None
    try:
        normalized_udin = validate_icai_udin(raw_udin)
    except ValueError as exc:
        mandatory_blockers.append(
            {
                "code": "UDIN_SYNTAX_INVALID",
                "message": f"{exc} (Syntax check only — does not verify ICAI portal registration.)",
            }
        )

    optional_documents_notice: list[dict[str, str]] = []
    if approval_eval["missing_document_count"] > 0 and approval_eval["required_confirmations"]["documentWaiverAuthorized"]:
        optional_documents_notice.append(
            {
                "code": "WAIVED_SUPPORTING_DOCS",
                "message": f"Missing supporting documents waived by CA: {approval_eval['required_confirmations']['documentWaiverReason']}",
            }
        )

    return {
        "allowed": len(mandatory_blockers) == 0,
        "mandatoryBlockers": mandatory_blockers,
        "warnings": approval_eval["warnings"],
        "optionalDocumentsNotice": optional_documents_notice,
        "normalizedUdin": normalized_udin,
        "udinVerificationMode": "syntax_only",
        "caApproved": approval_eval["current_status"] in ("approved", "exported")
        and not any(
            b["code"] in ("UNRES-NOTE-001", "UNRES-ROUND-001", "FX_DATE_AFTER_REPORT_DATE", "MISSING_SUPPORTING_DOCUMENTS")
            for b in approval_eval["blockers"]
        ),
        "hasRoundingDiscrepancy": approval_eval["rounding_summary"]["has_discrepancy"],
        "roundingPolicyConfirmed": approval_eval["required_confirmations"]["roundingPolicyConfirmed"],
        "statutoryWordingConfirmed": approval_eval["required_confirmations"]["statutoryWordingConfirmed"],
        "checklistConfirmed": approval_eval["required_confirmations"]["checklistConfirmed"],
        "openIssuesCount": approval_eval["open_issues_count"],
        "currentStatus": approval_eval["current_status"],
    }

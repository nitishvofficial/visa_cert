---
document_id: kb-12-review-and-approval
title: Review & Approval Workspace and Approval Blockers
category: review, approval_gates
rag_ingestion_order: 15
role_scope: intermediate_ca, signing_ca
contains_pending_rules: true
related_docs:
  - ../VISACERT_AI_KNOWLEDGE_BASE.md
  - ../UNRESOLVED_BUSINESS_RULES.md
  - 10_evidence_management.md
  - 11_ca_verification.md
  - 13_corrections_and_resubmission.md
  - 14_pdf_and_udin.md
---

# 12 — Review & Approval Workspace & Approval Blockers

## 1. What It Means
**Review & Approval** (`ReviewApprovalView`) is the single authoritative CA sign-off gate backed by `GET /api/certificates/{cert_id}/approval-eligibility` and `POST /api/certificates/{cert_id}/approve`. **AI guidance never constitutes CA approval, and generating a Draft PDF (`Generated`) never grants CA approval.**

## 2. Why It Is Needed
To prevent certificates with missing documents, unresolved rounding deltas, unconfirmed statutory wording (`UNRES-NOTE-001` / `UNRES-NOTE-002`), open correction issues, or future FX dates from accidentally displaying `"Approved by CA"` or reaching Final Export.

## 3. Where to Find It
- Left sidebar → **Review & Approval**
- Shortcut button **Review Certificate** inside `Certificates → Step 7 (Summary & Certificate)`

## 4. How to Use It (Step-by-Step)

1. **Inspect Summary Cards:** Verify Certificate Format, **Provisional vs Confirmed Total**, **FX & Report Date Check**, and **Supporting Evidence** (`Uploaded / Missing`).
2. **Inspect `Authoritative Approval Gates`:** Every active blocker code is evaluated server-side:
   - `ZERO_NET_WORTH` — Confirmed Net Worth (`I + II + V`) must be `> ₹0`.
   - `OPEN_CORRECTION_ISSUES` — All `open` / `in_progress` correction issues must be resolved.
   - `REVIEWER_NAME_REQUIRED` — **Reviewing Chartered Accountant Name** (`reviewedBy`) must be populated.
   - `CHECKLIST_UNCONFIRMED` — Review checklist checkbox must be checked and persisted.
   - `MISSING_SUPPORTING_DOCUMENTS` — Any entry with `evidence_missing` or `rejected` (without authorized waiver) blocks approval.
   - `UNRES-NOTE-001` — **Statutory Wording State** must be set to **`Confirmed by CA`** (`statutoryWordingStatus == 'confirmed'`).
   - `UNRES-ROUND-001` — If a rounding delta ($\Delta > 0$) exists, **Approach B Rounding Policy** checkbox must be explicitly confirmed.
   - `FX_DATE_AFTER_REPORT_DATE` — If `FX Effective Date > Report Date`, explicit CA FX-date confirmation is required (dates are never altered automatically).
   - `ALREADY_APPROVED` / `ALREADY_EXPORTED` — Already approved or finalized certificates return `409 Conflict` on re-approval; click **Request Correction** to unlock a new draft version.
3. **Inspect `Supporting Document Status`:** Lists each entry across Annexures I, II, III, V (and IV when enabled) with its required document label and live backend `evidenceStatus` (`Verified`, `Pending Verification`, `Rejected`, `Waived`, `Evidence Missing`).
4. **Complete `Explicit CA Review Decision`:**
   - Enter **Reviewing Chartered Accountant Name**.
   - Enter **CA Review Notes / Correction Remarks**.
   - Check the **Checklist Confirmation** box (*note: checklist alone never waives missing documents*).
   - If missing documents exist and an exception is warranted, authorize waiver with an explicit reason (`>= 5` chars).
   - Select **Statutory Wording State** (`Not Reviewed`, `Reviewed — Changes Pending`, or `Confirmed by CA`).
   - Confirm **Approach B** (if rounding discrepancy exists) and **FX Date** (if future FX date warning exists).
5. Click **Save Review Notes** to persist work-in-progress review flags (`POST /review-notes`, status stays unapproved), or click **Approve Certificate** (`POST /approve`) once all blockers are resolved.

## 5. Expected Result
- On success, `POST /api/certificates/{cert_id}/approve` transactionally updates `status` to **`Approved by CA`** (`approved`), logs a single `CA_APPROVE` audit event, refreshes the UI (`Persisted` badges turn emerald), and unlocks **Go to PDF Export**.
- On failure (`400 Bad Request` or `409 Conflict`), partial approval never occurs; the exact blocker message displays and all typed review notes remain preserved in the form.

## 6. Common Mistakes
- **Checking a box visually without saving or without resolving `Statutory Wording State`:** Confirmations only count once accepted and persisted by the backend. `Persisted` vs `Unsaved` / `Not saved yet` badges show whether a field is saved on the server.
- **Clicking `Save Review Notes` and assuming the certificate is approved:** `Save Review Notes` intentionally keeps the certificate unapproved (`pending` / `correction_requested`); only **Approve Certificate** grants approval.
- **Approving an already `Exported` certificate:** Exported certificates are locked (`ALREADY_EXPORTED`); use **Request Correction** first.

## 7. Frequently Asked Questions

**Q: Why is `Approve Certificate` enabled or clickable when blockers still exist?**
Wait — `Approve Certificate` requires a Reviewer Name (`!reviewerName.trim()`) and submits to the backend `POST /approve` gate; if any mandatory blocker remains on the server, the backend **rejects approval transactionally (`400 Bad Request`)**, preserves your typed notes, and displays the exact blocker without changing certificate status.

**Q: Can pending (unverified) uploaded documents still trigger a warning after upload?**
Yes. Uploaded files in `Pending Verification` clear the missing-file hard blocker while keeping a non-blocking warning (`UPLOADED_DOCS_PENDING_VERIFICATION`) visible until the CA marks them `Verified`.

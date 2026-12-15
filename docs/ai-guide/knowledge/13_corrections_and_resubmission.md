---
document_id: kb-13-corrections-resubmission
title: Correction Requests, Version History & Resubmission
category: corrections, versioning
rag_ingestion_order: 16
role_scope: beginner_ca, intermediate_ca, signing_ca
contains_pending_rules: false
related_docs:
  - ../VISACERT_AI_KNOWLEDGE_BASE.md
  - 02_client_and_certificate_management.md
  - 12_review_and_approval.md
  - 14_pdf_and_udin.md
---

# 13 — Corrections, Version History & Resubmission

## 1. What It Means
When an error is found on a `Generated`, `Approved`, or `Exported` certificate, VisaCert Studio provides **Correction Mode** (`CorrectionWorkspace`) and **Version History** (`VersionHistoryPanel`) so practitioners can log specific issues, jump directly to affected fields without restarting the wizard, save a new immutable version (`v2`, `v3`, ...), and preserve `v1` unchanged.

## 2. Why It Is Needed
Financial documents must never silently overwrite previously finalized or generated snapshots. Logging issues and comparing old-vs-new field values maintains a complete ICAI audit trail and ensures material edits invalidate prior CA approvals before re-export.

## 3. Where to Find It
- **Step 7 (`Summary & Certificate`) action bar:**
  - **Edit Certificate** (toggles Correction Mode)
  - **Request Correction** (transitions certificate to `Correction Required`)
  - **View Change History (`N`)** (opens Version History & Side-by-Side Comparison)
  - **Regenerate PDF**
- **Review & Approval:** **Request Correction** button in CA Sign-Off form.

## 4. How to Use It (Step-by-Step)

### A. Request & Log a Correction
1. Click **Request Correction** on Step 7 (`Summary & Certificate`) or in **Review & Approval**. Even an `Exported` certificate unlocks into `Correction Required` (`isFinalized = false`, `exportMode = "draft"`).
2. Click **Edit Certificate** to open **Correction Mode**, showing:
   - **Correction Summary:** `Certificate ID`, `Current Version`, `Last Modified`, `Current Status`, `Identified Issues` (`open / total`), and `Pending CA Review` count.
   - **Direct Section Navigation:** Jump directly to `Applicant / Client Details`, `Annexure I–V`, `Currency & FX Rate`, `Certificate Notes`, `Financial Summary`, or `CA & Firm Details` without restarting the 7-step wizard.
3. Add a **Correction Issue** (`POST /api/certificates/{cert_id}/issues`) with Title, Description, Affected Section, and Severity (`low`, `medium`, `high`, `critical`).
4. Click **Edit Section** on the logged issue to jump directly to and highlight that field/section.

### B. Edit Fields, Inspect Diffs & Save New Version
1. Update the incorrect data (for example, changing a bank balance from `₹15,00,000` to `₹16,00,000`).
2. Return to Step 7 (`Summary & Certificate`) → Correction Mode. Verify pending side-by-side **old vs. new values** (`computeDraftFieldDiff`).
3. Mark resolved issue(s) if fixed, enter a clear **Correction Reason**, and click **Save Correction Version** (`POST /api/certificates/{cert_id}/corrections/save`). If the certificate was previously `Approved` or `Exported`, a confirmation prompt appears first.

### C. Compare Versions & Re-Approve
1. Click **View Change History** (`VersionHistoryPanel`).
2. Inspect every version (`v1`, `v2`, ...) with timestamp, actor, correction reason, field diffs (`previousValue → newValue`), **View Previous Version**, and **PDF** download for historical versions.
3. Use **Compare Versions** (`Base Version` vs `Target Version`, `GET .../versions/compare`) to review exact changes between any two versions.
4. Once open issues = `0`, re-complete **Review & Approval** (because material changes automatically invalidate prior CA approval) and click **Regenerate PDF** or **Finalize & Export Final PDF**.

## 5. Expected Result
- `v1` snapshot and historical details remain untouched and accessible.
- New version (`v2`, `v3`, ...) recalculates all Decimal totals and rounding checks.
- Any change across `material_sections` (`applicant_details`, `annexure_1`..`annexure_5`, `currency_fx`, `certificate_notes`, `ca_details`) resets prior `approved` status back to unapproved (`Under CA Review` / `Correction Required`) and clears `checklistConfirmed`.

## 6. Common Mistakes
- **Expecting a previously `Approved` certificate to stay approved after editing Annexure amounts or FX rates:** Material edits deliberately invalidate approval (`approvalInvalidated: true`) so a CA must re-confirm the updated certificate.
- **Forgetting to resolve logged `open` / `in_progress` correction issues:** Any remaining open issue raises `OPEN_CORRECTION_ISSUES` blocker in Review & Approval and blocks `Regenerate PDF`.

## 7. Frequently Asked Questions

**Q: Does clicking `Request Correction` delete my v1 PDF data?**
No. All saved snapshots in `CertificateSnapshot` (`v1`, `v2`, ...) remain permanently preserved in PostgreSQL and viewable in **View Change History**.

**Q: Can I edit Statutory Certificate Notes directly?**
Yes. On Step 7 (`Summary & Certificate`), click **Edit Certificate Notes** (`#certificate-notes`), adjust wording, and click **Apply Notes Update** (invalidates prior approval and preserves audit diff). Click **Reset to Default Statutory Notes** to revert.

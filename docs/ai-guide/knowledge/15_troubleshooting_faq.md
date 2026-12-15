---
document_id: kb-15-troubleshooting-faq
title: Practical Troubleshooting & Frequently Asked Questions
category: faq, troubleshooting
rag_ingestion_order: 18
role_scope: beginner_ca, intermediate_ca, audit_staff, signing_ca
contains_pending_rules: true
related_docs:
  - ../VISACERT_AI_KNOWLEDGE_BASE.md
  - 10_evidence_management.md
  - 11_ca_verification.md
  - 12_review_and_approval.md
  - 13_corrections_and_resubmission.md
  - 14_pdf_and_udin.md
---

# 15 — Troubleshooting & FAQs

## 1. Upload & Evidence Register Questions

**Q1: Why can't I upload a document?**
Check these 5 conditions:
1. **File type:** Allowed extensions/MIME types are `.pdf`, `.png`, `.jpg`, `.jpeg`, `.webp`, `.csv`, `.txt` only.
2. **File size:** Must be `> 0 bytes` and `<= 10 MB`.
3. **Duplicate file:** Same filename + exact byte size on that same row triggers duplicate protection (`409 Conflict`).
4. **Locked certificate:** If status is `Exported`, click **Request Correction** first.
5. **Guest Mode blob storage:** If you want local file blobs stored in Guest Mode, grant IndexedDB consent first.

**Q2: Why is my evidence still `Pending Verification` after uploading?**
Every upload intentionally defaults to `Pending Verification`. **Upload and S3 confirmation never auto-verify a document.** A CA with a saved `CAProfile` must review the document in **Financial Records → Central Evidence Register**, select **`Verified (CA Confirmed)`**, and click **Save Verification Decision**.

**Q3: Why is a document marked `Rejected`?**
A CA selected **`Rejected`** and clicked **Save Verification Decision**. A `Rejected` document **does not satisfy** an evidence requirement — that entry still counts toward `MISSING_SUPPORTING_DOCUMENTS` until you upload a valid replacement (or a CA authorizes an explicit waiver).

**Q4: Why does an Annexure show `Evidence Missing` when I already uploaded documents?**
Evidence matching is strictly **entry-specific** (`certificateId` + `annexureKey` + `annexureRowId`). A file attached to Property 1 (`prop-1`) will never count for Property 2 (`prop-2`) or Bank Account 1 (`bank-1`). Click **Upload Evidence** directly under the entry showing **`Evidence Missing`**.

**Q5: How do I save CA remarks without getting an error or leaving unsaved edits?**
In **Central Evidence Register**, typing in **CA Verification Remarks** updates local draft state and shows **`Unsaved Changes`** without firing `PATCH` per keystroke. Click **Save Remarks** to save comments while keeping current status intact, or click **Save Verification Decision** after selecting a new verification status. Wait for the green **`Saved`** badge (`CA remarks saved.`).

**Q6: Why did saving `Verified` fail with `403` ("Authorized CA practitioner profile with ICAI membership number is required")?**
Your user account does not yet have a saved `CAProfile` with non-empty `caName` and `membershipNumber` (`PUT /api/ca-profile`). Complete **Step 3 (`CA & Firm Details`)** and save the draft/CA profile, or update your CA profile, then click **Save Verification Decision** again.

---

## 2. Review, Approval & Calculation Questions

**Q7: What does `Waived` mean, and is it treated as `Verified`?**
`Waived` means an authorized CA checked **Authorize explicit CA waiver for N missing supporting document(s)** in **Review & Approval** and supplied a reason (`>= 5` chars). **No — `Waived` is never treated as `Verified`** and always appears distinctly as **`Waived`** alongside its written waiver reason.

**Q8: Why is my certificate not eligible for approval?**
Open **Review & Approval** and read the **Authoritative Approval Gates** panel. Common blockers:
- `REVIEWER_NAME_REQUIRED` (blank Reviewing CA Name)
- `CHECKLIST_UNCONFIRMED` (checklist box unchecked/unsaved)
- `MISSING_SUPPORTING_DOCUMENTS` (one or more rows have `evidence_missing` or `rejected` docs without waiver)
- `UNRES-NOTE-001` (Statutory Wording State not set to `Confirmed by CA`)
- `UNRES-ROUND-001` (rounding delta $\Delta > 0$ and Approach B confirmation box unchecked)
- `FX_DATE_AFTER_REPORT_DATE` (FX effective date later than Report Date and FX-date confirmation unchecked)
- `OPEN_CORRECTION_ISSUES` (`open` or `in_progress` issues remain)

**Q9: Why does my Net Worth differ by `$0.01` from adding the USD column rows manually?**
This is the documented **`UNRES-ROUND-001`** phenomenon: summing rounded row-level USD values ($S_{display}$) vs. dividing total unrounded INR by the FX rate ($S_{conv}$, Approach B). VisaCert Studio flags the exact delta transparently and requires explicit CA confirmation of Approach B before approval.

**Q10: Why doesn't Annexure III (Annual Income) increase my Net Worth?**
Under **`R-INC-001`**, Annual Income is a recurring P&L figure and is **never** added to capital Net Worth (`Annexure I + Annexure II + Annexure V`).

**Q11: Why doesn't Annexure IV (Education Loan) add to or subtract from Net Worth?**
Under **`R-LOAN-001` / `UNRES-LOAN-001` (PENDING CA APPROVAL)**, sanctioned education loans are strictly quarantined under `Pending CA Review` until CA accounting classification policy is confirmed.

---

## 3. Correction, PDF & UDIN Questions

**Q12: How do I correct an entry after generating or finalizing a certificate?**
Click **Request Correction** or **Edit Certificate** on Step 7 (`Summary & Certificate`), log an issue, click **Edit Section** to jump directly to the field, make your correction, and click **Save Correction Version**. A new version (`v2`, `v3`, ...) is saved while `v1` stays intact. Any material edit automatically invalidates prior CA approval so the certificate undergoes fresh review.

**Q13: Why is `Finalize & Export Final PDF` disabled on Step 7?**
Inspect the **Mandatory Blockers — Final Export Disabled** box right below the export buttons. Final Export requires: `Approved by CA` status + all approval gates cleared + valid 18-character ICAI UDIN entered. You can still use **Export Draft PDF** without a UDIN.

**Q14: Does entering a UDIN check the ICAI portal automatically?**
**No.** VisaCert Studio validates 18-character UDIN syntax only (`^[0-9]{8}[A-Z0-9]{10}$`). Practising CAs must verify UDIN authenticity directly on the official ICAI UDIN Portal.

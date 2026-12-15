---
document_id: kb-14-pdf-and-udin
title: Draft vs. Final PDF Generation & UDIN Workflow
category: pdf, udin
rag_ingestion_order: 17
role_scope: beginner_ca, intermediate_ca, signing_ca
contains_pending_rules: true
related_docs:
  - ../VISACERT_AI_KNOWLEDGE_BASE.md
  - ../UNRESOLVED_BUSINESS_RULES.md
  - 09_financial_calculations.md
  - 12_review_and_approval.md
  - 13_corrections_and_resubmission.md
---

# 14 — Draft vs. Final PDF Generation & UDIN Workflow

## 1. What It Means
VisaCert Studio generates A4 vector PDFs client-side via `pdfmake` (`downloadCertificatePdf`) in two strictly separated modes:
1. **Draft PDF (`Export Draft PDF`):** Provisional preview for CA review; **no UDIN required**.
2. **Final Export PDF (`Finalize & Export Final PDF`):** Locked official export strictly gated by backend CA approval + **mandatory 18-character UDIN syntax check**.

## 2. Why It Is Needed
Issuing a draft PDF that claims `"CA APPROVED"` or letting users export a final PDF while statutory notes, rounding deltas, or missing documents remain unresolved violates ICAI practice standards. Separating Draft vs. Final guarantees drafts remain clearly watermarked and UDIN-verified status is never fabricated.

## 3. Where to Find It
- `Certificates → Step 7 (Summary & Certificate)` (`PreviewStep`) export toolbar:
  - **Export Draft PDF**
  - **Finalize & Export Final PDF**
  - **Regenerate PDF**
  - **Print A4** / **Copy Text**
  - **ICAI UDIN** input field (`#finalExportUdin`)

## 4. How to Use It (Step-by-Step)

### A. Export a Draft PDF (Without UDIN)
1. Complete Steps 1–6 and reach Step 7 (`Summary & Certificate`).
2. Click **Export Draft PDF**.
3. The browser builds `VisaCert_<type>_<certId>_DRAFT.pdf` containing:
   - Header banner: `PROVISIONAL DRAFT — PENDING CA REVIEW...` or `GENERATED PREVIEW — PENDING CA REVIEW & APPROVAL (NOT YET APPROVED)` (never `"CA APPROVED"`).
   - Background watermark: `DRAFT — NOT FOR FINAL SUBMISSION` (or `DEMO — FICTIONAL DATA` if demo profile).
   - `UDIN: [Pending Attestation] (Manual Entry — Unverified)`.
   - Provisional summary heading (`TOTAL PROVISIONAL ASSETS (NET WORTH — APPROACH B)`) and rounding discrepancy box if $\Delta > 0$.
   - Status moves to **`Generated`** (`generated`), never `Approved by CA`.

### B. Validate UDIN Syntax & Finalize Final PDF
1. Complete CA review and click **Approve Certificate** in **Review & Approval**.
2. Generate your genuine UDIN on the **official ICAI UDIN Portal** externally.
3. On Step 3 (`CA & Firm Details`) or Step 7 (`ICAI UDIN`), enter the **18-character UDIN**:
   - **Required Format (`ICAI_UDIN_REGEX`):** `^[0-9]{8}[A-Z0-9]{10}$` (2-digit year + 6-digit CA membership number + 10 uppercase alphanumeric characters, e.g., `26123456AAAA123456`).
4. Verify zero mandatory blockers remain in **Mandatory Blockers — Final Export Disabled**.
5. Click **Finalize & Export Final PDF**:
   - Calls backend `POST /api/certificates/{cert_id}/finalize` (`evaluate_certificate_export_gate`), validates UDIN syntax & all approval gates server-side, marks status **`Exported`** (`exported`), appends snapshot `"Final PDF export"`, logs `FINALIZE_CERTIFICATE`, and downloads `VisaCert_<type>_<certId>_FINAL.pdf`.

> **Critical Compliance Rule:** **UDIN validation in VisaCert Studio is syntax-only (`syntax_only`).** The application does **not** connect to any ICAI UDIN API and **never** verifies whether a UDIN is genuinely registered on the ICAI portal.

## 5. Expected Result
- A4 PDF renders letterhead, intro & questionnaire paragraphs, Summary of Sources of Funds, Amount in Words, optional rounding disclosure/warning, segregated Annexure III income table, conditional quarantined Annexure IV loan table, Statutory Notes, Signature & Seal placeholder block, and Detailed Annexures I–V without unintended blank pages or orphaned headings.
- Final PDF footer explicitly states: *"[Final Export — Generated using VisaCert Studio. UDIN format validated syntactically only (no live ICAI Portal API verification); confirm authenticity on the official ICAI UDIN Portal.]"*

## 6. Common Mistakes
- **Expecting `Export Draft PDF` to remove `DRAFT` watermark:** Draft exports always carry the draft/demo watermark and provisional notices.
- **Entering a lowercase or wrong-length UDIN (<18 chars):** Inputs auto-uppercase, and anything outside `8 digits + 10 alphanumeric` blocks Final Export (`UDIN_SYNTAX_INVALID`).
- **Assuming green UDIN syntax text means ICAI verified it:** Green text states explicitly: *"syntax check only, not ICAI portal verified"*.
- **Clicking `Finalize & Export Final PDF` while `UNRES-NOTE-001` or `UNRES-ROUND-001` is unconfirmed:** Both UI and backend block finalization until CA review confirms them.

## 7. Frequently Asked Questions

**Q: What does `Regenerate PDF` do after I fix an error in Correction Mode?**
If `blockingErrorCount == 0` and `openIssuesCount == 0`, it builds an updated PDF using the newest recalculated snapshot. Because material edits invalidate prior approval, `Regenerate PDF` exports a Draft PDF (`Generated`) until the CA re-approves in Review & Approval.

**Q: Can a Demo profile (`isDemoProfile = true`) export a Final non-watermarked certificate?**
In `buildCertificateContent`, `isDemoProfile` forces `isFinalExport = false` and keeps the `DEMO — FICTIONAL DATA` watermark and prototype banner visible.

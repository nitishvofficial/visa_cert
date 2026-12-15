---
document_id: kb-10-evidence-management
title: Entry-Linked Evidence Management & Evidence Register
category: evidence, uploads
rag_ingestion_order: 13
role_scope: beginner_ca, intermediate_ca, audit_staff
contains_pending_rules: false
related_docs:
  - ../VISACERT_AI_KNOWLEDGE_BASE.md
  - 11_ca_verification.md
  - 12_review_and_approval.md
  - 15_troubleshooting_faq.md
---

# 10 — Evidence Management & Evidence Register

## 1. What It Means
VisaCert Studio connects **every individual financial entry** across Annexures I–V to its own **canonical evidence record** (`workspace.evidence`), backed by private encrypted Amazon S3 storage when signed in.

## 2. Why It Is Needed
Previously, generic upload forms caused confusion because users could not tell which property, bank account, ITR, loan, or investment still lacked proof. **Entry-linked evidence** eliminates guesswork and ensures accurate missing-evidence warnings.

## 3. Where to Find It
- **Inline Under Each Row:** `Certificates → Step 6 (Sources of Funds)` (beneath every row in Annexures I–V).
- **Unified Evidence View & Register:** Left sidebar → **Financial Records** (`FinancialRecordsAndEvidenceView`), which shows:
  1. `Financial Entries & Supporting Evidence` (every entry across Annexures I–V with inline upload)
  2. `Central Evidence Register` (canonical list of all documents linked to the certificate)

## 4. How to Use It (Step-by-Step)

### A. Entry-Specific Evidence Requirements

| Annexure & Entry Subtype | Required Evidence Label | Default Category | Alternate Categories |
|---|---|---|---|
| **Annexure I:** Immovable Property | Property Title Deed / Sale Deed, ownership proof, or Registered Valuer Report | `property_document` | `valuation_report` |
| **Annexure II:** Savings / Current | Bank Statement / Bank Balance Certificate | `bank_statement` | `balance_certificate` |
| **Annexure II:** Fixed Deposit | FD Certificate / Bank Confirmation | `fd_statement` | `balance_certificate`, `bank_statement` |
| **Annexure III:** Annual Income | ITR, Form 16, Salary Certificate, or CA Income Statement | `itr` | `salary_certificate`, `income_statement` |
| **Annexure IV:** Education Loan | Education Loan Sanction Letter / Outstanding Balance Statement | `loan_sanction_letter` | `loan_statement` |
| **Annexure V:** LIC / Insurance | LIC Policy Document and Current Value Statement | `fd_statement` | `investment_statement` |
| **Annexure V:** Gold Ornaments | Gold Valuation Document or Supporting Ownership Evidence | `valuation_report` | `investment_statement` |
| **Annexure V:** PF / Shares / Others | Investment / FD / PF Statement or Ownership Record | `investment_statement` | `fd_statement` |

### B. Upload and Link a Document
1. Click **Upload Evidence** directly beneath the target financial row.
2. Confirm the **read-only auto-bound header** in the modal (`Certificate ID`, `Client ID`, `Annexure Section`, `Linked Financial Entry` with row ID).
3. Keep or adjust the preselected **Document Category** and optional reference title.
4. Select a file (`.pdf`, `.png`, `.jpg`, `.jpeg`, `.webp`, `.csv`, `.txt`, **max `10 MB`**, `> 0 bytes`).
5. Click **Upload & Link Evidence**:
   - **Authenticated flow:** Backend validates certificate/entry ownership (`POST /api/documents/presign-upload`), returns an encrypted S3 presigned URL (`aws:kms` or `AES256`), uploads directly to private S3 (`PUT`), and confirms via S3 `head_object` (`POST /api/documents/{id}/confirm`). If S3 upload fails, the pending DB row is cleaned up so no orphan remains.

### C. Duplicate Upload Handling
If you attach a file with the **same filename and exact byte size** to the same financial entry, the UI and backend (`409 Conflict`) block duplicate creation and display **Duplicate Document Already Linked to This Entry** with options:
- **View Existing Document**
- **Cancel**

### D. Strict Entry-to-Document Linking
Matching uses `(certificateId, annexureKey, annexureRowId)` strictly — **never cross-entry or annexure-level fallback**. Uploading a document for Bank Row 1 never satisfies Bank Row 2, and attempting to presign with a mismatched `(annexureKey, annexureRowId)` returns `400 Bad Request`.

## 5. Expected Result
- Uploading sets the document to **`Pending Verification`** (`pending_verification`) — **uploading never marks a document `Verified`**.
- The exact same single document record appears beneath the entry in Annexures I–V, in **Financial Records**, and in the **Central Evidence Register** (zero duplicates), and immediately updates missing-evidence counts across **Review & Approval**.

## 6. Common Mistakes
- **Expecting one upload to satisfy two different bank accounts or properties:** Every financial row requires its own linked evidence (or an explicit CA waiver in Review & Approval).
- **Uploading files larger than 10 MB or unsupported formats (e.g., `.docx`, `.xlsx`, `.exe`):** Export to PDF or image (`<= 10 MB`) before uploading.
- **Expecting S3 upload to auto-verify:** Uploaded files always wait in `Pending Verification` until explicitly reviewed by an authorized CA.

## 7. Frequently Asked Questions

**Q: Can I view or download an uploaded file later?**
Yes. Click **View** on any linked chip or **View File** in the Central Evidence Register. Authenticated downloads generate a short-lived private S3 presigned URL (`presign-download`).

**Q: What happens if my browser loses connection halfway through an S3 upload?**
Unconfirmed records (`upload_confirmed_at IS NULL`) are excluded from `/api/documents` and `/api/workspace`, cleaned up on failed upload, and can never be marked `Verified` (`400 Bad Request`).

---
document_id: kb-11-ca-verification
title: CA Verification, Remarks Saving, Rejection & Authorized Waivers
category: ca_verification, evidence
rag_ingestion_order: 14
role_scope: signing_ca, intermediate_ca
contains_pending_rules: false
related_docs:
  - ../VISACERT_AI_KNOWLEDGE_BASE.md
  - 10_evidence_management.md
  - 12_review_and_approval.md
  - 15_troubleshooting_faq.md
---

# 11 — CA Verification, Remarks, Rejection & Waivers

## 1. What It Means
**CA Verification** is the explicit, auditable review performed by an authorized Chartered Accountant in the **Central Evidence Register** and **Review & Approval** workspace to inspect uploaded documents, record remarks, verify or reject files, or authorize missing-document waivers.

## 2. Why It Is Needed
A file being uploaded proves only that a file exists — not that it is authentic, legible, current, or matches the client's INR balance. Separating upload (`Pending Verification`) from CA sign-off (`Verified`) protects ICAI attestation integrity and prevents unverified or demo documents from passing silently.

## 3. Where to Find It
- **Document Verification & Remarks:** Left sidebar → **Financial Records → Central Evidence Register (`FinancialRecordsAndEvidenceView`)**.
- **Authorized Missing-Document Waivers:** Left sidebar → **Review & Approval (`ReviewApprovalView`)**.

## 4. How to Use It (Step-by-Step)

### A. Understand the 6 Evidence Statuses

| Status Label | How It Happens | Counts Toward Missing Docs? | Equal to `Verified`? |
|---|---|---|---|
| **Evidence Missing** (`evidence_missing`) | No confirmed upload and no valid waiver on the row. | **Yes (Blocker)** | No |
| **Uploaded** (`uploaded`) | Transient upload state before CA verification. | No upload blocker (awaits review) | No |
| **Pending Verification** (`pending_verification`) | Default status after any upload & S3 confirm, and after saving remarks. | No upload blocker; emits warning `UPLOADED_DOCS_PENDING_VERIFICATION` | **No** |
| **Verified** (`verified`) | Saved explicitly by an authorized CA with a valid `CAProfile`. | **No (Cleared)** | **Yes** |
| **Rejected** (`rejected`) | Marked `Rejected` by CA in Evidence Register. | **Yes (Still Blocks!)** | **No** |
| **Waived** (`waived`) | Missing doc covered by CA waiver with reason `>= 5` chars. | **No (Cleared via Waiver)** | **No — Never Verified** |

### B. Save CA Verification Remarks Safely (No Auto-Save on Keystroke)
1. Locate the document row in **Central Evidence Register**.
2. Type notes in **CA Verification Remarks**.
3. Notice the **`Unsaved Changes`** amber badge appears immediately — **no network `PATCH` is sent while typing**.
4. Click **Save Remarks**.
   - Sends `PATCH /api/documents/{id}/verification` keeping the document's **current persisted verification status** untouched, and logs an **`UPDATE_EVIDENCE_REMARKS`** audit event.
   - Displays a **`Saved`** badge (`CA remarks saved.`) or **`Save Failed`** with the server error message.

### C. Save an Explicit Verification Decision (`CAProfile` Required)
1. In **CA Verification Decision**, select `Verified (CA Confirmed)`, `Rejected`, `Pending Verification`, or `Evidence Missing`.
2. Click **Save Verification Decision**.
   - Logged separately as **`VERIFY_EVIDENCE`** in the audit trail.
   - **Strict Authorization Check (`403 Forbidden`):** Marking a document **`Verified`** requires a persisted `CAProfile` with non-empty **CA Name** (`caName`) and **ICAI Membership Number** (`membershipNumber`). Without it, the server rejects the request with `403`.
3. Missing-evidence counts and **Review & Approval** refresh automatically from the backend.

### D. Handling Rejected Documents vs. Authorized Waivers
- **Rejected:** A rejected file **never** satisfies an entry requirement. The row remains in `missing_document_count` (`evidenceStatus: "rejected"`) and blocks approval until a valid replacement document is uploaded (or waived).
- **Authorized Waiver:** In **Review & Approval**, if an entry genuinely lacks an uploadable document (for example, physical original verified in office), an authorized CA may check **Authorize explicit CA waiver for N missing supporting document(s)** and enter a written reason (**minimum 5 characters**). Un-uploaded entries then display **`Waived`** (never **`Verified`**) and the reason is disclosed in `optionalDocumentsNotice`.

## 5. Expected Result
- Verification status, remarks, `Unsaved Changes` / `Saved` / `Save Failed` state, and missing-evidence counts stay 100% synchronized across Annexures I–V, Evidence Register, Review & Approval, and browser reloads.

## 6. Common Mistakes
- **Typing remarks and navigating away without clicking `Save Remarks`:** Edits stay local until you click **Save Remarks** or **Save Verification Decision**.
- **Attempting to mark a file `Verified` from an account without a saved CA Profile:** Save `caName` and `membershipNumber` in `CA & Firm Details` / `CAProfile` first.
- **Confusing `Waived` with `Verified`:** `Waived` records an authorized exception with reason; it never claims a verified document was uploaded.
- **Assuming AI can verify a document:** AI cannot read bank seals or verify documents — only a CA can click **Save Verification Decision**.

## 7. Frequently Asked Questions

**Q: Does clicking `Save Remarks` mark a `Pending Verification` document as `Verified`?**
No. **Save Remarks** preserves the document's existing `verificationStatus` and logs `UPDATE_EVIDENCE_REMARKS`. Only **Save Verification Decision** changes the verification status.

**Q: Can an unconfirmed S3 upload be verified?**
No. Backend returns `400 Bad Request` (`"Cannot mark an unconfirmed upload as verified."`).

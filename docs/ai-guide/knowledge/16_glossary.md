---
document_id: kb-16-glossary
title: VisaCert Studio Glossary (Plain-English & Domain Terms)
category: glossary, terminology
rag_ingestion_order: 3
role_scope: beginner_ca, audit_staff
contains_pending_rules: true
related_docs:
  - ../VISACERT_AI_KNOWLEDGE_BASE.md
  - ../UNRESOLVED_BUSINESS_RULES.md
  - 01_getting_started.md
---

# 16 — VisaCert Studio Glossary

- **`Annexure I` (Immovable Property):** Real estate owned by the applicant/family (house, flat, plot, land, commercial property). Included in Net Worth using Effective INR.
- **`Annexure II` (Liquid Bank Balances):** Savings accounts, Fixed Deposits (FDs), and Current accounts. Included in Net Worth using Effective INR.
- **`Annexure III` (Annual Family Income):** Yearly Salary, Business/Profession, Rental, Agricultural, or Gross Total Income. Strictly segregated (`R-INC-001`) and **never added to Net Worth**.
- **`Annexure IV` (Sanctioned Education Loan):** Student Visa sanctioned education loan facility. Strictly quarantined (`R-LOAN-001` / `UNRES-LOAN-001`) under `[Pending CA Review]`.
- **`Annexure V` (Family Savings & Investments):** PF balances, Gold ornaments, LIC/insurance policies, Shares/equities, and Other savings. Included in Net Worth using Effective INR.
- **`Approach A` ($S_{display}$):** Foreign-currency total computed by adding the already-rounded 2-decimal FC amounts displayed on each individual row.
- **`Approach B` ($S_{conv}$):** Provisional VisaCert Studio policy dividing the unrounded total Effective INR by the exchange rate and rounding half-up once to 2 decimal places (`UNRES-ROUND-001`).
- **`Approved by CA` (`approved`):** Certificate status achievable **only** after passing all backend gates and clicking **Approve Certificate** in **Review & Approval**.
- **`Authoritative Approval Gates`:** Server-side checks (`approval_service.py`) validating Net Worth, open issues, reviewer name, checklist confirmation, supporting evidence, statutory wording, rounding confirmation, and FX date confirmation.
- **`Canonical Evidence Record`:** Single authoritative document record stored in PostgreSQL/S3 (or Guest workspace) shared across Annexures I–V, Financial Records, Evidence Register, and Review & Approval without duplication.
- **`CAProfile`:** Saved practitioner record containing CA Name, Capacity (`individual`/`partner`), ICAI Membership Number, Firm Name, Address, and optional FRN. Required (`403` otherwise) to mark documents `Verified`.
- **`Correction Mode` (`CorrectionWorkspace`):** Dedicated workflow to log issues, jump via **Edit Section** directly to any wizard section, view side-by-side diffs, and save a new immutable version (`v2`, `v3`, ...).
- **`Decimal Arithmetic`:** Exact base-10 arithmetic via `decimal.js` (frontend) and Python `Decimal` (backend) using `ROUND_HALF_UP` commercial rounding to 2 decimals, avoiding binary float drift.
- **`Draft PDF` vs. `Final PDF`:** Draft PDFs carry provisional watermarks and need no UDIN (`Generated` status). Final PDFs require CA Approval + mandatory 18-char UDIN syntax (`Exported` status).
- **`Effective INR`:** Row gross INR multiplied by `ownershipPercentage / 100` (`0 < share <= 100`), rounded half-up to 2 decimals.
- **`Entry-to-Document Linking`:** Strict binding of evidence to one specific financial entry via `(certificateId, annexureKey, annexureRowId)` with zero cross-entry fallback.
- **`Evidence Missing`:** Status showing a financial row has no confirmed or waived supporting document attached. Blocks CA approval (`MISSING_SUPPORTING_DOCUMENTS`).
- **`Exported` (`exported`):** Finalized, locked certificate state after UDIN-gated Final Export. Requires **Request Correction** before further edits.
- **`FRN` (Firm Registration Number):** ICAI firm registration identifier; mandatory when CA Signing Capacity is `partner`.
- **`Generated` (`generated`):** Status indicating a Draft PDF/preview was generated. **Never** implies CA approval.
- **`Guest Mode`:** Ephemeral client-side browser-tab session stored only in `sessionStorage` (`visacert_draft`) without PostgreSQL/S3 cloud persistence.
- **`Net Worth` (Confirmed Assets):** Strictly `Annexure I + Annexure II + Annexure V` (Effective INR).
- **`Pending Verification` (`pending_verification`):** Default status of any newly uploaded document until explicitly verified or rejected by a CA. Never treated as `Verified`.
- **`Rejected` (`rejected`):** CA decision indicating uploaded evidence is invalid/unacceptable. **Does not satisfy** requirements and continues blocking approval until replaced or waived.
- **`Syntax-Only UDIN Validation`:** Format validation (`^[0-9]{8}[A-Z0-9]{10}$`, 18 chars) without live ICAI UDIN Portal API integration.
- **`UNRES-*` Rules:** Eight unresolved accounting or legal wording questions tracked as `PENDING CA APPROVAL`.
- **`Verified` (`verified`):** Explicit CA verification status in Evidence Register (requires saved `CAProfile`).
- **`Waived` (`waived`):** Authorized CA missing-document exception with written reason (`>= 5` chars) in Review & Approval. **Never treated as `Verified`.**

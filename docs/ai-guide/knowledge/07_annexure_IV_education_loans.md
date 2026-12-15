---
document_id: kb-07-annexure-4-education-loans
title: Annexure IV — Sanctioned Education Loans (Quarantined Pending CA Review)
category: annexure_4, loans
rag_ingestion_order: 10
role_scope: beginner_ca, intermediate_ca, audit_staff
contains_pending_rules: true
related_docs:
  - ../VISACERT_AI_KNOWLEDGE_BASE.md
  - ../UNRESOLVED_BUSINESS_RULES.md
  - 03_student_and_tourist_visa.md
  - 09_financial_calculations.md
  - 10_evidence_management.md
---

# 07 — Annexure IV: Sanctioned Education Loan

## 1. What It Means
Annexure IV records sanctioned education loan facilities for **Student Visa** applicants. Under rule **`R-LOAN-001`** and unresolved rule **`UNRES-LOAN-001` (PENDING CA APPROVAL)**, Annexure IV is **strictly quarantined under `Pending CA Review` and is NEVER automatically added to or deducted from Net Worth**.

## 2. Why It Is Needed
In accounting theory, a loan is a liability, whereas for student visa officers a bank's formal education loan sanction letter proves guaranteed university funding. Because CAs have not settled one universal presentation (`UNRES-LOAN-001`), VisaCert Studio isolates sanctioned loans transparently instead of guessing.

## 3. Where to Find It
- **Enable/Disable Toggle:** `Certificates → Step 5 (Client Details)` (Student Visa only) → `Sanctioned Education Loan Facility (SR-COND-001)` (`Yes` / `No`).
- **Loan Rows & Upload Inline:** `Certificates → Step 6 (Sources of Funds) → Annexure IV: Sanctioned Education Loan` (`#annexure-4`, visible when enabled or if loan rows exist).

## 4. How to Use It (Step-by-Step)
1. On **Step 5 (`Client Details`)** for a Student Visa, select **Yes (Enable Annexure IV)** only if an education loan sanction facility actually exists. If no loan exists, select **No**.
2. On **Step 6 (`Sources of Funds`)**, locate **Annexure IV** and click **+ Add Loan Facility**.
3. Enter:
   - **Sanctioning Bank** (e.g., `Canara Bank`)
   - **Sanction / Account No.** (e.g., `EDU-2026-991`)
   - **Branch** (e.g., `Jubilee Hills`)
   - **Borrower(s)** (`loanHeldInNameOf`, e.g., `Aarav & Suresh Kumar`)
   - **Sanctioned Limit (INR ₹)**
4. Click **Upload Evidence** directly beneath the loan row:
   - **Required Evidence Label:** `Education Loan Sanction Letter / Outstanding Balance Statement`
   - **Document Categories:** `Education Loan Sanction Letter` (`loan_sanction_letter`, default) or `Loan Account Statement` (`loan_statement`).

## 5. Expected Result
- Loan amounts total into `loanTotalINR` / `loanTotalFC` with `loanStatus: 'pending_ca_review'`.
- Displayed in a dedicated quarantined block (`SANCTIONED EDUCATION LOAN FACILITY (QUARANTINED — PENDING CA REVIEW PER R-LOAN-001)`).
- Never changes **Confirmed Net Worth (`Annexures I + II + V`)**.

## 6. Common Mistakes
- **Creating an Annexure IV entry when the source says `Education Loan Facility: No`:** Never create zero-value or placeholder loan rows when no loan exists.
- **Using Annexure IV on a Tourist Visa:** Note that backend export/calculation logic sums `educationLoans` only when `certificateType === 'student_visa'` and `educationLoanAvailed` is true.
- **Expecting the AI or wizard to treat a loan as liquid cash:** Neither software nor AI can classify an education loan into Net Worth while `UNRES-LOAN-001` remains **PENDING CA APPROVAL**.

## 7. Frequently Asked Questions

**Q: Why does Annexure IV remain visible with a `[Pending CA Review]` badge?**
It visually alerts both preparer and signing CA that education loan classification (`add` vs `deduct` vs `standalone disclosure`) is governed by `UNRES-LOAN-001`.

**Q: If a Student Visa has `educationLoanAvailed = No`, are any Annexure IV documents required?**
No. When no education loan facility is availed, Annexure IV stays hidden and `approval_service.py` checks supporting documents only across Annexures I, II, III, and V.

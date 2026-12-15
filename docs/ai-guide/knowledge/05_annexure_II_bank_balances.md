---
document_id: kb-05-annexure-2-bank-balances
title: Annexure II — Liquid Bank Balances
category: annexure_2, assets
rag_ingestion_order: 8
role_scope: beginner_ca, intermediate_ca, audit_staff
contains_pending_rules: false
related_docs:
  - ../VISACERT_AI_KNOWLEDGE_BASE.md
  - 09_financial_calculations.md
  - 10_evidence_management.md
---

# 05 — Annexure II: Liquid Bank Balances

## 1. What It Means
Annexure II records **Liquid Funds** held in bank accounts — **Savings Accounts**, **Fixed Deposits (FDs)**, and **Current Accounts** — that contribute directly to **Confirmed Net Worth (`I + II + V`)**.

## 2. Why It Is Needed
Consulates and universities look carefully at liquid funds available immediately for tuition, living expenses, or travel without selling real estate. Separating bank balances into Annexure II highlights true liquidity cleanly.

## 3. Where to Find It
- **Edit rows & upload inline:** `Certificates → Step 6 (Sources of Funds) → Annexure II: Liquid Bank Balances` (`#annexure-2`).
- **Central evidence summary:** `Financial Records` sidebar tab.

## 4. How to Use It (Step-by-Step)
1. Click **+ Add Bank Account**.
2. Fill in each column:
   - **Account Type:** Choose `Savings Account` (`savings_account`), `Fixed Deposit` (`fixed_deposit`), or `Current Account` (`current_account`).
   - **Bank Name:** Full bank name (e.g., `State Bank of India`).
   - **Account / FDR Ref:** Masked or reference account / Fixed Deposit Receipt number (e.g., `TEST-SAV-001`, `FDR-8821`).
   - **Share %:** Applicant/family ownership percentage (`> 0` to `100`).
   - **Amount (INR ₹):** Closing/current balance or FD principal/maturity value in INR.
3. Click **Upload Evidence** directly beneath the row. Notice the tailored requirements by subtype:
   - **Savings Account / Current Account:** Required Evidence = `Bank Statement / Bank Balance Certificate` (`bank_statement` default, or `balance_certificate`).
   - **Fixed Deposit:** Required Evidence = `FD Certificate / Bank Confirmation` (`fd_statement` default, or `balance_certificate` / `bank_statement`).

### Fictional Worked Example
- **Account Type:** `Savings Account` | **Bank Name:** `State Bank of India` | **Ref:** `TEST-SAV-001` | **Share %:** `100`
- **Amount INR:** `₹15,00,000` → At `1 USD = ₹84.50`, **Amount USD:** `$17,751.48 USD`.
- **FD Example:** `Fixed Deposit` | `HDFC Bank FD` | `TEST-FD-002` | `100%` | `₹10,00,000` → `$11,834.32 USD` (prompts for `FD Certificate / Bank Confirmation`).

## 5. Expected Result
- Annexure II adds directly to `Summary of Sources of Funds (Annexure - II)` and **Confirmed Net Worth (`I + II + V`)**.
- Account types display formatted in readable form (e.g., `Savings Account`, `Fixed Deposit`, `Current Account`) on the certificate PDF.

## 6. Common Mistakes
- **Listing the same Fixed Deposit in both Annexure II and Annexure V:** Double-counts the asset and may trigger `POSSIBLE_DUPLICATE_ENTRY`. Record FDs in **either** Annexure II (`Fixed Deposit`) or Annexure V — not both.
- **Mislabeling an FD as `Savings Account`:** Selecting `Fixed Deposit` automatically switches the evidence prompt and default category to `FD Certificate / Bank Confirmation`.
- **Using Local TXT Import without reviewing references:** If importing from `.txt`, verify `Account / FDR Ref` was extracted properly and remember imported rows are marked `Unverified` until evidence is attached.

## 7. Frequently Asked Questions

**Q: Should I use Savings balance as of the report date?**
Follow ICAI engagement evidence practices: ensure the closing balance entered matches the uploaded `Bank Statement` or `Bank Balance Certificate` date reviewed by the signing CA.

**Q: Can multiple bank accounts share one bank statement upload?**
If both accounts appear on separate rows, each row ID (`annexureRowId`) is evaluated independently. Each row requires its own linked evidence upload (or explicit authorized CA waiver).

---
document_id: kb-08-annexure-5-investments
title: Annexure V — Family Savings & Investments
category: annexure_5, assets
rag_ingestion_order: 11
role_scope: beginner_ca, intermediate_ca, audit_staff
contains_pending_rules: false
related_docs:
  - ../VISACERT_AI_KNOWLEDGE_BASE.md
  - 09_financial_calculations.md
  - 10_evidence_management.md
---

# 08 — Annexure V: Family Savings & Investments

## 1. What It Means
Annexure V records non-bank family savings and capital investments — **Provident Fund (PF)**, **Gold Ornaments**, **LIC / Insurance Policies**, **Shares & Equities**, and **Other Savings** — counted directly toward **Confirmed Net Worth (`I + II + V`)**.

## 2. Why It Is Needed
Indian families frequently hold substantial net worth outside bank accounts in EPF/PPF balances, jewellery, LIC surrender/maturity policies, and demat equity portfolios. Structuring these by category ensures proper particulars and subtype-matched evidence.

## 3. Where to Find It
- **Edit rows & upload inline:** `Certificates → Step 6 (Sources of Funds) → Annexure V: Family Savings & Investments` (`#annexure-5`).
- **Central evidence summary:** `Financial Records` sidebar tab.

## 4. How to Use It (Step-by-Step)
1. Click **+ Add Investment Row**.
2. Select **Asset Category** (`pf_balance`, `gold`, `lic_policy`, `shares`, or `others`):
   - **Provident Fund (PF):** Enter `PF Account Number` (e.g., `EPF AP/HYD/00912/44`).
   - **Gold Ornaments:** Enter `Held in name of` + `Qty (e.g. 250 grams)` — auto-formats structured particulars.
   - **LIC / Insurance Policy:** Enter `Held in name` + `Policy / Acc No.` + `Insurer Company`.
   - **Shares & Equities:** Enter `Company / Demat Holdings Ref`.
   - **Other Savings:** Enter free-text description.
3. Enter **Share %** (`> 0` to `100`) and **Amount (INR ₹)**.
4. Click **Upload Evidence** beneath the row. Requirements adapt automatically to the selected category:
   - **LIC / Insurance:** `LIC Policy Document and Current Value Statement` (`fd_statement` default, or `investment_statement`).
   - **Gold Ornaments:** `Gold Valuation Document or Supporting Ownership Evidence` (`valuation_report` default, or `investment_statement`).
   - **PF / Shares / Others:** `Investment / FD / PF Statement or Ownership Record` (`investment_statement` default, or `fd_statement`).

### Fictional Worked Example
- **Category:** `Gold Ornaments` | **Held in:** `Lakshmi Rao` | **Qty:** `500 grams` | **Share %:** `100`
- **Amount INR:** `₹35,00,000` → At `1 USD = ₹84.50`, **Amount USD:** `$41,420.12 USD`.

## 5. Expected Result
- Annexure V adds into `Summary of Sources of Funds (Annexure - V)` and **Confirmed Net Worth (`I + II + V`)**.
- Detailed investment rows appear cleanly in the generated certificate PDF using Effective INR.

## 6. Common Mistakes
- **Uploading local `.txt` files containing empty Asset blocks (e.g., blank Asset 1 / Asset 7):** Never create blank or `₹0` rows; the fixed TXT parser ignores empty blocks, and every manual row needs meaningful particulars plus a positive INR valuation.
- **Using generic evidence categories for Gold or LIC:** Keep the auto-preselected category (`valuation_report` for Gold, `fd_statement` for LIC/PF) unless attaching an alternate supporting category.

## 7. Frequently Asked Questions

**Q: Can Gold Ornaments be included without a valuation document?**
An entry without a linked valuation/ownership document stays in `Evidence Missing` and blocks CA approval (`MISSING_SUPPORTING_DOCUMENTS`) unless an authorized CA explicitly enters a valid waiver reason (`>= 5` chars) in Review & Approval.

**Q: How are joint investments handled?**
Adjust **Share %** (`> 0` to `100`) so only the applicant/family's share enters **Effective INR** and **Confirmed Net Worth**.

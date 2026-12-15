---
document_id: kb-06-annexure-3-income
title: Annexure III — Annual Family Income (Excluded from Net Worth)
category: annexure_3, income
rag_ingestion_order: 9
role_scope: beginner_ca, intermediate_ca, audit_staff
contains_pending_rules: true
related_docs:
  - ../VISACERT_AI_KNOWLEDGE_BASE.md
  - ../UNRESOLVED_BUSINESS_RULES.md
  - 09_financial_calculations.md
  - 10_evidence_management.md
---

# 06 — Annexure III: Annual Income of the Family

## 1. What It Means
Annexure III captures recurring annual income of the family (Profit & Loss reference) such as Salary, Business/Profession, Rental, Agricultural, or Gross Total Income. Under approved rule **`R-INC-001`**, **Annexure III is strictly segregated and NEVER added to Net Worth (`Annexures I + II + V`)**.

## 2. Why It Is Needed
Recurring yearly income proves ongoing earning capacity to support a student or visitor, **but it is not a balance-sheet capital asset**. Mixing annual income into Net Worth double-counts cash flow as wealth and violates accounting integrity.

## 3. Where to Find It
- **Edit rows & upload inline:** `Certificates → Step 6 (Sources of Funds) → Annexure III: Annual Income of the Family` (`#annexure-3`).
- **Segregated PDF section:** `ANNUAL FAMILY INCOME (P&L REFERENCE — EXCLUDED FROM NET WORTH PER R-INC-001)`.

## 4. How to Use It (Step-by-Step)
1. Click **+ Add Income Source**.
2. Fill in each column:
   - **Income Category:** `Gross Total Income`, `Salary Income`, `Rental Income`, `Agricultural Income`, `Business / Profession`, or `Other Income (Specify)` (enter `description` if `Other Income`).
   - **Earned By / Description:** Family member name and assessment period (e.g., `Father (ITR AY 2026-27)`).
   - **Annual Amount (INR ₹):** Annual income amount in INR (`>= 0`).
3. Click **Upload Evidence** below the income row:
   - **Required Evidence Label:** `ITR, Form 16, Salary Certificate, or CA Income Statement`
   - **Document Categories:** `Income Tax Return (ITR)` (`itr`, default), `Salary Certificate / Form 16` (`salary_certificate`), or `CA Income Statement` (`income_statement`).

### Fictional Worked Example
- **Income Category:** `Gross Total Income` | **Earned By:** `Ramesh Kumar (ITR AY 2026-27)` | **Annual Amount INR:** `₹18,00,000` → At `1 USD = ₹84.50`, **Annual USD:** `$21,301.78 USD`.
- If Confirmed Assets (`I + II + V`) total `₹1,10,00,000`, Net Worth remains **`₹1,10,00,000` (`$130,177.51 USD`)** — the `₹18,00,000` is **never added**.

## 5. Expected Result
- Displayed in its own segregated summary row (`Annexure III Subtotal (Excluded from Net Worth)`), converted to FC and written in words separately (`annualIncomeWords`).
- Included in supporting evidence checks (`MISSING_SUPPORTING_DOCUMENTS` if an income row lacks ITR/income evidence).

## 6. Common Mistakes
- **Expecting Net Worth to increase when adding an income row:** The app intentionally excludes Annexure III from `totalAssetsINR` and `totalAssetsFC`.
- **Entering monthly salary instead of annual income:** Enter the **annual** figure (`12 months` or ITR Gross Total Income).
- **Assuming presentation format is finalized (`UNRES-INC-001`):** Whether annual income appears on the main page or strictly inside supporting schedules remains marked **PENDING CA APPROVAL (`UNRES-INC-001`)**.

## 7. Frequently Asked Questions

**Q: Why is `Annual Income` excluded even though visa officers ask for parents' ITR?**
Consulates ask for *both* asset solvency (Balance Sheet / Net Worth) and earning stability (Income / ITR). Keeping them separate prevents misstating recurring earnings as accumulated capital assets (`R-INC-001`).

**Q: If a retired parent has no annual income rows, can Annexure III remain empty?**
Yes. Only actual income rows added in Annexure III require supporting ITR/salary/income evidence.

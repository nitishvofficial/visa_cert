---
document_id: kb-09-financial-calculations
title: Financial Calculations, Currency Conversion & Rounding Policy
category: calculations, rounding
rag_ingestion_order: 12
role_scope: beginner_ca, intermediate_ca, signing_ca
contains_pending_rules: true
related_docs:
  - ../VISACERT_AI_KNOWLEDGE_BASE.md
  - ../UNRESOLVED_BUSINESS_RULES.md
  - 04_annexure_I_property.md
  - 05_annexure_II_bank_balances.md
  - 06_annexure_III_income.md
  - 07_annexure_IV_education_loans.md
  - 08_annexure_V_investments.md
---

# 09 — Financial Calculations, FX & Rounding Policy

## 1. What It Means
VisaCert Studio calculates ownership adjustments, annexure subtotals, Net Worth, foreign currency equivalents, rounding discrepancies, and amount-in-words deterministically using exact Decimal arithmetic (`decimal.js` on frontend, Python `Decimal` on backend) with `ROUND_HALF_UP` commercial rounding to 2 decimal places.

## 2. Why It Is Needed
Standard JavaScript `number` math introduces binary floating-point drift (e.g., `0.1 + 0.2 = 0.30000000000000004`), and summing pre-rounded foreign currency rows often differs from converting the unrounded INR sum by `$0.01+` (`UNRES-ROUND-001`). Financial certificates require exact, reproducible math across screen, API, and PDF.

## 3. Where to Find It
- **FX Setup:** `Certificates → Step 4 (Currency & FX Rate)` (`CurrencyStep`).
- **Live Totals & Delta Ribbon:** `Certificates → Step 6 (Sources of Funds)` footer.
- **Executive Summary & Reconciliation Checks:** `Certificates → Step 7 (Summary & Certificate)` and `Review & Approval`.
- **Authoritative Server Calculation:** `POST /api/calculations/evaluate` (`backend/app/calculations/service.py`).

## 4. How Calculations Work (Step-by-Step)

### A. Ownership Adjustment
For every row in Annexures I–V (`0 < ownershipPercentage <= 100`, defaulting to `100` if omitted):
$$\text{Effective INR} = \text{Round}_2\left(\frac{\text{Gross Amount INR} \times \text{Ownership \%}}{100}\right)$$
Both frontend and backend reject `0%`, negative shares, or shares `> 100%`.

### B. Net Worth vs. Segregated & Quarantined Items
1. **Confirmed Net Worth (`I + II + V`):**
   $$\text{Total Assets INR} = \text{Effective INR}_{\text{I}} + \text{Effective INR}_{\text{II}} + \text{Effective INR}_{\text{V}}$$
2. **Annexure III (Annual Income):** Summed separately (`R-INC-001`). **Never** added to Net Worth.
3. **Annexure IV (Sanctioned Education Loan):** Summed separately when Student Visa `educationLoanAvailed = Yes` (`R-LOAN-001` / `UNRES-LOAN-001`). **Never** added to or deducted from Net Worth.

### C. Currency Conversion & Approach B vs. Approach A (`UNRES-ROUND-001`)
- **Row-level FC:** $\text{Round}_2(\text{Effective INR} / \text{Exchange Rate})$.
- **Approach A ($S_{display}$):** Sum of displayed rounded FC rows.
- **Approach B ($S_{conv}$, provisional policy):** Sum of unrounded Effective INR divided by Exchange Rate, rounded half-up to 2 decimal places.
- **Rounding Delta ($\Delta$):** $|S_{display} - S_{conv}|$.

**Fictional Worked Discrepancy Example (`1 USD = ₹84.50`):**
- Property (`₹60,00,000`): `$71,005.92`
- Bank Balance (`₹15,00,000`): `$17,751.48`
- Family Savings (`₹35,00,000`): `$41,420.12`
- Sum of displayed rows ($S_{display}$): **`$130,177.52 USD`**
- Aggregate conversion ($S_{conv}$, `₹1,10,00,000 / 84.50`): **`$130,177.51 USD`**
- **Delta ($\Delta$):** **`$0.01 USD`**

### D. Exchange Rate Source & Date Rules
- Offline catalog (`COUNTRY_CURRENCY_CATALOG`) provides **non-overwriting indicative rates** (`USD 84.50`, `GBP 108.20`, `EUR 91.80`, `CAD 61.75`, `AUD 54.80`, `NZD 50.40`, `SGD 63.10`, `INR 1.00`) plus custom 3-letter ISO override (`AED`, `JPY`, etc.). Manually entered rates are never overwritten automatically.
- If `Exchange Rate Effective Date > Certificate Report Date`, **neither date is auto-changed**. A warning is raised and CA confirmation (`fxDateConfirmed`) is required before approval (`FX_DATE_AFTER_REPORT_DATE`).

### E. Amount in Words
Supports international numbering (`USD`, `GBP`, `EUR`, `CAD`, `AUD`, `NZD`, `SGD`) and Indian numbering (`INR`: Lakhs/Crores), preserving exact minor units (`Cents`, `Pence`/`Penny`, `Paise`/`Paisa`). Unsupported ISO codes output fallback `<CODE> <amount> only`.

## 5. Expected Result
- Frontend `computeCentralFinancialReport` and backend `aggregate_certificate_annexures` match to the exact paise and cent.
- Discrepancies are openly displayed (`UNRES-ROUND-001`) — never hidden or patched by silently altering an asset by `$0.01`.
- Summary and PDF label totals **PROVISIONAL ASSETS (NET WORTH — APPROACH B)** until CA approval + policy confirmation.

## 6. Common Mistakes
- **Trying to force row totals to equal the aggregate total by tweaking asset INR values:** Never falsify or tweak valuations to hide a `$0.01` rounding difference. Disclose the delta and let the CA confirm Approach B in Review & Approval.
- **Forgetting to click `Apply Rate` after editing the exchange rate on Step 4:** If financial rows already exist, changing the FX rate prompts a confirmation dialog to recalculate all rows.
- **Entering `0` in Ownership Share %:** Must be strictly `> 0` and `<= 100`.

## 7. Frequently Asked Questions

**Q: Why does a `$0.01` discrepancy block CA approval even when Approach B is already selected?**
Under `UNRES-ROUND-001` (**PENDING CA APPROVAL**), Approach B is only a **provisional** default. When $\Delta > 0$, a CA must explicitly inspect and confirm Approach B in **Review & Approval** (`roundingPolicyConfirmed`) before the certificate can be approved.

**Q: What if $\Delta = 0.00$?**
Zero numerical discrepancy clears the `$0.01` delta blocker, **but does not imply certificate approval** — checklist, statutory wording, supporting evidence, and reviewer name still require explicit CA action.

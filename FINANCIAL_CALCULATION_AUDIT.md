# Project Bala — Financial Calculation Audit

**Audit Date:** 2026-11-29  
**Arithmetic Reference Oracle:** Independent `decimal.js` (`precision: 30`, `Decimal.ROUND_HALF_UP`) — zero JavaScript floating-point arithmetic used.

---

## 1. Calculation Engine Verification Scope

- Source modules inspected: [`currency-converter.ts`](file:///E:/project2/CA/src/domain/calculations/currency-converter.ts), [`discrepancy-engine.ts`](file:///E:/project2/CA/src/domain/calculations/discrepancy-engine.ts), [`financial-aggregator.ts`](file:///E:/project2/CA/src/domain/calculations/financial-aggregator.ts), [`financial-engine.ts`](file:///E:/project2/CA/src/domain/calculations/financial-engine.ts).
- **Mandatory Rules Checked:**
  1. `Net Worth = Annexure I + Annexure II + Annexure V` (confirmed assets only).
  2. `Annexure III` (Annual Family Income) strictly segregated and **never** added to Net Worth.
  3. `Annexure IV` (Education Loan) conditional on Student Visa (`educationLoanAvailed = true`) and quarantined under `pending_ca_review`.
  4. Dynamic recalculation when exchange rate or any row changes.
  5. Subtotal rounding discrepancy engine preserves three-state independence (`hasDiscrepancy`, `accountingApprovalStatus: 'unresolved'`, `certificateFinalEligibility: 'provisional_only'`).

---

## 2. Independent Verification Calculations

| Test Dataset | Calculation Formula (Decimal Oracle) | Expected Oracle Output | Observed App / Browser / PDF Output | Accounting Policy Status |
|---|---|---|---|---|
| **Student Visa (`TC-P6-01`, USD @ ₹85.00)** | Ann I (`15,000,000 + 5,000,000` = `20,000,000`) + Ann II (`2,500,000 + 1,000,000` = `3,500,000`) + Ann V (`1,500,000 + 500,000 + 800,000` = `2,800,000`) = `26,300,000 INR`; USD = `round2(26,300,000 / 85)` = `309,411.7647...` | `₹2,63,00,000` / **`$309,411.76 USD`**; Income `₹20,50,000` (`$24,117.65`); Loan `₹45,00,000` (`$52,941.18`) | Live UI ribbon: `₹ 2,63,00,000 = $ 309,411.76 USD`; PDF Page 1 exact match on all tables & totals | Mathematically verified; Loan policy **Provisional (`UNRES-LOAN-001`)** |
| **Student Visa FX Switch (`TC-P5-02`, GBP @ ₹108.20)** | `round2(26,300,000 / 108.20)` = `243,068.39186...` | **`£243,068.39 GBP`** | Live UI ribbon updated immediately to `₹ 2,63,00,000 = £ 243,068.39 GBP` | Mathematically verified |
| **Australia AUD Edit (Chrome Check, AUD @ ₹55.50)** | `round2(5,550,000 / 55.50)` | **`A$100,000.00 AUD`** | Live UI ribbon: `₹ 55,50,000 = A$ 100,000.00 AUD` | Mathematically verified |
| **1-Cent Discrepancy (`TC-P9-01`, `3 × ₹1,00,000 @ ₹84.50`)** | Each row: `round2(100,000 / 84.50)` = `1,183.43`; `S_display = 3 × 1,183.43 = 3,550.29`; `S_conv = round2(300,000 / 84.50) = 3,550.30`; `Δ = |3,550.29 - 3,550.30| = 0.01 USD` | `Total = $3,550.30 USD`, `hasDiscrepancy = true`, `Δ = $0.01 USD`, `unresolved` | UI banner: `Rounding Delta: $0.01 USD`; `disc_student.pdf` Page 1 prints discrepancy callout cleanly (modulo `DEFECT-03` icon glyph) | Mathematically verified; Rounding policy **Provisional (`UNRES-ROUND-001`, Approach B)** |
| **Tourist Demo Profile (`TC-P7-02`, GBP @ ₹108.20)** | Ann I (`14,200,000`) + Ann II (`2,800,000 + 950,000`) + Ann V (`1,650,000`) = `19,600,000 INR`; `round2(19,600,000 / 108.20)` = `181,146.02587...`; Income `780,000 / 108.20 = 7,208.87` | `₹1,96,00,000` / **`£181,146.03 GBP`**; Income `₹7,80,000` (`£7,208.87`); Zero Loan | PDF Pages 1–2 match exact numbers (`£181,146.03 GBP`, `£7,208.87 GBP`) | Mathematically verified (`UNRES-ROUND-001` unresolved even at `Δ = £0.00`) |
| **Empty & Boundary Row Delete (`TC-P8-01`)** | Delete all rows -> `0`; add 100 rows ending with `123456.78 + 100000 + 100000 + 50000` = `373,456.78 INR`; `round2(373,456.78 / 84.50) = 4,419.60686...` | **`$4,419.61 USD`** | Live UI: `₹ 3,73,456.78 = $ 4,419.61 USD` across 100 interactive rows | Mathematically verified |

---

## 3. Audit Conclusion

- **Mathematical Implementation:** **Verified Accurate** (`decimal.js` half-up rounding, zero binary floating-point drift, instantaneous FX propagation, `88/88` automated tests passing including `TC-CALC-01`..`10` and `TC-ANNEX-03` in `9.71ms`).
- **Accounting Policy Approval Status:** **Strictly Provisional / Unapproved by CA** (`accountingApprovalStatus: 'unresolved'`, `certificateFinalEligibility: 'provisional_only'` remain enforced across code, UI, and PDFs).

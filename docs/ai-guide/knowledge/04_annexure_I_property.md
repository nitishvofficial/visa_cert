---
document_id: kb-04-annexure-1-property
title: Annexure I — Immovable Property of the Family
category: annexure_1, assets
rag_ingestion_order: 7
role_scope: beginner_ca, intermediate_ca, audit_staff
contains_pending_rules: false
related_docs:
  - ../VISACERT_AI_KNOWLEDGE_BASE.md
  - 09_financial_calculations.md
  - 10_evidence_management.md
---

# 04 — Annexure I: Immovable Property of the Family

## 1. What It Means
Annexure I captures family-owned real estate assets (residential houses, flats, plots, agricultural land, commercial buildings) that contribute directly to **Confirmed Net Worth**.

## 2. Why It Is Needed
Immovable property typically makes up the largest portion of Indian family net worth shown to visa officers as proof of financial solvency and home-country economic ties.

## 3. Where to Find It
- **Edit rows & upload inline:** `Certificates → Step 6 (Sources of Funds) → Annexure I: Immovable Property of the Family` (`#annexure-1`).
- **Central evidence summary:** `Financial Records` sidebar tab.

## 4. How to Use It (Step-by-Step)
1. Click **+ Add Property Row**.
2. Fill in each column:
   - **Property Type:** Select preset (`Residential Flat`, `Open Plot`, `Independent House`, `Residential Villa`, `Agricultural Land`, `Commercial Property`) or choose `Other (Specify)` and enter a custom type.
   - **Measurement:** Physical area (e.g., `2400 sq.ft`).
   - **Address:** Property location/municipal address.
   - **Held In Name Of:** Registered owner name(s) per Sale Deed / Title Deed.
   - **Relationship:** `Self`, `Father`, `Mother`, `Spouse`, or `Other`.
   - **Share %:** Applicant/family ownership percentage (`> 0` and `<= 100`; defaults to `100` if blank).
   - **Valuation (INR ₹):** Market valuation in INR (`>= 0`).
3. Inspect the auto-computed **Effective INR** / **Valuation (FC)** and attach supporting proof via the **Upload Evidence** button directly below that row:
   - **Required Evidence Label:** `Property Title Deed / Sale Deed, ownership proof, or Registered Valuer Report`
   - **Document Categories:** `Property Title Deed / Sale Deed` (`property_document`, default) or `Registered Valuer Report / Valuation Document` (`valuation_report`).

### Fictional Worked Example
- **Property Type:** `Residential House` | **Measurement:** `2400 sq.ft` | **Address:** `Banjara Hills, Hyderabad`
- **Held In Name Of:** `Ramesh Kumar` | **Relationship:** `Self` | **Share %:** `100`
- **Gross INR:** `₹60,00,000` → **Effective INR:** `₹60,00,000` → At `1 USD = ₹84.50`, **FC:** `$71,005.92 USD`.
- **Joint Holding Example (`50%`):** Gross `₹60,00,000` at `50%` Share → **Effective INR** = `₹30,00,000` → **FC:** `$35,502.96 USD`.

## 5. Expected Result
- Annexure I subtotal adds directly into `Summary of Sources of Funds (Annexure - I)` and **Confirmed Net Worth (`I + II + V`)**.
- Detailed property rows print cleanly in the PDF annexure schedule using ownership-adjusted Effective INR.

## 6. Common Mistakes
- **Entering `0%` in Share %:** Rejected on both frontend and backend (`0 < ownershipPercentage <= 100`).
- **Keeping `100%` when `Held In Name Of` includes `&` (joint owner):** The engine emits `JOINT_OWNERSHIP_100PCT` warning to verify whether ownership percentage should be split (e.g., `50%`).
- **Uploading one property's deed and expecting it to cover a second property row:** Every property row is tracked individually by `annexureRowId`.

## 7. Frequently Asked Questions

**Q: Can I attach both a Sale Deed and a Valuation Report to the same property row?**
Yes. Every distinct filename/size file uploads cleanly and links to that specific row ID without overwriting prior files.

**Q: Does adding a ₹0 valuation row work?**
`₹0` rows trigger a `ZERO_AMOUNT_ROW` warning (`Total confirmed assets must be > ₹0` before continuing or approving).

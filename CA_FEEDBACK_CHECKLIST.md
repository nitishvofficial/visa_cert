# Project Bala (VisaCert Studio) — CA Demonstration Feedback Checklist

**Reviewer (Practicing CA):** \_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_  **ICAI M.No.:** \_\_\_\_\_\_\_\_\_\_\_\_  **Date:** \_\_\_\_\_\_\_\_\_\_\_\_

Use this checklist during the live demonstration and inspection of `docs/samples/Sample_Student_Visa_Certificate_DEMO.pdf` and `docs/samples/Sample_Tourist_Visa_Certificate_DEMO.pdf` to validate calculations, statutory wording, annexure structure, and usability.

---

## 1. Critical Unresolved Accounting Policies (Pending CA Decision)

- [ ] **`UNRES-LOAN-001` — Education Loan Treatment (Annexure IV, Student Visa):**
  - *Current Prototype Behavior:* Strictly quarantined under `pending_ca_review`; never added to or deducted from Net Worth.
  - **CA Decision Needed:** Should a sanctioned education loan be (a) reported solely in a standalone funding schedule, (b) added to total financial capacity, or (c) deducted as a liability?
  - *CA Remarks:* \_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_

- [ ] **`UNRES-ROUND-001` — Subtotal Rounding Policy (Sum of Rounded Rows vs. Converted Aggregate):**
  - *Current Prototype Behavior:* Uses aggregate conversion rounded to 2 decimals (`Approach B`) provisionally, flags any Δ > 0 in currency units, and keeps `accountingApprovalStatus` locked as `'unresolved'`.
  - **CA Decision Needed:** Do you prefer **Approach A** (column subtotal equals sum of printed rounded rows) or **Approach B** (total INR converted at exchange rate, with optional rounding note)?
  - *CA Remarks:* \_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_

- [ ] **`UNRES-NOTE-001` — Dynamic Country in Note 4 & Certificate Body:**
  - *Current Prototype Behavior:* Replaces literal *"the United States of America"* with selected destination country (`{{proposedCountryOfVisit}}`) and tags `[ADAPTATION - PENDING CA APPROVAL]`.
  - **CA Decision Needed:** Approve dynamic country wording across US, UK, Canada, Schengen, Australia, and other jurisdictions, or specify country-specific legal clauses.
  - *CA Remarks:* \_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_

- [ ] **`UNRES-NOTE-002` — Note 1 Rounding Disclaimer vs. Printed Cents/Pence:**
  - *Current Prototype Behavior:* Uses *"foreign currency amounts are rounded off to two decimal places"* to match printed 2-decimal outputs instead of literal *"nearest units of denomination"*.
  - **CA Decision Needed:** Confirm preferred wording for Note 1 on signed certificates.
  - *CA Remarks:* \_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_

---

## 2. Financial Calculations & Rules Validation

- [ ] Net Worth formula `Annexure I + Annexure II + Annexure V` matches practice expectations.
- [ ] Annexure III (Annual Family Income) separation from capital Net Worth (`R-INC-001`) is clear and acceptable; confirm preferred presentation placement (`UNRES-INC-001`: summary page table vs. annexure-only).
- [ ] Joint / partial ownership percentage calculation (`row INR × ownership %`) handles family co-owned assets accurately.
- [ ] Manual exchange-rate editing, RBI/SBI reference source note, and instant recalculation are clear.
- [ ] Amount-in-words output matches Indian statutory / visa officer phrasing (`Lakhs/Crores` for INR; `Dollars & Cents` / `Pounds & Pence` for FX).

---

## 3. Statutory Certificate Wording & PDF Quality

- [ ] CA firm letterhead header, Partner vs. Individual capacity wording, FRN, Membership No., Place, Date, Seal box, and UDIN placement meet ICAI standards.
- [ ] **Student Visa PDF (`Sample_Student_Visa_Certificate_DEMO.pdf`):** Wording, salutation, Net Worth table, segregated Income table, quarantined Loan table, statutory notes, and Annexure schedules are complete with zero overlaps or missing details.
- [ ] **Tourist Visa PDF (`Sample_Tourist_Visa_Certificate_DEMO.pdf`):** Inviter background switching (Employed vs. Student), pronoun handling (`his`/`her`, `Son`/`Daughter`), Purpose dropdown options, and Multi-Applicant passport table meet visa submission practice (`UNRES-REL-001`: non-parent relationships like Spouse/Sibling).
- [ ] `DEMO — FICTIONAL DATA` and prototype disclaimers are unmistakable during evaluation.

---

## 4. Annexures I–V Coverage & Missing Fields

- [ ] **Annexure I (Immovable Property):** Property type presets + Other, measurement, address, held-in name, relationship, ownership %, INR valuation are sufficient.
- [ ] **Annexure II (Bank Balances):** Savings / FD / Current account dropdown, Bank Name, Account/FDR Ref, ownership %, INR are sufficient.
- [ ] **Annexure III (Annual Income):** Salary, Rental, Agricultural, Business/Profession, Gross Total Income, Others cover common ITR categories.
- [ ] **Annexure IV (Education Loan):** Bank Name, Sanction Account/Ref, Branch, Borrower(s), Limit INR cover required sanction letter details.
- [ ] **Annexure V (Family Savings):** Gold (`held in`, `grams`), LIC Policy (`held in`, `policy no.`, `insurer`), PF Account No., Shares/Demat, and Others cover required schedules.
- [ ] Missing practitioner needs? *(e.g., direct foreign currency accounts `UNRES-ASSET-001`, co-sponsor passports on Student Visa `UNRES-PASS-001`, mutual funds / PPF / NSC breakdown, valuation date per asset)*:
  \_ \_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_

---

## 5. End-to-End Workflow & Practice Usability

- [ ] Welcome screen access options (**Login**, **Sign Up**, **Continue as Guest** + save prompt) match expectations for the initial blueprint.
- [ ] Adding, editing, and deleting rows in Annexures I–V and Tourist Applicants is fast and intuitive for article assistants / staff.
- [ ] Tab-scoped `sessionStorage` privacy behavior (auto-cleared on tab close unless exported to `.enc.json`) aligns with firm client confidentiality requirements, or specify desired persistence workflow for the next phase.
- [ ] Overall verdict from CA for next steps:
  - [ ] Proceed to finalize accounting rules & certificate wording fixes first
  - [ ] Approved structure for controlled firm trial after unresolved items are signed off
  - [ ] Major template / data model revisions needed *(attach notes)*

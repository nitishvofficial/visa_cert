# Project Bala — Live CA Demonstration Sign-Off Checklist

**Target Milestone:** Live CA Demonstration Sign-Off  
**Current E2E Readiness Status:** **`C. NOT READY – BLOCKING DEFECTS FOUND`** (`DEFECT-01` blocks manual Tourist Visa progression)

---

## 1. Engineering Pre-Demo Gate Checklist

- [x] Unit & integration suite passing (`88/88` across `20` suites, `tsc --noEmit` = `0` errors)
- [x] Vite production build succeeds cleanly (`96.65 kB` main bundle / `29.02 kB` gzip)
- [x] Zero `console.error`, zero uncaught `pageerror`, zero external network requests in Chrome & Edge
- [x] Welcome Screen (`Login`, `Sign Up`, `Continue as Guest`, save prompt, no-cloud disclosure) verified in Chrome
- [x] Full manual Student Visa workflow (`₹2,63,00,000` / `$309,411.76 USD`, separate `₹20,50,000` income, quarantined `₹45,00,000` loan) verified end-to-end with downloadable PDF
- [x] Explicit 1-cent rounding discrepancy (`$0.01 USD`) and 100-row UI responsiveness verified in live browser
- [x] Session reload recovery, `SecurityError` storage fallback, zero `localStorage`, and client deletion purge verified
- [ ] **FIX REQUIRED BEFORE DEMO (`DEFECT-01`):** Manual Tourist Visa workflow passes Step 5 (`Client Details`) cleanly for both `Employed` and `Student` inviters without hidden validation errors
- [ ] *(Recommended Polish, awaiting approval)* Wrap mobile `<PrintableCertificateSheet>` tables in `overflow-x-auto` (`DEFECT-02`) and replace `'⚠️ '` emoji with ASCII `[WARNING]` or `[Pending CA Review]` inside PDF strings (`DEFECT-03`)
- [ ] *(Optional Host Limitation)* Run Mozilla Firefox validation on a host with Firefox installed

---

## 2. Chartered Accountant Review & Sign-Off Items (Remains Unresolved Pending CA Meeting)

Do not mark resolved without explicit practicing CA confirmation:

- [ ] **`UNRES-LOAN-001`:** Sanctioned Education Loan treatment (standalone annexure vs. capacity addition vs. liability deduction).
- [ ] **`UNRES-ROUND-001`:** Subtotal rounding presentation (Approach A column display sum vs. Approach B total INR aggregate conversion).
- [ ] **`UNRES-NOTE-001`:** Dynamic destination country substitution wording in Note 4 and tourist clauses.
- [ ] **`UNRES-NOTE-002`:** Note 1 disclaimer wording (*"nearest units of denomination"* vs. *"two decimal places"*).
- [ ] **Secondary Open Questions (`UNRES-INC-001`, `UNRES-PASS-001`, `UNRES-ASSET-001`, `UNRES-REL-001`):** Income placement, student sponsor passports, foreign currency holdings, and non-parent invitee wording.

**CA Sign-Off:** \_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_  **Date:** \_\_\_\_\_\_\_\_\_\_\_\_  
**Engineering Next-Step Approval:** Approve fixing `DEFECT-01` (and optionally `DEFECT-02` / `DEFECT-03`)? **[ YES / NO ]**

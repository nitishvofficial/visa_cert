# Project Bala — Project Overview

**Document ID:** `DOC-OVERVIEW-001`  
**Current Version:** `1.0.0` (Milestone 3 Verified)  
**Last Updated:** 2026-10-17T23:53:00+05:30  
**Target Audience:** Project Owner, Chartered Accountants, Software Engineers  

---

## 1. What Project Bala (VisaCert Studio) Does

**VisaCert Studio** (provisional product branding for the Project Bala codebase) is a specialized, browser-based financial certificate generation web application designed specifically for **Chartered Accountants (CAs)** in India.

* **Provisional Product Name:** VisaCert Studio
* **Product Tagline:** *"Financial Certificates, Clearly Prepared."*
* **Repository Identifier:** `project-bala` (unchanged)

In professional CA practice, international visa applicants (such as students traveling abroad for university education or parents visiting children abroad) require formal, legally attested certificates demonstrating their financial standing, assets, and liquidity. Today, CAs compile these reports manually in Microsoft Word or Excel. This manual process is:
- **Error-Prone:** Subject to arithmetic mistakes, binary floating-point rounding drift, and currency conversion discrepancies.
- **Labor-Intensive:** Requires typing repetitive legal text, manual exchange rate arithmetic, and manual translation of multi-million figures into statutory words.
- **Inconsistent:** Lacks standardized layout, font hierarchy, and statutory ICAI compliance formatting.

VisaCert Studio automates the entire end-to-end workflow through a structured 7-step wizard, performs deterministic multi-currency financial calculations, enforces statutory ICAI validation rules, and generates print-ready, professional certificates.

---

## 2. Supported Certificate Workflows

The system supports two distinct certificate paths:

### 1. Student Visa — Certificate of Financial Capacity
* **Purpose:** Proves to foreign university admission offices and immigration authorities (e.g., US USCIS/Embassy, UK Visas and Immigration, Canada IRCC) that the student's family possesses adequate liquid funds, property, and funding to pay tuition and living expenses.
* **Key Components:**
  - Single student applicant details and relationship to sponsors (`S/o`, `D/o`, `W/o`).
  - Immovable Property (Annexure I), Bank Balances (Annexure II), Family Savings (Annexure V).
  - Segregated Annual Family Income (Annexure III, excluded from Net Worth).
  - Quarantined Sanctioned Education Loan facility (Annexure IV, labeled `[Pending CA Review]`).
  - Total confirmed financial capacity written in numbers and formal legal words.

### 2. Tourist Visa — Net Worth Certificate
* **Purpose:** Demonstrates financial solvency and strong economic ties to India for individuals (often parents) applying for visitor visas, convocation attendance, or family visits.
* **Key Components:**
  - Multi-applicant dynamic table (`R-APP-001`): allows adding both parents (Father and Mother) or family members with independent passport numbers.
  - Foreign inviter profile: captures host address, status (`employed` vs. `student`), and dynamic template pronoun resolution (`his` vs. `her`).
  - Cumulative family property, liquid bank balances, and investments.

---

## 3. Core Architectural Principles

1. **Spec-Driven Development (SDD):** Software is built strictly against explicit specifications derived from `Project Bala.pdf`. No business, legal, or accounting policy is ever invented.
2. **Deterministic Decimal Precision:** Standard JavaScript binary floating-point numbers (`0.1 + 0.2 === 0.30000000000000004`) are forbidden for financial arithmetic. The engine uses `decimal.js` for exact 2-decimal calculations.
3. **Absolute Client-Side Privacy (`NFR-PRIV-001`):** Client financial records, property valuations, bank accounts, and passport numbers never leave the user's browser. There is zero remote backend transmission, zero third-party telemetry, and zero writes to permanent `localStorage`.
4. **Defensive Separation of Unresolved Accounting Rules:** Ambiguities (such as whether education loans should be added or deducted, or whether rounding discrepancies affect legal validity) are quarantined behind software safeguards and labeled `[Pending CA Review]`.

---

## 4. Current Implementation Status

| Component | Status | Details |
| :--- | :---: | :--- |
| **Specifications (`specs/`)** | **Approved** | 9 comprehensive specifications covering all requirements, schemas, rules, templates, and tests. |
| **Calculation Engine (`src/domain/calculations/`)** | **Frozen** | High-precision currency conversion, commercial half-up rounding, rounding discrepancy tracking, income segregation, and loan quarantine. |
| **Amount-in-Words (`src/domain/words/`)** | **Frozen** | Multi-currency translation supporting USD, GBP, EUR, CAD, AUD, NZD, SGD, and INR. Verifies benchmark `737473.47 USD`. |
| **Validation Schemas (`src/domain/validation/`)** | **Frozen** | Zod schemas for CA Details, Currency Config, Student Visa, and Tourist Visa models. |
| **Application Foundation (`src/state/`, `src/components/`)** | **Complete** | React + TypeScript + Vite app shell, 7-step wizard state machine, `sessionStorage` draft persistence, and quota fallback. |
| **VisaCert Studio Design System (`src/index.css`)** | **Complete** | Ivory/Deep Emerald palette, WCAG AAA contrast, responsive form cards, and formal preview sheets. |
| **Dynamic Annexure Form Interface (`src/components/WizardShell.tsx`)** | **Complete** | Interactive dynamic tables for adding/removing rows across Annexures I–V with instant reactive currency recalculation. |
| **Summary & Preview Screen (`src/components/WizardShell.tsx`)** | **Complete** | Executive summary table, discrepancy alert banners, amount in words, and interactive certificate draft preview sheet. |
| **PDF Generation Engine** | *Planned (Phase 3)* | Downloadable vector PDF document export. |

---

## 5. What Is Explicitly Not Yet Implemented

To maintain strict milestone boundaries, the following capabilities are deferred to subsequent approved milestones:
- Client-side vector PDF generation (`pdfmake` integration).
- Remote authentication or backend cloud synchronization (deferred by architectural specification `NFR-PRIV-001`).
- Final statutory certification claims (the prototype remains strictly a provisional demonstration draft).

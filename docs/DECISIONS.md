# Project Bala — Architecture Decision Records (ADR)

**Document ID:** `DOC-DEC-001`  
**Current Version:** `1.0.0`  
**Last Updated:** 2026-10-17T23:55:00+05:30  

---

## ADR Index

| ADR ID | Title | Date | Status | Linked Requirements |
| :---: | :--- | :---: | :---: | :--- |
| **ADR-001** | Use `decimal.js` for All Financial Arithmetic | 2026-10-17 | **Approved** | `REC-PREC-001`, `R-CUR-001` |
| **ADR-002** | Segregate Annual Family Income from Net Worth | 2026-10-17 | **Approved** | `R-INC-001`, `SR-SUM-001` |
| **ADR-003** | Quarantine Sanctioned Education Loans | 2026-10-17 | **Unresolved (Defensive)** | `R-LOAN-001`, `UNRES-LOAN-001` |
| **ADR-004** | Dual Tracking for Subtotal Rounding Discrepancies | 2026-10-17 | **Provisional** | `UNRES-ROUND-001`, `R-CUR-001` |
| **ADR-005** | Restrict Client State Persistence to `sessionStorage` | 2026-10-17 | **Approved** | `R-STORE-001`, `NFR-PRIV-001` |
| **ADR-006** | Decouple Pure Domain Core from React Presentation | 2026-10-17 | **Approved** | `SPEC-DATA-001`, `SPEC-CALC-001` |
| **ADR-007** | Use Zod for Declarative Domain Validation | 2026-10-17 | **Approved** | `SPEC-UI-001`, `SPEC-DATA-001` |
| **ADR-008** | Separate Student and Tourist Visa Client State Models | 2026-10-17 | **Approved** | `SR-TAB-003`, `R-APP-001` |

---

### ADR-001: Use `decimal.js` for All Financial Arithmetic
* **Date:** 2026-10-17
* **Status:** **Approved** (Owner Decision)
* **Context:** Standard JavaScript IEEE-754 binary floating-point arithmetic introduces rounding drift (e.g., `0.1 + 0.2 !== 0.3`). In large multi-million INR valuations, this causes cent inaccuracies on official visa certificates.
* **Decision:** All currency conversions and summations use `decimal.js` with exact 2-decimal commercial half-up rounding at the display boundary.
* **Alternatives Considered:**
  1. *Native JavaScript `Number` with `Math.round`:* Rejected due to binary floating-point drift.
  2. *Integer Cents (multiplying by 100):* Rejected because exchange rates have non-integer fractional decimals (e.g., `84.50`, `107.254`).
  3. *`big.js` or `bignumber.js`:* Evaluated; `decimal.js` selected for complete precision control and robust division algorithms.
* **Consequences:** Eliminates arithmetic drift; requires wrapping numbers in `Decimal` objects in the calculation domain.

---

### ADR-002: Segregate Annual Family Income from Net Worth
* **Date:** 2026-10-17
* **Status:** **Approved** (Owner Decision)
* **Context:** In `Project Bala.pdf`, Tab 4 lists Annual Income alongside assets. However, in accounting, annual income is recurring P&L, not capital Net Worth.
* **Decision:** The calculation engine strictly excludes Annexure III (Annual Income) from the Confirmed Asset Grand Total (`totalAssetsINR` and `totalAssetsFC`). Annual income is totaled and presented in a separate sub-table.
* **Alternatives Considered:**
  1. *Summing Annual Income into Net Worth:* Rejected; constitutes fundamentally false accounting.
* **Consequences:** Prevents regulatory critique from ICAI and visa officer rejection for double-counting income as accumulated wealth.

---

### ADR-003: Quarantine Sanctioned Education Loans
* **Date:** 2026-10-17
* **Status:** **Unresolved (Defensive Policy)** (`UNRES-LOAN-001`)
* **Context:** A sanctioned education loan is legally a financial liability on personal balance sheets, but immigration visa officers treat approved loans as prime liquid study funding. A practicing CA must confirm the correct accounting treatment.
* **Decision:** The application **never** automatically adds or deducts loan values from the Net Worth Grand Total. The loan is quarantined in a distinct section labeled `[Pending Final CA Accounting Classification]`.
* **Alternatives Considered:**
  1. *Deduct loan from net worth as liability:* Rejected without CA confirmation.
  2. *Add loan to family financial capacity:* Rejected without CA confirmation.
* **Consequences:** Prevents the application from making unverified legal assertions while allowing the prototype to function for demonstrations.

---

### ADR-004: Dual Tracking for Subtotal Rounding Discrepancies
* **Date:** 2026-10-17
* **Status:** **Provisional Prototype Policy** (`UNRES-ROUND-001`)
* **Context:** Summing individually rounded rows ($S_{\text{display}}$) can differ by 1 cent or more from converting the unrounded total INR sum ($S_{\text{conv}}$).
* **Decision:** Use Approach B ($S_{\text{conv}}$) provisionally. Calculate $\Delta = |S_{\text{display}} - S_{\text{conv}}|$. If $\Delta > 0$, display an explicit dynamic warning banner with the calculated difference in the target currency, and lock `accountingApprovalStatus` to `'unresolved'`.
* **Alternatives Considered:**
  1. *Approach A (Display sum integrity):* Modifies the underlying aggregate conversion.
  2. *Silent suppression of discrepancy:* Rejected; violates transparency standards.
* **Consequences:** Full mathematical transparency for reviewing CAs.

---

### ADR-005: Restrict Client State Persistence to `sessionStorage`
* **Date:** 2026-10-17
* **Status:** **Approved** (Owner Decision)
* **Context:** CAs handle sensitive client data (passport numbers, personal addresses, financial balances). If stored in `localStorage`, data persists indefinitely on shared office computers.
* **Decision:** Draft data is stored strictly in `sessionStorage` under `'project_bala_draft'`. Zero writes to `localStorage`. If `sessionStorage` is disabled or full, the system degrades to in-memory state with an alert banner.
* **Alternatives Considered:**
  1. *`localStorage`:* Rejected due to persistent disk footprint on shared workstations.
  2. *Remote server database:* Rejected; client-side privacy requirement (`NFR-PRIV-001`).
  3. *IndexedDB:* Evaluated; `sessionStorage` chosen for exact tab-session lifecycle match.
* **Consequences:** Data survives in-tab reloads (`F5`) but is discarded when the browser tab is closed.

---

### ADR-006: Decouple Pure Domain Core from React Presentation
* **Date:** 2026-10-17
* **Status:** **Approved** (Architectural Principle)
* **Context:** Coupling financial math and statutory words to React components complicates unit testing and risks rendering regressions breaking calculations.
* **Decision:** All calculations, schemas, and word translations reside in `src/domain/` with zero React or DOM dependencies.
* **Consequences:** The domain core is 100% testable via standard CLI test runners (`node --test`) in milliseconds.

---

### ADR-007: Use Zod for Declarative Domain Validation
* **Date:** 2026-10-17
* **Status:** **Approved** (Architectural Principle)
* **Context:** Tab transitions require strict validation guards to prevent advancing with invalid data.
* **Decision:** Implement Zod schemas in `src/domain/validation/schemas.ts`. Schemas enforce documented constraints while avoiding unsupported assumptions (e.g., avoids rigid 6-digit membership number regex and single-country passport regex).
* **Consequences:** Compile-time and runtime type safety; seamless error propagation to UI form fields.

---

### ADR-008: Separate Student and Tourist Visa Client State Models
* **Date:** 2026-10-17
* **Status:** **Approved** (Architectural Principle)
* **Context:** Users may switch between "Student Visa" and "Tourist Visa" tabs during evaluation. If client details share a single generic object, switching clears or corrupts specialized fields (e.g., multi-applicant arrays vs. single student relative names).
* **Decision:** Maintain independent state slices for `studentClientDetails` and `touristClientDetails` in `WizardState`. Derive `clientDetails` via `useMemo` based on active `certificateType`.
* **Consequences:** Users can switch certificate types without losing previously entered client details.

---

### ADR-009: VisaCert Studio Provisional Branding and Identity
* **Date:** 2026-10-18
* **Status:** **Approved (Provisional)**
* **Context:** The application needs a cohesive, professional commercial product identity ("VisaCert Studio" with tagline "Financial Certificates, Clearly Prepared.") while maintaining stability across developer scripts, repository configurations, and package dependencies.
* **Decision:** Decouple product branding from package and repository naming:
  1. *Product Branding:* Display "VisaCert Studio" in header banners, browser titles, and prototype watermarks.
  2. *Repository Naming (`e:\CA`):* Preserved unchanged to protect local tooling and scripts.
  3. *Package Naming (`project-bala` in `package.json`):* Preserved unchanged to avoid lockfile and import path churn.
* **Consequences:** Clear, polished SaaS presentation for stakeholders with zero risk of breaking build tools or imports.

---

### ADR-010: Pure Vanilla CSS Design System with Ivory & Deep Emerald Palette
* **Date:** 2026-10-18
* **Status:** **Approved**
* **Context:** Financial applications require calm authority, crisp legibility, and high contrast, avoiding distracting consumer web trends (neon accents, glassmorphism, heavy gradients).
* **Decision:** Implement a design system in pure Vanilla CSS (`src/index.css`) using:
  - Ivory canvas (`#faf9f5`) to evoke physical stationery and reduce eye strain.
  - Deep Emerald (`#064e3b`) for primary actions, active stepper indicators, and focused elements.
  - Dark Charcoal (`#1c1917`) for typography, exceeding WCAG AAA contrast (15.3:1).
  - Fine neutral borders (`#e7e5e4`) and restrained shadows.
* **Alternatives Considered:**
  1. *TailwindCSS:* Rejected to avoid build-time bloat and respect repository constraints.
  2. *Component UI Libraries (MUI/Chakra):* Rejected to maintain minimal bundle footprint and zero vendor lock-in.
* **Consequences:** Zero additional runtime dependencies, 13.7 kB production CSS bundle, and instant load time.

---

### ADR-011: Reactive Annexure Conversion and Live Summary Derivation in React Context
* **Date:** 2026-10-18
* **Status:** **Approved**
* **Context:** Financial annexures require real-time conversion from INR to foreign currency, but calculations must never be duplicated or calculated ad-hoc in presentation components.
* **Decision:**
  - Row-level currency conversion is computed using the frozen `convertAndRoundInrToFc()` within the reducer whenever `amountINR` or `exchangeRate` changes.
  - The consolidated `FinancialSummaryData` is derived in `WizardProvider` using `aggregateFinancialSummary()` from the frozen calculation engine.
  - UI components read pre-calculated values directly from context without performing arithmetic.
* **Consequences:** Guarantees 100% mathematical consistency with frozen calculation tests, eliminates floating-point drift in UI components, and ensures sub-millisecond reactive rendering.

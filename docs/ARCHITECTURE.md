# Project Bala — Architecture Specification & Technical Design

**Document ID:** `DOC-ARCH-001`  
**Current Version:** `1.0.0`  
**Last Updated:** 2026-10-17T23:53:30+05:30  

---

## 1. Architectural Philosophy & Layered System Model

Project Bala is architected as an **offline-first, zero-backend, client-side web application**. 

To maintain clean separation of concerns and prevent user interface state from polluting financial accounting rules, the system is strictly stratified into three decoupled architectural tiers:

```mermaid
graph TD
    subgraph Presentation_Layer ["Presentation & UI Layer (React + Vanilla CSS)"]
        A["App Root & Main Entry"] --> B["WizardShell (Stepper & Layout)"]
        B --> C["Step Views (Entry, CertSelect, CADetails, Currency, Client)"]
    end

    subgraph State_Layer ["State & Session Management Layer (React Context)"]
        D["WizardProvider (WizardContext)"]
        E["SessionStorage Adapter ('project_bala_draft')"]
        D <--> E
    end

    subgraph Domain_Layer ["Domain Core (Pure TypeScript, Zero React Coupling)"]
        F["Validation Schemas (Zod: CADetails, Currency, Client)"]
        G["Calculation Engine (Decimal.js: Currency, Aggregator, Discrepancies)"]
        H["Amount-in-Words Generator (International & Indian Scales)"]
        I["Domain Models & Type Definitions"]
    end

    C --> D
    D --> F
    D --> G
    D --> H
    F --> I
    G --> I
    H --> I
```

### Layer Isolation Rules
1. **The Domain Core is Pure:** Modules under `src/domain/` contain **zero React imports**, zero DOM dependencies, and zero side-effects. They can be executed and tested in any JavaScript runtime (Node.js, Deno, Bun, Browser, Web Worker).
2. **State Management Mediates:** The `src/state/` layer coordinates form data, triggers domain validation, serializes drafts to browser storage, and exposes hooks (`useWizard`) to React components.
3. **The Presentation Tier is Thin:** Components under `src/components/` only read state and dispatch user events. They do not contain financial math or conversion logic.

---

## 2. Module Boundaries & Responsibilities

### Tier 1: Pure Domain Layer (`src/domain/`)

#### A. Financial Calculations (`src/domain/calculations/`)
- **[currency-converter.ts](file:///e:/CA/src/domain/calculations/currency-converter.ts):** Performs division of INR valuations by exchange rates using `Decimal.js`. Enforces positive rates ($E > 0$) and non-negative amounts ($INR \ge 0$). Applies commercial half-up rounding at the display boundary.
- **[discrepancy-engine.ts](file:///e:/CA/src/domain/calculations/discrepancy-engine.ts):** Evaluates the difference between Displayed Row Sum ($S_{\text{display}}$) and Converted Aggregate Total ($S_{\text{conv}}$). If $\Delta = |S_{\text{display}} - S_{\text{conv}}| > 0$, it generates an explicit warning banner formatted in the target currency while locking `accountingApprovalStatus` to `'unresolved'`.
- **[financial-aggregator.ts](file:///e:/CA/src/domain/calculations/financial-aggregator.ts):** Consolidates rows across all five annexures. Enforces statutory accounting boundaries:
  - Confirmed Assets = Annexure I (Property) + Annexure II (Bank Balances) + Annexure V (Savings).
  - Annual Income = Annexure III (Strictly segregated, excluded from Net Worth per `R-INC-001`).
  - Sanctioned Education Loan = Annexure IV (Quarantined under `pending_ca_review` per `R-LOAN-001`).

#### B. Amount-in-Words Translation (`src/domain/words/`)
- **[amount-to-words.ts](file:///e:/CA/src/domain/words/amount-to-words.ts):** Translates arbitrary numeric figures into statutory legal wording with cents or pence. Supports international scale (Thousands, Millions, Billions) for foreign currencies (USD, GBP, EUR, CAD, AUD, NZD, SGD) and the Indian numbering scale (Lakhs, Crores) for INR. Matches the benchmark format from `Project Bala.pdf` (Page 7).

#### C. Validation Schemas (`src/domain/validation/`)
- **[schemas.ts](file:///e:/CA/src/domain/validation/schemas.ts):** Encapsulates input constraints using `zod`. Enforces documented ICAI requirements (e.g., conditional mandatory FRN when capacity is `'partner'`) while avoiding unsupported assumptions (e.g., permits 5-digit membership numbers and flexible passport formats).

---

### Tier 2: State & Storage Layer (`src/state/`)

#### A. Storage Manager (`src/state/storage.ts`)
- Implements `R-STORE-001`. Scoped strictly to `sessionStorage` under key `'project_bala_draft'`.
- **Defensive Recovery:**
  - If stored data is corrupted, catches JSON syntax errors, removes the corrupted item, and returns status `'malformed_recovered'`.
  - If storage quota is exceeded, catches `QuotaExceededError` and degrades to in-memory state with an alert banner.
  - If storage is disabled (e.g., strict privacy modes), operations fall back to volatile memory without throwing.
- **Privacy Hygiene:** Completely avoids `localStorage` and URL parameters to protect sensitive passport and asset details.

#### B. Wizard Context (`src/state/wizard-context.tsx`)
- Provides sequential navigation across the 7 wizard states: `entry` $\rightarrow$ `cert_select` $\rightarrow$ `ca_details` $\rightarrow$ `currency` $\rightarrow$ `client` $\rightarrow$ `annexures` $\rightarrow$ `preview`.
- Implements validation gates: advancing from Tab 1 (`ca_details`), Tab 2 (`currency`), or Tab 3 (`client`) executes the corresponding Zod schema. If errors are present, transition is blocked and inline errors are displayed.
- Backward navigation is always unrestricted and preserves all entered field state.
- Segregates `studentClientDetails` from `touristClientDetails` to prevent data loss when switching certificate formats.

---

### Tier 3: Presentation Layer (`src/components/`, `src/`)

- **[WizardShell.tsx](file:///e:/CA/src/components/WizardShell.tsx):** High-level view orchestrator. Renders the application header (VisaCert Studio brand and in-browser privacy badge), prototype disclaimer, storage warning alert, 7-step stepper navigation track, active step views:
  - Step 0: Guest Practitioner entry and compliance notice (`SR-AUTH-001`, `NFR-PRIV-001`).
  - Step 1: Certificate format selection (Student Visa vs. Tourist Visa).
  - Step 2: Grouped CA & Firm Details with inline Zod validation.
  - Step 3: Destination currency configuration and dynamic exchange rate notice.
  - Step 4: Branching client profile (Student single applicant with loan toggle vs. Tourist dynamic multi-applicant table per `R-APP-001` and inviter profile).
  - Step 5: Financial Annexures I–V with dynamic row add/delete and reactive INR-to-FC conversion.
  - Step 6: Executive Financial Summary and authentic formal certificate preview sheet with CA signature block.
- **[index.css](file:///e:/CA/src/index.css):** Vanilla CSS design system. Defines Ivory canvas (`#faf9f5`), Deep Emerald (`#064e3b`) actions, dark charcoal text (`#1c1917`), subtle borders (`#e7e5e4`), restrained shadows, responsive data tables, and print-ready `.cert-preview-sheet`.

---

## 3. Dependency Relationships & Rationale

| Dependency | Category | Justification |
| :--- | :---: | :--- |
| `decimal.js` | Runtime | Mandatory for financial calculations. Eliminates binary IEEE-754 floating-point drift. |
| `zod` | Runtime | Declarative schema validation for form models. Justified by `SPEC-UI-001` (Line 175). |
| `react` & `react-dom` | Runtime | Declarative UI state synchronization and component architecture. |
| `vite` & `@vitejs/plugin-react` | Dev | Modern, lightning-fast bundler and local development server. |
| `typescript` & `@types/*` | Dev | Compile-time type safety across domain interfaces and schemas. |

---

## 4. Architectural Boundaries for Unresolved Accounting Rules

```mermaid
graph LR
    subgraph Input_Sources ["User Inputs"]
        A1["Annexure I: Property"]
        A2["Annexure II: Banks"]
        A3["Annexure III: Annual Income"]
        A4["Annexure IV: Education Loan"]
        A5["Annexure V: Savings"]
    end

    subgraph Accounting_Engine ["Statutory Accounting Boundaries"]
        B1["Confirmed Assets Subtotal"]
        B2["Income Segregator (R-INC-001)"]
        B3["Loan Quarantine Barrier (R-LOAN-001)"]
    end

    subgraph Output_Presentation ["Certificate Presentation"]
        C1["Net Worth Grand Total (Assets Only)"]
        C2["Separate Annual Family Income Table"]
        C3["Quarantined Loan (Pending CA Review)"]
    end

    A1 --> B1
    A2 --> B1
    A5 --> B1
    A3 --> B2
    A4 --> B3

    B1 --> C1
    B2 --> C2
    B3 --> C3
```

1. **Annual Income (`R-INC-001`):** Routed strictly through `B2` and displayed in a secondary reference table. It is **never** added to `C1` (Confirmed Assets).
2. **Education Loan (`R-LOAN-001`):** Quarantined behind `B3`. Displayed with the badge `[Pending CA Accounting Classification]` and omitted from Net Worth calculations.

# Project Bala — Data Flow Specification

**Document ID:** `DOC-FLOW-001`  
**Current Version:** `1.0.0` (Milestone 3 Baseline)  
**Last Updated:** 2026-10-17T23:54:30+05:30  

---

## 1. High-Level Data Flow Lifecycle

This document explains how user input moves from raw browser form controls into typed domain models, persists across in-tab reloads, triggers decimal calculations, and eventually maps into statutory certificate reports.

```mermaid
flowchart TD
    subgraph UI_Input ["1. User Interaction (Implemented)"]
        UI1["User types into input / select"] --> EV1["onChange Event Handler"]
    end

    subgraph State_Sync ["2. State & Storage (Implemented)"]
        EV1 --> CTX["updateCADetails / updateCurrencyDetails / updateClientDetails"]
        CTX --> MEM["React State (In-Memory Draft)"]
        MEM --> STOR["saveDraftToSessionStorage()"]
        STOR --> SESS[("Browser sessionStorage: 'project_bala_draft'")]
    end

    subgraph Validation_Gates ["3. Step Navigation Gates (Implemented)"]
        BTN["User clicks 'Next / Continue'"] --> VAL{"validateCurrentStep()"}
        VAL -- Invalid --> ERR["Display Field Errors & Block Transition"]
        VAL -- Valid --> ADV["Advance activeStep to next tab"]
    end

    subgraph Calculation_Engine ["4. Real-Time Financial Engine (Engine Implemented / UI Link Planned in M4)"]
        ADV --> ANNEX["Annexure I-V Rows (INR Amount)"]
        ANNEX --> CONV["convertInrToFcPrecision() + roundToTwoDecimals()"]
        CONV --> SUBT["calculateAnnexureSubtotal()"]
        SUBT --> AGGR["aggregateFinancialSummary()"]
        AGGR --> DISCR["calculateRoundingDiscrepancy()"]
        AGGR --> WORDS["amountToWords()"]
    end

    subgraph Output_Presentation ["5. Presentation & Export (Planned in M5 & M6)"]
        AGGR --> SUM["Summary Table (M5)"]
        DISCR --> WARN["Dynamic Rounding Warning (M5)"]
        WORDS --> PREV["Certificate Body Text Preview (M5)"]
        PREV --> PDF["Client-Side Vector PDF Export (M6)"]
    end
```

---

## 2. Implemented vs. Planned Data Flow Stages

### Implemented Data Flow (Milestones 1–3)

#### Stage 1: Input to In-Memory React State
1. User enters data in [WizardShell.tsx](file:///e:/CA/src/components/WizardShell.tsx) (e.g., typing CA Name or changing Exchange Rate).
2. The component dispatches an update callback (`updateCADetails`, `updateCurrencyDetails`, `updateStudentClientDetails`, `updateTouristClientDetails`).
3. [wizard-context.tsx](file:///e:/CA/src/state/wizard-context.tsx) merges the partial update into state immutably via `setState(prev => ({ ...prev, ...updates }))`.

#### Stage 2: In-Memory State to `sessionStorage`
1. A `useEffect` hook monitors changes across all state slices (`activeStep`, `certificateType`, `caDetails`, `currencyDetails`, `studentClientDetails`, `touristClientDetails`).
2. The state is serialized to a `WizardDraftPayload` object and passed to `saveDraftToSessionStorage()`.
3. If successful, data is saved in `sessionStorage` under `'project_bala_draft'` (`R-STORE-001`).
4. If storage is blocked or quota is exceeded, the failure is trapped safely, `storageStatus` updates to `'unavailable'` or `'quota_exceeded'`, and an alert banner notifies the user without crashing the app.

#### Stage 3: Step Validation Guards
1. When user clicks **Next / Continue**, `goToNextStep()` invokes `validateCurrentStep()`.
2. The active step triggers its corresponding Zod schema:
   - Tab 1 (`ca_details`): `CADetailsSchema.safeParse(caDetails)`
   - Tab 2 (`currency`): `CurrencyDetailsSchema.safeParse(currencyDetails)`
   - Tab 3 (`client`): `StudentVisaClientDetailsSchema` or `TouristVisaClientDetailsSchema` depending on `certificateType`.
3. If parsing fails: `stepErrors` state is populated with field-level issues, and navigation is aborted.
4. If parsing passes: `stepErrors` is cleared, and `activeStep` moves forward.

#### Stage 4: Standalone Domain Calculation Core
- The pure calculation engine ([src/domain/calculations/](file:///e:/CA/src/domain/calculations/)) and amount-in-words generator ([src/domain/words/](file:///e:/CA/src/domain/words/)) are fully implemented and verified with 45 unit tests.
- High-precision Decimal math divides INR amounts by exchange rate $E$, aggregates Confirmed Assets (I + II + V), segregates Annual Income (III), quarantines Education Loans (IV), and checks for rounding variance $\Delta = |S_{\text{display}} - S_{\text{conv}}|$.

---

### Planned Data Flow (Milestones 4–6)

#### Stage 5: Dynamic Row Entry & Sub-16ms Reactivity (Milestone 4)
- User adds dynamic rows in Annexures I–V.
- Modifying an INR amount immediately triggers `convertAndRoundInrToFc()`, updating the foreign currency cell in real time ($< 16\text{ms}$).
- Editing the exchange rate on Tab 2 propagates across all existing rows automatically.

#### Stage 6: Executive Summary & Certificate Text Preview (Milestone 5)
- [financial-aggregator.ts](file:///e:/CA/src/domain/calculations/financial-aggregator.ts) computes the complete `FinancialSummaryData` model.
- Net Worth Grand Total is fed into `amountToWords()`.
- The legal certificate markdown template ([SPEC-TMPL-001](file:///e:/CA/specs/certificate-templates.md)) interpolates CA credentials, client names, foreign currency totals, and written words into the preview text.

#### Stage 7: Client-Side Vector PDF Export (Milestone 6)
- The preview document snapshot is passed to a client-side vector PDF renderer.
- Running prototype headers and provisional calculation warnings are stamped onto the PDF without any remote server transmission.

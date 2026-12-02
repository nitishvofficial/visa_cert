# UI Wizard State Machine & Navigation Specification — Project Bala

**Document ID:** `SPEC-UI-001`  
**Version:** `1.0.0`  
**Status:** Approved for Review  
**Governing Requirements:** `SR-AUTH-001`, `SR-CERT-001`, `SR-TAB-001`–`SR-TAB-005`, `SR-ANNEX-001`, `SR-COND-001`, `R-APP-001`, `R-STORE-001`

---

## 1. High-Level Navigation Architecture

The user journey follows a deterministic, sequential state machine designed to eliminate incomplete or invalid certificates while giving users full freedom to revise earlier inputs.

```
┌─────────────────────────────────────────────────────────────┐
│                       STATE 0: ENTRY                        │
│   [Login]       [Sign Up]       [Continue as Guest (Active)]│
│   Notice: "Sign up now to save your information for future" │
└──────────────────────────────┬──────────────────────────────┘
                               │
                               ▼
┌─────────────────────────────────────────────────────────────┐
│              STATE 1: CERTIFICATE TYPE SELECTION            │
│   ( ) Student Visa — Certificate of Financial Capacity      │
│   ( ) Tourist Visa — Net Worth Certificate                  │
└──────────────────────────────┬──────────────────────────────┘
                               │
                               ▼
┌─────────────────────────────────────────────────────────────┐
│                     5-STEP WIZARD CONTAINER                 │
│                                                             │
│  [Step 1: CA Details] ──► [Step 2: Currency & Exchange Rate]│
│           ▲                              ▲                  │
│           │                              │                  │
│  [Step 5: Summary & Report] ◄── [Step 4: Annexures]         │
│           ▲                              ▲                  │
│           └────────── [Step 3: Client Details] ─────────────┘
└─────────────────────────────────────────────────────────────┘
```

---

## 2. Wizard States & Tab Transitions

| State ID | Tab Name | Primary Purpose | Guard Condition to Advance (Next Button) |
| :--- | :--- | :--- | :--- |
| **S0** | `ENTRY` | Access mode selection | None (User selects "Continue as Guest") |
| **S1** | `CERT_SELECT` | Chooses visa certificate path | User selects either Student Visa or Tourist Visa |
| **S2-T1** | `CA_DETAILS` | Enter signing CA & firm details | All mandatory CA fields valid (CA Name, Capacity, Membership No, Address, Place, Date). If Partner, FRN mandatory. |
| **S2-T2** | `CURRENCY` | Select country, currency, rate | Country selected, currency code defined, exchange rate $> 0$. |
| **S2-T3** | `CLIENT` | Dynamic client details (branching) | **Student:** Name, Relation, Relative Name, Address, Passport valid.<br>**Tourist:** At least 1 valid applicant in table; Inviter Name, Foreign Address, and Status details valid. |
| **S2-T4** | `ANNEXURES` | Enter dynamic asset & income rows | At least one valid financial row with positive amount entered across assets; all entered rows have non-negative amounts. |
| **S2-T5** | `PREVIEW` | Review summary, preview, PDF download | UDIN entered (per `R-UDIN-001`); loan status acknowledged if applicable. |

---

## 3. Transition Rules & Navigation Matrix

### 3.1 Next / Continue Button
* When the user clicks **Next**:
  1. The application executes the validation schema for the active tab.
  2. If errors exist: Focus shifts to the first invalid field, displaying specific inline error messages. Advancement is blocked.
  3. If valid: The wizard advances to $\text{Tab}_{n+1}$, and the progress bar updates.

### 3.2 Back / Previous Button
* Always enabled on Tabs 2, 3, 4, and 5.
* Clicking **Back** transitions directly to $\text{Tab}_{n-1}$.
* **Data Guarantee:** Form state is completely preserved without data loss.

### 3.3 Direct Tab Navigation (Breadcrumbs / Stepper Clicks)
* Users can click directly on any previously completed tab to edit details.
* Users **cannot** skip ahead to a future tab if intermediate tabs fail validation guards.

---

## 4. Conditional UI & Dynamic Branching Rules

### 4.1 Client Details Form Branching (Tab 3)
* If `certificateType === 'student_visa'`:
  * Form renders single-applicant fields.
  * Renders relationship dropdown: `S/o`, `D/o`, `W/o`.
  * Renders `educationLoanAvailed` toggle (`Yes` / `No`).
* If `certificateType === 'tourist_visa'`:
  * Form renders **Dynamic Applicant Table (`R-APP-001`)**:
    * Columns: Name, Relationship to Inviter, Passport No.
    * Buttons: `[+ Add Applicant]`, `[Remove]` per row.
    * Rule: Minimum 1 applicant row required.
  * Renders Inviter details:
    * Name, Gender (`Male` / `Female` — drives template pronouns `his/her`).
    * Foreign Address.
    * Purpose of visit dropdown (`Tourist visa`, `Convocation ceremony`, `Others`).
    * Status toggle (`Employed` vs. `Student`):
      * If `Employed`: Shows Designation, Company Name, Company Address.
      * If `Student`: Shows College Name, College Address, Course.

### 4.2 Dynamic Annexure IV (Education Loan) Visibility (Tab 4)
* **Rule (`SR-COND-001`):**
  * `visible = (certificateType === 'student_visa' && clientDetails.educationLoanAvailed === true)`
* If `visible === false`:
  * Annexure IV is completely hidden from the Tab 4 view.
  * Any previous loan rows are quarantined and omitted from calculation aggregates.
* If `visible === true`:
  * Annexure IV appears as an active table with add/remove rows.
  * Summary table in Tab 5 displays the loan line with the `[Pending CA Review]` indicator per `R-LOAN-001`.

---

## 5. Dynamic Row Operations in Annexures (Tab 4)

Per `SR-ANNEX-001`, all annexures feature unbounded dynamic row management:
1. **Add Row Action:**
   * Appends a new item with a unique UUID (`crypto.randomUUID()`), default category, empty strings, and zero amounts.
2. **Delete Row Action:**
   * Removes the target row by UUID.
   * Instantly re-calculates the annexure subtotal and summary aggregates.
3. **Reactive Currency Conversion:**
   * On editing `amountINR`:
     $$\text{amountFC} = \frac{\text{amountINR}}{\text{exchangeRateINR}}$$
   * The converted cell updates in real time ($< 16\text{ms}$).
4. **Exchange Rate Change Propagation:**
   * If the user returns to Tab 2 and edits the exchange rate, returning to Tab 4 or Tab 5 instantly recalculates all rows across all five annexures.

---

## 6. Browser Tab Session Storage Lifecycle (`R-STORE-001`)

To satisfy security, privacy, and user convenience during active editing:

```
[Browser Tab Opens]
        │
        ▼
[Wizard Session Initialized (sessionStorage key: 'project_bala_draft')]
        │
        ├── User navigates between Tabs 1–5 ──► State synced to sessionStorage
        ├── User reloads page (F5) ───────────► State restored from sessionStorage
        ├── User clicks "Download PDF" ────────► Pure client-side PDF export
        ├── User clicks "Clear Draft" ─────────► sessionStorage cleared & form reset
        │
        ▼
[Browser Tab Closed OR Window Terminated]
        │
        ▼
[Browser discards sessionStorage — Zero persistent disk footprint]
```

### 6.1 State Boundaries & Runtime Lifecycle
* **In-Tab Step Navigation:** Draft state is updated in memory and serialized to `sessionStorage` on every input/blur event. Navigating forward or backward across Tabs 1–5 preserves all entered fields.
* **In-Tab Page Refresh (`F5` / Reload):** When the component mounts after a page reload, the state machine reads `sessionStorage`. If a valid draft payload is found, it restores form values and returns the user to their active wizard step.
* **Tab Closure & Browser Restart (Expected Browser Behavior):** In standard conforming browsers, `sessionStorage` is scoped to the top-level browsing context and is expected to be discarded when the tab is closed. However, because modern browser engines implement diverse session restore, startup recovery, and process hibernation behaviors, complete data destruction upon tab closure is documented as expected platform behavior to be validated in specific test environments, rather than an unconditional guarantee.
* **Duplicated Tabs (Expected Browser Behavior):** Modern browser engines typically copy the current tab's `sessionStorage` snapshot into a newly duplicated tab, after which edits diverge independently.
* **Process Crashes:** Crash recovery depends on browser configuration. The application does not promise crash persistence.
* **Storage Failure / Quota Fallback:** If `sessionStorage` throws an exception (e.g. storage disabled by browser privacy policy, private browsing quota exceeded):
  1. The application falls back to volatile React in-memory state.
  2. The UI renders an explicit warning banner:
     > *"⚠️ Warning: Browser session storage is disabled or unavailable. Draft data will remain available while navigating, but will be lost if you refresh or close this page."*
  3. The UI must never claim a draft is saved when storage write fails.
* **Confidentiality & URL Hygiene:**
  * `sessionStorage` stores plaintext strings locally in the browser profile; it is **not** an encrypted vault.
  * Sensitive client details (names, passport numbers, asset values) must never be passed via URL query parameters, saved to `localStorage`, or logged to browser dev tools console in production builds.

---

## 7. Fictional Demonstration Profiles & Reset Action (`R-DEMO-001`)

To facilitate CA demonstrations without manual typing:
1. **Demo Loader Buttons:** The Landing Page (`S0`) and CA Details Tab (`S2-T1`) feature a dedicated demo toolbar:
   * `[Load Demo: Student Visa (US)]`
   * `[Load Demo: Tourist Visa (Parents to UK)]`
2. **Synthetic Data Guarantee & Badge Scoping:**
   * All loaded names, addresses, passport numbers, and bank/property particulars are explicitly fictional.
   * A persistent badge `DEMO — FICTIONAL DATA` is displayed in the wizard header and stamped on the final certificate preview and PDF **strictly when a fictional demo profile is active (`isDemoProfile === true`)**.
   * When a user enters client data manually, the `DEMO — FICTIONAL DATA` badge is strictly omitted, while the unconditional prototype disclaimers (`PROVISIONAL PROTOTYPE DEMONSTRATION — NOT A FINAL CA CERTIFICATE`) remain visible on all screen previews and exported PDFs.
3. **Execution Parity:**
   * Loaded demo data passes through the identical Zod validation schemas, Decimal currency conversion engine, and session storage serialization as manual input.
4. **Clear Draft Action:**
   * A prominent `[Clear Draft / Start Fresh]` button triggers a confirmation modal: *"Clear all draft data and reset form?"*.
   * On confirmation: `sessionStorage.removeItem('project_bala_draft')`, memory state is reset to clean defaults, and the user is returned to Certificate Selection (`S1`).

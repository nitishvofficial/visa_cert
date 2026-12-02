# Software Architecture & Engineering Design — Project Bala

**Document ID:** `SPEC-DES-001`  
**Version:** `1.1.0` (Audited for PDF Architecture & Privacy Integrity)  
**Status:** Approved for Review  
**Governing Principles:** Clean Architecture, Separation of Concerns, Deterministic Domain, Zero Network Leakage

---

## 1. Architectural Philosophy for the Student Engineer

As an aspiring software engineer, you will encounter applications where UI changes frequently (buttons, colors, tabs), but core business rules (tax rates, loan math, currency conversions) must remain mathematically rock-solid.

If you couple your math calculations directly into your React button clicks or form inputs, your system becomes brittle:
* You cannot easily write automated tests for the math.
* Changing a UI tab might accidentally break a financial calculation.
* Porting the code to a mobile app or backend later requires a complete rewrite.

**The Solution:** We apply **Clean Architecture** (Ports & Adapters). We divide Project Bala into four strictly separated layers, where outer layers can depend on inner layers, but **inner layers never depend on outer layers**:

```
┌────────────────────────────────────────────────────────┐
│                   PRESENTATION LAYER                   │
│   React 18 + Vite + Pure Vanilla CSS Design System     │
│   (Wizard Tabs, Dynamic Tables, Preview, Responsive UI)│
└───────────────────────────┬────────────────────────────┘
                            │ depends on
┌───────────────────────────▼────────────────────────────┐
│                   APPLICATION LAYER                    │
│   Session State Manager (sessionStorage / Reducer)     │
│   Wizard State Machine & Navigation Guards             │
└───────────────────────────┬────────────────────────────┘
                            │ depends on
┌───────────────────────────▼────────────────────────────┐
│                  DOCUMENT / EXPORT LAYER               │
│   Structured Vector PDF Generator (pdfmake) &          │
│   High-Precision Print Stylesheet (@media print)       │
└───────────────────────────┬────────────────────────────┘
                            │ depends on
┌───────────────────────────▼────────────────────────────┐
│                   CORE DOMAIN ENGINE                   │
│   (Pure TypeScript — Zero React, Zero DOM, Zero Node)  │
│   Decimal Math • Currency Converters • Word Generator   │
└────────────────────────────────────────────────────────┘
```

---

## 2. In-Depth Evaluation of PDF Generation Architectures

Per our architectural audit, we evaluate three competing approaches for fulfilling `R-PDF-001` (downloadable, professional certificate generation):

| Evaluation Dimension | Option 1: Browser Print CSS (`@media print` / `window.print()`) | Option 2: HTML-to-Canvas (`html2pdf.js` / `html2canvas`) | Option 3: Structured Vector PDF (`pdfmake`) |
| :--- | :--- | :--- | :--- |
| **Selectable Text** | **100% Native Vector Text** (Searchable, copyable) | **Zero / Rasterized** (Text is turned into pixel image; unsearchable) | **100% Native Vector Text** (Searchable, copyable) |
| **Visual Readability** | Ultra-sharp native OS font rendering | Blurry/fuzzy on high-DPI screens or zoom | Ultra-sharp embedded vector fonts |
| **Page-Break Control** | Moderate (CSS `page-break-inside: avoid;`) | **Terrible** (Slices text lines and table rows across page edges) | **Precise & Deterministic** (`pageBreak: 'before'`, `dontBreakRows: true`) |
| **Table Overflow Handling** | Good (Browser native `thead` repeat) | Poor (Tables clipped or sliced mid-cell) | **Native Table Layout** (Auto page splits with repeated header rows) |
| **Download Automation** | Opens browser print dialog (requires manual "Save as PDF" selection) | Direct 1-click `.pdf` download | **Direct 1-Click `.pdf` Download** (`pdfMake.createPdf().download()`) |
| **Implementation Effort** | Very Low (Vanilla CSS print stylesheet only) | Deceptively Low initial, very high debugging slicing bugs | Low-to-Medium (Declarative JSON document definition) |
| **Offline Reliability** | 100% Client-Side & Offline | 100% Client-Side & Offline | 100% Client-Side & Offline |
| **Unit Testability** | Poor (Requires headless browser screenshot tests) | Poor (Requires visual regression tools) | **Excellent** (Document definition schema is pure JSON, testable in Node unit tests!) |

### Architectural Recommendation for 1–2 Week Prototype:
* **REJECT Option 2 (`html2pdf.js`):** HTML-to-canvas produces blurry, rasterized PDFs with catastrophic mid-row slicing across page boundaries. Submitting a blurry rasterized certificate with sliced tables to an embassy or CA is unacceptable.
* **ADOPT Option 3 (`pdfmake`) + Option 1 (Print CSS) as Complementary Partners:**
  1. **Primary Download Engine (`pdfmake`):** Fulfills `R-PDF-001` by generating a true vector, searchable, multi-page downloadable PDF with guaranteed clean table pagination and zero mid-row slicing.
  2. **Browser Print Preview (`@media print`):** Provides a zero-dependency fallback allowing the user to print directly or preview in the browser via `window.print()`.

### 2.1 Three Output States in PDF Generation Architecture (`R-PDF-001`)

The PDF generation engine strictly enforces three distinct operational states:

1. **State 1: Demonstration PDF Generation (Always Unblocked):**
   * The client-side `pdfmake` generator compiles the document definition from active session data and triggers a browser download.
   * Open accounting questions (such as education loan treatment or provisional rounding Approach B) **do NOT disable or block PDF download**.
   * The demonstration document remains fully available for stakeholder inspection and iterative review.

2. **State 2: Pending CA Review Notices (Dynamic Callouts):**
   * The declarative PDF schema conditionally injects prominent visual callout boxes:
     * *Rounding Discrepancy:* Injects a warning banner if $\Delta > 0$, displaying the calculated difference formatted in the active foreign currency.
     * *Quarantined Loan:* Injects a distinct loan section marked `[Pending CA Accounting Classification]` without adding it to confirmed assets.
     * *Country Adaptation:* Tags Note 4 with `[ADAPTATION - PENDING CA APPROVAL]`.

3. **State 3: Final Certificate Issuance (Strictly Prohibited):**
   * The system strictly blocks final certificate issuance claims.
   * The PDF definition unconditionally injects:
     * Running header / watermark: `PROVISIONAL PROTOTYPE DEMONSTRATION — NOT A FINAL CA CERTIFICATE`.
     * Signature block label: `UDIN: [Value] (Manual Entry — Unverified)`.
     * Footer disclaimer: `Generated using Project Bala Software for demonstration and stakeholder review purposes only. Unverified synthetic draft. Does not constitute statutory CA certification or visa clearance.`
   * Metadata fields (`Title`, `Subject`, `Keywords`) reflect prototype draft status and do not assert legal or ICAI certification.

---

## 3. Privacy, Session Storage Architecture & Network Isolation

### 3.1 Strict Definition of Session Storage Lifecycle (`R-STORE-001`)
The draft persistence model is implemented using browser-managed `sessionStorage` (under key `'project_bala_draft'`). It is **not** purely in-memory state:

* **In-Wizard Step Navigation:** Form state is held in React Context and serialized to `sessionStorage` on state mutations. Moving between Tabs 1 through 5 retains all entered data.
* **In-Tab Page Refresh (`F5` / Reload):** On page reload within the same tab, state is deserialized from `sessionStorage` upon mounting, preventing accidental data loss during active editing.
* **Tab Close or Browser Exit (Expected Browser Behavior):** In standard conforming browsers, closing the tab browsing context terminates `sessionStorage`. However, because modern browser engines implement diverse session restore, startup recovery, and process hibernation behaviors, complete data destruction upon tab closure is documented as expected platform behavior to be validated in specific test environments, rather than an unconditional guarantee.
* **Duplicated Tabs (Expected Browser Behavior):** Modern browser engines typically copy the current tab's `sessionStorage` snapshot into a newly duplicated tab, after which edits diverge independently.
* **Browser Crashes:** Recovery behavior depends on the browser engine's crash restore settings. The software does not guarantee crash persistence.
* **Storage Failure & Quota Fallback:** If `sessionStorage` is disabled or throws a quota error, the system falls back to volatile in-memory React state and renders an explicit warning banner: *"Warning: Browser session storage is disabled. Draft will be kept only while this page stays open without reload."* The UI must never claim data is saved when storage write fails.
* **PDF Generation:** Executes 100% within the browser runtime sandbox using client-side `pdfmake`. Zero document data is sent to external cloud APIs or servers.

### 3.2 Network Isolation & Confidentiality Realities
* **Intended vs. Verified Status:** While the system is designed for zero network transmission, **confidentiality is an engineering goal that must be verified by automated tests (`TC-STORE-05`), not assumed by declaration**.
* **Zero External Dependencies:**
  * No remote Google Fonts or third-party CDNs. Fonts and assets are locally bundled via Vite.
  * Zero analytics trackers, telemetry, or external scripts.
* **Confidentiality Limitations:**
  * `sessionStorage` stores plaintext strings locally in the browser profile; it is **not encrypted storage**.
  * It does not protect against physical inspection of an unlocked device or malicious browser extensions with broad DOM access.
  * Sensitive draft data must never be appended to URL query parameters or logged to dev tools console in production builds.
  * All prototype outputs must carry the synthetic/demo notice to prevent unauthorized use.

---

## 4. Evolvable Path to Production (Phase 2+)

```
[ Prototype (Phase 1) ]                      [ Production (Phase 2) ]
┌────────────────────────┐                   ┌────────────────────────┐
│ Client-Side In-Memory  │                   │ PostgreSQL / Supabase  │
│ Session Storage        ├──────────────────►│ Cloud Storage with     │
│ (R-STORE-001)          │                   │ Row-Level Security     │
└────────────────────────┘                   └────────────────────────┘
┌────────────────────────┐                   ┌────────────────────────┐
│ Manual UDIN Entry      │                   │ ICAI Official UDIN     │
│ (R-UDIN-001)           ├──────────────────►│ API Integration &      │
│                        │                   │ Verification Webhook   │
└────────────────────────┘                   └────────────────────────┘
┌────────────────────────┐                   ┌────────────────────────┐
│ Pure TS Domain Core    │                   │ Pure TS Domain Core    │
│ (Math & Formatting)    ├──────────────────►│ UNCHANGED & REUSED     │
│                        │                   │ (100% Shared Logic!)   │
└────────────────────────┘                   └────────────────────────┘
```

Because the **Core Domain Engine** has zero browser or React dependencies, it will be reused 100% intact when migrating to a production backend or cloud service.

---

## 5. VisaCert Studio Visual Design System (Branding & UI Milestone)

### 5.1 Provisional Product Branding & Identity

* **Provisional Product Name:** **VisaCert Studio**  
* **Tagline:** *"Financial Certificates, Clearly Prepared."*  
* **Product Branding vs. Repository/Package Naming:**
  - **Product Branding ("VisaCert Studio"):** The public-facing, user-visible commercial identity rendered in application headers, page titles, and certificate preview watermarks. It is a provisional design identity and does not assert trademark availability or ICAI official endorsement.
  - **Repository Naming (`e:\CA`):** The local workspace filesystem directory and version-control folder. Left unchanged to preserve developer tooling, CI/CD pathways, and script configurations.
  - **Package Naming (`project-bala` in `package.json`):** The technical module/package identifier. Left unchanged to prevent churn in lockfiles, package registries, and internal module paths.

### 5.2 Visual Design Language & Color Tokens

The visual design system is designed to convey the rigor, calm authority, and precision demanded by high-stakes financial and legal workflows. It deliberately avoids flashy consumer tech trends (hyper-gradients, glassmorphism, neon accents, floating blobs) in favor of an editorial, institutional aesthetic:

| Token Name | Hex Value | Semantic Role & Rationale |
| :--- | :---: | :--- |
| `--color-canvas` | `#faf9f5` | **Ivory / Off-White Canvas:** Soft, paper-like background that reduces glare and evokes premium physical stationery. |
| `--color-surface` | `#ffffff` | **Crisp White Surface:** For cards, form sections, and data tables to create subtle optical depth. |
| `--color-primary` | `#064e3b` | **Deep Emerald:** Evokes financial stability, wealth governance, and institutional authority. Used for primary CTAs, active stepper tabs, and selected borders. |
| `--color-primary-hover` | `#065f46` | **Hover Emerald:** Slightly lighter emerald for interactive hover feedback. |
| `--color-primary-light` | `#ecfdf5` | **Emerald Wash:** Subtle background tint for selected radio cards, success badges, and focus rings. |
| `--color-text-main` | `#1c1917` | **Dark Charcoal:** High-contrast text (#1c1917) ensuring crisp legibility and meeting WCAG AAA contrast against white surfaces (contrast ratio > 14:1). |
| `--color-text-muted` | `#57534e` | **Muted Green-Grey:** Secondary text for labels, descriptions, and metadata. Exceeds WCAG AA 4.5:1 contrast. |
| `--color-border` | `#e7e5e4` | **Subtle Neutral Border:** Fine, understated division lines that give form fields and tables clean architectural structure. |
| `--color-border-subtle` | `#f5f5f4` | **Hairline Border:** Ultra-soft table row dividers and header separators. |

### 5.3 Typography & Spacing Hierarchy

* **Font Stack:** Modern geometric humanist sans-serif (`system-ui, -apple-system, 'Segoe UI', Roboto, 'Inter', sans-serif`).
* **Scale & Rhythm:**
  - Page Heading (`h1`): `1.75rem` (28px), Semi-bold (`600`), Charcoal `#1c1917`.
  - Section Heading (`h2`): `1.25rem` (20px), Semi-bold (`600`).
  - Card / Group Heading (`h3`): `1rem` (16px), Medium (`500`).
  - Body & Form Controls: `0.9375rem` (15px), Regular (`400`), Line-height `1.5`.
  - Captions & Table Headers: `0.75rem` (12px), Upper-case tracking (`0.05em`), Semi-bold (`600`).
* **Restrained Corner Radii:**
  - Buttons & Inputs: `8px` (`--radius-sm`).
  - Cards & Panels: `12px` (`--radius-md`).
  - Preview Paper: `6px`.

### 5.4 Form & Table User Experience

1. **Persistent Labels:** Every form input has an explicit, persistent `<label>` element above the field with clear unit indications (e.g., `(INR)`, `(E)`).
2. **Dynamic Annexures:**
   - Add/Remove row controls with clean alignment.
   - Dual-currency display: Every INR amount entered immediately recalculates and displays the converted foreign currency equivalent in real time using the frozen calculation engine.
3. **Statutory Notice Callouts:**
   - Annexure III explicitly displays the notice that Annual Income is strictly segregated from Net Worth per `R-INC-001`.
   - Annexure IV explicitly quarantines Education Loans under `[Pending CA Review]` per `R-LOAN-001`.
4. **Certificate Document Preview:**
   - Formats the certificate as a formal physical paper sheet (`.cert-preview-sheet`) with official CA header, applicant particulars, consolidated assets table, amount in words, statutory disclaimers, and CA attestation block with UDIN.

### 5.5 Accessibility & WCAG Compliance

* **Contrast Ratios:** Primary text `#1c1917` on `#ffffff` is 15.3:1 (passes AAA). Secondary text `#57534e` on `#ffffff` is 5.8:1 (passes AA). Emerald `#064e3b` on white is 9.8:1 (passes AAA).
* **Keyboard Navigation:** Native interactive elements (`<button>`, `<input>`, `<select>`) with distinct `:focus-visible` emerald rings (`box-shadow: 0 0 0 3px rgba(6, 78, 59, 0.2)`).
* **Screen Reader Accessibility:** Form inputs are explicitly bound to labels via `htmlFor`/`id`. Stepper tabs use ordered sequence numbering. Disclaimers and error alerts use semantic `role="alert"` containers.

# Financial Calculation & Currency Rules — Project Bala

**Document ID:** `SPEC-CALC-001`  
**Version:** `1.1.0` (Audited for Precision, Rounding & Accounting Boundaries)  
**Status:** Approved for Review  
**Governing Requirements:** `SR-CALC-001`, `SR-SUM-001`, `R-CUR-001`, `R-INC-001`, `R-LOAN-001`, `REC-PREC-001`

---

## 1. Overview & Architectural Principles

Financial applications require strict mathematical guarantees. In standard JavaScript, floating-point arithmetic introduces binary rounding errors (e.g., `0.1 + 0.2 === 0.30000000000000004`). In a certificate submitted to a foreign embassy and certified by a Chartered Accountant, an arithmetic discrepancy undermines the legal validity of the certificate.

To achieve 100% mathematical reliability, Project Bala adheres to the following core tenets:
1. **Isolated Pure Functions:** All calculations reside in pure, side-effect-free TypeScript functions, completely independent of React or DOM state.
2. **Arbitrary-Precision Arithmetic:** All calculations are performed using a decimal arithmetic engine (`Decimal.js`), preventing IEEE-754 floating-point drift.
3. **No Premature Rounding:** Conversions and sums preserve high precision internally ($> 20$ decimal places). Rounding to 2 decimal places is applied strictly at defined aggregation and display points.
4. **Deterministic Accounting Boundaries:** Net Worth (Capital Assets), Annual Income (Recurring Cash Flow), and Loans (Liabilities / Conditional Funding) are strictly segregated.

---

## 2. Exchange Rate & Currency Conversion Rules

### 2.1 The Conversion Convention (`R-CUR-001`)
* The exchange rate $E$ is defined as **the amount of Indian Rupees (INR) required to purchase one unit of Foreign Currency (FC)**.
* **Input Direction:** The user enters asset valuations in **INR**.
* **Formula:**
$$\text{Amount}_{FC} = \frac{\text{Amount}_{INR}}{E}$$
* **Constraint:** $E > 0$. Zero or negative exchange rates are rejected by validation guards.

---

## 3. Precision, Rounding & The Subtotal Rounding Dilemma

### 3.1 Display Rounding Rule
* All foreign currency figures displayed in UI tables, summaries, and final report text are formatted to **exactly two decimal places**.
* **Rounding Algorithm:** Standard Half-Up Commercial Rounding:
  * $0.005 \rightarrow 0.01$
  * $737473.465 \rightarrow 737473.47$
  * $737473.464 \rightarrow 737473.46$

### 3.2 The Fundamental Rounding Dilemma: Sum of Rounded vs. Round of Sums
When multiple converted rows are summed, a mathematical tension exists between:
* **Approach A (Column Addition Integrity):** The subtotal equals the mathematical sum of the rounded numbers displayed in that column:
  $$\text{Subtotal}_{FC} = \sum_{i=1}^n \text{Round}_2\left(\frac{\text{Row}_{INR}(i)}{E}\right)$$
* **Approach B (Underlying Conversion Integrity):** The subtotal is computed directly from the unrounded total INR divided by the exchange rate:
  $$\text{Subtotal}_{FC} = \text{Round}_2\left(\frac{\sum_{i=1}^n \text{Row}_{INR}(i)}{E}\right)$$

#### Concrete Boundary Demonstration:
Assume $E = 84.50$ and three property assets each valued at ₹1,00,000:
* Row 1: ₹1,00,000 / 84.50 = $1,183.43195... \rightarrow$ Displays **$1,183.43**
* Row 2: ₹1,00,000 / 84.50 = $1,183.43195... \rightarrow$ Displays **$1,183.43**
* Row 3: ₹1,00,000 / 84.50 = $1,183.43195... \rightarrow$ Displays **$1,183.43**

* **Result under Approach A (Sum of Rounded Rows):**
  $$1183.43 + 1183.43 + 1183.43 = \mathbf{\$3,550.29}$$
* **Result under Approach B (Round of Sums):**
  $$\text{Total INR} = ₹3,00,000 \implies \frac{300,000}{84.50} = 3,550.29585... \rightarrow \mathbf{\$3,550.30}$$

**Provisional Calculation Policy & Discrepancy Detection (`UNRES-ROUND-001`):**
* **Provisional Policy Only:** The prototype adopts **Approach B (Underlying Conversion Integrity)** as a provisional prototype calculation policy because statutory Indian CA valuations are grounded in the exact INR ledger. **Neither Approach A nor Approach B has CA approval.**
* **Automated Discrepancy Detection Algorithm:**
  For every annexure and for the final summary table, the engine computes both using decimal arithmetic:
  1. $S_{display} = \sum_{i=1}^n \text{Round}_2(\text{Row}_{FC}(i))$ (Sum of individually rounded row values)
  2. $S_{conv} = \text{Round}_2\left(\frac{\sum_{i=1}^n \text{Row}_{INR}(i)}{E}\right)$ (Conversion of aggregate INR amount, then rounded)
  
  $$\Delta = |S_{display} - S_{conv}|$$
* **Dynamic Formatting & Multi-Cent Handling:**
  * When $\Delta > 0$, the discrepancy must be dynamically formatted to two decimal places using the destination currency code and symbol:
    `formattedDelta = formatCurrency(delta, currencyCode, currencySymbol)`
  * The calculation handles zero ($\Delta = 0.00$), single-cent ($\Delta = 0.01$), multi-cent (e.g. $\Delta = 0.03$), and larger discrepancies dynamically. Hard-coded values or hard-coded dollar symbols (`$0.01`) are strictly prohibited.
* **Three-State Output & Approval Model (`R-PDF-001`):**
  1. **State 1: Demonstration PDF Generation (Always Unblocked):**
     * The engine computes provisional figures using Approach B.
     * The existence of open accounting questions (e.g., rounding discrepancy or quarantined loan) **does NOT block PDF generation**.
     * The demonstration PDF remains fully downloadable for stakeholder review.
  2. **State 2: Pending Review Notices (Surface Consistency):**
     * If $\Delta > 0$: The engine sets `hasDiscrepancy = true`. The UI summary, certificate preview, and downloadable PDF render the identical dynamic warning:
       > `⚠️ [Pending CA Review: Subtotal Rounding Discrepancy Detected — The sum of displayed rows ({{formattedSdisplay}}) differs from the converted total ({{formattedSconv}}) by {{formattedDelta}}. This provisional total requires CA accounting confirmation.]`
     * If $\Delta == 0$: The engine sets `hasDiscrepancy = false`. No numerical discrepancy banner is shown, but the provisional prototype notice remains on the report.
  3. **State 3: Final Certificate Issuance (Strictly Blocked):**
     * The engine strictly sets `accountingApprovalStatus = 'unresolved'` and `certificateFinalEligibility = 'provisional_only'`.
     * Zero discrepancy ($\Delta == 0$) does **NOT** imply CA approval.
     * The calculation engine structurally prevents the software from claiming statutory CA certification or final legal clearance.
* **Non-Resolution Notice:** Detecting or warning about a discrepancy does **not** resolve the accounting question. The final convention remains an open question (`Q-07`) until explicitly decided by the CA.

---

## 4. Financial Classification & Accounting Boundaries

Financial data items are strictly partitioned into four mutually exclusive classifications:

```
┌────────────────────────────────────────────────────────────────────────┐
│                        FINANCIAL CLASSIFICATIONS                       │
├───────────────────┬───────────────────┬────────────────┬───────────────┤
│ 1. Capital Assets │ 2. Annual Income  │ 3. Liabilities │ 4. Conditional│
│    (Balance Sheet)│    (Cash-Flow P&L)│                │    Funding    │
├───────────────────┼───────────────────┼────────────────┼───────────────┤
│ • Annexure I      │ • Annexure III    │ • Unresolved   │ • Annexure IV │
│   (Immovable Prop)│   (Family Income) │   (Debt/loans) │   (Education  │
│ • Annexure II     │                   │                │    Loan)      │
│   (Bank Balances) │                   │                │   [Quarantined│
│ • Annexure V      │                   │                │    R-LOAN-001]│
│   (Family Savings)│                   │                │               │
└───────────────────┴───────────────────┴────────────────┴───────────────┘
```

### 4.1 Asset Aggregation (Net Worth)
$$\text{Total Confirmed Assets}_{INR} = \text{Subtotal}(\text{Annexure I}) + \text{Subtotal}(\text{Annexure II}) + \text{Subtotal}(\text{Annexure V})$$
$$\text{Total Confirmed Assets}_{FC} = \text{Round}_2\left(\frac{\text{Total Confirmed Assets}_{INR}}{E}\right)$$

### 4.2 Annual Income Separation (`R-INC-001`)
$$\text{Annual Income}_{INR} = \text{Subtotal}(\text{Annexure III})$$
$$\text{Annual Income}_{FC} = \text{Round}_2\left(\frac{\text{Annual Income}_{INR}}{E}\right)$$
* **STRICT RULE:** $\text{Annual Income}$ **MUST NOT** be summed into $\text{Total Confirmed Assets}$. It is presented in a separate section of the summary and report.

### 4.3 Education Loan Quarantine (`R-LOAN-001`)
* Because the CA has not confirmed whether sanctioned education loans are treated as an asset addition or a balance sheet liability, the system **quarantines** Annexure IV:
  $$\text{Sanctioned Loan}_{INR} = \text{Subtotal}(\text{Annexure IV})$$
  $$\text{Sanctioned Loan}_{FC} = \text{Round}_2\left(\frac{\text{Sanctioned Loan}_{INR}}{E}\right)$$
* The calculation engine flags `loanReviewStatus = 'pending_ca_review'`.
* The application **never** automatically adds or deducts this value from the Grand Total.
* **PDF Output Status:** Quarantining the loan **does NOT block PDF generation**. The demonstration PDF is generated with the quarantined loan presented in a distinct table labeled `[Pending CA Review]` and excluded from confirmed assets, ensuring the artifact can be reviewed without falsifying the asset total.

---

## 5. Amount-in-Words Conversion Specification

### 5.1 Status: Owner-Approved Working Implementation
* *Important Note:* This amount-in-words converter is an **owner-approved prototype implementation** based on the sample certificate format in `Project Bala.pdf` (Page 7). It is **not** a formally codified ICAI statutory standard and remains subject to final CA review.

### 5.2 Currency Major & Minor Unit Mapping

| Currency Code | Currency Name (Plural) | Minor Unit (Plural) | Numbering System |
| :--- | :--- | :--- | :--- |
| **USD** | United States Dollars | Cents | International (Thousands, Millions) |
| **GBP** | British Pounds | Pence | International (Thousands, Millions) |
| **EUR** | Euros | Cents | International (Thousands, Millions) |
| **CAD** | Canadian Dollars | Cents | International (Thousands, Millions) |
| **AUD** | Australian Dollars | Cents | International (Thousands, Millions) |
| **INR** | Indian Rupees | Paise | Indian (Lakhs, Crores) |

### 5.3 Translation Logic
1. Extract integer portion $I$ and 2-decimal fractional portion $F$ ($00 \le F \le 99$).
2. Translate $I$ using international English scale (Hundreds, Thousands, Millions).
3. Prefix currency major name.
4. If $F > 0$: Append `" and [Words for F] [Minor Unit] only"`.
5. If $F == 0$: Append `" only"`.

**Benchmark Validation:**
* Input: `737473.47 USD`
* Output: `"United States Dollars Seven Hundred Thirty-Seven Thousand Four Hundred Seventy-Three and Forty-Seven Cents only"`
*(Matches sample text in `Project Bala.pdf`, Page 7).*

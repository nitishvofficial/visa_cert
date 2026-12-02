# Data Schemas & Models Specification — Project Bala

**Document ID:** `SPEC-DATA-001`  
**Version:** `1.0.0`  
**Status:** Approved for Review  
**Governing Requirements:** `SR-TAB-001` through `SR-TAB-005`, `R-APP-001`, `R-INC-001`, `R-LOAN-001`, `R-UDIN-001`, `R-STORE-001`, `R-DEMO-001`, `UNRES-ROUND-001`

---

## 1. Domain Entities Overview

The data architecture is divided into five isolated modules:
1. **CA Organization & Practitioner Model:** Legal credentials of the certifier.
2. **Currency & Conversion Model:** Country, target currency, and exchange rate parameters.
3. **Client Models:** Discriminated union supporting `StudentVisaClient` and `TouristVisaClient`.
4. **Dynamic Financial Annexures:** Dynamic row collections for Properties, Banks, Income, Loans, and Savings.
5. **Certificate Output Document Model:** Aggregated data snapshot used for report rendering and PDF generation.

---

## 2. Formal TypeScript Definitions

### 2.1 CA Practitioner Details (`CADetails`)
Captures statutory details mandated by the Institute of Chartered Accountants of India (ICAI).

```typescript
export type CACapacity = 'individual' | 'partner';

export interface CADetails {
  caName: string;                     // Full name of signing CA (e.g. "CA. Rajesh Sharma")
  capacity: CACapacity;               // 'individual' or 'partner'
  membershipNumber: string;           // ICAI 6-digit membership number (e.g. "123456")
  firmName: string;                   // Firm name (e.g. "R. Sharma & Associates")
  firmRegistrationNumber: string;     // ICAI FRN (e.g. "012345N") - required if capacity === 'partner'
  registeredAddress: string;          // Official registered office address
  dateOfReport: string;               // ISO 8601 date (YYYY-MM-DD)
  place: string;                      // City of issuance (e.g. "Hyderabad", "Mumbai")
  udin: string;                       // Unique Document Identification Number (manual entry)
}
```

**Validation & Schema Rules:**
* `caName`: Required, trimmed, 2–100 characters.
* `capacity`: Required, one of `['individual', 'partner']`.
* `membershipNumber`: Required, numeric string (typically 5 to 6 digits).
* `firmName`: Required.
* `firmRegistrationNumber`: Mandatory if `capacity === 'partner'`. Optional/N/A if `individual`.
* `dateOfReport`: Required, valid date string (defaults to current date).
* `place`: Required, trimmed string.
* `udin`: Manual string input; cannot be empty when finalizing certificate, but format is flexible per `R-UDIN-001`.

---

### 2.2 Currency & Exchange Rate Parameters (`CurrencyDetails`)

```typescript
export interface CurrencyDetails {
  proposedCountryOfVisit: string;     // e.g. "United States", "United Kingdom", "Canada"
  currencyCode: string;               // ISO 4217 code (e.g. "USD", "GBP", "EUR", "CAD", "AUD")
  currencyName: string;               // Display name (e.g. "US Dollar", "British Pound")
  currencySymbol: string;             // Symbol (e.g. "$", "£", "€")
  exchangeRateINR: number;            // Rate in INR per 1 unit of Foreign Currency (e.g. 84.50)
  displayFormula: string;             // Auto-computed label (e.g. "1 USD = INR 84.50")
}
```

**Validation & Schema Rules:**
* `proposedCountryOfVisit`: Required.
* `currencyCode`: Required 3-letter uppercase code.
* `exchangeRateINR`: Required positive float ($> 0$). Zero or negative values are strictly prohibited.

---

### 2.3 Client Details Models (Discriminated Union)

#### Student Visa Client Details (`StudentVisaClientDetails`)
```typescript
export type RelationshipPrefix = 'S/o' | 'D/o' | 'W/o';

export interface StudentVisaClientDetails {
  certificateType: 'student_visa';
  applicantName: string;              // Full name as per passport
  relationshipPrefix: RelationshipPrefix; // 'S/o', 'D/o', or 'W/o'
  relativeName: string;               // Father's or Husband's name
  residentialAddress: string;         // Permanent address in India
  passportNumber: string;             // Indian passport number (e.g. "Z1234567")
  educationLoanAvailed: boolean;      // True if applicant has sanctioned education loan
}
```

#### Tourist Visa Client Details (`TouristVisaClientDetails` with `R-APP-001`)
```typescript
export interface TouristApplicant {
  id: string;                         // Unique UUID for stable list manipulation
  fullName: string;                   // Applicant name (e.g. "Mr. Nandireddy Nagasiva Reddy")
  relationshipToInviter: string;      // e.g. "Father", "Mother", "Brother"
  passportNumber: string;             // Passport number (e.g. "T8790888")
}

export type InviterStatus = 'employed' | 'student';
export type InviterGender = 'male' | 'female';
export type PurposeOfVisit = 'tourist_visa' | 'convocation_ceremony' | 'others';

export interface InviterEmploymentDetails {
  designation: string;                // e.g. "Senior Software Engineer"
  companyName: string;                // e.g. "Google LLC"
  companyAddress: string;             // e.g. "1600 Amphitheatre Pkwy, Mountain View, CA"
}

export interface InviterStudentDetails {
  collegeName: string;                // e.g. "Carnegie Mellon University"
  collegeAddress: string;             // e.g. "5000 Forbes Ave, Pittsburgh, PA"
  course: string;                     // e.g. "Master of Science in Computer Science"
}

export interface TouristVisaClientDetails {
  certificateType: 'tourist_visa';
  applicants: TouristApplicant[];     // Dynamic array of 1 or more applicants (R-APP-001)
  permanentAddress: string;           // Permanent residence of applicants in India
  inviterName: string;                // Full name of inviter residing abroad
  inviterGender: InviterGender;       // Determines "his/her" pronouns in legal template
  inviterForeignAddress: string;      // Residential address of inviter in host country
  purposeOfVisit: PurposeOfVisit;     // Dropdown selection
  purposeOfVisitOther?: string;       // Populated if purposeOfVisit === 'others'
  inviterStatus: InviterStatus;       // 'employed' or 'student'
  employmentDetails?: InviterEmploymentDetails; // Conditional on status === 'employed'
  studentDetails?: InviterStudentDetails;       // Conditional on status === 'student'
}

export type ClientDetails = StudentVisaClientDetails | TouristVisaClientDetails;
```

---

### 2.4 Financial Annexure Models (Dynamic Rows)

Every row across all annexures shares a base interface providing stable identity and calculated amounts.

```typescript
export interface BaseAnnexureRow {
  id: string;                         // UUID for UI key stability and immutable row tracking
  amountINR: number;                  // Input amount in INR (>= 0)
  amountFC: number;                   // Auto-calculated: amountINR / exchangeRateINR
}
```

#### Annexure I: Immovable Property of the Family
```typescript
export interface ImmovablePropertyRow extends BaseAnnexureRow {
  propertyType: string;               // e.g. "Open Plot", "Residential Flat", "Agricultural Land"
  measurement: string;                // e.g. "2400 sq.ft", "2 Acres", "150 sq.yards"
  address: string;                    // Location of the property
  heldInNameOf: string;               // Legal owner(s) name
  relationshipWithApplicant: string;  // e.g. "Self", "Father", "Mother"
}
```

#### Annexure II: Bank Balances
```typescript
export type BankAccountType = 'fixed_deposit' | 'savings_account' | 'current_account';

export interface BankBalanceRow extends BaseAnnexureRow {
  accountType: BankAccountType;       // Category dropdown
  bankName: string;                   // Name of bank (e.g. "State Bank of India")
  accountNumber?: string;             // Account or FDR reference number
}
```

#### Annexure III: Annual Income of the Family (`R-INC-001`)
```typescript
export type IncomeCategory = 
  | 'gross_total_income' 
  | 'rental_income' 
  | 'salary_income' 
  | 'agricultural_income' 
  | 'business_profession_income' 
  | 'others';

export interface AnnualIncomeRow extends BaseAnnexureRow {
  category: IncomeCategory;           // Income source
  description?: string;               // Required if category === 'others'
  earnedBy?: string;                  // Family member earning this income
}
```

#### Annexure IV: Details of Education Loan (`R-LOAN-001`, Conditional)
```typescript
export interface EducationLoanRow extends BaseAnnexureRow {
  bankName: string;                   // Sanctioning bank name
  accountNumber: string;              // Loan sanction or account number
  branch: string;                     // Bank branch
  loanHeldInNameOf: string;           // Borrower / Co-borrower names
}
```

#### Annexure V: Family Savings
```typescript
export type FamilySavingsCategory = 'gold' | 'lic_policy' | 'pf_balance' | 'shares' | 'others';

export interface FamilySavingsRow extends BaseAnnexureRow {
  category: FamilySavingsCategory;    // Asset category
  particulars: string;                // Specific metadata:
                                      // - Gold: quantity in grams, held in name of
                                      // - LIC: policy number, insurer name, held in name of
                                      // - PF: account number
                                      // - Shares: company name, demat ref
                                      // - Others: free text description
}
```

---

### 2.5 Summary Table & Aggregate Totals Model

```typescript
export interface AnnexureSummaryLine {
  slNo: number;                       // 1-based index
  sourceOfFunds: string;              // Descriptive title
  amountINR: number;                  // Total INR for this annexure
  amountFC: number;                   // Total FC for this annexure
  referenceAnnexure: string;          // e.g. "Annexure - I"
}

export type LoanReviewStatus = 'pending_ca_review' | 'included' | 'excluded';
export type AccountingApprovalStatus = 'unresolved' | 'approved';
export type CertificateFinalEligibility = 'provisional_only' | 'final_certified';

export interface RoundingDiscrepancyInfo {
  hasDiscrepancy: boolean;            // true if Math.abs(displayedRowsSumFC - convertedAggregateFC) > 0
  displayedRowsSumFC: number;         // Sum of individually rounded 2-decimal rows
  convertedAggregateFC: number;       // Direct conversion of unrounded INR sum / exchange rate
  discrepancyDeltaFC: number;         // Math.abs(displayedRowsSumFC - convertedAggregateFC) as exact decimal
  currencyCode: string;               // Destination currency code (e.g. "USD", "GBP", "EUR")
  currencySymbol: string;             // Destination currency symbol (e.g. "$", "£", "€")
  accountingApprovalStatus: AccountingApprovalStatus; // Strictly 'unresolved' in prototype
  certificateFinalEligibility: CertificateFinalEligibility; // Strictly 'provisional_only'
  warningMessage?: string;            // Dynamic message: "...by [currencySymbol][discrepancyDeltaFC] [currencyCode]"
}

export interface FinancialSummaryData {
  summaryLines: AnnexureSummaryLine[];
  
  // Confirmed Asset Totals (Annexures I + II + V)
  totalAssetsINR: number;
  totalAssetsFC: number;
  
  // Quarantined Education Loan (Annexure IV) per R-LOAN-001
  loanTotalINR: number;
  loanTotalFC: number;
  loanStatus: LoanReviewStatus;       // 'pending_ca_review' for prototype
  
  // Annual Income Totals (Annexure III) per R-INC-001 (Separated from Net Worth)
  annualIncomeINR: number;
  annualIncomeFC: number;
  
  // Subtotal Rounding Discrepancy Tracking per UNRES-ROUND-001
  roundingDiscrepancy: RoundingDiscrepancyInfo;

  // Formatted Written Representations
  grandTotalAssetsFCWords: string;    // e.g. "United States Dollars Seven Hundred..."
  annualIncomeFCWords: string;
}
```

---

### 2.6 Full Certificate Document State (Browser Tab Session Draft — `R-STORE-001`)

```typescript
export interface CertificateDraftSession {
  sessionId: string;                  // In-session unique draft ID
  createdAt: string;                  // ISO timestamp
  lastModifiedAt: string;             // ISO timestamp
  certificateType: 'student_visa' | 'tourist_visa';
  isDemoProfile?: boolean;            // true if loaded via R-DEMO-001
  demoProfileLabel?: string;          // e.g. "DEMO — FICTIONAL DATA"
  caDetails: CADetails;
  currencyDetails: CurrencyDetails;
  clientDetails: ClientDetails;
  annexures: {
    immovableProperties: ImmovablePropertyRow[];
    bankBalances: BankBalanceRow[];
    annualIncomes: AnnualIncomeRow[];
    educationLoans: EducationLoanRow[];
    familySavings: FamilySavingsRow[];
  };
  summary: FinancialSummaryData;
  isDraftValid: boolean;
}
```

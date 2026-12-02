# Project Bala — Live Browser E2E Defects Register

**Validation Run:** 2026-11-29  
**Policy:** Existing source code was **not modified** during this validation run. Approval is requested before applying fixes.

---

## Blocking Defects

### `DEFECT-01` — Manual Tourist Visa Workflow Blocked at Step 5 (`Client Details`)
- **Severity:** **Critical / Blocking** (`TC-P7-01` = **FAIL**)
- **Affected Scope:** All manual Tourist Visa certificates (`inviterStatus === 'employed'` or `'student'`) AND advancing past Step 5 on the 1-Click Tourist Demo profile.
- **Steps to Reproduce:**
  1. Start a new **Tourist / Visitor Visa** certificate (`Dashboard -> New Certificate -> Tourist / Visitor Visa`).
  2. Fill valid CA Details (Step 3) and Currency Details (Step 4).
  3. On Step 5 (`Client Details`), keep `Inviter Current Status Abroad = Employed (Working Professional)`, fill all visible applicant rows, addresses, and employment fields (`Designation`, `Company Name`, `Company Address`), then click **Continue**.
- **Actual Result:** Step navigation is blocked on Step 5 with validation alert:
  > *"Please resolve the following required fields before continuing: College name is required · College address is required · Course is required"*  
  *(Evidence: [`screenshots/08b_tourist_client_blocked.png`](file:///E:/project2/CA/screenshots/08b_tourist_client_blocked.png))*
- **Root Cause:**
  1. `INITIAL_TOURIST_CLIENT_DETAILS` (`src/state/types.ts` lines 225–234) and `createTouristDemoProfile()` (`src/state/demo-profiles.ts` lines 247–251) initialize both `employmentDetails` and `studentDetails` with non-`undefined` objects containing empty strings (`''`).
  2. `TouristVisaClientDetailsBaseSchema` (`src/domain/validation/schemas.ts` lines 230–231) attaches `.min(1)` field validators via `InviterEmploymentDetailsSchema.optional()` and `InviterStudentDetailsSchema.optional()`, which Zod runs on whichever nested object is defined—even when hidden for the inactive `inviterStatus`!
- **Recommended Fix (Awaiting Approval):** Make inactive `employmentDetails`/`studentDetails` optional in schema before `superRefine` OR validate `employmentDetails` strictly inside `.superRefine()` when `data.inviterStatus === 'employed'` and `studentDetails` strictly when `data.inviterStatus === 'student'`.

---

## Non-Blocking Functional, Visual & PDF Defects

### `DEFECT-02` — Mobile (`375px`) Printable Certificate Preview Clips Inner Tables
- **Severity:** High (UX / Mobile Preview)
- **Where Observed:** Step 7 (`PreviewStep` -> `PrintableCertificateSheet.tsx`) at `375×812` mobile viewport ([`screenshots/14_mobile_375.png`](file:///E:/project2/CA/screenshots/14_mobile_375.png)).
- **Description:** Although `document.documentElement.scrollWidth` stays at `375`, inner A4 `<table>` elements (`SUMMARY OF SOURCES OF FUNDS`, `DETAILED FINANCIAL ANNEXURES`) clip on the right edge inside their card container instead of scrolling horizontally via an `overflow-x-auto` wrapper.

### `DEFECT-03` — Missing-Glyph Box (`▯`) on Rounding Discrepancy PDF Banner
- **Severity:** Medium (PDF Visual Polish)
- **Where Observed:** Phase 9 discrepancy stress PDF (`disc_student.pdf`, Page 1) generated when `Δ > $0.00`.
- **Description:** `src/domain/calculations/discrepancy-engine.ts` (line 80) prefixes `warningMessage` with `'⚠️ '` (`U+26A0 + U+FE0F`). `pdfmake`'s bundled `Roboto` font lacks this Unicode emoji glyph and renders a missing-glyph rectangle (`▯`) directly before `[Pending CA Review: Subtotal Rounding Discrepancy Detected...]`.

### `DEFECT-04` — Minor Demo Presentation & Workflow Gaps (Low / Informational)
1. **`DEFECT-04a` — `FRN` Hidden for `Individual` Signing Capacity (`CADetailsStep.tsx`):** Choosing `Individual` hides the Firm Registration Number field (`firmRegistrationNumber`), so a user wishing to test entering `FRN: 012345X` under `Individual` capacity must switch to `Partner` capacity to view/edit FRN.
2. **`DEFECT-04b` — Diagonal `DEMO — FICTIONAL DATA` Watermark Absent on Manually Entered Drafts:** Only 1-click Demo Profiles (`isDemoProfile === true`) render the diagonal `DEMO — FICTIONAL DATA` watermark on PDFs. Manually entered fictional data displays `"PROVISIONAL PROTOTYPE DEMONSTRATION — NOT A FINAL CA CERTIFICATE"` in the header and `"(Manual Entry — Unverified)"` on UDIN without a diagonal watermark ([`Fresh_Student_Visa_E2E.pdf`](file:///E:/project2/CA/docs/samples/Fresh_Student_Visa_E2E.pdf)).
3. **`DEFECT-04c` — Static Letterhead Grammar Details:** When `proposedCountryOfVisit` is `"United States of America"`, Note 4 / body text prints *"to United States of America"* (missing *"the"*), and `pdfmake` justification occasionally widens `"S/ o"` spacing slightly.

---

## Untested Scope / Known Limitations

- **Mozilla Firefox (`NOT TESTED`):** Firefox browser binary and Playwright Firefox runtime are not installed on this Windows host. Cross-browser validation is limited to Chromium (`Google Chrome` and `Microsoft Edge`).

# Project Bala — Generated PDF vs. Original Blueprint Comparison

**Audit Date:** 2026-11-29  
**Originals Compared Against:** Pages 6, 7, 8 & 9 of Original Project Bala Specification (`media_1795883358151_98f6e333.pdf`)  
**Actual Browser-Generated PDFs Inspected (Page-by-Page):**
1. Student Visa E2E PDF: [`docs/samples/Fresh_Student_Visa_E2E.pdf`](file:///E:/project2/CA/docs/samples/Fresh_Student_Visa_E2E.pdf) (3 pages)
2. Tourist Visa Demo PDF: [`docs/samples/Fresh_Tourist_Visa_E2E_DemoProfile.pdf`](file:///E:/project2/CA/docs/samples/Fresh_Tourist_Visa_E2E_DemoProfile.pdf) (3 pages)
3. Student Visa Rounding Discrepancy PDF: `disc_student.pdf` (3 pages)

---

## 1. Layout, Pagination & Print Quality Inspection

| Check | Student E2E PDF (`Fresh_Student_Visa_E2E.pdf`) | Tourist Demo PDF (`Fresh_Tourist_Visa_E2E_DemoProfile.pdf`) | Notes |
|---|---|---|---|
| A4 Page Format & Margins | 3 A4 pages, balanced margins | 3 A4 pages, balanced margins | Clean typography & border rules |
| Text Clipping / Overlaps | None observed | None observed | Zero overlaps or overflow |
| Table Alignment & Repeated Headers | Summary + Annexures I–V cleanly aligned | `headerRows: 1` repeats Summary table header seamlessly across Page 1 -> Page 2 break | Clean multi-page table break |
| Discrepancy Warning Box Rendering | — *(zero delta on dataset)* | — *(zero delta on dataset)* | **Defect found in `disc_student.pdf` (`DEFECT-03`):** `⚠️` renders as missing-glyph box `▯` |
| Watermark & Prototype Disclosures | Header banner present (`PROVISIONAL PROTOTYPE...`); diagonal `DEMO` watermark omitted (`DEFECT-04b`) | Header banner + diagonal `DEMO — FICTIONAL DATA` watermark present on all pages | Watermark triggers only for `isDemoProfile === true` |

---

## 2. Student Visa Certificate Comparison (Blueprint Page 7 vs Generated PDF)

| Blueprint Item (Page 7) | Present in Generated PDF? | Differences / Dispositions Found |
|---|---|---|
| Title `CERTIFICATE OF FINANCIAL CAPACITY` | Yes (`Page 1`) | Added subtitle `"Student Visa Financial Assessment"` |
| `TO WHOMSOEVER IT MAY CONCERN` + Firm Letterhead | Yes (`Page 1`) | Generated above body with firm name & office address |
| Para 1: CA Name, ICAI Member, Firm Name, Applicant, `S/o`/`D/o`/`W/o`, Address, Passport | Yes (`Page 1`) | Exact phrasing match; justified alignment stretches `"S/ o"` slightly |
| Para 2: Family position & higher studies in `Proposed Country of Visit` | Yes (`Page 1`) | Dynamic country injected (`United States of America`) |
| Para 3: Foreign denominated Currency & Ex-`<CODE>` figure + Words | Yes (`Page 1`) | Shows `Ex-USD 309,411.76 (United States Dollars ... only)` |
| Summary Table (`Sl No.`, `Sources of Funds`, `INR`, `<FC>`, `Reference`) | Yes (`Page 1`) | Uses Annexures I + II + V; appends **Segregated Annual Income (`R-INC-001`)** & **Quarantined Education Loan (`R-LOAN-001`)** tables |
| Notes 1–4 | Yes (`Page 2`) | **Note 1** adapts *"nearest units of denomination"* -> *"two decimal places"* (`UNRES-NOTE-002`); **Note 4** injects dynamic country (`UNRES-NOTE-001`), missing `"the"` before `United States of America` |
| Signature Block: Firm Name, Chartered Accountants, CA Name, M.No, FRN, UDIN, Place, Date | Yes (`Page 2`) | Includes ICAI seal box; **`FRN` omitted when Capacity = `Individual` (`DEFECT-04a`)** |
| Detailed Annexures I–V Schedules | Yes (`Page 3`) | Appended as clean supporting schedules |

---

## 3. Tourist Visa Certificate & Financial Data Questionnaire Comparison (Blueprint Pages 8–9 vs Generated PDF)

| Blueprint Item (Pages 8–9) | Present in Generated PDF? | Differences / Dispositions Found |
|---|---|---|
| Heading `NET WORTH CERTIFICATE` (`Tourist / Visitor Visa Assessment`) | Yes (`Page 1`) | Followed by `Invitation and Financial Background` narrative |
| Inviter Name, Foreign Address, Employed vs Student clause | Yes (`Page 1`) | Verified Employer details cleanly; Student inviter UI works in preview |
| Invitee relationship & gender pronouns (`his`/`her`, `"parents"`) | Partial (`Page 1`) | `his`/`her` dynamic; non-parent relationship avoids `"parents"` in invite clause **but hardcodes `"Son"/"Daughter"` in Para 3** (`GAP-06` / `UNRES-REL-001`) |
| Passport Details of Invitees Table (multi-applicant rows) | Yes (`Page 1`) | Verified multi-row Name, Relationship, Passport table |
| Permanent Residence, Purpose & Return-to-India statement | Yes (`Page 1`) | Matches Blueprint Page 8 clauses |
| **`FINANCIAL DATA QUESTIONNAIRE OF TOURIST VISA APPLICATION`** (Page 9) | Yes (`Page 1`) | Includes CA Name, ICAI Member, Purpose, round-trip airfare/accommodation/incidental expenses clause, and applicant-funded wording |
| Summary Table + Notes 1–2 + Signature / M.No / UDIN / Place / Date | Yes (`Pages 1–2`) | Flows directly into single Summary + Signature block (whereas Page 8 showed UDIN placeholder above Page 8->9 split; Note 1–2 follow `UNRES-NOTE-001`/`002` tags) |
| **Manual End-to-End Blocker Warning** | **NO (Manual Flow Blocked)** | Because `DEFECT-01` blocks manual Step 5 (`Client Details`), this PDF comparison reflects **1-Click Tourist Demo output only** |

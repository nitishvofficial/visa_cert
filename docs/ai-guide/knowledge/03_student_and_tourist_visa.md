---
document_id: kb-03-student-tourist-visa
title: Student Visa vs. Tourist Visa Workflows
category: visa_types, templates
rag_ingestion_order: 6
role_scope: beginner_ca, intermediate_ca, audit_staff
contains_pending_rules: true
related_docs:
  - ../VISACERT_AI_KNOWLEDGE_BASE.md
  - ../UNRESOLVED_BUSINESS_RULES.md
  - 02_client_and_certificate_management.md
  - 07_annexure_IV_education_loans.md
---

# 03 — Student Visa vs. Tourist Visa Workflows

## 1. What It Means
VisaCert Studio supports two statutory certificate paths:
1. **Student Visa — Certificate of Financial Capacity** (single student applicant + optional quarantined education loan).
2. **Tourist / Visitor Visa — Net Worth Certificate** (multi-applicant invitee table + foreign host inviter profile).

## 2. Why It Is Needed
Foreign universities/immigration portals (e.g., US F-1 / I-20, UKVI, Canada IRCC, Australia Subclass 500) require a **Certificate of Financial Capacity** tailored to one student, whereas visitor visas (US B1/B2, Schengen, UK Standard Visitor, Australia Subclass 600) require a **Net Worth Certificate** showing Indian economic ties, multiple invitee passport details (`R-APP-001`), and the foreign inviter's residential/employment or study status.

## 3. Where to Find It
- **Select Type:** `Certificates → Step 2 (Certificate Type)` (`CertSelectStep`) or **Templates** (`TemplatesView`).
- **Student vs. Tourist Inputs:** `Certificates → Step 5 (Client Details)` (`ClientStep`).

## 4. How to Use It (Step-by-Step)

### A. Student Visa Path
1. Choose **Student Visa** in Step 2 (or **Use Student Visa Template** in **Templates**).
2. In Step 5 (`Client Details`), enter:
   - `Applicant Full Name` (as per passport)
   - `Relationship Prefix`: `S/o` (Son of), `D/o` (Daughter of), or `W/o` (Wife of)
   - `Father's Full Name` or `Husband's Full Name` (`relativeName`)
   - `Passport Number` (non-empty alphanumeric, auto-uppercased)
   - `Permanent Indian Residential Address`
   - **Sanctioned Education Loan Facility (`SR-COND-001`):** Select `Yes (Enable Annexure IV)` or `No`.
3. Proceed to Step 6 (`Sources of Funds`). If `Yes` was chosen, **Annexure IV** appears beneath Annexure III.

### B. Tourist / Visitor Visa Path
1. Choose **Tourist / Visitor Visa** in Step 2.
2. In Step 5 (`Client Details`), complete:
   - **Applicants / Invitees List (`R-APP-001`):** At least 1 applicant required (`Full Name`, `Relationship to Inviter` such as `Father` / `Mother` / `Spouse`, and `Passport Number`). Click **+ Add Applicant** for additional family members.
   - `Permanent Residential Address in India`
   - `Purpose of Visit`: `Tourist Visa / Family Visit`, `Convocation Ceremony`, or `Others (Specify)` (requires description when `Others` selected).
   - **Host Inviter Residing Abroad:** `Inviter Full Name`, `Inviter Gender` (`Male` → uses `"his"` / `"Son"`, `Female` → uses `"her"` / `"Daughter"`), `Inviter Residential Address Abroad`, and `Inviter Current Status Abroad`:
     - If `Employed`: `Designation`, `Company Name`, `Company Address` (all required).
     - If `Student`: `Course Pursued`, `University / College Name`, `University / College Address` (all required).

## 5. Expected Result
- Step 7 and the PDF renderer automatically build either:
  - `CERTIFICATE OF FINANCIAL CAPACITY` (Student Visa) with optional quarantined Annexure IV table, or
  - `NET WORTH CERTIFICATE` + `FINANCIAL DATA QUESTIONNAIRE OF TOURIST VISA APPLICATION` with the multi-applicant passport table and inviter details.

## 6. Common Mistakes
- **Selecting `Tourist Visa` when trying to declare a Student Education Loan:** The education loan toggle (`educationLoanAvailed`) lives on the Student Visa form; Net Worth excludes loans on both paths.
- **Using Tourist Visa for non-parent visitors without reviewing statutory wording (`UNRES-REL-001`):** Note that the return-visit sentence currently outputs *"to visit their Son/Daughter"* based on inviter gender (`UNRES-REL-001` is **PENDING CA APPROVAL**).
- **Expecting co-sponsor passport numbers on Student Visa (`UNRES-PASS-001`):** Currently only the student's passport number is captured unless `UNRES-PASS-001` is updated by CA decision.

## 7. Frequently Asked Questions

**Q: Can I switch between Student Visa and Tourist Visa after filling annexures?**
Yes, you can change Certificate Type in Step 2, and separate `studentClientDetails` and `touristClientDetails` state objects are preserved; however, changing Certificate Type invalidates any prior CA approval and requires re-validating Step 5 before Step 7.

**Q: Why does Student Visa still have the `[ADAPTATION - PENDING CA APPROVAL per UNRES-NOTE-001]` tag?**
Source templates hardcoded *"the United States of America"*; dynamically inserting any destination country remains marked pending CA confirmation (`UNRES-NOTE-001`) until explicitly confirmed in Review & Approval.

---
document_id: kb-02-client-certificate-mgmt
title: Client Management & Certificate Lifecycle
category: clients, certificates
rag_ingestion_order: 5
role_scope: beginner_ca, intermediate_ca, audit_staff
contains_pending_rules: false
related_docs:
  - ../VISACERT_AI_KNOWLEDGE_BASE.md
  - 01_getting_started.md
  - 03_student_and_tourist_visa.md
  - 12_review_and_approval.md
  - 13_corrections_and_resubmission.md
---

# 02 — Client Directory & Certificate Lifecycle

## 1. What It Means
**Client Management** lets you store reusable client identities (name, passport, address, default visa type), while **Certificate Management** tracks each individual financial certificate independently across a strict **7-state lifecycle** (`Draft` → `Data Complete` → `Generated` → `Under CA Review` / `Correction Required` → `Approved by CA` → `Exported`).

## 2. Why It Is Needed
One family may apply for both a **Student Visa** (for a child) and a **Tourist Visa** (for parents attending convocation). Keeping client profiles separate from certificate snapshots ensures editing one certificate never silently alters another certificate's figures, annexures, or approval status.

## 3. Where to Find It
- **Client Directory:** Left sidebar → **Clients** (`ClientsView`).
- **Certificate List & New Certificate:** Left sidebar → **Dashboard** (`DashboardView`), or directly inside a selected client card under **Clients**.
- **Active Certificate Editor:** Left sidebar → **Certificates** (`CertificateWizard`).

## 4. How to Use It (Step-by-Step)

### A. Create or Edit a Client
1. Open **Clients** and click **Add Client**.
2. Enter **Applicant / Family Name** (required), **Primary Passport Number**, **Residential Address / City**, and **Primary Certificate Type** (`Student Visa` or `Tourist Visa`).
3. Click **Save Client**.
4. Select the client in the directory list to inspect **Associated Certificates** or click **New Student Cert** / **New Tourist Cert**.

### B. Understand the 7 Certificate Lifecycle Statuses

| Status Badge | Internal Status | What It Means | Editable Directly? |
|---|---|---|---|
| **Draft** | `draft` | Incomplete or unsubmitted draft certificate. | Yes |
| **Data Complete** | `data_complete` | Required CA, currency, client schemas pass Zod checks and Net Worth > ₹0. | Yes |
| **Generated** | `generated` | A Draft PDF or preview was generated. **Does NOT mean Approved by CA.** | Yes (edits clear prior approval if any) |
| **Under CA Review** | `pending_ca_review` | Awaiting explicit CA review confirmations / decision. | Yes (review notes & fields) |
| **Correction Required** | `correction_required` | Open correction issues exist or `Request Correction` was clicked. | Yes (via Correction Mode / wizard) |
| **Approved by CA** | `approved` | All backend approval gates passed and CA explicitly clicked `Approve Certificate`. | Material edits invalidate approval |
| **Exported** | `exported` | Final PDF exported with valid 18-char UDIN. **Locked & immutable.** | No — click `Request Correction` first |

## 5. Expected Result
- Every certificate gets a unique `certificateId` (e.g., `cert-...`) and maintains independent version snapshots (`v1`, `v2`, ...) and evidence links.
- Deleting a client cascades to remove its saved certificates and redacts sensitive audit summaries (`"[Redacted — deleted client/snapshot]"`).

## 6. Common Mistakes
- **Treating `Generated` as `Approved by CA`:** Generating a draft PDF only records `Generated`. Final export remains blocked until **Review & Approval** succeeds.
- **Forgetting to click `Save Current Session Draft` / `Save Draft Snapshot`:** When signed in, click **Save Current Session Draft** (Dashboard) or **Save Draft Snapshot** (Step 7) to ensure fresh edits are saved to PostgreSQL (and auto-created before attaching S3 evidence).
- **Trying to edit or re-approve an `Exported` certificate:** Once `Exported`, `PUT` saves and `POST /approve` return `409 Conflict` until you click **Request Correction**.

## 7. Frequently Asked Questions

**Q: Can one client have multiple certificates?**
Yes. A single client in **Clients** can own multiple independent Student Visa and Tourist Visa certificates, each with its own financial rows, status, and S3 documents.

**Q: What happens to Client Directory if I save a certificate before adding a client manually?**
When authenticated, `PUT /api/certificates/{cert_id}` automatically provisions a linked client record in your account scope if `clientId` does not exist in PostgreSQL yet.

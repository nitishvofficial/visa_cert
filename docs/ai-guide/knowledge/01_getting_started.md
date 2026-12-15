---
document_id: kb-01-getting-started
title: Getting Started, Authentication & Workspace Navigation
category: onboarding, auth
rag_ingestion_order: 4
role_scope: beginner_ca, audit_staff
contains_pending_rules: false
related_docs:
  - ../VISACERT_AI_KNOWLEDGE_BASE.md
  - 02_client_and_certificate_management.md
  - 11_ca_verification.md
  - 16_glossary.md
---

# 01 — Getting Started, Login & Workspace Modes

## 1. What It Means
Getting started in VisaCert Studio involves choosing how you sign in (`Authenticated Practitioner Account` vs. `Guest Mode`), setting up your Chartered Accountant (CA) practitioner credentials (`CAProfile`), and navigating the 7-module workspace.

## 2. Why It Is Needed
- **Authenticated Cloud Sync** ensures client directories, certificates, immutable versions, and supporting evidence binaries (stored privately in encrypted Amazon S3) persist across devices and sessions under strict per-user PostgreSQL Row-Level Security (`app_user`).
- Setting up your **CA Profile (`CA Name` + `ICAI Membership Number`)** is also required before the backend will allow you to mark uploaded evidence as `Verified` (accounts without a CA Profile receive `403 Forbidden`).

## 3. Where to Find It
- **Sign In / Sign Up / Forgot Password / Guest Access:** `/` → click **Sign In** or **Get Started** (`/login`, `AuthScreen`).
- **Workspace Navigation:** Left sidebar (`WorkspaceShell`) with `Dashboard`, `Clients`, `Certificates`, `Financial Records`, `Review & Approval`, `Templates`, and `Settings`.
- **CA Practitioner Profile Fields:** `Certificates → Step 3 (CA & Firm Details)` (or persisted automatically via `/api/ca-profile`).

## 4. How to Use It (Step-by-Step)

### A. Create an Account & Sign In
1. Click **Sign Up** on the login card.
2. Fill in **Full Name**, **Email Address**, and a **Password** meeting all 5 rules (`>= 8` characters, uppercase `A–Z`, lowercase `a–z`, numeric digit `0–9`, special character).
3. Re-enter **Confirm Password** and check **I accept the Terms of Service and Privacy Policy**.
4. Click **Create Account**. Email verification is not required in the current configuration, so you sign in immediately (or can log back in using **CA Practitioner Sign In**).
5. Optionally check **Remember me on this trusted workstation** to extend the `HttpOnly` refresh cookie session to 14 days (default is 12 hours).

### B. Ephemeral Guest Mode (Quick Single-Tab Use Only)
1. Click **Continue as Guest** at the bottom of the login card.
2. Drafts stay only in browser `sessionStorage` (`visacert_draft`) — **never** `localStorage`.
3. To store attachments locally while in Guest Mode, grant opt-in IndexedDB consent on **Financial Records** or in **Settings**, and download an AES-256-GCM `.enc.json` backup in **Settings** before closing the tab.

### C. Explore the Sidebar & Dashboard
- **Dashboard:** Displays 4 KPI cards (`Total Certificates`, `Drafts & Complete`, `Pending CA Review`, `Approved & Exported`), the **Certificates & Active Drafts** list (with **Save Current Session Draft** and **New Certificate**), **Recent Clients**, and **Recent Activity**.
- **Settings:** Configure inactivity timeout (`5` to `240` minutes, default `30`), export/restore encrypted backups, and view session exchange rate history and audit events.

## 5. Expected Result
- After signing in, your workspace hydrates from PostgreSQL (`/api/workspace`), displays your saved clients/certificates on the Dashboard, and binds uploaded files to your private S3 folder.

## 6. Common Mistakes
- **Closing a Guest Mode browser tab expecting data to remain:** Guest Mode clears when the tab closes. Always use an Authenticated account for real client engagements, or export an `.enc.json` backup.
- **Trying to verify evidence before saving CA & Firm Details:** Ensure `CA Signing Name` and `ICAI Membership Number` are saved in your CA Profile first.
- **Setting partner capacity without an FRN:** When Signing Capacity is `As a Partner of a Firm` (`partner`), **Firm Registration Number (`FRN`)** is mandatory.

## 7. Frequently Asked Questions

**Q: Can an assistant prepare certificates without my password?**
Each practitioner should use their own Supabase account. If a staff member does not have a CA Profile (`caName` + `membershipNumber`), they can create drafts and upload files into `Pending Verification`, **but only an account with a valid CA Profile can verify documents (`Verified`)**.

**Q: Does Guest Mode upload any client data to the cloud?**
No. Guest Mode operates locally inside the browser tab (`sessionStorage` and opt-in `IndexedDB`) and does not upload files to Amazon S3 or PostgreSQL.

**Q: What if I forget my password?**
Click **Forgot password?** on the Sign In form, enter your email to request a reset link/token, then enter the new password on the **Set New Password** form.

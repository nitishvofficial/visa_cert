# Implementation Gap Report — VisaCert Studio (Project Bala)

This report honestly classifies every gap encountered during conversion from demonstration mode to a real multi-user application.

## 1. Resolved Defects Fixed in This Conversion
- **Fixed (`DEFECT-01` — Hidden Inactive Tourist Inviter Sub-object Blocking Validation):** Updated [schemas.ts](file:///e:/project2/CA/src/domain/validation/schemas.ts) (`applyTouristConditionalValidation`) and initialized [types.ts](file:///e:/project2/CA/src/state/types.ts) / [demo-profiles.ts](file:///e:/project2/CA/src/state/demo-profiles.ts) so inactive `studentDetails` / `employmentDetails` objects never block advancing when `inviterStatus` is `'employed'` or `'student'`. Verified in `Suite 10` and live Chrome Tourist Visa E2E.
- **Fixed (`DEFECT-02` — Mobile Horizontal Overflow on Printable Preview):** Wrapped certificate preview tables in horizontally scrollable containers (`overflow-x-auto print:overflow-visible`) inside [PrintableCertificateSheet.tsx](file:///e:/project2/CA/src/features/certificates/components/PrintableCertificateSheet.tsx). Verified at `375x812` mobile viewport (`scrollWidth <= innerWidth`).
- **Fixed (`DEFECT-03` — Missing PDF Font Glyph for Emoji Warning):** Replaced unsupported Unicode warning emoji (`⚠️ `) with ASCII `WARNING: ` inside [pdf-renderers.ts](file:///e:/project2/CA/src/infrastructure/pdf/pdf-renderers.ts). Verified in `real_e2e_student.pdf` and `real_e2e_tourist.pdf`.
- **Fixed (`DEFECT-04a` — FRN Input & Rendering Visibility):** Made FRN always visible on [CADetailsStep.tsx](file:///e:/project2/CA/src/features/certificates/steps/CADetailsStep.tsx) (required for Partner, optional for Individual) and printed `FRN:` in [PrintableCertificateSheet.tsx](file:///e:/project2/CA/src/features/certificates/components/PrintableCertificateSheet.tsx) / [pdf-renderers.ts](file:///e:/project2/CA/src/infrastructure/pdf/pdf-renderers.ts) whenever populated.
- **Removed Demo-Only Production Behavior:** Removed fake Sign In / Sign Up panels, `Student Demo` / `Tourist Demo` quick-load buttons, and `DEMO — FICTIONAL DATA` warnings from live user flows in [DashboardView.tsx](file:///e:/project2/CA/src/features/dashboard/DashboardView.tsx), [WorkspaceShell.tsx](file:///e:/project2/CA/src/app/WorkspaceShell.tsx), [EntryStep.tsx](file:///e:/project2/CA/src/features/certificates/steps/EntryStep.tsx), and non-demo [certificate-builders.ts](file:///e:/project2/CA/src/domain/templates/certificate-builders.ts) banners.

## 2. Partially Implemented / Local-Only Capabilities
- **Binary Evidence Blobs (`IndexedDB`):** Client and certificate metadata, annexure line items, exchange-rate metadata, and CA review decisions persist to server SQLite (`certificates.snapshot_json`), whereas uploaded raw binary evidence attachments still remain local opt-in `IndexedDB` blobs in the browser rather than uploaded to server object storage.
- **Live FX Rate Fetching:** Currency rates remain manually editable with offline defaults (`Indicative Offline Default — Verify RBI/SBI Rate`) and full provenance metadata; no external live FX API is queried by design to avoid network leakage of financial context.

## 3. Waiting for External Config
- **Live Outbound SMTP Emails (`SMTP_HOST`, `SMTP_FROM`, `SMTP_USER`, `SMTP_PASS`):** The backend [mailer.ts](file:///e:/project2/CA/server/mailer.ts) implements real TCP/TLS SMTP transmission, while local workspace runs without external SMTP credentials (`smtp_not_configured`). Token verification and password reset were verified end-to-end using `MAILER_TEST_OUTBOX_DIR`; real inbox delivery requires configuring SMTP env vars in `.env`.
- **TLS / Reverse Proxy Termination (`COOKIE_SECURE=true`, `NODE_ENV=production`):** Local testing runs over `http://127.0.0.1`; production requires HTTPS termination in Nginx/Caddy/Traefik.

## 4. Waiting for CA Approval (`UNRES-*`)
- Unresolved accounting/legal policy items (`R-LOAN-001` education loan quarantine vs deduction, rounding discrepancy tolerance/notes `TC-CALC-10`, Note 1 FX adaptation `UNRES-NOTE-002`, and Tourist adaptation note `UNRES-NOTE-001`) remain intentionally surfaced as provisional gates pending formal sign-off from a practicing Chartered Accountant.

## 5. Browser Compatibility Gap
- **Mozilla Firefox:** Not executed locally because Firefox is not installed in the host test environment (only Google Chrome and Microsoft Edge were present; live E2E verification executed against real headless Google Chrome).

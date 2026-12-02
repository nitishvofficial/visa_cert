# Data Persistence Implementation — VisaCert Studio (Project Bala)

## Status Classification
- **SQLite Relational User-Scoped Backend Persistence:** **Fully Implemented**
- **Session Recovery Buffer (`sessionStorage`) & Opt-In Binary Evidence Store (`IndexedDB`):** **Fully Implemented**
- **Live PostgreSQL Cutover Adapter:** **Not Implemented** (Current server uses Node.js built-in `node:sqlite`; schema uses standard normalized SQL tables and composite `(user_id, id)` keys designed for clean migration if horizontal scaling is added later).

## Relational Schema (`server/db.ts`)
Implemented in [server/db.ts](file:///e:/project2/CA/server/db.ts) with `PRAGMA foreign_keys = ON;` and `PRAGMA journal_mode = WAL;` (for file-backed databases):

- **`users`**: `id`, `full_name`, `email` (unique), `password_hash`, `email_verified`, `terms_accepted_at`, `created_at`, `updated_at`.
- **`sessions`**: `id`, `token_hash` (unique SHA-256), `user_id` (FK cascade), `remember_me`, `expires_at`, `created_at`, `last_seen_at`.
- **`verification_tokens`**: `id`, `user_id` (FK cascade), `token_hash` (unique SHA-256), `purpose` (`email_verify` | `password_reset`), `expires_at`, `consumed_at`, `created_at`.
- **`ca_profiles`**: `user_id` (PK & FK cascade), `data_json`, `updated_at` — persists the practitioner's default CA profile (`caName`, `membershipNumber`, `capacity`, `firmRegistrationNumber`, `firmName`, `registeredAddress`, `place`, etc.).
- **`clients`**: composite PK `(user_id, id)` — `display_name`, `primary_passport`, `city_or_address`, `preferred_certificate_type`, `email_or_contact_note`, `created_at`, `updated_at`.
- **`certificates`**: composite PK `(user_id, id)` — `client_id`, `title`, `certificate_type`, `status`, `total_assets_inr`, `total_assets_fc`, `currency_code`, `currency_symbol`, `snapshot_json` (complete wizard state snapshot including annexures, FX metadata, and CA review decisions), `created_at`, `updated_at`.
- **`audit_logs`**: `id`, `user_id` (FK cascade), `actor`, `action`, `entity_type`, `entity_id`, `summary`, `timestamp`.

## Server Workspace API & Synchronization
- **Workspace Endpoints ([server/app.ts](file:///e:/project2/CA/server/app.ts)):**
  - `GET /api/workspace` — loads only `WHERE user_id = ?` CA profile, clients, certificates, and recent audit logs.
  - `PUT /api/ca-profile` — saves authenticated user's practitioner defaults.
  - `POST /api/clients` / `DELETE /api/clients/:id` — upserts or deletes user-owned client records.
  - `GET /api/certificates/:id` / `PUT /api/certificates/:id` / `DELETE /api/certificates/:id` — retrieves, upserts, or removes full certificate snapshots scoped strictly by `user_id`.
  - `POST /api/audit-logs` — appends practitioner workflow events scoped by `user_id`.
- **Frontend Sync ([src/state/workspace-context.tsx](file:///e:/project2/CA/src/state/workspace-context.tsx)):**
  - On authenticated mount (`accessMode === 'authenticated'`), fetches `/api/workspace`, hydrates `clients`, `certificates`, and `auditTrail`, caches `savedCaProfile`, and pre-fills blank CA Details automatically.
  - Propagates `createOrUpdateClient`, `deleteClient`, `saveActiveCertificateToWorkspace`, `openCertificateInWizard`, `deleteCertificate`, and `recordAuditEvent` to backend API endpoints and surfaces real server errors via `syncError`.
  - [src/App.tsx](file:///e:/project2/CA/src/App.tsx) binds `key={scopeKey}` (`user.id` or `'guest'`) on `WizardProvider` and `WorkspaceProvider` so switching accounts cleanly unmounts prior in-memory state.

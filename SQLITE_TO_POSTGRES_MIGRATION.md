# SQLite to PostgreSQL Migration Report

## 1. Status Overview
- **Normalized PostgreSQL Schema, SQLAlchemy 2 Models & Alembic Revision (`20261129_0001`):** **Implemented & Locally Verified** (revision tree + ORM contract verified).
- **Recoverable SQLite Backup & Data Migrator Script:** **Implemented & Dry-Run Verified** ([backend/scripts/migrate_sqlite_to_postgres.py](file:///e:/project2/CA/backend/scripts/migrate_sqlite_to_postgres.py)).
- **Live Migration Execution Against Cloud Supabase PostgreSQL:** **BLOCKED** (`DATABASE_URL` pointing to Supabase PostgreSQL is not configured in the workspace).
- **Existing SQLite Data Status:** Inspected workspace (`E:\project2\CA`) — zero production `*.sqlite` files exist in `data/` yet; legacy Node DB path remains untouched for safety until user approval.

## 2. Normalized PostgreSQL Schema (`20261129_0001_initial_postgres_and_rls.py`)
Defined in [backend/alembic/versions/20261129_0001_initial_postgres_and_rls.py](file:///e:/project2/CA/backend/alembic/versions/20261129_0001_initial_postgres_and_rls.py):

1. `user_profiles` — `id UUID PK` (matching Supabase `auth.users.id`), `email` (unique), `full_name`, `terms_accepted_at`, `legacy_sqlite_user_id` (unique nullable), timestamps. **Zero password hash column.**
2. `ca_profiles` — `id UUID PK`, `user_id UUID UNIQUE FK -> user_profiles.id (ON DELETE CASCADE)`, normalized CA fields (`ca_name`, `capacity`, `membership_number`, `firm_name`, `firm_registration_number`, `registered_address`, `place`), plus `data_json JSONB`.
3. `clients` — `id UUID PK`, `user_id UUID FK`, `external_client_key` (`UNIQUE(user_id, external_client_key)`), `display_name`, `primary_passport`, `city_or_address`, `preferred_certificate_type`, `email_or_contact_note`, indexed `(user_id, updated_at)`.
4. `certificates` — `id UUID PK`, `user_id UUID FK`, `client_id UUID FK -> clients.id (ON DELETE CASCADE)`, `external_cert_key` (`UNIQUE(user_id, external_cert_key)`), `title`, `certificate_type`, `status`, `currency_code`, `currency_symbol`, `exchange_rate_inr NUMERIC(14,4)`, `total_assets_inr NUMERIC(18,2)`, `total_assets_fc NUMERIC(18,2)`, `snapshot_json JSONB`, non-negative & enum CHECK constraints.
5. `certificate_snapshots` — `id UUID PK`, `certificate_id UUID FK`, `user_id UUID FK`, `version_no INT`, `snapshot_json JSONB`, `UNIQUE(certificate_id, version_no)`.
6. `annexures` — `id UUID PK`, `certificate_id UUID FK`, `user_id UUID FK`, `annexure_key`, `total_inr NUMERIC(18,2)`, `total_fc NUMERIC(18,2)`, `row_count INT`, `UNIQUE(certificate_id, annexure_key)`.
7. `financial_entries` — `id UUID PK`, `annexure_id UUID FK -> annexures.id`, `certificate_id UUID FK`, `user_id UUID FK`, `external_row_key`, `label`, `amount_inr NUMERIC(18,2)`, `ownership_percentage NUMERIC(5,2)`, `effective_inr NUMERIC(18,2)`, `amount_fc NUMERIC(18,2)`, `payload_json JSONB`.
8. `documents` — `id UUID PK`, `user_id UUID FK`, `certificate_id UUID FK`, `annexure_key`, `annexure_row_id`, `document_category`, `file_name`, `mime_type`, `file_size_bytes BIGINT`, `s3_bucket`, `s3_key UNIQUE`, `encryption_mode`, `verification_status`, `ca_remarks`, `upload_confirmed_at`.
9. `audit_logs` — `id UUID PK`, `user_id UUID FK`, `actor`, `action`, `entity_type`, `entity_id`, `summary`, `timestamp`.

## 3. PostgreSQL Row-Level Security (RLS)
Alembic migration `20261129_0001` enables `ENABLE ROW LEVEL SECURITY` and creates `USING` + `WITH CHECK` policies binding `user_id = NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid` on all tenant tables (`user_profiles` binds `id`). FastAPI sets `request.jwt.claim.sub` per DB transaction via `apply_postgres_rls_context()` in [backend/app/db/session.py](file:///e:/project2/CA/backend/app/db/session.py).

## 4. Migration & Rollback Strategy
1. **Pre-Migration Backup (`backup_sqlite_database`):** Copies raw `.sqlite` file to `backups/<name>.<utc>.sqlite.bak` and writes sanitized JSON export (`<name>.<utc>.export.json`) excluding `password_hash`.
2. **Dry Run Before Write:** Run `python backend/scripts/migrate_sqlite_to_postgres.py --sqlite-path <path> --dry-run`.
3. **UID Mapping for Supabase Auth:** Because SQLite users originally had `usr_*` strings and Supabase `auth.users.id` uses UUIDs, supply `--uid-map <email-to-uuid.json>` after users are created/imported in Supabase Auth (otherwise deterministic UUIDv5 is assigned and `legacy_sqlite_user_id` is preserved for reconciliation).
4. **Rollback Strategy:**
   - Schema rollback: `alembic downgrade base` drops all newly migrated PostgreSQL tables and RLS policies cleanly without touching the backed-up `.sqlite.bak` or legacy `server/` code.
   - Traffic rollback: Point Vite / reverse proxy `/api` back to `server/` (port `3001`) while `server/` remains retained prior to final decommission approval.

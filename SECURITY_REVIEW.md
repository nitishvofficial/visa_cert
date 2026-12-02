# Security Review — FastAPI + Supabase + Amazon S3 Architecture

## 1. Credential & Identity Security
- **Zero Custom Password Storage in App Backend:** FastAPI no longer stores password hashes, salts, or password reset tokens locally. Authentication, email verification, and password resets are delegated to **Supabase Auth**.
- **Zero Secrets in Frontend (`src/`):** React communicates strictly via `/api/*`. Neither `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`, `DATABASE_URL`, nor `AWS_SECRET_ACCESS_KEY` is referenced or bundled into Vite client assets.
- **No Sensitive Browser Web Storage:** Passwords and session JWTs are never stored in `localStorage` or `sessionStorage`. Authentication tokens issued via `/api/auth/login` and `/api/auth/refresh` use `HttpOnly; SameSite=Lax; Path=/` cookies (`Secure` when `APP_ENV=production` or HTTPS).

## 2. Fail-Closed Authentication & DB Pool Protection
- **JWT Verification Order ([backend/app/auth/jwt_verifier.py](file:///e:/project2/CA/backend/app/auth/jwt_verifier.py)):** `require_authenticated_jwt` validates signature (`RS256`/`ES256` JWKS or `HS256`), `iss`, `aud`, `exp`, and UUID `sub` **before** acquiring any SQLAlchemy database connection (`get_db`), preventing unauthenticated traffic from exhausting database connection pools (verified live: `GET /api/workspace` returns `HTTP 401` even when `DATABASE_URL` is unconfigured).

## 3. Defense-in-Depth Multi-Tenant Isolation
- **Application Layer:** Every SQLAlchemy query filters explicitly by `user_id == user.id` derived from the verified Supabase JWT `sub`. Cross-tenant `GET` / `DELETE` attempts return `HTTP 404`.
- **Database Layer (PostgreSQL RLS):** Migration [20261129_0001_initial_postgres_and_rls.py](file:///e:/project2/CA/backend/alembic/versions/20261129_0001_initial_postgres_and_rls.py) enables Row-Level Security on `user_profiles`, `ca_profiles`, `clients`, `certificates`, `certificate_snapshots`, `annexures`, `financial_entries`, `documents`, and `audit_logs`, bound to `current_setting('request.jwt.claim.sub', true)::uuid`.
- **Object Storage Layer (S3):** Keys follow `users/<user_uuid>/certificates/<cert_uuid>/documents/<doc_uuid>/<sanitized_filename>`; presigned URLs are strictly per-object and short-lived (default 300s) with `ServerSideEncryption`.

## 4. HTTP Security Headers & Input Validation
- FastAPI middleware in [backend/app/main.py](file:///e:/project2/CA/backend/app/main.py) injects `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, and `Cache-Control: no-store`.
- File uploads enforce MIME/extension allowlists and 10 MB size cap (`validate_upload_metadata`).
- Financial amounts enforce non-negative `CHECK` constraints in PostgreSQL and exact server-side `Decimal` (`ROUND_HALF_UP`) evaluation.
- **Pending Verification Note:** Live cloud RLS enforcement against Supabase PostgreSQL and live AWS IAM S3 bucket policies could not be runtime-tested yet (**BLOCKED** pending external credentials).

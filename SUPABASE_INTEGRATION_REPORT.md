# Supabase Integration Report — VisaCert Studio (Project Bala)

## 1. Integration Status
- **Backend & Frontend Code Integration:** **Implemented**
- **Live Cloud Supabase Auth & Supabase PostgreSQL E2E Verification:** **BLOCKED** — No `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_JWT_SECRET`, or Supabase `DATABASE_URL` credentials are configured in `.env` or host environment variables.

## 2. How Supabase Auth Integrates
- **Identity Provider Exclusive Responsibility:** FastAPI contains **zero custom password hashing (`scrypt`/`bcrypt`) and zero credential storage tables**. Account registration, password storage, email verification dispatch, email OTP verification, login token issuance, session refresh, and password recovery run strictly through Supabase GoTrue (`/auth/v1/*`) via [backend/app/auth/supabase_client.py](file:///e:/project2/CA/backend/app/auth/supabase_client.py) and [backend/app/auth/router.py](file:///e:/project2/CA/backend/app/auth/router.py).
- **Cryptographic JWT Verification:** [backend/app/auth/jwt_verifier.py](file:///e:/project2/CA/backend/app/auth/jwt_verifier.py) validates every protected request's token (`Authorization: Bearer <jwt>` or `HttpOnly` cookie `sb_access_token`):
  - Asymmetric tokens (`RS256`/`ES256`) verify against `${SUPABASE_URL}/auth/v1/.well-known/jwks.json` using `PyJWKClient`.
  - Symmetric `HS256` tokens verify against `SUPABASE_JWT_SECRET`.
  - Enforces issuer (`${SUPABASE_URL}/auth/v1`), audience (`authenticated`), signature, and expiry (`exp`), then extracts `sub` as a `uuid.UUID` practitioner identity.
- **Session Persistence & Refresh:** FastAPI stores `sb_access_token` and `sb_refresh_token` in `HttpOnly; SameSite=Lax; Path=/` cookies (`Secure` in production/HTTPS), and [src/state/auth-context.tsx](file:///e:/project2/CA/src/state/auth-context.tsx) calls `POST /api/auth/refresh` automatically when an access token expires (`401`).
- **Frontend Redirect Handling:** [src/features/auth/AuthScreen.tsx](file:///e:/project2/CA/src/features/auth/AuthScreen.tsx) supports both `?token_hash=...&type=signup|recovery` and `#access_token=...&type=recovery` Supabase redirect links.
- **Zero Service-Role Exposure in React:** React (`src/`) communicates strictly with `/api/*` endpoints; `SUPABASE_SERVICE_ROLE_KEY` is never referenced or bundled in `src/`.

## 3. Required Credentials to Unblock Live Testing
Configure in `.env` (see [.env.example](file:///e:/project2/CA/.env.example)):
- `DATABASE_URL` (Supabase PostgreSQL TLS connection string)
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_JWT_SECRET` (if Supabase project uses HS256 JWT signing; JWKS URL is used automatically for asymmetric keys)

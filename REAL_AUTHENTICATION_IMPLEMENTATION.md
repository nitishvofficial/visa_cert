# Real Authentication Implementation — VisaCert Studio (Project Bala)

## Status Classification
- **Core Authentication & Session Architecture:** **Fully Implemented**
- **Live External Transactional Email Delivery (SMTP):** **Waiting for External Config** (`SMTP_HOST` / `SMTP_FROM` / credentials must be provided in runtime `.env`; falls back transparently to `smtp_not_configured`, and supports `MAILER_TEST_OUTBOX_DIR` for automated integration/E2E verification).

## Architecture Overview
Demo-only login/signup panels, hardcoded user profiles, and fake account notices were replaced with a full backend authentication system served via same-origin `/api/auth/*` endpoints:

- **Backend Server & Routes:** [server/app.ts](file:///e:/project2/CA/server/app.ts)
- **Cryptographic Primitives:** [server/security.ts](file:///e:/project2/CA/server/security.ts)
- **Transactional Mailer:** [server/mailer.ts](file:///e:/project2/CA/server/mailer.ts)
- **Frontend API Client:** [src/infrastructure/api/client.ts](file:///e:/project2/CA/src/infrastructure/api/client.ts)
- **Frontend Auth State:** [src/state/auth-context.tsx](file:///e:/project2/CA/src/state/auth-context.tsx)
- **Authentication UI:** [src/features/auth/AuthScreen.tsx](file:///e:/project2/CA/src/features/auth/AuthScreen.tsx)
- **Route Protection & Per-User Isolation:** [src/App.tsx](file:///e:/project2/CA/src/App.tsx)

## Implemented Flows

1. **User Sign Up (`POST /api/auth/signup`)**
   - Requires `fullName`, valid `email`, strong `password`, matching `confirmPassword`, and explicit `acceptedTerms: true`.
   - Enforces password complexity server-side and displays live checklist feedback client-side: minimum 8 characters, uppercase, lowercase, numeric digit, and special character (`validatePasswordStrength`).
   - Hashes passwords using Node.js `crypto.scrypt` (`N=16384, r=8, p=1, keylen=64`) with a unique 16-byte random salt per user.
   - Generates a CSPRNG opaque email verification token (`generateOpaqueToken(24)`), stores only its SHA-256 hex digest (`sha256Hex`) in `verification_tokens` with expiry (`EMAIL_VERIFY_TTL_MINUTES`), and dispatches the verification link/token via `dispatchTransactionalEmail`.

2. **Email Verification & Resend (`POST /api/auth/verify-email`, `POST /api/auth/resend-verification`)**
   - Unverified accounts cannot log in (`HTTP 403`, code `EMAIL_NOT_VERIFIED`), and `AuthScreen` renders a `Resend Verification Email` button.
   - Tokens are single-use (`consumed_at` timestamp marked upon consumption) and expire cleanly when past `expires_at`.

3. **Sign In & Session Persistence (`POST /api/auth/login`, `GET /api/auth/session`)**
   - Verifies password hashes with `crypto.timingSafeEqual`.
   - Issues an opaque session token (`bala_session`) stored strictly as its SHA-256 digest in SQLite table `sessions`, returned via `HttpOnly; SameSite=Lax; Path=/` cookie (`Secure` enabled when `COOKIE_SECURE=true` or `NODE_ENV=production`).
   - Supports `rememberMe` (`REMEMBER_ME_TTL_DAYS`, default `14` days) vs standard session lifetime (`SESSION_TTL_HOURS`, default `12` hours).
   - Zero passwords, password hashes, or session tokens are ever written to `localStorage` or `sessionStorage`.

4. **Forgot & Reset Password (`POST /api/auth/forgot-password`, `POST /api/auth/reset-password`)**
   - Accepts an email address and dispatches a time-limited single-use reset token (`PASSWORD_RESET_TTL_MINUTES`, default `30` minutes) when an account exists, without leaking account existence in API responses.
   - Updating the password rotates the `scrypt` hash and invalidates existing sessions for security.

5. **Logout & Protected Routes (`POST /api/auth/logout`)**
   - Clears active session row in SQLite, expires the `bala_session` cookie (`Max-Age=0`), clears transient browser `sessionStorage` draft/workspace buffers, and returns cleanly to `<AuthScreen />`.
   - Protected workspace/API routes return `HTTP 401` unless a valid session cookie is present.
   - Guest access remains available strictly as an explicit secondary ephemeral single-tab option (`Continue as Guest`) matching Page 1 of the blueprint without falsely claiming account persistence.

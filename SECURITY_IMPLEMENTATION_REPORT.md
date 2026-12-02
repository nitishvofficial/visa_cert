# Security Implementation Report — VisaCert Studio (Project Bala)

## 1. Password Security & Input Validation ([server/security.ts](file:///e:/project2/CA/server/security.ts))
- **Hashing Algorithm:** Salted `crypto.scrypt` (`N=16384`, `r=8`, `p=1`, `keylen=64`) with a unique 16-byte CSPRNG salt per user (`hashPassword`).
- **Timing-Safe Verification:** Password comparison runs `crypto.timingSafeEqual` (`verifyPassword`).
- **Complexity Policy:** Enforced identically on client ([AuthScreen.tsx](file:///e:/project2/CA/src/features/auth/AuthScreen.tsx)) and server (`validatePasswordStrength`): minimum 8 characters, uppercase letter, lowercase letter, numeric digit, and special character.
- **No Credential Storage in Browser:** Verified in live Chrome E2E (`localStorage.length === 0`, zero passwords and zero session tokens in `sessionStorage`).

## 2. Session & Token Management ([server/app.ts](file:///e:/project2/CA/server/app.ts))
- **Session Cookies:** `bala_session` cookie issued with `HttpOnly`, `SameSite=Lax`, `Path=/`, and `Secure` when `COOKIE_SECURE=true` or `NODE_ENV=production`.
- **Database Hashing of Tokens:** Both active session tokens (`sessions.token_hash`) and email verification / password reset tokens (`verification_tokens.token_hash`) are stored solely as SHA-256 digests (`sha256Hex`). Raw tokens are never persisted in SQLite.
- **Single-Use & Expiry Enforcement:** Expired sessions are deleted upon access; verification and reset tokens mark `consumed_at` upon first use and reject replay or expiry.

## 3. Authorization & Cross-User Isolation
- **Fail-Closed Protected Routes:** Unauthenticated requests to `/api/workspace`, `/api/ca-profile`, `/api/clients`, `/api/certificates/:id`, and `/api/audit-logs` return `HTTP 401`.
- **Strict User-Scoped Queries:** Every SQL `SELECT`, `INSERT`, `UPDATE`, and `DELETE` binds `WHERE user_id = ?` from the authenticated session user.
- **React Provider Scoping:** [src/App.tsx](file:///e:/project2/CA/src/App.tsx) keys `WizardProvider` and `WorkspaceProvider` by authenticated `user.id` so signing out or changing practitioners clears prior memory and `sessionStorage`.
- **Verified Cross-Tenant Checks:** Both `Suite 10` (`node:test`) and live headless Chrome E2E (`real_app_e2e.mjs`) verified User B receives `0` clients, `0` certificates, and `HTTP 404` when requesting or attempting to delete User A's records.

## 4. Transport, Headers & Abuse Protections
- **HTTP Security Headers (`applySecurityHeaders`):** Sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, and `Cache-Control: no-store`.
- **Rate Limiting (`SlidingRateLimiter`):** Throttles excessive auth attempts per client IP (`HTTP 429` with retry countdown).
- **Body Limits:** `MAX_BODY_BYTES = 2 * 1024 * 1024` (2 MB JSON request limit) rejects oversized payloads.
- **Financial Logging Privacy:** Backend server startup and HTTP handlers log no client financial figures, passport numbers, or passwords.
- **Client-Side AES-256-GCM Backups:** Optional encrypted `.enc.json` workspace export/import via Web Crypto API continues to use PBKDF2 + AES-GCM locally.

## 5. External Security Dependencies / Recommendations
- Production HTTPS termination (Nginx/Caddy) + `COOKIE_SECURE=true` + `NODE_ENV=production` (**Waiting for External Config**).
- CSRF double-submit header or strict `Origin` header allowlist verification is recommended as defense-in-depth beyond `SameSite=Lax` cookies if cross-subdomain origins are ever added.

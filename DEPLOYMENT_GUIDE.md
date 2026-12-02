# Deployment Guide — FastAPI + Supabase + Amazon S3 (Project Bala)

## 1. Required Cloud Services & Credentials
Before live deployment or cloud E2E verification, provision and configure the following in `.env` (template at [.env.example](file:///e:/project2/CA/.env.example)):

1. **Supabase Project (Auth + PostgreSQL):**
   - Enable Email/Password authentication and configure Site URL / Redirect URL (`APP_BASE_URL/?mode=verify-email` and `APP_BASE_URL/?mode=reset-password`).
   - Copy `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_JWT_SECRET` (if using HS256; JWKS is fetched automatically for RS256/ES256), and `DATABASE_URL` (`postgresql+psycopg://...sslmode=require`).
   - **Security rule:** Never place `SUPABASE_SERVICE_ROLE_KEY` in React env variables.

2. **Amazon S3 Private Bucket:**
   - Create private bucket (`S3_BUCKET_NAME`) in `AWS_REGION` with **Block all public access = ON** and **Default encryption (SSE-S3 or SSE-KMS)** enabled.
   - Configure S3 CORS for `APP_BASE_URL` allowing `PUT` and `GET` requests with `Content-Type` and `x-amz-server-side-encryption*` headers.
   - Create an IAM user/role scoped strictly to `s3:PutObject`, `s3:GetObject`, `s3:HeadObject`, and `s3:DeleteObject` on `arn:aws:s3:::<bucket>/users/*`, setting `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY` in backend `.env` only.

## 2. Database Migration & Controlled Cutover Steps (Do After Approval)
1. **Back up & Migrate any legacy SQLite data first:**
   ```bash
   backend\.venv\Scripts\python.exe backend\scripts\migrate_sqlite_to_postgres.py --sqlite-path data/project_bala.sqlite --backup-dir backups --dry-run
   ```
2. **Apply PostgreSQL Schema + RLS Policies:**
   ```bash
   cd backend
   .venv\Scripts\alembic.exe upgrade head
   ```
3. **Run FastAPI Backend:**
   ```bash
   npm run start:fastapi
   ```
   Verify `GET /api/health` returns `database: "postgresql_connected"`, `supabaseAuthConfigured: true`, `s3StorageConfigured: true`.
4. **Build Frontend & Serve Behind HTTPS Proxy:**
   ```bash
   npm run build
   ```
   Configure Nginx/Caddy to serve `dist/` with SPA fallback (`index.html`), proxy `/api/*` to `http://127.0.0.1:8000`, enforce HTTPS, and set `APP_ENV=production` so session cookies receive `Secure`.
5. **Decommission Old Node.js Backend (`server/`):**
   Only delete `server/` and legacy SQLite runtime artifacts **after** live cloud E2E verification succeeds and stakeholder approval is given.

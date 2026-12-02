# Architecture Migration Report — VisaCert Studio (Project Bala)

## 1. Objective & Migration Boundary
Migrated the Project Bala backend architecture from the transitional Node.js HTTP server (`server/`) + custom SQLite authentication into the approved stack:
- **Frontend:** React 19 + TypeScript + Vite (preserved intact; API/storage adapters updated cleanly without rewriting workflows, PDF builders, or calculations).
- **Backend:** Modular **Python FastAPI** + Pydantic + SQLAlchemy 2 + Alembic (`backend/app/`).
- **Identity Provider:** **Supabase Auth** (JWT verification via JWKS/HS256 + GoTrue Auth REST integration, zero local password hashing in FastAPI).
- **Database:** **Supabase PostgreSQL** normalized schema with UUID primary keys, foreign keys, check constraints, JSONB snapshots, Alembic migrations, and Row-Level Security (RLS).
- **Document Storage:** **Amazon S3** private bucket storage with short-lived presigned upload/download URLs and encryption at rest.
- **Redis:** **Omitted by design** (per Section 8 — not required at this stage).
- **Subscriptions / Payments:** **None added**.

## 2. Modular FastAPI Backend Packages Created
| Domain Package | Location | Purpose |
|---|---|---|
| Core Config | [backend/app/core/config.py](file:///e:/project2/CA/backend/app/core/config.py) | Typed `pydantic-settings` environment loader (zero hardcoded secrets) |
| Database & RLS | [backend/app/db/models.py](file:///e:/project2/CA/backend/app/db/models.py), [session.py](file:///e:/project2/CA/backend/app/db/session.py) | SQLAlchemy 2 normalized UUID schema + `SET LOCAL request.jwt.claim.sub` RLS binding |
| Supabase Auth | [backend/app/auth/jwt_verifier.py](file:///e:/project2/CA/backend/app/auth/jwt_verifier.py), [supabase_client.py](file:///e:/project2/CA/backend/app/auth/supabase_client.py), [router.py](file:///e:/project2/CA/backend/app/auth/router.py) | Cryptographic JWT verification (RS256/ES256 JWKS + HS256) and GoTrue auth endpoints |
| User Profiles | [backend/app/users/router.py](file:///e:/project2/CA/backend/app/users/router.py) | `GET /api/users/me` |
| CA Profiles | [backend/app/ca_profiles/router.py](file:///e:/project2/CA/backend/app/ca_profiles/router.py) | `GET` / `PUT /api/ca-profile` |
| Clients | [backend/app/clients/router.py](file:///e:/project2/CA/backend/app/clients/router.py) | `GET` / `POST` / `DELETE /api/clients` |
| Certificates & Snapshots | [backend/app/certificates/router.py](file:///e:/project2/CA/backend/app/certificates/router.py) | `GET /api/workspace`, `GET/PUT/DELETE /api/certificates/{id}`, `GET .../snapshots` |
| Annexures | [backend/app/annexures/router.py](file:///e:/project2/CA/backend/app/annexures/router.py) | Snapshot-to-relational normalizer + `GET /api/certificates/{id}/annexures` |
| Financial Entries | [backend/app/financial_entries/router.py](file:///e:/project2/CA/backend/app/financial_entries/router.py) | `GET /api/certificates/{id}/entries` |
| Calculations | [backend/app/calculations/service.py](file:///e:/project2/CA/backend/app/calculations/service.py), [router.py](file:///e:/project2/CA/backend/app/calculations/router.py) | Server-side `Decimal` (`ROUND_HALF_UP`) evaluation (`R-INC-001`, `R-LOAN-001`) |
| Documents & S3 | [backend/app/documents/router.py](file:///e:/project2/CA/backend/app/documents/router.py), [backend/app/storage/s3.py](file:///e:/project2/CA/backend/app/storage/s3.py) | S3 presigned PUT/GET, `HeadObject` confirm, verification, secure delete |
| Audit Events | [backend/app/audit/router.py](file:///e:/project2/CA/backend/app/audit/router.py) | `GET` / `POST /api/audit-logs` |
| FastAPI Entrypoint | [backend/app/main.py](file:///e:/project2/CA/backend/app/main.py) | App wiring, CORS, security headers middleware, `/api/health` |

## 3. Execution Control & Legacy Coexistence Status
- Legacy Node server ([server/](file:///e:/project2/CA/server/index.ts)) has **NOT** been deleted yet per controlled migration Execution Order (`Do not immediately delete the existing Node.js backend or SQLite database. Wait for approval before destructive migration or production deployment.`).
- [vite.config.ts](file:///e:/project2/CA/vite.config.ts) now proxies `/api/*` directly to FastAPI (`http://127.0.0.1:8000` by default).
- Live cloud integration against **Supabase Auth**, **Supabase PostgreSQL**, and **Amazon S3** is **BLOCKED** pending external cloud credentials in `.env`.

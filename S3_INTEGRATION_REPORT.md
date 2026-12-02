# Amazon S3 Private Document Storage Report

## 1. Integration Status
- **Backend S3 Presigned Service & PostgreSQL Metadata Schema:** **Implemented** ([backend/app/storage/s3.py](file:///e:/project2/CA/backend/app/storage/s3.py), [backend/app/documents/router.py](file:///e:/project2/CA/backend/app/documents/router.py))
- **Frontend S3 Upload/Download Client Sync:** **Implemented** ([src/infrastructure/api/client.ts](file:///e:/project2/CA/src/infrastructure/api/client.ts), [src/state/workspace-context.tsx](file:///e:/project2/CA/src/state/workspace-context.tsx), [src/features/evidence/FinancialRecordsAndEvidenceView.tsx](file:///e:/project2/CA/src/features/evidence/FinancialRecordsAndEvidenceView.tsx))
- **Live AWS S3 Bucket Upload / Download / Delete E2E Verification:** **BLOCKED** — `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, and `S3_BUCKET_NAME` are not configured in `.env`.

## 2. Security & Architectural Controls Implemented
- **Zero Frontend AWS Credentials:** Neither `AWS_ACCESS_KEY_ID` nor `AWS_SECRET_ACCESS_KEY` ever enters React code or Vite bundles. All AWS signing happens server-side in `S3PrivateStorageService` (`boto3` `s3v4`).
- **Strictly Tenant-Scoped Object Keys:** Objects are placed exclusively under:
  `users/<supabase_user_uuid>/certificates/<certificate_uuid>/documents/<document_uuid>/<sanitized_filename>`
  via `build_scoped_s3_key()` and `sanitize_filename()` (strips path traversal characters).
- **Mandatory Encryption at Rest:** Presigned `PUT` URLs embed required encryption headers (`ServerSideEncryption='aws:kms'` when `S3_KMS_KEY_ID` is set, or `'AES256'` SSE-S3 default).
- **Short-Lived Presigned URLs:** Configurable via `S3_PRESIGN_EXPIRY_SECONDS` (bounded between `60` and `900` seconds; default `300` seconds = 5 minutes).
- **Validation & Ownership Checks:**
  1. `validate_upload_metadata()` enforces non-empty files <= 10 MB and allowed formats (`PDF`, `PNG`, `JPG`, `WEBP`, `CSV`, `TXT`).
  2. Authenticated user ownership of target `certificateId` is verified in PostgreSQL before issuing upload URLs.
  3. `POST /api/documents/{id}/confirm` executes S3 `head_object` to verify upload completion and record `upload_confirmed_at` in PostgreSQL `documents`.
  4. `GET /api/documents/{id}/presign-download` validates `user_id` ownership before issuing short-lived presigned `GET` download URLs (`ResponseContentDisposition: attachment`).
  5. `DELETE /api/documents/{id}` deletes both the S3 object (`s3.delete_object`) and the PostgreSQL `documents` metadata row.
- **Guest Ephemeral Fallback Preserved:** Unauthenticated Guest sessions continue storing evidence optionally inside local browser `IndexedDB` with explicit consent and zero cloud transmission.

## 3. Required AWS Bucket Configuration & Credentials to Unblock Live Testing
- Private S3 Bucket with **Block Public Access (all 4 settings ON)**, **Default Bucket Encryption (SSE-S3 or SSE-KMS)**, and **S3 Bucket CORS** allowing `PUT`/`GET` from `APP_BASE_URL` origin (`Access-Control-Allow-Headers: Content-Type, x-amz-server-side-encryption*`).
- Env vars: `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `S3_BUCKET_NAME`, optional `S3_KMS_KEY_ID`.

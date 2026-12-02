"""Amazon S3 Private Bucket Storage Service with Encryption at Rest & Short-Lived Presigned URLs."""

from __future__ import annotations

import re
import uuid
from typing import Any

import boto3
from botocore.client import Config as BotoConfig
from botocore.exceptions import ClientError
from fastapi import HTTPException, status

from app.core.config import Settings

ALLOWED_MIME_TYPES = {
    "application/pdf",
    "image/png",
    "image/jpeg",
    "image/webp",
    "text/csv",
    "text/plain",
}
ALLOWED_EXTENSIONS = {"pdf", "png", "jpg", "jpeg", "webp", "csv", "txt"}
MAX_DOCUMENT_BYTES = 10 * 1024 * 1024  # 10 MB


def sanitize_filename(file_name: str) -> str:
    cleaned = re.sub(r"[^A-Za-z0-9._-]+", "_", file_name.strip())
    return cleaned.strip("._") or "document.pdf"


def validate_upload_metadata(file_name: str, mime_type: str, file_size_bytes: int) -> None:
    if not file_name or not file_name.strip():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="File name is required.")
    if file_size_bytes <= 0 or file_size_bytes > MAX_DOCUMENT_BYTES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"File size must be between 1 byte and {MAX_DOCUMENT_BYTES // (1024 * 1024)} MB.",
        )
    ext = file_name.rsplit(".", 1)[-1].lower() if "." in file_name else ""
    if ext not in ALLOWED_EXTENSIONS and mime_type not in ALLOWED_MIME_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported file format. Allowed: PDF, PNG, JPG, WEBP, CSV, TXT.",
        )


def build_scoped_s3_key(
    user_id: uuid.UUID,
    certificate_id: uuid.UUID,
    document_id: uuid.UUID,
    file_name: str,
) -> str:
    safe_name = sanitize_filename(file_name)
    return f"users/{user_id}/certificates/{certificate_id}/documents/{document_id}/{safe_name}"


class S3PrivateStorageService:
    """Handles short-lived presigned S3 upload/download URLs with mandatory SSE encryption."""

    def __init__(self, settings: Settings) -> None:
        if not settings.s3_configured:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Amazon S3 storage is not configured (AWS_REGION/AWS_ACCESS_KEY_ID/AWS_SECRET_ACCESS_KEY/S3_BUCKET_NAME missing).",
            )
        region = settings.aws_region.strip()
        self.bucket = settings.s3_bucket_name.strip()
        self.expiry_seconds = max(60, min(900, int(settings.s3_presign_expiry_seconds)))
        self.kms_key_id = settings.s3_kms_key_id.strip()
        self.client: Any = boto3.client(
            "s3",
            region_name=region,
            endpoint_url=f"https://s3.{region}.amazonaws.com",
            aws_access_key_id=settings.aws_access_key_id.strip(),
            aws_secret_access_key=settings.aws_secret_access_key.strip(),
            config=BotoConfig(signature_version="s3v4", s3={"addressing_style": "virtual"}),
        )

    @property
    def encryption_mode(self) -> str:
        return "aws:kms" if self.kms_key_id else "AES256"

    def create_presigned_upload_url(self, s3_key: str, mime_type: str) -> dict[str, Any]:
        params: dict[str, Any] = {
            "Bucket": self.bucket,
            "Key": s3_key,
            "ContentType": mime_type or "application/octet-stream",
            "ServerSideEncryption": self.encryption_mode,
        }
        if self.kms_key_id:
            params["SSEKMSKeyId"] = self.kms_key_id

        try:
            url = self.client.generate_presigned_url(
                ClientMethod="put_object",
                Params=params,
                ExpiresIn=self.expiry_seconds,
            )
        except ClientError as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Failed to generate authorized S3 upload URL.",
            ) from exc

        return {
            "uploadUrl": url,
            "expiresInSeconds": self.expiry_seconds,
            "requiredHeaders": {
                "Content-Type": mime_type or "application/octet-stream",
                "x-amz-server-side-encryption": self.encryption_mode,
                **({"x-amz-server-side-encryption-aws-kms-key-id": self.kms_key_id} if self.kms_key_id else {}),
            },
        }

    def create_presigned_download_url(self, s3_key: str, download_filename: str) -> dict[str, Any]:
        safe_name = sanitize_filename(download_filename)
        try:
            url = self.client.generate_presigned_url(
                ClientMethod="get_object",
                Params={
                    "Bucket": self.bucket,
                    "Key": s3_key,
                    "ResponseContentDisposition": f'attachment; filename="{safe_name}"',
                },
                ExpiresIn=self.expiry_seconds,
            )
        except ClientError as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Failed to generate authorized S3 download URL.",
            ) from exc

        return {
            "downloadUrl": url,
            "expiresInSeconds": self.expiry_seconds,
        }

    def verify_object_details(self, s3_key: str) -> dict[str, Any]:
        try:
            head = self.client.head_object(Bucket=self.bucket, Key=s3_key)
            return {
                "content_length": int(head.get("ContentLength", 0)),
                "server_side_encryption": str(head.get("ServerSideEncryption") or ""),
                "sse_kms_key_id": head.get("SSEKMSKeyId"),
            }
        except ClientError as exc:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Uploaded S3 object could not be verified.",
            ) from exc

    def verify_object_exists(self, s3_key: str) -> int:
        return int(self.verify_object_details(s3_key)["content_length"])

    def delete_object(self, s3_key: str) -> dict[str, Any]:
        """Delete S3 object and perform explicit post-delete verification (never treats HTTP 403 as proof of deletion)."""
        try:
            del_resp = self.client.delete_object(Bucket=self.bucket, Key=s3_key)
        except ClientError as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Failed to delete S3 object securely.",
            ) from exc

        http_status = int(del_resp.get("ResponseMetadata", {}).get("HTTPStatusCode") or 0)
        if http_status not in (200, 204):
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Unexpected S3 DeleteObject response status: {http_status}.",
            )

        # Post-delete existence probe: only HTTP 404 / NoSuchKey proves non-existence.
        # HTTP 403 Forbidden (common when IAM lacks s3:ListBucket) is explicitly reported as unverified rather than assumed deleted.
        try:
            self.client.head_object(Bucket=self.bucket, Key=s3_key)
        except ClientError as exc:
            err_code = str(exc.response.get("Error", {}).get("Code") or "")
            err_status = int(exc.response.get("ResponseMetadata", {}).get("HTTPStatusCode") or 0)
            if err_status == 404 or err_code in ("404", "NoSuchKey", "NotFound"):
                return {
                    "deleteHttpStatus": http_status,
                    "deletionVerified": True,
                    "verificationStatus": "verified_not_found_404",
                }
            if err_status == 403 or err_code in ("403", "Forbidden", "AccessDenied"):
                return {
                    "deleteHttpStatus": http_status,
                    "deletionVerified": False,
                    "verificationStatus": "delete_accepted_204_head_403_indeterminate",
                }
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Post-delete S3 verification failed.",
            ) from exc

        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="S3 object still accessible after delete request.",
        )

"""Runtime settings loaded strictly from repository-root .env / environment variables (zero hardcoded secrets)."""

from __future__ import annotations

import re
from functools import lru_cache
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT_ENV_FILE = Path(__file__).resolve().parents[3] / ".env"
S3_BUCKET_NAME_RE = re.compile(r"^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$")


def normalize_psycopg_url(raw_url: str) -> str:
    """Ensure PostgreSQL URLs select the installed psycopg v3 driver and escape any unescaped '@' in passwords."""
    val = raw_url.strip()
    if val.startswith("postgres://"):
        val = "postgresql+psycopg://" + val[len("postgres://") :]
    elif val.startswith("postgresql://"):
        val = "postgresql+psycopg://" + val[len("postgresql://") :]

    if "://" in val:
        scheme, rest = val.split("://", 1)
        if "/" in rest:
            authority, tail = rest.split("/", 1)
            suffix = "/" + tail
        else:
            authority, suffix = rest, ""
        if authority.count("@") > 1 and ":" in authority:
            creds, host_port = authority.rsplit("@", 1)
            user, raw_pw = creds.split(":", 1)
            # Escape unescaped '@' inside password so RFC 3986 URI parsers resolve host cleanly
            safe_pw = raw_pw.replace("@", "%40")
            val = f"{scheme}://{user}:{safe_pw}@{host_port}{suffix}"
    return val


def is_valid_postgres_url(raw_url: str) -> bool:
    val = raw_url.strip()
    return val.startswith(("postgresql+psycopg://", "postgresql://", "postgres://"))


def detect_postgres_connection_mode(raw_url: str) -> dict[str, Any]:
    """Safely classify connection pooler mode without exposing username, password, or full URI."""
    val = raw_url.strip()
    if not val or not is_valid_postgres_url(val):
        return {"configured": False, "mode": "not_configured", "port": None, "driver": "psycopg"}

    parsed = urlparse(normalize_psycopg_url(val))
    host = (parsed.hostname or "").lower()
    port = parsed.port
    if port == 6543:
        mode = "transaction_pooler"
    elif "pooler.supabase" in host and port == 5432:
        mode = "session_pooler"
    elif port == 5432 or host.startswith("db."):
        mode = "direct_postgres"
    else:
        mode = "postgres_custom"

    return {
        "configured": True,
        "mode": mode,
        "port": port,
        "driver": "psycopg",
        "isSupabasePooler": "pooler.supabase" in host,
    }


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(ROOT_ENV_FILE),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_env: str = Field(default="development", alias="APP_ENV")
    app_base_url: str = Field(default="http://localhost:3000", alias="APP_BASE_URL")
    api_host: str = Field(default="127.0.0.1", alias="API_HOST")
    api_port: int = Field(default=8000, alias="API_PORT")
    cors_origins: str = Field(default="http://localhost:3000,http://127.0.0.1:3000", alias="CORS_ORIGINS")

    # PostgreSQL / Supabase Transaction Pooler URI (application runtime) & Migration URI (Direct/Session)
    database_url: str = Field(default="", alias="DATABASE_URL")
    migration_database_url: str = Field(default="", alias="MIGRATION_DATABASE_URL")

    # Supabase Auth configuration (never expose service role key to client)
    supabase_url: str = Field(default="", alias="SUPABASE_URL")
    supabase_anon_key: str = Field(default="", alias="SUPABASE_ANON_KEY")
    supabase_jwt_secret: str = Field(default="", alias="SUPABASE_JWT_SECRET")
    supabase_jwt_audience: str = Field(default="authenticated", alias="SUPABASE_JWT_AUDIENCE")

    # Amazon S3 Private Document Storage configuration (SSE-S3 / AES256 default)
    aws_region: str = Field(default="", alias="AWS_REGION")
    aws_access_key_id: str = Field(default="", alias="AWS_ACCESS_KEY_ID")
    aws_secret_access_key: str = Field(default="", alias="AWS_SECRET_ACCESS_KEY")
    s3_bucket_name: str = Field(default="", alias="S3_BUCKET_NAME")
    s3_kms_key_id: str = Field(default="", alias="S3_KMS_KEY_ID")
    s3_presign_expiry_seconds: int = Field(
        default=300,
        validation_alias=AliasChoices("S3_PRESIGNED_URL_EXPIRY", "S3_PRESIGN_EXPIRY_SECONDS"),
    )

    # Lyzr Agent API (Read-Only VisaCert AI Guide — server-side only, never exposed to browser)
    lyzr_api_url: str = Field(
        default="https://agent-prod.studio.lyzr.ai/v3/inference/chat/",
        alias="LYZR_API_URL",
    )
    lyzr_api_key: str = Field(default="", alias="LYZR_API_KEY")
    lyzr_agent_id: str = Field(default="", alias="LYZR_AGENT_ID")
    lyzr_timeout_seconds: float = Field(default=30.0, alias="LYZR_TIMEOUT_SECONDS")

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def database_url_valid_postgres(self) -> bool:
        return is_valid_postgres_url(self.database_url)

    @property
    def effective_database_url(self) -> str:
        return normalize_psycopg_url(self.database_url)

    @property
    def effective_migration_database_url(self) -> str:
        raw = self.migration_database_url.strip() or self.database_url.strip()
        return normalize_psycopg_url(raw) if raw else ""

    @property
    def database_connection_info(self) -> dict[str, Any]:
        return detect_postgres_connection_mode(self.database_url)

    @property
    def supabase_configured(self) -> bool:
        return bool(self.supabase_url.strip().startswith(("http://", "https://")) and self.supabase_anon_key.strip())

    @property
    def database_configured(self) -> bool:
        return self.database_url_valid_postgres

    @property
    def s3_configured(self) -> bool:
        bucket = self.s3_bucket_name.strip()
        return bool(
            self.aws_region.strip()
            and self.aws_access_key_id.strip()
            and self.aws_secret_access_key.strip()
            and S3_BUCKET_NAME_RE.match(bucket)
        )

    @property
    def lyzr_configured(self) -> bool:
        url = self.lyzr_api_url.strip()
        return bool(
            self.lyzr_api_key.strip()
            and self.lyzr_agent_id.strip()
            and url.startswith("https://")
        )

    def validate_startup_config(self) -> dict[str, Any]:
        """Validate required environment configuration cleanly without ever returning or logging secret values."""
        missing_vars: list[str] = []
        invalid_vars: list[str] = []

        db_val = self.database_url.strip()
        if not db_val:
            missing_vars.append("DATABASE_URL")
        elif not self.database_url_valid_postgres:
            invalid_vars.append("DATABASE_URL (must use postgresql+psycopg:// or postgresql:// URI)")

        mig_val = self.migration_database_url.strip()
        if not mig_val:
            missing_vars.append("MIGRATION_DATABASE_URL")
        elif not is_valid_postgres_url(mig_val):
            invalid_vars.append("MIGRATION_DATABASE_URL (must use postgresql+psycopg:// or postgresql:// URI)")

        supa_url = self.supabase_url.strip()
        if not supa_url:
            missing_vars.append("SUPABASE_URL")
        elif not supa_url.startswith(("http://", "https://")):
            invalid_vars.append("SUPABASE_URL (must use https:// or http://)")

        if not self.supabase_anon_key.strip():
            missing_vars.append("SUPABASE_ANON_KEY")

        for env_key, attr in (
            ("AWS_REGION", self.aws_region),
            ("AWS_ACCESS_KEY_ID", self.aws_access_key_id),
            ("AWS_SECRET_ACCESS_KEY", self.aws_secret_access_key),
        ):
            if not attr.strip():
                missing_vars.append(env_key)

        bucket = self.s3_bucket_name.strip()
        if not bucket:
            missing_vars.append("S3_BUCKET_NAME")
        elif not S3_BUCKET_NAME_RE.match(bucket):
            invalid_vars.append("S3_BUCKET_NAME (invalid S3 bucket name syntax)")

        conn_info = self.database_connection_info
        return {
            "envFileExists": ROOT_ENV_FILE.exists(),
            "databaseConfigured": self.database_configured,
            "migrationUrlConfigured": bool(mig_val and is_valid_postgres_url(mig_val)),
            "databaseConnectionMode": conn_info["mode"],
            "databaseDriver": conn_info["driver"],
            "supabaseAuthConfigured": self.supabase_configured,
            "s3StorageConfigured": self.s3_configured,
            "s3EncryptionMode": "aws:kms" if self.s3_kms_key_id.strip() else "AES256",
            "missingVars": missing_vars,
            "invalidVars": invalid_vars,
            "allRequiredValid": len(missing_vars) == 0 and len(invalid_vars) == 0,
        }


@lru_cache
def get_settings() -> Settings:
    return Settings()

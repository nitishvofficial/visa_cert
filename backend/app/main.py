"""VisaCert Studio FastAPI Application Entrypoint."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError, OperationalError, ProgrammingError, SQLAlchemyError

from app.annexures.router import router as annexures_router
from app.audit.router import router as audit_router
from app.auth.router import router as auth_router
from app.ca_profiles.router import router as ca_profiles_router
from app.calculations.router import router as calculations_router
from app.certificates.router import router as certificates_router
from app.clients.router import router as clients_router
from app.core.config import Settings, get_settings
from app.db.session import get_engine
from app.documents.router import router as documents_router
from app.financial_entries.router import router as financial_entries_router
from app.users.router import router as users_router


logger = logging.getLogger("visacert.startup")


def create_app(settings_override: Settings | None = None) -> FastAPI:
    settings = settings_override or get_settings()
    startup_report = settings.validate_startup_config()

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        # Log only key names and boolean readiness flags; never log secret values.
        logger.info(
            "Startup config validation: env_file=%s db=%s supabase=%s s3=%s sse=%s missing=%s invalid=%s",
            startup_report["envFileExists"],
            startup_report["databaseConfigured"],
            startup_report["supabaseAuthConfigured"],
            startup_report["s3StorageConfigured"],
            startup_report["s3EncryptionMode"],
            startup_report["missingVars"],
            startup_report["invalidVars"],
        )
        yield

    app = FastAPI(
        title="VisaCert Studio API",
        version="2.0.0",
        description="Privacy-first Indian CA Visa Financial Capacity & Net Worth Certification Backend",
        lifespan=lifespan,
    )

    if settings_override is not None:
        app.dependency_overrides[get_settings] = lambda: settings_override

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type"],
    )

    @app.middleware("http")
    async def add_security_headers(request: Request, call_next):
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["Cache-Control"] = "no-store"
        return response

    @app.exception_handler(SQLAlchemyError)
    async def handle_sqlalchemy_error(_request: Request, exc: SQLAlchemyError) -> JSONResponse:
        logger.exception("Database operation failed: %s", type(exc).__name__)
        if isinstance(exc, IntegrityError):
            msg = str(getattr(exc, "orig", exc))
            if "ck_cert_status" in msg:
                return JSONResponse(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    content={
                        "detail": "Database status constraint requires pending migration (20261204_0003). Apply Alembic migration before saving extended statuses.",
                        "code": "SCHEMA_MIGRATION_REQUIRED",
                    },
                )
            return JSONResponse(
                status_code=status.HTTP_400_BAD_REQUEST,
                content={
                    "detail": "Database integrity constraint prevented saving this record. Verify referenced client and status fields.",
                    "code": "DB_INTEGRITY_ERROR",
                },
            )
        if isinstance(exc, ProgrammingError):
            return JSONResponse(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                content={
                    "detail": "Database schema is missing required columns/tables from pending Alembic migration (20261204_0003).",
                    "code": "SCHEMA_MIGRATION_REQUIRED",
                },
            )
        if isinstance(exc, OperationalError):
            return JSONResponse(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                content={
                    "detail": "Database service is temporarily unavailable.",
                    "code": "DATABASE_UNAVAILABLE",
                },
            )
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={
                "detail": "An unexpected database error occurred while processing the request.",
                "code": "DATABASE_ERROR",
            },
        )

    @app.get("/api/health", tags=["health"])
    def healthcheck() -> dict:
        db_status = "not_configured"
        if settings.database_configured:
            try:
                engine = get_engine()
                with engine.connect() as conn:
                    conn.execute(text("SELECT 1"))
                db_status = "postgresql_connected"
            except Exception as exc:  # pragma: no cover - surfaced explicitly when unreachable
                db_status = f"error: {type(exc).__name__}"

        validation = settings.validate_startup_config()
        return {
            "status": "ok",
            "backend": "fastapi",
            "database": db_status,
            "databaseDriver": validation["databaseDriver"],
            "databaseConnectionMode": validation["databaseConnectionMode"],
            "migrationUrlConfigured": validation["migrationUrlConfigured"],
            "supabaseAuthConfigured": settings.supabase_configured,
            "s3StorageConfigured": settings.s3_configured,
            "s3EncryptionMode": validation["s3EncryptionMode"],
            "invalidConfigFields": validation["invalidVars"],
            "redisConfigured": False,
        }

    app.include_router(auth_router)
    app.include_router(users_router)
    app.include_router(ca_profiles_router)
    app.include_router(clients_router)
    app.include_router(certificates_router)
    app.include_router(annexures_router)
    app.include_router(financial_entries_router)
    app.include_router(calculations_router)
    app.include_router(documents_router)
    app.include_router(audit_router)

    return app


app = create_app()

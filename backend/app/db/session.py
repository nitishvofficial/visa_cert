"""SQLAlchemy 2 synchronous psycopg engine configured for Supabase Transaction Pooler & strict non-bypass RLS."""

from __future__ import annotations

import uuid
from collections.abc import Generator
from functools import lru_cache

from fastapi import HTTPException, status
from sqlalchemy import Connection, Engine, create_engine, event, text
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import get_settings


def _bind_connection_rls(connection: Connection, user_id: uuid.UUID) -> None:
    """Bind Supabase subject claim and switch to non-bypass app_user role on the active PostgreSQL connection."""
    if connection.dialect.name == "postgresql":
        connection.execute(
            text("SELECT set_config('request.jwt.claim.sub', :uid, true)"),
            {"uid": str(user_id)},
        )
        connection.execute(text("SET LOCAL ROLE app_user"))


@lru_cache
def get_engine() -> Engine:
    settings = get_settings()
    if not settings.database_configured:
        raise RuntimeError("DATABASE_URL environment variable is not configured.")

    # Synchronous psycopg 3.x engine tuned for PgBouncer / Supabase Transaction Pooler (port 6543):
    # - prepare_threshold=None disables psycopg server-side prepared statements incompatible with transaction multiplexing.
    # - Conservative pool sizing avoids exhausting upstream Supabase pool limits.
    return create_engine(
        settings.effective_database_url,
        connect_args={"prepare_threshold": None},
        pool_pre_ping=True,
        pool_size=5,
        max_overflow=5,
        pool_timeout=30,
        pool_recycle=300,
        pool_reset_on_return="rollback",
    )


@lru_cache
def get_session_factory() -> sessionmaker[Session]:
    factory = sessionmaker(
        bind=get_engine(),
        autoflush=False,
        autocommit=False,
        expire_on_commit=False,
    )

    @event.listens_for(factory, "after_begin")
    def _reapply_rls_after_begin(session: Session, _transaction, connection: Connection) -> None:
        rls_uid = session.info.get("rls_user_id")
        if isinstance(rls_uid, uuid.UUID):
            _bind_connection_rls(connection, rls_uid)

    return factory


def get_db() -> Generator[Session, None, None]:
    settings = get_settings()
    if not settings.database_configured:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database connection is not configured (DATABASE_URL missing).",
        )
    factory = get_session_factory()
    db = factory()
    try:
        yield db
    finally:
        db.close()


def apply_postgres_rls_context(db: Session, user_id: uuid.UUID) -> None:
    """Persist verified user UUID on session and immediately enforce RLS role + claim inside active transaction."""
    db.info["rls_user_id"] = user_id
    if db.in_transaction():
        _bind_connection_rls(db.connection(), user_id)

"""Alembic environment preferring MIGRATION_DATABASE_URL (Direct/Session Pooler) over Transaction Pooler DATABASE_URL."""

from __future__ import annotations

from logging.config import fileConfig

from alembic import context
from sqlalchemy import engine_from_config, pool

from app.core.config import get_settings, is_valid_postgres_url, normalize_psycopg_url
from app.db.base import Base
import app.db.models  # noqa: F401

config = context.config
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata


def get_migration_database_url() -> str:
    explicit = (config.get_main_option("sqlalchemy.url") or "").strip()
    if explicit:
        return normalize_psycopg_url(explicit) if is_valid_postgres_url(explicit) else explicit

    settings = get_settings()
    url = settings.effective_migration_database_url
    if not url or not is_valid_postgres_url(url):
        raise RuntimeError(
            "MIGRATION_DATABASE_URL (recommended Direct/Session Pooler) or valid DATABASE_URL is required for Alembic."
        )
    return url


def run_migrations_offline() -> None:
    context.configure(
        url=get_migration_database_url(),
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    cfg_section = config.get_section(config.config_ini_section) or {}
    mig_url = get_migration_database_url()
    cfg_section["sqlalchemy.url"] = mig_url

    connect_args = {"prepare_threshold": None} if mig_url.startswith("postgresql+psycopg://") else {}
    connectable = engine_from_config(
        cfg_section,
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
        connect_args=connect_args,
    )
    with connectable.connect() as connection:
        context.configure(connection=connection, target_metadata=target_metadata)
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()

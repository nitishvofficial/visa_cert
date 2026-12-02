"""Add non-bypass app_user role, explicit table grants, and FORCE ROW LEVEL SECURITY.

Revision ID: 20261201_0002
Revises: 20261129_0001
Create Date: 2026-12-01
"""

from __future__ import annotations

from typing import Sequence, Union
from alembic import op

revision: str = "20261201_0002"
down_revision: Union[str, Sequence[str], None] = "20261129_0001"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

APP_TABLES = (
    "user_profiles",
    "ca_profiles",
    "clients",
    "certificates",
    "certificate_snapshots",
    "annexures",
    "financial_entries",
    "documents",
    "audit_logs",
)


def upgrade() -> None:
    # Provision non-owner, NOBYPASSRLS application role usable via `SET LOCAL ROLE app_user`
    op.execute(
        """
        DO $$
        BEGIN
          IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_user') THEN
            CREATE ROLE app_user NOLOGIN NOBYPASSRLS NOSUPERUSER NOCREATEDB NOCREATEROLE;
          END IF;
          EXECUTE format('GRANT app_user TO %I', current_user);
          IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
            GRANT app_user TO authenticated;
          END IF;
        END $$;
        """
    )

    op.execute("GRANT USAGE ON SCHEMA public TO app_user;")

    for tbl in APP_TABLES:
        op.execute(f"GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE {tbl} TO app_user;")
        op.execute(
            f"""
            DO $$
            BEGIN
              IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
                GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE {tbl} TO authenticated;
              END IF;
            END $$;
            """
        )
        # Ensure table owners cannot bypass RLS silently when running application transactions
        op.execute(f"ALTER TABLE {tbl} FORCE ROW LEVEL SECURITY;")


def downgrade() -> None:
    for tbl in reversed(APP_TABLES):
        op.execute(f"ALTER TABLE {tbl} NO FORCE ROW LEVEL SECURITY;")
        op.execute(f"REVOKE ALL ON TABLE {tbl} FROM app_user;")

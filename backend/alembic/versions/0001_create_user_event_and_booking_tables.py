"""create user event and booking tables

Revision ID: 0001
Revises:
Create Date: 2026-12-12 16:23:17.764114

"""

from typing import Sequence, Union

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0001"
down_revision: Union[str, Sequence[str], None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table(
        "events",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("event_code", sa.Text(), nullable=False),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("venue", sa.Text(), nullable=False),
        sa.Column("category", sa.Text(), nullable=False),
        sa.Column("event_datetime", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ticket_price", sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column("seats_available", sa.Integer(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "category ~ '[^[:space:]]'", name="ck_events_category_nonempty"
        ),
        sa.CheckConstraint(
            "event_code ~ '[^[:space:]]'", name="ck_events_code_nonempty"
        ),
        sa.CheckConstraint("name ~ '[^[:space:]]'", name="ck_events_name_nonempty"),
        sa.CheckConstraint(
            "ticket_price >= 0 AND ticket_price <> 'NaN'::numeric",
            name="ck_events_ticket_price",
        ),
        sa.CheckConstraint("venue ~ '[^[:space:]]'", name="ck_events_venue_nonempty"),
        sa.CheckConstraint("seats_available >= 0", name="ck_events_seats_available"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("event_code", name="uq_events_event_code"),
    )
    op.create_index("ix_events_category", "events", ["category"], unique=False)
    op.create_index(
        "ix_events_event_datetime", "events", ["event_datetime"], unique=False
    )
    op.create_index("ix_events_ticket_price", "events", ["ticket_price"], unique=False)
    op.create_table(
        "users",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("email", sa.Text(), nullable=False),
        sa.Column("password_hash", sa.Text(), nullable=False),
        sa.Column("role", sa.Text(), server_default="user", nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "email ~ '^[^[:space:]]+@[^[:space:]]+$' AND email = lower(email)",
            name="ck_users_email_normalized",
        ),
        sa.CheckConstraint("name ~ '[^[:space:]]'", name="ck_users_name_nonempty"),
        sa.CheckConstraint("role IN ('user', 'admin')", name="ck_users_role"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("email", name="uq_users_email"),
    )
    op.create_table(
        "bookings",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("event_id", sa.Integer(), nullable=False),
        sa.Column("tickets", sa.Integer(), nullable=False),
        sa.Column("total_price", sa.Numeric(precision=22, scale=2), nullable=False),
        sa.Column(
            "booked_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("status", sa.Text(), server_default="confirmed", nullable=False),
        sa.CheckConstraint(
            "status IN ('confirmed', 'cancelled')", name="ck_bookings_status"
        ),
        sa.CheckConstraint(
            "total_price >= 0 AND total_price <> 'NaN'::numeric",
            name="ck_bookings_total_price",
        ),
        sa.CheckConstraint("tickets > 0", name="ck_bookings_tickets"),
        sa.ForeignKeyConstraint(
            ["event_id"], ["events.id"], name="fk_bookings_event_id"
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name="fk_bookings_user_id"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_bookings_event_id", "bookings", ["event_id"], unique=False)
    op.create_index("ix_bookings_user_id", "bookings", ["user_id"], unique=False)


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_index("ix_bookings_user_id", table_name="bookings")
    op.drop_index("ix_bookings_event_id", table_name="bookings")
    op.drop_table("bookings")
    op.drop_table("users")
    op.drop_index("ix_events_ticket_price", table_name="events")
    op.drop_index("ix_events_event_datetime", table_name="events")
    op.drop_index("ix_events_category", table_name="events")
    op.drop_table("events")

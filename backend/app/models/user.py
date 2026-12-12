from __future__ import annotations

from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import CheckConstraint, Text, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column, relationship, validates

from app.core.email import normalize_email
from app.models.base import Base

if TYPE_CHECKING:
    from app.models.booking import Booking


class User(Base):
    __tablename__ = "users"
    __table_args__ = (
        UniqueConstraint("email", name="uq_users_email"),
        CheckConstraint("name ~ '[^[:space:]]'", name="ck_users_name_nonempty"),
        CheckConstraint(
            "email ~ '^[^[:space:]]+@[^[:space:]]+$' AND email = lower(email)",
            name="ck_users_email_normalized",
        ),
        CheckConstraint("role IN ('user', 'admin')", name="ck_users_role"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(Text)
    email: Mapped[str] = mapped_column(Text)
    password_hash: Mapped[str] = mapped_column(Text, deferred=True)
    role: Mapped[str] = mapped_column(Text, server_default="user")
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    bookings: Mapped[list[Booking]] = relationship(
        back_populates="user", passive_deletes="all"
    )

    @validates("email")
    def normalize_address(self, key: str, value: str) -> str:
        return normalize_email(value)

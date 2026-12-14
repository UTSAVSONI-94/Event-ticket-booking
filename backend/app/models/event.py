from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import TYPE_CHECKING

from sqlalchemy import CheckConstraint, Index, Numeric, Text, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base

if TYPE_CHECKING:
    from app.models.booking import Booking


class Event(Base):
    __tablename__ = "events"
    __table_args__ = (
        UniqueConstraint("event_code", name="uq_events_event_code"),
        CheckConstraint("event_code ~ '[^[:space:]]'", name="ck_events_code_nonempty"),
        CheckConstraint("name ~ '[^[:space:]]'", name="ck_events_name_nonempty"),
        CheckConstraint("venue ~ '[^[:space:]]'", name="ck_events_venue_nonempty"),
        CheckConstraint(
            "category ~ '[^[:space:]]'", name="ck_events_category_nonempty"
        ),
        CheckConstraint(
            "ticket_price >= 0 AND ticket_price <> 'NaN'::numeric",
            name="ck_events_ticket_price",
        ),
        CheckConstraint("seats_available >= 0", name="ck_events_seats_available"),
        Index("ix_events_event_datetime", "event_datetime"),
        Index("ix_events_category", "category"),
        Index("ix_events_ticket_price", "ticket_price"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    event_code: Mapped[str] = mapped_column(Text)
    name: Mapped[str] = mapped_column(Text)
    venue: Mapped[str] = mapped_column(Text)
    category: Mapped[str] = mapped_column(Text)
    event_datetime: Mapped[datetime]
    ticket_price: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    seats_available: Mapped[int]
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        server_default=func.now(), onupdate=func.now()
    )
    bookings: Mapped[list[Booking]] = relationship(
        back_populates="event", passive_deletes="all"
    )

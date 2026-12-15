from decimal import Decimal
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.types import UTCDateTime


class BookingCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    tickets: Annotated[int, Field(strict=True, ge=1, le=5)]


class BookingView(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    event_id: int
    tickets: int
    total_price: Decimal
    booked_at: UTCDateTime
    status: Literal["confirmed", "cancelled"]


class BookingEventView(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    event_code: str
    name: str
    venue: str
    category: str
    event_datetime: UTCDateTime


class BookingHistoryView(BookingView):
    event: BookingEventView

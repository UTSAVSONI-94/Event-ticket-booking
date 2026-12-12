from datetime import UTC, datetime
from decimal import Decimal
from typing import Annotated

from pydantic import BaseModel, BeforeValidator, ConfigDict, Field, StringConstraints

from app.schemas.types import UTCDateTime

MAX_SEATS = 2_147_483_647

RequiredText = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, pattern=r"^[^\x00]+$")
]


def parse_event_datetime(value: object) -> datetime:
    if isinstance(value, str):
        value = datetime.fromisoformat(value)
    if not isinstance(value, datetime) or value.utcoffset() is None:
        raise ValueError("Use a date and time with a timezone offset.")
    try:
        return value.astimezone(UTC)
    except OverflowError as error:
        raise ValueError(
            "The date and time is outside the supported UTC range."
        ) from error


EventDateTime = Annotated[datetime, BeforeValidator(parse_event_datetime)]


class EventDetails(BaseModel):
    model_config = ConfigDict(extra="forbid")

    event_code: Annotated[RequiredText, Field(max_length=128)]
    name: RequiredText
    venue: RequiredText
    category: RequiredText
    event_datetime: EventDateTime
    ticket_price: Annotated[Decimal, Field(ge=0, max_digits=12, decimal_places=2)]


class EventCreate(EventDetails):
    seats_available: Annotated[int, Field(strict=True, ge=0, le=MAX_SEATS)]


class EventView(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    event_code: str
    name: str
    venue: str
    category: str
    event_datetime: UTCDateTime
    ticket_price: Decimal
    seats_available: int
    created_at: UTCDateTime
    updated_at: UTCDateTime


class AddSeats(BaseModel):
    model_config = ConfigDict(extra="forbid")

    seats: Annotated[int, Field(strict=True, gt=0, le=MAX_SEATS)]

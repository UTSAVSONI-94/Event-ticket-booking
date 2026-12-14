import re
from datetime import UTC, date, datetime, time
from decimal import Decimal
from typing import Annotated

from pydantic import (
    BaseModel,
    BeforeValidator,
    ConfigDict,
    Field,
    StringConstraints,
    ValidationInfo,
    field_validator,
    model_validator,
)

from app.schemas.types import UTCDateTime

MAX_SEATS = 2_147_483_647

RequiredText = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, pattern=r"^[^\x00]+$")
]


ISO_TIMESTAMP = re.compile(
    r"[0-9W-]+[Tt ][0-9:.,]+(?:[Zz]|[+-](?:[01][0-9]|2[0-3])(?::?[0-5][0-9])?)"
)


def parse_event_datetime(value: object) -> datetime:
    if isinstance(value, str):
        # fromisoformat accepts arbitrary separators and normalizes invalid offset minutes.
        if not ISO_TIMESTAMP.fullmatch(value):
            raise ValueError("Use an ISO date and time with a timezone offset.")
        try:
            value = datetime.fromisoformat(
                value[:-1] + "Z" if value.endswith("z") else value
            )
        except ValueError as error:
            raise ValueError(
                "Use an ISO date and time with a timezone offset."
            ) from error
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


SearchText = Annotated[
    str, StringConstraints(strip_whitespace=True, pattern=r"^[^\x00]*$")
]
SearchPrice = Annotated[Decimal, Field(ge=0, allow_inf_nan=False)]


class EventSearch(BaseModel):
    name: SearchText | None = None
    venue: SearchText | None = None
    category: SearchText | None = None
    start_date: datetime | None = Field(
        default=None,
        description="Inclusive UTC day start or ISO timestamp with an offset.",
    )
    end_date: datetime | None = Field(
        default=None,
        description="Inclusive UTC day end or ISO timestamp with an offset.",
    )
    min_price: SearchPrice | None = None
    max_price: SearchPrice | None = None

    @field_validator(
        "start_date", "end_date", mode="before", json_schema_input_type=str | None
    )
    @classmethod
    def parse_date_bound(cls, value: object, info: ValidationInfo) -> datetime | None:
        if value is None:
            return None
        if isinstance(value, str) and len(value) == 10:
            try:
                day = date.fromisoformat(value)
            except ValueError as error:
                raise ValueError("Use YYYY-MM-DD for a date-only bound.") from error
            if day.isoformat() != value:
                raise ValueError("Use YYYY-MM-DD for a date-only bound.")
            boundary = time.min if info.field_name == "start_date" else time.max
            return datetime.combine(day, boundary, UTC)
        return parse_event_datetime(value)

    @model_validator(mode="after")
    def validate_ranges(self) -> "EventSearch":
        if (
            self.start_date is not None
            and self.end_date is not None
            and self.start_date > self.end_date
        ):
            raise ValueError("start_date must be on or before end_date.")
        if (
            self.min_price is not None
            and self.max_price is not None
            and self.min_price > self.max_price
        ):
            raise ValueError("min_price must be less than or equal to max_price.")
        return self

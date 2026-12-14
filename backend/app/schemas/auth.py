from typing import Annotated, Literal

from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    EmailStr,
    StringConstraints,
)

from app.core.email import normalize_email

MIN_PASSWORD_LENGTH = 12
MAX_PASSWORD_LENGTH = 128
NormalizedEmail = Annotated[EmailStr, AfterValidator(normalize_email)]


class Registration(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: Annotated[
        str,
        StringConstraints(
            strip_whitespace=True, min_length=1, max_length=200, pattern=r"^[^\x00]+$"
        ),
    ]
    email: NormalizedEmail
    password: Annotated[
        str,
        StringConstraints(
            min_length=MIN_PASSWORD_LENGTH, max_length=MAX_PASSWORD_LENGTH
        ),
    ]


class Login(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: str
    password: str


class PublicUser(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: str
    role: Literal["user", "admin"]


class AccessToken(BaseModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"
    user: PublicUser

from datetime import UTC, datetime, timedelta
from functools import lru_cache
from secrets import token_urlsafe

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from jwt.exceptions import InvalidSubjectError

from app.core.config import get_settings

ACCESS_TOKEN_LIFETIME = timedelta(minutes=30)
JWT_ALGORITHM = "HS256"
password_hasher = PasswordHasher()


def hash_password(password: str) -> str:
    return password_hasher.hash(password)


@lru_cache
def dummy_password_hash() -> str:
    return hash_password(token_urlsafe(32))


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return password_hasher.verify(password_hash, password)
    except (InvalidHashError, VerificationError):
        return False


def jwt_signing_key() -> str:
    configured = get_settings().jwt_secret
    key = configured.get_secret_value() if configured is not None else ""
    if len(key.encode("utf-8")) < 32:
        raise RuntimeError(
            "Configure JWT_SECRET with at least 32 bytes before using authentication."
        )
    return key


def issue_access_token(user_id: int) -> str:
    now = datetime.now(UTC)
    return jwt.encode(
        {"sub": str(user_id), "iat": now, "exp": now + ACCESS_TOKEN_LIFETIME},
        jwt_signing_key(),
        algorithm=JWT_ALGORITHM,
    )


def access_token_user_id(token: str) -> int:
    claims = jwt.decode(
        token,
        jwt_signing_key(),
        algorithms=[JWT_ALGORITHM],
        options={"require": ["sub", "iat", "exp"]},
    )
    subject = claims["sub"]
    if not subject.isascii() or not subject.isdecimal() or len(subject) > 10:
        raise InvalidSubjectError("Invalid user ID.")
    user_id = int(subject)
    if not 0 < user_id <= 2_147_483_647:
        raise InvalidSubjectError("Invalid user ID.")
    if (
        type(claims["iat"]) is not int
        or type(claims["exp"]) is not int
        or claims["iat"] >= claims["exp"]
    ):
        raise jwt.InvalidTokenError("Invalid token timestamps.")
    return user_id

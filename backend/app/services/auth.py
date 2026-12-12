from typing import Literal

from psycopg.errors import UniqueViolation
from pydantic import TypeAdapter, ValidationError
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, undefer

from app.core.security import dummy_password_hash, hash_password, verify_password
from app.models import User
from app.schemas.auth import MAX_PASSWORD_LENGTH, Login, NormalizedEmail, Registration

email_adapter = TypeAdapter(NormalizedEmail)


class DuplicateEmailError(Exception):
    pass


def create_user(
    session: Session, registration: Registration, *, role: Literal["user", "admin"]
) -> User:
    user = User(
        name=registration.name,
        email=registration.email,
        password_hash=hash_password(registration.password),
        role=role,
    )
    session.add(user)
    try:
        session.commit()
    except IntegrityError as error:
        session.rollback()
        if (
            isinstance(error.orig, UniqueViolation)
            and error.orig.diag.constraint_name == "uq_users_email"
        ):
            raise DuplicateEmailError from error
        raise
    return user


def authenticate(session: Session, login: Login) -> User | None:
    if len(login.email) > 320 or len(login.password) > MAX_PASSWORD_LENGTH:
        return None
    try:
        email = email_adapter.validate_python(login.email)
    except ValidationError:
        email = None

    user = None
    if email is not None:
        user = session.scalar(
            select(User).options(undefer(User.password_hash)).where(User.email == email)
        )
    # Run one Argon2 verification even when the email does not exist.
    fallback_hash = dummy_password_hash()
    if verify_password(login.password, user.password_hash if user else fallback_hash):
        return user
    return None

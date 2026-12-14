from typing import Annotated

from fastapi import Depends, HTTPException, Path
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import InvalidTokenError
from sqlalchemy.orm import Session

from app.core.security import access_token_user_id
from app.db.session import get_session
from app.models import User

ResourceID = Annotated[int, Path(alias="id")]
DatabaseSession = Annotated[Session, Depends(get_session)]
BearerCredentials = Annotated[
    HTTPAuthorizationCredentials | None, Depends(HTTPBearer(auto_error=False))
]


def unauthorized(detail: str = "Invalid or missing authentication.") -> HTTPException:
    return HTTPException(
        status_code=401, detail=detail, headers={"WWW-Authenticate": "Bearer"}
    )


def get_current_user(session: DatabaseSession, credentials: BearerCredentials) -> User:
    if credentials is None:
        raise unauthorized()
    try:
        user_id = access_token_user_id(credentials.credentials)
    except InvalidTokenError as error:
        raise unauthorized() from error

    user = session.get(User, user_id)
    if user is None:
        raise unauthorized()
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]


def require_admin(user: CurrentUser) -> User:
    if user.role != "admin":
        raise HTTPException(status_code=403, detail="Administrator access required.")
    return user


AdminUser = Annotated[User, Depends(require_admin)]
